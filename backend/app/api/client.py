from __future__ import annotations
from fastapi import APIRouter, HTTPException
from app.db import pool
from app.services import cc_job_store as store

router = APIRouter(prefix="/api/client")

@router.get("/requests")
async def requests(state: str = "approved"):
    p = await pool()
    rows = await p.fetch("""
      SELECT r.*, c.name AS client_name, j.id AS job_id, j.phase AS job_phase
      FROM public.requests r JOIN public.clients c ON c.id=r.client_id
      LEFT JOIN LATERAL (SELECT id, phase FROM public.jobs WHERE request_id=r.id ORDER BY id DESC LIMIT 1) j ON true
      WHERE r.state=$1 ORDER BY r.created_at DESC""", state)
    return {"items": [dict(r) for r in rows]}

@router.post("/jobs/{request_id}/start")
async def start(request_id: int, body: dict | None = None):
    try: return {"ok": True, "job": await store.start_job(request_id)}
    except ValueError as exc: raise HTTPException(409, str(exc))

@router.get("/jobs/{job_id}")
async def job(job_id: int):
    row = await store.get_job(job_id)
    if not row: raise HTTPException(404, "job not found")
    return row

@router.post("/jobs/{job_id}/plan/approve")
async def approve_plan(job_id: int, body: dict):
    plan_md = str(body.get("plan_md", "")).strip()
    if not plan_md: raise HTTPException(400, "plan_md is required")
    try: return {"ok": True, "job": await store.approve_plan(job_id, plan_md)}
    except ValueError as exc: raise HTTPException(409, str(exc))

@router.post("/jobs/{job_id}/push")
async def push(job_id: int, body: dict):
    if not body.get("confirm"): raise HTTPException(409, "owner confirm=true required")
    commit_sha = str(body.get("commit_sha", ""))
    if len(commit_sha) != 40 or any(c not in "0123456789abcdef" for c in commit_sha.lower()): raise HTTPException(400, "commit_sha must be 40 hex")
    test_result = body.get("test_result") or {}
    if test_result.get("test_failed_count", 1) != 0: raise HTTPException(409, "tests failed")
    try: return {"ok": True, "job": await store.push_complete(job_id, commit_sha, test_result, body.get("comment"), body.get("branch"))}
    except ValueError as exc: raise HTTPException(409, str(exc))

@router.post("/jobs/{job_id}/retry")
async def retry(job_id: int, body: dict | None = None):
    try: return {"ok": True, "job": await store.retry_job(job_id, str((body or {}).get("target_phase", "in_progress")))}
    except ValueError as exc: raise HTTPException(409, str(exc))

@router.post("/jobs/{job_id}/cancel")
async def cancel(job_id: int, body: dict | None = None):
    try: return {"ok": True, "job": await store.cancel_job(job_id, (body or {}).get("reason"))}
    except ValueError as exc: raise HTTPException(409, str(exc))
