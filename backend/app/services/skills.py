"""P9 skill loading and lightweight CPU text search."""
from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

from app.core.config import settings

_CACHE: dict[str, Any] = {"at": 0.0, "items": []}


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
        roots.extend([base / "skills", base / "agent-skills" / "skills"])
        plugins = base / "plugins"
        if plugins.is_dir():
            roots.extend(child / "skills" for child in plugins.glob("*") if (child / "skills").is_dir())
    resolved: list[Path] = []
    for root in roots:
        path = Path(root).expanduser()
        if path.is_dir() and path not in resolved:
            resolved.append(path)
    return resolved


def list_skills() -> list[dict[str, Any]]:
    if _CACHE["items"] and time.time() - float(_CACHE["at"]) < 60:
        return _CACHE["items"]
    found: dict[str, dict[str, Any]] = {}
    for root in _roots():
        if not root.exists():
            continue
        for path in sorted(root.rglob("SKILL.md")):
            skill_id = path.parent.name
            if skill_id in found:
                continue
            found[skill_id] = {
                "id": skill_id, "name": skill_id, "path": str(path),
                "description": _description(path), "source": str(root),
            }
            if len(found) >= 4000:
                break
        if len(found) >= 4000:
            break
    items = sorted(found.values(), key=lambda item: item["id"].lower())
    _CACHE["at"] = time.time()
    _CACHE["items"] = items
    return items


def _description(path: Path) -> str:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return ""
    for line in lines:
        text = line.strip()
        if not text or text.startswith("#"):
            continue
        if text in {"---", "***", "___"} or set(text) <= set("-*_ "):
            continue
        lowered = text.lower()
        if lowered.startswith("description:"):
            return text.partition(":")[2].strip().strip('"').strip("'")[:200]
        if lowered.startswith(("name:", "license:", "metadata:", "version:")):
            continue
        return text[:200]
    return ""


def read_skill(skill_id: str) -> dict[str, Any] | None:
    if not skill_id or "/" in skill_id or ".." in skill_id:
        return None
    for skill in list_skills():
        if skill["id"] == skill_id:
            path = Path(skill["path"])
            return {"id": skill_id, "name": skill_id, "path": str(path), "content": path.read_text(encoding="utf-8", errors="replace")}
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
