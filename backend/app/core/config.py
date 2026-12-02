from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[3]
CONFIG_DIR = BASE_DIR / "config"
DATA_DIR = Path.home() / ".local" / "share" / "devui"

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(str(CONFIG_DIR / ".env"), ".env"), env_file_encoding="utf-8", extra="ignore")
    app_env: str = "development"
    database_url: str = "postgresql://blackmist@127.0.0.1:5445/client_center"
    client_center_database_url: str | None = None
    devui_schema: str = "devui"
    docker_gpu_url: str = "http://127.0.0.1:11436"
    docker_cpu_url: str = "http://127.0.0.1:11437"
    nas_url: str = "http://10.0.0.10:11434"
    default_lane: str = "docker-gpu"
    num_ctx: int = 32768
    num_ctx_fallback: int = 32768
    nas_num_ctx: int = 131072
    embedding_model: str = "nas:5001/models/qwen3-embedding:0.6b"
    embedding_batch_size: int = 32
    nas_timeout_seconds: int = 3600
    request_timeout_seconds: int = 120
    data_dir: str = str(DATA_DIR)
    audit_path: str = str(DATA_DIR / "logs" / "audit.jsonl")
    config_dir: str = str(CONFIG_DIR)
    allow_pull_prefix: str = "nas:5001/models/"
    always_read_dirs: str = "/mnt/ssd-state/AI_SHARE,~/dev/github"

settings = Settings()
