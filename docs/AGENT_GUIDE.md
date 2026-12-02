# Agent guide

You are working on DevUI, a single-user local developer chat and job runner.

## Read first

1. `docs/CURRENT_STATE.md`
2. `docs/CONFIGURATION.md`
3. `docs/SESSION_CONTEXT.md`
4. `/opt/dev/Nickys_AI/PLAN-DevUI.md`
5. This file

## Layout

```text
/opt/dev/Nickys_AI/
  DevUI/                 this app, own repo
  Client_Center/         Client Center app, own repo
  template/              reusable project template, own repo
  vibe-coding-fullstack-template.zip
  DevUI-remote.git       old local staging remote
  keygit                 GitHub PAT (mode 600, never commit)
  PLAN-DevUI.md

/opt/dev/VibeCoding/     client projects base
  Beluchis_pizza/        live production app, own repo
  chucks/
  joziIce/
```

`Nickys_AI` is **not** a repo. Repos are separate. No nested repos.

## Rules

- Do not commit `config/.env`, `backend/.env`, `.env-backups/`, `DevDir/`, `node_modules`, `.venv`, `dist`, `.next`.
- Do not print secrets.
- Do not push unless the owner explicitly asks.
- Do not deploy.
- Do not write to a client server.
- Do not remove keys from `.env`; only the protected allowlisted editor does updates.
- Use `execFile`/subprocess argv arrays; no shell.
- Keep changes inside the selected project root.
- Use owner approval gates for writes, exec, git-local, push and destructive actions.
- Keep the single-user, closed-LAN assumptions: no auth yet, do not expose ports.

## Tests

Backend:

```bash
cd backend
.venv/bin/pytest -q
```

Frontend:

```bash
cd frontend
npm run typecheck
npm test
npm run build
```

Current expected: **36 backend tests pass**; frontend typecheck, test and build pass.

## Key services

| Concern | File |
|---|---|
| FastAPI app | `backend/app/main.py` |
| Config | `backend/app/core/config.py` |
| DB | `backend/app/db.py` |
| Chat/SSE | `backend/app/api/chat.py` |
| Conversations | `backend/app/services/conversations.py` |
| Agent jobs/stream | `backend/app/api/agents.py`, `backend/app/services/agent_jobs.py` |
| Sessions | `backend/app/api/sessions.py`, `backend/app/services/sessions.py` |
| Project notes | `backend/app/services/notes.py` |
| Prompts | `backend/app/api/prompts.py`, `backend/app/services/prompts.py` |
| Roleplay characters + avatars | `backend/app/api/roleplay.py`, `backend/app/services/roleplay.py` |
| Kokoro TTS | `backend/app/api/tts.py`, `backend/app/services/tts.py` |
| Skills | `backend/app/api/skills.py`, `backend/app/services/skills.py` |
| Model catalog | `backend/app/api/models.py`, `backend/app/services/models.py` |
| Tool registry | `backend/app/tools/registry.py` |
| Tool dispatch | `backend/app/tools/dispatcher.py` |
| Path/secret policy | `backend/app/tools/policy.py` |
| Approvals | `backend/app/services/gates.py` |
| Context | `backend/app/services/context.py` |
| RAG | `backend/app/services/rag.py` |
| Subagents | `backend/app/services/subagents.py` |
| Client Center writer | `backend/app/services/cc_job_store.py` |
| Git API / projects | `backend/app/api/git.py` |

## Frontend shape

Single React/TS/Vite app in `frontend/src`.

| Concern | File |
|---|---|
| Shell, sessions, slots, modes | `frontend/src/App.tsx` |
| Landing page | `frontend/src/components/LandingPage.tsx` |
| Model picker/config | `frontend/src/components/ModelConfigPanel.tsx` |
| Panel chat, queue, stop | `frontend/src/components/AgentPanel.tsx` |
| Briefing room | `frontend/src/components/BriefingRoom.tsx` |
| Character manager | `frontend/src/components/CharacterManagerPanel.tsx` |
| Roleplay rules + emoji speech | `frontend/src/lib/roleplayRules.ts` |
| Single-speaker TTS queue | `frontend/src/lib/audio.ts` |
| Notes / files / history | `frontend/src/components/*Panel.tsx` |
| API client | `frontend/src/lib/api.ts` |
| Types | `frontend/src/lib/types.ts` |
| Styles/tokens | `frontend/src/styles/app.css`, `tokens.css` |

Key UI behaviour:

- The **landing page** is the only place a project is chosen. The project locks until **Leave** or **Done**.
- Two room modes: **Interactive** (one model per panel) and **Briefing** (shared chat, per-model roles/colours/turns).
- **Roleplay** is a third shared room: character profiles, avatar/gallery uploads, personality matrix, 8 selectable emotions, min/max words, per-character Kokoro voice, single-speaker TTS and hold-Space STT.
- Slots are named left/center/right; collapsible, drag-resizable, drag-rearrangeable.
- Panels have their own composer; busy panels queue; **Stop** clears the queue; **× Unload** frees the lane.
- Session layout/config is persisted in `devui.sessions`; theme, text size, center view and the Briefing transcript are browser-local.

## Context and RAG

- Project briefs: `~/.local/share/devui/briefs/<project_id>.md`
- Symbol maps: `~/.local/share/devui/maps/<project_id>.json`
- Job state: `~/.local/share/devui/jobs/<job_id>.json`
- RAG index: `~/.local/share/devui/index/<project_id>/`
- `rag.search` / `rag.index` tools.
- Brief is injected into chat when the conversation has a `project_id`.
- RAG is used; tool/skill text is passed as context/config. **Tool execution is not yet wired into agent or briefing turns** — do not claim it is.

## Sessions, notes and prompts

- `devui.sessions` is created lazily and stores project, mode, status, layout, panels, per-model config, stage, notes path and timestamps.
- Project notes live in `<project>/notes/`. Interactive writes one file per model; Briefing uses `briefing.md`.
- Prompt/command files are discovered from the shared roots and exposed through `/api/prompts`.
- Shared skill roots are recursive and cached for 60 seconds.

## Debugging

- `GET /health`, `/api/system`, `/api/metrics`
- `/api/gates?status=pending`
- `/api/rag/status?project_id=devui`
- `/api/skills`, `/api/prompts`
- `/api/sessions/last`
- `audit.jsonl`

## Do not assume

- The frontend and API are served from 8200 in production mode.
- Vite dev is 5200; it proxies `/api` and `/health` to 8200.
- `run.sh` loads `config/.env`; direct uvicorn does not unless env is exported.
- The CC database is `client_center`; DevUI tables live in schema `devui`.
- `public.jobs`, `public.requests`, `public.communications` are CC tables.
- `project_id` is a string key, not a database serial. It is optional on `POST /api/projects` and auto-slugged from `name`.

## Useful endpoints

```text
GET  /health
GET  /api/system
GET  /api/metrics
GET  /api/projects
POST /api/projects
GET  /api/projects/{id}/notes
PUT  /api/projects/{id}/notes/{name}
GET  /api/projects/{id}/files
GET  /api/models
GET  /api/models/status
GET  /api/ollama/servers
POST /api/chat/stream
POST /api/agents/load
POST /api/agents/unload
POST /api/agents/stream
GET  /api/agents/{job_id}/stream
POST /api/embed
GET  /api/context/{project}/brief
GET  /api/context/{project}/map
GET  /api/skills
GET  /api/skills/search?q=
GET  /api/prompts?q=
GET  /api/prompts/{id}
GET  /api/roleplay/characters
PUT  /api/roleplay/characters
GET  /api/roleplay/starters
GET  /api/roleplay/characters/{id}/gallery
POST /api/roleplay/characters/{id}/gallery
GET  /api/avatars
POST /api/avatars
GET  /api/avatars/{name}
GET  /api/tts/voices
GET  /api/tts/status
POST /api/tts
GET  /api/sessions/last
POST /api/sessions
PATCH /api/sessions/{id}
POST /api/sessions/{id}/leave
POST /api/sessions/{id}/done
GET  /api/rag/status?project_id=...
POST /api/rag/index
POST /api/rag/search
GET  /api/client/requests
POST /api/client/notify-done
GET  /api/developer/status
```
