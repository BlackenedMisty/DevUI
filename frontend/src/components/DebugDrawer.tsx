import { useEffect, useState } from 'react';
import { api } from '../lib/api';

type Lane = { lane: string; ok: boolean; version?: { version?: string }; models?: { name: string }[]; error?: string };

export function DebugDrawer() {
  const [open, setOpen] = useState(false);
  const [system, setSystem] = useState<Record<string, unknown> | null>(null);
  const [metrics, setMetrics] = useState<Record<string, unknown>[]>([]);
  const [pull, setPull] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function refresh() {
    try {
      const [s, m] = await Promise.all([api.system(), api.metrics()]);
      setSystem(s);
      setMetrics(m.metrics ?? []);
    } catch (e) { setError((e as Error).message); }
  }
  useEffect(() => {
    if (!open) return;
    refresh();
    const id = setInterval(refresh, 5000);
    return () => clearInterval(id);
  }, [open]);

  async function doPull() {
    setMessage(''); setError('');
    try { const result = await api.pullModel(pull); setMessage(JSON.stringify(result).slice(0, 300)); }
    catch (e) { setError((e as Error).message); }
  }

  const lanes = (system?.lanes ?? []) as Lane[];
  const gpu = String(system?.gpu ?? '—');
  return (
    <>
      <button className="debug-fab" onClick={() => setOpen(!open)} aria-expanded={open}>Debug</button>
      {open && (
        <aside className="debug-drawer" aria-label="Debug">
          <div className="debug-drawer__head"><h2>Debug</h2><button className="btn btn--icon" onClick={() => setOpen(false)} aria-label="Close debug">×</button></div>
          {error && <p role="alert" className="status btn--danger">{error}</p>}
          <section>
            <h3>Lanes</h3>
            {lanes.map((lane) => <div key={lane.lane} className="debug-row"><span>{lane.lane}</span><span className={lane.ok ? 'ok' : 'bad'}>{lane.ok ? 'up' : 'down'}</span><span className="muted">{lane.version?.version ?? lane.error ?? ''}</span></div>)}
            <p className="status">GPU: {gpu}</p>
          </section>
          <section>
            <h3>Last turns</h3>
            <div className="debug-table">
              {metrics.slice(0, 8).map((m) => <div key={String(m.turn_id)} className="debug-row"><span>{String(m.lane)}</span><span>{String(m.output_tokens ?? 0)} tok</span><span>{String(m.duration_ms ?? 0)} ms</span><span>{String(m.num_ctx ?? 0)} ctx</span></div>)}
              {metrics.length === 0 && <p className="muted">No metrics yet.</p>}
            </div>
          </section>
          <section>
            <h3>Pull model</h3>
            <div className="debug-pull"><input value={pull} onChange={e => setPull(e.target.value)} placeholder="nas:5001/models/..." /><button className="btn" onClick={doPull} disabled={!pull.startsWith('nas:5001/models/')}>Pull</button></div>
            {message && <pre className="debug-pre">{message}</pre>}
          </section>
        </aside>
      )}
    </>
  );
}
