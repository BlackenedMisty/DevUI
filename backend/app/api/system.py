from __future__ import annotations
import json, os, shutil, subprocess
from fastapi import APIRouter
from app.core.config import settings
from app.db import health as db_health, pool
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

@router.get("/api/metrics")
async def metrics(limit: int = 10):
    try:
        p = await pool(); rows = await p.fetch("SELECT * FROM turn_metrics ORDER BY id DESC LIMIT $1", max(1, min(limit, 50))); return {"metrics": [dict(r) for r in rows]}
    except Exception as exc: return {"metrics": [], "error": str(exc)}


