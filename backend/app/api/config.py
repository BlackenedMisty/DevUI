import json, os
from fastapi import APIRouter
from app.core.config import settings

router = APIRouter(prefix="/api/config")

def read(name: str):
    path = os.path.join(settings.config_dir, name)
    with open(path, encoding="utf-8") as f: return json.load(f)

@router.get("/{name}")
async def get_config(name: str):
    if name not in {"endpoints.json", "rag.json", "projects.json", "skills.json", "approvals.json", "allowlist.json"}: return {"error": "unknown config"}
    return read(name)

@router.put("/{name}")
async def put_config(name: str, body: dict):
    if name not in {"endpoints.json", "rag.json", "projects.json", "skills.json", "approvals.json", "allowlist.json"}: return {"error": "unknown config"}
    path = os.path.join(settings.config_dir, name); os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f: json.dump(body, f, indent=2)
    return body
