from fastapi import APIRouter, HTTPException

from app.services import prompts

router = APIRouter()


@router.get("/api/prompts")
async def list_prompts(q: str = "", limit: int = 400):
    return {"prompts": prompts.list_prompts(q, limit)}


@router.get("/api/prompts/{prompt_id}")
async def read_prompt(prompt_id: str):
    item = prompts.read_prompt(prompt_id)
    if not item:
        raise HTTPException(404, "prompt not found")
    return item
