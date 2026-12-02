import base64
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
    assert item["gallery"] == []
    assert item["emotions"] == []


def test_starters_are_available():
    rows = roleplay.list_starters()
    assert len(rows) == 10
    assert rows[0]["name"] == "Elena Letova"
    assert all(row.get("model") == "" for row in rows)


def test_save_and_list_characters(tmp_path: Path, monkeypatch):
    file = tmp_path / "roleplay_characters.json"
    monkeypatch.setattr(roleplay, "_CHARACTERS_FILE", file)
    saved = roleplay.save_characters([
        {"id": "nova", "name": "Nova", "personality": "Warm and curious.", "emotions": [{"id": "affection", "enabled": True, "intensity": 70}]},
        {"name": "Nova", "personality": "Duplicate name."},
    ])
    assert [item["id"] for item in saved] == ["nova", "nova-2"]
    assert roleplay.list_characters()[0]["emotions"][0]["id"] == "affection"
    assert file.exists()


def test_upload_avatar_and_gallery(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(roleplay, "_AVATAR_UPLOAD_DIR", tmp_path / "avatars")
    monkeypatch.setattr(roleplay, "_GALLERY_DIR", tmp_path / "gallery")
    png = base64.b64encode(b"\x89PNG\r\n\x1a\nimage").decode()
    avatar = roleplay.save_avatar(png, "face.png")
    assert avatar["name"].endswith(".png")
    assert roleplay.avatar_path(avatar["name"]).is_file()

    image = roleplay.save_gallery_image("nova", png, "shot.png")
    assert roleplay.gallery_image_path("nova", image["name"]).is_file()
    assert roleplay.list_gallery("nova")[0]["name"] == image["name"]
    assert roleplay.delete_gallery_image("nova", image["name"]) is True


def test_gallery_rejects_traversal():
    assert roleplay.gallery_image_path("../secret", "x.png") is None
    assert roleplay.gallery_image_path("nova", "../x.png") is None
