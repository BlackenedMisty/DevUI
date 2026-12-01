from fastapi import APIRouter
from app.services import models

router = APIRouter()

@router.get("/api/models")
async def list_models():
    return models.list_models()

@router.get("/api/models/{name}")
async def get_model(name: str):
    item = models.resolve(name)
    return {"model": item} if item else {"model": None}
