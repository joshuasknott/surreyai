import { afterEach, describe, expect, it, vi } from "vitest";
import { sqliteD1 } from "./sqlite-d1";
import { D1Store, MemoryStore, type Store } from "../server/store";
import {
  inputTokenBound,
  poolStatus,
  ProviderFailure,
  retryAfterMs,
  runSocietyPool,
  type PoolRoute,
} from "../server/ai-pool";

const messages = [
  { role: "user", content: "Rewrite the selected portfolio heading." },
];
const result = {
  response: '{"ok":true}',
  usage: { prompt_tokens: 80, completion_tokens: 20 },
};
const route = (id: string, extra: Partial<PoolRoute> = {}): PoolRoute => ({
  id,
  provider: "groq",
  quotaGroup: id,
  name: id,
  enabled: true,
  models: ["model"],
  maxConcurrent: 60,
  requestsPerMinute: 1000,
  requestsPerDay: 10000,
  tokensPerMinute: 1_000_000,
  tokensPerDay: 10_000_000,
  maxOutputTokens: 256,
  ...extra,
});
const base = (store: Store, routes: PoolRoute[]) => ({
  store,
  routes,
  userId: "student",
  messages,
  available: () => true,
  call: async () => result,
  valid: (r: unknown) => r === result,
  settings: { queueWaitMs: 0 },
});
afterEach(() => vi.restoreAllMocks());

describe("Society AI pool accounting and failover", () => {
  it("leaves an attempt for paid fallback when many free providers fail", async () => {
    const routes = Array.from({ length: 8 }, (_, i) => route(`free${i}`));
    routes.push(
      route("paid", {
        tier: "paid",
        inputCostMicrosPerMillion: 1,
        outputCostMicrosPerMillion: 1,
      }),
    );
    const call = vi.fn(async (r: PoolRoute) => {
      if (r.tier !== "paid") throw new ProviderFailure(429);
      return result;
    });
    await runSocietyPool({
      ...base(new MemoryStore(), routes),
      call,
      settings: { paidEnabled: true, queueWaitMs: 0, maxAttempts: 6 },
    });
    expect(call).toHaveBeenCalledTimes(6);
    expect(call.mock.calls.at(-1)?.[0].id).toBe("paid");
  });

  it("cannot reset a newer daily allowance with a delayed request from before midnight", async () => {
    const store = new MemoryStore(),
      routes = [route("free")];
    const now = Date.now();
    await runSocietyPool({
      ...base(store, routes),
      settings: { userDailyRequests: 1 },
      clock: () => now + 86_400_000,
    });
    await expect(
      runSocietyPool({
        ...base(store, routes),
        settings: { userDailyRequests: 1 },
        clock: () => now,
      }),
    ).rejects.toMatchObject({ code: "ai_user_limit" });
  });
  it("respects Retry-After, shares cooldown across keys, and never spends paid capacity while free works", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const store = new MemoryStore();
    const routes = [
      route("a", { quotaGroup: "same" }),
      route("b", { quotaGroup: "same" }),
      route("c"),
      route("paid", {
        tier: "paid",
        inputCostMicrosPerMillion: 150_000,
        outputCostMicrosPerMillion: 600_000,
      }),
    ];
    const calls: string[] = [];
    const call = async (r: PoolRoute) => {
      calls.push(r.id);
      if (r.id === "a") throw new ProviderFailure(429, 120_000);
      return result;
    };
    await runSocietyPool({
      ...base(store, routes),
      call,
      settings: { paidEnabled: true, queueWaitMs: 0 },
    });
    await runSocietyPool({ ...base(store, routes), userId: "student2", call });
    expect(calls).toEqual(["a", "c", "c"]);
    const status = await poolStatus(store, routes);
    expect(status.providers[0].tokens).toBe(0);
    expect(status.providers[0].cooldownUntil).toBeGreaterThan(
      Date.now() + 110_000,
    );
    expect(status.paid.money).toBe(0);
    expect(retryAfterMs("12", 0)).toBe(12000);
    expect(retryAfterMs("Thu, 01 Jan 1970 00:01:00 GMT", 0)).toBe(60000);
  });

  it("reconciles actual tokens and neurons, and refunds a failed student edit", async () => {
    const store = new MemoryStore(),
      routes = [route("cf", { provider: "workers-ai", dailyLimit: 9000 })];
    await runSocietyPool(base(store, routes));
    let status = await poolStatus(store, routes);
    expect(status.providers[0]).toMatchObject({
      tokens: 100,
      neurons: 2,
      active: 0,
      successes: 1,
    });
    await expect(
      runSocietyPool({
        ...base(store, routes),
        userId: "failure",
        call: async () => {
          throw new ProviderFailure(401);
        },
      }),
    ).rejects.toMatchObject({ status: 503 });
    status = await poolStatus(store, routes);
    expect(status.requests.requests).toBe(1);
    expect((await store.get<any>("ai:pool:user:failure")).daily.requests).toBe(
      0,
    );
    expect(status.requests.active).toBe(0);
  });

  it("keeps unknown timeout costs reserved and switches to another provider", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const store = new MemoryStore(),
      routes = [
        route("hung", {
          tier: "paid",
          inputCostMicrosPerMillion: 1_000_000,
          outputCostMicrosPerMillion: 1_000_000,
        }),
        route("backup", {
          tier: "paid",
          inputCostMicrosPerMillion: 1_000_000,
          outputCostMicrosPerMillion: 1_000_000,
        }),
      ];
    await runSocietyPool({
      ...base(store, routes),
      settings: { paidEnabled: true, queueWaitMs: 0, requestTimeoutMs: 100 },
      call: async (r) => (r.id === "hung" ? new Promise(() => {}) : result),
    });
    const status = await poolStatus(store, routes);
    expect(status.providers[0].tokens).toBe(inputTokenBound(messages) + 256);
    expect(status.paid.money).toBe(inputTokenBound(messages) + 256 + 100);
  });

  it("bounds malformed-result retries and charges provider usage while refunding student requests", async () => {
    const store = new MemoryStore(),
      routes = [route("invalid")];
    const call = vi.fn(async () => ({
      usage: { prompt_tokens: 80, completion_tokens: 20 },
    }));
    await expect(
      runSocietyPool({ ...base(store, routes), call }),
    ).rejects.toMatchObject({ code: "ai_result_invalid" });
    expect(call).toHaveBeenCalledTimes(2);
    const status = await poolStatus(store, routes);
    expect(status.providers[0].tokens).toBe(200);
    expect(status.requests.requests).toBe(0);
  });

  it("queues a 60-person burst across only four free slots without using paid fallback", async () => {
    const store = new MemoryStore();
    const routes = [
      route("free", { maxConcurrent: 4 }),
      route("paid", {
        tier: "paid",
        inputCostMicrosPerMillion: 1,
        outputCostMicrosPerMillion: 1,
      }),
    ];
    let active = 0,
      peak = 0,
      paid = 0;
    const outcomes = await Promise.allSettled(
      Array.from({ length: 60 }, (_, i) =>
        runSocietyPool({
          ...base(store, routes),
          userId: `student${i}`,
          settings: { queueWaitMs: 15_000, paidEnabled: true },
          call: async (r) => {
            if (r.tier === "paid") paid++;
            active++;
            peak = Math.max(peak, active);
            await new Promise((r) => setTimeout(r, 20));
            active--;
            return result;
          },
        }),
      ),
    );
    expect(outcomes.filter((r) => r.status === "rejected")).toEqual([]);
    expect(peak).toBeLessThanOrEqual(4);
    expect(paid).toBe(0);
    expect((await poolStatus(store, routes)).requests).toMatchObject({
      requests: 60,
      active: 0,
    });
  });

  it("enforces a paid cap atomically under 60 independent D1 clients", async () => {
    const { db, sqlite, store } = await sqliteD1();
    try {
      const routes = [
        route("paid", {
          tier: "paid",
          inputCostMicrosPerMillion: 1_000_000,
          outputCostMicrosPerMillion: 1_000_000,
        }),
      ];
      const perCall = inputTokenBound(messages) + 256;
      let calls = 0;
      const outcomes = await Promise.allSettled(
        Array.from({ length: 60 }, (_, i) =>
          runSocietyPool({
            ...base(new D1Store(db), routes),
            userId: `person${i}`,
            settings: {
              paidEnabled: true,
              paidDailyBudgetMicros: perCall * 10,
              queueWaitMs: 0,
            },
            // Omitted usage must retain the entire reservation, not be estimated down.
            call: async () => {
              calls++;
              return { response: "ok" };
            },
            valid: () => true,
          }),
        ),
      );
      expect(calls).toBe(10);
      expect(outcomes.filter((r) => r.status === "fulfilled")).toHaveLength(10);
      const status = await poolStatus(store, routes);
      expect(status.paid.money).toBe(perCall * 10);
      expect(status.requests).toMatchObject({ requests: 10, active: 0 });
      expect(status.providers[0].active).toBe(0);
    } finally {
      sqlite.close();
    }
  });

  it("blocks duplicate in-flight requests from one student and respects daily reset without resetting a trial", async () => {
    const store = new MemoryStore(),
      routes = [route("trial", { totalTokens: 500 })];
    let release!: () => void;
    const started = new Promise<void>((r) => {
      release = r;
    });
    const first = runSocietyPool({
      ...base(store, routes),
      call: async () => {
        await started;
        return result;
      },
    });
    await vi.waitFor(async () =>
      expect(
        (await store.get<any>("ai:pool:user:student"))?.daily.requests,
      ).toBe(1),
    );
    await expect(runSocietyPool(base(store, routes))).rejects.toMatchObject({
      code: "ai_user_busy",
    });
    release();
    await first;
    // A new day resets request quotas, but a non-renewing trial stays consumed.
    await runSocietyPool({
      ...base(store, routes),
      clock: () => Date.now() + 86_400_000,
    });
    await expect(
      runSocietyPool({
        ...base(store, routes),
        clock: () => Date.now() + 2 * 86_400_000,
      }),
    ).rejects.toMatchObject({ code: "society_ai_unavailable" });
  });

  it("never enables paid calls from a student request or when the budget is zero", async () => {
    const routes = [
      route("paid", {
        tier: "paid",
        inputCostMicrosPerMillion: 1,
        outputCostMicrosPerMillion: 1,
      }),
    ];
    const call = vi.fn(async () => result);
    for (const settings of [
      { paidEnabled: false },
      { paidEnabled: true, paidDailyBudgetMicros: 0 },
    ]) {
      await expect(
        runSocietyPool({ ...base(new MemoryStore(), routes), settings, call }),
      ).rejects.toMatchObject({ status: 503 });
    }
    expect(call).not.toHaveBeenCalled();
  });

  it("simulates 60 students making 30 edits over two hours with exhaustion, 429s and paid fallback", async () => {
    const { db, sqlite, store } = await sqliteD1();
    try {
      // These are controlled simulated quotas, not claims about live accounts.
      const routes = [
        route("free-a", { requestsPerDay: 500 }),
        route("free-b", { requestsPerDay: 500 }),
        route("paid", {
          tier: "paid",
          inputCostMicrosPerMillion: 150_000,
          outputCostMicrosPerMillion: 600_000,
        }),
      ];
      let time = Date.UTC(2026, 9, 27, 19),
        calls = 0,
        freeCalls = 0,
        paidCalls = 0;
      const outcomes: PromiseSettledResult<unknown>[] = [];
      for (let round = 0; round < 30; round++) {
        outcomes.push(
          ...(await Promise.allSettled(
            Array.from({ length: 60 }, (_, student) =>
              runSocietyPool({
                ...base(new D1Store(db), routes),
                userId: `student-${student}`,
                clock: () => time,
                settings: {
                  paidEnabled: true,
                  paidDailyBudgetMicros: 5_000_000,
                  queueWaitMs: 0,
                },
                call: async (r) => {
                  calls++;
                  if (r.tier === "paid") paidCalls++;
                  else freeCalls++;
                  if (r.tier !== "paid" && calls % 41 === 0)
                    throw new ProviderFailure(429, 60_000);
                  // Invalid structured output should trigger another attempt, not a bad edit.
                  if (calls % 59 === 0)
                    return { usage: result.usage, response: "malformed" };
                  return result;
                },
              }),
            ),
          )),
        );
        time += 4 * 60_000;
      }
      const status = await poolStatus(store, routes, time);
      expect(outcomes.filter((r) => r.status === "rejected")).toEqual([]);
      expect(outcomes).toHaveLength(1800);
      expect(status.requests).toMatchObject({ requests: 1800, active: 0 });
      expect(freeCalls).toBeGreaterThan(0);
      expect(paidCalls).toBeGreaterThan(0);
      expect(status.providers[0].requests).toBeLessThanOrEqual(500);
      expect(status.providers[1].requests).toBeLessThanOrEqual(500);
      expect(status.paid.money).toBeLessThanOrEqual(5_000_000);
      console.info(
        `Workshop simulation: 1800/1800 edits; ${freeCalls} free attempts, ${paidCalls} paid attempts; simulated paid usage $${(status.paid.money / 1_000_000).toFixed(6)}; zero leaked slots.`,
      );
    } finally {
      sqlite.close();
    }
  }, 60_000);
});
