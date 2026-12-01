import asyncio

import numpy as np

from app.services import rag


def test_index_search_and_cache(tmp_path, monkeypatch):
    monkeypatch.setattr(rag, "_roots", lambda project_id: tmp_path / project_id)
    rag._CACHE.clear()

    async def fake_embed(texts):
        return np.asarray([[float(len(text) % 11), 1.0] for text in texts], dtype=np.float16)

    monkeypatch.setattr(rag, "_embed", fake_embed)
    first = asyncio.run(rag.index_project("devui", force=True))
    assert first["ok"] is True
    assert first["chunks"] > 0
    second = asyncio.run(rag.index_project("devui"))
    assert second["cached"] is True
    result = asyncio.run(rag.search("devui", "conversations", 3))
    assert result["ok"] is True
    assert len(result["hits"]) <= 3
    assert rag.status("devui")["indexed"] is True
    rag._CACHE.clear()
