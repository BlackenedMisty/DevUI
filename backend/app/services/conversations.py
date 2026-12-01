from __future__ import annotations
import json
from app.db import pool

async def list_conversations() -> list[dict]:
    p = await pool(); rows = await p.fetch("SELECT * FROM conversations ORDER BY updated_at DESC"); return [dict(r) for r in rows]

async def create_conversation(title: str, project_id: str | None = None) -> dict:
    p = await pool(); row = await p.fetchrow("INSERT INTO conversations(title,project_id) VALUES($1,$2) RETURNING *", title, project_id); return dict(row)

async def get_conversation(conversation_id: str) -> dict | None:
    p = await pool(); row = await p.fetchrow("SELECT * FROM conversations WHERE id=$1", conversation_id); return dict(row) if row else None

async def get_messages(conversation_id: str) -> list[dict]:
    p = await pool(); rows = await p.fetch("SELECT * FROM messages WHERE conversation_id=$1 ORDER BY created_at", conversation_id); return [dict(r) for r in rows]

async def rename_conversation(conversation_id: str, title: str) -> dict:
    p = await pool(); row = await p.fetchrow("UPDATE conversations SET title=$2, updated_at=now() WHERE id=$1 RETURNING *", conversation_id, title); return dict(row)

async def set_project(conversation_id: str, project_id: str | None) -> dict:
    p = await pool(); row = await p.fetchrow("UPDATE conversations SET project_id=$2, updated_at=now() WHERE id=$1 RETURNING *", conversation_id, project_id); return dict(row)

async def delete_conversation(conversation_id: str) -> None:
    p = await pool(); await p.execute("DELETE FROM conversations WHERE id=$1", conversation_id)

async def add_message(conversation_id: str, role: str, content: str, model: str | None = None, tokens_in: int | None = None, tokens_out: int | None = None, ttft_ms: int | None = None, duration_ms: int | None = None) -> dict:
    p = await pool(); row = await p.fetchrow("INSERT INTO messages(conversation_id,role,content,model,tokens_in,tokens_out,ttft_ms,duration_ms) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *", conversation_id, role, content, model, tokens_in, tokens_out, ttft_ms, duration_ms); return dict(row)

async def add_turn_metrics(metrics: dict) -> None:
    p = await pool(); await p.execute("""
      INSERT INTO turn_metrics(turn_id,lane,num_ctx,prompt_tokens,output_tokens,ttft_ms,tokens_per_sec,duration_ms,tool_calls,gate_decisions,error_class,model,conversation_id,project_id,created_at,finish_reason,stop_reason,total_tokens,error_message,num_ctx_requested,num_ctx_effective,endpoint,provider,test_result,args_hash)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,now(),$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
    """, metrics.get("turn_id"), metrics.get("lane"), metrics.get("num_ctx"), metrics.get("prompt_tokens"), metrics.get("output_tokens"), metrics.get("ttft_ms"), metrics.get("tokens_per_sec"), metrics.get("duration_ms"), metrics.get("tool_calls", 0), metrics.get("gate_decisions", 0), metrics.get("error_class"), metrics.get("model"), metrics.get("conversation_id"), metrics.get("project_id"), metrics.get("finish_reason"), metrics.get("stop_reason"), metrics.get("total_tokens"), metrics.get("error_message"), metrics.get("num_ctx_requested"), metrics.get("num_ctx_effective"), metrics.get("endpoint"), metrics.get("provider"), json.dumps(metrics.get("test_result")) if metrics.get("test_result") is not None else None, metrics.get("args_hash"))
