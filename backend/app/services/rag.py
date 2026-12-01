"""P8 RAG: per-project vector index using CPU qwen embeddings."""
from __future__ import annotations

import fnmatch
import hashlib
import json
import os
import time
from pathlib import Path
from typing import Any

import httpx
import numpy as np

from app.core.config import settings
from app.services import context

RAG_CONFIG = Path(settings.config_dir) / "rag.json"
_CACHE: dict[str, tuple[list[dict], np.ndarray, dict]] = {}

SOURCE_SUFFIXES = {".py", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".md", ".json", ".css", ".html", ".yml", ".yaml", ".toml", ".sql", ".sh"}
DEFAULT_IGNORE = [".env*", "*.pem", "*.key", "id_*", ".git", "node_modules", "dist", ".venv", "__pycache__", ".next"]


def _config() -> dict[str, Any]:
    try:
        return json.loads(RAG_CONFIG.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def _roots(project_id: str) -> Path:
    return Path(settings.data_dir) / "index" / project_id


def _ignored(path: Path, root: Path, patterns: list[str]) -> bool:
    rel = str(path.relative_to(root))
    return any(part in {".git", "node_modules", "dist", ".venv", ".next", ".pytest_cache", "__pycache__"} for part in path.parts) or any(fnmatch.fnmatch(rel, pattern) or fnmatch.fnmatch(path.name, pattern) for pattern in patterns)


def _collect(project_id: str) -> list[dict[str, Any]]:
    root = context.project_root(project_id)
    cfg = _config()
    chunk_chars = int(cfg.get("chunk_chars", 1200))
    overlap = int(cfg.get("overlap", 200))
    patterns = cfg.get("ignore", DEFAULT_IGNORE)
    chunks: list[dict[str, Any]] = []
    for file in sorted(root.rglob("*")):
        if not file.is_file() or file.suffix not in SOURCE_SUFFIXES:
            continue
        if _ignored(file, root, patterns):
            continue
        try:
            text = file.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        if not text.strip():
            continue
        digest = hashlib.sha256(text.encode()).hexdigest()
        offset = 0
        while offset < len(text):
            body = text[offset:offset + chunk_chars]
            if body.strip():
                line_start = text.count("\n", 0, offset) + 1
                line_end = line_start + body.count("\n")
                chunks.append({"path": str(file.relative_to(root)), "start": offset, "end": offset + len(body), "start_line": line_start, "end_line": line_end, "hash": hashlib.sha256(body.encode()).hexdigest(), "file_hash": digest, "text": body})
            if offset + chunk_chars >= len(text):
                break
            offset += max(1, chunk_chars - overlap)
    return chunks


async def _embed(texts: list[str]) -> np.ndarray:
    if not texts:
        return np.zeros((0, 0), dtype=np.float16)
    vectors: list[list[float]] = []
    batch = int(settings.embedding_batch_size)
    async with httpx.AsyncClient(timeout=120) as client:
        for index in range(0, len(texts), batch):
            response = await client.post(settings.docker_cpu_url.rstrip("/") + "/api/embed", json={"model": settings.embedding_model, "input": texts[index:index + batch]})
            response.raise_for_status()
            vectors.extend(response.json().get("embeddings", []))
    return np.asarray(vectors, dtype=np.float16)


async def index_project(project_id: str, force: bool = False) -> dict[str, Any]:
    target = _roots(project_id)
    project = context._project(project_id)
    root = Path(project["path"]).resolve()
    meta = {"project_id": project_id, "model": settings.embedding_model, "dims": 0, "indexed_at": None, "files": {}, "chunks": 0}
    meta_path = target / "meta.json"
    if meta_path.exists() and not force:
        try: meta = json.loads(meta_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError: pass
    if meta.get("model") not in (None, settings.embedding_model):
        force = True
    chunks = _collect(project_id)
    file_hashes = {}
    for chunk in chunks: file_hashes[chunk["path"]] = chunk["file_hash"]
    if not force and meta.get("files") == file_hashes and (target / "vectors.npy").exists():
        _load(project_id)
        return {"ok": True, "project_id": project_id, "chunks": meta.get("chunks", len(chunks)), "dims": meta.get("dims", 0), "cached": True}
    vectors = await _embed([chunk["text"] for chunk in chunks])
    target.mkdir(parents=True, exist_ok=True)
    np.save(target / "vectors.npy", vectors)
    with (target / "chunks.jsonl").open("w", encoding="utf-8") as handle:
        for chunk in chunks: handle.write(json.dumps(chunk) + "\n")
    meta = {"project_id": project_id, "model": settings.embedding_model, "dims": int(vectors.shape[1]) if vectors.size else 0, "indexed_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "files": file_hashes, "chunks": len(chunks), "root": str(root)}
    meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    _CACHE.pop(project_id, None)
    _load(project_id)
    return {"ok": True, "project_id": project_id, "chunks": len(chunks), "dims": meta["dims"], "cached": False}


def _load(project_id: str) -> tuple[list[dict], np.ndarray, dict]:
    if project_id in _CACHE:
        return _CACHE[project_id]
    target = _roots(project_id)
    meta = json.loads((target / "meta.json").read_text(encoding="utf-8"))
    vectors = np.load(target / "vectors.npy")
    chunks = [json.loads(line) for line in (target / "chunks.jsonl").read_text(encoding="utf-8").splitlines() if line.strip()]
    _CACHE[project_id] = (chunks, vectors, meta)
    return _CACHE[project_id]


async def search(project_id: str, query: str, top_k: int | None = None) -> dict[str, Any]:
    top_k = max(1, min(int(top_k or _config().get("top_k", 4)), 20))
    try:
        chunks, vectors, meta = _load(project_id)
    except FileNotFoundError:
        await index_project(project_id)
        chunks, vectors, meta = _load(project_id)
    if not chunks or vectors.size == 0:
        return {"ok": True, "project_id": project_id, "hits": []}
    query_vector = (await _embed([query]))[0].astype(np.float32)
    matrix = vectors.astype(np.float32)
    scores = matrix @ query_vector / (np.linalg.norm(matrix, axis=1) * np.linalg.norm(query_vector) + 1e-9)
    order = np.argsort(-scores)[:top_k]
    hits = [{"path": chunks[i]["path"], "start_line": chunks[i]["start_line"], "end_line": chunks[i]["end_line"], "score": round(float(scores[i]), 4), "text": chunks[i]["text"]} for i in order]
    return {"ok": True, "project_id": project_id, "hits": hits, "model": meta.get("model")}


def status(project_id: str) -> dict[str, Any]:
    target = _roots(project_id)
    if not (target / "meta.json").exists():
        return {"project_id": project_id, "indexed": False}
    meta = json.loads((target / "meta.json").read_text(encoding="utf-8"))
    return {"project_id": project_id, "indexed": True, **meta, "hot": project_id in _CACHE}
