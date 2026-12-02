from pathlib import Path

from app.services import roleplay


def test_normalize_character_slug_and_word_order():
    item = roleplay.normalize_character(
        {"name": "Nova Quinn", "minWords": 300, "maxWords": 80}, set()
    )
    assert item["id"] == "nova-quinn"
    assert item["minWords"] == 80
    assert item["maxWords"] == 300
    assert item["lane"] == "docker-gpu"
    assert item["color"] == "#60a5fa"


def test_save_and_list_characters(tmp_path: Path, monkeypatch):
    file = tmp_path / "roleplay_characters.json"
    monkeypatch.setattr(roleplay, "_CHARACTERS_FILE", file)
    saved = roleplay.save_characters([
        {"id": "nova", "name": "Nova", "personality": "Warm and curious."},
        {"name": "Nova", "personality": "Duplicate name."},
    ])
    assert [item["id"] for item in saved] == ["nova", "nova-2"]
    assert roleplay.list_characters()[0]["name"] == "Nova"
    assert file.exists()


def test_avatar_path_containment():
    assert roleplay.avatar_path("../secret.jpg") is None
    assert roleplay.avatar_path("missing.jpg") is None
