/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

test("parallel clients share daily reservations, including retries", async () => {
  vi.stubEnv("ASSISTANT_RATE_LIMIT_SECRET", "fixture").stubEnv("SOCIETY_AI_ATTEMPTS_PER_DAY", "2");
  const t = convexTest(schema, modules);
  const reserve = (id: string, serverSecret = "fixture") =>
    t.mutation(api.assistantRateLimits.reserveAttempt, { visitor: id.repeat(64), serverSecret });
  await expect(reserve("a", "wrong")).rejects.toThrow("Unauthorized");
  const results = await Promise.all(["a", "b", "c", "d"].map(id => reserve(id)));
  expect(results.filter(Boolean)).toHaveLength(2);
  expect(await reserve("a")).toBe(false);
  vi.useFakeTimers();
  vi.setSystemTime(Date.now() + 86_400_000);
  expect(await reserve("b")).toBe(true);
  vi.stubEnv("SOCIETY_AI_ATTEMPTS_PER_DAY", "invalid");
  expect(await reserve("b")).toBe(false);
});

test("visitor and cross-site burst limits roll over independently", async () => {
  vi.useFakeTimers();
  vi.stubEnv("ASSISTANT_RATE_LIMIT_SECRET", "fixture").stubEnv("SOCIETY_AI_ATTEMPTS_PER_DAY", "50");
  const t = convexTest(schema, modules);
  const reserve = (id: string) => t.mutation(api.assistantRateLimits.reserveAttempt,
    { visitor: id.repeat(64), serverSecret: "fixture" });
  for (let i = 0; i < 12; i++) expect(await reserve("a")).toBe(true);
  expect(await reserve("b")).toBe(false);
  vi.setSystemTime(Date.now() + 31_000);
  expect(await reserve("a")).toBe(false);
  expect(await reserve("b")).toBe(true);
  vi.setSystemTime(Date.now() + 31_000);
  expect(await reserve("a")).toBe(true);
});
