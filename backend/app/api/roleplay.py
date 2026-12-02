"""Roleplay character library, media uploads and avatar gallery API."""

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


@router.get("/starters")
async def list_starters() -> dict[str, Any]:
    return {"characters": roleplay.list_starters()}


@router.get("/characters/{character_id}/gallery")
async def list_gallery(character_id: str) -> dict[str, Any]:
    return {"items": roleplay.list_gallery(character_id)}


@router.post("/characters/{character_id}/gallery")
async def upload_gallery(character_id: str, body: dict[str, Any]) -> dict[str, Any]:
    try:
        item = roleplay.save_gallery_image(character_id, str(body.get("data", "")), str(body.get("filename", "")))
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    return {"ok": True, **item}


@router.get("/characters/{character_id}/gallery/{name}")
async def read_gallery(character_id: str, name: str) -> FileResponse:
    path = roleplay.gallery_image_path(character_id, name)
    if path is None:
        raise HTTPException(404, "image not found")
    return FileResponse(path)


@router.delete("/characters/{character_id}/gallery/{name}")
async def delete_gallery(character_id: str, name: str) -> dict[str, Any]:
    return {"ok": roleplay.delete_gallery_image(character_id, name)}


@avatars.get("")
async def list_avatars() -> dict[str, Any]:
    return {"items": roleplay.list_avatars()}


@avatars.post("")
async def upload_avatar(body: dict[str, Any]) -> dict[str, Any]:
    try:
        item = roleplay.save_avatar(str(body.get("data", "")), str(body.get("filename", "")))
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    return {"ok": True, **item}


@avatars.get("/{name}")
async def read_avatar(name: str) -> FileResponse:
    path = roleplay.avatar_path(name)
    if path is None:
        raise HTTPException(404, "avatar not found")
    suffix = path.suffix.lower()
    media = "image/jpeg" if suffix in {".jpg", ".jpeg"} else "image/svg+xml" if suffix == ".svg" else None
    return FileResponse(path, media_type=media)
