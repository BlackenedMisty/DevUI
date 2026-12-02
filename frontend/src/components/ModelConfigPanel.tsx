import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import type { AppMode, ColorTarget, Interaction, ModelInfo, ModelStatus, PanelConfigInput, Placement, PromptFile, Skill } from '../lib/types';

interface Props {
  open: boolean;
  mode: AppMode;
  initialModel?: ModelInfo | null;
  existing: PanelConfigInput[];
  submitLabel?: string;
  onClose: () => void;
  onSave: (config: PanelConfigInput) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string } | void;
}

type Step = 'pick' | 'configure';
const COLORS = ['#60a5fa', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#fb923c', '#22d3ee', '#f87171'];
const TOOLS = [
  { id: 'rag', label: 'RAG knowledge' },
  { id: 'files', label: 'Project files' },
  { id: 'web', label: 'Web browser' },
  { id: 'git', label: 'Git status' }
];

export function ModelConfigPanel({ open, mode, initialModel, existing, submitLabel = 'Load', onClose, onSave }: Props) {
  const [step, setStep] = useState<Step>('pick');
  const [models, setModels] = useState<ModelStatus[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [prompts, setPrompts] = useState<PromptFile[]>([]);
  const [query, setQuery] = useState('');
  const [laneFilter, setLaneFilter] = useState('all');
  const [skillQuery, setSkillQuery] = useState('');
  const [promptQuery, setPromptQuery] = useState('');
  const [promptError, setPromptError] = useState('');
  const [picked, setPicked] = useState<ModelInfo | null>(null);
  const [contextSize, setContextSize] = useState(32768);
  const [systemPrompt, setSystemPrompt] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<Set<string>>(new Set());
  const [interaction, setInteraction] = useState<Interaction>('interactive');
  const [placement, setPlacement] = useState<Placement>('auto');
  const [color, setColor] = useState(COLORS[0]);
  const [colorTarget, setColorTarget] = useState<ColorTarget>('text');
  const [minWords, setMinWords] = useState<string>('');
  const [maxWords, setMaxWords] = useState<string>('');
  const [turns, setTurns] = useState<string>('');
  const [selectedTools, setSelectedTools] = useState<Set<string>>(new Set(['rag', 'files']));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery(''); setLaneFilter('all'); setSkillQuery(''); setPromptQuery(''); setPromptError(''); setError(''); setSaving(false);
    setSystemPrompt(''); setSelectedSkills(new Set()); setInteraction('interactive');
    setPlacement('auto'); setColor(COLORS[0]); setColorTarget('text');
    setMinWords(''); setMaxWords(''); setTurns(''); setSelectedTools(new Set(['rag', 'files']));
    if (initialModel) {
      setPicked(initialModel); setContextSize(initialModel.num_ctx || 32768); setStep('configure');
    } else {
      setPicked(null); setContextSize(32768); setStep('pick');
    }
    api.modelsStatus().then(d => setModels(d.models ?? [])).catch(e => setError((e as Error).message));
    api.skills().then(d => setSkills(d.skills ?? [])).catch(() => setSkills([]));
    api.prompts('', 2000).then(d => setPrompts(d.prompts ?? [])).catch(() => setPrompts([]));
  }, [open, initialModel, mode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const usage = useMemo(() => ({
    left: existing.some(item => item.slot === 'left'),
    right: existing.some(item => item.slot === 'right'),
    center: existing.filter(item => item.slot === 'center').length
  }), [existing]);

  if (!open) return null;
  const available = models.filter(model =>
    (laneFilter === 'all' || model.lane === laneFilter) &&
    `${model.label} ${model.role} ${model.lane}`.toLowerCase().includes(query.toLowerCase())
  );
  const filteredSkills = skills.filter(skill =>
    `${skill.id} ${skill.description ?? ''}`.toLowerCase().includes(skillQuery.toLowerCase())
  );
  const filteredPrompts = prompts.filter(prompt =>
    `${prompt.name} ${prompt.file ?? ''} ${prompt.description ?? ''}`.toLowerCase().includes(promptQuery.toLowerCase())
  );

  function useModel(model: ModelStatus) {
    setPicked(model); setContextSize(model.num_ctx || 32768); setStep('configure');
  }

  function toggleSkill(id: string) {
    setSelectedSkills(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }
  function toggleTool(id: string) {
    setSelectedTools(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }

  async function usePrompt(id: string) {
    setPromptError('');
    try {
      const prompt = await api.readPrompt(id);
      setSystemPrompt(prompt.content);
    } catch (exc) {
      setPromptError(String(exc));
    }
  }

  async function save() {
    if (!picked) return;
    const min = minWords.trim() ? Number(minWords) : null;
    const max = maxWords.trim() ? Number(maxWords) : null;
    const turnCount = turns.trim() ? Number(turns) : null;
    if (min !== null && (!Number.isFinite(min) || min < 0)) { setError('Minimum words must be 0 or more.'); return; }
    if (max !== null && (!Number.isFinite(max) || max < 1)) { setError('Maximum words must be at least 1.'); return; }
    if (min !== null && max !== null && min > max) { setError('Minimum words cannot exceed maximum words.'); return; }
    if (turnCount !== null && (!Number.isFinite(turnCount) || turnCount < 0)) { setError('Turns must be 0 or more.'); return; }
    setSaving(true); setError('');
    const config: PanelConfigInput = {
      modelId: picked.id, label: picked.label, lane: picked.lane, model: picked.model,
      slot: mode === 'interactive' ? placement : 'center',
      contextSize, systemPrompt, skills: [...selectedSkills], interaction,
      color, colorTarget, minWords: min, maxWords: max,
      turns: mode === 'interactive' ? null : turnCount, tools: [...selectedTools]
    };
    const result = await onSave(config);
    setSaving(false);
    if (result && !result.ok) { setError(result.error || 'Could not load that model.'); return; }
    onClose();
  }

  return (
    <div className="panel-overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="panel panel--model" role="dialog" aria-modal="true" aria-label="Configure model">
        <header className="panel__head">
          <div>
            <h2>{step === 'pick' ? 'Add a model' : mode === 'briefing' ? 'Briefing model' : mode === 'roleplay' ? 'Roleplay character' : 'Configure model'}</h2>
            <p className="status">{step === 'pick' ? `${available.length} models available` : picked?.label}</p>
          </div>
          <button className="btn btn--icon" aria-label="Close" onClick={onClose}>×</button>
        </header>

        {step === 'pick' ? (
          <>
            <label className="sr-only" htmlFor="model-search">Search models</label>
            <input id="model-search" className="panel__input" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search models by name, role or lane…" />
            <div className="filter-bar" role="group" aria-label="Runtime filter">
              {['all', 'docker-gpu', 'docker-cpu', 'nas'].map(lane => (
                <button key={lane} className="filter-chip" aria-pressed={laneFilter === lane} onClick={() => setLaneFilter(lane)}>{lane === 'all' ? 'All runtimes' : lane}</button>
              ))}
            </div>
            <p className="hint">{available.length} shown of {models.length}</p>
            <div className="model-pick-list">
              {available.map(model => (
                <button key={model.id} className="model-pick" onClick={() => useModel(model)}>
                  <span className={`agent-dot ${model.loaded ? 'agent-dot--up' : model.lane_ok ? 'agent-dot--idle' : 'agent-dot--down'}`} />
                  <span className="model-pick__text"><b>{model.label}</b><small>{model.role} · {model.lane}</small></span>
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
              {mode === 'interactive' ? (
                <label className="config-field">
                  <span>Placement</span>
                  <select value={placement} onChange={e => setPlacement(e.target.value as Placement)}>
                    <option value="auto">Auto — next available</option>
                    <option value="left">Left panel{usage.left ? ' (occupied)' : ''}</option>
                    <option value="right">Right panel{usage.right ? ' (occupied)' : ''}</option>
                    <option value="center">Center ({usage.center} loaded)</option>
                    <option value="all">All slots — separate panels</option>
                  </select>
                  <small>Occupied or running slots are skipped.</small>
                </label>
              ) : (
                <label className="config-field">
                  <span>Turn count</span>
                  <input type="number" min={0} step={1} value={turns} onChange={e => setTurns(e.target.value)} placeholder="Unlimited" />
                  <small>Blank = unlimited. Introductions never count.</small>
                </label>
              )}
            </div>

            <label className="config-field">
              <span>System prompt / role</span>
              <textarea rows={4} value={systemPrompt} onChange={e => setSystemPrompt(e.target.value)} placeholder={mode === 'interactive' ? 'Leave blank for the READ-only agent default.' : 'You are the system engineer…'} />
            </label>

            <div className="config-grid">
              <label className="config-field">
                <span>Min words</span>
                <input type="number" min={0} step={10} value={minWords} onChange={e => setMinWords(e.target.value)} placeholder="No minimum" />
              </label>
              <label className="config-field">
                <span>Max words</span>
                <input type="number" min={1} step={10} value={maxWords} onChange={e => setMaxWords(e.target.value)} placeholder="No maximum" />
                <small>Bounds the reply and the spoken turn so audio cannot run for minutes.</small>
              </label>
              {mode !== 'interactive' && (
                <label className="config-field">
                  <span>Text colour</span>
                  <div className="color-row">
                    <input type="color" value={color} onChange={e => setColor(e.target.value)} aria-label="Model colour" />
                    <select value={colorTarget} onChange={e => setColorTarget(e.target.value as ColorTarget)}>
                      <option value="text">Colour text</option>
                      <option value="name">Colour name</option>
                    </select>
                  </div>
                </label>
              )}
            </div>

            <fieldset className="config-skills">
              <legend>Prompts ({prompts.length})</legend>
              <input className="panel__input" value={promptQuery} onChange={e => setPromptQuery(e.target.value)} placeholder="Search prompts and commands…" />
              <div className="config-scroll">
                {filteredPrompts.slice(0, 30).map(prompt => (
                  <button key={prompt.id} className="list-row" onClick={() => { void usePrompt(prompt.id); }}>
                    <span><b>{prompt.name}</b>{prompt.file && <small>{prompt.file}</small>}</span>
                    <small>{prompt.source}</small>
                  </button>
                ))}
                {filteredPrompts.length === 0 && <p className="muted">No prompts match.</p>}
              </div>
              {promptError && <p role="alert" className="status btn--danger">{promptError}</p>}
              <p className="hint">Using a prompt fills the system prompt; you can edit it.</p>
            </fieldset>

            <fieldset className="config-skills">
              <legend>Skills ({selectedSkills.size} selected / {skills.length})</legend>
              <input className="panel__input" value={skillQuery} onChange={e => setSkillQuery(e.target.value)} placeholder="Search skills…" />
              <div className="config-scroll">
                {filteredSkills.slice(0, 80).map(skill => (
                  <label key={skill.id} className="config-skill">
                    <input type="checkbox" checked={selectedSkills.has(skill.id)} onChange={() => toggleSkill(skill.id)} />
                    <span><b>{skill.name}</b>{skill.description && <small>{skill.description}</small>}</span>
                  </label>
                ))}
                {filteredSkills.length === 0 && <p className="muted">No skills match.</p>}
              </div>
            </fieldset>

            <fieldset className="config-skills">
              <legend>Tools</legend>
              {TOOLS.map(tool => (
                <label key={tool.id} className="config-skill">
                  <input type="checkbox" checked={selectedTools.has(tool.id)} onChange={() => toggleTool(tool.id)} />
                  <span><b>{tool.label}</b></span>
                </label>
              ))}
            </fieldset>

            {mode === 'interactive' && (
              <label className="config-field">
                <span>Interaction</span>
                <select value={interaction} onChange={e => setInteraction(e.target.value as Interaction)}>
                  <option value="interactive">Interactive session</option>
                  <option value="oneshot">Send prompt → get reply</option>
                </select>
              </label>
            )}

            <div className="panel__actions">
              <button className="btn" onClick={() => setStep('pick')} disabled={saving}>Back</button>
              <button className="btn btn--primary" onClick={save} disabled={saving || contextSize < 1024}>{saving ? 'Warming…' : submitLabel}</button>
            </div>
            <p className="hint">Saving warms the model on its lane so the first reply is fast.</p>
          </>
        )}

        {error && <p role="alert" className="status btn--danger">{error}</p>}
      </div>
    </div>
  );
}
