# DevUI documentation

Start here:

- [User guide](USER_GUIDE.md) — how to run and use the app.
- [Agent guide](AGENT_GUIDE.md) — repo rules, tests, paths, guardrails.
- [Configuration](CONFIGURATION.md) — `.env`, projects, lanes, DB, gates, backups.
- [Skills](SKILLS.md) — how DevUI skills work and how to add one.
- [Session context](SESSION_CONTEXT.md) — this build session, current state and test prompts.
- [Current state](CURRENT_STATE.md) — phase/status snapshot.

Quick start:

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
