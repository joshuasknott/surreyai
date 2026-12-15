import type { AiMode } from "../../shared/portfolio";

export type AiSettings = {
  mode: AiMode;
  provider: string | null;
  hasApiKey: boolean;
  updatedAt: string | null;
};

// Only preferences belong in browser recovery storage. Never include a key.
export type AiChoice = {
  mode: Exclude<AiMode, "account">;
  provider: string;
  model: string;
};

export function normalizeAiChoice(value: unknown): AiChoice | null {
  if (!value || typeof value !== "object") return null;
  const choice = value as Partial<AiChoice>;
  if (!["society", "key", "account"].includes(choice.mode || "")) return null;
  return {
    mode: choice.mode === "key" ? "key" : "society",
    provider:
      typeof choice.provider === "string"
        ? choice.provider.slice(0, 80)
        : "openai",
    model: typeof choice.model === "string" ? choice.model.slice(0, 120) : "",
  };
}

export type AiProvider = {
  id: string;
  name: string;
  enabled: boolean;
  models: string[];
  hasApiKey: boolean;
};

export const personalProviders: AiProvider[] = [
  {
    id: "openai",
    name: "OpenAI",
    enabled: true,
    models: ["gpt-5-mini", "gpt-4.1-mini", "gpt-6.3-astra"],
    hasApiKey: false,
  },
  {
    id: "anthropic",
    name: "Anthropic",
    enabled: true,
    models: ["claude-sonnet-4-5-20250929", "claude-haiku-4-5-20251001"],
    hasApiKey: false,
  },
  {
    id: "gemini",
    name: "Google Gemini",
    enabled: true,
    models: ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"],
    hasApiKey: false,
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    enabled: true,
    models: ["openai/gpt-5-mini"],
    hasApiKey: false,
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    enabled: true,
    models: ["deepseek-v4-flash"],
    hasApiKey: false,
  },
];
