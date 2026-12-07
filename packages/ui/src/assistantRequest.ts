export type AssistantChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export type AssistantRequestLimits = {
  maxMessages?: number;
  maxBodyBytes?: number;
};

// Matches the server-side maximums in packages/assistant/src/server.ts and request.ts.
export const ASSISTANT_REQUEST_MAX_MESSAGES = 16;
export const ASSISTANT_REQUEST_MAX_BODY_BYTES = 128 * 1024;

const encoder = new TextEncoder();

function utf8ByteLength(value: string): number {
  return encoder.encode(value).byteLength;
}

function serialize(messages: AssistantChatMessage[]): string {
  return JSON.stringify({ messages });
}

function trimContentToFit(message: AssistantChatMessage, maxBodyBytes: number): AssistantChatMessage {
  if (utf8ByteLength(serialize([message])) <= maxBodyBytes) {
    return message;
  }

  let low = 0;
  let high = message.content.length;
  let best = '';

  while (low <= high) {
    const rawMid = Math.floor((low + high) / 2);
    let cut = rawMid;
    if (cut > 0 && cut < message.content.length) {
      const code = message.content.charCodeAt(cut - 1);
      if (code >= 0xd800 && code <= 0xdbff) {
        cut -= 1;
      }
    }
    const candidate = message.content.slice(0, cut);
    if (utf8ByteLength(serialize([{ role: message.role, content: candidate }])) <= maxBodyBytes) {
      best = candidate;
      low = rawMid + 1;
    } else {
      high = cut - 1;
    }
  }

  return { role: message.role, content: best };
}

export function selectAssistantRequestMessages(
  messages: readonly AssistantChatMessage[],
  limits: AssistantRequestLimits = {},
): AssistantChatMessage[] {
  const maxMessages = limits.maxMessages ?? ASSISTANT_REQUEST_MAX_MESSAGES;
  const maxBodyBytes = limits.maxBodyBytes ?? ASSISTANT_REQUEST_MAX_BODY_BYTES;
  if (messages.length === 0 || maxMessages <= 0) return [];

  const candidates = messages.slice(-maxMessages);
  const latest = trimContentToFit(candidates[candidates.length - 1], maxBodyBytes);
  const selected: AssistantChatMessage[] = [latest];

  for (let index = candidates.length - 2; index >= 0; index -= 1) {
    const next = [candidates[index], ...selected];
    if (utf8ByteLength(serialize(next)) > maxBodyBytes) {
      break;
    }
    selected.unshift(candidates[index]);
  }

  return selected;
}

export function serializeAssistantRequest(
  messages: readonly AssistantChatMessage[],
  limits: AssistantRequestLimits = {},
): string {
  return serialize(selectAssistantRequestMessages(messages, limits));
}
