from fastapi import APIRouter, HTTPException
from app.services import rag

router = APIRouter()

@router.post("/api/rag/index")
async def index(body: dict):
    project_id = str(body.get("project_id", ""))
    if not project_id: raise HTTPException(400, "project_id is required")
    try: return await rag.index_project(project_id, bool(body.get("force")))
    except Exception as exc: raise HTTPException(400, str(exc))

@router.post("/api/rag/search")
async def search(body: dict):
    project_id = str(body.get("project_id", ""))
    query = str(body.get("query", "")).strip()
    if not project_id or not query: raise HTTPException(400, "project_id and query are required")
    try: return await rag.search(project_id, query, body.get("top_k"))
    except Exception as exc: raise HTTPException(400, str(exc))

@router.get("/api/rag/status")
async def status(project_id: str):
    try: return rag.status(project_id)
    except Exception as exc: raise HTTPException(400, str(exc))
