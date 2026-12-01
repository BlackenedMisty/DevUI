import asyncio
import httpx
from fastapi import APIRouter
from app.core.config import settings
from app.model_runtime.ollama import LANES
from app.services import models

router = APIRouter()

@router.get("/api/models")
async def list_models():
    return models.list_models()

@router.get("/api/models/status")
async def models_status():
    async def lane_state(name: str, cfg: dict):
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                tags = (await client.get(cfg["endpoint"].rstrip("/") + "/api/tags")).json().get("models", [])
                ps = (await client.get(cfg["endpoint"].rstrip("/") + "/api/ps")).json().get("models", [])
            return name, {m["name"]: m for m in tags}, {m["name"]: m for m in ps}, True
        except Exception:
            return name, {}, {}, False
    states = {name: (tags, ps, ok) for name, tags, ps, ok in await asyncio.gather(*[lane_state(n, c) for n, c in LANES.items()])}
    items = []
    for item in models.list_models()["models"]:
        tags, ps, ok = states.get(item["lane"], ({}, {}, False))
        tag = tags.get(item["model"])
        loaded = item["model"] in ps
        items.append({**item, "lane_ok": ok, "loaded": loaded, "size_gb": round((tag or {}).get("size", 0) / 1024 ** 3, 2) or item.get("size_gb", 0), "expires_at": (ps.get(item["model"]) or {}).get("expires_at")})
    return {"models": items}

@router.get("/api/models/{name}")
async def get_model(name: str):
    item = models.resolve(name)
    return {"model": item} if item else {"model": None}
