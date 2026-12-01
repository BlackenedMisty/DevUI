from app.services import models


def test_model_catalog_and_aliases():
    data = models.list_models()
    ids = {item["id"] for item in data["models"]}
    assert "qwen3.5-4b" in ids
    assert "gemma4-128k" in ids
    assert "claude-4.6-thinking" in ids
    assert models.resolve("claude")["lane"] == "nas"
    assert models.resolve("gemma")["model"] == "nas:5001/models/gemma4-128k:e4b-it-q4_K_M"
    assert models.resolve("coder")["lane"] == "docker-cpu"
    assert models.resolve("missing") is None
