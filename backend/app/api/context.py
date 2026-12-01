from __future__ import annotations
from fastapi import APIRouter, HTTPException
from app.services import context

router = APIRouter()

@router.get("/api/context/{project_id}/brief")
async def get_brief(project_id: str):
    try: return {"project_id": project_id, "content": context.read_brief(project_id)}
    except Exception as exc: raise HTTPException(400, str(exc))

@router.put("/api/context/{project_id}/brief")
async def put_brief(project_id: str, body: dict):
    content = str(body.get("content", ""))
    if not content.strip(): raise HTTPException(400, "content is required")
    try: return {"project_id": project_id, "content": context.write_brief(project_id, content)}
    except Exception as exc: raise HTTPException(400, str(exc))

@router.get("/api/context/{project_id}/map")
async def get_map(project_id: str):
    try: return context.symbol_map(project_id)
    except Exception as exc: raise HTTPException(400, str(exc))

@router.post("/api/context/{project_id}/map/refresh")
async def refresh_map(project_id: str):
    try: return context.build_symbol_map(project_id)
    except Exception as exc: raise HTTPException(400, str(exc))

@router.get("/api/context/{project_id}/symbols")
async def symbols(project_id: str, q: str = ""):
    try: return {"project_id": project_id, "query": q, "hits": context.search_symbols(project_id, q)}
    except Exception as exc: raise HTTPException(400, str(exc))

@router.get("/api/jobs/{job_id}/state")
async def get_job_state(job_id: str):
    return context.read_job_state(job_id)

@router.put("/api/jobs/{job_id}/state")
async def put_job_state(job_id: str, body: dict):
    return context.write_job_state(job_id, body)
