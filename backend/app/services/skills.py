"""P9 skill loading and lightweight CPU text search."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from app.core.config import settings


def _roots() -> list[Path]:
    config = Path(settings.config_dir) / "skills.json"
    try:
        data = json.loads(config.read_text(encoding="utf-8"))
        roots = data.get("skills", [])
    except (OSError, json.JSONDecodeError):
        roots = []
    # Shared capability roots (read-only) are always available.
    for raw in (settings.always_read_dirs or "").split(","):
        base = Path(raw).expanduser()
        if not base.is_dir():
            continue
        roots.extend([base, base / "skills", base / "agents", base / "tools"])
    resolved: list[Path] = []
    for root in roots:
        path = Path(root).expanduser()
        if path.is_dir() and path not in resolved:
            resolved.append(path)
    return resolved


def list_skills() -> list[dict[str, Any]]:
    found = []
    for root in _roots():
        if not root.exists():
            continue
        for path in sorted(root.glob("*/SKILL.md")):
            found.append({"id": path.parent.name, "name": path.parent.name, "path": str(path), "description": _description(path)})
    return found


def _description(path: Path) -> str:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return ""
    for line in lines:
        if line.strip() and not line.startswith("#"):
            return line.strip()[:200]
    return ""


def read_skill(skill_id: str) -> dict[str, Any] | None:
    if not skill_id or "/" in skill_id or ".." in skill_id:
        return None
    for root in _roots():
        path = root / skill_id / "SKILL.md"
        if path.is_file():
            return {"id": skill_id, "name": skill_id, "path": str(path), "content": path.read_text(encoding="utf-8")}
    return None


def search_skills(query: str, limit: int = 20) -> list[dict[str, Any]]:
    needle = query.lower().strip()
    if not needle:
        return list_skills()
    hits = []
    for skill in list_skills():
        path = Path(skill["path"])
        try:
            text = path.read_text(encoding="utf-8")
        except OSError:
            continue
        if needle in text.lower() or needle in skill["id"].lower():
            hits.append({**skill, "snippet": text[:300]})
        if len(hits) >= limit:
            break
    return hits
