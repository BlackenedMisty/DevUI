import { useEffect, useMemo, useRef, useState } from 'react';
import { api, cancelAgent, cancelChat, streamAgent, streamChat } from './lib/api';
import type {
  AgentPanel, AppMode, CenterMode, Conversation, HistoryView, Message, Mode, ModelInfo, ModelStatus,
  PanelConfigInput, PanelMessage, PanelSlot, Project, QueueMode, SessionRecord, TextSize, Theme
} from './lib/types';
import { TopBar } from './components/TopBar';
import { Slot } from './components/Slot';
import { LandingPage } from './components/LandingPage';
import { ConversationsPanel } from './components/ConversationsPanel';
import { AgentPanelView } from './components/AgentPanel';
import { BriefingRoom } from './components/BriefingRoom';
import { DocumentPanel } from './components/DocumentPanel';
import { ModelConfigPanel } from './components/ModelConfigPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { GatePanel } from './components/GatePanel';
import { JobPanel } from './components/JobPanel';
import { DebugDrawer } from './components/DebugDrawer';
import { MessageView } from './components/Message';
import { limitWords, readStored, writeStored } from './lib/ui';
import './styles/tokens.css';
import './styles/app.css';

const STORAGE = {
  theme: 'devui.theme', textSize: 'devui.textSize', centerMode: 'devui.centerMode',
  centerActive: 'devui.centerActive', expanded: 'devui.centerExpanded',
  layout: 'devui.layout', resident: 'devui.resident', doc: 'devui.doc',
  docSplit: 'devui.docSplit', lastProject: 'devui.lastProject'
};

interface Layout { leftWidth: number; rightWidth: number; leftOpen: boolean; rightOpen: boolean; queueMode: QueueMode }
const DEFAULT_LAYOUT: Layout = { leftWidth: 300, rightWidth: 340, leftOpen: true, rightOpen: true, queueMode: 'free' };

function makePanel(config: PanelConfigInput, slot: PanelSlot): AgentPanel {
  return {
    key: `panel-${config.modelId}-${slot}-${Math.random().toString(36).slice(2, 8)}`,
    modelId: config.modelId, label: config.label, lane: config.lane, model: config.model, slot,
    contextSize: config.contextSize, systemPrompt: config.systemPrompt, skills: config.skills,
    interaction: config.interaction, color: config.color, colorTarget: config.colorTarget,
    minWords: config.minWords, maxWords: config.maxWords, turns: config.turns, tools: config.tools,
    characterId: config.characterId, characterName: config.characterName, characterRole: config.characterRole,
    avatar: config.avatar, avatarUrl: config.avatarUrl, voice: config.voice, kokoroVoice: config.kokoroVoice, gallery: config.gallery, emotions: config.emotions,
    status: 'idle', content: '', messages: [], queued: [], history: 'chat', startedAt: Date.now(), elapsed: 0, prompt: ''
  };
}

function panelToConfig(panel: AgentPanel): PanelConfigInput {
  return {
    modelId: panel.modelId, label: panel.label, lane: panel.lane, model: panel.model, slot: panel.slot,
    contextSize: panel.contextSize, systemPrompt: panel.systemPrompt, skills: panel.skills,
    interaction: panel.interaction, color: panel.color, colorTarget: panel.colorTarget,
    minWords: panel.minWords, maxWords: panel.maxWords, turns: panel.turns, tools: panel.tools,
    characterId: panel.characterId, characterName: panel.characterName, characterRole: panel.characterRole,
    avatar: panel.avatar, avatarUrl: panel.avatarUrl, voice: panel.voice, kokoroVoice: panel.kokoroVoice, gallery: panel.gallery, emotions: panel.emotions
  };
}

function normalizeConfig(raw: Partial<PanelConfigInput> & { replyWords?: number | null }): PanelConfigInput {
  return {
    modelId: raw.modelId ?? '', label: raw.label ?? raw.modelId ?? 'Model', lane: raw.lane ?? 'docker-gpu', model: raw.model ?? '',
    slot: raw.slot ?? 'auto', contextSize: raw.contextSize ?? 32768, systemPrompt: raw.systemPrompt ?? '',
    skills: raw.skills ?? [], interaction: raw.interaction ?? 'interactive', color: raw.color ?? '#60a5fa',
    colorTarget: raw.colorTarget ?? 'text', minWords: raw.minWords ?? null, maxWords: raw.maxWords ?? raw.replyWords ?? null,
    turns: raw.turns ?? null, tools: raw.tools ?? [], characterId: raw.characterId, characterName: raw.characterName,
    characterRole: raw.characterRole, avatar: raw.avatar, avatarUrl: raw.avatarUrl, voice: raw.voice, kokoroVoice: raw.kokoroVoice, gallery: raw.gallery, emotions: raw.emotions,
  };
}

function normalizePanel(raw: Partial<AgentPanel>): AgentPanel {
  return {
    key: raw.key ?? `panel-${raw.modelId ?? 'model'}-${Math.random().toString(36).slice(2, 8)}`,
    modelId: raw.modelId ?? '', label: raw.label ?? raw.modelId ?? 'Model', lane: raw.lane ?? 'docker-gpu', model: raw.model ?? '',
    slot: raw.slot ?? 'center', contextSize: raw.contextSize ?? 32768, systemPrompt: raw.systemPrompt ?? '',
    skills: raw.skills ?? [], interaction: raw.interaction ?? 'interactive', color: raw.color ?? '#60a5fa',
    colorTarget: raw.colorTarget ?? 'text', minWords: raw.minWords ?? null, maxWords: raw.maxWords ?? (raw as { replyWords?: number | null }).replyWords ?? null, turns: raw.turns ?? null,
    tools: raw.tools ?? [], characterId: raw.characterId, characterName: raw.characterName, characterRole: raw.characterRole,
    avatar: raw.avatar, avatarUrl: raw.avatarUrl, voice: raw.voice, kokoroVoice: raw.kokoroVoice, gallery: raw.gallery, emotions: raw.emotions,
    status: 'idle', jobId: undefined, error: undefined, content: raw.content ?? '',
    messages: raw.messages ?? [], queued: raw.queued ?? [], history: raw.history ?? 'chat', startedAt: Date.now(), elapsed: 0, prompt: raw.prompt ?? ''
  };
}

function buildPanels(configs: PanelConfigInput[], mode: AppMode, existing: AgentPanel[]): AgentPanel[] {
  const created: AgentPanel[] = [];
  let state = [...existing];
  for (const config of configs) {
    if (mode === 'briefing' || mode === 'roleplay') {
      const panel = makePanel(config, 'center');
      created.push(panel); state = [...state, panel];
      continue;
    }
    if (config.slot === 'all') {
      for (const slot of ['left', 'right', 'center'] as PanelSlot[]) {
        if (slot !== 'center' && state.some(panel => panel.slot === slot)) continue;
        const panel = makePanel(config, slot);
        created.push(panel); state = [...state, panel];
      }
      continue;
    }
    let slot: PanelSlot = 'center';
    if (config.slot === 'left' && !state.some(panel => panel.slot === 'left')) slot = 'left';
    else if (config.slot === 'right' && !state.some(panel => panel.slot === 'right')) slot = 'right';
    else if (config.slot === 'center') slot = 'center';
    else if (!state.some(panel => panel.slot === 'left')) slot = 'left';
    else if (!state.some(panel => panel.slot === 'right')) slot = 'right';
    const panel = makePanel(config, slot);
    created.push(panel); state = [...state, panel];
  }
  return created;
}

function persistPanels(panels: AgentPanel[]): AgentPanel[] {
  return panels.map(panel => ({ ...panel, messages: panel.messages.slice(-40), content: panel.content.slice(0, 8000) }));
}

function noteName(label: string): string {
  return `${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'model'}.md`;
}

export default function App() {
  const [screen, setScreen] = useState<'landing' | 'app'>('landing');
  const [projects, setProjects] = useState<Project[]>([]);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [status, setStatus] = useState<ModelStatus[]>([]);
  const [lastSession, setLastSession] = useState<SessionRecord | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState('');
  const [appMode, setAppMode] = useState<AppMode>('interactive');
  const isSharedRoom = appMode === 'briefing' || appMode === 'roleplay';
  const [gateMode, setGateMode] = useState<Mode>(() => readStored<Mode>('devui.gateMode', 'PLAN'));
  const [panels, setPanels] = useState<AgentPanel[]>([]);
  const [briefingModels, setBriefingModels] = useState<PanelConfigInput[]>([]);
  const [layout, setLayout] = useState<Layout>(() => ({ ...DEFAULT_LAYOUT, ...readStored<Partial<Layout>>(STORAGE.layout, {}) }));
  const [centerMode, setCenterMode] = useState<CenterMode>(() => readStored<CenterMode>(STORAGE.centerMode, 'tabbed'));
  const [centerActive, setCenterActive] = useState(() => readStored<string>(STORAGE.centerActive, 'doc'));
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(readStored<string[]>(STORAGE.expanded, ['chat'])));
  const [doc, setDoc] = useState(() => readStored<string>(STORAGE.doc, ''));
  const [docSplit, setDocSplit] = useState(() => readStored<boolean>(STORAGE.docSplit, false));
  const [theme, setTheme] = useState<Theme>(() => readStored<Theme>(STORAGE.theme, 'opencode'));
  const [textSize, setTextSize] = useState<TextSize>(() => readStored<TextSize>(STORAGE.textSize, 'normal'));
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatComposer, setChatComposer] = useState('');
  const [residentModelId, setResidentModelId] = useState(() => readStored<string>(STORAGE.resident, 'qwen3.5-4b'));
  const [streaming, setStreaming] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loadOpen, setLoadOpen] = useState(false);
  const [loadTarget, setLoadTarget] = useState<string | null>(null);
  const [health, setHealth] = useState('checking');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chatAbort = useRef<AbortController | null>(null);
  const panelControllers = useRef<Record<string, AbortController>>({});
  const queuesRef = useRef<Record<string, string[]>>({});
  const panelsRef = useRef<AgentPanel[]>([]);
  const sendPanelRef = useRef<(key: string, text: string) => void>(() => undefined);
  panelsRef.current = panels;
  sendPanelRef.current = sendPanel;

  const projectName = projects.find(project => project.project_id === projectId)?.name ?? projectId;
  const residentModel = useMemo(() => models.find(model => model.id === residentModelId) ?? null, [models, residentModelId]);
  const leftPanel = panels.find(panel => panel.slot === 'left') ?? null;
  const rightPanel = panels.find(panel => panel.slot === 'right') ?? null;
  const centerPanels = panels.filter(panel => panel.slot === 'center');
  const centerKeys = useMemo(() => ['doc', 'chat', ...centerPanels.map(panel => panel.key)], [centerPanels]);
  const panelConfigs = useMemo(() => panels.map(panelToConfig), [panels]);
  const effectiveCenter = centerKeys.includes(centerActive) ? centerActive : 'doc';

  useEffect(() => { document.documentElement.dataset.theme = theme; writeStored(STORAGE.theme, theme); }, [theme]);
  useEffect(() => { document.documentElement.dataset.text = textSize; writeStored(STORAGE.textSize, textSize); }, [textSize]);
  useEffect(() => { writeStored('devui.gateMode', gateMode); }, [gateMode]);
  useEffect(() => { writeStored(STORAGE.centerMode, centerMode); }, [centerMode]);
  useEffect(() => { writeStored(STORAGE.centerActive, centerActive); }, [centerActive]);
  useEffect(() => { writeStored(STORAGE.expanded, [...expanded]); }, [expanded]);
  useEffect(() => { writeStored(STORAGE.layout, layout); }, [layout]);
  useEffect(() => { writeStored(STORAGE.resident, residentModelId); }, [residentModelId]);
  useEffect(() => { writeStored(STORAGE.doc, doc); }, [doc]);
  useEffect(() => { writeStored(STORAGE.docSplit, docSplit); }, [docSplit]);

  async function createProject(data: { project_id: string; name: string; path: string; remote?: string; branch?: string }) {
    const item = await api.createProject(data);
    setProjects(current => [...current, item]);
    return item;
  }

  function refreshLast() { api.sessionsLast().then(data => setLastSession(data.session)).catch(() => undefined); }
  function refreshStatus() { api.modelsStatus().then(data => setStatus(data.models ?? [])).catch(() => undefined); }
  function refreshConversations() { api.listConversations().then(setConversations).catch(() => undefined); }

  useEffect(() => {
    api.projects().then(data => setProjects(data.projects ?? [])).catch(e => setError(String(e)));
    api.models().then(data => {
      const list = data.models ?? [];
      setModels(list);
      if (!list.some(model => model.id === residentModelId)) setResidentModelId(list[0]?.id ?? 'qwen3.5-4b');
    }).catch(() => undefined);
    refreshStatus();
    refreshConversations();
    refreshLast();
    api.health().then(() => setHealth('ok')).catch(() => setHealth('degraded'));
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setPanels(current => current.map(panel =>
        panel.status === 'running' || panel.status === 'starting'
          ? { ...panel, elapsed: Math.round((Date.now() - panel.startedAt) / 1000) }
          : panel
      ));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (screen !== 'app' || !sessionId) return;
    const id = setTimeout(() => {
      api.updateSession(sessionId, {
        panels: persistPanels(panels),
        per_model: isSharedRoom ? briefingModels : panels.map(panelToConfig),
        layout: { ...layout, queueMode: layout.queueMode },
        mode: appMode
      }).catch(() => undefined);
    }, 1200);
    return () => clearTimeout(id);
  }, [screen, sessionId, panels, briefingModels, appMode, layout]);

  useEffect(() => {
    if (screen !== 'app' || !sessionId) return;
    const id = setInterval(() => { api.heartbeatSession(sessionId).catch(() => undefined); }, 30000);
    return () => clearInterval(id);
  }, [screen, sessionId]);

  async function warmConfigs(configs: PanelConfigInput[]) {
    const seen = new Set<string>();
    for (const config of configs) {
      if (seen.has(config.modelId)) continue;
      seen.add(config.modelId);
      const result = await api.loadAgent({ model_id: config.modelId, context_size: config.contextSize });
      if (!result.ok) throw new Error(result.error || `Could not warm ${config.label}`);
    }
  }

  async function startSession(args: { projectId: string; mode: AppMode; configs: PanelConfigInput[]; queueMode: QueueMode; rewarm: boolean }) {
    setBusy(true); setError(null);
    try {
      if (args.rewarm) await warmConfigs(args.configs);
      const built = buildPanels(args.configs, args.mode, []);
      const nextLayout = { ...layout, queueMode: args.queueMode };
      const session = await api.createSession({
        project_id: args.projectId, mode: args.mode, panels: persistPanels(built),
        per_model: args.configs, layout: nextLayout, stage: 'active',
        notes_path: `notes/${args.mode === 'briefing' ? 'briefing.md' : args.mode === 'roleplay' ? 'roleplay.md' : 'session.md'}`
      });
      setSessionId(session.id); setProjectId(args.projectId); setAppMode(args.mode);
      setPanels(built); setBriefingModels(args.mode === 'briefing' || args.mode === 'roleplay' ? args.configs : []);
      setLayout(nextLayout); setCenterActive('doc'); setActiveConversationId(null); setMessages([]);
      setScreen('app'); writeStored(STORAGE.lastProject, args.projectId);
      return { ok: true };
    } catch (exc) {
      return { ok: false, error: String(exc) };
    } finally { setBusy(false); }
  }

  async function resumeSession(session: SessionRecord, rewarm: boolean) {
    setBusy(true); setError(null);
    try {
      const saved = (session.panels ?? []).map(normalizePanel);
      const perModel = (session.per_model ?? []).map(normalizeConfig);
      if (rewarm) await warmConfigs(perModel.length ? perModel : saved.map(panelToConfig));
      const savedLayout = (session.layout ?? {}) as Partial<Layout>;
      setSessionId(session.id); setProjectId(session.project_id); setAppMode(session.mode);
      setPanels(saved);
      setBriefingModels(session.mode === 'briefing' || session.mode === 'roleplay' ? (perModel.length ? perModel : saved.map(panelToConfig)) : []);
      setLayout({ ...DEFAULT_LAYOUT, ...savedLayout });
      setCenterActive('doc'); setScreen('app');
      return { ok: true };
    } catch (exc) {
      return { ok: false, error: String(exc) };
    } finally { setBusy(false); }
  }

  async function persistNow() {
    if (!sessionId) return;
    await api.updateSession(sessionId, {
      panels: persistPanels(panels),
      per_model: isSharedRoom ? briefingModels : panels.map(panelToConfig),
      layout: { ...layout },
      mode: appMode
    }).catch(() => undefined);
  }

  async function leave() {
    await persistNow();
    if (sessionId) await api.leaveSession(sessionId).catch(() => undefined);
    setScreen('landing'); setSessionId(null); setPanels([]); setBriefingModels([]);
    refreshLast(); refreshStatus();
  }

  async function done() {
    await persistNow();
    if (sessionId) await api.doneSession(sessionId).catch(() => undefined);
    const models = (isSharedRoom ? briefingModels : panels).map(item => item.label).join(', ');
    await api.notifyDone({
      project_id: projectId, session_id: sessionId ?? undefined,
      summary: `DevUI ${appMode} session completed for ${projectName}. Models: ${models || 'none'}. Notes are in the project notes folder.`
    }).catch(() => undefined);
    setScreen('landing'); setSessionId(null); setPanels([]); setBriefingModels([]);
    refreshLast(); refreshStatus();
  }

  function resetUI() {
    setLayout(DEFAULT_LAYOUT); setCenterMode('tabbed'); setExpanded(new Set(['chat'])); setCenterActive('doc');
    for (const key of [STORAGE.layout, STORAGE.centerMode, STORAGE.expanded, STORAGE.centerActive]) {
      try { localStorage.removeItem(key); } catch { /* ignore */ }
    }
  }

  function openLoadModel() { setLoadTarget(null); setLoadOpen(true); }
  function swapPanel(key: string) { setLoadTarget(key); setLoadOpen(true); }

  async function addModel(config: PanelConfigInput) {
    const result = await api.loadAgent({ model_id: config.modelId, context_size: config.contextSize });
    if (!result.ok) return { ok: false, error: result.error || 'Could not warm that model.' };
    if (isSharedRoom) {
      setBriefingModels(current => [...current, { ...config, slot: 'center' }]);
      return { ok: true };
    }
    if (loadTarget) {
      const existing = panels.find(panel => panel.key === loadTarget);
      if (existing) {
        const [created] = buildPanels([{ ...config, slot: existing.slot }], 'interactive', panels.filter(panel => panel.key !== loadTarget));
        setPanels(current => current.map(panel => panel.key === loadTarget ? { ...created, key: panel.key, slot: existing.slot, messages: [], content: '', status: 'idle' } : panel));
      }
      setLoadTarget(null);
      return { ok: true };
    }
    const created = buildPanels([config], 'interactive', panels);
    setPanels(current => [...current, ...created]);
    if (created.some(panel => panel.slot === 'left')) setLayout(current => ({ ...current, leftOpen: true }));
    if (created.some(panel => panel.slot === 'right')) setLayout(current => ({ ...current, rightOpen: true }));
    setLoadTarget(null);
    return { ok: true };
  }

  function updatePanel(key: string, patch: Partial<AgentPanel>) {
    setPanels(current => current.map(panel => panel.key === key ? { ...panel, ...patch } : panel));
  }

  function movePanel(key: string, target: PanelSlot) {
    setPanels(current => {
      const moving = current.find(panel => panel.key === key);
      if (!moving || moving.slot === target) return current;
      const occupant = target === 'center' ? null : current.find(panel => panel.slot === target && panel.key !== key) ?? null;
      if (!occupant) return current.map(panel => panel.key === key ? { ...panel, slot: target } : panel);
      const movingOld = moving.slot;
      return current.map(panel => {
        if (panel.key === key) return { ...panel, slot: target };
        if (panel.key === occupant.key) return { ...panel, slot: movingOld === 'center' ? 'center' : movingOld };
        return panel;
      });
    });
  }

  async function unloadPanel(key: string) {
    const panel = panels.find(item => item.key === key);
    if (!panel) return;
    panelControllers.current[key]?.abort();
    delete panelControllers.current[key];
    delete queuesRef.current[key];
    if (!panels.some(item => item.key !== key && item.modelId === panel.modelId)) {
      await api.unloadAgent(panel.modelId).catch(() => undefined);
    }
    setPanels(current => current.filter(item => item.key !== key));
  }

  function stopPanel(key: string) {
    const panel = panels.find(item => item.key === key);
    panelControllers.current[key]?.abort();
    queuesRef.current[key] = [];
    if (panel?.jobId) cancelAgent(panel.jobId).catch(() => undefined);
    setPanels(current => current.map(item => item.key === key ? { ...item, status: 'cancelled', queued: [] } : item));
  }

  async function sendPanel(key: string, text: string) {
    const panel = panelsRef.current.find(item => item.key === key);
    if (!panel) return;
    if (panel.status === 'running' || panel.status === 'starting') {
      queuesRef.current[key] = [...(queuesRef.current[key] ?? []), text];
      setPanels(current => current.map(item => item.key === key ? { ...item, queued: [...item.queued, text] } : item));
      return;
    }
    const userMessage: PanelMessage = { role: 'user', content: text, created_at: new Date().toISOString() };
    setPanels(current => current.map(item => item.key === key
      ? { ...item, status: 'starting', content: '', prompt: text, messages: [...item.messages, userMessage], startedAt: Date.now(), elapsed: 0, error: undefined }
      : item));
    let knowledge = '';
    if (panel.tools.includes('rag')) {
      try {
        const rag = await api.ragSearch(projectId, text, 3);
        knowledge = (rag.hits ?? []).map(hit => `${hit.path}: ${hit.text}`).join('\n\n');
      } catch { /* RAG unavailable */ }
    }
    const history = panel.messages.map(message => `${message.role === 'assistant' ? panel.label : 'User'}: ${message.content}`).join('\n\n');
    const prompt = [knowledge ? `Project knowledge:\n${knowledge}` : '', history, `User: ${text}`].filter(Boolean).join('\n\n');
    const controller = new AbortController();
    panelControllers.current[key]?.abort();
    panelControllers.current[key] = controller;
    let full = '';
    let thinking = '';
    streamAgent({
      modelId: panel.modelId, prompt, contextSize: panel.contextSize, systemPrompt: panel.systemPrompt,
      skills: panel.skills, signal: controller.signal,
      onEvent: (event, data) => {
        if (event === 'start') setPanels(current => current.map(item => item.key === key ? { ...item, status: 'running', jobId: String(data.job_id ?? '') } : item));
        if (event === 'thinking') {
          thinking += String(data.token ?? '');
          setPanels(current => current.map(item => item.key === key ? { ...item, thinking } : item));
        }
        if (event === 'token') {
          full += String(data.token ?? '');
          setPanels(current => current.map(item => item.key === key ? { ...item, content: full } : item));
        }
        if (event === 'done') {
          const finalContent = limitWords(String(data.content ?? '') || full, panel.maxWords);
          setPanels(current => current.map(item => item.key === key
            ? { ...item, status: 'complete', thinking, content: finalContent, messages: [...item.messages, { role: 'assistant', content: finalContent, created_at: new Date().toISOString() }] }
            : item));
          const transcript = [...panel.messages, userMessage, { role: 'assistant' as const, content: finalContent, created_at: new Date().toISOString() }]
            .map(message => `${message.role === 'assistant' ? panel.label : 'User'}: ${message.content}`).join('\n\n');
          api.writeNote(projectId, noteName(panel.label), transcript).catch(() => undefined);
          const queue = queuesRef.current[key] ?? [];
          const next = queue.shift();
          if (next !== undefined) {
            queuesRef.current[key] = queue;
            setPanels(current => current.map(item => item.key === key ? { ...item, queued: [...queue] } : item));
            setTimeout(() => sendPanelRef.current(key, next), 250);
          }
        }
        if (event === 'error') setPanels(current => current.map(item => item.key === key ? { ...item, status: 'error', error: String(data.message ?? 'error') } : item));
        if (event === 'cancel') setPanels(current => current.map(item => item.key === key ? { ...item, status: 'cancelled' } : item));
      }
    }).catch(exc => {
      if ((exc as Error).name !== 'AbortError') setPanels(current => current.map(item => item.key === key ? { ...item, status: 'error', error: String(exc) } : item));
    }).finally(() => { delete panelControllers.current[key]; });
  }

  async function selectConversation(id: string) {
    setActiveConversationId(id);
    const data = await api.getConversation(id);
    setMessages(data.messages);
    setCenterActive('chat');
    setExpanded(current => new Set(current).add('chat'));
  }
  async function createConversation() {
    const conversation = await api.createConversation('New chat', projectId);
    refreshConversations();
    await selectConversation(conversation.id);
  }
  async function renameConversation(id: string, title: string) { await api.renameConversation(id, title); refreshConversations(); }
  async function deleteConversation(id: string) {
    await api.deleteConversation(id);
    setConversations(current => current.filter(item => item.id !== id));
    if (activeConversationId === id) { setActiveConversationId(null); setMessages([]); }
  }

  async function sendChat(text: string) {
    setError(null);
    let id = activeConversationId;
    if (!id) { const conversation = await api.createConversation(text.slice(0, 60), projectId); id = conversation.id; setActiveConversationId(id); refreshConversations(); }
    const userMessage: Message = { id: crypto.randomUUID(), conversation_id: id, role: 'user', content: text, created_at: new Date().toISOString() };
    const assistantId = crypto.randomUUID();
    const assistant: Message = { id: assistantId, conversation_id: id, role: 'assistant', content: '', created_at: new Date().toISOString() };
    setMessages(current => [...current, userMessage, assistant]);
    setStreaming(true); setChatComposer('');
    chatAbort.current = new AbortController();
    try {
      await streamChat({
        conversationId: id, message: text, lane: residentModel?.lane ?? 'docker-gpu', model: residentModel?.model,
        mode: gateMode, signal: chatAbort.current.signal,
        onEvent: (event, data) => {
          if (event === 'token') {
            const token = typeof data === 'string' ? data : String((data as { token?: string }).token ?? '');
            setMessages(current => current.map(message => message.id === assistantId ? { ...message, content: message.content + token } : message));
          }
          if (event === 'error') setError(String(typeof data === 'string' ? data : (data as { message?: string }).message ?? data));
        }
      });
      refreshConversations();
      await selectConversation(id);
    } catch (exc) {
      if ((exc as Error).name !== 'AbortError') setError(String(exc));
    } finally { setStreaming(false); chatAbort.current = null; }
  }

  async function stopChat() { chatAbort.current?.abort(); if (activeConversationId) await cancelChat(activeConversationId); setStreaming(false); }

  const openTab = (key: string) => { setCenterActive(key); setExpanded(current => { if (current.has(key)) return current; const next = new Set(current); next.add(key); return next; }); };

  const panelProps = (panel: AgentPanel) => ({
    panel, mode: appMode, projectId, conversations,
    onHistory: (view: HistoryView) => updatePanel(panel.key, { history: view }),
    onStop: () => stopPanel(panel.key),
    onUnload: () => { void unloadPanel(panel.key); },
    onSwap: () => swapPanel(panel.key),
    onSend: (text: string) => sendPanel(panel.key, text),
    onUpdate: (patch: Partial<AgentPanel>) => updatePanel(panel.key, patch),
    onOpenConversation: (id: string) => { void selectConversation(id); }
  });

  const chatPanel = (
    <section className="center-chat" aria-label="Resident chat">
      <header className="center-chat__head">
        <b>Chat</b>
        <label className="sr-only" htmlFor="resident-model">Resident model</label>
        <select id="resident-model" value={residentModelId} onChange={e => setResidentModelId(e.target.value)}>
          {models.map(model => <option key={model.id} value={model.id}>{model.label}</option>)}
        </select>
        {activeConversationId && <span className="status">{conversations.find(item => item.id === activeConversationId)?.title}</span>}
      </header>
      <div className="messages" aria-live="polite"><div className="column">
        {messages.length === 0 && <div className="empty"><h1>Chat</h1><p>Resident chat. Use the left and right panels for model-specific chats.</p></div>}
        {messages.map((message, index) => (
          <MessageView key={message.id} message={message} onRegenerate={message.role === 'assistant' && index === messages.length - 1 ? () => { const lastUser = [...messages].reverse().find(item => item.role === 'user'); if (lastUser) { setMessages(current => current.slice(0, -1)); void sendChat(lastUser.content); } } : undefined} onEdit={message.role === 'user' ? async content => { await sendChat(content); } : undefined} />
        ))}
        {error && <div role="alert" className="status btn--danger">{error}</div>}
      </div></div>
      <form className="panel-composer" onSubmit={e => { e.preventDefault(); if (chatComposer.trim() && !streaming) void sendChat(chatComposer.trim()); }}>
        <label className="sr-only" htmlFor="chat-composer">Message chat</label>
        <textarea id="chat-composer" rows={2} value={chatComposer} onChange={e => setChatComposer(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (chatComposer.trim() && !streaming) void sendChat(chatComposer.trim()); } }} placeholder="Message the resident chat…" />
        {streaming ? <button type="button" className="btn btn--danger" onClick={() => void stopChat()}>Stop</button> : <button type="submit" className="btn btn--primary" disabled={!chatComposer.trim()}>Send</button>}
      </form>
    </section>
  );

  function renderCenter(key: string) {
    if (key === 'doc') {
      return <DocumentPanel doc={doc} onDoc={setDoc} split={docSplit} onSplit={setDocSplit} agents={panels} activeAgentKey={leftPanel?.key} projectName={projectName} onOpenTab={openTab} onStartBuild={() => { setChatComposer(doc); setCenterActive('chat'); setExpanded(current => new Set(current).add('chat')); }} onSendToComposer={() => setChatComposer(doc)} />;
    }
    if (key === 'chat') return chatPanel;
    const panel = panels.find(item => item.key === key);
    return panel ? <AgentPanelView {...panelProps(panel)} /> : null;
  }

  function centerTitle(key: string) {
    if (key === 'doc') return 'Document';
    if (key === 'chat') return 'Chat';
    return panels.find(panel => panel.key === key)?.label ?? key;
  }

  function centerDot(key: string) {
    const panel = panels.find(item => item.key === key);
    if (!panel) return null;
    const tone = panel.status === 'running' || panel.status === 'starting' ? 'agent-dot--up' : panel.status === 'error' ? 'agent-dot--down' : 'agent-dot--idle';
    return <span className={`agent-dot ${tone}`} />;
  }

  if (screen === 'landing') {
    return (
      <div className="app app--landing" data-theme={theme} data-text={textSize}>
        <LandingPage projects={projects} status={status} last={lastSession} busy={busy} onCreateProject={createProject} onResume={resumeSession} onStart={startSession} />
        <DebugDrawer />
      </div>
    );
  }

  const leftColumn = layout.leftOpen ? `${layout.leftWidth}px` : '36px';
  const rightColumn = layout.rightOpen ? `${layout.rightWidth}px` : '36px';

  return (
    <div className="app app--shell" data-theme={theme} data-text={textSize}>
      <TopBar
        projectName={projectName}
        mode={appMode}
        gateMode={gateMode}
        health={health}
        busy={busy}
        onGateMode={setGateMode}
        onLoadModel={openLoadModel}
        onSettings={() => setSettingsOpen(true)}
        onReset={resetUI}
        onLeave={() => { void leave(); }}
        onDone={() => { void done(); }}
      />

      {isSharedRoom ? (
        <BriefingRoom
          sessionId={sessionId}
          projectId={projectId}
          projectName={projectName}
          models={briefingModels}
          queueMode={layout.queueMode}
          mode={appMode}
          onQueueMode={mode => setLayout(current => ({ ...current, queueMode: mode }))}
          onModelsChange={setBriefingModels}
        />
      ) : (
        <div className="shell" style={{ gridTemplateColumns: `${leftColumn} minmax(0, 1fr) ${rightColumn}` }}>
          <Slot side="left" width={layout.leftWidth} open={layout.leftOpen} label="Left" onWidth={width => setLayout(current => ({ ...current, leftWidth: width }))} onToggle={() => setLayout(current => ({ ...current, leftOpen: !current.leftOpen }))} onDropPanel={key => movePanel(key, 'left')}>
            {leftPanel ? <AgentPanelView {...panelProps(leftPanel)} /> : <ConversationsPanel conversations={conversations} activeId={activeConversationId} onNew={() => { void createConversation(); }} onSelect={id => { void selectConversation(id); }} onRename={(id, title) => { void renameConversation(id, title); }} onDelete={id => { void deleteConversation(id); }} />}
          </Slot>

          <main className="center">
            {centerMode === 'tabbed' ? (
              <>
                <nav className="agent-tabs" aria-label="Center views">
                  {centerKeys.map(key => (
                    <button key={key} className={effectiveCenter === key ? 'active' : ''} onClick={() => openTab(key)}>
                      {centerDot(key)}{centerTitle(key)}
                    </button>
                  ))}
                </nav>
                {renderCenter(effectiveCenter)}
              </>
            ) : centerMode === 'split' ? (
              <div className="center-split" aria-label="Split center view">
                {centerKeys.map(key => (
                  <section key={key} className="center-panel center-panel--split" aria-label={centerTitle(key)}>
                    <header className="center-panel__head"><span className="center-panel__label">{centerDot(key)}{centerTitle(key)}</span></header>
                    <div className="center-panel__body">{renderCenter(key)}</div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="center-accordion" aria-label="Accordion center view">
                {centerKeys.map(key => {
                  const isOpen = expanded.has(key);
                  return (
                    <section key={key} className="center-panel center-panel--accordion">
                      <button className="center-panel__head" aria-expanded={isOpen} onClick={() => setExpanded(current => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; })}>
                        <span className="center-panel__chevron">{isOpen ? '▾' : '▸'}</span>
                        <span className="center-panel__label">{centerDot(key)}{centerTitle(key)}</span>
                      </button>
                      {isOpen && <div className="center-panel__body">{renderCenter(key)}</div>}
                    </section>
                  );
                })}
              </div>
            )}
            <GatePanel />
            <JobPanel />
          </main>

          <Slot side="right" width={layout.rightWidth} open={layout.rightOpen} label="Right" onWidth={width => setLayout(current => ({ ...current, rightWidth: width }))} onToggle={() => setLayout(current => ({ ...current, rightOpen: !current.rightOpen }))} onDropPanel={key => movePanel(key, 'right')}>
            {rightPanel ? <AgentPanelView {...panelProps(rightPanel)} /> : (
              <section className="panel-surface slot-empty">
                <h3>Right panel</h3>
                <p className="muted">Drop a model here, or load one and choose Right.</p>
                <button className="btn btn--primary" onClick={openLoadModel}>＋ Load model</button>
              </section>
            )}
          </Slot>
        </div>
      )}

      <SettingsPanel open={settingsOpen} theme={theme} textSize={textSize} centerMode={centerMode} projectId={projectId} onTheme={setTheme} onTextSize={setTextSize} onCenterMode={setCenterMode} onClose={() => setSettingsOpen(false)} />
      <ModelConfigPanel
        open={loadOpen}
        mode={appMode}
        existing={appMode === 'briefing' ? briefingModels : panelConfigs}
        submitLabel={loadTarget ? 'Swap' : 'Load'}
        onClose={() => { setLoadOpen(false); setLoadTarget(null); }}
        onSave={addModel}
      />
      <DebugDrawer />
    </div>
  );
}
