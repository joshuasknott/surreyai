import { z } from "zod";

export const poolSettingsSchema = z.object({
  dailyRequests: z.number().int().min(1).max(100_000).default(3_000),
  userDailyRequests: z.number().int().min(1).max(1_000).default(60),
  paidEnabled: z.boolean().default(false),
  routingStrategy: z.enum(["free-first", "priority"]).default("free-first"),
  // Integer millionths of USD. Provider prices must include any currency conversion.
  paidDailyBudgetMicros: z
    .number()
    .int()
    .min(0)
    .max(100_000_000)
    .default(5_000_000),
  // Non-renewing workshop budget, including outstanding reservations. Zero
  // disables this extra cap; the daily cap still applies.
  paidTotalBudgetMicros: z.number().int().min(0).max(100_000_000).default(0),
  queueWaitMs: z.number().int().min(0).max(30_000).default(15_000),
  requestTimeoutMs: z.number().int().min(100).max(30_000).default(20_000),
  maxAttempts: z.number().int().min(1).max(8).default(6),
});
export type PoolSettings = z.infer<typeof poolSettingsSchema>;

export const routeLimitsSchema = z.object({
  provider: z
    .enum([
      "workers-ai",
      "opencode-zen",
      "groq",
      "scaleway",
      "zai",
      "openrouter",
      "requesty",
      "mistral",
      "cerebras",
      "sambanova",
      "openai",
      "anthropic",
      "gemini",
      "deepseek",
    ])
    .optional(),
  tier: z.enum(["free", "paid"]).default("free"),
  priority: z.number().int().min(0).max(1_000).default(100),
  requestTimeoutMs: z.number().int().min(100).max(60_000).optional(),
  selectionMaxOutputTokens: z.number().int().min(256).max(8_192).default(1_024),
  quotaGroup: z
    .string()
    .regex(/^[a-z0-9][a-z0-9._-]{0,79}$/)
    .optional(),
  requestsPerMinute: z.number().int().min(1).max(10_000).default(20),
  tokensPerMinute: z.number().int().min(256).max(10_000_000).default(100_000),
  requestsPerDay: z.number().int().min(1).max(100_000).default(1_000),
  tokensPerDay: z.number().int().min(256).max(100_000_000).default(1_000_000),
  // Optional non-renewing token allowance for trials. Zero means no extra lifetime cap.
  totalTokens: z.number().int().min(0).max(1_000_000_000).default(0),
  maxConcurrent: z.number().int().min(1).max(60).default(4),
  inputCostMicrosPerMillion: z
    .number()
    .int()
    .min(0)
    .max(100_000_000)
    .default(0),
  outputCostMicrosPerMillion: z
    .number()
    .int()
    .min(0)
    .max(500_000_000)
    .default(0),
});
export type RouteLimits = z.infer<typeof routeLimitsSchema>;

export const providerNames = [
  ["workers-ai", "Cloudflare Workers AI"],
  ["opencode-zen", "OpenCode Zen"],
  ["groq", "Groq"],
  ["scaleway", "Scaleway"],
  ["zai", "Z.AI"],
  ["openrouter", "OpenRouter"],
  ["requesty", "Requesty"],
  ["mistral", "Mistral"],
  ["cerebras", "Cerebras"],
  ["sambanova", "SambaNova"],
  ["openai", "OpenAI"],
  ["anthropic", "Anthropic"],
  ["gemini", "Google Gemini"],
  ["deepseek", "DeepSeek"],
] as const;

// Conservative starting values, not a promise of the account's current quota.
export const poolPresets = [
  {
    id: "zen-primary",
    provider: "opencode-zen",
    name: "OpenCode Zen primary",
    models: ["glm-5.3-flash"],
    tier: "paid",
    priority: 10,
    quotaGroup: "opencode-zen",
    inputCostMicrosPerMillion: 150_000,
    outputCostMicrosPerMillion: 500_000,
    maxInputTokens: 32_768,
    maxOutputTokens: 16_384,
    selectionMaxOutputTokens: 8_192,
    requestTimeoutMs: 45_000,
    maxConcurrent: 20,
    requestsPerMinute: 120,
    tokensPerMinute: 2_000_000,
    requestsPerDay: 3_000,
    tokensPerDay: 40_000_000,
  },
  {
    id: "groq-free",
    provider: "groq",
    name: "Groq free",
    models: ["openai/gpt-oss-120b"],
    priority: 20,
    maxInputTokens: 32_768,
    maxOutputTokens: 4_096,
    requestsPerMinute: 30,
    tokensPerMinute: 8_000,
    requestsPerDay: 1_000,
    tokensPerDay: 200_000,
    maxConcurrent: 2,
  },
  {
    id: "scaleway-trial",
    provider: "scaleway",
    name: "Scaleway starting allowance",
    models: ["gpt-oss-120b"],
    totalTokens: 1_000_000,
  },
  {
    id: "zai-free",
    provider: "zai",
    name: "Z.AI free (verify quota)",
    models: ["glm-4.7-flash"],
    maxConcurrent: 1,
  },
  {
    id: "groq-paid",
    provider: "groq",
    name: "Groq paid fallback",
    models: ["openai/gpt-oss-120b"],
    tier: "paid",
    inputCostMicrosPerMillion: 150_000,
    outputCostMicrosPerMillion: 600_000,
    requestsPerMinute: 30,
    tokensPerMinute: 100_000,
    requestsPerDay: 3_000,
    tokensPerDay: 10_000_000,
  },
] as const;
