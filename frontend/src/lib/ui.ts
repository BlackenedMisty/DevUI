import type { Mode } from './types';

/** Display order is intentional: PLAN -> BUILD -> REVIEW. */
export const MODES: Mode[] = ['PLAN', 'BUILD', 'REVIEW'];

export function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

export function limitWords(text: string, max: number | null | undefined): string {
  if (!max || max <= 0) return text.trim();
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= max) return text.trim();
  return `${words.slice(0, max).join(' ')} …`;
}

export function agentStatusLabel(status: string): string {
  if (status === 'running') return 'running';
  if (status === 'starting') return 'warming';
  if (status === 'error') return 'error';
  if (status === 'cancelled') return 'cancelled';
  if (status === 'complete') return 'complete';
  return 'idle';
}
