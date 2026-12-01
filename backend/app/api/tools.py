from __future__ import annotations
import json
from pathlib import Path
from typing import Any
from fastapi import APIRouter, HTTPException
from app.core.config import settings
from app.services.gates import gates
from app.tools import dispatcher, registry
from app.tools.policy import ToolDenied

router = APIRouter()

def _context(body: dict[str, Any]) -> dict[str, Any]:
    mode = str(body.get("mode", "PLAN")).upper()
    project_id = body.get("project_id")
    if not project_id: raise HTTPException(400, "project_id is required")
    projects = json.loads((Path(settings.config_dir) / "projects.json").read_text(encoding="utf-8"))
    project = next((p for p in projects if p.get("project_id") == project_id), None)
    if not project: raise HTTPException(400, f"unknown project: {project_id}")
    root = project.get("path")
    extra = project.get("extra_read_dirs", [])
    if not root: raise HTTPException(400, f"project has no path: {project_id}")
    return {"mode": mode, "profile": body.get("profile", "default"), "project_id": project_id, "job_id": body.get("job_id"), "turn_id": body.get("turn_id"), "root": str(Path(root).resolve()), "extra_roots": extra, "owner_confirm": bool(body.get("confirm")), "budget": None}

@router.get("/api/tools")
async def list_tools(mode: str = "PLAN"):
    return {"mode": mode.upper(), "tools": registry.exposed(mode)}

@router.post("/api/tools/execute")
async def execute_tool(body: dict[str, Any]):
    name = str(body.get("tool", ""))
    args = body.get("args") or {}
    ctx = _context(body)
    try:
        pre = dispatcher.preflight(name, args, ctx)
        if pre["requires_approval"]:
            gate = gates.create(tool=name, args=args, risk=pre["risk"], preview=pre["preview"], mode=ctx["mode"], project_id=ctx.get("project_id"), job_id=ctx.get("job_id"), context=ctx)
            return {"ok": True, "status": "pending", "gate": gates._row(gate), "preview": pre["preview"]}
        result = await dispatcher.execute(name, args, {**ctx, "approved": False})
        return {"ok": True, "status": "done", "result": result, "preview": pre["preview"]}
    except ToolDenied as exc:
        return {"ok": False, "status": "denied", "error": str(exc)}

@router.get("/api/gates")
async def list_gates(status: str | None = None):
    return {"gates": gates.list(status)}

@router.get("/api/gates/{gate_id}")
async def get_gate(gate_id: str):
    gate = gates.get(gate_id)
    if not gate: raise HTTPException(404, "gate not found")
    return gates._row(gate)

@router.post("/api/gates/{gate_id}/approve")
async def approve_gate(gate_id: str, body: dict[str, Any] | None = None):
    body = body or {}
    gate = gates.get(gate_id)
    if not gate: raise HTTPException(404, "gate not found")
    gates.approve(gate_id, confirm=bool(body.get("confirm")))
    gate = gates.get(gate_id)
    if gate.status != "approved":
        return {"ok": False, "status": gate.status, "gate": gates._row(gate)}
    ctx = dict(gate.context or {})
    ctx["approved"] = True
    ctx["owner_confirm"] = bool(body.get("confirm"))
    try:
        result = await dispatcher.execute(gate.tool, gate.args, ctx)
        gates.finish(gate_id, result)
        return {"ok": bool(result.get("ok", True)), "status": "executed", "gate": gates._row(gate), "result": result}
    except Exception as exc:
        gates.finish(gate_id, {"ok": False, "error": str(exc)}, "failed")
        return {"ok": False, "status": "failed", "gate": gates._row(gate), "error": str(exc)}

@router.post("/api/gates/{gate_id}/deny")
async def deny_gate(gate_id: str, body: dict[str, Any] | None = None):
    try: gate = gates.deny(gate_id, str((body or {}).get("reason", "denied by owner")))
    except KeyError: raise HTTPException(404, "gate not found")
    return {"ok": True, "status": gate.status, "gate": gates._row(gate)}

@router.post("/api/gates/{gate_id}/edit")
async def edit_gate(gate_id: str, body: dict[str, Any]):
    gate = gates.get(gate_id)
    if not gate: raise HTTPException(404, "gate not found")
    if gate.status != "pending": return {"ok": False, "status": gate.status}
    gate.args = body.get("args") or gate.args
    ctx = dict(gate.context or {}); ctx["approved"] = True
    try:
        pre = dispatcher.preflight(gate.tool, gate.args, ctx)
        gate.preview = pre["preview"]
        result = await dispatcher.execute(gate.tool, gate.args, ctx)
        gates.finish(gate_id, result)
        return {"ok": bool(result.get("ok", True)), "status": "executed", "gate": gates._row(gate), "result": result}
    except Exception as exc:
        gates.finish(gate_id, {"ok": False, "error": str(exc)}, "failed")
        return {"ok": False, "status": "failed", "error": str(exc)}

@router.post("/api/tools/stop")
async def stop_tools():
    denied = gates.stop(); return {"ok": True, "denied": denied}

@router.post("/api/tools/resume")
async def resume_tools():
    gates.clear_stop(); return {"ok": True}
