import { afterEach, expect, it, vi } from "vitest";
import { createApp } from "../server/app";
import { MemoryStore } from "../server/store";
import { poolStatus, runSocietyPool } from "../server/ai-pool";
import { sqliteD1 } from "./sqlite-d1";

afterEach(() => vi.restoreAllMocks());

it("admits 210 same-network auth attempts but retains the independent email cap and retry time", async () => {
  vi.spyOn(Date, "now").mockReturnValue(1_800_000_010_000);
  const app = createApp(new MemoryStore());
  const attempt = (email: string) =>
    app.request("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": "192.0.2.1",
      },
      body: JSON.stringify({ email, password: "Incorrect password 123" }),
    });
  const attempts = await Promise.all(
    Array.from({ length: 210 }, (_, i) =>
      attempt(`student${i % 70}@example.test`),
    ),
  );
  expect(attempts.every((r) => r.status === 401)).toBe(true);
  for (let i = 0; i < 12; i++)
    expect((await attempt("student0@example.test")).status).toBe(401);
  const rejected = await attempt("student0@example.test");
  expect(rejected.status).toBe(429);
  expect(Number(rejected.headers.get("Retry-After"))).toBeGreaterThan(0);
  expect((await attempt("another@example.test")).status).toBe(401);
});

it("serves a 70-student AI burst through SQLite without exceeding 60 active requests or double-counting", async () => {
  const { store, sqlite } = await sqliteD1();
  let active = 0,
    peak = 0;
  const routes = [
    {
      id: "test",
      provider: "groq" as const,
      name: "Test",
      enabled: true,
      models: ["test"],
      maxConcurrent: 60,
      requestsPerMinute: 1000,
      requestsPerDay: 3000,
      tokensPerMinute: 1_000_000,
      tokensPerDay: 10_000_000,
      maxOutputTokens: 256,
    },
  ];
  try {
    const results = await Promise.all(
      Array.from({ length: 70 }, (_, i) =>
        runSocietyPool({
          store,
          userId: `workshop-${i}`,
          routes,
          messages: [{ role: "user", content: "Improve my heading" }],
          settings: { queueWaitMs: 15_000 },
          available: () => true,
          valid: () => true,
          call: async () => {
            peak = Math.max(peak, ++active);
            await new Promise((r) => setTimeout(r, 100));
            active--;
            return {
              ok: true,
              usage: { prompt_tokens: 20, completion_tokens: 10 },
            };
          },
        }),
      ),
    );
    expect(results).toHaveLength(70);
    expect(peak).toBeLessThanOrEqual(60);
    const status = await poolStatus(store, routes);
    expect(status.requests.requests).toBe(70);
    expect(status.requests.active).toBe(0);
    expect(status.providers[0].requests).toBe(70);
  } finally {
    sqlite.close();
  }
}, 30_000);

it("distinguishes daily AI exhaustion from a temporary busy pool and refunds the student", async () => {
  const store = new MemoryStore();
  const options = {
    store,
    userId: "first",
    routes: [
      {
        id: "test",
        provider: "groq" as const,
        name: "Test",
        enabled: true,
        models: ["test"],
      },
    ],
    messages: [{ role: "user", content: "Hello" }],
    settings: { dailyRequests: 1 },
    available: () => true,
    valid: () => true,
    call: async () => ({}),
  };
  await runSocietyPool(options);
  await expect(
    runSocietyPool({ ...options, userId: "second" }),
  ).rejects.toMatchObject({ code: "ai_global_limit" });
  expect((await store.get<any>("ai:pool:user:second")).daily.requests).toBe(0);
});
