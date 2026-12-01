from __future__ import annotations
import json, time
from typing import AsyncIterator
import httpx
from app.core.config import settings

LANES = {
    "docker-gpu": {"endpoint": settings.docker_gpu_url, "model": "qwen3.5:4b", "max_ctx": 65536},
    "docker-cpu": {"endpoint": settings.docker_cpu_url, "model": settings.embedding_model, "max_ctx": 65536},
    "nas": {"endpoint": settings.nas_url, "model": "nas:5001/models/gemma4-128k:e4b-it-q4_K_M", "max_ctx": settings.nas_num_ctx},
}

def lane(name: str) -> dict: return LANES.get(name, LANES[settings.default_lane])

def num_ctx(name: str, requested: int | None = None) -> int:
    max_ctx = lane(name)["max_ctx"]; requested = requested or (settings.nas_num_ctx if name == "nas" else settings.num_ctx); return max(1, min(requested, max_ctx))

async def chat_stream(messages: list[dict], lane_name: str, model: str | None, requested_ctx: int | None, cancelled: set[str], conversation_id: str) -> AsyncIterator[dict]:
    cfg = lane(lane_name); endpoint = cfg["endpoint"].rstrip("/"); chosen_model = model or cfg["model"]
    timeout = settings.nas_timeout_seconds if lane_name == "nas" else settings.request_timeout_seconds
    for ctx in dict.fromkeys([num_ctx(lane_name, requested_ctx), settings.num_ctx_fallback if lane_name != "nas" else settings.nas_num_ctx]):
        if conversation_id in cancelled: yield {"event": "cancel", "data": {"conversation_id": conversation_id}}; return
        payload = {"model": chosen_model, "messages": messages, "stream": True, "options": {"num_ctx": ctx}}
        started = time.time(); first = None; output_tokens = 0; full = ""
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(timeout, connect=10.0)) as client:
                async with client.stream("POST", endpoint + "/api/chat", json=payload) as response:
                    if response.status_code >= 400:
                        body = await response.aread(); raise RuntimeError(f"ollama {response.status_code}: {body.decode(errors='replace')[:500]}")
                    async for line in response.aiter_lines():
                        if conversation_id in cancelled: yield {"event": "cancel", "data": {"conversation_id": conversation_id}}; return
                        if not line.strip(): continue
                        chunk = json.loads(line); msg = chunk.get("message") or {}; token = msg.get("content") or ""; thinking = msg.get("thinking") or ""
                        if first is None and (token or thinking): first = time.time()
                        if thinking: yield {"event": "thinking", "data": {"token": thinking}}
                        if token:
                            full += token; output_tokens += 1; yield {"event": "token", "data": {"token": token}}
                        if chunk.get("done"):
                            duration = int((time.time() - started) * 1000); ttft = int(((first or time.time()) - started) * 1000)
                            yield {"event": "done", "data": {"content": full, "model": chosen_model, "lane": lane_name, "num_ctx": ctx, "num_ctx_requested": requested_ctx or ctx, "num_ctx_effective": ctx, "prompt_tokens": chunk.get("prompt_eval_count", 0), "output_tokens": chunk.get("eval_count", output_tokens), "ttft_ms": ttft, "duration_ms": chunk.get("total_duration", duration * 1_000_000) // 1_000_000, "finish_reason": chunk.get("done_reason"), "endpoint": endpoint, "provider": "ollama"}}
                            return
            return
        except Exception as e:
            if ctx == settings.num_ctx_fallback or lane_name == "nas":
                yield {"event": "error", "data": {"message": str(e)[:500], "lane": lane_name, "num_ctx": ctx}}; return
            # fall back to 32k for pop; no secrets in error
