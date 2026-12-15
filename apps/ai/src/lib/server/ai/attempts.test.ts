import { afterEach, expect, test, vi } from "vitest";
import { withVisitor } from "./visitor";
import { generateContent } from "./gemini";

const mocks = vi.hoisted(() => ({ reserve: vi.fn(), call: vi.fn() }));
vi.mock("@surreysocieties/assistant/server", () => ({ reserveProviderAttempt: mocks.reserve }));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class { models = { generateContent: mocks.call }; },
}));
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

test("no provider request without a visitor, and no unmetered fallback", async () => {
  vi.stubEnv("AI_FEATURES_ENABLED", "true").stubEnv("GEMINI_API_KEY", "fixture")
    .stubEnv("AI_MODEL", "first").stubEnv("AI_FALLBACK_MODEL", "second");
  expect(await generateContent("hello")).toBeNull();
  mocks.reserve.mockResolvedValueOnce(true).mockResolvedValue(false);
  mocks.call.mockRejectedValue(new Error("fixture"));
  const handler = withVisitor(async () => Response.json(await generateContent("hello", { responseSchema: {} })));
  const response = await handler({ request: new Request("https://example.test"), clientAddress: "192.0.2.1" } as Parameters<typeof handler>[0]);
  expect(await response.json()).toBeNull();
  expect(mocks.call).toHaveBeenCalledTimes(1);
  expect(mocks.reserve).toHaveBeenCalledWith("ai:192.0.2.1");
});
