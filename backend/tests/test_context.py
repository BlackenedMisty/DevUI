import asyncio
from pathlib import Path

import pytest

from app.services import context
from app.tools import dispatcher
from app.tools.policy import ToolDenied


def test_brief_and_job_state_round_trip(tmp_path, monkeypatch):
    monkeypatch.setattr(context, "BRIEF_DIR", tmp_path / "briefs")
    monkeypatch.setattr(context, "JOB_DIR", tmp_path / "jobs")
    context.write_brief("devui", "# Brief\n\nhello")
    assert "hello" in context.read_brief("devui")
    state = context.write_job_state("42", {"goal": "test", "done": ["a"], "next": ["b"], "files": []})
    assert state["goal"] == "test"
    assert context.read_job_state("42")["done"] == ["a"]


def test_symbol_map_and_search(tmp_path, monkeypatch):
    monkeypatch.setattr(context, "MAP_DIR", tmp_path / "maps")
    data = context.build_symbol_map("devui")
    assert data["project_id"] == "devui"
    assert any(f["path"].endswith("backend/app/main.py") for f in data["files"])
    hits = context.search_symbols("devui", "conversations")
    assert hits


def test_loop_detector_stops_repeated_call():
    context.reset_turn("turn-test")
    context.observe_tool_call("turn-test", "file.read", {"path": "a"})
    with pytest.raises(context.LoopDetected):
        context.observe_tool_call("turn-test", "file.read", {"path": "a"})
    context.observe_tool_call("turn-test", "file.read", {"path": "b"})
    context.reset_turn("turn-test")


def test_read_before_dump_limits_default_range(tmp_path):
    root = tmp_path / "project"
    root.mkdir()
    (root / "big.txt").write_text("\n".join(f"line {i}" for i in range(500)), encoding="utf-8")
    result = asyncio.run(dispatcher.execute("file.read", {"path": "big.txt"}, {"mode": "BUILD", "profile": "default", "root": str(root), "project_id": "tmp", "approved": False, "turn_id": "read-test"}))
    assert result["truncated"] is True
    assert result["end"] == 200
    assert result["total_lines"] == 500
