"""CPU/GPU Kokoro TTS for roleplay characters.

GPU is attempted first when KOKORO_DEVICE=auto|gpu. If CUDA is unavailable or
the GPU cannot run the model, the service falls back to CPU and records why.
"""

from __future__ import annotations

import io
import os
import threading
from pathlib import Path
from typing import Any

_MODEL = Path(os.getenv("KOKORO_MODEL", "/mnt/fast-ssd-models/cache/kokoro/kokoro-v1.0.onnx"))
_VOICES = Path(os.getenv("KOKORO_VOICES", "/mnt/fast-ssd-models/cache/kokoro/voices-v1.0.bin"))
_MAX_CHARS = 1200
_CACHE_LIMIT = 48

_lock = threading.Lock()
_engine: Any = None
_cache: dict[tuple[str, str, float], bytes] = {}
_state: dict[str, Any] = {
    "loaded": False,
    "device": "cpu",
    "provider": None,
    "error": None,
}


def _load_with(provider: str) -> Any:
    from kokoro_onnx import Kokoro
    previous = os.environ.get("ONNX_PROVIDER")
    os.environ["ONNX_PROVIDER"] = provider
    try:
        return Kokoro(str(_MODEL), str(_VOICES))
    finally:
        if previous is None:
            os.environ.pop("ONNX_PROVIDER", None)
        else:
            os.environ["ONNX_PROVIDER"] = previous


def _load() -> Any:
    global _engine
    if _engine is not None:
        return _engine
    if not _MODEL.is_file() or not _VOICES.is_file():
        raise RuntimeError("Kokoro model files are missing")

    requested = os.getenv("KOKORO_DEVICE", "auto").strip().lower()
    if requested in {"auto", "gpu", "cuda"}:
        try:
            _engine = _load_with("CUDAExecutionProvider")
            _state.update(loaded=True, device="gpu", provider="CUDAExecutionProvider", error=None)
            return _engine
        except Exception as exc:
            _state["error"] = f"GPU unavailable, using CPU: {exc}"

    _engine = _load_with("CPUExecutionProvider")
    _state.update(loaded=True, device="cpu", provider="CPUExecutionProvider")
    return _engine


def available() -> bool:
    return _MODEL.is_file() and _VOICES.is_file()


def status() -> dict[str, Any]:
    return {
        "available": available(),
        "model": str(_MODEL),
        "voices_file": str(_VOICES),
        "requested": os.getenv("KOKORO_DEVICE", "auto"),
        **_state,
    }


def list_voices() -> list[str]:
    with _lock:
        engine = _load()
        return sorted(str(voice) for voice in engine.get_voices())


def synthesize(text: str, voice: str = "af_heart", speed: float = 1.0) -> bytes:
    clean = " ".join(str(text or "").split()).strip()[:_MAX_CHARS]
    if not clean:
        raise ValueError("text is required")
    speed = max(0.7, min(1.5, float(speed or 1.0)))
    key = (clean, voice or "af_heart", speed)
    with _lock:
        cached = _cache.get(key)
        if cached:
            return cached
        engine = _load()
        voices = set(str(item) for item in engine.get_voices())
        selected = voice if voice in voices else "af_heart"
        samples, sample_rate = engine.create(clean, voice=selected, speed=speed, lang="en-us")
        import soundfile as sf
        buffer = io.BytesIO()
        sf.write(buffer, samples, sample_rate, format="WAV", subtype="PCM_16")
        audio = buffer.getvalue()
        if len(_cache) >= _CACHE_LIMIT:
            _cache.pop(next(iter(_cache)))
        _cache[key] = audio
        return audio
