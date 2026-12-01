import { render, screen } from '@testing-library/react';
import App from './App';
import { expect, it, vi } from 'vitest';

vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.includes('/api/conversations')) return new Response(JSON.stringify([]), { status: 200 });
  if (url.includes('/health')) return new Response(JSON.stringify({ ok: true }), { status: 200 });
  return new Response(JSON.stringify({}), { status: 200 });
}));

it('renders DevUI shell with PLAN/BUILD and lanes', async () => {
  render(<App />);
  expect((await screen.findAllByText('DevUI')).length).toBeGreaterThan(0);
  expect(screen.getAllByRole('button', { name: 'PLAN' }).length).toBeGreaterThan(0);
  expect(screen.getAllByRole('button', { name: 'BUILD' }).length).toBeGreaterThan(0);
  expect(screen.getAllByRole('button', { name: 'REVIEW' }).length).toBeGreaterThan(0);
  expect(screen.getByLabelText('Resident model')).toBeTruthy();
  expect(screen.getByLabelText('Send to')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Document' })).toBeTruthy();
});
