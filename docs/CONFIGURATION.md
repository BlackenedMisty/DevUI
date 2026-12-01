# Configuration

## Paths

```text
/opt/dev/Nickys_AI/DevUI/config/.env          secrets (mode 600, ignored)
/opt/dev/Nickys_AI/DevUI/config/endpoints.json
/opt/dev/Nickys_AI/DevUI/config/projects.json
/opt/dev/Nickys_AI/DevUI/config/profiles/default.json
/opt/dev/Nickys_AI/DevUI/config/allowlist.json
/opt/dev/Nickys_AI/DevUI/config/approvals.json
/opt/dev/Nickys_AI/DevUI/config/rag.json
/opt/dev/Nickys_AI/DevUI/config/skills.json
/opt/dev/Nickys_AI/DevUI/config/skills/<id>/SKILL.md
```

`run.sh` sources `config/.env`; `backend/app/core/config.py` also loads it.

## `.env`

Essential keys:

```bash
DATABASE_URL=postgresql://.../client_center
DEVUI_SCHEMA=devui
DOCKER_GPU_URL=http://127.0.0.1:11436
DOCKER_CPU_URL=http://127.0.0.1:11437
NAS_URL=http://10.0.0.10:11434
EMBEDDING_MODEL=nas:5001/models/qwen3-embedding:0.6b
DATA_DIR=/home/admin/.local/share/devui
AUDIT_PATH=/home/admin/.local/share/devui/logs/audit.jsonl
CONFIG_DIR=/opt/dev/Nickys_AI/DevUI/config
```

Never commit `.env`. Only env names are referenced in docs/logs.

## Model lanes

| Lane | Endpoint | Model |
|---|---|---|
| docker-gpu | `127.0.0.1:11436` | `qwen3.5:4b` |
| docker-cpu | `127.0.0.1:11437` | qwen embeddings + small models |
| nas | `10.0.0.10:11434` | `gemma4-128k:e4b-it-q4_K_M` |

Pop defaults to `num_ctx=32768`. NAS is 131072. CPU can keep 3 models. NAS keeps 2.

## Projects

`config/projects.json` maps:

```json
{
  "project_id": "devui",
  "name": "DevUI",
  "path": "/opt/dev/Nickys_AI/DevUI",
  "remote": "origin",
  "branch": "main",
  "test_commands": []
}
```

Current projects: `devui`, `beluchis`, `template`, `client-center`.

Create from the toolbar **＋** or:

```http
POST /api/projects
{ "project_id": "beluchis", "name": "Beluchis Pizza",
  "path": "/opt/dev/VibeCoding/Beluchis_pizza", "remote": "origin", "branch": "main" }
```

Paths must be existing directories. `project_id` is a lowercase slug. New chats bind to the selected project so briefs, RAG and tools use it.

## Models

`config/models.json` holds the catalog and aliases.

| Alias | Model | Lane |
|---|---|---|
| `qwen` | `qwen3.5:4b` | docker-gpu |
| `qwen-small` | `qwen3.5:2.3b` | docker-gpu |
| `gemma` | `gemma4-128k` | nas |
| `claude` | `my-claude-4.6-thinking:q8_0` | nas |
| `deepseek` | `deepseek-v4-flash:9b` | nas |
| `reasoner` | `deepseek-r1-distill-qwen:7b` | nas |
| `coder` | `qwen2.5-coder:14b` | docker-cpu |
| `nemotron` | `nemotron-3.5-bolt:e4b` | docker-cpu |
| `lfm` | `lfm2.5-thinking` | nas |
| `alice` | `alice:latest` | docker-cpu |

API: `GET /api/models`, `GET /api/models/{id-or-alias}`. The chat picker sends the resolved model tag; `delegate.ask` accepts an alias or exact tag.

### Load and configure an agent

`POST /api/agents/load` sends a warm request to the model's lane so the first turn is fast:

```http
POST /api/agents/load
{ "model_id": "gemma3-1b", "context_size": 32768, "keep_alive": "30m" }
```

`POST /api/agents/stream` accepts optional per-agent settings:

```json
{
  "model_id": "gemma3-1b",
  "prompt": "Summarise the plan",
  "context_size": 32768,
  "system_prompt": "You are a planner.",
  "skills": ["devui"]
}
```

Skills are appended to the system prompt. `GET /api/skills` lists what the configure page offers.

## UI settings

Theme and text size are browser-local, stored in `localStorage`:

| Key | Values |
|---|---|
| `devui.theme` | `opencode`, `vscode`, `light` |
| `devui.textSize` | `small`, `normal`, `large` |
| `devui.centerMode` | `tabbed`, `split`, `accordion` |
| `devui.centerExpanded` | array of open accordion panel keys |
| `devui.sidebarOpen` | boolean |
| `devui.resident` | resident model id |
| `devui.agentConfigs` | loaded agent configs |
| `devui.doc` | shared document text |
| `devui.docSplit` | split view boolean |

Themes use CSS variables in `frontend/src/styles/tokens.css`. Text size changes the body font scale.

## Profiles, allowlist, approvals

- `profiles/default.json` — tool allow-list.
- `allowlist.json` — exec patterns, no-shell, secret rules.
- `approvals.json` — approve once, deny on timeout, edit re-runs checks.

`POST /api/tools/execute` creates a gate for WRITE/EXEC/GIT_LOCAL/GIT_PUSH/DESTRUCTIVE. `POST /api/gates/{id}/approve|deny|edit` resolves it.

## RAG

`config/rag.json`:

```json
{ "chunk_chars": 1200, "overlap": 200, "top_k": 4,
  "embedding_model": "nas:5001/models/qwen3-embedding:0.6b" }
```

Index:

```bash
curl -X POST http://127.0.0.1:8200/api/rag/index \
  -H 'Content-Type: application/json' \
  -d '{"project_id":"devui","force":true}'
```

Search:

```bash
curl -X POST http://127.0.0.1:8200/api/rag/search \
  -H 'Content-Type: application/json' \
  -d '{"project_id":"devui","query":"approval gates","top_k":4}'
```

CPU embedding is slow. Index time depends on file count; use batch 8 for large indexes.

## Skills

`config/skills.json`:

```json
{ "skills": ["/opt/dev/Nickys_AI/DevUI/config/skills"] }
```

Each skill directory contains `SKILL.md`.

API: `GET /api/skills`, `GET /api/skills/{id}`, `GET /api/skills/search?q=`.
Tools: `skills.list`, `skill.read`.

## Client Center database

- Postgres: `client-center-postgres`, `127.0.0.1:5445`
- DB: `client_center`
- DevUI schema: `devui`
- CC tables: `public.jobs`, `public.requests`, `public.communications`, `public.clients`, `public.client_environments`, `public.managed_apps`

`cc_job_store` updates CC job/request state. No CC work_logs. No `insert_work_log`.

## Protected `.env` editor

Template: `/admin/config`
Beluchis: **Config** admin tab

Allowlisted keys only. Values are never returned. Every save creates `.env-backups/<name>.bak` (max 20). Rollback restores a backup and backs up current first. PayGate values reload immediately in Beluchis.

## Backups

```bash
scripts/backup-devui.sh
# -> /mnt/ssd-state/devui-backups/devui-<UTC>.sql
```

Restore test previously verified 6 `devui` tables.

## Secrets

- `config/.env` device mode 600.
- `keygit` is a GitHub PAT outside repos; mode 600.
- Never paste token into remote URLs.
- Never commit `.env-backups` or `DevDir`.
