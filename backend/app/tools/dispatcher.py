"""DevUI tool preflight + execution. No shell, path containment, approval gates."""
from __future__ import annotations

import asyncio
import difflib
import json
import os
from pathlib import Path
from typing import Any

from app.core.config import settings
from app.services.audit import audit
from app.services.context import observe_tool_call
from app.services.gates import gates
from app.tools import registry
from app.tools.policy import (
    ApprovalRequired, BudgetExceeded, PathEscape, ToolDenied, TurnBudget, Workspace,
    args_hash, command_allowed, is_secret_path, scrub_env, wrap_untrusted,
)

class ToolContext(dict):
    pass

def _profile(name: str) -> dict[str, Any]:
    path = Path(settings.config_dir) / "profiles" / f"{name}.json"
    if not path.exists():
        return {"allow": list(registry.TOOL_SPECS)}
    return json.loads(path.read_text(encoding="utf-8"))

def _workspace(ctx: dict[str, Any]) -> Workspace:
    root = ctx.get("root")
    if not root:
        raise ToolDenied("project root is required")
    return Workspace(root, ctx.get("extra_roots") or [])

def _preview_write(target: Path, content: str) -> str:
    old = target.read_text(encoding="utf-8", errors="replace") if target.exists() else ""
    diff = difflib.unified_diff(old.splitlines(True), content.splitlines(True), fromfile=str(target), tofile=str(target))
    return "".join(diff)[:20000] or "(new empty file)"

def _validate(name: str, args: dict[str, Any], ws: Workspace) -> tuple[Path | None, str]:
    risk = registry.risk(name)
    if name in {"file.read", "file.write", "file.patch", "file.delete"}:
        target = ws.resolve(str(args.get("path", "")), write=name != "file.read")
        if name == "file.write":
            content = str(args.get("content", ""))
            if len(content.encode()) > 256 * 1024: raise ToolDenied("write exceeds 256 KB")
            return target, _preview_write(target, content)
        if name == "file.patch":
            search = str(args.get("search", "")); replace = str(args.get("replace", ""))
            if not search: raise ToolDenied("search is required")
            if not target.exists(): raise ToolDenied("file not found")
            old = target.read_text(encoding="utf-8")
            if search not in old: raise ToolDenied("search text not found")
            return target, _preview_write(target, old.replace(search, replace, 1))
        if name == "file.delete":
            return target, f"delete {target}"
        return target, f"read {target}"
    if name == "shell.exec":
        argv = args.get("argv")
        if not isinstance(argv, list) or not all(isinstance(x, str) for x in argv):
            raise ToolDenied("argv must be a list of strings")
        allow = json.loads((Path(settings.config_dir) / "allowlist.json").read_text(encoding="utf-8"))
        if not command_allowed(argv, allow.get("exec", {}).get("patterns", [])):
            raise ToolDenied(f"command not allowlisted: {argv[0]}")
        cwd = ws.resolve(str(args.get("cwd", ".")), write=False)
        if not cwd.is_dir(): raise ToolDenied("cwd is not a directory")
        return cwd, f"cwd: {cwd}\nargv: {json.dumps(argv)}"
    if name == "git.add":
        paths = args.get("paths") or []
        if not isinstance(paths, list): raise ToolDenied("paths must be a list")
        for p in paths: ws.resolve(str(p), write=True)
        return None, f"git add -- {' '.join(map(str, paths))}"
    if name == "git.commit":
        if not str(args.get("message", "")).strip(): raise ToolDenied("commit message is required")
        return None, f"git commit -m {args.get('message')!r}"
    if name == "git.push":
        if not args.get("remote"): args["remote"] = "origin"
        if not args.get("branch"): args["branch"] = "main"
        return None, f"git push {args['remote']} {args['branch']}"
    if name == "git.reset_hard":
        return None, "git reset --hard (discards working tree)"
    if name == "search":
        if not str(args.get("query", "")).strip(): raise ToolDenied("query is required")
        return None, f"search {args.get('query')!r}"
    if name == "skill.read":
        skill = str(args.get("name", ""))
        if not skill or "/" in skill or ".." in skill: raise ToolDenied("invalid skill name")
        return None, f"skill {skill}"
    if name == "delegate.ask":
        if not str(args.get("prompt", "")).strip(): raise ToolDenied("prompt is required")
        return None, "delegate.ask (READ-only subagent)"
    if name in {"job.set_phase", "job.set_request_state"}:
        if not args.get("job_id") and not args.get("request_id"): raise ToolDenied("job_id/request_id is required")
        return None, f"{name} {args}"
    return None, name

def preflight(name: str, args: dict[str, Any], ctx: dict[str, Any]) -> dict[str, Any]:
    if gates.stopped:
        raise ToolDenied("tools are stopped")
    item = registry.spec(name)
    if not item: raise ToolDenied(f"unknown tool: {name}")
    mode = str(ctx.get("mode", "PLAN")).upper()
    if item["risk"] not in registry.MODE_EXPOSURE.get(mode, set()):
        raise ToolDenied(f"{name} is not exposed in {mode} mode")
    profile = _profile(str(ctx.get("profile", "default")))
    if name not in set(profile.get("allow", registry.TOOL_SPECS)):
        raise ToolDenied(f"{name} is not allowed by profile {ctx.get('profile', 'default')}")
    if name == "git.push" and not ctx.get("owner_confirm"):
        raise ToolDenied("git push requires owner Gate E")
    ws = _workspace(ctx)
    target, preview = _validate(name, args, ws)
    requires = registry.needs_approval(name)
    audit({"event": "tool.preflight", "tool": name, "risk": item["risk"], "mode": mode, "project_id": ctx.get("project_id"), "job_id": ctx.get("job_id"), "args_hash": args_hash(args), "decision": "approval_required" if requires else "allowed"})
    return {"ok": True, "tool": name, "risk": item["risk"], "requires_approval": requires, "preview": preview, "mode": mode, "target": str(target) if target else None}

async def execute(name: str, args: dict[str, Any], ctx: dict[str, Any]) -> dict[str, Any]:
    item = registry.spec(name)
    if not item: raise ToolDenied(f"unknown tool: {name}")
    mode = str(ctx.get("mode", "PLAN")).upper()
    if item["risk"] not in registry.MODE_EXPOSURE.get(mode, set()):
        raise ToolDenied(f"{name} is not exposed in {mode} mode")
    if item["risk"] in registry.APPROVAL_RISKS and not ctx.get("approved"):
        raise ApprovalRequired(f"{name} requires owner approval")
    if name == "git.push" and not ctx.get("owner_confirm"):
        raise ToolDenied("git push requires owner Gate E")
    observe_tool_call(ctx.get("turn_id"), name, args)
    ws = _workspace(ctx)
    target, _ = _validate(name, args, ws)
    budget: TurnBudget | None = ctx.get("budget")
    if budget: budget.consume_call()
    result = await _dispatch(name, args, ctx, ws, target)
    payload = json.dumps(result, default=str)
    if budget: budget.consume_output(payload)
    audit({"event": "tool.execute", "tool": name, "risk": item["risk"], "mode": mode, "project_id": ctx.get("project_id"), "job_id": ctx.get("job_id"), "args_hash": args_hash(args), "decision": "executed", "ok": bool(result.get("ok", True))})
    return result

async def _dispatch(name: str, args: dict[str, Any], ctx: dict[str, Any], ws: Workspace, target: Path | None) -> dict[str, Any]:
    if name == "file.read":
        lines = target.read_text(encoding="utf-8", errors="replace").splitlines()
        total = len(lines)
        start = max(1, int(args.get("start") or 1))
        end = total if args.get("full") else min(total, int(args.get("end") or (start + 199)))
        chunk = "\n".join(lines[start - 1:end])[:65536]
        return {
            "ok": True, "untrusted": True, "source": ws.relative(target),
            "content": wrap_untrusted(f"{ws.relative(target)}:{start}-{end}", chunk),
            "start": start, "end": end, "total_lines": total, "truncated": end < total,
            "hint": "Use start/end or full=true to read the rest." if end < total else None,
        }
    if name == "search":
        return _search(ws, str(args["query"]), args.get("glob"))
    if name == "rag.search":
        from app.services import rag
        result = await rag.search(str(ctx.get("project_id", "")), str(args["query"]), args.get("top_k"))
        return {**result, "untrusted": True}
    if name == "rag.index":
        from app.services import rag
        result = await rag.index_project(str(ctx.get("project_id", "")), bool(args.get("force")))
        return {**result, "untrusted": False}
    if name == "skills.list":
        from app.services import skills
        return {"ok": True, "untrusted": True, "skills": skills.list_skills()}
    if name == "skill.read":
        from app.services import skills
        item = skills.read_skill(str(args["name"]))
        if not item: return {"ok": False, "error": "skill not found"}
        return {"ok": True, "untrusted": True, "content": wrap_untrusted(item["path"], item["content"])}
    if name == "git.status":
        return await _run_command(["git", "status", "--short"], ws.root, 60)
    if name == "git.diff":
        return await _run_command(["git", "diff", "--"], ws.root, 60)
    if name == "file.write":
        target.parent.mkdir(parents=True, exist_ok=True); target.write_text(str(args["content"]), encoding="utf-8")
        return {"ok": True, "path": ws.relative(target), "bytes": target.stat().st_size}
    if name == "file.patch":
        old = target.read_text(encoding="utf-8"); target.write_text(old.replace(str(args["search"]), str(args["replace"]), 1), encoding="utf-8")
        return {"ok": True, "path": ws.relative(target)}
    if name == "file.delete":
        target.unlink(); return {"ok": True, "path": ws.relative(target)}
    if name == "shell.exec":
        timeout = int(args.get("timeout_seconds") or 120)
        return await _run_command(list(args["argv"]), target or ws.root, min(timeout, 1800))
    if name == "git.add":
        return await _run_command(["git", "add", "--", *map(str, args["paths"])], ws.root, 60)
    if name == "git.commit":
        return await _run_command(["git", "commit", "-m", str(args["message"])], ws.root, 120)
    if name == "git.push":
        return await _run_command(["git", "push", str(args.get("remote", "origin")), str(args.get("branch", "main"))], ws.root, 300)
    if name == "git.reset_hard":
        return await _run_command(["git", "reset", "--hard"], ws.root, 120)
    if name == "delegate.ask":
        from app.services import subagents
        return await subagents.ask(str(args["prompt"]), str(args.get("lane", "nas")), args.get("model"))
    if name == "job.set_phase":
        from app.services import cc_job_store
        return await cc_job_store.set_job_phase(int(args["job_id"]), str(args["phase"]), plan_md=args.get("plan_md"), commit_sha=args.get("commit_sha"), test_result=args.get("test_result"))
    if name == "job.set_request_state":
        from app.services import cc_job_store
        return await cc_job_store.set_request_state(int(args["request_id"]), str(args["new_state"]), comment=args.get("comment"), test_result=args.get("test_result"))
    return {"ok": False, "error": f"no handler for {name}"}

def _search(ws: Workspace, query: str, glob: str | None) -> dict[str, Any]:
    hits = []
    for path in ws.root.rglob(glob or "*"):
        if not path.is_file() or any(part in {".git", "node_modules", "dist", ".venv", "__pycache__", ".ai"} for part in path.parts): continue
        if is_secret_path(path): continue
        try:
            for number, line in enumerate(path.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
                if query in line:
                    hits.append({"path": ws.relative(path), "line": number, "text": line[:500]})
                    if len(hits) >= 50: return {"ok": True, "untrusted": True, "hits": hits}
        except OSError: continue
    return {"ok": True, "untrusted": True, "hits": hits}

async def _run_command(argv: list[str], cwd: Path, timeout: int) -> dict[str, Any]:
    try:
        proc = await asyncio.create_subprocess_exec(*argv, cwd=str(cwd), env=scrub_env(), stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
        try:
            out, err = await asyncio.wait_for(proc.communicate(), timeout=timeout)
        except asyncio.TimeoutError:
            proc.kill(); await proc.wait(); return {"ok": False, "error": "command timed out", "code": None}
        return {"ok": proc.returncode == 0, "code": proc.returncode, "stdout": out.decode(errors="replace")[:65536], "stderr": err.decode(errors="replace")[:65536]}
    except FileNotFoundError as exc:
        return {"ok": False, "error": str(exc)}
