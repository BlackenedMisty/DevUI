"""Roleplay character library and avatar gallery API."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from app.services import roleplay

router = APIRouter(prefix="/api/roleplay", tags=["roleplay"])
avatars = APIRouter(prefix="/api/avatars", tags=["avatars"])


@router.get("/characters")
async def list_characters() -> dict[str, Any]:
    return {"characters": roleplay.list_characters()}


@router.put("/characters")
async def save_characters(body: dict[str, Any]) -> dict[str, Any]:
    rows = body.get("characters")
    if not isinstance(rows, list):
        raise HTTPException(400, "characters must be a list")
    return {"ok": True, "characters": roleplay.save_characters(rows)}


@avatars.get("")
async def list_avatars() -> dict[str, Any]:
    return {"items": roleplay.list_avatars()}


@avatars.get("/{name}")
async def read_avatar(name: str) -> FileResponse:
    path = roleplay.avatar_path(name)
    if path is None:
        raise HTTPException(404, "avatar not found")
    media = "image/jpeg" if path.suffix.lower() in {".jpg", ".jpeg"} else "image/svg+xml" if path.suffix.lower() == ".svg" else None
    return FileResponse(path, media_type=media)
