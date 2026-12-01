from __future__ import annotations
import json, os, shutil, subprocess
from fastapi import APIRouter
from app.core.config import settings
from app.db import health as db_health
from app.api.ollama import servers

router = APIRouter()

@router.get("/health")
async def health():
    lanes = (await servers())["lanes"]; ok_db = await db_health(); return {"ok": ok_db and all(x.get("ok") for x in lanes), "db": ok_db, "lanes": lanes}

@router.get("/api/system")
async def system():
    mem = {}; 
    try:
        with open("/proc/meminfo") as f: mem = {k.strip(): v.strip() for k, v in (line.split(':', 1) for line in f if ':' in line)}
    except OSError: pass
    gpu = None
    if shutil.which("nvidia-smi"):
        try: gpu = subprocess.check_output(["nvidia-smi", "--query-gpu=memory.used,memory.free", "--format=csv,noheader"], text=True, timeout=3).strip()
        except Exception: gpu = None
    return {"mem": mem, "gpu": gpu, "lanes": (await servers())["lanes"], "db": await db_health(), "audit_path": settings.audit_path}

@router.get("/api/skills")
async def skills():
    root = os.path.join(settings.config_dir, "skills"); items = []
    if os.path.isdir(root):
        for name in sorted(os.listdir(root)):
            path = os.path.join(root, name, "SKILL.md")
            if os.path.isfile(path): items.append({"id": name, "path": path})
    return items

@router.get("/api/rag/status")
async def rag_status(): return {"ok": True, "note": "RAG P8; embeddings P4 ready", "project_id": None}
