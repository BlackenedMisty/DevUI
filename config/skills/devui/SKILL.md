# DevUI

Use this skill when working on the DevUI application itself.

## Rules

- Read `docs/CURRENT_STATE.md` and the current DevUI plan before changing architecture.
- Backend tests: `cd backend && .venv/bin/pytest -q`.
- Frontend: `cd frontend && npm run typecheck && npm test && npm run build`.
- Never commit `config/.env`, `.venv`, `node_modules`, or `frontend/dist`.
- Push is owner-confirmed only.
