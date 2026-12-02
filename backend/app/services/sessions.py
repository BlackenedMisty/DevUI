"""Session persistence for the DevUI shell.

The server is authoritative for the last project/session; the browser keeps a
cache. The table is created lazily so the app works on an existing database
without a migration step.
"""
from __future__ import annotations

import json
import uuid
from typing import Any

from app.db import pool

_DDL = """
CREATE SCHEMA IF NOT EXISTS devui;
CREATE TABLE IF NOT EXISTS devui.sessions (
  id uuid PRIMARY KEY,
  project_id text NOT NULL,
  mode text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  layout jsonb NOT NULL DEFAULT '{}'::jsonb,
  panels jsonb NOT NULL DEFAULT '[]'::jsonb,
  per_model jsonb NOT NULL DEFAULT '[]'::jsonb,
  stage text,
  notes_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  completed_at timestamptz
)
"""
_READY = False


def _decode(value: Any) -> Any:
    if isinstance(value, str) and value[:1] in ("{", "["):
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return value
    return value


def _row(row: Any) -> dict[str, Any] | None:
    if row is None:
        return None
    data = dict(row)
    for key in ("layout", "panels", "per_model"):
        if key in data:
            data[key] = _decode(data[key])
    return data


async def ensure() -> None:
    global _READY
    if _READY:
        return
    p = await pool()
    await p.execute(_DDL)
    _READY = True


async def create(
    project_id: str,
    mode: str,
    panels: list[dict] | None = None,
    per_model: list[dict] | None = None,
    layout: dict | None = None,
    stage: str | None = None,
    notes_path: str | None = None,
) -> dict[str, Any]:
    await ensure()
    p = await pool()
    sid = str(uuid.uuid4())
    row = await p.fetchrow(
        """INSERT INTO devui.sessions
           (id, project_id, mode, status, panels, per_model, layout, stage, notes_path)
           VALUES ($1,$2,$3,'active',$4::jsonb,$5::jsonb,$6::jsonb,$7,$8) RETURNING *""",
        sid, project_id, mode, json.dumps(panels or []), json.dumps(per_model or []),
        json.dumps(layout or {}), stage, notes_path,
    )
    return _row(row) or {}


async def get(session_id: str) -> dict[str, Any] | None:
    await ensure()
    p = await pool()
    return _row(await p.fetchrow("SELECT * FROM devui.sessions WHERE id=$1", session_id))


async def last() -> dict[str, Any] | None:
    await ensure()
    p = await pool()
    return _row(await p.fetchrow("SELECT * FROM devui.sessions WHERE status <> 'completed' ORDER BY last_used_at DESC LIMIT 1"))


async def update(session_id: str, body: dict) -> dict[str, Any] | None:
    await ensure()
    p = await pool()
    allowed = {"panels", "per_model", "layout", "stage", "notes_path", "project_id", "mode"}
    sets, values = [], []
    index = 1
    for key in allowed:
        if key not in body:
            continue
        value = body[key]
        if key in {"panels", "per_model", "layout"}:
            values.append(json.dumps(value))
            sets.append(f"{key}=${index}::jsonb")
        else:
            values.append(value)
            sets.append(f"{key}=${index}")
        index += 1
    if not sets:
        return await get(session_id)
    sets.append("updated_at=now()")
    sets.append("last_used_at=now()")
    values.append(session_id)
    return _row(await p.fetchrow(f"UPDATE devui.sessions SET {', '.join(sets)} WHERE id=${index} RETURNING *", *values))


async def leave(session_id: str) -> dict[str, Any] | None:
    await ensure()
    p = await pool()
    return _row(await p.fetchrow(
        "UPDATE devui.sessions SET status='left', left_at=now(), last_used_at=now(), updated_at=now() WHERE id=$1 RETURNING *",
        session_id,
    ))


async def done(session_id: str) -> dict[str, Any] | None:
    await ensure()
    p = await pool()
    return _row(await p.fetchrow(
        "UPDATE devui.sessions SET status='completed', completed_at=now(), last_used_at=now(), updated_at=now() WHERE id=$1 RETURNING *",
        session_id,
    ))


async def heartbeat(session_id: str) -> dict[str, Any] | None:
    await ensure()
    p = await pool()
    return _row(await p.fetchrow("UPDATE devui.sessions SET last_used_at=now() WHERE id=$1 RETURNING *", session_id))
