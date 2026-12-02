import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class FakeUtterance {
  text: string;
  voice: unknown = null;
  lang = '';
  rate = 1;
  onend: (() => void) | null = null;
  onerror: ((event: { error?: string }) => void) | null = null;
  constructor(text: string) { this.text = text; }
}

describe('AudioController', () => {
  let spoken: FakeUtterance[];

  beforeEach(() => {
    spoken = [];
    const synth = {
      getVoices: () => [],
      cancel: vi.fn(),
      speak: (utterance: FakeUtterance) => { spoken.push(utterance); },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: FakeUtterance, configurable: true });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('no tts')));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: undefined, configurable: true });
  });

  it('speaks one character at a time and advances only after onend', async () => {
    vi.resetModules();
    const { AudioController } = await import('./audio');
    const controller = new AudioController();
    let firstDone = false;
    const first = controller.speak({ characterId: 'a', text: 'first message', maxWords: 10 }).then(result => {
      firstDone = true;
      return result;
    });
    const second = controller.speak({ characterId: 'b', text: 'second message', maxWords: 10 });

    await vi.waitFor(() => expect(spoken).toHaveLength(1));
    expect(firstDone).toBe(false);

    spoken[0].onend?.();
    await expect(first).resolves.toMatchObject({ status: 'ended', characterId: 'a' });
    await vi.waitFor(() => expect(spoken).toHaveLength(2));

    spoken[1].onend?.();
    await expect(second).resolves.toMatchObject({ status: 'ended', characterId: 'b' });
  });

  it('cancels the queue and resolves pending speech', async () => {
    vi.resetModules();
    const { AudioController } = await import('./audio');
    const controller = new AudioController();
    const first = controller.speak({ characterId: 'a', text: 'first', maxWords: 10 });
    const second = controller.speak({ characterId: 'b', text: 'second', maxWords: 10 });
    controller.cancel();
    await expect(first).resolves.toMatchObject({ status: 'cancelled' });
    await expect(second).resolves.toMatchObject({ status: 'cancelled' });
  });
});
