/** Single-speaker TTS queue. One character speaks at a time; no overlap. */

import { speechText } from './roleplayRules';

export type SpeechStatus = 'ended' | 'skipped' | 'unavailable' | 'error' | 'cancelled';

export interface SpeechResult {
  status: SpeechStatus;
  characterId?: string;
}

interface QueueItem {
  characterId: string;
  text: string;
  voice?: string;
  maxWords: number | null;
  resolve: (result: SpeechResult) => void;
}

export class AudioController {
  private queue: QueueItem[] = [];
  private current: QueueItem | null = null;
  private generation = 0;
  private speaking = false;

  get isSpeaking(): boolean {
    return this.speaking;
  }

  get queued(): number {
    return this.queue.length;
  }

  speak(item: Omit<QueueItem, 'resolve'>): Promise<SpeechResult> {
    return new Promise(resolve => {
      this.queue.push({ ...item, resolve });
      this.pump();
    });
  }

  cancel(): void {
    this.generation += 1;
    const pending = this.queue;
    this.queue = [];
    for (const item of pending) item.resolve({ status: 'cancelled', characterId: item.characterId });
    if (this.current) {
      const item = this.current;
      this.current = null;
      try { window.speechSynthesis?.cancel(); } catch { /* unavailable */ }
      item.resolve({ status: 'cancelled', characterId: item.characterId });
    }
    this.speaking = false;
  }

  private finish(item: QueueItem, status: SpeechStatus): void {
    if (this.current !== item) return;
    this.current = null;
    this.speaking = false;
    item.resolve({ status, characterId: item.characterId });
    this.pump();
  }

  private pump(): void {
    if (this.commonUnavailable()) {
      while (this.queue.length) {
        const next = this.queue.shift();
        if (next) next.resolve({ status: 'unavailable', characterId: next.characterId });
      }
      return;
    }
    if (this.speaking) return;
    const item = this.queue.shift();
    if (!item) return;
    const text = speechText(item.text, item.maxWords);
    if (!text) {
      item.resolve({ status: 'skipped', characterId: item.characterId });
      this.pump();
      return;
    }
    this.current = item;
    this.speaking = true;
    const generation = this.generation;
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const voice = item.voice ? voices.find(v => v.name === item.voice || v.voiceURI === item.voice) : undefined;
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }
    utterance.rate = 1;
    const words = text.split(/\s+/).filter(Boolean).length;
    const guard = window.setTimeout(() => {
      if (generation !== this.generation) return;
      try { window.speechSynthesis.cancel(); } catch { /* unavailable */ }
      this.finish(item, 'error');
    }, Math.min(180_000, Math.max(15_000, words * 900 + 8_000)));
    const clearGuard = () => window.clearTimeout(guard);
    utterance.onend = () => {
      if (generation !== this.generation) return;
      clearGuard();
      this.finish(item, 'ended');
    };
    utterance.onerror = (event) => {
      if (generation !== this.generation) return;
      clearGuard();
      this.finish(item, event.error === 'canceled' || event.error === 'interrupted' ? 'cancelled' : 'error');
    };
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch {
      this.finish(item, 'error');
    }
  }

  private commonUnavailable(): boolean {
    return typeof window === 'undefined' || !('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window);
  }
}

export const audio = new AudioController();

export function availableVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices();
}
