from __future__ import annotations
import json
from typing import Any
from app.db import pool

ALLOWED_REQUEST_TRANSITIONS = {
    ("approved", "in_progress"), ("in_progress", "code_complete"),
    ("in_progress", "failed_build"), ("failed_build", "in_progress"),
}

JOB_PHASES = {"planning", "awaiting_plan_approval", "building", "testing", "done", "failed_build", "failed", "cancelled", "failed_deploy"}

async def get_job(job_id: int) -> dict | None:
    p = await pool(); row = await p.fetchrow("SELECT * FROM public.jobs WHERE id=$1", job_id); return dict(row) if row else None

async def get_job_for_request(request_id: int) -> dict | None:
    p = await pool(); row = await p.fetchrow("SELECT * FROM public.jobs WHERE request_id=$1 ORDER BY id DESC LIMIT 1", request_id); return dict(row) if row else None

async def list_approved_requests() -> list[dict]:
    p = await pool(); rows = await p.fetch("""
      SELECT r.*, c.name AS client_name, j.id AS job_id, j.phase AS job_phase
      FROM public.requests r JOIN public.clients c ON c.id=r.client_id
      LEFT JOIN LATERAL (SELECT id, phase FROM public.jobs WHERE request_id=r.id ORDER BY id DESC LIMIT 1) j ON true
      WHERE r.state='approved' ORDER BY r.created_at DESC""")
    return [dict(r) for r in rows]

async def start_job(request_id: int) -> dict:
    p = await pool()
    async with p.acquire() as conn:
        async with conn.transaction():
            request = await conn.fetchrow("SELECT * FROM public.requests WHERE id=$1 FOR UPDATE", request_id)
            if not request: raise ValueError("request not found")
            if request["state"] != "approved": raise ValueError(f"request is {request['state']}, not approved")
            job = await conn.fetchrow("SELECT * FROM public.jobs WHERE request_id=$1 ORDER BY id DESC LIMIT 1", request_id)
            if job:
                job = await conn.fetchrow("UPDATE public.jobs SET phase='planning', started_at=now(), updated_at=now() WHERE id=$1 RETURNING *", job["id"])
            else:
                job = await conn.fetchrow("INSERT INTO public.jobs(client_id,request_id,phase,started_at) VALUES($1,$2,'planning',now()) RETURNING *", request["client_id"], request_id)
            await conn.execute("UPDATE public.requests SET state='in_progress', updated_at=now() WHERE id=$1", request_id)
            return dict(job)

async def set_job_phase(job_id: int, phase: str, plan_md: str | None = None, branch: str | None = None, commit_sha: str | None = None, test_result: dict | None = None, comment: str | None = None, pushed: bool | None = None, push_actor: str | None = None) -> dict:
    if phase not in JOB_PHASES: raise ValueError(f"invalid phase: {phase}")
    p = await pool()
    row = await p.fetchrow("""
        UPDATE public.jobs SET phase=$2,
          plan_md=COALESCE($3,plan_md), branch=COALESCE($4,branch),
          commit_sha=COALESCE($5,commit_sha), test_result=COALESCE($6::jsonb,test_result),
          comment=COALESCE($7,comment), pushed=COALESCE($8,pushed), push_actor=COALESCE($9,push_actor),
          pushed_at=CASE WHEN $8 THEN now() ELSE pushed_at END,
          finished_at=CASE WHEN $2 IN ('done','failed','cancelled','failed_deploy') THEN now() ELSE finished_at END,
          updated_at=now()
        WHERE id=$1 RETURNING *""", job_id, phase, plan_md, branch, commit_sha, json.dumps(test_result) if test_result is not None else None, comment, pushed, push_actor)
    if not row: raise ValueError("job not found")
    return dict(row)

async def set_request_state(request_id: int, new_state: str, comment: str | None = None, test_result: dict | None = None) -> dict:
    p = await pool()
    current = await p.fetchval("SELECT state FROM public.requests WHERE id=$1", request_id)
    if (current, new_state) not in ALLOWED_REQUEST_TRANSITIONS: raise ValueError(f"refused transition {current}->{new_state}")
    row = await p.fetchrow("UPDATE public.requests SET state=$2, updated_at=now() WHERE id=$1 RETURNING *", request_id, new_state)
    return dict(row)

async def approve_plan(job_id: int, plan_md: str) -> dict:
    return await set_job_phase(job_id, "building", plan_md=plan_md)

async def push_complete(job_id: int, commit_sha: str, test_result: dict, comment: str | None = None, branch: str | None = None) -> dict:
    job = await get_job(job_id)
    if not job: raise ValueError("job not found")
    if job["phase"] != "done": raise ValueError(f"job is {job['phase']}, not done")
    if test_result.get("test_failed_count", 1) != 0: raise ValueError("tests failed")
    updated = await set_job_phase(job_id, "done", commit_sha=commit_sha, test_result=test_result, comment=comment, branch=branch, pushed=True, push_actor="owner")
    request = await p_state_for(job["request_id"])
    if request == "in_progress":
        await set_request_state(job["request_id"], "code_complete")
    return updated

async def retry_job(job_id: int, target_phase: str = "in_progress") -> dict:
    job = await get_job(job_id)
    if not job: raise ValueError("job not found")
    if job["phase"] not in {"failed_build", "failed", "cancelled"} and target_phase != "deploying": raise ValueError(f"job is {job['phase']}, not retryable")
    updated = await set_job_phase(job_id, "building" if target_phase == "in_progress" else target_phase)
    if job["phase"] == "failed_build":
        await set_request_state(job["request_id"], "in_progress")
    return updated

async def cancel_job(job_id: int, reason: str | None = None) -> dict:
    return await set_job_phase(job_id, "cancelled", comment=reason)

async def p_state_for(request_id: int) -> str | None:
    p = await pool(); return await p.fetchval("SELECT state FROM public.requests WHERE id=$1", request_id)
