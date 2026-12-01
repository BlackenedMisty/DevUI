from __future__ import annotations
import asyncio
from alembic import context
from sqlalchemy.ext.asyncio import create_async_engine
from app.core.config import settings

def dsn() -> str:
    url = settings.client_center_database_url or settings.database_url
    if url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+asyncpg://", 1)
    return url

def do_run_sync(connection):
    context.configure(connection=connection, target_metadata=None, version_table_schema=settings.devui_schema)
    with context.begin_transaction():
        context.run_migrations()

async def run_migrations_online():
    engine = create_async_engine(dsn())
    async with engine.begin() as connection:
        await connection.exec_driver_sql(f"CREATE SCHEMA IF NOT EXISTS {settings.devui_schema}")
    async with engine.begin() as connection:
        await connection.run_sync(do_run_sync)
    await engine.dispose()

if context.is_offline_mode():
    context.configure(url=dsn(), literal_binds=True, version_table_schema=settings.devui_schema)
else:
    asyncio.run(run_migrations_online())
