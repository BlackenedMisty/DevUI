import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import type { AgentJob, Mode, ModelStatus } from '../lib/types';

interface Props {
  mode: Mode;
  open: boolean;
  excludeModelId?: string;
  onMode: (mode: Mode) => void;
  onRun: (modelIds: string[], prompt: string) => void;
  onOpen: (jobId: string) => void;
  onToggle: () => void;
}

const MODES: Mode[] = ['PLAN', 'REVIEW', 'BUILD'];

export function AgentSidebar({ mode, open, excludeModelId, onMode, onRun, onOpen, onToggle }: Props) {
  const [models, setModels] = useState<ModelStatus[]>([]);
  const [jobs, setJobs] = useState<AgentJob[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set(['qwen3.5-4b']));
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState('');

  async function refresh() {
    try {
      const [m, a] = await Promise.all([api.modelsStatus(), api.agents()]);
      setModels(m.models ?? []);
      setJobs(a.jobs ?? []);
    } catch (e) { setError((e as Error).message); }
  }
  useEffect(() => { refresh(); const id = setInterval(refresh, 4000); return () => clearInterval(id); }, []);

  const visible = useMemo(() => models.filter(m => m.id !== excludeModelId), [models, excludeModelId]);
  const total = useMemo(() => visible.filter(m => selected.has(m.id)).reduce((sum, m) => sum + (m.size_gb || 0), 0), [visible, selected]);
  const running = jobs.filter(j => j.status === 'running');

  useEffect(() => {
    if (!excludeModelId) return;
    setSelected(current => { if (!current.has(excludeModelId)) return current; const next = new Set(current); next.delete(excludeModelId); return next; });
  }, [excludeModelId]);

  function toggle(id: string) {
    setSelected(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }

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
      <div className="agent-split">
        <section className="agent-pane" aria-label="Mode and models">
          <div className="segmented" role="group" aria-label="Mode">
            {MODES.map(value => <button key={value} aria-pressed={mode === value} onClick={() => onMode(value)}>{value}</button>)}
          </div>

          <div className="agent-models">
            {visible.map(model => (
              <label key={model.id} className="agent-model">
                <input type="checkbox" checked={selected.has(model.id)} onChange={() => toggle(model.id)} />
                <span className={`agent-dot ${model.loaded ? 'agent-dot--up' : model.lane_ok ? 'agent-dot--idle' : 'agent-dot--down'}`} title={model.loaded ? 'running' : model.lane_ok ? 'lane up, model idle' : 'lane down'} />
                <span className="agent-model__text">
                  <b>{model.label}</b>
                  <small>{model.role} · {model.size_gb || '?'} GB</small>
                </span>
                <span className="agent-model__lane">{model.lane}</span>
              </label>
            ))}
          </div>

          <div className="agent-total">Selected {selected.size} · {total.toFixed(1)} GB total</div>
          <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={3} placeholder="Task for selected agents…" className="agent-prompt" />
          <button className="btn btn--primary" disabled={!prompt.trim() || selected.size === 0} onClick={() => { onRun([...selected], prompt); setPrompt(''); }}>Run on selected</button>
          {error && <p role="alert" className="status btn--danger">{error}</p>}
        </section>

        <section className="agent-pane agent-pane--status" aria-label="Running agents">
          <h3>Running / recent</h3>
          {running.length === 0 && jobs.length === 0 && <p className="muted">No agent jobs yet.</p>}
          {jobs.slice(0, 12).map(job => (
            <button key={job.id} className="agent-job" onClick={() => onOpen(job.id)}>
              <span className={`agent-dot ${job.status === 'running' ? 'agent-dot--up' : job.status === 'error' ? 'agent-dot--down' : 'agent-dot--idle'}`} />
              <span className="agent-job__text"><b>{job.label}</b><small>{job.status} · {job.elapsed_seconds}s · ETA {job.eta_seconds}s</small></span>
            </button>
          ))}
        </section>
      </div>
    </aside>
  );
}
