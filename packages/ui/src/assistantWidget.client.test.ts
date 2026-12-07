import { afterEach, describe, expect, it, vi } from "vitest";
import { initSocietyAssistant } from "./assistantWidget.client";

const MAX_BODY_BYTES = 128 * 1024;
const encoder = new TextEncoder();

type Listener = (event: Record<string, unknown>) => void;

class StubElement {
  tagName: string;
  className = "";
  dataset: Record<string, string> = {};
  hidden = false;
  disabled = false;
  value = "";
  scrollHeight = 40;
  scrollTop = 0;
  style: Record<string, string> = {};
  children: StubElement[] = [];
  parent: StubElement | null = null;
  private _textContent = "";
  private listeners = new Map<string, Listener[]>();
  private attributes = new Map<string, string>();
  private selectorMap = new Map<string, StubElement>();

  constructor(tagName = "div") {
    this.tagName = tagName.toUpperCase();
  }

  get textContent(): string {
    return this._textContent;
  }

  set textContent(value: string) {
    this._textContent = value;
    if (value === "") this.children = [];
  }

  register(selector: string, el: StubElement) {
    this.selectorMap.set(selector, el);
  }

  querySelector(selector: string): StubElement | null {
    return this.selectorMap.get(selector) ?? null;
  }

  querySelectorAll(): StubElement[] {
    return [];
  }

  addEventListener(type: string, listener: Listener) {
    const existing = this.listeners.get(type) ?? [];
    existing.push(listener);
    this.listeners.set(type, existing);
  }

  dispatch(type: string, event: Record<string, unknown> = {}) {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  appendChild(child: StubElement) {
    child.parent = this;
    this.children.push(child);
    return child;
  }

  append(...nodes: Array<StubElement | string>) {
    for (const node of nodes) {
      if (typeof node === "string") {
        this._textContent += node;
      } else {
        node.parent = this;
        this.children.push(node);
      }
    }
  }

  remove() {
    if (!this.parent) return;
    const index = this.parent.children.indexOf(this);
    if (index >= 0) this.parent.children.splice(index, 1);
    this.parent = null;
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }

  removeAttribute(name: string) {
    this.attributes.delete(name);
  }

  focus() {
    // no-op
  }
}

function createWidgetHarness() {
  const root = new StubElement("div");
  root.dataset.endpoint = "/api/assistant/chat";
  root.dataset.societyName = "Surrey Artificial Intelligence Society";
  root.dataset.shortName = "AI Society";

  const panel = new StubElement("section");
  panel.hidden = true;
  const form = new StubElement("form");
  const input = new StubElement("textarea");
  const sendButton = new StubElement("button");
  const resetButton = new StubElement("button");
  const body = new StubElement("div");
  const messagesEl = new StubElement("div");
  const welcome = new StubElement("div");
  const recovery = new StubElement("nav");
  recovery.hidden = true;

  root.register(".assistant-panel", panel);
  root.register(".assistant-form", form);
  root.register(".assistant-input", input);
  root.register(".assistant-send", sendButton);
  root.register(".assistant-reset", resetButton);
  root.register(".assistant-body", body);
  root.register(".assistant-messages", messagesEl);
  root.register(".assistant-welcome", welcome);
  root.register(".assistant-recovery", recovery);

  vi.stubGlobal("HTMLElement", StubElement);
  vi.stubGlobal("document", {
    activeElement: null,
    addEventListener: vi.fn(),
    createElement: (tag: string) => new StubElement(tag),
    createTextNode: (text: string) => text,
  });
  vi.stubGlobal("window", {
    setTimeout: (fn: () => void) => {
      fn();
      return 0;
    },
  });

  initSocietyAssistant(root as unknown as Element, { open: true });

  async function sendQuestion(text: string) {
    input.value = text;
    form.dispatch("submit", { preventDefault: () => undefined });
    await vi.waitFor(() => {
      expect(input.disabled).toBe(false);
    });
  }

  return { root, messagesEl, recovery, sendQuestion };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("assistant widget long-conversation requests", () => {
  it("keeps request bodies within 128 KiB and keeps answering after 55+ long turns", async () => {
    const requestBodies: Array<{ bytes: number; messages: Array<{ role: string; content: string }> }> = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const rawBody = typeof init?.body === "string" ? init.body : "";
        const bytes = encoder.encode(rawBody).byteLength;
        const parsed = JSON.parse(rawBody) as { messages: Array<{ role: string; content: string }> };
        requestBodies.push({ bytes, messages: parsed.messages });

        if (bytes > MAX_BODY_BYTES) {
          return new Response(JSON.stringify({ error: "Request body is too large" }), {
            status: 413,
            headers: { "Content-Type": "application/json" },
          });
        }

        const latest = parsed.messages.at(-1)?.content ?? "";
        const reply = latest.startsWith("Final question:")
          ? "Membership is handled through Surrey Students' Union."
          : `Reply ${requestBodies.length}: ` + "r".repeat(1180);

        return new Response(JSON.stringify({ source: "fallback", message: reply }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    const { messagesEl, recovery, sendQuestion } = createWidgetHarness();

    for (let turn = 1; turn <= 60; turn += 1) {
      await sendQuestion(`Turn ${turn}: ` + "q".repeat(1180));
    }

    await sendQuestion("Final question: How do I join?");

    expect(requestBodies).toHaveLength(61);
    const maxBytes = Math.max(...requestBodies.map((req) => req.bytes));
    expect(maxBytes).toBeLessThanOrEqual(MAX_BODY_BYTES);
    for (const req of requestBodies) {
      expect(req.messages.length).toBeLessThanOrEqual(16);
    }

    const lastRequest = requestBodies.at(-1)!;
    expect(lastRequest.messages.at(-1)).toEqual({
      role: "user",
      content: "Final question: How do I join?",
    });

    // Full UI transcript is still preserved (61 user + 61 assistant messages, no error bubbles)
    const hasRole = (el: StubElement, role: string) => el.className.split(" ").includes(role);
    const renderedErrors = messagesEl.children.filter((el) => hasRole(el, "error"));
    const renderedAssistant = messagesEl.children.filter((el) => hasRole(el, "assistant"));
    const renderedUser = messagesEl.children.filter((el) => hasRole(el, "user"));
    expect(renderedErrors).toHaveLength(0);
    expect(renderedUser).toHaveLength(61);
    expect(renderedAssistant).toHaveLength(61);
    expect(renderedAssistant.at(-1)?.textContent).toContain("Surrey Students' Union");
    expect(recovery.hidden).toBe(true);
  });

  it("does not retain unsuccessful user turns in subsequent requests", async () => {
    const sentHistories: Array<Array<{ role: string; content: string }>> = [];
    let attempt = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        attempt += 1;
        const parsed = JSON.parse(String(init?.body ?? "{}")) as {
          messages: Array<{ role: string; content: string }>;
        };
        sentHistories.push(parsed.messages);

        if (attempt === 1) {
          return new Response(JSON.stringify({ message: "Service unavailable" }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          });
        }

        return new Response(JSON.stringify({ source: "fallback", message: "Here is the answer." }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    const { sendQuestion } = createWidgetHarness();
    await sendQuestion("First question that fails");
    await sendQuestion("Second question that succeeds");

    expect(sentHistories).toEqual([
      [{ role: "user", content: "First question that fails" }],
      [{ role: "user", content: "Second question that succeeds" }],
    ]);
  });
});

class TestElement extends EventTarget {}

function setupComposer() {
  const draft = "イベント";
  const input = Object.assign(new TestElement(), {
    value: draft,
    style: { height: "" },
    focus: vi.fn(),
  });
  const root = Object.assign(new TestElement(), {
    dataset: {},
    querySelector: (selector: string) => (selector === ".assistant-input" ? input : null),
    querySelectorAll: () => [],
  });
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Reply" })));
  vi.stubGlobal("HTMLElement", TestElement);
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("fetch", fetchMock);
  initSocietyAssistant(root as unknown as HTMLElement);

  function pressEnter({ isComposing = false, shiftKey = false } = {}) {
    const event = Object.assign(new Event("keydown", { cancelable: true }), { key: "Enter", isComposing, shiftKey });
    input.dispatchEvent(event);
    return event;
  }

  return { draft, input, fetchMock, pressEnter };
}

describe("Assistant composer Enter key", () => {
  it("leaves composing Enter to the IME without sending or clearing the draft", () => {
    const { draft, input, fetchMock, pressEnter } = setupComposer();
    const event = pressEnter({ isComposing: true });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(input.value).toBe(draft);
  });

  it("sends the draft on plain Enter outside composition", () => {
    const { draft, fetchMock, pressEnter } = setupComposer();
    const event = pressEnter();

    expect(event.defaultPrevented).toBe(true);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      "/api/assistant/chat",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ messages: [{ role: "user", content: draft }] }),
      }),
    );
  });

  it("leaves Shift+Enter to the textarea for a newline without sending", () => {
    const { draft, input, fetchMock, pressEnter } = setupComposer();
    const event = pressEnter({ shiftKey: true });

    expect(event.defaultPrevented).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(input.value).toBe(draft);
  });
});
