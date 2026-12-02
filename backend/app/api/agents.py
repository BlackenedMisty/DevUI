from __future__ import annotations
import asyncio
import json

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from app.core.config import settings
from app.model_runtime.ollama import lane
from app.services import agent_jobs, models, subagents

router = APIRouter()

def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, default=str)}\n\n"

@router.get("/api/agents")
async def list_agents():
    return {"jobs": agent_jobs.list_jobs()}

@router.get("/api/agents/{job_id}")
async def get_agent(job_id: str):
    job = agent_jobs.get(job_id)
    if not job: raise HTTPException(404, "agent job not found")
    return job.to_dict()

@router.post("/api/agents/{job_id}/cancel")
async def cancel_agent(job_id: str):
    if not agent_jobs.cancel(job_id): raise HTTPException(409, "agent is not running")
    return {"ok": True}

@router.post("/api/agents/load")
async def load_agent(body: dict):
    """Warm a model on its lane so the first turn is fast."""
    model_id = str(body.get("model_id", ""))
    resolved = models.resolve(model_id)
    if not resolved:
        raise HTTPException(400, f"unknown model: {model_id}")
    lane_name = resolved["lane"]
    cfg = lane(lane_name)
    endpoint = cfg["endpoint"].rstrip("/")
    context_size = body.get("context_size") or resolved.get("num_ctx")
    try:
        context_size = int(context_size) if context_size else None
    except (TypeError, ValueError):
        raise HTTPException(400, "context_size must be an integer")
    keep_alive = str(body.get("keep_alive") or "30m")
    timeout = settings.nas_timeout_seconds if lane_name == "nas" else settings.request_timeout_seconds
    payload: dict = {"model": resolved["model"], "prompt": "", "stream": False, "keep_alive": keep_alive}
    if context_size:
        payload["options"] = {"num_ctx": context_size}
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(timeout, connect=10.0)) as client:
            response = await client.post(endpoint + "/api/generate", json=payload)
        if response.status_code >= 400:
            return {"ok": False, "error": f"HTTP {response.status_code}: {response.text[:300]}", "lane": lane_name}
        return {"ok": True, "model_id": model_id, "label": resolved["label"], "lane": lane_name,
                "model": resolved["model"], "context_size": context_size, "keep_alive": keep_alive}
    except Exception as exc:
        return {"ok": False, "error": str(exc)[:300], "lane": lane_name}


@router.post("/api/agents/unload")
async def unload_agent(body: dict):
    """Ask the lane to release a model (keep_alive=0)."""
    model_id = str(body.get("model_id", ""))
    resolved = models.resolve(model_id)
    if not resolved:
        raise HTTPException(400, f"unknown model: {model_id}")
    lane_name = resolved["lane"]
    cfg = lane(lane_name)
    endpoint = cfg["endpoint"].rstrip("/")
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(60, connect=10.0)) as client:
            response = await client.post(endpoint + "/api/generate", json={"model": resolved["model"], "keep_alive": 0})
        if response.status_code >= 400:
            return {"ok": False, "error": f"HTTP {response.status_code}: {response.text[:300]}", "lane": lane_name}
        return {"ok": True, "model_id": model_id, "lane": lane_name, "model": resolved["model"]}
    except Exception as exc:
        return {"ok": False, "error": str(exc)[:300], "lane": lane_name}


@router.get("/api/agents/{job_id}/stream")
async def reattach_agent(job_id: str):
    """Replay a job's current content and then poll until it stops."""
    job = agent_jobs.get(job_id)
    if not job:
        raise HTTPException(404, "agent job not found")

    async def generate():
        yield _sse("start", {"job_id": job.id, "model_id": job.model_id, "label": job.label, "lane": job.lane, "reattach": True})
        sent = 0
        for _ in range(3600):
            content = job.content
            if len(content) > sent:
                yield _sse("token", {"token": content[sent:]})
                sent = len(content)
            if job.status != "running":
                event = "done" if job.status == "complete" else "error" if job.status == "error" else "cancel"
                yield _sse(event, {"job_id": job.id, "content": job.content, "message": job.error or "", "status": job.status})
                return
            await asyncio.sleep(0.4)
        yield _sse("error", {"job_id": job.id, "message": "reattach timeout"})

    return StreamingResponse(generate(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.post("/api/agents/stream")
async def stream_agent(body: dict):
    prompt = str(body.get("prompt", "")).strip()
    model_id = str(body.get("model_id", ""))
    if not prompt: raise HTTPException(400, "prompt is required")
    resolved = models.resolve(model_id)
    if not resolved: raise HTTPException(400, f"unknown model: {model_id}")
    context_size = body.get("context_size") or resolved.get("num_ctx")
    try:
        context_size = int(context_size) if context_size else None
    except (TypeError, ValueError):
        raise HTTPException(400, "context_size must be an integer")
    system_prompt = body.get("system_prompt")
    skills = body.get("skills") if isinstance(body.get("skills"), list) else []
    job = agent_jobs.create(model_id, resolved["label"], resolved["lane"], resolved["model"], prompt)
    agent_jobs.CANCELLED.discard(job.id)

    async def generate():
        yield _sse("start", {"job_id": job.id, "model_id": model_id, "label": job.label, "lane": job.lane, "eta_seconds": job.eta_seconds})
        try:
            async for item in subagents.stream(prompt, model_id, agent_jobs.CANCELLED, job.id, context_size, system_prompt, skills):
                event, data = item["event"], item.get("data") or {}
                if event == "token": job.content += data.get("token", "")
                if event in {"done", "error", "cancel"}:
                    yield _sse(event, {**data, "job_id": job.id})
                    if event == "done": agent_jobs.finish(job, "complete")
                    elif event == "cancel": agent_jobs.finish(job, "cancelled", "cancelled")
                    else: agent_jobs.finish(job, "error", data.get("message"))
                    return
                yield _sse(event, data)
            agent_jobs.finish(job, "complete")
            yield _sse("done", {"job_id": job.id, "content": job.content})
        except Exception as exc:
            agent_jobs.finish(job, "error", str(exc))
            yield _sse("error", {"job_id": job.id, "message": str(exc)})

    return StreamingResponse(generate(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
