from __future__ import annotations
import asyncio
import httpx
from fastapi import APIRouter, HTTPException
from app.core.config import settings
from app.model_runtime.ollama import LANES

router = APIRouter()

@router.get("/api/ollama/servers")
async def servers():
    async def inspect(name: str, cfg: dict):
        try:
            async with httpx.AsyncClient(timeout=5) as c:
                version = (await c.get(cfg["endpoint"].rstrip("/") + "/api/version")).json(); tags = (await c.get(cfg["endpoint"].rstrip("/") + "/api/tags")).json(); ps = (await c.get(cfg["endpoint"].rstrip("/") + "/api/ps")).json()
            return {"lane": name, "ok": True, "version": version, "models": tags.get("models", []), "ps": ps.get("models", []), **cfg}
        except Exception as e: return {"lane": name, "ok": False, "error": str(e)[:200], **cfg}
    return {"lanes": await asyncio.gather(*[inspect(n, c) for n, c in LANES.items()])}

@router.post("/api/ollama/pull")
async def pull(body: dict):
    name = body.get("name", "")
    if not name.startswith(settings.allow_pull_prefix): raise HTTPException(400, "allowed registry prefix only")
    lane = body.get("lane", "docker-cpu"); cfg = LANES.get(lane, LANES["docker-cpu"])
    async with httpx.AsyncClient(timeout=600) as c:
        r = await c.post(cfg["endpoint"].rstrip("/") + "/api/pull", json={"name": name, "stream": False})
    if r.status_code >= 400: raise HTTPException(502, r.text[:500])
    return r.json()

@router.post("/api/embed")
async def embed(body: dict):
    inputs = body.get("input", body.get("inputs", []))
    if isinstance(inputs, str): inputs = [inputs]
    if not inputs: raise HTTPException(400, "input required")
    model = body.get("model", settings.embedding_model); batch = int(body.get("batch_size", settings.embedding_batch_size)); embeddings: list[list[float]] = []
    async with httpx.AsyncClient(timeout=120) as c:
        for i in range(0, len(inputs), batch):
            chunk = inputs[i:i+batch]; r = await c.post(settings.docker_cpu_url.rstrip("/") + "/api/embed", json={"model": model, "input": chunk}); r.raise_for_status(); data = r.json(); embeddings.extend(data.get("embeddings", data.get("embedding", [])))
    return {"model": model, "embeddings": embeddings, "count": len(embeddings)}
