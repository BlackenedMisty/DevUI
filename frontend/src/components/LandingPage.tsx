import { useEffect, useMemo, useState } from 'react';
import { ModelConfigPanel } from './ModelConfigPanel';
import { CharacterManagerPanel } from './CharacterManagerPanel';
import { api } from '../lib/api';
import { characterToConfig } from '../lib/roleplayRules';
import type { AppMode, ModelStatus, PanelConfigInput, Project, QueueMode, RoleplayCharacter, SessionRecord } from '../lib/types';

interface StartArgs {
  projectId: string;
  mode: AppMode;
  configs: PanelConfigInput[];
  queueMode: QueueMode;
  rewarm: boolean;
}

interface Props {
  projects: Project[];
  status: ModelStatus[];
  last: SessionRecord | null;
  busy: boolean;
  onCreateProject: (data: { project_id: string; name: string; path: string; remote?: string; branch?: string }) => Promise<Project>;
  onResume: (session: SessionRecord, rewarm: boolean) => Promise<{ ok: boolean; error?: string }>;
  onStart: (args: StartArgs) => Promise<{ ok: boolean; error?: string }>;
}

export function LandingPage({ projects, status, last, busy, onCreateProject, onResume, onStart }: Props) {
  const [projectId, setProjectId] = useState(projects[0]?.project_id ?? '');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createForm, setCreateForm] = useState({ name: '', project_id: '', path: '', remote: 'origin', branch: 'main' });
  const [mode, setMode] = useState<AppMode>('interactive');
  const [configs, setConfigs] = useState<PanelConfigInput[]>([]);
  const [characters, setCharacters] = useState<RoleplayCharacter[]>([]);
  const [managingCharacters, setManagingCharacters] = useState(false);
  const [queueMode, setQueueMode] = useState<QueueMode>('free');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [rewarm, setRewarm] = useState(true);

  useEffect(() => {
    if (!projectId && projects[0]) setProjectId(projects[0].project_id);
  }, [projects, projectId]);

  useEffect(() => {
    api.roleplayCharacters().then(data => setCharacters(data.characters ?? [])).catch(() => setCharacters([]));
  }, []);

  function addCharacter(character: RoleplayCharacter) {
    if (configs.some(config => config.characterId === character.id)) return;
    const ids = [...configs.map(config => config.characterId).filter(Boolean) as string[], character.id];
    const selected = ids.map(id => characters.find(item => item.id === id)).filter(Boolean) as RoleplayCharacter[];
    setConfigs(selected.map(item => characterToConfig(item, item.model, item.lane, selected)));
  }

  function addConfig(config: PanelConfigInput) {
    setConfigs(current => [...current, { ...config, slot: mode === 'interactive' ? config.slot : 'center' }]);
  }

  function removeConfig(index: number) {
    if (mode === 'roleplay') {
      const ids = configs.map(config => config.characterId).filter(Boolean) as string[];
      ids.splice(index, 1);
      const selected = ids.map(id => characters.find(item => item.id === id)).filter(Boolean) as RoleplayCharacter[];
      setConfigs(selected.map(item => characterToConfig(item, item.model, item.lane, selected)));
      return;
    }
    setConfigs(current => current.filter((_, i) => i !== index));
  }

  function changeMode(next: AppMode) {
    if (next === mode) return;
    setMode(next);
    setConfigs([]);
    setError('');
  }

  const loadedById = useMemo(() => new Map(status.map(item => [item.id, item.loaded])), [status]);
  const projectName = (id: string) => projects.find(p => p.project_id === id)?.name ?? id;
  const lastMissing = last ? last.panels.filter(panel => !loadedById.get(panel.modelId)).length : 0;

  async function createProject() {
    setCreateError('');
    try {
      const project = await onCreateProject(createForm);
      setProjectId(project.project_id);
      setCreating(false);
      setCreateForm({ name: '', project_id: '', path: '', remote: 'origin', branch: 'main' });
    } catch (exc) {
      setCreateError(String(exc));
    }
  }

  async function start() {
    setError('');
    if (!projectId) { setError('Choose a project first.'); return; }
    if (configs.length === 0) { setError(mode === 'roleplay' ? 'Add at least one character.' : 'Add at least one model.'); return; }
    const result = await onStart({ projectId, mode, configs, queueMode, rewarm: true });
    if (!result.ok) setError(result.error || 'Could not start that session.');
  }

  async function resume() {
    if (!last) return;
    setError('');
    const result = await onResume(last, lastMissing > 0 ? rewarm : false);
    if (!result.ok) setError(result.error || 'Could not resume that session.');
  }

  return (
    <div className="landing">
      <header className="landing__head">
        <div>
          <div className="brand brand--lg">DevUI</div>
          <p className="muted">Choose a project once, choose how the room works, then load.</p>
        </div>
        <span className="chip">Local · closed LAN</span>
      </header>

      {last && (
        <section className="landing__card landing__card--resume" aria-label="Continue last session">
          <div className="landing__card-head">
            <div>
              <h2>Continue last session?</h2>
              <p className="muted">
                {projectName(last.project_id)} · {last.mode} · {last.panels.length} model{last.panels.length === 1 ? '' : 's'} · {last.status}
              </p>
            </div>
            <span className={`chip ${lastMissing ? 'chip--warn' : ''}`}>{lastMissing ? `${lastMissing} not loaded` : 'models ready'}</span>
          </div>
          <p className="landing__models">{last.panels.map(panel => panel.label).join(' · ') || 'No panels saved'}</p>
          <p className="hint">This is only a shortcut. It does not block starting a new session below.</p>
          {lastMissing > 0 && (
            <label className="check">
              <input type="checkbox" checked={rewarm} onChange={e => setRewarm(e.target.checked)} />
              Re-warm the {lastMissing} model{lastMissing === 1 ? '' : 's'} that are no longer loaded
            </label>
          )}
          <div className="landing__actions">
            <button className="btn btn--primary" onClick={resume} disabled={busy}>{busy ? 'Opening…' : lastMissing && rewarm ? 'Re-warm & resume' : 'Resume'}</button>
            <button className="btn" onClick={() => { setProjectId(last.project_id); setMode(last.mode); }}>Start over</button>
          </div>
        </section>
      )}

      <section className="landing__card" aria-label="New session">
        <h2>New session</h2>
        <div className="landing__row">
          <div className="config-field">
            <span>Project — selected once</span>
            <div className="project-create-row">
              <select value={projectId} onChange={e => setProjectId(e.target.value)}>
                {projects.map(project => <option key={project.project_id} value={project.project_id}>{project.name}</option>)}
              </select>
              <button className="btn" onClick={() => setCreating(true)}>＋ New project</button>
            </div>
            <small>Locked until you press Leave or Done.</small>
          </div>
          <div className="config-field">
            <span>Mode</span>
            <div className="segmented" role="group" aria-label="Room mode">
              <button aria-pressed={mode === 'interactive'} onClick={() => changeMode('interactive')}>Interactive</button>
              <button aria-pressed={mode === 'briefing'} onClick={() => changeMode('briefing')}>Briefing</button>
              <button aria-pressed={mode === 'roleplay'} onClick={() => changeMode('roleplay')}>Roleplay</button>
            </div>
          </div>
        </div>

        <p className="hint">
          {mode === 'interactive'
            ? 'Model chat panels on the left and right, shared editor in the centre.'
            : mode === 'briefing'
              ? 'Models share one chat room, introduce themselves, then take turns on your topic.'
              : 'Characters share one room with avatars, personality, per-character voice and word-bounded turns.'}
        </p>

        {mode === 'briefing' && (
          <label className="config-field landing__queue">
            <span>Turn mode</span>
            <select value={queueMode} onChange={e => setQueueMode(e.target.value as QueueMode)}>
              <option value="free">Free — one round, then my turn</option>
              <option value="round">Round robin — keep taking turns</option>
              <option value="reset">Reset — keep going, my message resets turns</option>
            </select>
          </label>
        )}

        {mode === 'roleplay' ? (
          <>
            <div className="landing__models-head">
              <h3>Characters</h3>
              <div className="landing__model-actions">
                <button className="btn" onClick={() => setManagingCharacters(true)}>Manage characters</button>
              </div>
            </div>
            {characters.length === 0 && <p className="muted">No characters yet. Create one in <b>Manage characters</b>.</p>}
            <div className="character-pick-list">
              {characters.map(character => {
                const added = configs.some(config => config.characterId === character.id);
                return (
                  <div key={character.id} className={`character-pick ${added ? 'character-pick--added' : ''}`}>
                    {character.avatar ? <img src={api.avatarUrl(character.avatar)} alt="" /> : <span className="character-row__fallback">{character.name.slice(0, 1)}</span>}
                    <div>
                      <b style={{ color: character.color }}>{character.name}</b>
                      <small>{character.role || 'character'} · {character.minWords ?? 0}–{character.maxWords ?? '∞'} words</small>
                      <small>{character.personality || character.bio || character.model.split('/').pop()}</small>
                    </div>
                    <button className="btn" disabled={added} onClick={() => addCharacter(character)}>{added ? 'Added' : 'Add'}</button>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div className="landing__models-head">
              <h3>Models</h3>
              <button className="btn" onClick={() => setAdding(true)}>＋ Add model</button>
            </div>
            {configs.length === 0 && <p className="muted">No models yet. Add one to choose its slot and settings.</p>}
            <div className="landing__model-list">
              {configs.map((config, index) => (
                <div key={`${config.modelId}-${index}`} className="landing__model">
                  <span className="agent-dot agent-dot--idle" />
                  <div className="landing__model-text">
                    <b>{config.label}</b>
                    <small>{mode === 'briefing' ? `${config.turns ?? '∞'} turns · ${config.minWords ?? 0}–${config.maxWords ?? '∞'} words` : `slot: ${config.slot}`} · {config.contextSize.toLocaleString()} ctx</small>
                  </div>
                  <button className="btn btn--icon btn--danger" aria-label={`Remove ${config.label}`} onClick={() => removeConfig(index)}>×</button>
                </div>
              ))}
            </div>
          </>
        )}

        {mode === 'roleplay' && configs.length > 0 && (
          <div className="landing__model-list">
            {configs.map((config, index) => (
              <div key={`${config.characterId}-${index}`} className="landing__model">
                {config.avatarUrl ? <img className="briefing__avatar" src={config.avatarUrl} alt="" /> : <span className="agent-dot agent-dot--idle" />}
                <div className="landing__model-text">
                  <b>{config.label}</b>
                  <small>{config.characterRole || 'character'} · {config.turns ?? '∞'} turns · {config.minWords ?? 0}–{config.maxWords ?? '∞'} words</small>
                </div>
                <button className="btn btn--icon btn--danger" aria-label={`Remove ${config.label}`} onClick={() => removeConfig(index)}>×</button>
              </div>
            ))}
          </div>
        )}

        <div className="landing__actions">
          <button className="btn btn--primary" onClick={start} disabled={busy || !projectId}>
            {busy ? 'Warming models…' : 'Load project'}
          </button>
          <span className="hint">
            {configs.length === 0
              ? (mode === 'roleplay' ? 'Add at least one character before loading.' : 'Add at least one model before loading.')
              : 'Load warms each model in the background and builds the room.'}
          </span>
        </div>
        {error && <p role="alert" className="status btn--danger">{error}</p>}
      </section>

      <ModelConfigPanel
        open={adding}
        mode={mode}
        existing={configs}
        submitLabel="Add"
        onClose={() => setAdding(false)}
        onSave={config => { addConfig(config); return { ok: true }; }}
      />

      <CharacterManagerPanel
        open={managingCharacters}
        onClose={() => setManagingCharacters(false)}
        onSaved={rows => { setCharacters(rows); }}
      />

      {creating && (
        <div className="project-modal" role="dialog" aria-modal="true" aria-label="New project">
          <div className="project-modal__inner">
            <h3>New project</h3>
            <label>Name
              <input value={createForm.name} onChange={e => setCreateForm({ ...createForm, name: e.target.value, project_id: createForm.project_id || e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') })} placeholder="Beluchis Pizza" />
            </label>
            <label>Project id (optional)
              <input value={createForm.project_id} onChange={e => setCreateForm({ ...createForm, project_id: e.target.value })} placeholder="auto from name" />
              <small>Leave blank and the server generates a unique slug.</small>
            </label>
            <label>Path
              <input value={createForm.path} onChange={e => setCreateForm({ ...createForm, path: e.target.value })} placeholder="/opt/dev/VibeCoding/Beluchis_pizza" />
            </label>
            <div className="project-create-row">
              <label>Remote<input value={createForm.remote} onChange={e => setCreateForm({ ...createForm, remote: e.target.value })} /></label>
              <label>Branch<input value={createForm.branch} onChange={e => setCreateForm({ ...createForm, branch: e.target.value })} /></label>
            </div>
            {createError && <p role="alert" className="status btn--danger">{createError}</p>}
            <div className="project-modal__actions">
              <button className="btn" onClick={() => setCreating(false)}>Cancel</button>
              <button className="btn btn--primary" onClick={createProject} disabled={!createForm.name.trim() || !createForm.path.trim()}>Create</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
