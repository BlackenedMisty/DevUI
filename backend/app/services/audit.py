import json, os, time
from app.core.config import settings

def audit(event: dict) -> None:
    os.makedirs(os.path.dirname(settings.audit_path), exist_ok=True)
    safe = {k: v for k, v in event.items() if k not in {"secret", "password", "token", "url", "database_url"}}
    safe["ts"] = time.time()
    with open(settings.audit_path, "a", encoding="utf-8") as f:
        f.write(json.dumps(safe, separators=(",", ":"), default=str) + "\n")
