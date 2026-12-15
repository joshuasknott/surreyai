import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app";
import { D1Store, MemoryStore, type Store } from "../server/store";
import { encryptSecret, hashToken } from "../server/security";
import { getTemplate } from "../src/data/templates";
import { studentProfileSchema } from "../shared/student";
import { sqliteD1 } from "./sqlite-d1";
import { poolPresets } from "../shared/ai-pool";

const encryptionKey = "a-test-encryption-key-long-enough-for-encryption";
async function session(store: Store, id: string, admin = false) {
  await store.put(`auth:user:${id}`, {
    id,
    email: `${id}@example.test`,
    name: id,
    isAdmin: admin,
    sessionVersion: 0,
  });
  await store.put(`auth:session:${await hashToken(id)}`, {
    userId: id,
    csrf: id,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    sessionVersion: 0,
  });
  return {
    "Content-Type": "application/json",
    Origin: "http://localhost",
    Cookie: `ps_session=${id}; ps_csrf=${id}`,
    "X-Portfolio-CSRF": id,
    "CF-Connecting-IP": "192.0.2.1",
  };
}
const entry = (id: string, provider: string) => ({
  id,
  provider,
  name: id,
  enabled: true,
  models: ["model"],
  requestsPerMinute: 1000,
  requestsPerDay: 3000,
  tokensPerMinute: 1_000_000,
  tokensPerDay: 10_000_000,
  maxConcurrent: 60,
});
afterEach(() => vi.unstubAllGlobals());

describe("Society AI API integration", () => {
  it.each([false, true])("uses Astra completion limits with reasoning set to %s", async (reasoning) => {
    const store = new MemoryStore();
    const headers = await session(store, "student");
    await store.put("ai:settings:student", {
      mode: "key",
      provider: "openai",
      encryptedApiKey: await encryptSecret("test-key", encryptionKey),
    });
    const document = getTemplate("cobalt").document;
    const sectionId = document.sections[0].id;
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({
        choices: [{ message: { content: JSON.stringify({
          changes: [{ sectionId, field: "title", value: "Updated heading" }],
          summary: "Updated heading.",
        }) } }],
      }),
    );
    vi.stubGlobal("fetch", fetcher);
    const response = await createApp(store).request(
      "/api/ai/generate",
      {
        method: "POST", headers,
        body: JSON.stringify({
          document, prompt: "Improve this heading", selection: { sectionId, field: "title" },
          mode: "key", provider: "openai", model: "gpt-6.3-astra", reasoning,
        }),
      },
      { BYOK_ENCRYPTION_KEY: encryptionKey },
    );
    expect(response.status).toBe(200);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("gpt-6.3-astra");
    expect(body.max_completion_tokens).toBeGreaterThan(0);
    expect(body.reasoning_effort).toBe(reasoning ? "low" : undefined);
    expect(body).not.toHaveProperty("max_tokens");
    expect(body).not.toHaveProperty("temperature");
  });

  it("applies a compact full-portfolio redesign through the live API contract", async () => {
    const store = new MemoryStore(),
      app = createApp(store);
    const headers = await session(store, "redesign-student");
    const document = structuredClone(getTemplate("cobalt").document);
    document.student = studentProfileSchema.parse({
      name: document.profile.name,
    });
    await store.put("admin:ai:config", {
      providers: [
        { ...entry("workers-ai", "workers-ai"), models: ["test-model"] },
      ],
    });
    const run = vi.fn(async (_model, body) => {
      expect(JSON.stringify(body.messages)).toContain("compact JSON patch");
      return {
        response: JSON.stringify({
          patch: {
            theme: { background: "#101827", accent: "#34D399" },
            sections: [
              { id: document.sections[0].id, style: { paddingTop: 48 } },
            ],
          },
          summary: "Updated the visual design.",
        }),
        usage: { prompt_tokens: 400, completion_tokens: 100 },
      };
    });
    const response = await app.request(
      "/api/ai/generate",
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          document,
          prompt: "Redesign my whole portfolio with navy and mint.",
        }),
      },
      { AI: { run } },
    );
    expect(response.status).toBe(200);
    const result = (await response.json()).document;
    expect(result.theme.background).toBe("#101827");
    expect(result.sections[0].style.paddingTop).toBe(48);
    expect(result.sections[0].items).toEqual(document.sections[0].items);
    expect(result.student).toEqual(document.student);
    expect(run).toHaveBeenCalledTimes(1);
  });
  it("diagnoses key storage for admins without returning key data or calling a provider", async () => {
    const store = new MemoryStore(),
      app = createApp(store);
    const admin = await session(store, "diagnostic-admin", true);
    const student = await session(store, "diagnostic-student");
    const secret = "oc_sk_private-key-never-return";
    const encrypted = await encryptSecret(secret, encryptionKey);
    await store.put("admin:ai:config", {
      providers: [
        { ...poolPresets[0], encryptedApiKey: encrypted },
        { ...poolPresets[0], id: "broken", encryptedApiKey: "invalid" },
        {
          ...poolPresets[0],
          id: "masked",
          encryptedApiKey: await encryptSecret("sk-abc...", encryptionKey),
        },
      ],
    });
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    const response = await app.request(
      "/api/admin/ai/status",
      { headers: admin },
      { BYOK_ENCRYPTION_KEY: encryptionKey },
    );
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).not.toContain(secret);
    expect(body).not.toContain(encrypted);
    expect(JSON.parse(body).credentials).toEqual([
      {
        id: "zen-primary",
        status: "decryptable",
        format: "console",
        appearsMasked: false,
        containsWhitespace: false,
        hasBearerPrefix: false,
      },
      { id: "broken", status: "cannot-decrypt" },
      {
        id: "masked",
        status: "decryptable",
        format: "legacy",
        appearsMasked: true,
        containsWhitespace: false,
        hasBearerPrefix: false,
      },
    ]);
    expect(
      (await app.request("/api/admin/ai/status", { headers: student })).status,
    ).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });
  it.each([
    { key: "sk-legacy-zen-test", status: 401, retry: true },
    { key: "oc_sk_current-test", status: 401, retry: false },
    { key: "sk-legacy-zen-test", status: 503, retry: false },
  ])(
    "handles Zen key compatibility without replaying uncertain charges: $key / $status",
    async ({ key, status, retry }) => {
      const store = new MemoryStore(),
        app = createApp(store);
      const headers = await session(store, "compat-student");
      await store.put("admin:ai:config", {
        providers: [
          {
            ...poolPresets[0],
            enabled: true,
            encryptedApiKey: await encryptSecret(key, encryptionKey),
          },
        ],
        pool: {
          routingStrategy: "priority",
          paidEnabled: true,
          paidDailyBudgetMicros: 80_000,
          paidTotalBudgetMicros: 80_000,
          queueWaitMs: 0,
        },
      });
      const document = getTemplate("cobalt").document,
        sectionId = document.sections[0].id;
      const calls: Array<{ url: string; body: string }> = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init: RequestInit) => {
          calls.push({ url, body: String(init.body) });
          if (calls.length === 1)
            return Response.json({ error: "rejected" }, { status });
          expect(new Headers(init.headers).get("authorization")).toBe(
            `Bearer ${key}`,
          );
          return Response.json({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    changes: [
                      { sectionId, field: "title", value: "Legacy key works" },
                    ],
                    summary: "Updated heading",
                  }),
                },
              },
            ],
            usage: {
              prompt_tokens: 300,
              completion_tokens: 500,
              cost: 0.000295,
            },
          });
        }),
      );
      const response = await app.request(
        "/api/ai/generate",
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            document,
            prompt: "Improve my heading",
            selection: { sectionId, field: "title" },
          }),
        },
        { BYOK_ENCRYPTION_KEY: encryptionKey },
      );
      expect(calls[0].url).toBe(
        "https://opencode.ai/inference/openai/v1/chat/completions",
      );
      expect(calls).toHaveLength(retry ? 2 : 1);
      expect(response.status).toBe(retry ? 200 : 503);
      if (retry) {
        expect(calls[1].url).toBe(
          "https://opencode.ai/zen/v1/chat/completions",
        );
        expect(calls[1].body).toBe(calls[0].body);
        expect((await store.get<any>("ai:pool:paid")).totalMoney).toBe(295);
        expect((await response.json()).document.sections[0].title).toBe(
          "Legacy key works",
        );
      }
    },
  );
  it("stores Zen keys privately, pins paid prices and sends GLM thinking with enough output", async () => {
    const store = new MemoryStore(),
      app = createApp(store);
    const admin = await session(store, "admin", true),
      student = await session(store, "student");
    const saved = await app.request(
      "/api/admin/ai/config",
      {
        method: "PATCH",
        headers: admin,
        body: JSON.stringify({
          providers: [
            {
              ...poolPresets[0],
              enabled: true,
              apiKey: "zen-test-secret-never-return",
              tier: "free",
              inputCostMicrosPerMillion: 1,
              outputCostMicrosPerMillion: 1,
            },
          ],
          pool: {
            routingStrategy: "priority",
            paidEnabled: true,
            paidDailyBudgetMicros: 9_000_000,
            paidTotalBudgetMicros: 9_000_000,
          },
        }),
      },
      { BYOK_ENCRYPTION_KEY: encryptionKey },
    );
    expect(saved.status).toBe(200);
    const text = await saved.text();
    expect(text).not.toContain("zen-test-secret");
    expect(JSON.parse(text).config.providers[0]).toMatchObject({
      hasApiKey: true,
      tier: "paid",
      inputCostMicrosPerMillion: 150_000,
      outputCostMicrosPerMillion: 500_000,
      maxOutputTokens: 16_384,
      selectionMaxOutputTokens: 8_192,
    });
    const document = getTemplate("cobalt").document,
      sectionId = document.sections[0].id;
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe(
        "https://opencode.ai/inference/openai/v1/chat/completions",
      );
      expect(new Headers(init.headers).get("authorization")).toBe(
        "Bearer zen-test-secret-never-return",
      );
      expect(JSON.parse(String(init.body))).toMatchObject({
        model: "glm-5.3-flash",
        max_tokens: 8_192,
        thinking: { type: "enabled" },
        reasoning_effort: "low",
        temperature: 1,
        response_format: { type: "json_object" },
      });
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                changes: [
                  { sectionId, field: "title", value: "A new heading" },
                ],
                summary: "Updated heading",
              }),
            },
          },
        ],
        usage: { prompt_tokens: 300, completion_tokens: 500, cost: 0.000295 },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await app.request(
      "/api/ai/generate",
      {
        method: "POST",
        headers: student,
        body: JSON.stringify({
          document,
          prompt: "Improve my heading",
          selection: { sectionId, field: "title" },
        }),
      },
      { BYOK_ENCRYPTION_KEY: encryptionKey },
    );
    expect(result.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((await store.get<any>("ai:pool:paid")).totalMoney).toBe(295);
    for (const model of ["glm-5.3-flash-free", "gpt-6-luna", "unknown-model"]) {
      const rejected = await app.request("/api/admin/ai/config", {
        method: "PATCH",
        headers: admin,
        body: JSON.stringify({
          providers: [{ ...poolPresets[0], models: [model] }],
        }),
      });
      expect(rejected.status).toBe(400);
    }
  });
  it("completes 60 authenticated same-network edits through D1 with upstream 429 failover and compact prompts", async () => {
    const { db, sqlite, store } = await sqliteD1();
    try {
      const headers = await Promise.all(
        Array.from({ length: 60 }, (_, i) => session(store, `student${i}`)),
      );
      const key = await encryptSecret(
        "test-provider-key-not-real",
        encryptionKey,
      );
      await store.put("admin:ai:config", {
        providers: [
          { ...entry("groq", "groq"), encryptedApiKey: key },
          { ...entry("scaleway", "scaleway"), encryptedApiKey: key },
        ],
        pool: { queueWaitMs: 0 },
      });
      const document = structuredClone(getTemplate("cobalt").document);
      const sectionId = document.sections[0].id;
      document.sections.push({
        ...document.sections[0],
        id: "unrelated",
        body: "UNRELATED_SECTION_SHOULD_NOT_BE_SENT",
      });
      let requests = 0,
        rateLimited = 0;
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init: RequestInit) => {
          requests++;
          expect(new Headers(init.headers).get("authorization")).toBe(
            "Bearer test-provider-key-not-real",
          );
          expect(String(init.body)).not.toContain(
            "UNRELATED_SECTION_SHOULD_NOT_BE_SENT",
          );
          expect(JSON.parse(String(init.body)).max_tokens).toBe(1024);
          if (url.includes("groq")) {
            rateLimited++;
            return Response.json(
              { error: "limited" },
              { status: 429, headers: { "Retry-After": "60" } },
            );
          }
          return Response.json({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    changes: [
                      { sectionId, field: "title", value: "Updated heading" },
                    ],
                    summary: "Updated heading.",
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 300, completion_tokens: 50 },
          });
        }),
      );
      const responses = await Promise.all(
        headers.map((header) =>
          createApp(new D1Store(db)).request(
            "/api/ai/generate",
            {
              method: "POST",
              headers: header,
              body: JSON.stringify({
                document,
                prompt: "Improve this heading",
                selection: { sectionId, field: "title" },
              }),
            },
            { BYOK_ENCRYPTION_KEY: encryptionKey },
          ),
        ),
      );
      expect(responses.map((r) => r.status)).toEqual(Array(60).fill(200));
      for (const response of responses) {
        const payload = await response.json();
        expect(payload.document.sections[0].title).toBe("Updated heading");
        expect(payload.document.sections.at(-1).body).toBe(
          "UNRELATED_SECTION_SHOULD_NOT_BE_SENT",
        );
      }
      expect(requests).toBe(60 + rateLimited);
      expect((await store.get<any>("ai:pool:requests")).daily.requests).toBe(
        60,
      );
    } finally {
      sqlite.close();
    }
  });

  it("shares allowance and switching between CV extraction and editing, and keeps admin keys private", async () => {
    const store = new MemoryStore(),
      app = createApp(store);
    const admin = await session(store, "admin", true),
      student = await session(store, "student");
    const config = {
      providers: [
        {
          ...entry("groq-one", "groq"),
          apiKey: "test-secret-never-return",
          models: ["openai/gpt-oss-120b"],
        },
      ],
      pool: { userDailyRequests: 1 },
    };
    const saved = await app.request(
      "/api/admin/ai/config",
      { method: "PATCH", headers: admin, body: JSON.stringify(config) },
      { BYOK_ENCRYPTION_KEY: encryptionKey },
    );
    expect(saved.status).toBe(200);
    expect(await saved.text()).not.toContain("test-secret");
    const stored = await store.get<any>("admin:ai:config");
    expect(stored.providers[0].encryptedApiKey).not.toContain("test-secret");
    const profile = studentProfileSchema.parse({ version: 1, name: "Alex" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          choices: [
            { message: { content: JSON.stringify({ profile, warnings: [] }) } },
          ],
          usage: { prompt_tokens: 100, completion_tokens: 100 },
        }),
      ),
    );
    const extracted = await app.request(
      "/api/ai/extract-cv",
      {
        method: "POST",
        headers: student,
        body: JSON.stringify({ text: "Alex\nComputer science" }),
      },
      { BYOK_ENCRYPTION_KEY: encryptionKey },
    );
    expect(extracted.status).toBe(200);
    const edited = await app.request(
      "/api/ai/generate",
      {
        method: "POST",
        headers: student,
        body: JSON.stringify({
          document: getTemplate("cobalt").document,
          prompt: "Improve intro",
        }),
      },
      { BYOK_ENCRYPTION_KEY: encryptionKey },
    );
    expect(edited.status).toBe(429);
    expect(await edited.json()).toMatchObject({ code: "ai_user_limit" });
    const forbidden = await app.request("/api/admin/ai/status", {
      headers: student,
    });
    expect(forbidden.status).toBe(403);
    const status = await app.request("/api/admin/ai/status", {
      headers: admin,
    });
    expect(await status.json()).toMatchObject({
      requests: { requests: 1, active: 0 },
    });
    const switched = await app.request(
      "/api/admin/ai/config",
      {
        method: "PATCH",
        headers: admin,
        body: JSON.stringify({
          providers: [{ ...entry("groq-one", "scaleway") }],
        }),
      },
      { BYOK_ENCRYPTION_KEY: encryptionKey },
    );
    expect(switched.status).toBe(200);
    expect(
      (await store.get<any>("admin:ai:config")).providers[0].encryptedApiKey,
    ).toBeNull();
  });

  it("rejects duplicate route IDs and paid routes without prices", async () => {
    const store = new MemoryStore(),
      app = createApp(store),
      headers = await session(store, "admin", true);
    for (const providers of [
      [entry("same", "groq"), entry("same", "scaleway")],
      [{ ...entry("paid", "groq"), tier: "paid" }],
    ]) {
      const response = await app.request("/api/admin/ai/config", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ providers }),
      });
      expect(response.status).toBe(400);
    }
  });
});
