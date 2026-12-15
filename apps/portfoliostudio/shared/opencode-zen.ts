// OpenCode Console model catalogue, checked 2026-10-27. USD millionths per 1M
// tokens, using uncached prices for safe reservations. Only Chat Completions
// models vetted for this adapter belong here; OpenCode's free models reject
// third-party clients. https://opencode.ai/v2/docs/console/models/
export const zenModels = [
  {
    id: "glm-5.3-flash",
    name: "GLM 5.3 Flash",
    input: 150_000,
    output: 500_000,
  },
  {
    id: "deepseek-v4.1-flash",
    name: "DeepSeek V4.1 Flash",
    input: 300_000,
    output: 1_200_000,
  },
  { id: "minimax-m3", name: "MiniMax M3", input: 300_000, output: 1_200_000 },
] as const;

export function zenPrices(models: readonly string[]) {
  const entries = models.map((id) =>
    zenModels.find((model) => model.id === id),
  );
  if (!entries.length || entries.some((entry) => !entry)) return null;
  return {
    inputCostMicrosPerMillion: Math.max(
      ...entries.map((entry) => entry!.input),
    ),
    outputCostMicrosPerMillion: Math.max(
      ...entries.map((entry) => entry!.output),
    ),
  };
}
