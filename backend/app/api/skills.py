from fastapi import APIRouter, HTTPException
from app.services import skills

router = APIRouter()

@router.get("/api/skills")
async def list_skills():
    return {"skills": skills.list_skills()}

@router.get("/api/skills/search")
async def search(q: str = ""):
    return {"query": q, "skills": skills.search_skills(q)}

@router.get("/api/skills/{skill_id}")
async def read(skill_id: str):
    item = skills.read_skill(skill_id)
    if not item: raise HTTPException(404, "skill not found")
    return item
