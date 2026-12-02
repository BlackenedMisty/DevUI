export type Role = 'user' | 'assistant' | 'system' | 'tool';
export type Mode = 'PLAN' | 'BUILD' | 'REVIEW';
export type Lane = 'docker-gpu' | 'docker-cpu' | 'nas';
export type Theme = 'opencode' | 'vscode' | 'light';
export type TextSize = 'small' | 'normal' | 'large';
export type CenterMode = 'tabbed' | 'split' | 'accordion';
export type Interaction = 'interactive' | 'oneshot';

export type AppMode = 'interactive' | 'briefing' | 'roleplay';
export type PanelSlot = 'left' | 'right' | 'center';
export type Placement = PanelSlot | 'auto' | 'all';
export type HistoryView = 'chat' | 'conversations' | 'files' | 'settings';
export type QueueMode = 'free' | 'round' | 'reset';
export type ColorTarget = 'name' | 'text';

export interface EmotionSetting {
  id: string;
  label: string;
  emoji: string;
  description: string;
  prompt: string;
  enabled: boolean;
  intensity: number;
}

export interface RoleplayCharacter {
  id: string;
  name: string;
  handle?: string;
  role?: string;
  bio?: string;
  personality: string;
  systemPrompt?: string;
  startPrompt?: string;
  concept?: string;
  archetype?: string;
  vibe?: string;
  traits?: string;
  dialogue?: string;
  tips?: string;
  genre?: string;
  pronouns?: string;
  dynamic?: string;
  model: string;
  lane: Lane;
  avatar?: string;
  avatarUrl?: string;
  voice?: string;
  kokoroVoice?: string;
  gallery?: string[];
  emotions?: EmotionSetting[];
  color: string;
  minWords: number | null;
  maxWords: number | null;
  turns: number | null;
}

export interface PanelMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
}

export interface AgentPanel {
  key: string;
  modelId: string;
  label: string;
  lane: Lane;
  model: string;
  slot: PanelSlot;
  contextSize: number;
  systemPrompt: string;
  skills: string[];
  interaction: Interaction;
  color: string;
  colorTarget: ColorTarget;
  minWords: number | null;
  maxWords: number | null;
  turns: number | null;
  tools: string[];
  characterId?: string;
  characterName?: string;
  characterRole?: string;
  avatar?: string;
  avatarUrl?: string;
  voice?: string;
  kokoroVoice?: string;
  gallery?: string[];
  emotions?: EmotionSetting[];
  status: 'idle' | 'starting' | 'running' | 'complete' | 'error' | 'cancelled';
  jobId?: string;
  error?: string;
  thinking?: string;
  content: string;
  messages: PanelMessage[];
  queued: string[];
  history: HistoryView;
  startedAt: number;
  elapsed: number;
  prompt: string;
}

export interface PanelConfigInput {
  modelId: string;
  label: string;
  lane: Lane;
  model: string;
  slot: Placement;
  contextSize: number;
  systemPrompt: string;
  skills: string[];
  interaction: Interaction;
  color: string;
  colorTarget: ColorTarget;
  minWords: number | null;
  maxWords: number | null;
  turns: number | null;
  tools: string[];
  characterId?: string;
  characterName?: string;
  characterRole?: string;
  avatar?: string;
  avatarUrl?: string;
  voice?: string;
  kokoroVoice?: string;
  gallery?: string[];
  emotions?: EmotionSetting[];
}

export interface BriefingMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  label?: string;
  modelId?: string;
  characterId?: string;
  avatarUrl?: string;
  color?: string;
  colorTarget?: ColorTarget;
  created_at: string;
}

export interface SessionRecord {
  id: string;
  project_id: string;
  mode: AppMode;
  status: 'active' | 'left' | 'completed';
  layout: Record<string, unknown>;
  panels: AgentPanel[];
  per_model: PanelConfigInput[];
  stage?: string | null;
  notes_path?: string | null;
  last_used_at?: string | null;
  created_at?: string | null;
}

export interface ProjectFile {
  path: string;
  size: number;
}

export interface NoteFile {
  name: string;
  size: number;
  updated_at?: string;
}

export interface PromptFile {
  id: string;
  name: string;
  file?: string;
  source?: string;
  description?: string;
}

export interface Conversation {
  id: string;
  title: string;
  project_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: Role;
  content: string;
  created_at: string;
  model?: string | null;
  tokens_in?: number | null;
  tokens_out?: number | null;
  ttft_ms?: number | null;
  duration_ms?: number | null;
}

export interface Gate {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  risk: string;
  preview: string;
  status: 'pending' | 'approved' | 'denied' | 'executed' | 'failed';
  created_at: number;
}

export interface ClientRequest {
  id: number;
  title: string;
  state: string;
  client_name?: string;
  job_id?: number | null;
  job_phase?: string | null;
}

export interface ModelInfo {
  id: string;
  label: string;
  lane: Lane;
  model: string;
  num_ctx: number;
  role: string;
}

export interface ModelStatus extends ModelInfo {
  size_gb: number;
  lane_ok: boolean;
  loaded: boolean;
  expires_at?: string | null;
}

export interface AgentJob {
  id: string;
  model_id: string;
  label: string;
  lane: string;
  model: string;
  prompt: string;
  status: 'running' | 'complete' | 'error' | 'cancelled';
  started_at: number;
  ended_at: number | null;
  elapsed_seconds: number;
  eta_seconds: number;
  content: string;
  error: string | null;
}

export interface AgentTab {
  key: string;
  jobId?: string;
  modelId: string;
  label: string;
  lane: Lane;
  model: string;
  contextSize: number;
  systemPrompt: string;
  skills: string[];
  interaction: Interaction;
  prompt: string;
  content: string;
  thinking?: string;
  status: 'idle' | 'starting' | 'running' | 'complete' | 'error' | 'cancelled';
  error?: string;
  startedAt: number;
  elapsed?: number;
}

export interface AgentConfigInput {
  modelId: string;
  label: string;
  lane: Lane;
  model: string;
  contextSize: number;
  systemPrompt: string;
  skills: string[];
  interaction: Interaction;
}

export interface Skill {
  id: string;
  name: string;
  path?: string;
  description?: string;
}

export interface LoadResult {
  ok: boolean;
  error?: string;
  lane?: string;
  model?: string;
  context_size?: number | null;
}

export interface Project {
  project_id: string;
  name: string;
  path: string;
  remote: string;
  branch: string;
}

export interface GitResult {
  ok: boolean;
  stdout?: string;
  stderr?: string;
  error?: string;
  code?: number | null;
}

export interface StreamEvent {
  event: 'token' | 'thinking' | 'tool' | 'gate' | 'done' | 'error' | 'start' | 'cancel' | 'metric' | string;
  data?: Record<string, unknown> | string;
}
