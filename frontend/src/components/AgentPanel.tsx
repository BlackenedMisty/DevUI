import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import type { AgentPanel, AppMode, Conversation, HistoryView, ProjectFile } from '../lib/types';
import { agentStatusLabel } from '../lib/ui';

interface Props {
  panel: AgentPanel;
  mode: AppMode;
  projectId: string;
  conversations: Conversation[];
  onHistory: (view: HistoryView) => void;
  onStop: () => void;
  onUnload: () => void;
  onSwap: () => void;
  onSend: (text: string) => void;
  onUpdate: (patch: Partial<AgentPanel>) => void;
  onOpenConversation: (id: string) => void;
}

const HISTORY: { id: HistoryView; label: string }[] = [
  { id: 'chat', label: 'Chat' },
  { id: 'conversations', label: 'Conversations' },
  { id: 'files', label: 'Project files' },
  { id: 'settings', label: 'Model settings' }
];

export function AgentPanelView({ panel, mode, projectId, conversations, onHistory, onStop, onUnload, onSwap, onSend, onUpdate, onOpenConversation }: Props) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [preview, setPreview] = useState<{ path: string; content: string } | null>(null);
  const [fileError, setFileError] = useState('');
  const [settings, setSettings] = useState({
    contextSize: panel.contextSize,
    systemPrompt: panel.systemPrompt,
    minWords: panel.minWords == null ? '' : String(panel.minWords),
    maxWords: panel.maxWords == null ? '' : String(panel.maxWords),
    turns: panel.turns == null ? '' : String(panel.turns),
    color: panel.color,
    colorTarget: panel.colorTarget,
    skills: panel.skills.join(', ')
  });
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (panel.history !== 'files') return;
    api.projectFiles(projectId).then(data => setFiles(data.files ?? [])).catch(e => setFileError(String(e)));
  }, [panel.history, projectId]);

  useEffect(() => {
    if (panel.history !== 'settings') return;
    setSettings({
      contextSize: panel.contextSize,
      systemPrompt: panel.systemPrompt,
      minWords: panel.minWords == null ? '' : String(panel.minWords),
    maxWords: panel.maxWords == null ? '' : String(panel.maxWords),
      turns: panel.turns == null ? '' : String(panel.turns),
      color: panel.color,
      colorTarget: panel.colorTarget,
      skills: panel.skills.join(', ')
    });
  }, [panel.history, panel.contextSize, panel.systemPrompt, panel.minWords, panel.maxWords, panel.turns, panel.color, panel.colorTarget, panel.skills]);

  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [panel.messages.length, panel.content]);

  function submit() {
    const value = text.trim();
    if (!value) return;
    onSend(value);
    setText('');
  }

  async function openFile(path: string) {
    setFileError('');
    try { setPreview(await api.readProjectFile(projectId, path)); }
    catch (e) { setFileError(String(e)); }
  }

  function saveSettings() {
    onUpdate({
      contextSize: Number(settings.contextSize) || panel.contextSize,
      systemPrompt: settings.systemPrompt,
      minWords: settings.minWords.trim() ? Number(settings.minWords) : null,
      maxWords: settings.maxWords.trim() ? Number(settings.maxWords) : null,
      turns: settings.turns.trim() ? Number(settings.turns) : null,
      color: settings.color,
      colorTarget: settings.colorTarget,
      skills: settings.skills.split(',').map(item => item.trim()).filter(Boolean)
    });
  }

  const nameStyle = mode !== 'interactive' && panel.colorTarget === 'name' ? { color: panel.color } : undefined;
  const textStyle = mode !== 'interactive' && panel.colorTarget === 'text' ? { color: panel.color } : undefined;
  const busy = panel.status === 'running' || panel.status === 'starting';

  return (
    <section className="agent-panel" aria-label={`${panel.label} panel`}>
      <header
        className="agent-panel__head"
        draggable
        onDragStart={event => event.dataTransfer.setData('text/panel-key', panel.key)}
      >
        <span className="slot__drag" title="Drag to another slot">⋮⋮</span>
        <span className={`agent-dot ${panel.status === 'running' || panel.status === 'starting' ? 'agent-dot--up' : panel.status === 'error' ? 'agent-dot--down' : 'agent-dot--idle'}`} />
        <b className="agent-panel__name" style={nameStyle}>{panel.label}</b>
        <span className="agent-panel__slot">{panel.slot}</span>
        <span className="agent-panel__status">{agentStatusLabel(panel.status)}{busy ? ` ${panel.elapsed}s` : ''}{panel.queued.length ? ` · ${panel.queued.length} queued` : ''}</span>
        <select className="agent-panel__history" aria-label={`${panel.label} view`} value={panel.history} onChange={e => onHistory(e.target.value as HistoryView)}>
          {HISTORY.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        {busy && <button className="btn btn--danger" onClick={onStop}>Stop</button>}
        <button className="btn" onClick={onSwap} title="Load a different model in this slot">Swap</button>
        <button className="btn btn--icon btn--danger" aria-label={`Unload ${panel.label}`} onClick={onUnload} title="Unload model">×</button>
      </header>

      {panel.history === 'chat' && (
        <div className="agent-panel__chat">
          <div className="agent-panel__messages">
            {panel.messages.length === 0 && <p className="muted">Send the first message. This panel talks to {panel.label} only.</p>}
            {panel.messages.map((message, index) => (
              <article key={index} className={`pmessage pmessage--${message.role}`}>
                <div className="pmessage__role">{message.role === 'assistant' ? panel.label : message.role}</div>
                <div className="pmessage__body" style={message.role === 'assistant' ? textStyle : undefined}>{message.content || '…'}</div>
              </article>
            ))}
            {panel.thinking && (
              <details className="pmessage__thinking">
                <summary>{panel.status === 'running' ? 'Thinking…' : 'Thinking'}</summary>
                <pre>{panel.thinking.slice(-4000)}</pre>
              </details>
            )}
            {panel.error && <p role="alert" className="status btn--danger">{panel.error}</p>}
            <div ref={bottom} />
          </div>
          <form className="panel-composer" onSubmit={e => { e.preventDefault(); submit(); }}>
            <label className="sr-only" htmlFor={`composer-${panel.key}`}>Message {panel.label}</label>
            <textarea id={`composer-${panel.key}`} rows={2} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} placeholder={`Message ${panel.label}…`} />
            {busy && <button type="button" className="btn btn--danger" onClick={onStop}>Stop</button>}
            <button type="submit" className="btn btn--primary" disabled={!text.trim()}>{busy ? 'Queue' : 'Send'}</button>
          </form>
          <p className="hint">{panel.contextSize.toLocaleString()} ctx · {panel.minWords || panel.maxWords ? `${panel.minWords ?? 0}–${panel.maxWords ?? '∞'} words` : 'no word bounds'} · {panel.skills.length} skills</p>
        </div>
      )}

      {panel.history === 'conversations' && (
        <div className="agent-panel__list">
          {conversations.map(conversation => (
            <button key={conversation.id} className="list-row" onClick={() => onOpenConversation(conversation.id)}>
              <span>{conversation.title}</span>
              <small>{new Date(conversation.updated_at).toLocaleString()}</small>
            </button>
          ))}
          {conversations.length === 0 && <p className="muted">No conversations yet.</p>}
        </div>
      )}

      {panel.history === 'files' && (
        <div className="agent-panel__list">
          <div className="agent-panel__list-head"><b>Project files</b><button className="btn" onClick={() => api.projectFiles(projectId).then(d => setFiles(d.files ?? [])).catch(e => setFileError(String(e)))}>Refresh</button></div>
          {fileError && <p role="alert" className="status btn--danger">{fileError}</p>}
          {preview ? (
            <div className="agent-panel__preview">
              <div className="agent-panel__list-head"><b>{preview.path}</b><button className="btn" onClick={() => setPreview(null)}>Back</button></div>
              <pre>{preview.content}</pre>
            </div>
          ) : (
            files.map(file => (
              <button key={file.path} className="list-row" onClick={() => openFile(file.path)}>
                <span>{file.path}</span><small>{Math.max(1, Math.round(file.size / 1024))} KB</small>
              </button>
            ))
          )}
          {!preview && files.length === 0 && <p className="muted">No files.</p>}
        </div>
      )}

      {panel.history === 'settings' && (
        <div className="agent-panel__settings">
          <label className="config-field"><span>Context size</span><input type="number" min={1024} step={1024} value={settings.contextSize} onChange={e => setSettings({ ...settings, contextSize: Number(e.target.value) })} /></label>
          <label className="config-field"><span>System prompt / role</span><textarea rows={4} value={settings.systemPrompt} onChange={e => setSettings({ ...settings, systemPrompt: e.target.value })} /></label>
          <div className="config-grid">
            <label className="config-field"><span>Min words</span><input type="number" min={0} step={10} value={settings.minWords} onChange={e => setSettings({ ...settings, minWords: e.target.value })} placeholder="No minimum" /></label>
            <label className="config-field"><span>Max words</span><input type="number" min={1} step={10} value={settings.maxWords} onChange={e => setSettings({ ...settings, maxWords: e.target.value })} placeholder="No maximum" /></label>
            <label className="config-field"><span>Turns (briefing)</span><input type="number" min={0} step={1} value={settings.turns} onChange={e => setSettings({ ...settings, turns: e.target.value })} placeholder="Unlimited" /></label>
          </div>
          <div className="config-grid">
            <label className="config-field"><span>Text colour</span><div className="color-row"><input type="color" value={settings.color} onChange={e => setSettings({ ...settings, color: e.target.value })} /><select value={settings.colorTarget} onChange={e => setSettings({ ...settings, colorTarget: e.target.value as AgentPanel['colorTarget'] })}><option value="text">Colour text</option><option value="name">Colour name</option></select></div></label>
            <label className="config-field"><span>Skills (comma separated)</span><input value={settings.skills} onChange={e => setSettings({ ...settings, skills: e.target.value })} /></label>
          </div>
          <div className="panel__actions"><button className="btn btn--primary" onClick={saveSettings}>Save settings</button></div>
        </div>
      )}
    </section>
  );
}
