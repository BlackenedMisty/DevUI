from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException

from app.services import context, notes, sessions
from app.tools.policy import IGNORE_DIRS, is_secret_path

router = APIRouter(prefix="/api/sessions")


def _project_or_404(project_id: str) -> Path:
    try:
        return context.project_root(project_id)
    except Exception as exc:  # ToolDenied / missing path
        raise HTTPException(404, str(exc))


@router.get("/last")
async def last_session():
    return {"session": await sessions.last()}


@router.get("/{session_id}")
async def get_session(session_id: str):
    item = await sessions.get(session_id)
    if not item:
        raise HTTPException(404, "session not found")
    return item


@router.post("")
async def create_session(body: dict):
    project_id = str(body.get("project_id", "")).strip()
    mode = str(body.get("mode", "interactive")).strip()
    if not project_id:
        raise HTTPException(400, "project_id is required")
    if mode not in {"interactive", "briefing", "roleplay"}:
        raise HTTPException(400, "mode must be interactive, briefing or roleplay")
    _project_or_404(project_id)
    item = await sessions.create(
        project_id=project_id,
        mode=mode,
        panels=body.get("panels") or [],
        per_model=body.get("per_model") or [],
        layout=body.get("layout") or {},
        stage=body.get("stage"),
        notes_path=body.get("notes_path"),
    )
    return item


@router.patch("/{session_id}")
async def update_session(session_id: str, body: dict):
    item = await sessions.update(session_id, body)
    if not item:
        raise HTTPException(404, "session not found")
    return item


@router.post("/{session_id}/leave")
async def leave_session(session_id: str):
    item = await sessions.leave(session_id)
    if not item:
        raise HTTPException(404, "session not found")
    return item


@router.post("/{session_id}/done")
async def done_session(session_id: str):
    item = await sessions.done(session_id)
    if not item:
        raise HTTPException(404, "session not found")
    return item


@router.post("/{session_id}/heartbeat")
async def heartbeat(session_id: str):
    item = await sessions.heartbeat(session_id)
    if not item:
        raise HTTPException(404, "session not found")
    return item


# ---- project-local notes and file listing (same router keeps the surface small)

project_router = APIRouter(prefix="/api/projects")


@project_router.get("/{project_id}/notes")
async def list_notes(project_id: str):
    _project_or_404(project_id)
    return {"notes": notes.list_notes(project_id)}


@project_router.get("/{project_id}/notes/{name}")
async def read_note(project_id: str, name: str):
    _project_or_404(project_id)
    try:
        return notes.read_note(project_id, name)
    except ValueError as exc:
        raise HTTPException(400, str(exc))


@project_router.put("/{project_id}/notes/{name}")
async def write_note(project_id: str, name: str, body: dict):
    _project_or_404(project_id)
    try:
        return notes.write_note(project_id, name, str(body.get("content", "")))
    except ValueError as exc:
        raise HTTPException(400, str(exc))


@project_router.delete("/{project_id}/notes/{name}")
async def delete_note(project_id: str, name: str):
    _project_or_404(project_id)
    try:
        return notes.delete_note(project_id, name)
    except ValueError as exc:
        raise HTTPException(400, str(exc))


@project_router.get("/{project_id}/files")
async def list_project_files(project_id: str, q: str = "", limit: int = 500):
    root = _project_or_404(project_id)
    needle = q.lower().strip()
    items = []
    for path in sorted(root.rglob("*")):
        if len(items) >= max(1, min(limit, 2000)):
            break
        if not path.is_file():
            continue
        rel = path.relative_to(root)
        if any(part in IGNORE_DIRS for part in rel.parts):
            continue
        if is_secret_path(rel):
            continue
        name = str(rel)
        if needle and needle not in name.lower():
            continue
        try:
            size = path.stat().st_size
        except OSError:
            continue
        items.append({"path": name, "size": size})
    return {"files": items, "root": str(root)}


@project_router.get("/{project_id}/file")
async def read_project_file(project_id: str, path: str):
    root = _project_or_404(project_id)
    target = (root / path).resolve()
    try:
        target.relative_to(root)
    except ValueError:
        raise HTTPException(400, "path escapes project")
    rel = target.relative_to(root)
    if any(part in IGNORE_DIRS for part in rel.parts) or is_secret_path(rel):
        raise HTTPException(400, "file is not readable")
    if not target.is_file():
        raise HTTPException(404, "file not found")
    if target.stat().st_size > 512 * 1024:
        raise HTTPException(400, "file is too large to preview")
    return {"path": str(rel), "content": target.read_text(encoding="utf-8", errors="replace")}
