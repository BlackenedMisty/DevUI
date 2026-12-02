from app.services import notes


def test_notes_roundtrip(monkeypatch, tmp_path):
    monkeypatch.setattr(notes.context, "project_root", lambda project_id: tmp_path)
    assert notes.list_notes("demo") == []
    result = notes.write_note("demo", "model-a.md", "# Hello\n\nDraft.")
    assert result["name"] == "model-a.md"
    assert (tmp_path / "notes" / "model-a.md").read_text(encoding="utf-8").startswith("# Hello")
    read = notes.read_note("demo", "model-a")
    assert "Draft." in read["content"]
    listed = notes.list_notes("demo")
    assert [item["name"] for item in listed] == ["model-a.md"]
    assert notes.delete_note("demo", "model-a.md")["ok"] is True


def test_note_name_is_sanitised(monkeypatch, tmp_path):
    monkeypatch.setattr(notes.context, "project_root", lambda project_id: tmp_path)
    for bad in ("", "../escape", "sub/dir", "bad\\name"):
        try:
            notes.safe_name(bad)
        except ValueError:
            continue
        raise AssertionError(f"expected ValueError for {bad!r}")
