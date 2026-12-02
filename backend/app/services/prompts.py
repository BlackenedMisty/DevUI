"""Prompt and command files from the shared capability roots."""
from __future__ import annotations

import base64
import time
from pathlib import Path

from app.core.config import settings

SUFFIXES = {".md", ".toml", ".txt", ".yaml", ".yml", ".json"}
MAX_BYTES = 256 * 1024
_CACHE: dict = {"at": 0.0, "items": []}


def _roots() -> list[Path]:
    roots: list[Path] = []
    for raw in (settings.always_read_dirs or "").split(","):
        base = Path(raw).expanduser()
        if not base.is_dir():
            continue
        for candidate in (
            base / "prompts",
            base / "commands",
            base / "agent-skills" / "prompts",
            base / "agent-skills" / "commands",
            base / ".claude" / "commands",
            base / ".gemini" / "commands",
        ):
            if candidate.is_dir() and candidate not in roots:
                roots.append(candidate)
    return roots


def _encode(path: Path) -> str:
    return base64.urlsafe_b64encode(str(path).encode("utf-8")).decode("ascii").rstrip("=")


def _decode(value: str) -> Path | None:
    try:
        padded = value + "=" * (-len(value) % 4)
        path = Path(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8")).resolve()
    except Exception:
        return None
    for root in _roots():
        try:
            path.relative_to(root.resolve())
            return path
        except ValueError:
            continue
    return None


def _description(path: Path) -> str:
    try:
        with path.open("r", encoding="utf-8", errors="replace") as handle:
            lines = handle.read(4096).splitlines()
    except OSError:
        return ""
    for line in lines:
        text = line.strip()
        if not text or text.startswith("#") or text.startswith("[") or text.startswith("//"):
            continue
        if text in {"---", "***", "___"} or set(text) <= set("-*_ "):
            continue
        if text.lower().startswith("description"):
            _, _, value = text.partition("=")
            return value.strip().strip('"').strip("'")[:200]
        if text.lower().startswith(("name", "license", "version", "metadata")):
            continue
        return text[:200]
    return ""


def _all_prompts() -> list[dict]:
    if _CACHE["items"] and time.time() - float(_CACHE["at"]) < 60:
        return _CACHE["items"]
    items: list[dict] = []
    seen: set[str] = set()
    for root in _roots():
        for path in sorted(root.rglob("*")):
            if not path.is_file() or path.suffix.lower() not in SUFFIXES:
                continue
            key = str(path.resolve())
            if key in seen:
                continue
            seen.add(key)
            items.append({
                "id": _encode(path.resolve()),
                "name": path.stem,
                "file": str(path.relative_to(root)),
                "source": root.name,
                "description": _description(path),
            })
            if len(items) >= 4000:
                break
        if len(items) >= 4000:
            break
    _CACHE["at"] = time.time()
    _CACHE["items"] = items
    return items


def list_prompts(query: str = "", limit: int = 400) -> list[dict]:
    needle = query.lower().strip()
    items = _all_prompts()
    if needle:
        items = [item for item in items if needle in f"{item['name']} {item['file']} {item['description']}".lower()]
    return items[:max(1, min(limit, 4000))]


def read_prompt(prompt_id: str) -> dict | None:
    path = _decode(prompt_id)
    if not path or not path.is_file() or path.suffix.lower() not in SUFFIXES:
        return None
    if path.stat().st_size > MAX_BYTES:
        return None
    content = path.read_text(encoding="utf-8", errors="replace")
    if path.suffix.lower() == ".toml":
        try:
            import tomllib
            data = tomllib.loads(content)
            content = str(data.get("template") or data.get("prompt") or data.get("description") or content)
        except Exception:
            pass
    return {"id": prompt_id, "name": path.stem, "path": str(path), "content": content}
