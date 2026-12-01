# Current State

DevUI Phase 1–7. P8+ not built.

- Frontend React+TS+Vite, Geist, PLAN/BUILD, lanes, streaming, stop, regenerate, edit, copy, markdown, conversations, rename, hard delete, pending gate approval panel, client job panel, **Git panel**.
- Backend FastAPI `/health`, conversations, chat SSE native Ollama `/api/chat`, cancel, `/api/embed`, ollama servers/pull, system, config, CC job-store helpers.
- **Tool harness P5:** registry + dispatcher, PLAN/BUILD exposure, profiles, allowlist JSON, path containment, secret denylist, write diff previews, execFile-only commands, budgets, audit `args_hash`, owner gates with timeout-deny, stop/resume, gate API + UI panel.
- **Standalone Git:** `config/projects.json` projects `devui`, `beluchis`, `template`, `client-center`; `/api/projects`, git status/diff/commit/push; real `git push` through the harness. `devui` origin is local staging; replace with GitHub when ready.
- **CC integration P6:** `public.requests.state`, `public.jobs`, `public.client_environments`, communications fields, `cc_job_store`, `/api/client/*`, `/api/developer/*`, Client Center request intake/sync/approve/reply UI.
- **Context control P7:** project briefs, symbol/file maps, per-job state, loop detector, read-before-dump ranges, brief injection into chat, `/api/context/*`, `/api/jobs/{id}/state`.
- Gate tests: 20 backend tests pass, including context, loop detector, read-before-dump.
- Postgres same `client-center-postgres`, `client_center`, `devui` schema. Alembic `0001_devui`. `config/.env` loaded by `run.sh`.
- `docker-gpu`: `qwen3.5:4b`, 32k default.
- `docker-cpu`: `OLLAMA_MAX_LOADED_MODELS=3`; qwen embeddings + small models.
- NAS: `gemma4-128k`; `OLLAMA_MAX_LOADED_MODELS=2`; two models loaded simultaneously verified.
- No security until app protected. No `devui_writer`. No `insert_work_log`.
- Verified: frontend typecheck/test/build; backend 20 tests; `/health` all lanes + DB; GPU/NAS streaming; CPU embeddings; 3 CPU models; CC E2E sync/approve/reply.
