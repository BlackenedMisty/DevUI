export type Role = 'user' | 'assistant' | 'system' | 'tool';
export type Mode = 'PLAN' | 'BUILD';
export type Lane = 'docker-gpu' | 'docker-cpu' | 'nas';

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
