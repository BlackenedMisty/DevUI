-- DevUI P6 minimal Client Center schema. Backup first.
BEGIN;
ALTER TABLE public.requests ADD COLUMN IF NOT EXISTS state text;
UPDATE public.requests SET state = CASE status
  WHEN 'pending' THEN 'new'
  WHEN 'in-progress' THEN 'in_progress'
  WHEN 'completed' THEN 'production_updated'
  WHEN 'cancelled' THEN 'cancelled'
  ELSE 'new' END
WHERE state IS NULL;
ALTER TABLE public.requests ALTER COLUMN state SET DEFAULT 'new';
ALTER TABLE public.requests ALTER COLUMN state SET NOT NULL;
CREATE INDEX IF NOT EXISTS requests_state_idx ON public.requests(state);

CREATE TABLE IF NOT EXISTS public.client_environments (
  id serial PRIMARY KEY,
  client_id integer NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name text NOT NULL, purpose text NOT NULL DEFAULT 'production',
  criticality text NOT NULL DEFAULT 'standard', host text, port integer NOT NULL DEFAULT 22,
  ssh_user text, auth_type text NOT NULL DEFAULT 'ssh_key', secret_env_name text,
  host_key_fingerprint text, base_url text, token_env_name text,
  timezone text NOT NULL DEFAULT 'Africa/Maputo', enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, host, port)
);

CREATE TABLE IF NOT EXISTS public.jobs (
  id serial PRIMARY KEY,
  client_id integer NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  environment_id integer REFERENCES public.client_environments(id) ON DELETE SET NULL,
  request_id integer NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  phase text NOT NULL DEFAULT 'planning', plan_md text, branch text, commit_sha text,
  deploy_sha text, scheduled_for timestamptz, test_result jsonb, comment text,
  model_used text, pushed boolean NOT NULL DEFAULT false, push_actor text, pushed_at timestamptz,
  started_at timestamptz, finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jobs_request_idx ON public.jobs(request_id);
CREATE INDEX IF NOT EXISTS jobs_phase_idx ON public.jobs(phase);

ALTER TABLE public.communications ADD COLUMN IF NOT EXISTS request_id integer REFERENCES public.requests(id) ON DELETE SET NULL;
ALTER TABLE public.communications ADD COLUMN IF NOT EXISTS external_ref text;
ALTER TABLE public.communications ADD COLUMN IF NOT EXISTS delivery_status text;
ALTER TABLE public.communications ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
ALTER TABLE public.communications ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS communications_request_external_idx ON public.communications(request_id, external_ref) WHERE external_ref IS NOT NULL;
COMMIT;
