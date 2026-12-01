"""DevUI tool registry. Risk classes and mode exposure are enforced by policy."""
from __future__ import annotations
from typing import Any

READ = "READ"
WRITE = "WRITE"
EXEC = "EXEC"
GIT_LOCAL = "GIT-LOCAL"
GIT_PUSH = "GIT-PUSH"
DESTRUCTIVE = "DESTRUCTIVE"
JOB_WRITE = "JOB-WRITE"
DELEGATE = "DELEGATE"

TOOL_SPECS: dict[str, dict[str, Any]] = {
    "file.read": {"risk": READ, "description": "Read a file inside the active project.", "parameters": {"type": "object", "properties": {"path": {"type": "string"}, "start": {"type": "integer"}, "end": {"type": "integer"}}, "required": ["path"]}},
    "search": {"risk": READ, "description": "Search text in the active project.", "parameters": {"type": "object", "properties": {"query": {"type": "string"}, "glob": {"type": "string"}}, "required": ["query"]}},
    "rag.search": {"risk": READ, "description": "Search the project RAG index.", "parameters": {"type": "object", "properties": {"query": {"type": "string"}, "top_k": {"type": "integer"}}, "required": ["query"]}},
    "rag.index": {"risk": WRITE, "description": "Build or refresh the project RAG index.", "parameters": {"type": "object", "properties": {"force": {"type": "boolean"}}}},
    "skills.list": {"risk": READ, "description": "List DevUI skills.", "parameters": {"type": "object", "properties": {}}},
    "skill.read": {"risk": READ, "description": "Read a DevUI skill.", "parameters": {"type": "object", "properties": {"name": {"type": "string"}}, "required": ["name"]}},
    "git.status": {"risk": READ, "description": "Show git status.", "parameters": {"type": "object", "properties": {}}},
    "git.diff": {"risk": READ, "description": "Show git diff.", "parameters": {"type": "object", "properties": {}}},
    "file.write": {"risk": WRITE, "description": "Write a file inside the active project. Approval shows a diff.", "parameters": {"type": "object", "properties": {"path": {"type": "string"}, "content": {"type": "string"}}, "required": ["path", "content"]}},
    "file.patch": {"risk": WRITE, "description": "Replace text in a file inside the active project. Approval shows a diff.", "parameters": {"type": "object", "properties": {"path": {"type": "string"}, "search": {"type": "string"}, "replace": {"type": "string"}}, "required": ["path", "search", "replace"]}},
    "file.delete": {"risk": DESTRUCTIVE, "description": "Delete a file inside the active project.", "parameters": {"type": "object", "properties": {"path": {"type": "string"}}, "required": ["path"]}},
    "git.reset_hard": {"risk": DESTRUCTIVE, "description": "Discard all working-tree changes with git reset --hard. Always approval.", "parameters": {"type": "object", "properties": {}}},
    "shell.exec": {"risk": EXEC, "description": "Run an allowlisted command with no shell, inside the project.", "parameters": {"type": "object", "properties": {"argv": {"type": "array", "items": {"type": "string"}}, "cwd": {"type": "string"}, "timeout_seconds": {"type": "integer"}}, "required": ["argv"]}},
    "git.add": {"risk": GIT_LOCAL, "description": "Stage files.", "parameters": {"type": "object", "properties": {"paths": {"type": "array", "items": {"type": "string"}}}, "required": ["paths"]}},
    "git.commit": {"risk": GIT_LOCAL, "description": "Commit staged files.", "parameters": {"type": "object", "properties": {"message": {"type": "string"}}, "required": ["message"]}},
    "git.push": {"risk": GIT_PUSH, "description": "Push to the mapped remote. Owner Gate E only; never automatic.", "parameters": {"type": "object", "properties": {"remote": {"type": "string"}, "branch": {"type": "string"}}}},
    "delegate.ask": {"risk": DELEGATE, "description": "Ask a READ-only subagent using a model alias such as claude, gemma, deepseek, coder, nemotron or lfm.", "parameters": {"type": "object", "properties": {"prompt": {"type": "string"}, "lane": {"type": "string"}, "model": {"type": "string"}}, "required": ["prompt"]}},
    "job.set_phase": {"risk": JOB_WRITE, "description": "Set a Client Center job phase for an owner-started job.", "parameters": {"type": "object", "properties": {"job_id": {"type": "integer"}, "phase": {"type": "string"}, "plan_md": {"type": "string"}, "commit_sha": {"type": "string"}, "test_result": {"type": "object"}}, "required": ["job_id", "phase"]}},
    "job.set_request_state": {"risk": JOB_WRITE, "description": "Set a Client Center request state.", "parameters": {"type": "object", "properties": {"request_id": {"type": "integer"}, "new_state": {"type": "string"}, "comment": {"type": "string"}, "test_result": {"type": "object"}}, "required": ["request_id", "new_state"]}},
}

MODE_EXPOSURE = {
    "PLAN": {READ, DELEGATE, JOB_WRITE},
    "REVIEW": {READ, DELEGATE},
    "BUILD": {READ, WRITE, EXEC, GIT_LOCAL, GIT_PUSH, DESTRUCTIVE, DELEGATE, JOB_WRITE},
}

APPROVAL_RISKS = {WRITE, EXEC, GIT_LOCAL, GIT_PUSH, DESTRUCTIVE}
OWNER_ONLY = {GIT_PUSH}

def spec(name: str) -> dict[str, Any] | None:
    return TOOL_SPECS.get(name)

def risk(name: str) -> str | None:
    item = TOOL_SPECS.get(name)
    return item["risk"] if item else None

def exposed(mode: str) -> list[dict[str, Any]]:
    allowed = MODE_EXPOSURE.get(mode.upper(), MODE_EXPOSURE["PLAN"])
    return [{"name": name, "risk": item["risk"], "description": item["description"], "parameters": item.get("parameters", {})}
            for name, item in TOOL_SPECS.items() if item["risk"] in allowed]

def needs_approval(name: str) -> bool:
    return risk(name) in APPROVAL_RISKS
