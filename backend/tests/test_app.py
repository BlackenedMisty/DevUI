from fastapi.testclient import TestClient
from app.main import app

def test_health_route_registered():
    paths = set(app.openapi()["paths"])
    assert "/health" in paths
    assert "/api/chat/stream" in paths
    assert "/api/conversations" in paths
    assert "/api/embed" in paths

def test_cc_transition_table():
    from app.services.cc_job_store import ALLOWED_REQUEST_TRANSITIONS
    assert ("approved", "in_progress") in ALLOWED_REQUEST_TRANSITIONS
    assert ("in_progress", "code_complete") in ALLOWED_REQUEST_TRANSITIONS
    assert ("in_progress", "failed_build") in ALLOWED_REQUEST_TRANSITIONS
    assert ("failed_build", "in_progress") in ALLOWED_REQUEST_TRANSITIONS
    assert ("production_updated", "new") not in ALLOWED_REQUEST_TRANSITIONS
