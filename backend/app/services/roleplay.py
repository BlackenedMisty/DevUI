"""Roleplay character library and avatar gallery.

Ported from apps2. DevUI keeps characters in config/roleplay_characters.json
and avatars read-only from backend/app/avatars. No NSFW seed characters and no
external auth: DevUI remains a single-user, closed-LAN app.
"""

from __future__ import annotations

import json
import os
import re
import tempfile
import threading
from pathlib import Path
from typing import Any

from app.core.config import settings

_LOCK = threading.Lock()
_CHARACTERS_FILE = Path(os.getenv(
    "ROLEPLAY_CHARACTERS_FILE",
    str(Path(settings.config_dir) / "roleplay_characters.json"),
))
_AVATAR_DIR = Path(os.getenv("AVATAR_DIR", str(Path(__file__).resolve().parents[1] / "avatars")))
_AVATAR_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"}

TEXT_FIELDS = (
    "name", "handle", "role", "bio", "personality", "systemPrompt", "startPrompt",
    "concept", "archetype", "vibe", "traits", "dialogue", "tips", "genre",
    "pronouns", "dynamic", "model", "lane", "avatar", "voice", "color",
)
NUMBER_FIELDS = ("minWords", "maxWords", "turns")


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (value or "").lower()).strip("-")[:60]
    return slug or "character"


def _unique_id(base: str, existing: set[str]) -> str:
    slug = base
    index = 2
    while slug in existing:
        suffix = f"-{index}"
        slug = f"{base[:60 - len(suffix)]}{suffix}"
        index += 1
    return slug


def normalize_character(raw: dict[str, Any], existing: set[str]) -> dict[str, Any]:
    item: dict[str, Any] = {}
    for field in TEXT_FIELDS:
        item[field] = str(raw.get(field) or "").strip()
    item["id"] = str(raw.get("id") or "").strip() or _unique_id(_slugify(item["name"]), existing)
    if item["id"] in existing:
        item["id"] = _unique_id(item["id"], existing)
    if not item["name"]:
        item["name"] = item["id"]
    item["color"] = item["color"] or "#60a5fa"
    item["lane"] = item["lane"] or "docker-gpu"
    for field in NUMBER_FIELDS:
        value = raw.get(field)
        try:
            number = int(value) if value is not None and str(value).strip() != "" else None
        except (TypeError, ValueError):
            number = None
        item[field] = number if number is None or number >= 0 else None
    min_words = item.get("minWords")
    max_words = item.get("maxWords")
    if min_words and max_words and min_words > max_words:
        item["minWords"], item["maxWords"] = max_words, min_words
    return item


def _read() -> list[dict[str, Any]]:
    if not _CHARACTERS_FILE.exists():
        return []
    try:
        data = json.loads(_CHARACTERS_FILE.read_text(encoding="utf-8"))
        rows = data.get("characters") if isinstance(data, dict) else data
        if not isinstance(rows, list):
            return []
        return [normalize_character(row, set()) for row in rows if isinstance(row, dict)]
    except (OSError, ValueError):
        return []


def _write(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    _CHARACTERS_FILE.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(
        prefix=".roleplay-characters-", suffix=".json", dir=str(_CHARACTERS_FILE.parent)
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump({"version": 1, "characters": rows}, handle, indent=2)
            handle.write("\n")
        os.replace(tmp, _CHARACTERS_FILE)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    return rows


def list_characters() -> list[dict[str, Any]]:
    with _LOCK:
        return _read()


def save_characters(raw_rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    with _LOCK:
        rows: list[dict[str, Any]] = []
        existing: set[str] = set()
        for raw in raw_rows:
            if not isinstance(raw, dict):
                continue
            item = normalize_character(raw, existing)
            existing.add(item["id"])
            rows.append(item)
        return _write(rows)


def list_avatars() -> list[dict[str, str]]:
    if not _AVATAR_DIR.is_dir():
        return []
    rows: list[dict[str, str]] = []
    for path in sorted(_AVATAR_DIR.iterdir()):
        if path.is_file() and path.suffix.lower() in _AVATAR_EXTENSIONS:
            rows.append({"name": path.name, "url": f"/api/avatars/{path.name}"})
    return rows


def avatar_path(name: str) -> Path | None:
    if not name or "/" in name or "\\" in name or ".." in name:
        return None
    path = _AVATAR_DIR / name
    if not path.is_file() or path.suffix.lower() not in _AVATAR_EXTENSIONS:
        return None
    return path
