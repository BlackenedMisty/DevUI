import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { availableVoices } from '../lib/audio';
import { PERSONALITY_MATRIX, normalizeEmotions } from '../lib/roleplayRules';
import type { EmotionSetting, Lane, ModelStatus, RoleplayCharacter } from '../lib/types';

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved?: (characters: RoleplayCharacter[]) => void;
}

const COLORS = ['#60a5fa', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#fb923c', '#22d3ee', '#f87171'];

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read image'));
    reader.readAsDataURL(file);
  });
}

function emptyCharacter(): RoleplayCharacter {
  return {
    id: '', name: '', handle: '', role: '', bio: '', personality: '', systemPrompt: '',
    startPrompt: '', concept: '', archetype: '', vibe: '', traits: '', dialogue: '', tips: '',
    genre: '', pronouns: '', dynamic: '', model: '', lane: 'docker-gpu', avatar: '', voice: '',
    kokoroVoice: 'af_heart', gallery: [], emotions: normalizeEmotions([]),
    color: COLORS[0], minWords: null, maxWords: null, turns: null,
  };
}

export function CharacterManagerPanel({ open, onClose, onSaved }: Props) {
  const [characters, setCharacters] = useState<RoleplayCharacter[]>([]);
  const [draft, setDraft] = useState<RoleplayCharacter>(emptyCharacter());
  const [models, setModels] = useState<ModelStatus[]>([]);
  const [avatars, setAvatars] = useState<{ name: string; url: string }[]>([]);
  const [voices, setVoices] = useState<string[]>([]);
  const [kokoroVoices, setKokoroVoices] = useState<string[]>([]);
  const [gallery, setGallery] = useState<{ name: string; url: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.roleplayCharacters().then(data => setCharacters(data.characters ?? [])).catch(e => setStatus(String(e)));
    api.modelsStatus().then(data => setModels(data.models ?? [])).catch(() => setModels([]));
    api.avatars().then(data => setAvatars(data.items ?? [])).catch(() => setAvatars([]));
    api.ttsVoices().then(data => setKokoroVoices(data.voices ?? [])).catch(() => setKokoroVoices([]));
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

  function updateEmotion(id: string, values: Partial<EmotionSetting>) {
    patch({ emotions: normalizeEmotions(draft.emotions).map(item => item.id === id ? { ...item, ...values } : item) });
  }

  async function uploadAvatar(file: File) {
    setUploading(true);
    setStatus('Uploading avatar…');
    try {
      const data = await fileToDataUrl(file);
      const result = await api.uploadAvatar(data, file.name);
      patch({ avatar: result.name });
      const items = await api.avatars();
      setAvatars(items.items ?? []);
      setStatus('Avatar uploaded.');
    } catch (exc) {
      setStatus(String(exc));
    } finally {
      setUploading(false);
    }
  }

  async function uploadGallery(file: File) {
    if (!draft.id) { setStatus('Save the character once before adding gallery images.'); return; }
    setUploading(true);
    setStatus('Uploading image…');
    try {
      const data = await fileToDataUrl(file);
      const result = await api.uploadGallery(draft.id, data, file.name);
      const next = [...(draft.gallery ?? []), result.name];
      patch({ gallery: next });
      setGallery(current => [{ name: result.name, url: result.url }, ...current]);
      setStatus('Image added.');
    } catch (exc) {
      setStatus(String(exc));
    } finally {
      setUploading(false);
    }
  }

  async function removeGallery(name: string) {
    if (!draft.id) return;
    try {
      await api.deleteGallery(draft.id, name);
      setGallery(current => current.filter(item => item.name !== name));
      patch({ gallery: (draft.gallery ?? []).filter(item => item !== name) });
    } catch (exc) {
      setStatus(String(exc));
    }
  }

  async function loadStarters() {
    try {
      const result = await api.roleplayStarters();
      setStatus(`Loaded ${result.characters.length} starter profiles. Pick one to edit, then choose a model.`);
      setCharacters(current => [...current, ...result.characters.filter(starter => !current.some(item => item.id === starter.id))]);
    } catch (exc) {
      setStatus(String(exc));
    }
  }

  function selectModel(modelId: string) {
    const picked = usableModels.find(model => model.model === modelId);
    patch({ model: picked?.model ?? modelId, lane: (picked?.lane ?? draft.lane) as Lane });
  }

  function newCharacter() {
    setDraft(emptyCharacter());
    setGallery([]);
    setStatus('');
  }

  function edit(character: RoleplayCharacter) {
    setDraft({ ...character, emotions: normalizeEmotions(character.emotions) });
    setStatus('');
    if (character.id) api.gallery(character.id).then(data => setGallery(data.items ?? [])).catch(() => setGallery([]));
  }

  async function persist() {
    if (!draft.name.trim()) { setStatus('Name is required.'); return; }
    if (!draft.model.trim()) { setStatus('Choose a model.'); return; }
    if (draft.minWords !== null && draft.maxWords !== null && draft.minWords > draft.maxWords) {
      setStatus('Minimum words cannot exceed maximum words.'); return;
    }
    setSaving(true);
    const clean = { ...draft, emotions: normalizeEmotions(draft.emotions) };
    const next = characters.some(item => item.id === clean.id && clean.id)
      ? characters.map(item => item.id === clean.id ? clean : item)
      : [...characters, clean];
    try {
      const result = await api.saveRoleplayCharacters(next);
      setCharacters(result.characters ?? next);
      onSaved?.(result.characters ?? next);
      setDraft(emptyCharacter());
      setGallery([]);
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
            <button className="btn" onClick={newCharacter}>＋ New character</button>
            <button className="btn" onClick={() => void loadStarters()}>Load starter profiles</button>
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
                <input type="file" accept="image/*" disabled={uploading} onChange={e => { const file = e.target.files?.[0]; if (file) void uploadAvatar(file); }} />
                <small>Upload your own avatar. It is stored on this machine under <code>config/roleplay_media/avatars</code>.</small>
              </label>
              <label>Kokoro voice
                <select value={draft.kokoroVoice ?? 'af_heart'} onChange={e => patch({ kokoroVoice: e.target.value })}>
                  <option value="">browser fallback</option>
                  {kokoroVoices.map(voice => <option key={voice} value={voice}>{voice}</option>)}
                </select>
                <small>{kokoroVoices.length ? `${kokoroVoices.length} Kokoro voices detected.` : 'Kokoro voices not detected; browser TTS will be used.'}</small>
              </label>
              <label>Browser voice fallback
                <select value={draft.voice ?? ''} onChange={e => patch({ voice: e.target.value })}>
                  <option value="">browser default</option>
                  {voices.map(voice => <option key={voice} value={voice}>{voice}</option>)}
                </select>
              </label>
            </div>

            <details className="character-details" open>
              <summary>Image gallery</summary>
              {!draft.id && <p className="hint">Save the character once, then upload gallery images.</p>}
              <div className="avatar-gallery">
                {gallery.map(image => (
                  <div key={image.name} className="gallery-item">
                    <img src={image.url} alt={image.name} />
                    <button type="button" className="btn btn--icon btn--danger" onClick={() => void removeGallery(image.name)}>×</button>
                  </div>
                ))}
              </div>
              <input type="file" accept="image/*" disabled={!draft.id || uploading} onChange={e => { const file = e.target.files?.[0]; if (file) void uploadGallery(file); }} />
              <small>Gallery images are private to this character and stored under <code>config/roleplay_media/gallery/&lt;id&gt;</code>.</small>
            </details>

            <details className="character-details" open>
              <summary>Emotions &amp; feelings</summary>
              <div className="emotion-grid">
                {normalizeEmotions(draft.emotions).map(emotion => (
                  <div key={emotion.id} className={`emotion-row ${emotion.enabled ? '' : 'emotion-row--off'}`}>
                    <label className="check">
                      <input type="checkbox" checked={emotion.enabled} onChange={e => updateEmotion(emotion.id, { enabled: e.target.checked })} />
                      <span>{emotion.emoji} {emotion.label}</span>
                    </label>
                    <small>{emotion.description}</small>
                    <input type="range" min={0} max={100} step={5} value={emotion.intensity} disabled={!emotion.enabled} onChange={e => updateEmotion(emotion.id, { intensity: Number(e.target.value) })} />
                    <span className="emotion-value">{emotion.intensity}%</span>
                  </div>
                ))}
              </div>
              <small>Only enabled emotions are written into the prompt. Off means the character does not use that feeling.</small>
            </details>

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
              <button className="btn" onClick={newCharacter}>Reset</button>
              <button className="btn btn--primary" onClick={() => void persist()} disabled={saving}>{saving ? 'Saving…' : 'Save character'}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
