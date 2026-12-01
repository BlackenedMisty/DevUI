# Agent guide

You are working on DevUI, a single-user local developer chat/job runner.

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

Current expected: **24 backend tests pass**.

## Key services

| Concern | File |
|---|---|
| FastAPI app | `backend/app/main.py` |
| Config | `backend/app/core/config.py` |
| DB | `backend/app/db.py` |
| Chat/SSE | `backend/app/api/chat.py` |
| Conversations | `backend/app/services/conversations.py` |
| Tool registry | `backend/app/tools/registry.py` |
| Tool dispatch | `backend/app/tools/dispatcher.py` |
| Path/secret policy | `backend/app/tools/policy.py` |
| Approvals | `backend/app/services/gates.py` |
| Context | `backend/app/services/context.py` |
| RAG | `backend/app/services/rag.py` |
| Skills | `backend/app/services/skills.py` |
| Subagents | `backend/app/services/subagents.py` |
| Client Center writer | `backend/app/services/cc_job_store.py` |
| Git API | `backend/app/api/git.py` |

## Context and RAG

- Project briefs: `~/.local/share/devui/briefs/<project_id>.md`
- Symbol maps: `~/.local/share/devui/maps/<project_id>.json`
- Job state: `~/.local/share/devui/jobs/<job_id>.json`
- RAG index: `~/.local/share/devui/index/<project_id>/`
- `rag.search` / `rag.index` tools.
- Brief is injected into chat when the conversation has a `project_id`.

## Debugging

- `GET /health`, `/api/system`, `/api/metrics`
- `/api/gates?status=pending`
- `/api/rag/status?project_id=devui`
- `/api/skills`
- `audit.jsonl`

## Do not assume

- The frontend and API are served from 8200 in production mode.
- Vite dev is 5200; it proxies `/api` and `/health` to 8200.
- `run.sh` loads `config/.env`; direct uvicorn does not unless env is exported.
- The CC database is `client_center`; DevUI tables live in schema `devui`.
- `public.jobs`, `public.requests`, `public.communications` are CC tables.

## Useful endpoints

```text
GET  /health
GET  /api/system
GET  /api/metrics
GET  /api/projects
GET  /api/ollama/servers
POST /api/chat/stream
POST /api/embed
GET  /api/context/{project}/brief
GET  /api/context/{project}/map
GET  /api/skills
GET  /api/rag/status?project_id=...
POST /api/rag/index
POST /api/rag/search
GET  /api/client/requests
GET  /api/developer/status
```
