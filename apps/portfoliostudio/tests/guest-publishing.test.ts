import { expect, it } from "vitest";
import { createApp } from "../server/app";
import { MemoryStore } from "../server/store";
import { templates } from "../src/data/templates";

function headers(response: Response) {
  const cookies = response.headers.get("set-cookie") || "";
  const session = cookies.match(/ps_session=([^;]+)/)![1];
  const csrf = cookies.match(/ps_csrf=([^;]+)/)![1];
  return {
    Origin: "http://localhost",
    "Content-Type": "application/json",
    Cookie: `ps_session=${session}; ps_csrf=${csrf}`,
    "X-Portfolio-CSRF": decodeURIComponent(csrf),
  };
}
async function signup(
  app: ReturnType<typeof createApp>,
  email = "account@example.test",
) {
  return app.request("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Workshop Student",
      email,
      password: "Workshop password 2026",
    }),
  });
}
it("disables new guest workspaces and key restoration without writing data", async () => {
  const store = new MemoryStore();
  const app = createApp(store);
  for (const path of ["/api/auth/guest", "/api/auth/guest/restore"]) {
    const response = await app.request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: "old-key" }),
    });
    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("account_required");
    expect(response.headers.get("set-cookie")).toBeNull();
  }
  expect(await store.list("auth:user:")).toHaveLength(0);
  const config = await (await app.request("/api/config")).json();
  expect(config.capabilities).toMatchObject({
    guestPublishing: false,
    accountRequired: true,
  });
});
it("rejects anonymous and stale guest sessions on private APIs while account publishing remains public", async () => {
  const store = new MemoryStore();
  const app = createApp(store);
  const response = await signup(app);
  const auth = headers(response);
  const user = (await response.json()).user;
  const created = await app.request("/api/projects", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ document: templates[0].document }),
  });
  expect(created.status).toBe(201);
  const { project } = await created.json();
  const published = await app.request(`/api/projects/${project.id}/publish`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ expectedRevision: project.revision }),
  });
  expect(published.status).toBe(200);
  const { publicUrl } = await published.json();
  expect((await app.request(new URL(publicUrl).pathname)).status).toBe(200);
  const other = await signup(app, "other@example.test");
  expect(
    (
      await app.request(`/api/projects/${project.id}`, {
        headers: headers(other),
      })
    ).status,
  ).toBe(404);
  const raw = await store.get<Record<string, unknown>>(`auth:user:${user.id}`);
  await store.put(`auth:user:${user.id}`, { ...raw, guest: true });
  expect(
    (await (await app.request("/api/auth/session", { headers: auth })).json())
      .user,
  ).toBeNull();
  for (const requestHeaders of [auth, { "Content-Type": "application/json" }]) {
    for (const [path, method, body] of [
      ["/api/projects", "GET", undefined],
      ["/api/projects", "POST", { document: templates[0].document }],
      [`/api/projects/${project.id}`, "GET", undefined],
      [
        `/api/projects/${project.id}`,
        "PATCH",
        { document: templates[0].document, expectedRevision: 2 },
      ],
      [`/api/projects/${project.id}/publish`, "POST", { expectedRevision: 2 }],
      ["/api/auth/recovery-code", "POST", {}],
    ] as const) {
      expect(
        (
          await app.request(path, {
            method,
            headers: requestHeaders,
            body: body ? JSON.stringify(body) : undefined,
          })
        ).status,
      ).toBe(401);
    }
  }
});
