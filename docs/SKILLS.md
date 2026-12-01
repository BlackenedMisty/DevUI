# Skills

DevUI skills are small `SKILL.md` bundles the model can list and read on demand.

## Where they live

`config/skills.json`:

```json
{
  "skills": ["/opt/dev/Nickys_AI/DevUI/config/skills"]
}
```

Layout:

```text
config/skills/
  devui/
    SKILL.md
```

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

No frontmatter is required. A description is derived from the first non-heading line.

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
```

## Add a skill

1. Create `config/skills/<id>/SKILL.md`.
2. Keep it short.
3. State when to use it.
4. State exact commands and guardrails.
5. Do not put secrets in a skill.

## Current skill

- `devui` — rules for working on this app.

## Future

Skills are listed/searched as text today. A separate CPU vector skill index can be added without changing the skill format.
