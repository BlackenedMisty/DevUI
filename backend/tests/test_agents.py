from app.services import agent_jobs, subagents


def test_build_system_uses_default_and_skills():
    default = subagents.build_system()
    assert default == subagents.SYSTEM
    custom = subagents.build_system("You are a planner.", ["devui", "rag"])
    assert custom.startswith("You are a planner.")
    assert "devui, rag" in custom


def test_agent_job_lifecycle():
    job = agent_jobs.create("gemma4-128k", "Gemma 4 128K", "nas", "nas:5001/models/gemma4-128k:e4b-it-q4_K_M", "review this", eta_seconds=60)
    assert agent_jobs.get(job.id).status == "running"
    assert any(item["id"] == job.id for item in agent_jobs.list_jobs())
    assert agent_jobs.cancel(job.id) is True
    assert agent_jobs.get(job.id).status == "cancelled"
    assert agent_jobs.cancel(job.id) is False
