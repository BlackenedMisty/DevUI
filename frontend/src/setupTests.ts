import { vi } from 'vitest';

Object.assign(globalThis, { confirm: vi.fn(() => true), prompt: vi.fn(() => 'ok') });
