"""P7 context control: briefs, symbol maps, job state and loop detection."""
from __future__ import annotations

import json
import re
import time
from pathlib import Path
from typing import Any

from app.core.config import settings
from app.tools.policy import IGNORE_DIRS, ToolDenied, args_hash, is_secret_path

BRIEF_DIR = Path(settings.data_dir) / "briefs"
MAP_DIR = Path(settings.data_dir) / "maps"
JOB_DIR = Path(settings.data_dir) / "jobs"
SOURCE_SUFFIXES = {".py", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"}
SYMBOL_RE = re.compile(r"^\s*(?:export\s+)?(?:async\s+)?(?:def|class|function|const|let)\s+([A-Za-z_$][\w$]*)|^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)")
ROUTE_RE = re.compile(r"@(?:app|router)\.(get|post|put|patch|delete)\(\s*[\"']([^\"']+)")
_LOOPS: dict[str, set[str]] = {}


class LoopDetected(ToolDenied):
    pass


def observe_tool_call(turn_id: str | None, tool: str, args: dict[str, Any]) -> None:
    if not turn_id:
        return
    fingerprint = f"{tool}:{args_hash(args)}"
    seen = _LOOPS.setdefault(turn_id, set())
    if fingerprint in seen:
        raise LoopDetected(f"repeated identical tool call stopped: {tool} — do you want to change approach?")
    seen.add(fingerprint)


def reset_turn(turn_id: str) -> None:
    _LOOPS.pop(turn_id, None)


def _project(project_id: str) -> dict[str, Any]:
    path = Path(settings.config_dir) / "projects.json"
    projects = json.loads(path.read_text(encoding="utf-8")) if path.exists() else []
    item = next((p for p in projects if p.get("project_id") == project_id), None)
    if not item:
        raise ToolDenied(f"unknown project: {project_id}")
    return item


def project_root(project_id: str) -> Path:
    root = Path(_project(project_id)["path"]).resolve()
    if not root.is_dir():
        raise ToolDenied(f"project path missing: {root}")
    return root


def brief_path(project_id: str) -> Path:
    return BRIEF_DIR / f"{project_id}.md"


def read_brief(project_id: str) -> str:
    path = brief_path(project_id)
    if path.exists():
        return path.read_text(encoding="utf-8")
    project = _project(project_id)
    default = (
        f"# Project brief: {project.get('name', project_id)}\n\n"
        f"- Project id: `{project_id}`\n"
        f"- Path: `{project['path']}`\n"
        f"- Remote: `{project.get('remote', 'origin')}` / `{project.get('branch', 'main')}`\n\n"
        "## Stack / modules\n\n"
        "_Update this brief with stack, modules, conventions and open work._\n"
    )
    write_brief(project_id, default)
    return default


def write_brief(project_id: str, content: str) -> str:
    BRIEF_DIR.mkdir(parents=True, exist_ok=True)
    brief_path(project_id).write_text(content.rstrip() + "\n", encoding="utf-8")
    return content


def symbol_map(project_id: str) -> dict[str, Any]:
    path = MAP_DIR / f"{project_id}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return build_symbol_map(project_id)


def build_symbol_map(project_id: str) -> dict[str, Any]:
    root = project_root(project_id)
    files: list[dict[str, Any]] = []
    for file in sorted(root.rglob("*")):
        if not file.is_file() or file.suffix not in SOURCE_SUFFIXES:
            continue
        if any(part in IGNORE_DIRS for part in file.parts):
            continue
        if is_secret_path(file):
            continue
        try:
            if file.stat().st_size > 512 * 1024:
                continue
            lines = file.read_text(encoding="utf-8", errors="ignore").splitlines()
        except OSError:
            continue
        symbols = []
        for number, line in enumerate(lines[:5000], 1):
            match = SYMBOL_RE.match(line)
            name = (match.group(1) or match.group(2)) if match else None
            if name:
                symbols.append({"name": name, "kind": "function" if "function" in line or "def " in line else "symbol", "line": number})
                continue
            route = ROUTE_RE.search(line)
            if route:
                symbols.append({"name": f"{route.group(1).upper()} {route.group(2)}", "kind": "route", "line": number})
        files.append({"path": str(file.relative_to(root)), "lines": len(lines), "symbols": symbols})
    data = {"project_id": project_id, "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "root": str(root), "files": files}
    MAP_DIR.mkdir(parents=True, exist_ok=True)
    (MAP_DIR / f"{project_id}.json").write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    return data


def search_symbols(project_id: str, query: str, limit: int = 50) -> list[dict[str, Any]]:
    data = symbol_map(project_id)
    needle = query.lower()
    hits = []
    for file in data.get("files", []):
        if needle in file["path"].lower():
            hits.append({"path": file["path"], "kind": "file", "line": 1, "name": file["path"]})
        for symbol in file.get("symbols", []):
            if needle in symbol["name"].lower():
                hits.append({"path": file["path"], **symbol})
        if len(hits) >= limit:
            break
    return hits[:limit]


def job_path(job_id: str) -> Path:
    return JOB_DIR / f"{job_id}.json"


def read_job_state(job_id: str) -> dict[str, Any]:
    path = job_path(job_id)
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return {"job_id": job_id, "goal": "", "done": [], "next": [], "files": [], "updated_at": None}


def write_job_state(job_id: str, state: dict[str, Any]) -> dict[str, Any]:
    JOB_DIR.mkdir(parents=True, exist_ok=True)
    state = {**state, "job_id": job_id, "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    job_path(job_id).write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    return state
