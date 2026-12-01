import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { AgentConfigInput, Interaction, LoadResult, ModelInfo, ModelStatus, Skill } from '../lib/types';

interface Props {
  open: boolean;
  initialModel?: ModelInfo | null;
  onClose: () => void;
  onLoad: (config: AgentConfigInput) => Promise<LoadResult>;
}

type Step = 'pick' | 'configure';

export function AddModelPanel({ open, initialModel, onClose, onLoad }: Props) {
  const [step, setStep] = useState<Step>('pick');
  const [models, setModels] = useState<ModelStatus[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<ModelStatus | null>(null);
  const [contextSize, setContextSize] = useState(32768);
  const [systemPrompt, setSystemPrompt] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<Set<string>>(new Set());
  const [interaction, setInteraction] = useState<Interaction>('interactive');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery(''); setError(''); setLoading(false);
    setContextSize(32768); setSystemPrompt(''); setSelectedSkills(new Set()); setInteraction('interactive');
    if (initialModel) {
      setPicked({ ...initialModel, lane_ok: true, loaded: false, size_gb: 0 });
      setContextSize(initialModel.num_ctx || 32768);
      setStep('configure');
    } else {
      setPicked(null);
      setStep('pick');
    }
    api.modelsStatus().then(d => setModels(d.models ?? [])).catch(e => setError((e as Error).message));
    api.skills().then(d => setSkills(d.skills ?? [])).catch(() => setSkills([]));
  }, [open, initialModel]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const available = models.filter(m => m.label.toLowerCase().includes(query.toLowerCase()));
  const total = available.reduce((sum, m) => sum + (m.size_gb || 0), 0);

  function use(model: ModelStatus) {
    setPicked(model);
    setContextSize(model.num_ctx || 32768);
    setStep('configure');
  }

  function toggleSkill(id: string) {
    setSelectedSkills(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }

  async function load() {
    if (!picked) return;
    setLoading(true); setError('');
    const result = await onLoad({
      modelId: picked.id,
      label: picked.label,
      lane: picked.lane,
      model: picked.model,
      contextSize,
      systemPrompt,
      skills: [...selectedSkills],
      interaction
    });
    setLoading(false);
    if (!result.ok) { setError(result.error || 'Could not load the model.'); return; }
    onClose();
  }

  return (
    <div className="panel-overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="panel panel--model" role="dialog" aria-modal="true" aria-label="Add agent model">
        <header className="panel__head">
          <div>
            <h2>{step === 'pick' ? 'Add a model' : 'Configure agent'}</h2>
            <p className="status">{step === 'pick' ? `${available.length} models · ${total.toFixed(1)} GB available` : picked?.label}</p>
          </div>
          <button className="btn btn--icon" aria-label="Close" onClick={onClose}>×</button>
        </header>

        {step === 'pick' ? (
          <>
            <label className="sr-only" htmlFor="model-search">Search models</label>
            <input id="model-search" className="panel__input" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search models…" />
            <div className="model-pick-list">
              {available.map(model => (
                <button key={model.id} className="model-pick" onClick={() => use(model)}>
                  <span className={`agent-dot ${model.loaded ? 'agent-dot--up' : model.lane_ok ? 'agent-dot--idle' : 'agent-dot--down'}`} />
                  <span className="model-pick__text">
                    <b>{model.label}</b>
                    <small>{model.role} · {model.lane}</small>
                  </span>
                  <span className="model-pick__meta">{model.size_gb || '?'} GB<br />{model.num_ctx.toLocaleString()} ctx</span>
                  <span className="model-pick__use">Use</span>
                </button>
              ))}
              {available.length === 0 && <p className="muted">No models match that search.</p>}
            </div>
          </>
        ) : (
          <>
            <div className="config-grid">
              <label className="config-field">
                <span>Context size</span>
                <input type="number" min={1024} step={1024} value={contextSize} onChange={e => setContextSize(Number(e.target.value) || 0)} />
                <small>Default {picked?.num_ctx.toLocaleString()} · lane {picked?.lane}</small>
              </label>
              <label className="config-field">
                <span>Interaction</span>
                <select value={interaction} onChange={e => setInteraction(e.target.value as Interaction)}>
                  <option value="interactive">Interactive session</option>
                  <option value="oneshot">Send prompt → get reply</option>
                </select>
                <small>Interactive keeps a running thread. Prompt/reply is single-shot.</small>
              </label>
            </div>

            <label className="config-field">
              <span>System prompt</span>
              <textarea rows={4} value={systemPrompt} onChange={e => setSystemPrompt(e.target.value)} placeholder="Leave blank for the READ-only agent default." />
            </label>

            <fieldset className="config-skills">
              <legend>Skills</legend>
              {skills.length === 0 && <p className="muted">No skills configured.</p>}
              {skills.map(skill => (
                <label key={skill.id} className="config-skill">
                  <input type="checkbox" checked={selectedSkills.has(skill.id)} onChange={() => toggleSkill(skill.id)} />
                  <span><b>{skill.name}</b>{skill.description && <small>{skill.description}</small>}</span>
                </label>
              ))}
            </fieldset>

            <div className="panel__actions">
              <button className="btn" onClick={() => setStep('pick')} disabled={loading}>Back</button>
              <button className="btn btn--primary" onClick={load} disabled={loading || contextSize < 1024}>
                {loading ? 'Warming model…' : 'Load'}
              </button>
            </div>
            <p className="hint">Load warms the model on its lane so the first reply is fast.</p>
          </>
        )}

        {error && <p role="alert" className="status btn--danger">{error}</p>}
      </div>
    </div>
  );
}
