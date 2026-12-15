import type { Store } from "./store";
import { zenPrices } from "../shared/opencode-zen";
import {
  poolSettingsSchema,
  routeLimitsSchema,
  type PoolSettings,
  type RouteLimits,
} from "../shared/ai-pool";

export class PoolError extends Error {
  constructor(
    readonly status: 400 | 413 | 429 | 502 | 503,
    readonly code: string,
    message: string,
    readonly retryAfter = 0,
  ) {
    super(message);
  }
}
export class ProviderFailure extends Error {
  constructor(
    readonly status: number,
    readonly retryAfterMs = 0,
  ) {
    super("AI provider request failed");
  }
}
export type PoolRoute = Partial<RouteLimits> & {
  id: string;
  name: string;
  enabled: boolean;
  models: string[];
  encryptedApiKey?: string | null;
  reasoning?: boolean;
  maxInputTokens?: number;
  maxOutputTokens?: number;
  maxRequestTokens?: number;
  dailyLimit?: number;
  userDailyLimit?: number;
  inputNeuronsPerMillion?: number;
  outputNeuronsPerMillion?: number;
};
type Messages = Array<{ role: string; content: string }>;
type Counters = {
  requests: number;
  tokens: number;
  neurons: number;
  money: number;
};
type Ledger = {
  day: number;
  minute: number;
  daily: Counters;
  minuteTokens: number;
  minuteRequests: number;
  totalTokens: number;
  totalMoney: number;
  active: Record<string, number>;
  cooldownUntil: number;
  lastError?: string;
  successes: number;
  failures: number;
};
const zero = (): Counters => ({ requests: 0, tokens: 0, neurons: 0, money: 0 });
const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
const dayOf = (time: number) => Math.floor(time / 86_400_000);

function currentLedger(previous: Ledger | null, time: number): Ledger {
  const day = dayOf(time),
    minute = Math.floor(time / 60_000);
  const state: Ledger = previous
    ? structuredClone(previous)
    : {
        day,
        minute,
        daily: zero(),
        minuteTokens: 0,
        minuteRequests: 0,
        totalTokens: 0,
        totalMoney: 0,
        active: {},
        cooldownUntil: 0,
        successes: 0,
        failures: 0,
      };
  // Migrate pre-workshop ledgers without losing existing paid reservations.
  state.totalMoney ??= state.daily.money;
  if (state.day < day) {
    state.day = day;
    state.daily = zero();
    state.successes = 0;
    state.failures = 0;
  }
  if (state.minute < minute) {
    state.minute = minute;
    state.minuteTokens = 0;
    state.minuteRequests = 0;
  }
  // Expired leases release concurrency only. Unknown bills remain reserved.
  for (const [id, expires] of Object.entries(state.active))
    if (expires <= time) delete state.active[id];
  return state;
}

// D1-backed compare-and-swap, not a process-local lock. Contention is not a quota failure.
async function mutate<T>(
  store: Store,
  key: string,
  time: number,
  fn: (state: Ledger) => T,
): Promise<T> {
  for (let attempt = 0; attempt < 128; attempt++) {
    const previous = await store.get<Ledger>(key);
    const state = currentLedger(previous, time);
    const result = fn(state);
    if (
      JSON.stringify(previous) === JSON.stringify(state) ||
      (await store.compareAndSwap(key, previous, state))
    )
      return result;
    await sleep(Math.min(40, 2 + attempt) * Math.random());
  }
  throw new PoolError(
    503,
    "ai_accounting_busy",
    "AI is busy. Please try again shortly.",
    2,
  );
}
type Reservation = {
  key: string;
  id: string;
  day: number;
  minute: number;
  amount: Counters;
};
type Limits = Partial<Counters> & {
  rpm?: number;
  tpm?: number;
  concurrency?: number;
  totalTokens?: number;
  totalMoney?: number;
};
type Claim = { reservation?: Reservation; waitMs?: number; reason?: string };
async function reserve(
  store: Store,
  key: string,
  amount: Counters,
  limits: Limits,
  time: number,
  leaseMs: number,
): Promise<Claim> {
  const id = crypto.randomUUID();
  return mutate(store, key, time, (s): Claim => {
    if (s.cooldownUntil > time)
      return { waitMs: s.cooldownUntil - time, reason: "cooldown" };
    for (const dimension of [
      "requests",
      "tokens",
      "neurons",
      "money",
    ] as const) {
      if (
        limits[dimension] !== undefined &&
        s.daily[dimension] + amount[dimension] > limits[dimension]!
      )
        return { reason: dimension };
    }
    if (
      limits.totalTokens &&
      s.totalTokens + amount.tokens > limits.totalTokens
    )
      return { reason: "totalTokens" };
    if (limits.totalMoney && s.totalMoney + amount.money > limits.totalMoney)
      return { reason: "totalMoney" };
    if (limits.tpm && amount.tokens > limits.tpm)
      return { reason: "requestTokens" };
    if (
      (limits.rpm && s.minuteRequests + amount.requests > limits.rpm) ||
      (limits.tpm && s.minuteTokens + amount.tokens > limits.tpm)
    )
      return { waitMs: 60_000 - (time % 60_000), reason: "minute" };
    if (
      limits.concurrency &&
      Object.keys(s.active).length >= limits.concurrency
    )
      return { waitMs: 250, reason: "concurrency" };
    for (const dimension of ["requests", "tokens", "neurons", "money"] as const)
      s.daily[dimension] += amount[dimension];
    s.minuteRequests += amount.requests;
    s.minuteTokens += amount.tokens;
    s.totalTokens += amount.tokens;
    s.totalMoney += amount.money;
    s.active[id] = time + leaseMs;
    return { reservation: { key, id, day: s.day, minute: s.minute, amount } };
  });
}
async function settle(
  store: Store,
  reservation: Reservation,
  actual: Counters,
  time: number,
  outcome?: { ok: boolean; cooldown?: number; code?: string },
) {
  await mutate(store, reservation.key, time, (s) => {
    // Idempotent settlement; an expired/settled lease cannot refund twice.
    if (!s.active[reservation.id]) return;
    delete s.active[reservation.id];
    if (s.day === reservation.day)
      for (const d of ["requests", "tokens", "neurons", "money"] as const)
        s.daily[d] = Math.max(
          0,
          s.daily[d] + actual[d] - reservation.amount[d],
        );
    if (s.minute === reservation.minute) {
      s.minuteTokens = Math.max(
        0,
        s.minuteTokens + actual.tokens - reservation.amount.tokens,
      );
      s.minuteRequests = Math.max(
        0,
        s.minuteRequests + actual.requests - reservation.amount.requests,
      );
    }
    s.totalTokens = Math.max(
      0,
      s.totalTokens + actual.tokens - reservation.amount.tokens,
    );
    s.totalMoney = Math.max(
      0,
      s.totalMoney + actual.money - reservation.amount.money,
    );
    if (outcome) {
      if (outcome.ok) s.successes++;
      else s.failures++;
      if (outcome.cooldown)
        s.cooldownUntil = Math.max(s.cooldownUntil, time + outcome.cooldown);
      if (outcome.code) s.lastError = outcome.code;
    }
  });
}

export function routeSettings(route: PoolRoute): RouteLimits {
  return routeLimitsSchema.parse({
    ...route,
    ...(routeProvider(route) === "opencode-zen"
      ? { tier: "paid", ...zenPrices(route.models) }
      : {}),
    ...(route.id === "workers-ai" && route.provider === undefined
      ? {
          requestsPerMinute: route.requestsPerMinute ?? 300,
          tokensPerMinute: route.tokensPerMinute ?? 1_000_000,
          requestsPerDay: route.requestsPerDay ?? 3_000,
          tokensPerDay: route.tokensPerDay ?? 10_000_000,
          maxConcurrent: route.maxConcurrent ?? 8,
        }
      : {}),
  });
}
export function routeProvider(route: PoolRoute) {
  return route.provider ?? route.id;
}
export function routeGroup(route: PoolRoute) {
  return route.quotaGroup ?? routeProvider(route);
}
export function providerLedgerKey(route: PoolRoute) {
  return `ai:pool:provider:${routeGroup(route)}`;
}

// Conservative byte bound plus message framing. Used for reservation only; provider
// usage replaces it afterward. This deliberately avoids chars/4 undercounting.
export function inputTokenBound(messages: Messages) {
  return messages.reduce(
    (sum, m) => sum + new TextEncoder().encode(m.content).length + 32,
    32,
  );
}
function usage(
  raw: unknown,
  input: number,
  output: number,
): { input: number; output: number } {
  const value = raw as {
    usage?: Record<string, unknown>;
    usageMetadata?: Record<string, unknown>;
  } | null;
  const u = value?.usage ?? value?.usageMetadata;
  const i = u?.prompt_tokens ?? u?.input_tokens ?? u?.promptTokenCount;
  const o =
    u?.completion_tokens ??
    u?.output_tokens ??
    (typeof u?.candidatesTokenCount === "number"
      ? u.candidatesTokenCount + Number(u.thoughtsTokenCount ?? 0)
      : undefined);
  return {
    input:
      typeof i === "number" && Number.isSafeInteger(i) && i >= 0 ? i : input,
    output:
      typeof o === "number" && Number.isSafeInteger(o) && o >= 0 ? o : output,
  };
}
function costs(
  route: PoolRoute,
  settings: RouteLimits,
  input: number,
  output: number,
): Counters {
  return {
    requests: 1,
    tokens: input + output,
    neurons:
      routeProvider(route) === "workers-ai"
        ? Math.ceil(
            (input * (route.inputNeuronsPerMillion ?? 4_119) +
              output * (route.outputNeuronsPerMillion ?? 34_868)) /
              1_000_000,
          )
        : 0,
    money:
      settings.tier === "paid"
        ? Math.ceil(
            (input * settings.inputCostMicrosPerMillion +
              output * settings.outputCostMicrosPerMillion) /
              1_000_000,
          )
        : 0,
  };
}

export async function withProviderTimeout<T>(
  call: (signal: AbortSignal) => Promise<T>,
  ms: number,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ProviderFailure(0));
    }, ms);
  });
  try {
    return await Promise.race([call(controller.signal), deadline]);
  } finally {
    clearTimeout(timer!);
  }
}
export function retryAfterMs(value: string | null, time = Date.now()) {
  if (!value) return 0;
  const seconds = Number(value);
  const ms = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value) - time;
  return Number.isFinite(ms) ? Math.max(0, Math.min(ms, 86_400_000)) : 0;
}

export async function runSocietyPool(options: {
  store: Store;
  userId: string;
  routes: PoolRoute[];
  settings?: Partial<PoolSettings>;
  messages: Messages;
  selection?: boolean;
  model?: string;
  available: (route: PoolRoute) => boolean;
  call: (
    route: PoolRoute,
    model: string,
    messages: Messages,
    maxOutput: number,
    signal: AbortSignal,
  ) => Promise<unknown>;
  valid: (raw: unknown) => boolean;
  clock?: () => number;
  sleep?: (ms: number) => Promise<void>;
}): Promise<unknown> {
  const { store, userId, messages, available, call, valid } = options;
  const config = poolSettingsSchema.parse(options.settings ?? {});
  const clock = options.clock ?? Date.now,
    pause = options.sleep ?? sleep;
  const started = clock(),
    queueEnd = started + config.queueWaitMs,
    deadline = started + 90_000;
  const enabled = options.routes.filter((r) => r.enabled && r.models.length);
  const routes = enabled.filter(available);
  const hasPaidFallback =
    config.paidEnabled &&
    config.paidDailyBudgetMicros > 0 &&
    routes.some(
      (r) =>
        r.tier === "paid" &&
        r.inputCostMicrosPerMillion &&
        r.outputCostMicrosPerMillion,
    );
  if (options.model && !enabled.some((r) => r.models.includes(options.model!)))
    throw new PoolError(
      400,
      "model_not_allowed",
      "That society AI model is not enabled.",
    );
  if (!routes.length)
    throw new PoolError(
      503,
      "society_ai_unavailable",
      "No society AI provider is ready yet.",
    );
  // All keys for a quota group share limits. Enforce the strictest configured limits.
  const groupLimits = new Map<string, Limits>();
  for (const route of routes) {
    const r = routeSettings(route),
      previous = groupLimits.get(routeGroup(route));
    const limits: Limits = {
      requests: r.requestsPerDay,
      tokens: r.tokensPerDay,
      rpm: r.requestsPerMinute,
      tpm: r.tokensPerMinute,
      concurrency: r.maxConcurrent,
      totalTokens: r.totalTokens || undefined,
      ...(routeProvider(route) === "workers-ai"
        ? { neurons: route.dailyLimit ?? 9_000 }
        : {}),
    };
    if (previous)
      for (const key of Object.keys(limits) as Array<keyof Limits>) {
        if (previous[key] !== undefined)
          limits[key] = Math.min(limits[key] ?? Infinity, previous[key]!);
      }
    groupLimits.set(routeGroup(route), limits);
  }
  const initialBound = inputTokenBound(messages);
  if (routes.every((r) => initialBound > (r.maxInputTokens ?? 32_768)))
    throw new PoolError(
      413,
      "ai_request_too_large",
      "That AI request is too large. Select a smaller section or shorten the CV.",
    );
  // Attempts per student are limited even if all providers fail. Shared campus IPs
  // are deliberately not an AI rate-limit key.
  if (
    !(await store.consumeCounter(
      `ai:pool:attempts:${userId}`,
      Math.floor(started / 60_000),
      1,
      12,
    ))
  )
    throw new PoolError(
      429,
      "ai_user_busy",
      "Please wait before making another AI request.",
      60,
    );
  const userClaim = await reserve(
    store,
    `ai:pool:user:${userId}`,
    { ...zero(), requests: 1 },
    { requests: config.userDailyRequests, concurrency: 1 },
    started,
    120_000,
  );
  if (!userClaim.reservation)
    throw new PoolError(
      429,
      userClaim.reason === "concurrency" ? "ai_user_busy" : "ai_user_limit",
      userClaim.reason === "concurrency"
        ? "Your previous AI request is still running."
        : "Your daily AI request allowance has been reached.",
      userClaim.waitMs ? 2 : 0,
    );
  let globalReservation: Reservation | undefined;
  let succeeded = false;
  try {
    let global = await reserve(
      store,
      "ai:pool:requests",
      { ...zero(), requests: 1 },
      { requests: config.dailyRequests, concurrency: 60 },
      clock(),
      120_000,
    );
    // Admit the overflow of a workshop burst as slots become free, without
    // increasing provider concurrency or charging a second student attempt.
    while (
      !global.reservation &&
      global.reason === "concurrency" &&
      clock() < queueEnd
    ) {
      await pause(Math.min(750 + Math.random() * 750, queueEnd - clock()));
      global = await reserve(
        store,
        "ai:pool:requests",
        { ...zero(), requests: 1 },
        { requests: config.dailyRequests, concurrency: 60 },
        clock(),
        120_000,
      );
    }
    if (!global.reservation)
      throw new PoolError(
        429,
        global.reason === "requests" ? "ai_global_limit" : "ai_global_busy",
        global.reason === "requests"
          ? "Today's shared AI allowance has been reached. You can keep editing, saving and publishing without AI."
          : "Society AI is busy helping other students. Wait a few seconds and try again; you can keep editing manually.",
        global.reason === "requests"
          ? Math.ceil((86_400_000 - (clock() % 86_400_000)) / 1000)
          : 5,
      );
    globalReservation = global.reservation;
    const attempts = new Map<string, number>();
    let attempted = 0,
      invalid = false,
      paidBlocked = false;
    // Randomize equal-priority routes to spread bursts. Priority mode can put
    // a paid primary ahead of free backups; existing pools retain free-first.
    const offset = Math.floor(Math.random() * routes.length);
    const ordered = [...routes.slice(offset), ...routes.slice(0, offset)];
    if (config.routingStrategy === "priority")
      ordered.sort(
        (a, b) => routeSettings(a).priority - routeSettings(b).priority,
      );
    const tiers =
      config.routingStrategy === "priority"
        ? [undefined]
        : (["free", "paid"] as const);
    while (attempted < config.maxAttempts && clock() < deadline) {
      let waiting = false,
        madeAttempt = false;
      for (const tier of tiers) {
        if (tier === "paid" && waiting && clock() < queueEnd) break;
        routeLoop: for (const route of ordered) {
          const settings = routeSettings(route);
          if (
            (tier !== undefined && settings.tier !== tier) ||
            (settings.tier === "paid" && !config.paidEnabled)
          )
            continue;
          if (
            settings.tier === "paid" &&
            (!settings.inputCostMicrosPerMillion ||
              !settings.outputCostMicrosPerMillion)
          )
            continue;
          for (const model of route.models) {
            // Leave an attempt and enough time for the paid safety net when
            // several free providers fail consecutively.
            if (
              tier === "free" &&
              hasPaidFallback &&
              attempted > 0 &&
              (attempted >= config.maxAttempts - 1 ||
                deadline - clock() < 2 * config.requestTimeoutMs + 1_000)
            )
              continue;
            const attemptKey = `${route.id}:${model}`;
            if (
              (attempts.get(attemptKey) ?? 0) >= 2 ||
              attempted >= config.maxAttempts ||
              clock() >= deadline
            )
              continue;
            const requestMessages = invalid
              ? [
                  ...messages,
                  {
                    role: "user",
                    content:
                      "Retry: the previous result failed validation. Return only the requested valid JSON, within the requested scope.",
                  },
                ]
              : messages;
            const input = inputTokenBound(requestMessages);
            if (input > (route.maxInputTokens ?? 32_768)) continue;
            const output = Math.min(
              route.maxOutputTokens ?? route.maxRequestTokens ?? 4_096,
              options.selection ? settings.selectionMaxOutputTokens : 16_384,
            );
            const amount = costs(route, settings, input, output);
            const claim = await reserve(
              store,
              providerLedgerKey(route),
              amount,
              groupLimits.get(routeGroup(route))!,
              clock(),
              120_000,
            );
            if (!claim.reservation) {
              if (claim.waitMs && clock() + claim.waitMs <= queueEnd)
                waiting = true;
              // Let the primary's active requests finish before downgrading a
              // burst to smaller models. Outages/cooldowns fail over immediately.
              if (
                config.routingStrategy === "priority" &&
                claim.reason === "concurrency" &&
                claim.waitMs &&
                clock() + claim.waitMs <= queueEnd
              )
                break routeLoop;
              continue;
            }
            let paid: Reservation | undefined;
            try {
              if (settings.tier === "paid") {
                const payment = await reserve(
                  store,
                  "ai:pool:paid",
                  { ...zero(), money: amount.money },
                  {
                    money: config.paidDailyBudgetMicros,
                    totalMoney: config.paidTotalBudgetMicros || undefined,
                  },
                  clock(),
                  120_000,
                );
                if (!payment.reservation) {
                  paidBlocked = true;
                  await settle(store, claim.reservation, zero(), clock());
                  // In-flight worst-case reservations can temporarily fill a
                  // budget even when the eventual bills are much smaller. Wait
                  // for settlement within the normal queue window; never raise
                  // or bypass the atomic cap to admit the request.
                  if (
                    (payment.reason === "money" ||
                      payment.reason === "totalMoney") &&
                    clock() < queueEnd &&
                    Object.keys(
                      currentLedger(
                        await store.get<Ledger>("ai:pool:paid"),
                        clock(),
                      ).active,
                    ).length > 0
                  ) {
                    waiting = true;
                    if (config.routingStrategy === "priority") break routeLoop;
                  }
                  continue;
                }
                paid = payment.reservation;
              }
            } catch (error) {
              await settle(store, claim.reservation, zero(), clock());
              throw error;
            }
            attempted++;
            madeAttempt = true;
            attempts.set(attemptKey, (attempts.get(attemptKey) ?? 0) + 1);
            let actual = amount,
              outcome: { ok: boolean; cooldown?: number; code?: string } = {
                ok: false,
              };
            let result: unknown,
              accepted = false;
            try {
              result = await withProviderTimeout(
                (signal) => call(route, model, requestMessages, output, signal),
                Math.min(
                  settings.requestTimeoutMs ?? config.requestTimeoutMs,
                  deadline - clock(),
                ),
              );
              const used = usage(result, input, output);
              actual = costs(route, settings, used.input, used.output);
              if (routeProvider(route) === "opencode-zen") {
                const billed = (result as { usage?: { cost?: unknown } } | null)
                  ?.usage?.cost;
                // OpenCode reports the actual USD charge, including reasoning
                // and cache discounts. Missing usage retains the safe estimate.
                if (
                  typeof billed === "number" &&
                  Number.isFinite(billed) &&
                  billed >= 0
                )
                  actual.money = Math.ceil(billed * 1_000_000);
              }
              accepted = valid(result);
              outcome = accepted
                ? { ok: true }
                : { ok: false, code: "invalid_result" };
              invalid ||= !accepted;
            } catch (error) {
              const failure =
                error instanceof ProviderFailure
                  ? error
                  : new ProviderFailure(0);
              // Rejected requests have no completion. Timeouts/5xx may already have
              // generated billable tokens; keep their full conservative reservation.
              const rejected =
                failure.status >= 400 &&
                failure.status < 500 &&
                failure.status !== 408;
              if (rejected) actual = { ...zero(), requests: 1 };
              outcome = {
                ok: false,
                code: `provider_${failure.status || "network"}`,
                cooldown:
                  failure.status === 429
                    ? failure.retryAfterMs || 60_000
                    : rejected
                      ? 300_000
                      : 15_000,
              };
            }
            // Accounting failures must not trigger more paid calls.
            await settle(store, claim.reservation, actual, clock(), outcome);
            if (paid)
              await settle(
                store,
                paid,
                { ...zero(), money: actual.money },
                clock(),
              );
            if (accepted) {
              succeeded = true;
              return result;
            }
          }
        }
      }
      if (waiting && clock() < queueEnd) {
        await pause(Math.min(500 + Math.random() * 500, queueEnd - clock()));
        continue;
      }
      if (!madeAttempt) break;
    }
    throw new PoolError(
      invalid ? 502 : 503,
      invalid
        ? "ai_result_invalid"
        : paidBlocked
          ? "ai_paid_budget"
          : "society_ai_unavailable",
      invalid
        ? "The AI could not produce a valid edit. Try a smaller change."
        : "Society AI is busy or its available allowance is exhausted. Please try again shortly.",
      15,
    );
  } finally {
    const final = { ...zero(), requests: succeeded ? 1 : 0 };
    if (globalReservation)
      await settle(store, globalReservation, final, clock());
    await settle(store, userClaim.reservation, final, clock());
  }
}

export async function poolStatus(
  store: Store,
  routes: PoolRoute[],
  time = Date.now(),
) {
  const read = async (key: string) => {
    const s = currentLedger(await store.get<Ledger>(key), time);
    return {
      ...s.daily,
      active: Object.keys(s.active).length,
      totalTokens: s.totalTokens,
      totalMoney: s.totalMoney,
      cooldownUntil: s.cooldownUntil,
      lastError: s.lastError,
      successes: s.successes,
      failures: s.failures,
    };
  };
  return {
    requests: await read("ai:pool:requests"),
    paid: await read("ai:pool:paid"),
    providers: await Promise.all(
      routes.map(async (r) => ({
        id: r.id,
        quotaGroup: routeGroup(r),
        ...(await read(providerLedgerKey(r))),
      })),
    ),
  };
}

export async function resetProviderCooldown(store: Store, route: PoolRoute) {
  await mutate(store, providerLedgerKey(route), Date.now(), (s) => {
    s.cooldownUntil = 0;
    delete s.lastError;
  });
}
