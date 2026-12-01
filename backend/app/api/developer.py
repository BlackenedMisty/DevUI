from __future__ import annotations
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException
from app.db import pool

router = APIRouter(prefix="/api/developer")

@router.get("/requests")
async def requests():
    p = await pool()
    rows = await p.fetch("SELECT id, title, description AS body, created_at FROM public.requests WHERE state='approved' ORDER BY created_at DESC")
    return {"items": [dict(r) for r in rows]}

@router.post("/requests/{request_id}/replies")
async def reply(request_id: int, body: dict):
    content = str(body.get("body", "")).strip()
    if not content: raise HTTPException(400, "body is required")
    p = await pool()
    request = await p.fetchrow("SELECT id, client_id FROM public.requests WHERE id=$1", request_id)
    if not request: raise HTTPException(404, "request not found")
    row = await p.fetchrow("""
      INSERT INTO public.communications(client_id,request_id,direction,message_type,subject,content,delivery_status,delivered_at)
      VALUES($1,$2,'outbound','developer_reply','Developer reply',$3,'sent',now()) RETURNING id, sent_at""", request["client_id"], request_id, content)
    return {"ok": True, "id": row["id"], "sent_at": row["sent_at"]}

@router.get("/status")
async def status():
    p = await pool()
    row = await p.fetchrow("SELECT status, details, checked_at FROM public.health_checks ORDER BY checked_at DESC LIMIT 1")
    if not row:
        return {"time_date_stamp": datetime.now(timezone.utc).isoformat(), "server_healthy": None, "warnings": [], "errors": []}
    healthy = str(row["status"]).lower() in {"ok", "healthy", "up"}
    return {"time_date_stamp": row["checked_at"], "server_healthy": healthy, "warnings": [] if healthy else [row["details"]], "errors": [] if healthy else [row["details"]]}
