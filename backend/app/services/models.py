"""Model catalog and aliases for chat and subagents."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from app.core.config import settings


def _catalog() -> dict[str, Any]:
    path = Path(settings.config_dir) / "models.json"
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"aliases": {}, "models": []}


def list_models() -> dict[str, Any]:
    data = _catalog()
    by_id = {item["id"]: item for item in data.get("models", [])}
    aliases = {alias: by_id.get(target) for alias, target in data.get("aliases", {}).items()}
    return {"models": data.get("models", []), "aliases": aliases}


def resolve(name: str | None) -> dict[str, Any] | None:
    if not name:
        return None
    data = _catalog()
    by_id = {item["id"]: item for item in data.get("models", [])}
    by_model = {item["model"]: item for item in data.get("models", [])}
    if name in data.get("aliases", {}):
        return by_id.get(data["aliases"][name])
    return by_id.get(name) or by_model.get(name)


def default_for_lane(lane: str) -> dict[str, Any] | None:
    for item in _catalog().get("models", []):
        if item.get("lane") == lane:
            return item
    return None
