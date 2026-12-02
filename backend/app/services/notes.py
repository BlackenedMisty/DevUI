"""Project-local notes stored in `<project>/notes/`."""
from __future__ import annotations

import re
import time
from pathlib import Path

from app.services import context

_SAFE_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._ -]{0,118}$")
_MAX_BYTES = 2 * 1024 * 1024


def notes_dir(project_id: str) -> Path:
    directory = context.project_root(project_id) / "notes"
    directory.mkdir(parents=True, exist_ok=True)
    if not directory.is_dir():
        raise ValueError("could not create notes directory")
    return directory


def safe_name(name: str) -> str:
    value = (name or "").strip()
    if not value:
        raise ValueError("note name is required")
    if "/" in value or "\\" in value or ".." in value or not _SAFE_NAME.match(value):
        raise ValueError("invalid note name")
    if not value.endswith(".md"):
        value += ".md"
    return value


def list_notes(project_id: str) -> list[dict]:
    directory = notes_dir(project_id)
    items = []
    for path in sorted(directory.glob("*.md")):
        stat = path.stat()
        items.append({
            "name": path.name,
            "size": stat.st_size,
            "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(stat.st_mtime)),
        })
    return items


def read_note(project_id: str, name: str) -> dict:
    path = notes_dir(project_id) / safe_name(name)
    if not path.is_file():
        return {"name": path.name, "content": ""}
    return {"name": path.name, "content": path.read_text(encoding="utf-8", errors="replace")}


def write_note(project_id: str, name: str, content: str) -> dict:
    if len(content.encode("utf-8")) > _MAX_BYTES:
        raise ValueError("note is too large")
    path = notes_dir(project_id) / safe_name(name)
    path.write_text(content.rstrip() + "\n", encoding="utf-8")
    return {"name": path.name, "size": path.stat().st_size, "path": str(path)}


def delete_note(project_id: str, name: str) -> dict:
    path = notes_dir(project_id) / safe_name(name)
    if path.is_file():
        path.unlink()
        return {"ok": True, "name": path.name}
    return {"ok": False, "name": path.name}
