from app.api.git import _slugify, _unique_slug


def test_slugify_from_name():
    assert _slugify("Beluchis Pizza") == "beluchis-pizza"
    assert _slugify("  My  App!!  ") == "my-app"
    assert _slugify("x") == "project"
    assert _slugify("A" * 100) == "a" * 60


def test_unique_slug_adds_suffix():
    items = [{"project_id": "my-app"}, {"project_id": "my-app-2"}]
    assert _unique_slug("my-app", items) == "my-app-3"
    assert _unique_slug("fresh", items) == "fresh"
