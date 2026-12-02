/** Single-speaker TTS queue. Kokoro first, browser speechSynthesis fallback. */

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
  kokoroVoice?: string;
  maxWords: number | null;
  resolve: (result: SpeechResult) => void;
}

function revoke(url: string | null): void {
  if (url) { try { URL.revokeObjectURL(url); } catch { /* ignore */ } }
}

export class AudioController {
  private queue: QueueItem[] = [];
  private current: QueueItem | null = null;
  private currentAudio: HTMLAudioElement | null = null;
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
      if (this.currentAudio) {
        this.currentAudio.pause();
        this.currentAudio.src = '';
        this.currentAudio = null;
      }
      try { window.speechSynthesis?.cancel(); } catch { /* unavailable */ }
      item.resolve({ status: 'cancelled', characterId: item.characterId });
    }
    this.speaking = false;
  }

  private finish(item: QueueItem, status: SpeechStatus): void {
    if (this.current !== item) return;
    this.current = null;
    this.currentAudio = null;
    this.speaking = false;
    item.resolve({ status, characterId: item.characterId });
    this.pump();
  }

  private pump(): void {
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
    const words = text.split(/\s+/).filter(Boolean).length;
    const guard = window.setTimeout(() => {
      if (generation !== this.generation) return;
      this.stopCurrent();
      this.finish(item, 'error');
    }, Math.min(180_000, Math.max(15_000, words * 900 + 8_000)));
    const done = (status: SpeechStatus) => {
      if (generation !== this.generation) return;
      window.clearTimeout(guard);
      this.finish(item, status);
    };
    const browserFallback = () => {
      if (generation !== this.generation) return;
      const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
      if (!synth || !('SpeechSynthesisUtterance' in window)) { done('unavailable'); return; }
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices();
      const voice = item.voice ? voices.find(v => v.name === item.voice || v.voiceURI === item.voice) : undefined;
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }
      utterance.rate = 1;
      utterance.onend = () => done('ended');
      utterance.onerror = (event) => done(event.error === 'canceled' || event.error === 'interrupted' ? 'cancelled' : 'error');
      try {
        synth.cancel();
        synth.speak(utterance);
      } catch {
        done('error');
      }
    };

    const kokoroVoice = item.kokoroVoice || 'af_heart';
    fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice: kokoroVoice }),
    })
      .then(response => {
        if (!response.ok) throw new Error(`tts ${response.status}`);
        return response.blob();
      })
      .then(blob => {
        if (generation !== this.generation) return;
        const url = URL.createObjectURL(blob);
        const element = new Audio(url);
        this.currentAudio = element;
        element.onended = () => { revoke(url); done('ended'); };
        element.onerror = () => { revoke(url); browserFallback(); };
        element.play().catch(() => { revoke(url); browserFallback(); });
      })
      .catch(() => browserFallback());
  }

  private stopCurrent(): void {
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio = null;
    }
    try { window.speechSynthesis?.cancel(); } catch { /* unavailable */ }
  }
}

export const audio = new AudioController();

export function availableVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices();
}
