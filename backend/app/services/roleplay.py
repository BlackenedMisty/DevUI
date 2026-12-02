"""Roleplay character library and avatar gallery.

Ported from apps2. DevUI keeps characters in config/roleplay_characters.json
and avatars read-only from backend/app/avatars. No NSFW seed characters and no
external auth: DevUI remains a single-user, closed-LAN app.
"""

from __future__ import annotations

import base64
import json
import os
import re
import tempfile
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from app.core.config import settings

_LOCK = threading.Lock()
_CHARACTERS_FILE = Path(os.getenv(
    "ROLEPLAY_CHARACTERS_FILE",
    str(Path(settings.config_dir) / "roleplay_characters.json"),
))
_AVATAR_DIR = Path(os.getenv("AVATAR_DIR", str(Path(__file__).resolve().parents[1] / "avatars")))
_MEDIA_DIR = Path(os.getenv(
    "ROLEPLAY_MEDIA_DIR",
    str(Path(settings.config_dir) / "roleplay_media"),
))
_AVATAR_UPLOAD_DIR = _MEDIA_DIR / "avatars"
_GALLERY_DIR = _MEDIA_DIR / "gallery"
_AVATAR_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"}
_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
_MAX_IMAGE_BYTES = 8 * 1024 * 1024

TEXT_FIELDS = (
    "name", "handle", "role", "bio", "personality", "systemPrompt", "startPrompt",
    "concept", "archetype", "vibe", "traits", "dialogue", "tips", "genre",
    "pronouns", "dynamic", "model", "lane", "avatar", "voice", "kokoroVoice", "color",
)
NUMBER_FIELDS = ("minWords", "maxWords", "turns")
LIST_FIELDS = ("gallery", "emotions")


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
    for field in LIST_FIELDS:
        value = raw.get(field)
        item[field] = value if isinstance(value, list) else []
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
    rows: list[dict[str, str]] = []
    if _AVATAR_DIR.is_dir():
        for path in sorted(_AVATAR_DIR.iterdir()):
            if path.is_file() and path.suffix.lower() in _AVATAR_EXTENSIONS:
                rows.append({"name": path.name, "url": f"/api/avatars/{path.name}"})
    if _AVATAR_UPLOAD_DIR.is_dir():
        for path in sorted(_AVATAR_UPLOAD_DIR.iterdir(), reverse=True):
            if path.is_file() and path.suffix.lower() in _AVATAR_EXTENSIONS:
                rows.append({"name": path.name, "url": f"/api/avatars/{path.name}"})
    return rows


def avatar_path(name: str) -> Path | None:
    if not name or "/" in name or "\\" in name or ".." in name:
        return None
    for root in (_AVATAR_DIR, _AVATAR_UPLOAD_DIR):
        path = root / name
        if path.is_file() and path.suffix.lower() in _AVATAR_EXTENSIONS:
            return path
    return None


def _decode_image(data: str) -> bytes:
    raw = str(data or "")
    if raw.startswith("data:"):
        _, _, raw = raw.partition(",")
    try:
        blob = base64.b64decode(raw, validate=True)
    except (ValueError, TypeError) as exc:
        raise ValueError("invalid image data") from exc
    if not blob:
        raise ValueError("empty image")
    if len(blob) > _MAX_IMAGE_BYTES:
        raise ValueError("image is larger than 8 MB")
    return blob


def _extension(filename: str) -> str:
    suffix = Path(str(filename or "")).suffix.lower()
    return suffix if suffix in _IMAGE_EXTENSIONS else ".png"


def _unique_image_name(prefix: str, filename: str) -> str:
    stamp = time.strftime("%Y%m%d-%H%M%S")
    return f"{prefix}-{stamp}-{uuid.uuid4().hex[:8]}{_extension(filename)}"


def save_avatar(data: str, filename: str = "") -> dict[str, str]:
    blob = _decode_image(data)
    _AVATAR_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    name = _unique_image_name("avatar", filename)
    (_AVATAR_UPLOAD_DIR / name).write_bytes(blob)
    return {"name": name, "url": f"/api/avatars/{name}"}


def _gallery_root(character_id: str) -> Path:
    safe = re.sub(r"[^a-zA-Z0-9_-]+", "-", str(character_id or "")).strip("-")
    if not safe:
        raise ValueError("invalid character id")
    return _GALLERY_DIR / safe


def list_gallery(character_id: str) -> list[dict[str, str]]:
    if not character_id:
        return []
    root = _gallery_root(character_id)
    if not root.is_dir():
        return []
    return [
        {"name": path.name, "url": f"/api/roleplay/characters/{character_id}/gallery/{path.name}"}
        for path in sorted(root.iterdir(), reverse=True)
        if path.is_file() and path.suffix.lower() in _IMAGE_EXTENSIONS
    ]


def save_gallery_image(character_id: str, data: str, filename: str = "") -> dict[str, str]:
    blob = _decode_image(data)
    root = _gallery_root(character_id)
    root.mkdir(parents=True, exist_ok=True)
    name = _unique_image_name("image", filename)
    (root / name).write_bytes(blob)
    return {"name": name, "url": f"/api/roleplay/characters/{character_id}/gallery/{name}"}


def gallery_image_path(character_id: str, name: str) -> Path | None:
    if not character_id or not name or "/" in name or "\\" in name or ".." in name:
        return None
    path = _gallery_root(character_id) / name
    if not path.is_file() or path.suffix.lower() not in _IMAGE_EXTENSIONS:
        return None
    return path


def delete_gallery_image(character_id: str, name: str) -> bool:
    path = gallery_image_path(character_id, name)
    if path is None:
        return False
    path.unlink(missing_ok=True)
    return True


def list_starters() -> list[dict[str, Any]]:
    path = Path(__file__).resolve().parents[1] / "data" / "roleplay_starters.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        rows = data.get("characters") if isinstance(data, dict) else data
        return [row for row in rows if isinstance(row, dict)] if isinstance(rows, list) else []
    except (OSError, ValueError):
        return []
