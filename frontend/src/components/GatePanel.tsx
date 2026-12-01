import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Gate } from '../lib/types';

export function GatePanel() {
  const [gates, setGates] = useState<Gate[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    try { const data = await api.gates(); setGates(data.gates ?? []); } catch (e) { setError(String(e)); }
  }
  useEffect(() => { refresh(); const id = setInterval(refresh, 2000); return () => clearInterval(id); }, []);

  async function approve(gate: Gate) {
    setBusy(gate.id); setError(null);
    try { await api.approveGate(gate.id, gate.risk === 'GIT-PUSH'); await refresh(); } catch (e) { setError(String(e)); } finally { setBusy(null); }
  }
  async function deny(gate: Gate) {
    setBusy(gate.id); setError(null);
    try { await api.denyGate(gate.id); await refresh(); } catch (e) { setError(String(e)); } finally { setBusy(null); }
  }

  if (gates.length === 0 && !error) return null;
  return (
    <section className="gates" aria-label="Pending approvals">
      <h2 className="gates__title">Approvals</h2>
      {gates.map(gate => (
        <article key={gate.id} className="gate" aria-label={`${gate.tool} approval`}>
          <div className="gate__head"><strong>{gate.tool}</strong><span className="gate__risk">{gate.risk}</span></div>
          <pre className="gate__preview">{gate.preview}</pre>
          <div className="gate__actions">
            <button className="btn btn--primary" disabled={busy === gate.id} onClick={() => approve(gate)}>{gate.risk === 'GIT-PUSH' ? 'Confirm push' : 'Approve'}</button>
            <button className="btn btn--danger" disabled={busy === gate.id} onClick={() => deny(gate)}>Deny</button>
          </div>
        </article>
      ))}
      {error && <div role="alert" className="status btn--danger">{error}</div>}
    </section>
  );
}
