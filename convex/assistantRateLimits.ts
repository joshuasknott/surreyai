import { v } from "convex/values";
import { mutation } from "./_generated/server";

const RATE_LIMIT_SCOPE = "websiteAssistant";
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_REQUESTS = 24;
const SERVER_SECRET_ENV = "ASSISTANT_RATE_LIMIT_SECRET";

export const consume = mutation({
  args: {
    key: v.string(),
    serverSecret: v.string(),
  },
  handler: async (ctx, args) => {
    requireServerSecret(args.serverSecret);

    const now = Date.now();
    const key = limit(args.key, 160) || "unknown";
    const existing = await ctx.db
      .query("agentRateLimits")
      .withIndex("by_scope_and_key", (q) =>
        q.eq("scope", RATE_LIMIT_SCOPE).eq("key", key)
      )
      .unique();

    if (!existing) {
      await ctx.db.insert("agentRateLimits", {
        scope: RATE_LIMIT_SCOPE,
        key,
        count: 1,
        resetAt: now + RATE_LIMIT_WINDOW_MS,
        updatedAt: now,
      });
      return { allowed: true, remaining: RATE_LIMIT_REQUESTS - 1, retryAfterSeconds: 0 };
    }

    if (existing.resetAt <= now) {
      await ctx.db.patch(existing._id, {
        count: 1,
        resetAt: now + RATE_LIMIT_WINDOW_MS,
        updatedAt: now,
      });
      return { allowed: true, remaining: RATE_LIMIT_REQUESTS - 1, retryAfterSeconds: 0 };
    }

    if (existing.count >= RATE_LIMIT_REQUESTS) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    await ctx.db.patch(existing._id, {
      count: existing.count + 1,
      updatedAt: now,
    });

    return {
      allowed: true,
      remaining: Math.max(0, RATE_LIMIT_REQUESTS - existing.count - 1),
      retryAfterSeconds: 0,
    };
  },
});

function requireServerSecret(secret: string): void {
  const expectedSecret = process.env[SERVER_SECRET_ENV];
  if (!expectedSecret || secret !== expectedSecret) {
    throw new Error("Unauthorized server-only mutation");
  }
}

function limit(value: string, maxLength: number): string {
  const text = value.trim();
  return text.length <= maxLength ? text : text.slice(0, maxLength).trimEnd();
}

// One atomic reservation per provider attempt, including fallback models.
// Bound starts in each rolling 30s interval as well as total attempts per UTC day.
export const reserveAttempt = mutation({
  args: { serverSecret: v.string(), visitor: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { serverSecret, visitor }) => {
    requireServerSecret(serverSecret);
    if (!/^[a-f0-9]{64}$/.test(visitor)) return false;
    const now = Date.now();
    const day = 86_400_000;
    const raw = process.env.SOCIETY_AI_ATTEMPTS_PER_DAY ?? "120";
    if (!/^\d{1,5}$/.test(raw) || Number(raw) === 0) return false;
    const deadline = (Math.floor(now / day) + 1) * day;
    const lookup = (key: string) => ctx.db.query("agentRateLimits")
      .withIndex("by_scope_and_key", q => q.eq("scope", "provider").eq("key", key)).unique();
    const daily = await lookup("daily");
    const count = daily && daily.resetAt > now ? daily.count : 0;
    if (count >= Number(raw)) return false;
    // Fixed pool of expiring slots bounds both starts and long calls without a release race.
    const slots = await ctx.db.query("agentRateLimits")
      .withIndex("by_scope_and_key", q => q.eq("scope", "providerSlots")).take(12);
    const free = slots.find(row => row.resetAt <= now);
    if (!free && slots.length >= 12) return false;
    const client = await lookup(visitor);
    const active = client && client.resetAt > now;
    const used = active ? client.count : 0;
    if (used >= 12) return false;
    const slot = { resetAt: now + 30_000, updatedAt: now, count: 1 };
    if (free) await ctx.db.patch(free._id, slot);
    else await ctx.db.insert("agentRateLimits", { scope: "providerSlots", key: String(slots.length), ...slot });
    const globalUpdate = { count: count + 1, resetAt: deadline, updatedAt: now };
    if (daily) await ctx.db.patch(daily._id, globalUpdate);
    else await ctx.db.insert("agentRateLimits", { scope: "provider", key: "daily", ...globalUpdate });
    const next = { count: used + 1, resetAt: active ? client.resetAt : now + 60_000, updatedAt: now };
    if (client) await ctx.db.patch(client._id, next);
    else await ctx.db.insert("agentRateLimits", { scope: "provider", key: visitor, ...next });
    return true;
  },
});
