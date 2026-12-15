import { describe, expect, it, vi } from "vitest";
import { MemoryStore, type Store } from "../server/store";
import { poolPresets } from "../shared/ai-pool";
import {
  poolStatus,
  ProviderFailure,
  runSocietyPool,
  type PoolRoute,
} from "../server/ai-pool";
import { sqliteD1 } from "./sqlite-d1";

const zen: PoolRoute = {
  ...poolPresets[0],
  models: [...poolPresets[0].models],
  enabled: true,
};
const backup: PoolRoute = {
  id: "backup",
  provider: "groq",
  name: "Free backup",
  enabled: true,
  models: ["openai/gpt-oss-120b"],
  priority: 20,
  maxConcurrent: 60,
  requestsPerMinute: 1_000,
  tokensPerMinute: 1_000_000,
  requestsPerDay: 3_000,
  tokensPerDay: 10_000_000,
  maxOutputTokens: 256,
};
const answer = {
  response: "valid",
  usage: { prompt_tokens: 80, completion_tokens: 20, cost: 0.000022 },
};
const options = (store: Store) => ({
  store,
  routes: [backup, zen],
  userId: "student",
  messages: [{ role: "user", content: "Rewrite the heading" }],
  settings: {
    routingStrategy: "priority" as const,
    paidEnabled: true,
    paidDailyBudgetMicros: 9_000_000,
    paidTotalBudgetMicros: 9_000_000,
    queueWaitMs: 0,
  },
  available: () => true,
  valid: (raw: unknown) => raw === answer,
  call: async () => answer,
});

describe("Zen workshop routing and $9 budget", () => {
  it("waits for in-flight budget reservations to settle without exceeding the cap", async () => {
    const store = new MemoryStore(),
      config = options(store);
    let peakMoney = 0;
    const ids: string[] = [];
    await Promise.all(
      Array.from({ length: 3 }, (_, i) =>
        runSocietyPool({
          ...config,
          userId: `budget-queue-${i}`,
          selection: true,
          settings: {
            ...config.settings,
            queueWaitMs: 5000,
            paidDailyBudgetMicros: 5000,
            paidTotalBudgetMicros: 5000,
          },
          call: async (route) => {
            ids.push(route.id);
            peakMoney = Math.max(
              peakMoney,
              (await poolStatus(store, [zen])).paid.totalMoney,
            );
            await new Promise((resolve) => setTimeout(resolve, 30));
            return answer;
          },
        }),
      ),
    );
    expect(ids).toEqual([zen.id, zen.id, zen.id]);
    expect(peakMoney).toBeLessThanOrEqual(5000);
    expect((await poolStatus(store, [zen])).paid.totalMoney).toBe(66);
  });
  it("queues 70 students through the 20-request Zen limit with no lost requests", async () => {
    const { store, sqlite } = await sqliteD1();
    try {
      let active = 0,
        peak = 0,
        completed = 0;
      const config = options(store);
      await Promise.all(
        Array.from({ length: 70 }, (_, i) =>
          runSocietyPool({
            ...config,
            userId: `queued-student-${i}`,
            routes: [zen],
            settings: { ...config.settings, queueWaitMs: 10_000 },
            call: async () => {
              active++;
              peak = Math.max(peak, active);
              await new Promise((resolve) => setTimeout(resolve, 150));
              active--;
              completed++;
              return answer;
            },
          }),
        ),
      );
      expect(completed).toBe(70);
      expect(peak).toBeGreaterThan(1);
      expect(peak).toBeLessThanOrEqual(20);
      const status = await poolStatus(store, [zen]);
      expect(status.requests.requests).toBe(70);
      expect(status.paid.totalMoney).toBe(70 * 22);
      expect(status.paid.active).toBe(0);
    } finally {
      sqlite.close();
    }
  }, 15_000);
  it("still tries a backup when the primary stays busy at the end of the queue window", async () => {
    const store = new MemoryStore();
    await runSocietyPool(options(store));
    const key = "ai:pool:provider:opencode-zen";
    const ledger = await store.get<any>(key);
    await store.put(key, {
      ...ledger,
      active: { anotherStudent: Date.now() + 120_000 },
    });
    const config = options(store),
      call = vi.fn(async () => answer);
    await runSocietyPool({
      ...config,
      routes: [{ ...zen, maxConcurrent: 1 }, backup],
      settings: { ...config.settings, queueWaitMs: 100 },
      call,
    });
    expect((call.mock.calls as unknown[][])[0][0]).toMatchObject({
      id: "backup",
    });
  });
  it("uses the paid primary before free routes and reconciles actual charges", async () => {
    const store = new MemoryStore();
    const call = vi.fn(async () => answer);
    await runSocietyPool({ ...options(store), call, selection: true });
    expect(call.mock.calls).toHaveLength(1);
    expect((call.mock.calls as unknown[][])[0][0]).toMatchObject({
      id: "zen-primary",
    });
    expect((call.mock.calls as unknown[][])[0][3]).toBe(8_192);
    expect((await poolStatus(store, [zen])).paid).toMatchObject({
      money: 22,
      totalMoney: 22,
      active: 0,
    });
  });

  it.each([401, 402, 429, 503])(
    "falls back independently when Zen returns %s",
    async (status) => {
      const store = new MemoryStore();
      const ids: string[] = [];
      await runSocietyPool({
        ...options(store),
        call: async (route) => {
          ids.push(route.id);
          if (route.id === zen.id) throw new ProviderFailure(status, 60_000);
          return answer;
        },
      });
      expect(ids).toEqual(["zen-primary", "backup"]);
      const { paid, requests } = await poolStatus(store, [zen]);
      expect(requests.requests).toBe(1);
      expect(paid.active).toBe(0);
      if (status < 500) expect(paid.money).toBe(0);
      else expect(paid.money).toBeGreaterThan(0); // uncertain upstream billing
    },
  );

  it("aborts a stalled primary, retains its reservation and uses the free backup", async () => {
    const store = new MemoryStore();
    let signal: AbortSignal | undefined;
    await runSocietyPool({
      ...options(store),
      routes: [{ ...zen, requestTimeoutMs: 100 }, backup],
      call: async (route, _model, _messages, _max, abort) => {
        if (route.id !== zen.id) return answer;
        signal = abort;
        return new Promise<never>(() => {});
      },
    });
    expect(signal?.aborted).toBe(true);
    expect((await poolStatus(store, [zen])).paid.totalMoney).toBeGreaterThan(0);
  });

  it("preserves the non-renewing cap across midnight and key/model changes", async () => {
    const store = new MemoryStore();
    await runSocietyPool(options(store));
    const ledger = await store.get<any>("ai:pool:paid");
    await store.put("ai:pool:paid", { ...ledger, totalMoney: 9_000_000 });
    const call = vi.fn(async () => answer);
    await runSocietyPool({
      ...options(store),
      routes: [
        { ...zen, id: "replacement-key", models: ["deepseek-v4.1-flash"] },
        backup,
      ],
      clock: () => Date.now() + 86_400_000,
      call,
    });
    expect((call.mock.calls as unknown[][])[0][0]).toMatchObject({
      id: "backup",
    });
    const status = await poolStatus(store, [], Date.now() + 86_400_000);
    expect(status.paid).toMatchObject({ money: 0, totalMoney: 9_000_000 });
  });

  it("does not spend paid credit when disabled or already at the daily cap", async () => {
    for (const settings of [
      { paidEnabled: false },
      { paidDailyBudgetMicros: 0 },
    ]) {
      const config = options(new MemoryStore());
      const call = vi.fn(async () => answer);
      await runSocietyPool({
        ...config,
        settings: { ...config.settings, ...settings },
        call,
      });
      expect((call.mock.calls as unknown[][])[0][0]).toMatchObject({
        id: "backup",
      });
    }
  });

  it("atomically admits a 70-person D1 burst without crossing the remaining $9 budget", async () => {
    const { store, sqlite } = await sqliteD1();
    try {
      await runSocietyPool(options(store));
      const ledger = await store.get<any>("ai:pool:paid");
      await store.put("ai:pool:paid", {
        ...ledger,
        daily: { ...ledger.daily, money: 8_990_000 },
        totalMoney: 8_990_000,
      });
      let paidCalls = 0;
      const config = options(store);
      await Promise.all(
        Array.from({ length: 70 }, (_, i) =>
          runSocietyPool({
            ...config,
            userId: `attendee-${i}`,
            routes: [{ ...zen, maxConcurrent: 60 }, backup],
            settings: { ...config.settings, queueWaitMs: 2_000 },
            call: async (route) => {
              if (route.id === zen.id) {
                paidCalls++;
                await new Promise((resolve) => setTimeout(resolve, 20));
                return {
                  ...answer,
                  usage: {
                    prompt_tokens: 80,
                    completion_tokens: 16_384,
                    cost: 0.008204,
                  },
                };
              }
              return answer;
            },
            valid: () => true,
          }),
        ),
      );
      expect(paidCalls).toBe(1);
      const { paid, requests } = await poolStatus(store, [zen]);
      expect(paid.money).toBe(8_998_204);
      expect(paid.totalMoney).toBeLessThanOrEqual(9_000_000);
      expect(paid.active).toBe(0);
      expect(requests.requests).toBe(71);
    } finally {
      sqlite.close();
    }
  }, 15_000);
});
