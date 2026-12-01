"""In-memory agent jobs for the sidebar/stream tabs."""
from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from typing import Any

JOBS: dict[str, "AgentJob"] = {}
CANCELLED: set[str] = set()


@dataclass
class AgentJob:
    id: str
    model_id: str
    label: str
    lane: str
    model: str
    prompt: str
    status: str = "running"
    started_at: float = field(default_factory=time.time)
    ended_at: float | None = None
    content: str = ""
    error: str | None = None
    eta_seconds: int = 90

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id, "model_id": self.model_id, "label": self.label, "lane": self.lane,
            "model": self.model, "prompt": self.prompt, "status": self.status,
            "started_at": self.started_at, "ended_at": self.ended_at,
            "elapsed_seconds": round((self.ended_at or time.time()) - self.started_at, 1),
            "eta_seconds": self.eta_seconds, "content": self.content, "error": self.error,
        }


def create(model_id: str, label: str, lane: str, model: str, prompt: str, eta_seconds: int = 90) -> AgentJob:
    job = AgentJob(id="agent_" + uuid.uuid4().hex[:12], model_id=model_id, label=label, lane=lane, model=model, prompt=prompt, eta_seconds=eta_seconds)
    JOBS[job.id] = job
    return job


def get(job_id: str) -> AgentJob | None:
    return JOBS.get(job_id)


def list_jobs() -> list[dict[str, Any]]:
    return [job.to_dict() for job in sorted(JOBS.values(), key=lambda j: j.started_at, reverse=True)]


def finish(job: AgentJob, status: str = "complete", error: str | None = None) -> None:
    job.status = status; job.error = error; job.ended_at = time.time()


def cancel(job_id: str) -> bool:
    job = JOBS.get(job_id)
    if not job or job.status != "running":
        return False
    CANCELLED.add(job_id)
    finish(job, "cancelled", "cancelled by owner")
    return True
