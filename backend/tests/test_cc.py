import asyncio
import uuid

from app.db import pool
from app.services import cc_job_store


def test_start_plan_and_refuse_bad_transition():
    async def scenario():
        p = await pool()
        name = "TEST-" + uuid.uuid4().hex[:8]
        client = await p.fetchrow("INSERT INTO public.clients(name,project_name,project_path) VALUES($1,$2,$3) RETURNING id", name, "test-project", "/tmp")
        try:
            request = await p.fetchrow("INSERT INTO public.requests(client_id,title,state) VALUES($1,'TEST request','approved') RETURNING id", client["id"])
            job = await cc_job_store.start_job(request["id"])
            assert job["phase"] == "planning"
            assert await cc_job_store.p_state_for(request["id"]) == "in_progress"
            built = await cc_job_store.approve_plan(job["id"], "plan body")
            assert built["phase"] == "building"
            assert built["plan_md"] == "plan body"
            try:
                await cc_job_store.set_request_state(request["id"], "new")
                raise AssertionError("bad transition was accepted")
            except ValueError:
                pass
            done = await cc_job_store.set_job_phase(job["id"], "done", test_result={"test_failed_count": 0})
            assert done["phase"] == "done"
            pushed = await cc_job_store.push_complete(job["id"], "a" * 40, {"test_failed_count": 0, "test_count": 1})
            assert pushed["pushed"] is True
            assert await cc_job_store.p_state_for(request["id"]) == "code_complete"
        finally:
            await p.execute("DELETE FROM public.clients WHERE id=$1", client["id"])
    asyncio.run(scenario())
