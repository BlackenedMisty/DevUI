from __future__ import annotations
import json
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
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

@router.post("/api/agents/stream")
async def stream_agent(body: dict):
    prompt = str(body.get("prompt", "")).strip()
    model_id = str(body.get("model_id", ""))
    if not prompt: raise HTTPException(400, "prompt is required")
    resolved = models.resolve(model_id)
    if not resolved: raise HTTPException(400, f"unknown model: {model_id}")
    job = agent_jobs.create(model_id, resolved["label"], resolved["lane"], resolved["model"], prompt)
    agent_jobs.CANCELLED.discard(job.id)

    async def generate():
        yield _sse("start", {"job_id": job.id, "model_id": model_id, "label": job.label, "lane": job.lane, "eta_seconds": job.eta_seconds})
        try:
            async for item in subagents.stream(prompt, model_id, agent_jobs.CANCELLED, job.id, resolved.get("num_ctx")):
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
