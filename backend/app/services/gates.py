"""In-memory owner approval gates. Timeout always denies."""
from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from typing import Any

from app.services.audit import audit

@dataclass
class Gate:
    id: str
    tool: str
    args: dict[str, Any]
    risk: str
    preview: str
    mode: str
    project_id: str | None
    job_id: int | None
    timeout_seconds: float
    context: dict[str, Any] = field(default_factory=dict)
    created_at: float = field(default_factory=time.time)
    status: str = "pending"
    result: Any = None
    decided_at: float | None = None

    def expired(self) -> bool:
        return self.status == "pending" and time.time() - self.created_at >= self.timeout_seconds

class GateStore:
    def __init__(self, timeout_seconds: float = 300.0) -> None:
        self.timeout_seconds = timeout_seconds
        self.gates: dict[str, Gate] = {}
        self.stopped = False

    def create(self, *, tool: str, args: dict[str, Any], risk: str, preview: str, mode: str, project_id: str | None, job_id: int | None, timeout_seconds: float | None = None, context: dict[str, Any] | None = None) -> Gate:
        gate = Gate(id="gate_" + uuid.uuid4().hex[:16], tool=tool, args=args, risk=risk, preview=preview, mode=mode, project_id=project_id, job_id=job_id, timeout_seconds=self.timeout_seconds if timeout_seconds is None else timeout_seconds, context=context or {})
        self.gates[gate.id] = gate
        audit({"event": "gate.create", "gate_id": gate.id, "tool": tool, "risk": risk, "project_id": project_id, "job_id": job_id, "timeout_seconds": gate.timeout_seconds})
        return gate

    def get(self, gate_id: str) -> Gate | None:
        gate = self.gates.get(gate_id)
        if gate and gate.expired():
            self._decide(gate, "denied", {"ok": False, "error": "approval timed out"})
        return gate

    def list(self, status: str | None = None) -> list[dict[str, Any]]:
        for gate in list(self.gates.values()):
            if gate.expired():
                self._decide(gate, "denied", {"ok": False, "error": "approval timed out"})
        rows = [self._row(g) for g in self.gates.values() if status is None or g.status == status]
        return sorted(rows, key=lambda r: r["created_at"], reverse=True)

    def approve(self, gate_id: str, *, confirm: bool = False) -> Gate:
        gate = self.get(gate_id)
        if not gate:
            raise KeyError("gate not found")
        if gate.status != "pending":
            return gate
        if gate.risk == "GIT-PUSH" and not confirm:
            self._decide(gate, "denied", {"ok": False, "error": "Gate E requires confirm=true"})
            return gate
        self._decide(gate, "approved", None)
        return gate

    def deny(self, gate_id: str, reason: str = "denied by owner") -> Gate:
        gate = self.get(gate_id)
        if not gate:
            raise KeyError("gate not found")
        if gate.status == "pending":
            self._decide(gate, "denied", {"ok": False, "error": reason})
        return gate

    def stop(self) -> int:
        self.stopped = True
        count = 0
        for gate in self.gates.values():
            if gate.status == "pending":
                self._decide(gate, "denied", {"ok": False, "error": "stopped by owner"})
                count += 1
        audit({"event": "gate.stop", "denied": count})
        return count

    def clear_stop(self) -> None:
        self.stopped = False

    def finish(self, gate_id: str, result: Any, status: str = "executed") -> Gate:
        gate = self.get(gate_id)
        if not gate:
            raise KeyError("gate not found")
        gate.result = result
        gate.status = status
        audit({"event": "gate.finish", "gate_id": gate.id, "tool": gate.tool, "status": status})
        return gate

    def _decide(self, gate: Gate, status: str, result: Any) -> None:
        gate.status = status
        gate.result = result
        gate.decided_at = time.time()
        audit({"event": "gate.decision", "gate_id": gate.id, "tool": gate.tool, "risk": gate.risk, "decision": status})

    def _row(self, gate: Gate) -> dict[str, Any]:
        return {"id": gate.id, "tool": gate.tool, "args": gate.args, "risk": gate.risk, "preview": gate.preview, "mode": gate.mode, "project_id": gate.project_id, "job_id": gate.job_id, "status": gate.status, "result": gate.result, "created_at": gate.created_at, "decided_at": gate.decided_at}

gates = GateStore()
