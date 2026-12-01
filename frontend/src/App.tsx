import { useEffect, useMemo, useRef, useState } from 'react';
import { api, cancelAgent, cancelChat, streamAgent, streamChat } from './lib/api';
import type { AgentTab, Conversation, Lane, Message, Mode, ModelInfo } from './lib/types';
import { Sidebar } from './components/Sidebar';
import { MessageView } from './components/Message';
import { ChatInput } from './components/ChatInput';
import { GatePanel } from './components/GatePanel';
import { DebugDrawer } from './components/DebugDrawer';
import { JobPanel } from './components/JobPanel';
import { GitPanel } from './components/GitPanel';
import { AgentSidebar } from './components/AgentSidebar';
import { AgentView } from './components/AgentView';
import { ProjectPicker } from './components/ProjectPicker';
import './styles/tokens.css';
import './styles/app.css';

const lanes: Lane[] = ['docker-gpu', 'docker-cpu', 'nas'];

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [mode, setMode] = useState<Mode>('PLAN');
  const [lane, setLane] = useState<Lane>('docker-gpu');
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelId, setModelId] = useState('qwen3.5-4b');
  const [streaming, setStreaming] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [agentOpen, setAgentOpen] = useState(true);
  const [agentTabs, setAgentTabs] = useState<AgentTab[]>([]);
  const [activeTab, setActiveTab] = useState('chat');
  const agentControllers = useRef<Record<string, AbortController>>({});
  const [open, setOpen] = useState(true);
  const [health, setHealth] = useState<string>('checking');
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const active = useMemo(() => conversations.find(c => c.id === activeId) ?? null, [conversations, activeId]);
  const selectedModel = useMemo(() => models.find(m => m.id === modelId) ?? null, [models, modelId]);

  useEffect(() => {
    const id = setInterval(() => setAgentTabs(tabs => tabs.map(tab => tab.status === 'running' ? { ...tab, elapsed: Math.round((Date.now() - tab.startedAt) / 1000) } : tab)), 1000);
    return () => clearInterval(id);
  }, []);

  async function refresh() { setConversations(await api.listConversations()); }
  async function select(id: string) { setActiveId(id); const data = await api.getConversation(id); setMessages(data.messages); setProjectId(data.conversation.project_id ?? ''); }
  async function create() { const c = await api.createConversation('New chat', projectId); await refresh(); await select(c.id); }
  async function rename(id: string, title: string) { await api.renameConversation(id, title); await refresh(); }
  async function remove(id: string) { await api.deleteConversation(id); const next = conversations.filter(c => c.id !== id); setConversations(next); if (activeId === id) { setActiveId(null); setMessages([]); } }

  useEffect(() => {
    refresh().catch(e => setError(String(e)));
    api.health().then(() => setHealth('ok')).catch(() => setHealth('degraded'));
    api.models().then(data => { setModels(data.models ?? []); const fallback = data.models?.find(m => m.lane === lane); if (fallback) setModelId(fallback.id); }).catch(() => undefined);
  }, []);

  async function send(text: string) {
    setError(null);
    let id = activeId;
    if (!id) { const c = await api.createConversation(text.slice(0, 60), projectId); id = c.id; setActiveId(id); await refresh(); }
    else if (projectId) { await api.setConversationProject(id, projectId).catch(() => undefined); }
    const userMsg: Message = { id: crypto.randomUUID(), conversation_id: id, role: 'user', content: text, created_at: new Date().toISOString() };
    const assistantId = crypto.randomUUID();
    const assistant: Message = { id: assistantId, conversation_id: id, role: 'assistant', content: '', created_at: new Date().toISOString() };
    setMessages(m => [...m, userMsg, assistant]);
    setStreaming(true);
    abort.current = new AbortController();
    try {
      await streamChat({ conversationId: id, message: text, lane, model: selectedModel?.model, mode, signal: abort.current.signal, onEvent: (event, data) => {
        if (event === 'token') { const token = typeof data === 'string' ? data : String((data as { token?: string }).token ?? ''); setMessages(m => m.map(x => x.id === assistantId ? { ...x, content: x.content + token } : x)); }
        if (event === 'error') setError(String(typeof data === 'string' ? data : (data as { message?: string }).message ?? data));
      } });
      await refresh();
      await select(id);
    } catch (e) { if ((e as Error).name !== 'AbortError') setError(String(e)); }
    finally { setStreaming(false); abort.current = null; }
  }

  async function stop() { abort.current?.abort(); if (activeId) await cancelChat(activeId); setStreaming(false); }
  async function regenerate() { const lastUser = [...messages].reverse().find(m => m.role === 'user'); if (lastUser) { setMessages(m => m.slice(0, -1)); await send(lastUser.content); } }

  function startAgent(modelKey: string, prompt: string) {
    const model = models.find(m => m.id === modelKey);
    const key = `agent-tab-${crypto.randomUUID()}`;
    const controller = new AbortController();
    agentControllers.current[key] = controller;
    const tab: AgentTab = { key, modelId: modelKey, label: model?.label ?? modelKey, prompt, content: '', status: 'starting', startedAt: Date.now(), elapsed: 0 };
    setAgentTabs(current => [...current, tab]);
    setActiveTab(key);
    streamAgent({ modelId: modelKey, prompt, signal: controller.signal, onEvent: (event, data) => {
      if (event === 'start') setAgentTabs(current => current.map(item => item.key === key ? { ...item, jobId: String(data.job_id ?? ''), label: String(data.label ?? item.label), status: 'running' } : item));
      if (event === 'token') setAgentTabs(current => current.map(item => item.key === key ? { ...item, content: item.content + String(data.token ?? '') } : item));
      if (event === 'done') setAgentTabs(current => current.map(item => item.key === key ? { ...item, status: 'complete', content: item.content || String(data.content ?? '') } : item));
      if (event === 'error') setAgentTabs(current => current.map(item => item.key === key ? { ...item, status: 'error', error: String(data.message ?? 'error') } : item));
      if (event === 'cancel') setAgentTabs(current => current.map(item => item.key === key ? { ...item, status: 'cancelled' } : item));
    } }).catch(err => {
      if ((err as Error).name !== 'AbortError') setAgentTabs(current => current.map(item => item.key === key ? { ...item, status: 'error', error: String(err) } : item));
    });
  }

  function runAgents(modelIds: string[], prompt: string) {
    modelIds.forEach(modelKey => startAgent(modelKey, prompt));
  }

  async function stopAgent(tab: AgentTab) {
    agentControllers.current[tab.key]?.abort();
    if (tab.jobId) await cancelAgent(tab.jobId).catch(() => undefined);
    setAgentTabs(current => current.map(item => item.key === tab.key ? { ...item, status: 'cancelled' } : item));
  }

  async function openAgent(jobId: string) {
    const existing = agentTabs.find(tab => tab.jobId === jobId);
    if (existing) { setActiveTab(existing.key); return; }
    try {
      const data = await api.agents();
      const job = data.jobs.find(item => item.id === jobId);
      if (!job) return;
      const tab: AgentTab = { key: `agent-tab-${job.id}`, jobId: job.id, modelId: job.model_id, label: job.label, prompt: job.prompt, content: job.content, status: job.status, startedAt: job.started_at * 1000, elapsed: job.elapsed_seconds };
      setAgentTabs(current => [...current, tab]);
      setActiveTab(tab.key);
    } catch { /* ignore */ }
  }

  const activeAgent = agentTabs.find(tab => tab.key === activeTab) ?? null;

  return (
    <div className="app">
      <Sidebar conversations={conversations} activeId={activeId} open={open} onNew={create} onSelect={select} onRename={rename} onDelete={remove} onToggle={() => setOpen(o => !o)} />
      <main className="main">
        <header className="toolbar">
          <button className="btn btn--icon" aria-label="Toggle sidebar" onClick={() => setOpen(o => !o)}>☰</button>
          <div className="toolbar__title">{active?.title ?? 'New chat'}</div>
          <div className="segmented" role="group" aria-label="Mode">{(['PLAN', 'REVIEW', 'BUILD'] as Mode[]).map(value => <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{value}</button>)}</div>
          <label className="sr-only" htmlFor="model">Model</label>
          <select id="model" value={modelId} onChange={e => { const id = e.target.value; setModelId(id); const found = models.find(m => m.id === id); if (found) setLane(found.lane); }}>
            {models.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <label className="sr-only" htmlFor="lane">Model lane</label><select id="lane" value={lane} onChange={e => setLane(e.target.value as Lane)}>{lanes.map(l => <option key={l}>{l}</option>)}</select>
          <ProjectPicker value={projectId} onChange={setProjectId} />
          <span className="status">health: {health}</span>
        </header>
        <nav className="agent-tabs" aria-label="Conversation and agent streams">
          <button className={activeTab === 'chat' ? 'active' : ''} onClick={() => setActiveTab('chat')}>Chat</button>
          {agentTabs.map(tab => <button key={tab.key} className={activeTab === tab.key ? 'active' : ''} onClick={() => setActiveTab(tab.key)}><span className={`agent-dot ${tab.status === 'running' ? 'agent-dot--up' : tab.status === 'error' ? 'agent-dot--down' : 'agent-dot--idle'}`} />{tab.label}</button>)}
        </nav>
        {activeAgent ? (
          <AgentView tab={activeAgent} onStop={() => stopAgent(activeAgent)} />
        ) : (
          <>
            <section className="messages" aria-live="polite"><div className="column">
              {messages.length === 0 && <div className="empty"><h1>DevUI</h1><p>Local models. PLAN / REVIEW / BUILD. Hard-delete chats. No client sends.</p></div>}
              {messages.map((m, i) => <MessageView key={m.id} message={m} onRegenerate={m.role === 'assistant' && i === messages.length - 1 ? regenerate : undefined} onEdit={m.role === 'user' ? async content => { await send(content); } : undefined} />)}
              {error && <div role="alert" className="status btn--danger">{error}</div>}
            </div></section>
            <JobPanel />
            <GitPanel />
            <GatePanel />
            <ChatInput disabled={streaming} streaming={streaming} onSend={send} onStop={stop} />
          </>
        )}
      </main>
      <AgentSidebar mode={mode} open={agentOpen} excludeModelId={selectedModel?.id} onMode={setMode} onRun={runAgents} onOpen={openAgent} onToggle={() => setAgentOpen(value => !value)} />
      <DebugDrawer />
    </div>
  );
}
