"""Kokoro TTS API."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response

from app.services import tts

router = APIRouter(prefix="/api/tts", tags=["tts"])


@router.get("/voices")
async def voices() -> dict:
    try:
        return {"available": tts.available(), "voices": await run_in_threadpool(tts.list_voices)}
    except Exception as exc:
        return {"available": False, "voices": [], "error": str(exc)}


@router.get("/status")
async def status() -> dict:
    return tts.status()


@router.post("")
async def speak(body: dict) -> Response:
    text = str(body.get("text", ""))
    voice = str(body.get("voice") or "af_heart")
    speed = float(body.get("speed") or 1.0)
    if not text.strip():
        raise HTTPException(400, "text is required")
    try:
        audio = await run_in_threadpool(tts.synthesize, text, voice, speed)
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        raise HTTPException(503, f"TTS unavailable: {exc}")
    return Response(content=audio, media_type="audio/wav", headers={"Cache-Control": "no-store"})
