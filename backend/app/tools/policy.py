"""Path, secret, command, size and budget policy for DevUI tools."""
from __future__ import annotations

import hashlib
import json
import os
import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

SECRET_NAMES = re.compile(r"(^\.env($|\.)|\.pem$|\.key$|^id_[a-z0-9]+$)", re.IGNORECASE)
IGNORE_DIRS = {".git", "node_modules", "dist", ".venv", "__pycache__", ".ai", ".pytest_cache", ".mypy_cache", ".ruff_cache", ".turbo", ".next", ".cache"}
MAX_WRITE_BYTES = 256 * 1024
MAX_COMMAND_BYTES = 2048
MAX_SEARCH_RESULTS = 50

class ToolDenied(PermissionError):
    pass

class PathEscape(ToolDenied):
    pass

class ApprovalRequired(ToolDenied):
    pass

class BudgetExceeded(ToolDenied):
    pass

def is_secret_name(path: Path | str) -> bool:
    name = path.name if isinstance(path, Path) else Path(path).name
    if name == ".env.example":
        return False
    return bool(SECRET_NAMES.search(name))

def is_secret_path(path: Path) -> bool:
    return any(is_secret_name(part) for part in path.parts)

def args_hash(args: dict[str, Any]) -> str:
    return hashlib.sha256(json.dumps(args, sort_keys=True, default=str).encode()).hexdigest()

def wrap_untrusted(source: str, content: str) -> str:
    return f"<untrusted source={json.dumps(source)}>\n{content}\n</untrusted>"

def scrub_env(env: dict[str, str] | None = None) -> dict[str, str]:
    source = dict(os.environ if env is None else env)
    return {k: v for k, v in source.items() if not re.search(r"(KEY|TOKEN|SECRET|PASSWORD|DATABASE_URL|CLIENT_CENTER)", k, re.IGNORECASE)}

class Workspace:
    def __init__(self, root: str | Path, extra_roots: list[str] | None = None) -> None:
        self.root = Path(root).resolve()
        self.extra_roots = [Path(p).resolve() for p in (extra_roots or [])]

    def resolve(self, relative: str, *, write: bool = False) -> Path:
        if not relative or not str(relative).strip():
            raise PathEscape("empty path")
        candidate = Path(str(relative))
        if candidate.is_absolute():
            raise PathEscape("absolute paths are rejected")
        target = (self.root / candidate).resolve()
        roots = [self.root] + ([] if write else self.extra_roots)
        if not any(target == root or target.is_relative_to(root) for root in roots):
            raise PathEscape("path escapes project root")
        if target.is_relative_to(self.root):
            if is_secret_path(target.relative_to(self.root)):
                raise PathEscape("secret path is not readable")
        elif is_secret_path(target):
            raise PathEscape("secret path is not readable")
        return target

    def relative(self, path: Path) -> str:
        try:
            return str(path.relative_to(self.root))
        except ValueError:
            return str(path)

@dataclass
class TurnBudget:
    max_calls: int = 12
    max_output_bytes: int = 64 * 1024
    calls: int = 0
    output_bytes: int = 0
    started_at: float = field(default_factory=time.time)

    def consume_call(self) -> None:
        if self.calls >= self.max_calls:
            raise BudgetExceeded(f"tool call budget exceeded ({self.max_calls})")
        self.calls += 1

    def consume_output(self, data: str) -> None:
        self.output_bytes += len(data.encode())
        if self.output_bytes > self.max_output_bytes:
            raise BudgetExceeded(f"tool output budget exceeded ({self.max_output_bytes})")

def command_allowed(argv: list[str], patterns: list[str]) -> bool:
    if not argv or len(" ".join(argv).encode()) > MAX_COMMAND_BYTES:
        return False
    executable = Path(argv[0]).name
    return executable in set(patterns)

def load_projects(config_dir: str) -> list[dict[str, Any]]:
    path = Path(config_dir) / "projects.json"
    if not path.exists():
        return []
    return json.loads(path.read_text(encoding="utf-8"))

def project_root(config_dir: str, project_id: str) -> Path:
    for project in load_projects(config_dir):
        if project.get("project_id") == project_id:
            return Path(project["path"]).resolve()
    raise ToolDenied(f"unknown project: {project_id}")
