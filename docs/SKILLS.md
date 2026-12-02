# Skills and prompts

DevUI exposes two shared text libraries to the model config page:

- **Skills** — `SKILL.md` bundles the model can list and read.
- **Prompts** — prompt/command files the owner can drop into a system prompt.

Both are read-only, discovered from the shared roots, and searched from the UI. They are passed as instructions/config today; tool execution is not wired into agent turns yet.

## Where they live

`config/skills.json` adds any DevUI-local roots:

```json
{
  "skills": ["/opt/dev/Nickys_AI/DevUI/config/skills"]
}
```

The always-available roots are merged in from `ALWAYS_READ_DIRS`:

```text
/mnt/ssd-state/AI_SHARE
~/dev/github
```

For each always root that exists, the loader adds:

```text
<root>/skills
<root>/agent-skills/skills
<root>/plugins/*/skills
```

DevUI's own sample skill lives at `config/skills/devui/SKILL.md`.

## Discovery

- Recursive `rglob` per root.
- Duplicate ids/paths are collapsed.
- The skill list is cached for **60 seconds**.
- The `/api/skills` response exposes the full library (~1,100 entries on this machine).
- The config panel filters client-side and shows matches, so large libraries stay fast.

## SKILL.md format

```markdown
# DevUI

Use this skill when working on DevUI.

## Rules

- Read docs/CURRENT_STATE.md first.
- Run backend tests before claiming success.
- Never commit config/.env.
- Push is owner-confirmed only.
```

No frontmatter is required. The description is taken from the first meaningful non-heading line, or from a `description:` field when present.

## Prompts

`GET /api/prompts?q=&limit=` and `GET /api/prompts/{id}` discover prompt/command files from:

```text
<always>/prompts
<always>/commands
<always>/agent-skills/prompts
<always>/agent-skills/commands
<always>/.claude/commands
<always>/.gemini/commands
```

- Supported suffixes: `.md`, `.toml`, `.txt`, `.yaml`, `.yml`, `.json`.
- `.toml` files extract their `template`, `prompt` or `description` field.
- The list is cached for 60 seconds and capped at ~4,000 entries.
- On this machine that exposes ~600 prompts/commands.
- Search matches name, relative file path and description.
- In the model config panel, **Use** fills the system prompt; the owner can edit it before loading.

## Model access

- `skills.list` — list skills.
- `skill.read` — read one skill by id.
- Skill text is wrapped as untrusted context.
- Skill text is budgeted like any other context.

## API

```text
GET /api/skills
GET /api/skills/{id}
GET /api/skills/search?q=pytest
GET /api/prompts?q=&limit=
GET /api/prompts/{id}
```

## Add a skill

1. Create `config/skills/<id>/SKILL.md`, or add it under a shared root.
2. Keep it short.
3. State when to use it.
4. State exact commands and guardrails.
5. Do not put secrets in a skill.

## Current skills

- `devui` — rules for working on this app.
- The shared libraries under `AI_SHARE` and `~/dev/github` supply the rest (agent skills, plugins, commands, prompts).

## Limits

- Skills are listed/searched as text. A CPU vector skill index can be added later without changing the format.
- Selecting a skill or prompt does not by itself grant tool execution; it only contributes instructions/config to the turn.
