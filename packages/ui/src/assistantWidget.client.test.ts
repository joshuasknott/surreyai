import { afterEach, describe, expect, it, vi } from 'vitest';
import { initSocietyAssistant } from './assistantWidget.client';

class TestElement extends EventTarget {}

function setupComposer() {
  const draft = 'イベント';
  const input = Object.assign(new TestElement(), {
    value: draft,
    style: { height: '' },
    focus: vi.fn(),
  });
  const root = Object.assign(new TestElement(), {
    dataset: {},
    querySelector: (selector: string) => selector === '.assistant-input' ? input : null,
    querySelectorAll: () => [],
  });
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'Reply' })));
  vi.stubGlobal('HTMLElement', TestElement);
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('fetch', fetchMock);
  initSocietyAssistant(root as unknown as HTMLElement);

  function pressEnter({ isComposing = false, shiftKey = false } = {}) {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Enter', isComposing, shiftKey });
    input.dispatchEvent(event);
    return event;
  }

  return { draft, input, fetchMock, pressEnter };
}

afterEach(() => vi.unstubAllGlobals());

describe('Assistant composer Enter key', () => {
  it('leaves composing Enter to the IME without sending or clearing the draft', () => {
    const { draft, input, fetchMock, pressEnter } = setupComposer();
    const event = pressEnter({ isComposing: true });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(input.value).toBe(draft);
  });

  it('sends the draft on plain Enter outside composition', () => {
    const { draft, fetchMock, pressEnter } = setupComposer();
    const event = pressEnter();

    expect(event.defaultPrevented).toBe(true);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/assistant/chat', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ messages: [{ role: 'user', content: draft }] }),
    }));
  });

  it('leaves Shift+Enter to the textarea for a newline without sending', () => {
    const { draft, input, fetchMock, pressEnter } = setupComposer();
    const event = pressEnter({ shiftKey: true });

    expect(event.defaultPrevented).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(input.value).toBe(draft);
  });
});
