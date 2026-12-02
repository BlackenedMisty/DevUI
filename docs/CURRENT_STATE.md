# Current State

DevUI Phase 1–7 complete; P8–P11 implemented/partial; **P12 UI redesign built**.

- Frontend React+TS+Vite, Geist. **Landing page** (continue last session, one-time project choice, Interactive/Briefing, per-model config and placement, Load warms + builds), **top menu bar** (Load model, PLAN/BUILD/REVIEW gates, Settings, Reset UI, Leave, Done), **named left/center/right slots** (collapsible, drag-resizable, drag-rearrange), **Interactive** (one model per panel, per-panel chat/composer, history views for chat/conversations/files/settings, Stop/Queue/Swap/Unload), **Briefing** (shared chat, per-model colour/role/word target/turns, Free/Reset turn modes, introductions excluded, Stop→0, notes), center Document/Chat/agent panels with Tabbed/Split/Accordion, settings themes/text, shared document, gate/job/debug panels.
- `POST /api/agents/load` warms and `/api/agents/unload` releases a model; `/api/agents/{id}/stream` reattaches; `/api/agents/stream` accepts `context_size`, `system_prompt` and `skills`.
- `devui.sessions` (lazy table) stores project, mode, status, layout, panels, per-model config, stage, notes path and timestamps. `GET /api/sessions/last`, `POST/PATCH /api/sessions`, `/leave`, `/done`, `/heartbeat`.
- Project notes in `<project>/notes/`; `GET/PUT/DELETE /api/projects/{id}/notes`; project files at `/api/projects/{id}/files` and `/file`. Notes/per-model transcripts auto-save.
- `POST /api/client/notify-done` records a completed session as a Client Center communication when the project path maps to a client.
- Always-available read roots: `/mnt/ssd-state/AI_SHARE` and `~/dev/github` for skills/agents/tools.
- Landing **＋ New project** creates a project; `project_id` is optional and auto-slugged when omitted. Model picker filters by runtime (`docker-gpu`/`docker-cpu`/`nas`) and text search. Config page searches ~1,100 skills and ~600 prompt/command files; using a prompt fills the system prompt.
- **Roleplay mode** shares the Briefing room with per-character profiles: avatar, image gallery, role/bio, personality matrix, system prompt, greeting, **8 selectable emotions/feelings**, voice, colour, min/max words and turns. Characters are stored in `config/roleplay_characters.json`; uploads are in `config/roleplay_media/`; avatars and gallery have upload APIs. Starter profiles from `mylovely-ai.net` are bundled at `/api/roleplay/starters`.
- **Emotions:** affection, playfulness, boldness, dominance, shyness, empathy, jealousy, calmness. Each can be enabled/disabled and has a 0–100 intensity. Only enabled emotions enter the prompt.
- **Word bounds:** each model/character has **min words** and **max words**. The prompt states the range, the reply is capped at max, and max also caps spoken text so a turn cannot run for minutes.
- **Voice:** per-character Kokoro CPU/GPU TTS (54 voices) through `/api/tts`; voice is selectable in the room, with browser `speechSynthesis` fallback. `KOKORO_DEVICE=auto` chooses GPU when available and falls back to CPU. Single-speaker queue; AI turn ends after audio ends. Emoji are spoken as names (`❤️` → “red heart”). **Turn mode** in the room: Free (one round), Round robin (keep taking turns), Reset (message resets turns). **Hold Space** records through browser SpeechRecognition, inserts the transcript into the composer, and never auto-sends.
- **Audio limits:** voice can be toggled off; Stop cancels upstream, clears the speech queue and stops audio. Speech is half-duplex with recording; no overlap.
- Backend FastAPI `/health`, conversations, chat SSE native Ollama `/api/chat`, cancel, `/api/embed`, ollama servers/pull, system, metrics, config, CC job-store helpers.
- **P5 tool harness:** registry, dispatcher, profiles, allowlist, path containment, secret denylist, write diff, execFile-only, budgets, audit, gates, stop/resume, gate UI. 36 backend tests pass.
- **P6 Client Center:** minimal CC schema, request/job state, `/api/client/*`, `/api/developer/*`, request intake/sync/approve/reply, CC request UI.
- **P7 context:** project briefs, symbol/file maps, job-state files, loop detector, read-before-dump, brief injection, `/api/context/*`.
- **P8 RAG:** per-project vector index (`vectors.npy`, `chunks.jsonl`, `meta.json`), CPU qwen embeddings, incremental hash check, hot/cold cache, `/api/rag/index|search|status`, `rag.search`/`rag.index` tools. Full DevUI index verified: **202 chunks, 1024 dims**, search returned `backend/app/services/conversations.py` at **0.6264**.
- **P9 skills:** `config/skills.json`, `SKILL.md` loader, list/read/search, `/api/skills`, `/api/skills/{id}`, `/api/skills/search`, `skills.list`/`skill.read` tools, sample `devui` skill.
- **P10 subagents:** READ-only NAS/CPU lanes, 60-minute NAS timeout, untrusted output, `delegate.ask` tool.
- **P11:** lane status + metrics debug drawer, pull-model panel, backup script, restore test (6 tables), docs.
- Postgres `client-center-postgres`, `client_center`, `devui` schema. `config/.env` loaded by `run.sh`.
- `docker-gpu`: `qwen3.5:4b`, 32k. `docker-cpu`: 3 models + qwen embeddings. NAS: 2 models.
- No security until app protected. No `devui_writer`. No `insert_work_log`.

## Known limitations

- Agent/briefing turns pass tools and skills as instructions/config; **tool execution is not wired yet**. RAG retrieval is used.
- Roleplay voice uses Kokoro TTS via `/api/tts` (54 voices), GPU preferred with CPU fallback, and browser `speechSynthesis` as the last fallback. Settings → Voice test shows the active device. Hold-Space STT uses browser SpeechRecognition; no backend STT yet.
- Briefing/roleplay transcript lives in `localStorage` while session metadata is in `devui.sessions`.
- No automatic stream reattach after a page reload; resume restores the room, not an in-flight turn.
- **Done** records a CC communication only when the project path maps to a `public.clients.project_path`.
- Drag/resize and slot rearrangement have had light manual testing, not an automated suite.
- The `devui` RAG index is **202 chunks** and predates the latest docs/UI edits; re-index before relying on it for recent files.
