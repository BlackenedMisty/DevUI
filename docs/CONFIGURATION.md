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
/opt/dev/Nickys_AI/DevUI/config/models.json
/opt/dev/Nickys_AI/DevUI/config/skills/<id>/SKILL.md
/opt/dev/Nickys_AI/DevUI/config/roleplay_characters.json   ignored user data
/opt/dev/Nickys_AI/DevUI/config/roleplay_media/            ignored uploads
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

Create from the landing **＋ New project** or:

```http
POST /api/projects
{ "name": "Beluchis Pizza",
  "path": "/opt/dev/VibeCoding/Beluchis_pizza", "remote": "origin", "branch": "main" }
```

`project_id` is **optional**. When omitted, the server generates a unique lowercase slug from `name` (e.g. `Beluchis Pizza` → `beluchis-pizza`), adding `-2`, `-3` on collisions. You can still pass an explicit id:

```json
{ "project_id": "beluchis", "name": "Beluchis Pizza", "path": "..." }
```

Paths must be existing directories. Explicit ids must match `[a-z0-9][a-z0-9-]{1,60}` and must not already exist. New chats bind to the selected project so briefs, RAG and tools use it.

## Roleplay

`config/roleplay_characters.json` stores character profiles. The API:

```http
GET /api/roleplay/characters
PUT /api/roleplay/characters   { "characters": [...] }
GET /api/avatars
GET /api/avatars/{name}
```

Character fields: `id, name, handle, role, bio, personality, systemPrompt, startPrompt, concept, archetype, vibe, traits, dialogue, tips, genre, pronouns, dynamic, model, lane, avatar, voice, kokoroVoice, gallery, emotions, color, minWords, maxWords, turns`.

- `id` is a lowercase slug; the server generates one from `name` when omitted and de-duplicates with `-2`, `-3`.
- `minWords`/`maxWords` bound the prompt and the spoken text. Max also sets the TTS safety timeout.
- `gallery` is a list of uploaded image names; files live in `config/roleplay_media/gallery/<character_id>/`.
- `emotions` is an 8-item list (`affection`, `playfulness`, `boldness`, `dominance`, `shyness`, `empathy`, `jealousy`, `calmness`). Each has `enabled` and `intensity` 0–100. Only enabled emotions enter the prompt.
- Avatars: built-in `backend/app/avatars/` plus uploads in `config/roleplay_media/avatars/`. Upload endpoints are `POST /api/avatars` and `POST /api/roleplay/characters/{id}/gallery`; body is base64 `{data, filename}`. Max 8 MB.
- Starter profiles from `mylovely-ai.net` are bundled at `backend/app/data/roleplay_starters.json`; `GET /api/roleplay/starters`.
- No NSFW seed characters are shipped. Fixed roleplay boundaries (adults, consent, fade-to-black, respect stop, never write the user’s actions) are app-owned.
- Voice: **Kokoro CPU/GPU TTS** through `/api/tts` (54 voices) with browser `speechSynthesis` fallback. One character at a time. Emoji are spoken as names.
- Kokoro model files: `/mnt/fast-ssd-models/cache/kokoro/kokoro-v1.0.onnx` and `voices-v1.0.bin`. Override with `KOKORO_MODEL`/`KOKORO_VOICES`.
- Device selection: `KOKORO_DEVICE=auto|gpu|cpu`, default `auto`. `run.sh` adds the venv CUDA library paths to `LD_LIBRARY_PATH`. On failure it falls back to CPU and reports the reason at `GET /api/tts/status`.
- **Settings → Voice test** has a text box, 54 Kokoro voices, speed and Play/Stop.
- Each character has a Kokoro voice selector in the editor and directly in the roleplay room; changes save to the character file.
- Hold-Space STT uses the browser SpeechRecognition API; transcript goes to the composer and is never auto-sent.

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
{ "model_id": "gemma4-128k", "context_size": 32768, "keep_alive": "30m" }
```

`POST /api/agents/stream` accepts optional per-agent settings:

```json
{
  "model_id": "gemma4-128k",
  "prompt": "Summarise the plan",
  "context_size": 32768,
  "system_prompt": "You are a planner.",
  "skills": ["devui"]
}
```

Skills are appended to the system prompt. `GET /api/skills` lists what the configure page offers; `GET /api/prompts` lists prompt/command files.

`POST /api/agents/unload` releases a model from its lane:

```json
{ "model_id": "gemma4-128k" }
```

`GET /api/agents/{job_id}/stream` reattaches to a running/completed agent job.

## Sessions

`devui.sessions` is created lazily. It stores:

- `project_id`, `mode` (`interactive`/`briefing`/`roleplay`), `status` (`active`/`left`/`completed`)
- `layout` (left/right widths and open state, queue mode)
- `panels` (per-panel model config + recent messages)
- `per_model` (landing/briefing model configs)
- `stage`, `notes_path`, `last_used_at`, `left_at`, `completed_at`

Routes:

```http
GET    /api/sessions/last
GET    /api/sessions/{id}
POST   /api/sessions
PATCH  /api/sessions/{id}
POST   /api/sessions/{id}/leave
POST   /api/sessions/{id}/done
POST   /api/sessions/{id}/heartbeat
```

`leave` marks `left` and keeps the session resumable. `done` marks `completed` and calls `POST /api/client/notify-done`, which records a `public.communications` row when the project path matches a `public.clients.project_path`.

## Notes and project files

```http
GET    /api/projects/{id}/notes
GET    /api/projects/{id}/notes/{name}
PUT    /api/projects/{id}/notes/{name}     { "content": "..." }
DELETE /api/projects/{id}/notes/{name}
GET    /api/projects/{id}/files?q=
GET    /api/projects/{id}/file?path=
```

Notes are written to `<project>/notes/`. Interactive mode auto-writes one file per model (e.g. `gemma-3-1b.md`); Briefing uses `briefing.md`.

## Always-available roots

`ALWAYS_READ_DIRS` defaults to:

```text
/mnt/ssd-state/AI_SHARE,~/dev/github
```

Existing directories are merged into the tool `extra_roots` and skill roots, so shared prompts/skills/agents/tools are always available.

## UI settings

Theme and text size are browser-local, stored in `localStorage`:

| Key | Values |
|---|---|
| `devui.theme` | `opencode`, `vscode`, `light` |
| `devui.textSize` | `small`, `normal`, `large` |
| `devui.centerMode` | `tabbed`, `split`, `accordion` |
| `devui.centerExpanded` | array of open accordion panel keys |
| `devui.centerActive` | active center key |
| `devui.layout` | left/right widths, open state, turn mode (`free`/`round`/`reset`) |
| `devui.resident` | resident chat model id |
| `devui.doc` | shared document text |
| `devui.docSplit` | document split view boolean |
| `devui.briefing.<sessionId>` | briefing chat transcript |
| `devui.lastProject` | last selected project id |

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

Skill roots are recursive and include the configured roots plus any existing:
`<always>/skills`, `<always>/agent-skills/skills`, and `<always>/plugins/*/skills`. Duplicate ids are collapsed; the list is cached for 60 seconds. On this machine that exposes ~1,100 skills.

## Prompts

`GET /api/prompts?q=&limit=`, `GET /api/prompts/{id}` expose prompt/command files from the shared roots:

- `<always>/prompts`
- `<always>/commands`
- `<always>/agent-skills/prompts`
- `<always>/agent-skills/commands`
- `<always>/.claude/commands`, `<always>/.gemini/commands`

Supported: `.md`, `.toml`, `.txt`, `.yaml`, `.yml`, `.json`. On this machine that exposes ~600 prompts/commands. The model config page can search them and fill the system prompt with one click.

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
