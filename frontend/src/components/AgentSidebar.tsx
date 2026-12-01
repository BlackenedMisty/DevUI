import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import type { AgentTab, Mode, ModelInfo, ModelStatus } from '../lib/types';
import { MODES, agentStatusLabel } from '../lib/ui';

interface Props {
  mode: Mode;
  open: boolean;
  models: ModelInfo[];
  modelId: string;
  agents: AgentTab[];
  activeTab: string;
  projectName?: string;
  onMode: (mode: Mode) => void;
  onModel: (id: string) => void;
  onAdd: () => void;
  onOpenTab: (key: string) => void;
  onUnload: (key: string) => void;
  onToggle: () => void;
}

export function AgentSidebar({ mode, open, models, modelId, agents, activeTab, projectName, onMode, onModel, onAdd, onOpenTab, onUnload, onToggle }: Props) {
  const [status, setStatus] = useState<ModelStatus[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const load = () => api.modelsStatus().then(d => { if (alive) setStatus(d.models ?? []); }).catch(e => { if (alive) setError((e as Error).message); });
    load();
    const id = setInterval(load, 6000);
    return () => { alive = false; clearInterval(id); };
  }, [open]);

  const byId = useMemo(() => new Map(status.map(m => [m.id, m])), [status]);
  const resident = byId.get(modelId);

  if (!open) {
    return (
      <aside className="agent-sidebar agent-sidebar--collapsed" aria-label="Agents">
        <button className="btn btn--icon" aria-label="Open agents sidebar" onClick={onToggle}>◀</button>
        <span className="agent-rail">Agents</span>
      </aside>
    );
  }

  return (
    <aside className="agent-sidebar" aria-label="Agents">
      <div className="agent-sidebar__head">
        <strong>Agents</strong>
        <button className="btn btn--icon" aria-label="Collapse agents sidebar" onClick={onToggle}>▶</button>
      </div>

      <div className="agent-sidebar__body">
        <section className="agent-block" aria-label="Mode">
          <div className="segmented segmented--full" role="group" aria-label="Mode">
            {MODES.map(value => <button key={value} aria-pressed={mode === value} onClick={() => onMode(value)}>{value}</button>)}
          </div>
        </section>

        <section className="agent-block" aria-label="Resident chat model settings">
          <h3>Resident chat model</h3>
          <div className="resident-row">
            <span className={`agent-dot ${resident?.loaded ? 'agent-dot--up' : resident?.lane_ok ? 'agent-dot--idle' : 'agent-dot--down'}`} title={resident?.loaded ? 'loaded' : resident?.lane_ok ? 'lane up, model idle' : 'lane down'} />
            <label className="sr-only" htmlFor="resident-model">Resident model</label>
            <select id="resident-model" value={modelId} onChange={e => onModel(e.target.value)}>
              {models.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </div>
          {resident && <p className="agent-meta">{resident.lane} · {resident.size_gb || '?'} GB · {resident.num_ctx.toLocaleString()} ctx</p>}
        </section>

        <section className="agent-block agent-block--grow" aria-label="Loaded agents">
          <div className="agent-block__head">
            <h3>Loaded agents</h3>
            <span className="agent-count">{agents.length}</span>
          </div>
          {agents.length === 0 && <p className="muted agent-empty">No agents loaded. Add a model to open a working tab.</p>}
          <div className="loaded-agents">
            {agents.map(agent => (
              <div key={agent.key} className={`loaded-agent ${activeTab === agent.key ? 'loaded-agent--active' : ''}`}>
                <button className="loaded-agent__open" onClick={() => onOpenTab(agent.key)}>
                  <span className={`agent-dot ${agent.status === 'running' || agent.status === 'starting' ? 'agent-dot--up' : agent.status === 'error' ? 'agent-dot--down' : 'agent-dot--idle'}`} />
                  <span className="loaded-agent__text">
                    <b>{agent.label}</b>
                    <small>{agent.interaction === 'interactive' ? 'interactive' : 'prompt → reply'} · {agent.contextSize.toLocaleString()} ctx</small>
                  </span>
                  <span className="loaded-agent__status">{agentStatusLabel(agent.status)}</span>
                </button>
                <button className="btn btn--icon" aria-label={`Unload ${agent.label}`} title="Unload and close tab" onClick={() => onUnload(agent.key)}>×</button>
              </div>
            ))}
          </div>
          <button className="btn btn--primary agent-add" onClick={onAdd} disabled={!modelId}>＋ Add selected model</button>
          <p className="agent-meta">Add configures the model selected above, then warms it.</p>
        </section>

        {projectName && <p className="agent-meta agent-project">Project: {projectName}</p>}
        {error && <p role="alert" className="status btn--danger">{error}</p>}
      </div>
    </aside>
  );
}
