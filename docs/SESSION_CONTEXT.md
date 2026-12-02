# Session context — 2026-12-02

This document is intended to be embedded in RAG so the local DevUI agent can be tested on the real build session.

## What was built

DevUI grew from an empty scaffold into a working local developer chat/job runner:

- FastAPI backend and React/Vite frontend
- SSE chat on native Ollama `/api/chat`
- conversations, hard delete, turn metrics
- CPU qwen embeddings
- tool registry, dispatcher, PLAN/BUILD modes, approvals, gates, audit
- path containment, secret denylist, exec allowlist, budgets
- Client Center minimal integration
- project briefs, symbol maps, job state, loop detector
- RAG index/search
- skills loader/read/search
- READ-only NAS subagent
- debug drawer, metrics, model pull, backups
- real Git status/diff/commit/push
- model catalog with 16 models and aliases (Claude, Gemma, DeepSeek, coder, Nemotron, LFM, Alice)
- landing page: continue last session, one-time project choice, Interactive/Briefing, per-model config and placement, Load warms + builds
- top menubar: Load model, PLAN/BUILD/REVIEW gates, Settings, Reset UI, Leave, Done
- named left/center/right slots with collapse, drag-resize and drag-rearrange
- Interactive: one model per panel, per-panel chat, history views (chat/conversations/files/settings), Queue/Stop/Swap/Unload, placement auto left→right→center
- Briefing: shared chat, per-model colour/role/word target/turns, Free/Reset turn modes, introductions excluded, Stop→0, shared notes
- center Document/Chat/agent panels with Tabbed, Split and Accordion view modes; shared document editor
- Settings: OpenCode Dark, VS Code Dark, Desktop Light; Small/Normal/Large text; center view; Git
- `devui.sessions` persistence and `notes/` project notes; `POST /api/agents/unload`; always roots `/mnt/ssd-state/AI_SHARE` and `~/dev/github`
- landing project creation; model runtime/text filters; shared prompt library API and skill search; ~1,100 skills and ~600 prompts exposed from the two directories
- roleplay mode: character profiles (`/api/roleplay/characters`), avatar uploads, image gallery, 10 starter bios from `mylovely-ai.net`, 8 selectable emotions, min/max words, per-character Kokoro voices (54), browser TTS fallback, single-speaker TTS, emoji-to-speech, hold-Space dictation, end-of-turn after audio

## Repos

```text
/opt/dev/Nickys_AI/
  DevUI/                 → BlackenedMisty/DevUI
  Client_Center/         → BlackenedMisty/Client_Center
  template/              → BlackenedMisty/vibe_template
  keygit                 → PAT, mode 600, never commit
  PLAN-DevUI.md

/opt/dev/VibeCoding/
  Beluchis_pizza/        → BlackenedMist/Beluchis_pizza (ahead 3, not pushed)
  chucks/
  joziIce/
```

`design-gallery` was folded into `Client_Center/public/design-gallery`.

`Nickys_AI` root is **not** a git repo.

## Infrastructure

- `docker-gpu` — `qwen3.5:4b`, 32768 context.
- `docker-cpu` — qwen embeddings + small models, 3 loaded.
- NAS — `gemma4-128k`, 2 loaded.
- Model catalog/aliases: `config/models.json`; every available model is exposed in the chat model picker and to `delegate.ask` — including `claude`, `gemma`, `deepseek`, `coder`, `nemotron`, `lfm`, `alice`.
- Postgres `client-center-postgres`, `client_center`, `devui` schema.

## RAG

- Full DevUI index: **202 chunks, 1024 dims** before the latest UI docs were added.
- Index path: `/home/admin/.local/share/devui/index/devui/`.
- Search example: “conversations and messages persistence” → `backend/app/services/conversations.py` score **0.6264**.
- This doc should be re-indexed after creation.

## Tests

- Backend: **36 passed**.
- Frontend: typecheck, test, build pass.
- Template: `next build` passes.
- Client Center: `next build` passes.
- Beluchis: `node --check` passes; live config GET returns configured PayGate keys without values.
- Backup restore: 6 `devui` tables restored into a temp DB.
- Live NAS delegate: returned `Hello`.

## Decisions

- Single user, closed LAN, no auth yet.
- No automatic push, deploy, or client send.
- Client Center is not AI-controlled.
- No CC `work_logs` for DevUI.
- `config/.env` is loaded by `run.sh`.
- Every app is a separate repo.
- Design gallery lives inside Client Center.
- Template and Beluchis have protected admin `.env` editors with backups and rollback.
- Template has delivery zones/address wizard and Facebook/Instagram poster.
- Beluchis has `DevDir/notices.json`, `DevDir/resources.json`, Contact the Developer.
- Client Center has request sync/approve/reply.
- Each panel has its own composer. Busy models queue messages; Stop clears the queue and Unload frees the lane.
- Session layout and panels persist in `devui.sessions`; the browser keeps a cache.
- Notes live in `<project>/notes/`; Interactive writes one file per model, Briefing uses `briefing.md`.
- Git commands live in **Settings → Git**; push also updates project git metadata.
- Theme, text size and center view are browser-local UI settings; session/project state is server-side.

## Test the local agent

Ask the agent questions that force retrieval:

1. “How are DevUI tool approvals implemented?”
2. “What is the difference between context.py and rag.py?”
3. “Which files handle Client Center request intake?”
4. “What does the template admin config editor allow?”
5. “Where does Beluchis store client notices and health snapshots?”
6. “What tests prove path traversal is rejected?”
7. “How does a project brief get into chat?”
8. “What is the difference between `requests` and `messages` in client APIs?”
9. “What is still not pushed?”
10. “What is the backup and restore procedure?”

Expected answer anchors:

- gates in `backend/app/services/gates.py`
- dispatcher/policy in `backend/app/tools/`
- context in `backend/app/services/context.py`
- RAG in `backend/app/services/rag.py`
- Client Center intake in `Client_Center/app/api/apps/[id]/sync/route.ts`
- template config editor in `template/backend/app/api/endpoints/config_admin.py`
- Beluchis DevDir in `Beluchis_pizza/server/devState.mjs`
- tests in `DevUI/backend/tests/`
- design gallery at `Client_Center/public/design-gallery`

## Current caveats

- No auth/security hardening yet.
- DevUI GitHub remote uses account name in URL; no token in URL.
- Client Center has 1 local commit ahead (design gallery) not pushed.
- Beluchis has 3 local commits ahead, not pushed.
- DevUI has local commits ahead, not pushed (push is owner-confirmed only).
- Tool/skill execution is not wired into agent or briefing turns; RAG is used.
- Roleplay voice is browser `speechSynthesis`; Kokoro/faster-whisper backend runtime is not built. Hold-Space STT uses browser SpeechRecognition.
- Briefing/roleplay transcript is browser-cached; session metadata is in `devui.sessions`.
- No automatic stream reattach after reload.
- RAG index is 202 chunks and predates the latest docs/UI edits; re-index before relying on it.
- Formal accessibility audit not done.
- RAG CPU indexing is slow.
- No production deploy.
