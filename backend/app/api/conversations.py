from fastapi import APIRouter, HTTPException
from app.services import conversations as store
from app.services.audit import audit

router = APIRouter(prefix="/api/conversations")

@router.get("")
async def list_conversations(): return await store.list_conversations()

@router.post("")
async def create(body: dict):
    title = (body.get("title") or "New chat").strip()[:200] or "New chat"; conv = await store.create_conversation(title, body.get("project_id")); audit({"event": "conversation.create", "conversation_id": conv["id"]}); return conv

@router.get("/{conversation_id}")
async def get(conversation_id: str):
    conv = await store.get_conversation(conversation_id)
    if not conv: raise HTTPException(404, "not found")
    return {"conversation": conv, "messages": await store.get_messages(conversation_id)}

@router.patch("/{conversation_id}")
async def patch(conversation_id: str, body: dict):
    title = (body.get("title") or "").strip()[:200]
    if title:
        return await store.rename_conversation(conversation_id, title)
    if "project_id" in body:
        return await store.set_project(conversation_id, body.get("project_id") or None)
    raise HTTPException(400, "title or project_id required")

@router.delete("/{conversation_id}")
async def delete(conversation_id: str):
    await store.delete_conversation(conversation_id); audit({"event": "conversation.hard_delete", "conversation_id": conversation_id}); return {"ok": True}
