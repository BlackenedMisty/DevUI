# DevUI user guide

## Start and stop

From `/opt/dev/Nickys_AI/DevUI`:

```bash
./run.sh                 # build if needed, serve on 8200
./run.sh --dev           # Vite dev server on 5200 + API on 8200
```

`run.sh` loads `config/.env` automatically.

Stop with Ctrl+C. `scripts/stop.sh` stops the API only.

Infrastructure scripts:

```bash
scripts/start-postgres.sh
scripts/start-ollama-gpu.sh
scripts/start-ollama-cpu.sh
```

## Landing page

The app opens on the landing page:

1. **Continue last session?** appears when the server has an active or left session. It shows the project, mode, models and whether they are still loaded.
   - **Resume** restores the room; tick **Re-warm** first if models are no longer loaded.
2. **New session**:
   - **Project** — chosen once and locked until **Leave** or **Done**. **＋ New project** creates one from name, path, remote and branch. The project id is optional; leave it blank and the server generates a unique slug from the name.
   - **Mode** — **Interactive** or **Briefing**.
   - **Models** — **＋ Add model** for each model. Set its context, role, skills, tools, reply length and placement.
   - **Load project** warms every chosen model on its lane and builds the room.

The project is only selected here. To change projects, press **Leave** or **Done** and return to the landing page.

## Top menu bar

- **Load model** — add another model to the current room.
- **PLAN / BUILD / REVIEW** — owner-only gate mode for the resident chat.
- **Settings** — theme, text size, center layout and Git.
- **Reset UI** — restores default widths, center layout and panel state.
- **Leave** — save the session, stop the room, return to landing. It can be resumed.
- **Done** — save, mark the session completed, notify the linked Client Center client (if one exists), return to landing.

## Interactive mode

- One model per panel. Models never share a panel.
- The **left** and **right** slots are slidable: collapse, drag-resize, or drag a panel header to another slot.
- **Default placement**: first model → left, second → right, then center. If a requested slot is occupied or its chat is running, the next free slot is used.
- **Center** follows the layout chosen in **Settings → Center view**: Tabbed, Split, or Accordion.
- Panel header controls:
  - **View** selector: **Chat**, **Conversations**, **Project files**, **Model settings**.
  - **Stop** — cancel the current thought and clear queued messages.
  - **Swap** — load a different model in that slot.
  - **×** — unload the model from its lane and close the panel.
- Conversations live in the left slot when no model is placed there.

## Briefing mode

- Models share one chat room and interact.
- **Left panel** — per-model status, turn count, **∞** for unlimited, and **Start / Stop**.
- **Center** — the shared briefing chat. Send the first message or topic.
- **Right panel** — shared notes, saved to `notes/briefing.md` in the project. **Append transcript** copies the chat into the notes.
- Each model config has a role/system prompt, **min/max words**, **turns**, **colour** (text or name), skills and tools.
- **Introductions do not count as turns.**
- **Turn mode**:
  - **Free** — one round, then your turn.
  - **Round robin** — characters keep taking turns until Stop or their turn counts run out.
  - **Reset** — keep going; your message resets the turn counts.
  - In the room, the **Turn mode** selector can change this without returning to the landing page.
- **Stop** sets every turn count to 0 and waits for you. Sending a message resets the turns.
- Notes auto-save to the project; **Save now** forces a write.

## Roleplay mode

Roleplay is Briefing with character profiles.

- **Characters** are chosen on the landing page from the shared library, or created with **Manage characters**. The room also has a **Manage characters** button for quick edits.
- Each profile has: name, handle, role, bio, personality, system/world prompt, greeting, **per-character Kokoro voice** (also selectable in the room), **personality matrix** (concept, archetype, vibe, traits, dialogue, tips, genre, pronouns, dynamic), **avatar upload**, **image gallery**, voice, colour, model, **min words**, **max words** and turns.
- **Starter profiles:** **Load starter profiles** pulls 10 bios from `mylovely-ai.net`; pick one, choose a model, then save.
- **Emotions & feelings:** eight selectable emotions (affection, playfulness, boldness, dominance, shyness, empathy, jealousy, calmness), each with a 0–100 intensity. Disabled emotions are not written into the prompt.
- The room uses the same shared chat and turn loop as Briefing. Messages show the character avatar and colour.
- **Min/max words** are enforced in the prompt; max also caps the spoken text and TTS safety timeout, so one turn cannot run for minutes.
- **Voice on** uses per-character **Kokoro voices** (54 available) through the backend, with browser TTS fallback. One global speaker queue: only one character speaks at a time, and the AI turn finishes only when the audio ends (or is skipped/errors). **Stop** cancels speech.
- **Voice test:** **Settings → Voice test** lets you type text, choose a Kokoro voice, set speed, and play it immediately. It shows whether the engine is running on GPU or CPU.
- **Avatar/gallery:** upload an avatar per character and any number of gallery images from the character editor. Uploads stay on this machine under `config/roleplay_media/`.
- Emoji are spoken as names (`❤️` → “red heart”).
- **Hold Space to talk** records with the browser SpeechRecognition API; release to stop, then edit the transcript in the composer and press **Send**. It never auto-sends, and recording is blocked while a character is speaking.
- Character notes use `notes/roleplay.md`.

## Adding a model

1. Press **＋ Load model**.
2. Pick a model. Filter by **runtime** (`docker-gpu`, `docker-cpu`, `nas`) or search by name, role or lane, then **Use**.
3. Configure:
   - **Context size** — defaults to the model's `num_ctx`.
   - **System prompt / role**.
   - **Placement** (Interactive): Auto, Left, Right, Center, or All slots.
   - **Turn count** (Briefing): blank = unlimited.
   - **Min words / max words** — bounds the reply; max also caps spoken text.
   - **Text colour** (Briefing) and **colour target** — text (default) or name.
   - **Prompts** — search the shared prompt/command library and **use** one to fill the system prompt.
   - **Skills** — search the shared skill library (AI_SHARE, `~/dev/github/agent-skills/plugins`). Select any number.
   - **Tools** — RAG knowledge, project files, web browser, git status.
4. **Load** warms the model on its lane (`POST /api/agents/load`).

Occupied or running slots are skipped and the model goes to the next free slot.

## Chat, queue, stop and unload

- Each panel has its own composer.
- If the model is busy, **Queue** stores your message and sends it when the model is free.
- **Stop** interrupts the current thought, clears the queue, and waits for you.
- **× Unload** frees the model from the lane so another model can take the slot.
- The resident **Chat** panel has its own model selector and uses the top-bar gate mode.

## Shared document

The center **Document** panel is a single-project scratchpad:

- Write plans, questions and decisions in the editor.
- **Split agents** shows loaded agents either side of the document.
- **Append to doc** pulls an agent's answer into the document.
- **Copy** copies the doc; **To composer** loads it into the resident chat composer.
- **Start build** switches to `BUILD` and puts the document into the resident chat composer.

The document is saved in the browser.

## Notes

- Notes live in the selected project on the server, under `notes/`.
- **Interactive**: each model auto-writes its own file, e.g. `notes/gemma-3-1b.md`.
- **Briefing**: one shared `notes/briefing.md` that you can edit, append to, or replace.
- On a commit/push the notes travel with the project. On push, project metadata (last commit, branch, remote, push time) is updated in `config/projects.json`.

## Settings

- **Theme** — OpenCode Dark, VS Code Dark, Desktop Light.
- **Text size** — Small (18px), Normal (20px), Large (22px).
- **Center view** — **Tabbed**, **Split**, or **Accordion** for the center area.
- **Git** — project selector, status, diff, commit, push.

Theme, text size and center layout are saved in the browser. The chat pane scrolls; composers stay pinned.

## Approvals

- WRITE shows a diff.
- EXEC shows command and working directory.
- GIT-PUSH needs **Confirm push**.
- DESTRUCTIVE always needs approval.
- Approval timeout denies after 5 minutes.
- There is no “always allow”.
- The model cannot approve its own gate.

## Git

Open **Settings → Git**:

- select a project (`devui`, `beluchis`, `template`, `client-center`)
- see status and diff
- commit with a message
- push only when you confirm

Push never deploys. Push never touches a client server.

## Client Center jobs

Use **Clients jobs**:

- approved requests appear from Client Center
- **Start job**
- **Approve plan**
- **Push** after tests
- **Retry**
- **Cancel**

`/requests` in Client Center lists collected requests and allows approve/reply.

## Protected config

Template admin: `/admin/config`
Beluchis admin: **Config** tab

Only allowlisted keys; never shows current values. Every save creates a backup. Rollback restores a previous `.env`.

## Debug and health

- `GET /health` — DB + all Ollama lanes.
- `GET /api/system` — memory, GPU, lanes.
- `GET /api/metrics` — last turns.
- Debug drawer: lanes, last metrics, model pull.
- Backup: `scripts/backup-devui.sh`.

## Typical checks

```bash
curl -s http://127.0.0.1:8200/health
curl -s http://127.0.0.1:8200/api/projects
curl -s http://127.0.0.1:8200/api/system
curl -s http://127.0.0.1:8200/api/rag/status?project_id=devui
```

## Safety

- No auth yet; closed LAN only.
- Never expose 8200/5200 directly.
- `config/.env` is secret; never commit or paste it.
- `keygit` in `Nickys_AI` is a GitHub token; keep it mode 600 and out of repos.
- No auto push, auto deploy, or client send.
