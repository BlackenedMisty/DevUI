"""CPU Kokoro TTS for roleplay characters.

The model files are the ones already present on this machine:
/mnt/fast-ssd-models/cache/kokoro/kokoro-v1.0.onnx
/mnt/fast-ssd-models/cache/kokoro/voices-v1.0.bin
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


def _load() -> Any:
    global _engine
    if _engine is not None:
        return _engine
    if not _MODEL.is_file() or not _VOICES.is_file():
        raise RuntimeError("Kokoro model files are missing")
    from kokoro_onnx import Kokoro
    _engine = Kokoro(str(_MODEL), str(_VOICES))
    return _engine


def available() -> bool:
    return _MODEL.is_file() and _VOICES.is_file()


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
