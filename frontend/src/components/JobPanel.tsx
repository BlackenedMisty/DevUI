import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { ClientRequest } from '../lib/types';

const STATES = ['approved', 'in_progress', 'failed_build', 'failed', 'cancelled', 'code_complete'];

export function JobPanel() {
  const [items, setItems] = useState<ClientRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  async function refresh() {
    try {
      const groups = await Promise.all(STATES.map(s => api.clientRequests(s)));
      setItems(groups.flatMap(g => g.items ?? []));
    } catch (e) { setError(String(e)); }
  }
  useEffect(() => { refresh(); const id = setInterval(refresh, 5000); return () => clearInterval(id); }, []);

  async function run(id: number, fn: () => Promise<unknown>) {
    setBusy(id); setError(null);
    try { await fn(); await refresh(); } catch (e) { setError(String(e)); } finally { setBusy(null); }
  }

  if (items.length === 0 && !error) return null;
  return (
    <section className="jobs" aria-label="Client jobs">
      <h2 className="jobs__title">Client jobs</h2>
      {items.map(item => (
        <article key={item.id} className="job">
          <div className="job__head">
            <strong>{item.title}</strong>
            <span className="job__state">{item.state}{item.job_phase ? ` · ${item.job_phase}` : ''}</span>
          </div>
          <div className="job__actions">
            {item.state === 'approved' && <button className="btn btn--primary" disabled={busy === item.id} onClick={() => run(item.id, () => api.startJob(item.id))}>Start job</button>}
            {item.job_id && item.job_phase && ['planning', 'awaiting_plan_approval'].includes(item.job_phase) && (
              <button className="btn" disabled={busy === item.id} onClick={() => { const plan = prompt('Plan markdown'); if (plan) run(item.id, () => api.approvePlan(item.job_id!, plan)); }}>Approve plan</button>
            )}
            {item.job_id && item.job_phase === 'done' && (
              <button className="btn" disabled={busy === item.id} onClick={() => { const sha = prompt('40-hex commit SHA'); if (sha) run(item.id, () => api.pushJob(item.job_id!, sha)); }}>Push</button>
            )}
            {item.job_id && ['failed_build', 'failed', 'cancelled'].includes(item.job_phase ?? '') && (
              <button className="btn" disabled={busy === item.id} onClick={() => run(item.id, () => api.retryJob(item.job_id!))}>Retry</button>
            )}
            {item.job_id && !['code_complete', 'cancelled'].includes(item.state) && (
              <button className="btn btn--danger" disabled={busy === item.id} onClick={() => run(item.id, () => api.cancelJob(item.job_id!, 'cancelled in DevUI'))}>Cancel</button>
            )}
          </div>
        </article>
      ))}
      {error && <div role="alert" className="status btn--danger">{error}</div>}
    </section>
  );
}
