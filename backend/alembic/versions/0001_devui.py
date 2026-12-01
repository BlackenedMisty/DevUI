from alembic import op

revision = "0001_devui"
down_revision = None
branch_labels = None
depends_on = None

def upgrade():
    op.execute("CREATE SCHEMA IF NOT EXISTS devui")
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")
    op.execute("""
    CREATE TABLE IF NOT EXISTS devui.conversations (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, project_id text,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
    )""")
    op.execute("""
    CREATE TABLE IF NOT EXISTS devui.messages (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL REFERENCES devui.conversations(id) ON DELETE CASCADE,
      role text NOT NULL, content text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), model text,
      tokens_in integer, tokens_out integer, ttft_ms integer, duration_ms integer
    )""")
    op.execute("CREATE INDEX IF NOT EXISTS messages_conversation_idx ON devui.messages(conversation_id, created_at)")
    op.execute("""
    CREATE TABLE IF NOT EXISTS devui.turn_metrics (
      id bigserial PRIMARY KEY, turn_id text NOT NULL, lane text, num_ctx integer, prompt_tokens integer, output_tokens integer,
      ttft_ms integer, tokens_per_sec double precision, duration_ms integer, tool_calls integer NOT NULL DEFAULT 0,
      gate_decisions integer NOT NULL DEFAULT 0, error_class text, model text, conversation_id uuid, project_id text,
      created_at timestamptz NOT NULL DEFAULT now(), finish_reason text, stop_reason text, total_tokens integer, error_message text,
      num_ctx_requested integer, num_ctx_effective integer, endpoint text, provider text, test_result jsonb, args_hash text
    )""")
    op.execute("""
    CREATE TABLE IF NOT EXISTS devui.job_links (
      id bigserial PRIMARY KEY, job_id bigint NOT NULL, project_id text, local_branch text, local_job_state_path text, created_at timestamptz NOT NULL DEFAULT now()
    )""")
    op.execute("""
    CREATE TABLE IF NOT EXISTS devui.work_logs (
      id bigserial PRIMARY KEY, job_id bigint, request_id bigint, client_id bigint, project_id text, description text NOT NULL,
      work_type text, model_used text, hours_spent numeric, completed_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(),
      comment text, test_summary text, test_result jsonb, commit_sha text, branch text, pushed boolean NOT NULL DEFAULT false, push_actor text
    )""")

def downgrade(): op.execute("DROP SCHEMA IF EXISTS devui CASCADE")
