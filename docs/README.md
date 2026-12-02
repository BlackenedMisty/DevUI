# DevUI documentation

Start here:

- [User guide](USER_GUIDE.md) — how to run and use the app: landing page, Interactive and Briefing rooms, slots, queues, notes and settings.
- [Agent guide](AGENT_GUIDE.md) — repo rules, tests, paths, services, endpoints and guardrails.
- [Configuration](CONFIGURATION.md) — `.env`, projects, model lanes, sessions, notes, prompts, DB, gates and backups.
- [Skills and prompts](SKILLS.md) — shared skill/prompt discovery, formats and APIs.
- [Session context](SESSION_CONTEXT.md) — this build session, current state and test prompts.
- [Current state](CURRENT_STATE.md) — phase/status snapshot.

## What the app does

DevUI is a single-user local developer chat and job runner.

- **Landing page** — continue the last session or start a new one. Pick the project once (or create it with **＋ New project**), choose **Interactive** or **Briefing**, add models, then **Load project**.
- **Interactive** — one model per named left/center/right panel. Each panel has its own chat, history, composer, queue, Stop, Swap and Unload.
- **Briefing** — models share one chat with per-model roles, colours, turn counts and word targets.
- **Roleplay** — Briefing with character profiles: avatar uploads, image gallery, personality matrix, 8 selectable emotions, per-character Kokoro voice selectable in the room, min/max words, GPU/CPU TTS, single-speaker queue, Free/Round robin/Reset turn modes, in-room Manage characters, and hold-Space dictation. **Settings → Voice test** plays any text with any of the 54 Kokoro voices.
- **Sessions** — layout, panels and per-model config persist in `devui.sessions`. **Leave** keeps a session resumable; **Done** completes it and notifies the linked Client Center client when one exists.
- **Notes** — saved in `<project>/notes/`; one file per model in Interactive, `briefing.md` in Briefing.
- **Prompts and skills** — search shared libraries from the model config page; using a prompt fills the system prompt.
- **Jobs and gates** — Client Center requests, PLAN/BUILD/REVIEW modes, approvals, RAG, context and Git.

## Quick start

```bash
cd /opt/dev/Nickys_AI/DevUI
./run.sh
# http://127.0.0.1:8200
```

Development frontend:

```bash
./run.sh --dev
# http://127.0.0.1:5200
```

Health:

```bash
curl http://127.0.0.1:8200/health
```

Tests:

```bash
cd backend && .venv/bin/pytest -q          # 36 passed
cd frontend && npm run typecheck && npm test && npm run build
```
