import { describe, expect, it } from "vitest";
import {
  ASSISTANT_REQUEST_MAX_BODY_BYTES,
  ASSISTANT_REQUEST_MAX_MESSAGES,
  selectAssistantRequestMessages,
  serializeAssistantRequest,
  type AssistantChatMessage,
} from "./assistantRequest";

const encoder = new TextEncoder();
const byteLength = (text: string) => encoder.encode(text).byteLength;

describe("assistant request windowing", () => {
  it("keeps full chronological history when within message and byte limits", () => {
    const messages: AssistantChatMessage[] = [
      { role: "user", content: "What is the AI Society?" },
      { role: "assistant", content: "A student-led community at Surrey." },
      { role: "user", content: "How do I join?" },
    ];
    expect(selectAssistantRequestMessages(messages)).toEqual(messages);
  });

  it("sends at most the newest 16 messages in chronological order", () => {
    const messages: AssistantChatMessage[] = Array.from({ length: 40 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: `Message ${index}`,
    }));
    const selected = selectAssistantRequestMessages(messages);
    expect(selected).toHaveLength(ASSISTANT_REQUEST_MAX_MESSAGES);
    expect(selected[0].content).toBe("Message 24");
    expect(selected.at(-1)?.content).toBe("Message 39");
  });

  it("drops older turns when multi-byte UTF-8 or JSON escaping would exceed the byte budget", () => {
    const messages: AssistantChatMessage[] = [
      { role: "user", content: "old short" },
      { role: "assistant", content: "😀".repeat(80) },
      { role: "user", content: "Latest question?" },
    ];
    const body = serializeAssistantRequest(messages, { maxMessages: 16, maxBodyBytes: 220 });
    expect(byteLength(body)).toBeLessThanOrEqual(220);

    const parsed = JSON.parse(body) as { messages: AssistantChatMessage[] };
    // Must stop at the oversized older turn rather than skipping it to include "old short"
    expect(parsed.messages).toEqual([{ role: "user", content: "Latest question?" }]);
  });

  it("always includes the latest question and truncates it cleanly if it alone exceeds the byte budget", () => {
    const latest: AssistantChatMessage = { role: "user", content: "🚀".repeat(200) };
    const body = serializeAssistantRequest([latest], { maxMessages: 16, maxBodyBytes: 120 });
    expect(byteLength(body)).toBeLessThanOrEqual(120);

    const parsed = JSON.parse(body) as { messages: AssistantChatMessage[] };
    expect(parsed.messages).toHaveLength(1);
    expect(parsed.messages[0].role).toBe("user");
    expect(parsed.messages[0].content.length).toBeGreaterThan(0);
    // No lone surrogates left after truncation
    expect(parsed.messages[0].content.includes("\uFFFD")).toBe(false);
    expect(Array.from(parsed.messages[0].content).every((ch) => ch === "🚀")).toBe(true);
  });

  it("bounds 120 long turns well within the 128 KiB server limit", () => {
    const history: AssistantChatMessage[] = Array.from({ length: 120 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: `Turn ${index}: ` + "x".repeat(1190),
    }));
    history.push({ role: "user", content: "How do I join?" });

    const body = serializeAssistantRequest(history);
    expect(byteLength(body)).toBeLessThanOrEqual(ASSISTANT_REQUEST_MAX_BODY_BYTES);
    const parsed = JSON.parse(body) as { messages: AssistantChatMessage[] };
    expect(parsed.messages).toHaveLength(ASSISTANT_REQUEST_MAX_MESSAGES);
    expect(parsed.messages.at(-1)).toEqual({ role: "user", content: "How do I join?" });
  });
});
