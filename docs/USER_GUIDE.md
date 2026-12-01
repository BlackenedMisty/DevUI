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

- **Sidebar** — conversations, new chat, rename, hard delete.
- **PLAN / BUILD** — owner switches mode; model cannot.
- **Model picker** — all catalogued models: Qwen, Gemma, Claude local, DeepSeek, coder, Nemotron, LFM, Alice.
- **Lane picker** — `docker-gpu`, `docker-cpu`, `nas`; selecting a model moves the lane automatically.
- **Project picker** — select a project or create a new one; new chats bind to it for briefs, RAG and tools.
- **Git panel** — collapsed by default; expand to see status/diff/commit/push.
- **Stop** — aborts upstream request and pending gates.
- **Regenerate / Edit / Copy** — message actions.
- **Clients jobs** — approved Client Center requests; start, approve plan, push, retry, cancel.
- **Git** — project selector, status, diff, commit, push.
- **Approvals** — pending gates; approve/deny with preview.
- **Debug** — lanes, last metrics, pull-model panel.

## Agents sidebar

The collapsible right sidebar has two panes:

- **Top:** mode (`PLAN` / `REVIEW` / `BUILD`), model checkboxes, per-model size, total size, task prompt, **Run on selected**. The model currently used in the main chat is excluded from this agent list.
- **Bottom:** running/recent agent jobs, elapsed time, ETA, status.

Green dot = model loaded/running. Grey = lane up but model idle. Red = lane down.

Run one or many models. Each opens a stream tab in the main pane. Click a running job in the bottom pane to reopen its tab.

REVIEW is read-only like PLAN but without job writes.

## Chat

1. Click **New**.
2. Choose **PLAN** for read-only analysis.
3. Choose **BUILD** for writes/exec, each with approval.
4. Pick a lane.
5. Send. **Stop** cancels.

Conversations are hard-deleted with confirmation.

## Approvals

- WRITE shows a diff.
- EXEC shows command and working directory.
- GIT-PUSH needs **Confirm push**.
- DESTRUCTIVE always needs approval.
- Approval timeout denies after 5 minutes.
- There is no “always allow”.
- The model cannot approve its own gate.

## Git

Use the **Git** panel:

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
