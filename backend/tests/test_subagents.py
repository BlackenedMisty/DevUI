import asyncio

from app.services import subagents
from app.tools import dispatcher


def test_delegate_ask_returns_untrusted(tmp_path, monkeypatch):
    async def fake(prompt, lane_name="nas", model=None, num_ctx=None):
        return {"ok": True, "untrusted": True, "lane": lane_name, "model": model or "fake", "content": f"answer: {prompt}"}

    monkeypatch.setattr(subagents, "ask", fake)
    result = asyncio.run(dispatcher.execute("delegate.ask", {"prompt": "summarise"}, {"mode": "PLAN", "profile": "default", "root": str(tmp_path), "project_id": "devui", "approved": False}))
    assert result["ok"] is True
    assert result["untrusted"] is True
    assert result["content"] == "answer: summarise"
