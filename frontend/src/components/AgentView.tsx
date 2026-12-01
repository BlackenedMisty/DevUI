import type { AgentTab } from '../lib/types';
import { agentStatusLabel } from '../lib/ui';

export function AgentView({ tab, onStop }: { tab: AgentTab; onStop: () => void }) {
  return (
    <section className="agent-view" aria-live="polite">
      <header className="agent-view__head">
        <div>
          <h2>{tab.label}</h2>
          <p className="status">
            {agentStatusLabel(tab.status)}{tab.error ? ` · ${tab.error}` : ''} · {tab.elapsed ?? 0}s · {tab.contextSize.toLocaleString()} ctx · {tab.interaction === 'interactive' ? 'interactive' : 'prompt → reply'}
          </p>
          {tab.skills.length > 0 && <p className="status">Skills: {tab.skills.join(', ')}</p>}
        </div>
        {tab.status === 'running' && <button className="btn btn--danger" onClick={onStop}>Stop</button>}
      </header>
      {tab.systemPrompt && <details className="agent-view__system"><summary>System prompt</summary><pre>{tab.systemPrompt}</pre></details>}
      <article className="agent-view__body">
        {tab.content
          ? <pre>{tab.content}</pre>
          : <p className="muted">{tab.status === 'running' || tab.status === 'starting' ? 'Waiting for the first token…' : 'Pick this agent in the composer below and send a message.'}</p>}
      </article>
    </section>
  );
}
