import { beforeAll, describe, expect, it } from "vitest";
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type JWTPayload,
} from "jose";
import { createApp } from "../server/app";
import { createGoogleVerifier } from "../server/google-auth";
import { hashToken } from "../server/security";
import { MemoryStore } from "../server/store";
import { sqliteD1 } from "./sqlite-d1";
import { templates } from "../src/data/templates";

const clientId = "test-client.apps.googleusercontent.com";
const env = { GOOGLE_CLIENT_ID: clientId };
const origin = "http://localhost";
let keys: Awaited<ReturnType<typeof generateKeyPair>>;
let verifier: ReturnType<typeof createGoogleVerifier>;
beforeAll(async () => {
  keys = await generateKeyPair("RS256");
  const jwk = await exportJWK(keys.publicKey);
  verifier = createGoogleVerifier(
    createLocalJWKSet({ keys: [{ ...jwk, kid: "test", alg: "RS256" }] }),
  );
});
function authCookies(response: Response) {
  const value = response.headers.get("set-cookie") || "";
  return ["ps_session", "ps_csrf"]
    .map(
      (name) =>
        `${name}=${value.match(new RegExp(`${name}=([^;]+)`))?.[1] || ""}`,
    )
    .join("; ");
}
function headers(cookie = "") {
  return {
    Origin: origin,
    "Content-Type": "application/json",
    Cookie: cookie,
    "X-Portfolio-CSRF": decodeURIComponent(
      cookie.match(/ps_csrf=([^;]+)/)?.[1] || "",
    ),
  };
}
async function token(
  nonce: string,
  claims: JWTPayload = {},
  signingKey = keys.privateKey,
) {
  return new SignJWT({
    email: "student@example.test",
    email_verified: true,
    name: "Google Student",
    nonce,
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid: "test" })
    .setIssuer(String(claims.iss ?? "https://accounts.google.com"))
    .setAudience(String(claims.aud ?? clientId))
    .setSubject(String(claims.sub ?? "google-student-1"))
    .setIssuedAt(Number(claims.iat ?? Math.floor(Date.now() / 1000)))
    .setExpirationTime(claims.exp ?? "1h")
    .sign(signingKey);
}
async function challenge(app: ReturnType<typeof createApp>, cookie = "") {
  const response = await app.request(
    "/api/auth/google/challenge",
    { method: "POST", headers: headers(cookie) },
    { ...env },
  );
  expect(response.status).toBe(200);
  const { nonce } = await response.json();
  return {
    nonce,
    cookie: [cookie, `ps_google=${nonce}`].filter(Boolean).join("; "),
  };
}
async function login(
  app: ReturnType<typeof createApp>,
  attempt: { nonce: string; cookie: string },
  claims: JWTPayload = {},
  password?: string,
) {
  return app.request(
    "/api/auth/google",
    {
      method: "POST",
      headers: headers(attempt.cookie),
      body: JSON.stringify({
        credential: await token(attempt.nonce, claims),
        password,
      }),
    },
    { ...env },
  );
}
async function signup(app: ReturnType<typeof createApp>) {
  return app.request("/api/auth/signup", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      email: "student@example.test",
      name: "Existing Student",
      password: "a good existing password",
    }),
  });
}

describe("Google credential verification", () => {
  it("verifies Google's signature, issuer, audience, expiry, verified email and nonce", async () => {
    expect(await verifier(await token("nonce"), clientId, "nonce")).toEqual({
      subject: "google-student-1",
      email: "student@example.test",
      name: "Google Student",
    });
    for (const claims of [
      { iss: "https://attacker.example" },
      { aud: "another-client" },
      { exp: 1 },
      { iat: 1 },
      { nonce: "another-browser" },
      { email_verified: false },
      { email_verified: "true" },
      { email: "invalid" },
      { azp: "another-client" },
    ])
      await expect(
        verifier(await token("nonce", claims), clientId, "nonce"),
      ).rejects.toThrow();
    const rogue = await generateKeyPair("RS256");
    await expect(
      verifier(await token("nonce", {}, rogue.privateKey), clientId, "nonce"),
    ).rejects.toThrow();
  });
});

describe("Google account flow", () => {
  it("is unavailable until configured and rejects foreign, null and missing origins", async () => {
    const app = createApp(new MemoryStore(), verifier);
    expect(await (await app.request("/api/auth/google/config")).json()).toEqual(
      { clientId: null },
    );
    expect(
      (
        await app.request("/api/auth/google/challenge", {
          method: "POST",
          headers: headers(),
        })
      ).status,
    ).toBe(503);
    for (const suppliedOrigin of [
      undefined,
      "null",
      "https://attacker.example",
    ]) {
      for (const route of ["challenge", ""]) {
        const response = await app.request(
          `/api/auth/google${route ? "/" + route : ""}`,
          {
            method: "POST",
            headers: suppliedOrigin ? { Origin: suppliedOrigin } : {},
          },
          { ...env },
        );
        expect(response.status).toBe(403);
      }
    }
  });
  it("creates and returns to the same account without a password or recovery-code step", async () => {
    const store = new MemoryStore();
    const app = createApp(store, verifier);
    const attempt = await challenge(app);
    const first = await login(app, attempt);
    expect(first.status).toBe(200);
    const { user } = await first.json();
    expect(user).toMatchObject({
      email: "student@example.test",
      name: "Google Student",
      isAdmin: false,
    });
    expect(user.passwordHash).toBeUndefined();
    expect(user.googleSubject).toBeUndefined();
    expect((await login(app, attempt)).status).toBe(401);
    const returned = await login(app, await challenge(app), {
      email: "changed@example.test",
    });
    expect(returned.status).toBe(200);
    expect((await returned.json()).user.id).toBe(user.id);
    expect((await store.list("auth:user:")).length).toBe(1);
  });
  it("requires existing account proof once, preserving the password and portfolio owner", async () => {
    const store = new MemoryStore();
    const app = createApp(store, verifier);
    const original = await signup(app);
    const user = (await original.json()).user;
    const attempt = await challenge(app);
    const needsPassword = await login(app, attempt);
    expect(needsPassword.status).toBe(409);
    expect((await needsPassword.json()).code).toBe("google_password_required");
    expect(await store.get("auth:google:google-student-1")).toBeNull();
    expect((await login(app, attempt, {}, "incorrect")).status).toBe(401);
    const connected = await login(app, attempt, {}, "a good existing password");
    expect(connected.status).toBe(200);
    expect((await connected.json()).user.id).toBe(user.id);
    const passwordLogin = await app.request("/api/auth/login", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        email: user.email,
        password: "a good existing password",
      }),
    });
    expect(passwordLogin.status).toBe(200);
    expect((await login(app, await challenge(app))).status).toBe(200);
  });
  it("links an already authenticated account without asking for its password again", async () => {
    const app = createApp(new MemoryStore(), verifier);
    const original = await signup(app);
    const attempt = await challenge(app, authCookies(original));
    const linked = await login(app, attempt);
    expect(linked.status).toBe(200);
    expect((await linked.json()).user.id).toBe((await original.json()).user.id);
  });
  it("returns to the same Google-owned portfolios and public addresses", async () => {
    const app = createApp(new MemoryStore(), verifier);
    const first = await login(app, await challenge(app));
    const cookie = authCookies(first);
    const user = (await first.json()).user;
    const created = await app.request("/api/projects", {
      method: "POST",
      headers: headers(cookie),
      body: JSON.stringify({ document: templates[0].document }),
    });
    const { project } = await created.json();
    const published = await app.request(`/api/projects/${project.id}/publish`, {
      method: "POST",
      headers: headers(cookie),
      body: JSON.stringify({ expectedRevision: project.revision }),
    });
    const { publicUrl } = await published.json();
    const returned = await login(app, await challenge(app));
    expect((await returned.json()).user.id).toBe(user.id);
    expect(
      (
        await app.request(`/api/projects/${project.id}`, {
          headers: headers(authCookies(returned)),
        })
      ).status,
    ).toBe(200);
    expect((await app.request(new URL(publicUrl).pathname)).status).toBe(200);
  });
  it("rejects expired, browser-swapped, session-swapped and consumed challenges", async () => {
    const store = new MemoryStore();
    const app = createApp(store, verifier);
    const attempt = await challenge(app);
    expect((await login(app, { ...attempt, cookie: "" })).status).toBe(401);
    expect(
      (
        await login(app, {
          ...attempt,
          cookie: attempt.cookie + "; ps_session=other",
        })
      ).status,
    ).toBe(401);
    const key = `auth:google-challenge:${await hashToken(attempt.nonce)}`;
    const record = await store.get<{ sessionHash: string; expiresAt: number }>(
      key,
    );
    await store.put(key, { ...record, expiresAt: 0 });
    expect((await login(app, attempt)).status).toBe(401);
    const next = await challenge(app);
    const responses = await Promise.all([login(app, next), login(app, next)]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 401]);
  });
  it("claims one identity under concurrent D1 signups and supports retry", async () => {
    const { store, sqlite } = await sqliteD1();
    try {
      const app = createApp(store, verifier);
      const attempts = await Promise.all([challenge(app), challenge(app)]);
      const responses = await Promise.all(
        attempts.map((attempt) => login(app, attempt)),
      );
      expect(
        responses.filter((response) => response.status === 200).length,
      ).toBeGreaterThanOrEqual(1);
      expect((await store.list("auth:user:")).length).toBe(1);
      expect((await login(app, await challenge(app))).status).toBe(200);
      const google = await store.get<{ id: string }>(
        "auth:google:google-student-1",
      );
      expect(await store.get("auth:email:student@example.test")).toEqual(
        google,
      );
    } finally {
      sqlite.close();
    }
  });
});
