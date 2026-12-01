from __future__ import annotations
import asyncpg
from app.core.config import settings

_pool: asyncpg.Pool | None = None

def dsn() -> str:
    return settings.client_center_database_url or settings.database_url

async def pool() -> asyncpg.Pool:
    global _pool
    if _pool is None:
        _pool = await asyncpg.create_pool(dsn(), min_size=1, max_size=5, server_settings={"search_path": f"{settings.devui_schema},public"})
    return _pool

async def close() -> None:
    global _pool
    if _pool is not None:
        await _pool.close(); _pool = None

async def health() -> bool:
    try:
        p = await pool(); await p.execute("SELECT 1"); return True
    except Exception:
        return False
