from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("/opt/dev/NickyUI/DevUI/config/.env", ".env"), env_file_encoding="utf-8", extra="ignore")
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
    data_dir: str = "/home/admin/.local/share/devui"
    audit_path: str = "/home/admin/.local/share/devui/logs/audit.jsonl"
    config_dir: str = "/opt/dev/NickyUI/DevUI/config"
    allow_pull_prefix: str = "nas:5001/models/"

settings = Settings()
