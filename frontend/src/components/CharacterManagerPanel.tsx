import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { availableVoices } from '../lib/audio';
import { PERSONALITY_MATRIX } from '../lib/roleplayRules';
import type { Lane, ModelStatus, RoleplayCharacter } from '../lib/types';

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved?: (characters: RoleplayCharacter[]) => void;
}

const COLORS = ['#60a5fa', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#fb923c', '#22d3ee', '#f87171'];

function emptyCharacter(): RoleplayCharacter {
  return {
    id: '', name: '', handle: '', role: '', bio: '', personality: '', systemPrompt: '',
    startPrompt: '', concept: '', archetype: '', vibe: '', traits: '', dialogue: '', tips: '',
    genre: '', pronouns: '', dynamic: '', model: '', lane: 'docker-gpu', avatar: '', voice: '',
    color: COLORS[0], minWords: null, maxWords: null, turns: null,
  };
}

export function CharacterManagerPanel({ open, onClose, onSaved }: Props) {
  const [characters, setCharacters] = useState<RoleplayCharacter[]>([]);
  const [draft, setDraft] = useState<RoleplayCharacter>(emptyCharacter());
  const [models, setModels] = useState<ModelStatus[]>([]);
  const [avatars, setAvatars] = useState<{ name: string; url: string }[]>([]);
  const [voices, setVoices] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.roleplayCharacters().then(data => setCharacters(data.characters ?? [])).catch(e => setStatus(String(e)));
    api.modelsStatus().then(data => setModels(data.models ?? [])).catch(() => setModels([]));
    api.avatars().then(data => setAvatars(data.items ?? [])).catch(() => setAvatars([]));
    const load = () => setVoices(availableVoices().map(voice => voice.name));
    load();
    const timer = window.setTimeout(load, 500);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const usableModels = useMemo(
    () => models.filter(model => !/embed/i.test(model.model)),
    [models],
  );

  function patch(values: Partial<RoleplayCharacter>) {
    setDraft(current => ({ ...current, ...values }));
  }

  function selectModel(modelId: string) {
    const picked = usableModels.find(model => model.model === modelId);
    patch({ model: picked?.model ?? modelId, lane: (picked?.lane ?? draft.lane) as Lane });
  }

  function edit(character: RoleplayCharacter) {
    setDraft({ ...character });
    setStatus('');
  }

  async function persist() {
    if (!draft.name.trim()) { setStatus('Name is required.'); return; }
    if (!draft.model.trim()) { setStatus('Choose a model.'); return; }
    if (draft.minWords !== null && draft.maxWords !== null && draft.minWords > draft.maxWords) {
      setStatus('Minimum words cannot exceed maximum words.'); return;
    }
    setSaving(true);
    const next = characters.some(item => item.id === draft.id && draft.id)
      ? characters.map(item => item.id === draft.id ? draft : item)
      : [...characters, draft];
    try {
      const result = await api.saveRoleplayCharacters(next);
      setCharacters(result.characters ?? next);
      onSaved?.(result.characters ?? next);
      setDraft(emptyCharacter());
      setStatus('Saved.');
    } catch (exc) {
      setStatus(String(exc));
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    const next = characters.filter(item => item.id !== id);
    try {
      const result = await api.saveRoleplayCharacters(next);
      setCharacters(result.characters ?? next);
      onSaved?.(result.characters ?? next);
    } catch (exc) {
      setStatus(String(exc));
    }
  }

  if (!open) return null;

  return (
    <div className="project-modal character-modal" role="dialog" aria-modal="true" aria-label="Roleplay characters">
      <div className="project-modal__inner character-modal__inner">
        <header className="character-modal__head">
          <div>
            <h3>Roleplay characters</h3>
            <p className="muted">Profiles live in the project server config. Voice is per character; only one speaks at a time.</p>
          </div>
          <button className="btn" onClick={onClose}>Close</button>
        </header>

        <div className="character-layout">
          <div className="character-list">
            {characters.map(character => (
              <div key={character.id} className="character-row" style={{ borderColor: character.color }}>
                {character.avatar ? <img src={api.avatarUrl(character.avatar)} alt="" /> : <span className="character-row__fallback">{character.name.slice(0, 1)}</span>}
                <div>
                  <b style={{ color: character.color }}>{character.name}</b>
                  <small>{character.role || 'character'} · {character.model.split('/').pop()}</small>
                  <small>{character.minWords ?? 0}–{character.maxWords ?? '∞'} words</small>
                </div>
                <button className="btn" onClick={() => edit(character)}>Edit</button>
                <button className="btn btn--danger" onClick={() => void remove(character.id)}>×</button>
              </div>
            ))}
            {!characters.length && <p className="muted">No characters yet. Create one on the right.</p>}
            <button className="btn" onClick={() => setDraft(emptyCharacter())}>＋ New character</button>
          </div>

          <div className="character-form">
            <div className="character-form__grid">
              <label>Name<input value={draft.name} onChange={e => patch({ name: e.target.value })} placeholder="Nova" /></label>
              <label>Handle<input value={draft.handle ?? ''} onChange={e => patch({ handle: e.target.value })} placeholder="@nova" /></label>
              <label>Role<input value={draft.role ?? ''} onChange={e => patch({ role: e.target.value })} placeholder="companion, rival, captain" /></label>
              <label>Pronouns<input value={draft.pronouns ?? ''} onChange={e => patch({ pronouns: e.target.value })} placeholder="she/her" /></label>
            </div>
            <label>One-line bio<textarea rows={2} value={draft.bio ?? ''} onChange={e => patch({ bio: e.target.value })} placeholder="What the profile card says under the name." /></label>
            <label>Personality<textarea rows={4} value={draft.personality} onChange={e => patch({ personality: e.target.value })} placeholder="Traits, tone, quirks, boundaries." /></label>
            <label>System / world prompt<textarea rows={4} value={draft.systemPrompt ?? ''} onChange={e => patch({ systemPrompt: e.target.value })} placeholder="Identity, role in the group, world rules, speech style." /></label>
            <label>Greeting / standing brief<textarea rows={2} value={draft.startPrompt ?? ''} onChange={e => patch({ startPrompt: e.target.value })} placeholder="How the character opens the room." /></label>

            <details className="character-details" open>
              <summary>Personality matrix</summary>
              <div className="character-form__grid">
                {PERSONALITY_MATRIX.map(field => (
                  <label key={field.field} className={field.rows > 2 ? 'character-form__wide' : ''}>{field.label}
                    {field.rows === 1
                      ? <input value={String(draft[field.field] ?? '')} onChange={e => patch({ [field.field]: e.target.value })} placeholder={field.placeholder} />
                      : <textarea rows={field.rows} value={String(draft[field.field] ?? '')} onChange={e => patch({ [field.field]: e.target.value })} placeholder={field.placeholder} />}
                  </label>
                ))}
              </div>
            </details>

            <div className="character-form__grid">
              <label>Avatar
                <div className="avatar-gallery">
                  {avatars.map(avatar => (
                    <button key={avatar.name} type="button" className={draft.avatar === avatar.name ? 'selected' : ''} onClick={() => patch({ avatar: avatar.name })}>
                      <img src={avatar.url} alt={avatar.name} />
                    </button>
                  ))}
                </div>
              </label>
              <label>Voice
                <select value={draft.voice ?? ''} onChange={e => patch({ voice: e.target.value })}>
                  <option value="">browser default</option>
                  {voices.map(voice => <option key={voice} value={voice}>{voice}</option>)}
                </select>
              </label>
            </div>

            <div className="character-form__grid">
              <label>Model
                <select value={draft.model} onChange={e => selectModel(e.target.value)}>
                  <option value="">— choose model —</option>
                  {usableModels.map(model => <option key={model.id} value={model.model}>{model.label || model.id} [{model.lane}]</option>)}
                </select>
              </label>
              <label>Text colour
                <div className="color-row">
                  <input type="color" value={draft.color} onChange={e => patch({ color: e.target.value })} />
                  <input value={draft.color} onChange={e => patch({ color: e.target.value })} />
                </div>
              </label>
              <label>Min words<input type="number" min={0} step={10} value={draft.minWords ?? ''} onChange={e => patch({ minWords: e.target.value ? Number(e.target.value) : null })} placeholder="0" /></label>
              <label>Max words<input type="number" min={1} step={10} value={draft.maxWords ?? ''} onChange={e => patch({ maxWords: e.target.value ? Number(e.target.value) : null })} placeholder="120" /></label>
              <label>Turns<input type="number" min={0} step={1} value={draft.turns ?? ''} onChange={e => patch({ turns: e.target.value ? Number(e.target.value) : null })} placeholder="∞" /></label>
            </div>

            <div className="character-form__actions">
              {status && <span className="status">{status}</span>}
              <button className="btn" onClick={() => setDraft(emptyCharacter())}>Reset</button>
              <button className="btn btn--primary" onClick={() => void persist()} disabled={saving}>{saving ? 'Saving…' : 'Save character'}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
