import type { AgentTab } from '../lib/types';

export function AgentView({ tab, onStop }: { tab: AgentTab; onStop: () => void }) {
  return (
    <section className="agent-view" aria-live="polite">
      <header className="agent-view__head">
        <div>
          <h2>{tab.label}</h2>
          <p className="status">{tab.status}{tab.error ? ` · ${tab.error}` : ''} · {tab.elapsed ?? 0}s</p>
        </div>
        {tab.status === 'running' && <button className="btn btn--danger" onClick={onStop}>Stop</button>}
      </header>
      <article className="agent-view__body">
        {tab.content ? <pre>{tab.content}</pre> : <p className="muted">Waiting for the first token…</p>}
      </article>
    </section>
  );
}
