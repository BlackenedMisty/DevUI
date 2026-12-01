# Current State

DevUI Phase 1–7 complete; P8–P11 implemented/partial.

- Frontend React+TS+Vite, Geist, PLAN/BUILD/REVIEW order, Settings panel (OpenCode Dark / VS Code Dark / Desktop Light themes, Small/Normal/Large text, Tabbed/Split/Accordion center view, Git), collapsible left conversations sidebar, collapsible Agents sidebar with resident model + add/configure/load model flow, center Document/Chat/agent panels, shared document editor with split agent columns, global composer with **Send to** model selector and pinned bottom bar, streaming, stop, regenerate, edit, copy, markdown, conversations, rename, hard delete, gate panel, job panel, debug drawer.
- `POST /api/agents/load` warms a model on its lane; `/api/agents/stream` accepts `context_size`, `system_prompt` and `skills` per agent.
- Backend FastAPI `/health`, conversations, chat SSE native Ollama `/api/chat`, cancel, `/api/embed`, ollama servers/pull, system, metrics, config, CC job-store helpers.
- **P5 tool harness:** registry, dispatcher, profiles, allowlist, path containment, secret denylist, write diff, execFile-only, budgets, audit, gates, stop/resume, gate UI. 27 backend tests pass.
- **P6 Client Center:** minimal CC schema, request/job state, `/api/client/*`, `/api/developer/*`, request intake/sync/approve/reply, CC request UI.
- **P7 context:** project briefs, symbol/file maps, job-state files, loop detector, read-before-dump, brief injection, `/api/context/*`.
- **P8 RAG:** per-project vector index (`vectors.npy`, `chunks.jsonl`, `meta.json`), CPU qwen embeddings, incremental hash check, hot/cold cache, `/api/rag/index|search|status`, `rag.search`/`rag.index` tools. Full DevUI index verified: **202 chunks, 1024 dims**, search returned `backend/app/services/conversations.py` at **0.6264**.
- **P9 skills:** `config/skills.json`, `SKILL.md` loader, list/read/search, `/api/skills`, `/api/skills/{id}`, `/api/skills/search`, `skills.list`/`skill.read` tools, sample `devui` skill.
- **P10 subagents:** READ-only NAS/CPU lanes, 60-minute NAS timeout, untrusted output, `delegate.ask` tool.
- **P11:** lane status + metrics debug drawer, pull-model panel, backup script, restore test (6 tables), docs.
- Postgres `client-center-postgres`, `client_center`, `devui` schema. `config/.env` loaded by `run.sh`.
- `docker-gpu`: `qwen3.5:4b`, 32k. `docker-cpu`: 3 models + qwen embeddings. NAS: 2 models.
- No security until app protected. No `devui_writer`. No `insert_work_log`.
