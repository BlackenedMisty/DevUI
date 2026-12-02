#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd "$(dirname "$0")" && pwd)
cd "$ROOT"
if [ -f "$ROOT/config/.env" ]; then set -a; . "$ROOT/config/.env"; set +a; fi
NV="$ROOT/backend/.venv/lib/python3.13/site-packages/nvidia"
if [ -d "$NV" ]; then
  export LD_LIBRARY_PATH="$NV/cu13/lib:$NV/cudnn/lib:${LD_LIBRARY_PATH:-}"
fi
export KOKORO_DEVICE="${KOKORO_DEVICE:-auto}"
if [ "${1:-}" = "--dev" ]; then
  (cd frontend && npm run dev) & VITE_PID=$!
  trap 'kill $VITE_PID 2>/dev/null || true' EXIT
else
  if [ ! -d frontend/dist ]; then (cd frontend && npm run build); fi
fi
cd backend
exec uvicorn app.main:app --host 0.0.0.0 --port 8200
