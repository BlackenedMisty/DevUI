from app.services import skills


def test_skill_list_read_search():
    items = skills.list_skills()
    assert any(item["id"] == "devui" for item in items)
    item = skills.read_skill("devui")
    assert item and "DevUI" in item["content"]
    assert skills.search_skills("pytest")


def test_skill_traversal_rejected():
    assert skills.read_skill("../outside") is None
