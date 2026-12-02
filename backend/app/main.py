from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import ORJSONResponse
from fastapi.staticfiles import StaticFiles
from app.core.config import settings
from app.core.logging import setup_logging
from app.db import close
from app.api.chat import router as chat_router
from app.api.conversations import router as conversations_router
from app.api.ollama import router as ollama_router
from app.api.system import router as system_router
from app.api.config import router as config_router
from app.api.tools import router as tools_router
from app.api.client import router as client_router
from app.api.developer import router as developer_router
from app.api.git import router as git_router
from app.api.context import router as context_router
from app.api.rag import router as rag_router
from app.api.skills import router as skills_router
from app.api.models import router as models_router
from app.api.agents import router as agents_router
from app.api.sessions import router as sessions_router, project_router as project_files_router
from app.api.prompts import router as prompts_router
from app.api.roleplay import router as roleplay_router, avatars as avatars_router
from app.api.tts import router as tts_router

setup_logging()

@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    await close()

app = FastAPI(title="DevUI", version="0.3.0", default_response_class=ORJSONResponse, lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=False, allow_methods=["*"], allow_headers=["*"])
app.include_router(chat_router)
app.include_router(conversations_router)
app.include_router(ollama_router)
app.include_router(system_router)
app.include_router(config_router)
app.include_router(tools_router)
app.include_router(client_router)
app.include_router(developer_router)
app.include_router(git_router)
app.include_router(context_router)
app.include_router(rag_router)
app.include_router(skills_router)
app.include_router(models_router)
app.include_router(agents_router)
app.include_router(sessions_router)
app.include_router(project_files_router)
app.include_router(prompts_router)
app.include_router(roleplay_router)
app.include_router(avatars_router)
app.include_router(tts_router)

dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True), name="frontend")
