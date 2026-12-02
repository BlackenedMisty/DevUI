import { useEffect, useMemo, useRef, useState } from 'react';
import { api, cancelAgent, streamAgent } from '../lib/api';
import { limitWords, readStored, writeStored } from '../lib/ui';
import { wordLimitInstruction, characterToConfig } from '../lib/roleplayRules';
import { audio } from '../lib/audio';
import { Slot } from './Slot';
import { CharacterManagerPanel } from './CharacterManagerPanel';
import type { AppMode, BriefingMessage, PanelConfigInput, QueueMode, RoleplayCharacter } from '../lib/types';

interface Props {
  sessionId: string | null;
  projectId: string;
  projectName: string;
  models: PanelConfigInput[];
  queueMode: QueueMode;
  mode?: AppMode;
  onQueueMode?: (mode: QueueMode) => void;
  onModelsChange?: (models: PanelConfigInput[]) => void;
}

type Model = PanelConfigInput & { key: string };

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function transcript(messages: BriefingMessage[]): string {
  return messages
    .filter(item => item.role !== 'system')
    .slice(-24)
    .map(item => `${item.role === 'user' ? 'User' : item.label ?? 'Model'}: ${item.content}`)
    .join('\n\n');
}

export function BriefingRoom({ sessionId, projectId, projectName, models: rawModels, queueMode, mode = 'briefing', onQueueMode, onModelsChange }: Props) {
  const models = useMemo<Model[]>(() => rawModels.map((model, index) => ({ ...model, key: `brief-${model.modelId}-${index}` })), [rawModels]);
  const notesName = mode === 'roleplay' ? 'roleplay.md' : 'briefing.md';
  const storedKey = sessionId ? `devui.${mode}.${sessionId}` : `devui.${mode}.draft`;
  const initialMessages = readStored<BriefingMessage[]>(storedKey, []);
  const [messages, setMessages] = useState<BriefingMessage[]>(initialMessages);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [thinking, setThinking] = useState<Record<string, string>>({});
  const [turns, setTurns] = useState<Record<string, number | null>>({});
  const [notes, setNotes] = useState('');
  const [text, setText] = useState('');
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(initialMessages.length > 0);
  const [error, setError] = useState('');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(260);
  const [rightWidth, setRightWidth] = useState(320);
  const [notesReady, setNotesReady] = useState(false);
  const [knowledge, setKnowledge] = useState('');
  const [voiceOn, setVoiceOn] = useState(mode === 'roleplay');
  const [speakingKey, setSpeakingKey] = useState('');
  const [managingCharacters, setManagingCharacters] = useState(false);
  const [voices, setVoices] = useState<string[]>([]);
  const [holdToTalk, setHoldToTalk] = useState(mode === 'roleplay');
  const [recording, setRecording] = useState(false);
  const [sttError, setSttError] = useState('');
  const recognitionRef = useRef<{ stop: () => void; abort: () => void } | null>(null);
  const transcriptRef = useRef('');
  const discardRef = useRef(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const holdTimerRef = useRef<number | null>(null);
  const recordingRef = useRef(false);
  const stopRef = useRef(false);
  const controllers = useRef<Set<AbortController>>(new Set());
  const jobIds = useRef<Record<string, string>>({});
  const turnsRef = useRef<Record<string, number | null>>({});
  const messagesRef = useRef<BriefingMessage[]>(initialMessages);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const initial: Record<string, number | null> = {};
    const state: Record<string, string> = {};
    for (const model of models) { initial[model.key] = model.turns; state[model.key] = 'available'; }
    turnsRef.current = initial;
    setTurns(initial);
    setStatus(state);
  }, [models]);

  useEffect(() => {
    api.readNote(projectId, notesName).then(data => { setNotes(data.content ?? ''); setNotesReady(true); }).catch(() => setNotesReady(true));
  }, [projectId, notesName]);

  useEffect(() => {
    if (!notesReady) return;
    const id = setTimeout(() => { api.writeNote(projectId, notesName, notes).catch(() => undefined); }, 1200);
    return () => clearTimeout(id);
  }, [notes, notesReady, projectId, notesName]);

  useEffect(() => () => { audio.cancel(); }, []);
  useEffect(() => {
    if (mode !== 'roleplay') return;
    api.ttsVoices().then(data => setVoices(data.voices ?? [])).catch(() => setVoices([]));
  }, [mode]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [messages.length]);
  useEffect(() => { writeStored(storedKey, messages); }, [messages, storedKey]);

  function append(message: BriefingMessage) {
    messagesRef.current = [...messagesRef.current, message];
    setMessages(messagesRef.current);
  }

  function resetTurns() {
    const initial: Record<string, number | null> = {};
    for (const model of models) initial[model.key] = model.turns;
    turnsRef.current = initial;
    setTurns(initial);
  }

  function promptFor(model: Model, instruction: string): string {
    const words = wordLimitInstruction(model.minWords, model.maxWords);
    const skills = model.skills.length ? `Skills: ${model.skills.join(', ')}.` : '';
    const tools = model.tools.length ? `Tools available: ${model.tools.join(', ')}. Use them only when they help.` : '';
    const role = model.systemPrompt ? `Your role: ${model.systemPrompt}` : '';
    return [
      `You are ${model.label}. ${role}`,
      skills, tools, words,
      'Ask at most one or two questions at a time.',
      notes ? `Shared notes / plan:\n${notes.slice(0, 4000)}` : '',
      knowledge ? `Project knowledge:\n${knowledge.slice(0, 4000)}` : '',
      `Briefing so far:\n${transcript(messagesRef.current) || '(only the topic so far)'}`,
      instruction
    ].filter(Boolean).join('\n\n');
  }

  async function runTurn(model: Model, instruction: string): Promise<void> {
    if (stopRef.current) return;
    setStatus(current => ({ ...current, [model.key]: 'working' }));
    const controller = new AbortController();
    controllers.current.add(controller);
    let content = '';
    let thinkingText = '';
    let jobId = '';
    await new Promise<void>(resolve => {
      streamAgent({
        modelId: model.modelId,
        prompt: promptFor(model, instruction),
        contextSize: model.contextSize,
        systemPrompt: model.systemPrompt,
        skills: model.skills,
        signal: controller.signal,
        onEvent: (event, data) => {
          if (event === 'start') jobId = String(data.job_id ?? '');
          if (event === 'thinking') {
            thinkingText += String(data.token ?? '');
            setThinking(current => ({ ...current, [model.key]: thinkingText.slice(-3000) }));
          }
          if (event === 'token') content += String(data.token ?? '');
          if (event === 'done' || event === 'error' || event === 'cancel') resolve();
        }
      }).catch(() => resolve()).finally(() => { controllers.current.delete(controller); });
    });
    if (jobId) jobIds.current[model.key] = jobId;
    const limited = limitWords(content.trim(), model.maxWords);
    if (limited) {
      append({
        role: 'assistant', content: limited, label: model.label, modelId: model.modelId,
        characterId: model.characterId, avatarUrl: model.avatarUrl,
        color: model.color, colorTarget: model.colorTarget, created_at: new Date().toISOString()
      });
      if (!stopRef.current && voiceOn && mode === 'roleplay') {
        setSpeakingKey(model.key);
        await audio.speak({
          characterId: model.key,
          text: limited,
          voice: model.voice,
          kokoroVoice: model.kokoroVoice,
          maxWords: model.maxWords,
        });
        setSpeakingKey('');
      }
    }
    setStatus(current => ({ ...current, [model.key]: 'available' }));
    setThinking(current => ({ ...current, [model.key]: '' }));
  }

  async function introductions(): Promise<void> {
    for (const model of models) {
      if (stopRef.current) return;
      await runTurn(model, 'Introduce yourself and your role in this briefing in 2 or 3 sentences. Do not count this as a turn.');
    }
  }

  async function turnsLoop(): Promise<void> {
    const maxRounds = queueMode === 'free' ? 1 : 32;
    for (let round = 0; round < maxRounds && !stopRef.current; round++) {
      let spoke = false;
      for (const model of models) {
        if (stopRef.current) break;
        const left = turnsRef.current[model.key];
        if (left === 0) continue;
        await runTurn(model, 'Continue the briefing. Respond to the last message, move the plan forward, and ask one or two questions.');
        spoke = true;
        if (left !== null && left !== undefined) {
          turnsRef.current[model.key] = left - 1;
          setTurns(current => ({ ...current, [model.key]: left - 1 }));
        }
      }
      if (!spoke) break;
      if (queueMode === 'free') break;
    }
    if (!stopRef.current) append({ role: 'system', content: 'Your turn. Send a direction, question, or correction.', created_at: new Date().toISOString() });
  }

  async function run(isIntro: boolean) {
    audio.unlock();
    if (running) return;
    stopRef.current = false;
    setRunning(true); setError('');
    try {
      if (isIntro) await introductions();
      await turnsLoop();
    } catch (e) {
      setError(String(e));
    } finally {
      setRunning(false);
    }
  }

  async function send() {
    audio.unlock();
    const value = text.trim();
    if (!value) return;
    append({ role: 'user', content: value, created_at: new Date().toISOString() });
    setText('');
    if (!knowledge) {
      api.ragSearch(projectId, value, 4).then(data => {
        setKnowledge((data.hits ?? []).map(hit => `${hit.path}: ${hit.text}`).join('\n\n'));
      }).catch(() => undefined);
    }
    if (running) return;
    if (!started) { setStarted(true); await run(true); }
    else { resetTurns(); await run(false); }
  }

  function stop() {
    stopRef.current = true;
    audio.cancel();
    setSpeakingKey('');
    controllers.current.forEach(controller => controller.abort());
    controllers.current.clear();
    Object.values(jobIds.current).forEach(id => { if (id) cancelAgent(id).catch(() => undefined); });
    for (const model of models) turnsRef.current[model.key] = 0;
    setTurns(Object.fromEntries(models.map(model => [model.key, 0])));
    setStatus(Object.fromEntries(models.map(model => [model.key, 'available'])));
    setThinking(Object.fromEntries(models.map(model => [model.key, ''])));
    setRunning(false);
    append({ role: 'system', content: 'Stopped. You have control. Send a direction to reset the turns.', created_at: new Date().toISOString() });
  }

  function appendTranscript() {
    const body = messages.map(item => `${item.role === 'user' ? 'You' : item.label ?? 'System'}: ${item.content}`).join('\n\n');
    setNotes(current => `${current}${current ? '\n\n---\n\n' : ''}${body}`);
  }

  function applyCharacters(characters: RoleplayCharacter[]) {
    const ids = models.map(model => model.characterId).filter(Boolean) as string[];
    const selected = ids.map(id => characters.find(item => item.id === id)).filter(Boolean) as RoleplayCharacter[];
    if (selected.length) onModelsChange?.(selected.map(character => characterToConfig(character, character.model, character.lane, selected)));
  }

  async function changeVoice(model: Model, kokoroVoice: string) {
    const current = await api.roleplayCharacters();
    const next = current.characters.map(item => item.id === model.characterId ? { ...item, kokoroVoice } : item);
    try {
      const saved = await api.saveRoleplayCharacters(next);
      applyCharacters(saved.characters ?? next);
    } catch (exc) {
      setError(String(exc));
    }
  }

  function commitTranscript() {
    const textValue = transcriptRef.current.trim();
    transcriptRef.current = '';
    if (!discardRef.current && textValue) setText(current => current ? `${current} ${textValue}` : textValue);
    discardRef.current = false;
    setRecording(false);
    recordingRef.current = false;
    recognitionRef.current = null;
  }

  function startRecording() {
    audio.unlock();
    setSttError('');
    if (recordingRef.current || running || speakingKey) return;
    const ctor = (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition
      ?? (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
    if (!ctor) { setSttError('This browser does not expose speech recognition. Use a Chromium browser or backend STT.'); return; }
    const recognizer = new ctor();
    recognizer.lang = 'en-US';
    recognizer.continuous = true;
    recognizer.interimResults = true;
    transcriptRef.current = '';
    discardRef.current = false;
    recognizer.onresult = event => {
      let finalText = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalText += result[0]?.transcript ?? '';
      }
      if (finalText) transcriptRef.current = `${transcriptRef.current} ${finalText}`.trim();
    };
    recognizer.onerror = event => {
      if (event.error !== 'aborted') setSttError(`Speech recognition: ${event.error ?? 'error'}`);
      discardRef.current = true;
    };
    recognizer.onend = () => commitTranscript();
    recognitionRef.current = recognizer;
    setRecording(true);
    recordingRef.current = true;
    try { recognizer.start(); }
    catch (exc) { setRecording(false); recordingRef.current = false; setSttError(String(exc)); }
  }

  function stopRecording() {
    recognitionRef.current?.stop();
  }

  function cancelRecording() {
    discardRef.current = true;
    recognitionRef.current?.abort();
    setRecording(false);
    recordingRef.current = false;
    transcriptRef.current = '';
  }

  useEffect(() => {
    if (!holdToTalk || mode !== 'roleplay') return;
    const clearHold = () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    };
    const insertSpace = () => {
      const element = composerRef.current;
      if (!element || document.activeElement !== element) return;
      const start = element.selectionStart ?? text.length;
      const end = element.selectionEnd ?? start;
      setText(current => `${current.slice(0, start)} ${current.slice(end)}`);
      window.requestAnimationFrame(() => {
        element.focus();
        element.setSelectionRange(start + 1, start + 1);
      });
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && target !== composerRef.current && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      if (recordingRef.current || running || speakingKey) return;
      event.preventDefault();
      clearHold();
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        startRecording();
      }, 750);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return;
      if (holdTimerRef.current !== null) {
        event.preventDefault();
        clearHold();
        insertSpace();
        return;
      }
      if (!recordingRef.current) return;
      event.preventDefault();
      stopRecording();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && recordingRef.current) { event.preventDefault(); cancelRecording(); }
    };
    const onBlur = () => {
      clearHold();
      if (recordingRef.current) stopRecording();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('keydown', onEscape);
    return () => {
      clearHold();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onEscape);
    };
  }, [holdToTalk, mode, recording, running, speakingKey, text]);

  return (
    <div className="briefing">
      <Slot side="left" width={leftWidth} open={leftOpen} label="Briefing status" onWidth={setLeftWidth} onToggle={() => setLeftOpen(v => !v)} onDropPanel={() => undefined}>
        <section className="panel-surface briefing__status" aria-label={mode === 'roleplay' ? 'Roleplay characters' : 'Briefing status'}>
          <header className="panel-surface__head"><strong>{mode === 'roleplay' ? 'Characters' : 'Briefing status'}</strong><span className="chip">{queueMode} mode</span></header>
          <div className="briefing__model-list">
            {models.map(model => (
              <div key={model.key} className="briefing__model">
                {model.avatarUrl ? <img className="briefing__avatar" src={model.avatarUrl} alt="" /> : <span className="agent-dot" style={{ background: model.color }} />}
                <div className="briefing__model-text">
                  <b style={model.colorTarget === 'name' ? { color: model.color } : undefined}>{model.label}</b>
                  {mode === 'roleplay' && model.characterRole && <small>{model.characterRole}</small>}
                  <small>{speakingKey === model.key ? 'speaking…' : thinking[model.key] ? 'thinking…' : status[model.key] ?? 'available'} · {turns[model.key] == null ? '∞' : turns[model.key]} turns</small>
                  {thinking[model.key] && <small className="briefing__thinking">{thinking[model.key].slice(-90)}</small>}
                  {mode === 'roleplay' && (
                    <select
                      className="briefing__voice-select"
                      aria-label={`${model.label} voice`}
                      value={model.kokoroVoice || 'af_heart'}
                      onChange={e => void changeVoice(model, e.target.value)}
                    >
                      {voices.length === 0 && <option value={model.kokoroVoice || 'af_heart'}>{model.kokoroVoice || 'af_heart'}</option>}
                      {voices.map(voice => <option key={voice} value={voice}>{voice}</option>)}
                    </select>
                  )}
                  {mode === 'roleplay' && model.gallery?.length ? (
                    <div className="briefing__gallery">
                      {model.gallery.slice(0, 4).map(name => <img key={name} src={`/api/roleplay/characters/${encodeURIComponent(model.characterId ?? '')}/gallery/${encodeURIComponent(name)}`} alt="" />)}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
          <label className="config-field briefing__turn-mode">
            <span>Turn mode</span>
            <select value={queueMode} onChange={e => onQueueMode?.(e.target.value as QueueMode)}>
              <option value="free">Free — one round, then your turn</option>
              <option value="round">Round robin — keep taking turns</option>
              <option value="reset">Reset — keep going, your message resets turns</option>
            </select>
          </label>
          <div className="briefing__controls">
            {running ? <button className="btn btn--danger" onClick={stop}>Stop</button> : <button className="btn btn--primary" onClick={() => run(!started)} disabled={messages.length === 0}>{started ? 'Continue turns' : 'Start'}</button>}
            {mode === 'roleplay' && (
              <>
                <button className="btn" aria-pressed={voiceOn} onClick={() => { audio.unlock(); if (voiceOn) audio.cancel(); setVoiceOn(value => !value); }}>{voiceOn ? 'Voice on' : 'Voice off'}</button>
                <button className="btn" onClick={() => setManagingCharacters(true)}>Manage characters</button>
              </>
            )}
            {running && <span className="status">working…</span>}
          </div>
          <p className="hint">Introductions do not count as turns. Stop sets all turns to 0, cancels speech and waits for you.</p>
        </section>
      </Slot>

      <main className="briefing__chat">
        <header className="briefing__head"><b>{mode === 'roleplay' ? 'Roleplay room' : 'Briefing room'}</b><span className="chip">{projectName}</span></header>
        <div className="briefing__messages">
          {messages.length === 0 && <div className="empty"><h1>{mode === 'roleplay' ? 'Roleplay' : 'Briefing'}</h1><p>{mode === 'roleplay' ? 'Send the first line. The characters introduce themselves, then take turns.' : 'Send the first message or topic. The models introduce themselves, then take turns.'}</p></div>}
          {messages.map((message, index) => (
            <article key={index} className={`briefing__msg briefing__msg--${message.role}`}>
              <div className="briefing__msg-head" style={message.colorTarget === 'name' ? { color: message.color } : undefined}>
                {message.avatarUrl && message.role !== 'user' && <img className="briefing__avatar" src={message.avatarUrl} alt="" />}
                {message.role === 'user' ? 'You' : message.label ?? 'System'}
              </div>
              <div className="briefing__msg-body" style={message.colorTarget === 'text' ? { color: message.color } : undefined}>{message.content}</div>
            </article>
          ))}
          <div ref={bottom} />
        </div>
        <form className="panel-composer briefing__composer" onSubmit={e => { e.preventDefault(); void send(); }}>
          <textarea ref={composerRef} rows={2} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }} placeholder={mode === 'roleplay' ? 'Hold Space to record, or type. Release, edit, then Send.' : 'Set the topic, ask a question, or direct the room…'} />
          <button className="btn btn--primary" type="submit" disabled={!text.trim()}>{running ? 'Queue' : 'Send'}</button>
        </form>
        {mode === 'roleplay' && (
          <div className="briefing__voice-row">
            <label className="check"><input type="checkbox" checked={holdToTalk} onChange={e => setHoldToTalk(e.target.checked)} /> Hold Space to talk</label>
            <span className={`chip ${recording ? 'chip--warn' : ''}`}>{recording ? 'recording…' : speakingKey ? 'speaking…' : 'ready'}</span>
            {sttError && <span className="status btn--danger">{sttError}</span>}
          </div>
        )}
        {error && <p role="alert" className="status btn--danger">{error}</p>}
      </main>

      <Slot side="right" width={rightWidth} open={rightOpen} label="Briefing notes" onWidth={setRightWidth} onToggle={() => setRightOpen(v => !v)} onDropPanel={() => undefined}>
        <section className="panel-surface briefing__notes" aria-label="Briefing notes">
          <header className="panel-surface__head"><strong>Notes</strong><span className="chip">{notesName}</span></header>
          <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Shared plan, decisions and notes. Auto-saved to the project." />
          <div className="briefing__controls">
            <button className="btn" onClick={appendTranscript}>Append transcript</button>
            <button className="btn" onClick={() => api.writeNote(projectId, notesName, notes).catch(e => setError(String(e)))}>Save now</button>
          </div>
        </section>
      </Slot>

      {mode === 'roleplay' && (
        <CharacterManagerPanel
          open={managingCharacters}
          onClose={() => setManagingCharacters(false)}
          onSaved={rows => applyCharacters(rows)}
        />
      )}
    </div>
  );
}
