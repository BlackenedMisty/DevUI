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

## Main screen

- **Left sidebar** — conversations, new chat, rename, hard delete. Collapse with **☰**; reopen with **☰** in the toolbar.
- **Center tabs** — **Document**, **Chat**, and one tab per loaded agent.
- **Settings** — theme, text size, and Git. Open from **⚙** in the toolbar or **⚙ Settings** in the sidebar.
- **Project picker** — one project at a time; new chats bind to it for briefs, RAG and tools.
- **Composer** — the only place that sends to a model, with a **Send to** selector.
- **Approvals** — pending gates; approve/deny with preview.
- **Clients jobs** — approved Client Center requests; start, approve plan, push, retry, cancel.
- **Debug** — lanes, last metrics, pull-model panel.

## Settings

- **Theme** — OpenCode Dark, VS Code Dark, Desktop Light.
- **Text size** — Small (18px), Normal (20px), Large (22px) quick toggle for sitting close or across the room.
- **Center view** — **Tabbed**, **Split**, or **Accordion**:
  - **Tabbed** — one center panel at a time (Document, Chat, or an agent).
  - **Split** — panels side by side; stacks vertically on narrow screens.
  - **Accordion** — stacked headers; click a header to expand or collapse.
- **Git** — project selector, status, diff, commit, push. The old bottom Git panel is gone.

Theme and text size are saved in the browser. The chat pane scrolls; the composer stays pinned to the bottom.

## Agents sidebar

The collapsible right sidebar contains:

- **Mode** — `PLAN` → `BUILD` → `REVIEW` (owner switches mode; the model cannot).
- **Resident chat model** — the model used by the **Chat** tab. Picking one moves the lane automatically.
- **Loaded agents** — each loaded model with status, interaction mode and context size.
- **＋ Add model** — pick a model, press **Use**, confirm settings, then **Load**.

Green dot = model loaded/running. Grey = lane up but model idle. Red = lane down.

### Add and load an agent

1. Pick the model in the sidebar **Resident chat model** selector.
2. Press **＋ Add selected model**. The configure page opens for that model directly.
3. Set:
   - **Context size** — defaults to the model's `num_ctx`.
   - **System prompt** — blank uses the READ-only agent default.
   - **Skills** — optional, from `/api/skills`.
   - **Interaction** — interactive session or prompt → reply.
4. **Load** sends a warm request to the model's lane (`POST /api/agents/load`) and opens its tab.

**Back** lets you choose a different model instead.

Each loaded agent keeps its config and gets a tab in the center. Unload with **×**.

`REVIEW` is read-only like `PLAN` but without job writes.

## Chat and sending

The composer at the bottom is the only send interface:

1. Pick a target in **Send to** — the resident chat or a loaded agent.
2. Type and press Enter, or **Send**.
3. Resident targets stream into **Chat**; agent targets stream into that agent's tab.

**Stop** cancels the selected target (chat or agent). Conversations are hard-deleted with confirmation.

## Shared document

The **Document** tab is a single-project scratchpad:

- Write plans, questions and decisions in the middle editor.
- **Split agents** shows loaded agents either side of the document.
- **Append to doc** pulls an agent's answer into the document.
- **Copy** copies the doc; **To composer** loads it into the composer.
- **Start build** switches to `BUILD`, sets the target to the resident chat, and drops the document into the composer.

The document is saved in the browser.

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
