interface DocAgent {
  key: string;
  label: string;
  content: string;
  status: string;
}

interface Props {
  doc: string;
  onDoc: (value: string) => void;
  split: boolean;
  onSplit: (value: boolean) => void;
  agents: DocAgent[];
  activeAgentKey?: string;
  projectName?: string;
  onOpenTab: (key: string) => void;
  onStartBuild: () => void;
  onSendToComposer: () => void;
}

function AgentColumn({ agent, onOpen, onAppend }: { agent?: DocAgent; onOpen?: () => void; onAppend?: () => void }) {
  if (!agent) {
    return (
      <aside className="doc-col doc-col--empty" aria-label="Agent output">
        <p className="muted">Load another agent to compare plans side by side.</p>
      </aside>
    );
  }
  return (
    <aside className="doc-col" aria-label={`${agent.label} output`}>
      <div className="doc-col__head">
        <span className={`agent-dot ${agent.status === 'running' || agent.status === 'starting' ? 'agent-dot--up' : agent.status === 'error' ? 'agent-dot--down' : 'agent-dot--idle'}`} />
        <b>{agent.label}</b>
        <button className="btn btn--icon" aria-label={`Open ${agent.label}`} onClick={onOpen}>↗</button>
      </div>
      <pre className="doc-col__body">{agent.content || 'No output yet.'}</pre>
      <button className="btn doc-col__append" disabled={!agent.content} onClick={onAppend}>Append to doc</button>
    </aside>
  );
}

export function DocumentPanel({ doc, onDoc, split, onSplit, agents, activeAgentKey, projectName, onOpenTab, onStartBuild, onSendToComposer }: Props) {
  const activeIndex = Math.max(0, agents.findIndex(a => a.key === activeAgentKey));
  const left = agents[activeIndex] ?? agents[0];
  const right = agents.find(a => a.key !== left?.key);

  async function copy() { await navigator.clipboard.writeText(doc).catch(() => undefined); }

  return (
    <section className="doc-panel" aria-label="Shared document">
      <header className="doc-panel__bar">
        <div className="doc-panel__title">
          <strong>Shared document</strong>
          {projectName && <span className="chip">{projectName}</span>}
        </div>
        <div className="doc-panel__actions">
          <button className="btn" aria-pressed={split} onClick={() => onSplit(!split)}>{split ? 'Single' : 'Split agents'}</button>
          <button className="btn" disabled={!doc.trim()} onClick={copy}>Copy</button>
          <button className="btn" disabled={!doc.trim()} onClick={onSendToComposer}>To composer</button>
          <button className="btn btn--primary" disabled={!doc.trim()} onClick={onStartBuild}>Start build</button>
        </div>
      </header>
      <div className="doc-workbench" data-split={split}>
        {split && <AgentColumn agent={left} onOpen={() => left && onOpenTab(left.key)} onAppend={() => left && onDoc(`${doc}${doc ? '\n\n' : ''}${left.content}`)} />}
        <div className="doc-editor">
          <label className="sr-only" htmlFor="shared-doc">Shared document</label>
          <textarea id="shared-doc" value={doc} onChange={e => onDoc(e.target.value)} placeholder="Plans, questions and decisions land here. Pull an agent's answer in, edit it, then start a build." />
        </div>
        {split && <AgentColumn agent={right} onOpen={() => right && onOpenTab(right.key)} onAppend={() => right && onDoc(`${doc}${doc ? '\n\n' : ''}${right.content}`)} />}
      </div>
    </section>
  );
}
