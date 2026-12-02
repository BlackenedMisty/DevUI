import { useEffect, useMemo, useRef, useState } from 'react';
import { api, cancelAgent, streamAgent } from '../lib/api';
import { limitWords, readStored, writeStored } from '../lib/ui';
import { Slot } from './Slot';
import type { BriefingMessage, PanelConfigInput, QueueMode } from '../lib/types';

interface Props {
  sessionId: string | null;
  projectId: string;
  projectName: string;
  models: PanelConfigInput[];
  queueMode: QueueMode;
}

type Model = PanelConfigInput & { key: string };

function transcript(messages: BriefingMessage[]): string {
  return messages
    .filter(item => item.role !== 'system')
    .slice(-24)
    .map(item => `${item.role === 'user' ? 'User' : item.label ?? 'Model'}: ${item.content}`)
    .join('\n\n');
}

export function BriefingRoom({ sessionId, projectId, projectName, models: rawModels, queueMode }: Props) {
  const models = useMemo<Model[]>(() => rawModels.map((model, index) => ({ ...model, key: `brief-${model.modelId}-${index}` })), [rawModels]);
  const storedKey = sessionId ? `devui.briefing.${sessionId}` : 'devui.briefing.draft';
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
    api.readNote(projectId, 'briefing.md').then(data => { setNotes(data.content ?? ''); setNotesReady(true); }).catch(() => setNotesReady(true));
  }, [projectId]);

  useEffect(() => {
    if (!notesReady) return;
    const id = setTimeout(() => { api.writeNote(projectId, 'briefing.md', notes).catch(() => undefined); }, 1200);
    return () => clearTimeout(id);
  }, [notes, notesReady, projectId]);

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
    const words = model.replyWords ? `Keep replies to about ${model.replyWords} words. Break the work down to fit.` : '';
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
    const limited = limitWords(content.trim(), model.replyWords);
    if (limited) {
      append({
        role: 'assistant', content: limited, label: model.label, modelId: model.modelId,
        color: model.color, colorTarget: model.colorTarget, created_at: new Date().toISOString()
      });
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
    const maxRounds = queueMode === 'reset' ? 12 : 1;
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

  return (
    <div className="briefing">
      <Slot side="left" width={leftWidth} open={leftOpen} label="Briefing status" onWidth={setLeftWidth} onToggle={() => setLeftOpen(v => !v)} onDropPanel={() => undefined}>
        <section className="panel-surface briefing__status" aria-label="Briefing status">
          <header className="panel-surface__head"><strong>Briefing status</strong><span className="chip">{queueMode} mode</span></header>
          <div className="briefing__model-list">
            {models.map(model => (
              <div key={model.key} className="briefing__model">
                <span className="agent-dot" style={{ background: model.color }} />
                <div className="briefing__model-text">
                  <b style={model.colorTarget === 'name' ? { color: model.color } : undefined}>{model.label}</b>
                  <small>{thinking[model.key] ? 'thinking…' : status[model.key] ?? 'available'} · {turns[model.key] == null ? '∞' : turns[model.key]} turns</small>
                  {thinking[model.key] && <small className="briefing__thinking">{thinking[model.key].slice(-90)}</small>}
                </div>
              </div>
            ))}
          </div>
          <div className="briefing__controls">
            {running ? <button className="btn btn--danger" onClick={stop}>Stop</button> : <button className="btn btn--primary" onClick={() => run(!started)} disabled={messages.length === 0}>{started ? 'Continue turns' : 'Start'}</button>}
            {running && <span className="status">working…</span>}
          </div>
          <p className="hint">Introductions do not count as turns. Stop sets all turns to 0 and waits for you.</p>
        </section>
      </Slot>

      <main className="briefing__chat">
        <header className="briefing__head"><b>Briefing room</b><span className="chip">{projectName}</span></header>
        <div className="briefing__messages">
          {messages.length === 0 && <div className="empty"><h1>Briefing</h1><p>Send the first message or topic. The models introduce themselves, then take turns.</p></div>}
          {messages.map((message, index) => (
            <article key={index} className={`briefing__msg briefing__msg--${message.role}`}>
              <div className="briefing__msg-head" style={message.colorTarget === 'name' ? { color: message.color } : undefined}>
                {message.role === 'user' ? 'You' : message.label ?? 'System'}
              </div>
              <div className="briefing__msg-body" style={message.colorTarget === 'text' ? { color: message.color } : undefined}>{message.content}</div>
            </article>
          ))}
          <div ref={bottom} />
        </div>
        <form className="panel-composer briefing__composer" onSubmit={e => { e.preventDefault(); void send(); }}>
          <textarea rows={2} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }} placeholder="Set the topic, ask a question, or direct the room…" />
          <button className="btn btn--primary" type="submit" disabled={!text.trim()}>{running ? 'Queue' : 'Send'}</button>
        </form>
        {error && <p role="alert" className="status btn--danger">{error}</p>}
      </main>

      <Slot side="right" width={rightWidth} open={rightOpen} label="Briefing notes" onWidth={setRightWidth} onToggle={() => setRightOpen(v => !v)} onDropPanel={() => undefined}>
        <section className="panel-surface briefing__notes" aria-label="Briefing notes">
          <header className="panel-surface__head"><strong>Notes</strong><span className="chip">notes/briefing.md</span></header>
          <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Shared plan, decisions and notes. Auto-saved to the project." />
          <div className="briefing__controls">
            <button className="btn" onClick={appendTranscript}>Append transcript</button>
            <button className="btn" onClick={() => api.writeNote(projectId, 'briefing.md', notes).catch(e => setError(String(e)))}>Save now</button>
          </div>
        </section>
      </Slot>
    </div>
  );
}
