from __future__ import annotations
import json
import re
from pathlib import Path
from fastapi import APIRouter, HTTPException
from app.core.config import settings
from app.tools import dispatcher

router = APIRouter(prefix="/api/projects")

def _projects() -> list[dict]:
    path = Path(settings.config_dir) / "projects.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else []

def _write_projects(items: list[dict]) -> None:
    path = Path(settings.config_dir) / "projects.json"
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(items, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)

def _project(project_id: str) -> dict:
    item = next((p for p in _projects() if p.get("project_id") == project_id), None)
    if not item: raise HTTPException(404, f"unknown project: {project_id}")
    if not Path(item.get("path", "")).is_dir(): raise HTTPException(400, "project path missing")
    return item

def _ctx(project: dict) -> dict:
    return {"mode": "BUILD", "profile": "default", "project_id": project["project_id"], "job_id": None, "root": project["path"], "extra_roots": project.get("extra_read_dirs", []), "owner_confirm": True, "approved": True, "budget": None}

@router.get("")
async def projects():
    return {"projects": [{k: p.get(k) for k in ("project_id", "name", "path", "remote", "branch")} for p in _projects()]}

@router.post("")
async def create_project(body: dict):
    project_id = str(body.get("project_id", "")).strip()
    name = str(body.get("name", "")).strip() or project_id
    raw_path = str(body.get("path", "")).strip()
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,60}", project_id):
        raise HTTPException(400, "project_id must be lowercase slug")
    if not raw_path:
        raise HTTPException(400, "path is required")
    root = Path(raw_path).expanduser().resolve()
    if not root.is_dir():
        raise HTTPException(400, f"path does not exist: {root}")
    items = _projects()
    if any(item.get("project_id") == project_id for item in items):
        raise HTTPException(409, "project_id already exists")
    item = {
        "project_id": project_id,
        "name": name,
        "path": str(root),
        "remote": str(body.get("remote") or "origin"),
        "branch": str(body.get("branch") or "main"),
        "test_commands": body.get("test_commands") or [],
        "extra_read_dirs": body.get("extra_read_dirs") or [],
    }
    items.append(item)
    _write_projects(items)
    return item

@router.get("/{project_id}/git/status")
async def status(project_id: str):
    project = _project(project_id)
    return await dispatcher.execute("git.status", {}, _ctx(project))

@router.get("/{project_id}/git/diff")
async def diff(project_id: str):
    project = _project(project_id)
    return await dispatcher.execute("git.diff", {}, _ctx(project))

@router.post("/{project_id}/git/commit")
async def commit(project_id: str, body: dict):
    project = _project(project_id)
    message = str(body.get("message", "")).strip()
    if not message: raise HTTPException(400, "commit message is required")
    paths = body.get("paths") or ["."]
    ctx = _ctx(project)
    add = await dispatcher.execute("git.add", {"paths": paths}, ctx)
    if not add.get("ok"): return {"ok": False, "add": add}
    result = await dispatcher.execute("git.commit", {"message": message}, ctx)
    return {"ok": bool(result.get("ok")), "add": add, "commit": result}

@router.post("/{project_id}/git/push")
async def push(project_id: str, body: dict):
    if not body.get("confirm"): raise HTTPException(409, "owner confirm=true required")
    project = _project(project_id)
    args = {"remote": body.get("remote") or project.get("remote", "origin"), "branch": body.get("branch") or project.get("branch", "main")}
    ctx = _ctx(project)
    ctx["owner_confirm"] = True
    result = await dispatcher.execute("git.push", args, ctx)
    return {"ok": bool(result.get("ok")), "result": result, "remote": args["remote"], "branch": args["branch"]}
