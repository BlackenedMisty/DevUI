# Current State

DevUI Phase 1–6 + standalone Git. P7+ not built.

- Frontend React+TS+Vite, Geist, PLAN/BUILD, lanes, streaming, stop, regenerate, edit, copy, markdown, conversations, rename, hard delete, pending gate approval panel, client job panel, **Git panel**.
- Backend FastAPI `/health`, conversations, chat SSE native Ollama `/api/chat`, cancel, `/api/embed`, ollama servers/pull, system, config, CC job-store helpers.
- **Tool harness P5:** registry + dispatcher, PLAN/BUILD exposure, profiles, allowlist JSON, path containment, secret denylist, write diff previews, execFile-only commands, budgets, audit `args_hash`, owner gates with timeout-deny, stop/resume, gate API + UI panel.
- **Standalone Git:** `config/projects.json` project `devui`; `/api/projects`, git status/diff/commit/push; real `git push` through the harness. Current `origin` is local staging `/opt/dev/Nickys_AI/DevUI-remote.git`; replace with GitHub when ready.
- **CC integration P6 minimal:** `public.requests.state`, `public.jobs`, `public.client_environments`, communications fields, `cc_job_store` get/start/plan/push/retry/cancel, `/api/client/*`, `/api/developer/requests|replies|status`. No CC app. No CC work_logs.
- Gate tests: 16 backend tests pass, covering traversal/absolute/symlink, A/B isolation, secret denial, PLAN write denial, approval timeout, stop, Gate E refusal, untrusted wrapping, exec allowlist, audit, budget, approved write, CC start/plan/refused transition.
- Postgres same `client-center-postgres`, `client_center`, `devui` schema. Alembic `0001_devui`. `config/.env` loaded by `run.sh`. CC minimal SQL in `scripts/migrate-client-center-minimal.sql`.
- `docker-gpu`: `qwen3.5:4b`, 32k default (64k loads but only 866 MiB free).
- `docker-cpu`: `OLLAMA_MAX_LOADED_MODELS=3`; qwen embeddings + small models; `nas` host entry added.
- NAS: `gemma4-128k`; `OLLAMA_MAX_LOADED_MODELS=2`; two models loaded simultaneously verified.
- No security until app protected. No `insert_work_log`.
- Verified: frontend typecheck/test/build; backend 16 tests; `/health` all lanes + DB; GPU/NAS streaming; CPU embeddings 1024-dim; 3 CPU models loaded; gate create/approve write via API; CC start→planning→in_progress→building; developer reply; real git status/diff/push via `/api/projects/devui/git/*`.
