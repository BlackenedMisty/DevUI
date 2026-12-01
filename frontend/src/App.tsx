import { useEffect, useMemo, useRef, useState } from 'react';
import { api, cancelAgent, cancelChat, streamAgent, streamChat } from './lib/api';
import type { AgentConfigInput, AgentTab, Conversation, LoadResult, Message, Mode, ModelInfo, Project, TextSize, Theme } from './lib/types';
import { Sidebar } from './components/Sidebar';
import { MessageView } from './components/Message';
import { ChatInput } from './components/ChatInput';
import { GatePanel } from './components/GatePanel';
import { DebugDrawer } from './components/DebugDrawer';
import { JobPanel } from './components/JobPanel';
import { AgentSidebar } from './components/AgentSidebar';
import { AgentView } from './components/AgentView';
import { ProjectPicker } from './components/ProjectPicker';
import { SettingsPanel } from './components/SettingsPanel';
import { AddModelPanel } from './components/AddModelPanel';
import { DocumentPanel } from './components/DocumentPanel';
import { readStored, writeStored } from './lib/ui';
import './styles/tokens.css';
import './styles/app.css';

const STORAGE = {
  theme: 'devui.theme',
  textSize: 'devui.textSize',
  sidebar: 'devui.sidebarOpen',
  resident: 'devui.resident',
  agents: 'devui.agentConfigs',
  doc: 'devui.doc',
  docSplit: 'devui.docSplit'
};

function toConfig(tab: AgentTab): AgentConfigInput {
  return {
    modelId: tab.modelId, label: tab.label, lane: tab.lane, model: tab.model,
    contextSize: tab.contextSize, systemPrompt: tab.systemPrompt, skills: tab.skills, interaction: tab.interaction
  };
}

function restoreAgents(): AgentTab[] {
  return readStored<AgentConfigInput[]>(STORAGE.agents, []).map((cfg, index) => ({
    key: `agent-${cfg.modelId}-${index}`,
    ...cfg,
    prompt: '',
    content: '',
    status: 'idle',
    startedAt: Date.now(),
    elapsed: 0
  }));
}

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [mode, setMode] = useState<Mode>('PLAN');
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelId, setModelId] = useState(() => readStored<string>(STORAGE.resident, 'qwen3.5-4b'));
  const [streaming, setStreaming] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(() => readStored<boolean>(STORAGE.sidebar, true));
  const [agentOpen, setAgentOpen] = useState(true);
  const [agentTabs, setAgentTabs] = useState<AgentTab[]>(restoreAgents);
  const [activeTab, setActiveTab] = useState('chat');
  const [target, setTarget] = useState('chat');
  const [composer, setComposer] = useState('');
  const [doc, setDoc] = useState(() => readStored<string>(STORAGE.doc, ''));
  const [docSplit, setDocSplit] = useState(() => readStored<boolean>(STORAGE.docSplit, false));
  const [theme, setTheme] = useState<Theme>(() => readStored<Theme>(STORAGE.theme, 'opencode'));
  const [textSize, setTextSize] = useState<TextSize>(() => readStored<TextSize>(STORAGE.textSize, 'normal'));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [health, setHealth] = useState<string>('checking');
  const [error, setError] = useState<string | null>(null);

  const agentControllers = useRef<Record<string, AbortController>>({});
  const abort = useRef<AbortController | null>(null);
  const active = useMemo(() => conversations.find(c => c.id === activeId) ?? null, [conversations, activeId]);
  const selectedModel = useMemo(() => models.find(m => m.id === modelId) ?? null, [models, modelId]);
  const activeAgent = useMemo(() => agentTabs.find(tab => tab.key === activeTab) ?? null, [agentTabs, activeTab]);
  const targetAgent = useMemo(() => agentTabs.find(tab => tab.key === target) ?? null, [agentTabs, target]);
  const projectName = projects.find(p => p.project_id === projectId)?.name;
  const agentBusy = targetAgent?.status === 'running' || targetAgent?.status === 'starting';
  const busy = streaming || agentBusy;

  const targets = useMemo(() => [
    { value: 'chat', label: `Chat — ${selectedModel?.label ?? 'resident'}` },
    ...agentTabs.map(tab => ({ value: tab.key, label: `${tab.label} (${tab.interaction === 'interactive' ? 'interactive' : 'prompt→reply'})` }))
  ], [selectedModel, agentTabs]);

  useEffect(() => { document.documentElement.dataset.theme = theme; writeStored(STORAGE.theme, theme); }, [theme]);
  useEffect(() => { document.documentElement.dataset.text = textSize; writeStored(STORAGE.textSize, textSize); }, [textSize]);
  useEffect(() => { writeStored(STORAGE.sidebar, sidebarOpen); }, [sidebarOpen]);
  useEffect(() => { writeStored(STORAGE.resident, modelId); }, [modelId]);
  useEffect(() => { writeStored(STORAGE.doc, doc); }, [doc]);
  useEffect(() => { writeStored(STORAGE.docSplit, docSplit); }, [docSplit]);
  useEffect(() => { writeStored(STORAGE.agents, agentTabs.map(toConfig)); }, [agentTabs]);

  useEffect(() => {
    if (target !== 'chat' && !agentTabs.some(tab => tab.key === target)) setTarget('chat');
  }, [agentTabs, target]);

  useEffect(() => {
    const id = setInterval(() => setAgentTabs(tabs => tabs.map(tab =>
      tab.status === 'running' || tab.status === 'starting'
        ? { ...tab, elapsed: Math.round((Date.now() - tab.startedAt) / 1000) }
        : tab
    )), 1000);
    return () => clearInterval(id);
  }, []);

  async function refresh() { setConversations(await api.listConversations()); }
  async function select(id: string) {
    setActiveId(id);
    const data = await api.getConversation(id);
    setMessages(data.messages);
    setProjectId(data.conversation.project_id ?? '');
  }
  async function create() { const c = await api.createConversation('New chat', projectId); await refresh(); await select(c.id); }
  async function rename(id: string, title: string) { await api.renameConversation(id, title); await refresh(); }
  async function remove(id: string) {
    await api.deleteConversation(id);
    setConversations(conversations.filter(c => c.id !== id));
    if (activeId === id) { setActiveId(null); setMessages([]); }
  }

  useEffect(() => {
    refresh().catch(e => setError(String(e)));
    api.health().then(() => setHealth('ok')).catch(() => setHealth('degraded'));
    api.models().then(data => {
      setModels(data.models ?? []);
      const saved = data.models?.find(m => m.id === readStored<string>(STORAGE.resident, ''));
      const fallback = saved ?? data.models?.find(m => m.id === 'qwen3.5-4b') ?? data.models?.[0];
      if (fallback) setModelId(fallback.id);
    }).catch(() => undefined);
    api.projects().then(data => setProjects(data.projects ?? [])).catch(() => undefined);
  }, []);

  async function sendChat(text: string) {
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
      await streamChat({ conversationId: id, message: text, lane: selectedModel?.lane ?? 'docker-gpu', model: selectedModel?.model, mode, signal: abort.current.signal, onEvent: (event, data) => {
        if (event === 'token') { const token = typeof data === 'string' ? data : String((data as { token?: string }).token ?? ''); setMessages(m => m.map(x => x.id === assistantId ? { ...x, content: x.content + token } : x)); }
        if (event === 'error') setError(String(typeof data === 'string' ? data : (data as { message?: string }).message ?? data));
      } });
      await refresh();
      await select(id);
    } catch (e) { if ((e as Error).name !== 'AbortError') setError(String(e)); }
    finally { setStreaming(false); abort.current = null; }
  }

  function send(text: string) {
    setError(null);
    setComposer('');
    const agent = agentTabs.find(tab => tab.key === target);
    if (agent) { setActiveTab(agent.key); runAgent(agent, text); return; }
    void sendChat(text);
  }

  async function stop() { abort.current?.abort(); if (activeId) await cancelChat(activeId); setStreaming(false); }

  function runAgent(tab: AgentTab, prompt: string) {
    agentControllers.current[tab.key]?.abort();
    const controller = new AbortController();
    agentControllers.current[tab.key] = controller;
    setAgentTabs(current => current.map(item => item.key === tab.key
      ? { ...item, prompt, content: '', thinking: '', error: undefined, status: 'starting', startedAt: Date.now(), elapsed: 0, jobId: undefined }
      : item));
    streamAgent({
      modelId: tab.modelId,
      prompt,
      contextSize: tab.contextSize,
      systemPrompt: tab.systemPrompt,
      skills: tab.skills,
      signal: controller.signal,
      onEvent: (event, data) => {
        if (event === 'start') setAgentTabs(current => current.map(item => item.key === tab.key ? { ...item, jobId: String(data.job_id ?? ''), status: 'running' } : item));
        if (event === 'token') setAgentTabs(current => current.map(item => item.key === tab.key ? { ...item, content: item.content + String(data.token ?? '') } : item));
        if (event === 'thinking') setAgentTabs(current => current.map(item => item.key === tab.key ? { ...item, thinking: (item.thinking ?? '') + String(data.token ?? '') } : item));
        if (event === 'done') setAgentTabs(current => current.map(item => item.key === tab.key ? { ...item, status: 'complete', content: item.content || String(data.content ?? '') } : item));
        if (event === 'error') setAgentTabs(current => current.map(item => item.key === tab.key ? { ...item, status: 'error', error: String(data.message ?? 'error') } : item));
        if (event === 'cancel') setAgentTabs(current => current.map(item => item.key === tab.key ? { ...item, status: 'cancelled' } : item));
      }
    }).catch(err => {
      if ((err as Error).name !== 'AbortError') setAgentTabs(current => current.map(item => item.key === tab.key ? { ...item, status: 'error', error: String(err) } : item));
    }).finally(() => { delete agentControllers.current[tab.key]; });
  }

  async function stopAgent(tab: AgentTab) {
    agentControllers.current[tab.key]?.abort();
    if (tab.jobId) await cancelAgent(tab.jobId).catch(() => undefined);
    setAgentTabs(current => current.map(item => item.key === tab.key ? { ...item, status: 'cancelled' } : item));
  }

  async function loadAgent(config: AgentConfigInput): Promise<LoadResult> {
    const result = await api.loadAgent({ model_id: config.modelId, context_size: config.contextSize })
      .catch(e => ({ ok: false, error: String(e) }) as LoadResult);
    if (!result.ok) return result;
    const key = `agent-${config.modelId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const tab: AgentTab = { key, ...config, prompt: '', content: '', status: 'idle', startedAt: Date.now(), elapsed: 0 };
    setAgentTabs(current => [...current, tab]);
    setActiveTab(key);
    return result;
  }

  function unloadAgent(key: string) {
    agentControllers.current[key]?.abort();
    delete agentControllers.current[key];
    setAgentTabs(current => current.filter(tab => tab.key !== key));
    setActiveTab(current => current === key ? 'chat' : current);
  }

  function startBuild() {
    setMode('BUILD');
    setComposer(doc);
    setTarget('chat');
    setActiveTab('chat');
  }

  return (
    <div className="app" data-sidebar={sidebarOpen} data-theme={theme} data-text={textSize}>
      <Sidebar conversations={conversations} activeId={activeId} open={sidebarOpen} onNew={create} onSelect={select} onRename={rename} onDelete={remove} onToggle={() => setSidebarOpen(v => !v)} onSettings={() => setSettingsOpen(true)} />
      <main className="main">
        <header className="toolbar">
          <button className="btn btn--icon" aria-label="Toggle sidebar" onClick={() => setSidebarOpen(v => !v)}>☰</button>
          <div className="toolbar__title">{activeTab === 'doc' ? 'Shared document' : active?.title ?? 'New chat'}</div>
          <ProjectPicker value={projectId} onChange={setProjectId} />
          <span className="status">health: {health}</span>
          <button className="btn btn--icon" aria-label="Settings" title="Settings" onClick={() => setSettingsOpen(true)}>⚙</button>
        </header>

        <nav className="agent-tabs" aria-label="Document, chat and agent streams">
          <button className={activeTab === 'doc' ? 'active' : ''} onClick={() => setActiveTab('doc')}>Document</button>
          <button className={activeTab === 'chat' ? 'active' : ''} onClick={() => setActiveTab('chat')}>Chat</button>
          {agentTabs.map(tab => (
            <button key={tab.key} className={activeTab === tab.key ? 'active' : ''} onClick={() => setActiveTab(tab.key)}>
              <span className={`agent-dot ${tab.status === 'running' || tab.status === 'starting' ? 'agent-dot--up' : tab.status === 'error' ? 'agent-dot--down' : 'agent-dot--idle'}`} />
              {tab.label}
            </button>
          ))}
        </nav>

        {activeTab === 'doc' ? (
          <DocumentPanel
            doc={doc}
            onDoc={setDoc}
            split={docSplit}
            onSplit={setDocSplit}
            agents={agentTabs}
            activeAgentKey={agentTabs.find(tab => tab.key === target)?.key}
            projectName={projectName}
            onOpenTab={setActiveTab}
            onStartBuild={startBuild}
            onSendToComposer={() => setComposer(doc)}
          />
        ) : activeAgent ? (
          <AgentView tab={activeAgent} onStop={() => stopAgent(activeAgent)} />
        ) : (
          <section className="messages" aria-live="polite"><div className="column">
            {messages.length === 0 && <div className="empty"><h1>DevUI</h1><p>One project. Resident chat plus loaded agents. Everything sends from the composer below.</p></div>}
            {messages.map((m, i) => <MessageView key={m.id} message={m} onRegenerate={m.role === 'assistant' && i === messages.length - 1 ? () => { const lastUser = [...messages].reverse().find(x => x.role === 'user'); if (lastUser) { setMessages(ms => ms.slice(0, -1)); void send(lastUser.content); } } : undefined} onEdit={m.role === 'user' ? async content => { await sendChat(content); } : undefined} />)}
            {error && <div role="alert" className="status btn--danger">{error}</div>}
          </div></section>
        )}

        <GatePanel />
        <JobPanel />
        <ChatInput
          value={composer}
          onChange={setComposer}
          disabled={busy}
          streaming={busy}
          targets={targets}
          target={target}
          onTarget={setTarget}
          onSend={send}
          onStop={() => {
            if (targetAgent && agentBusy) void stopAgent(targetAgent);
            else if (activeAgent && (activeAgent.status === 'running' || activeAgent.status === 'starting')) void stopAgent(activeAgent);
            else void stop();
          }}
        />
      </main>

      <AgentSidebar
        mode={mode}
        open={agentOpen}
        models={models}
        modelId={modelId}
        agents={agentTabs}
        activeTab={activeTab}
        projectName={projectName}
        onMode={setMode}
        onModel={setModelId}
        onAdd={() => setAddOpen(true)}
        onOpenTab={setActiveTab}
        onUnload={unloadAgent}
        onToggle={() => setAgentOpen(value => !value)}
      />

      <SettingsPanel open={settingsOpen} theme={theme} textSize={textSize} projectId={projectId} onTheme={setTheme} onTextSize={setTextSize} onClose={() => setSettingsOpen(false)} />
      <AddModelPanel open={addOpen} initialModel={selectedModel} onLoad={loadAgent} onClose={() => setAddOpen(false)} />
      <DebugDrawer />
    </div>
  );
}
