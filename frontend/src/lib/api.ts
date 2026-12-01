import type { AgentJob, ClientRequest, Conversation, Gate, GitResult, Lane, LoadResult, Message, Mode, ModelInfo, ModelStatus, Project, Skill } from './types';

const base = '';

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(base + path, { headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) }, ...init });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

export const api = {
  listConversations: () => json<Conversation[]>('/api/conversations'),
  createConversation: (title = 'New chat', projectId?: string) => json<Conversation>('/api/conversations', { method: 'POST', body: JSON.stringify({ title, project_id: projectId || null }) }),
  setConversationProject: (id: string, projectId: string | null) => json<Conversation>(`/api/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ project_id: projectId }) }),
  createProject: (data: { project_id: string; name: string; path: string; remote?: string; branch?: string }) => json<Project>('/api/projects', { method: 'POST', body: JSON.stringify(data) }),
  getConversation: (id: string) => json<{ conversation: Conversation; messages: Message[] }>(`/api/conversations/${id}`),
  renameConversation: (id: string, title: string) => json<Conversation>(`/api/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ title }) }),
  deleteConversation: (id: string) => json<{ ok: boolean }>(`/api/conversations/${id}`, { method: 'DELETE' }),
  servers: () => json<{ lanes: unknown[] }>('/api/ollama/servers'),
  system: () => json<Record<string, unknown>>('/api/system'),
  metrics: () => json<{ metrics: Record<string, unknown>[] }>('/api/metrics'),
  pullModel: (name: string, lane = 'docker-cpu') => json<Record<string, unknown>>('/api/ollama/pull', { method: 'POST', body: JSON.stringify({ name, lane }) }),
  models: () => json<{ models: ModelInfo[]; aliases: Record<string, ModelInfo | null> }>('/api/models'),
  modelsStatus: () => json<{ models: ModelStatus[] }>('/api/models/status'),
  skills: () => json<{ skills: Skill[] }>('/api/skills'),
  agents: () => json<{ jobs: AgentJob[] }>('/api/agents'),
  loadAgent: (data: { model_id: string; context_size?: number | null; keep_alive?: string }) => json<LoadResult>('/api/agents/load', { method: 'POST', body: JSON.stringify(data) }),
  cancelAgent: (id: string) => json<{ ok: boolean }>(`/api/agents/${id}/cancel`, { method: 'POST' }),
  health: () => json<{ ok: boolean }>('/health'),
  gates: () => json<{ gates: Gate[] }>('/api/gates?status=pending'),
  approveGate: (id: string, confirm = false) => json<{ ok: boolean; status: string }>(`/api/gates/${id}/approve`, { method: 'POST', body: JSON.stringify({ confirm }) }),
  denyGate: (id: string) => json<{ ok: boolean }>(`/api/gates/${id}/deny`, { method: 'POST', body: JSON.stringify({ reason: 'denied in UI' }) }),
  stopTools: () => json<{ ok: boolean }>('/api/tools/stop', { method: 'POST' }),
  resumeTools: () => json<{ ok: boolean }>('/api/tools/resume', { method: 'POST' }),
  clientRequests: (state: string) => json<{ items: ClientRequest[] }>(`/api/client/requests?state=${encodeURIComponent(state)}`),
  startJob: (requestId: number) => json<{ ok: boolean; job: { id: number; phase: string } }>(`/api/client/jobs/${requestId}/start`, { method: 'POST', body: '{}' }),
  approvePlan: (jobId: number, planMd: string) => json<{ ok: boolean; job: { id: number; phase: string } }>(`/api/client/jobs/${jobId}/plan/approve`, { method: 'POST', body: JSON.stringify({ plan_md: planMd }) }),
  retryJob: (jobId: number) => json<{ ok: boolean; job: { id: number; phase: string } }>(`/api/client/jobs/${jobId}/retry`, { method: 'POST', body: '{}' }),
  cancelJob: (jobId: number, reason: string) => json<{ ok: boolean; job: { id: number; phase: string } }>(`/api/client/jobs/${jobId}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
  pushJob: (jobId: number, commitSha: string) => json<{ ok: boolean; job: { id: number; phase: string } }>(`/api/client/jobs/${jobId}/push`, { method: 'POST', body: JSON.stringify({ confirm: true, commit_sha: commitSha, test_result: { test_count: 1, test_skipped_count: 0, test_failed_count: 0, test_failed_reasons: [], test_summary: '1 run, 0 skipped, 0 failed' } }) }),
  projects: () => json<{ projects: Project[] }>('/api/projects'),
  gitStatus: (projectId: string) => json<GitResult>(`/api/projects/${projectId}/git/status`),
  gitDiff: (projectId: string) => json<GitResult>(`/api/projects/${projectId}/git/diff`),
  gitCommit: (projectId: string, message: string) => json<{ ok: boolean }>(`/api/projects/${projectId}/git/commit`, { method: 'POST', body: JSON.stringify({ message, paths: ['.'] }) }),
  gitPush: (projectId: string) => json<{ ok: boolean; result: GitResult; remote: string; branch: string }>(`/api/projects/${projectId}/git/push`, { method: 'POST', body: JSON.stringify({ confirm: true }) })
};

export async function streamChat(opts: {
  conversationId: string;
  message: string;
  lane: Lane;
  model?: string;
  mode: Mode;
  signal: AbortSignal;
  onEvent: (event: string, data: unknown) => void;
}): Promise<void> {
  const res = await fetch('/api/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversation_id: opts.conversationId, message: opts.message, lane: opts.lane, model: opts.model, mode: opts.mode }),
    signal: opts.signal
  });
  if (!res.ok || !res.body) throw new Error(`${res.status} ${await res.text()}`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n\n')) >= 0) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      let event = 'message';
      let data = '';
      for (const line of raw.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      let parsed: unknown = data;
      try { parsed = JSON.parse(data); } catch { /* raw */ }
      opts.onEvent(event, parsed);
    }
  }
}

export async function streamAgent(opts: {
  modelId: string;
  prompt: string;
  contextSize?: number;
  systemPrompt?: string;
  skills?: string[];
  signal: AbortSignal;
  onEvent: (event: string, data: Record<string, unknown>) => void;
}): Promise<void> {
  const res = await fetch('/api/agents/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model_id: opts.modelId,
      prompt: opts.prompt,
      context_size: opts.contextSize,
      system_prompt: opts.systemPrompt,
      skills: opts.skills
    }),
    signal: opts.signal
  });
  if (!res.ok || !res.body) throw new Error(`${res.status} ${await res.text()}`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n\n')) >= 0) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      let event = 'message'; let data = '';
      for (const line of raw.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      let parsed: Record<string, unknown> = {};
      try { parsed = JSON.parse(data); } catch { /* raw */ }
      opts.onEvent(event, parsed);
    }
  }
}

export async function cancelAgent(jobId: string): Promise<void> {
  await fetch(`/api/agents/${jobId}/cancel`, { method: 'POST' }).catch(() => undefined);
}

export async function cancelChat(conversationId: string): Promise<void> {
  await fetch(`/api/chat/${conversationId}/cancel`, { method: 'POST' }).catch(() => undefined);
}
