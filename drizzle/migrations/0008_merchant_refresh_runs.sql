CREATE TABLE public.merchant_refresh_runs (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, started_at timestamptz NOT NULL DEFAULT now(), priced int NOT NULL DEFAULT 0);
ALTER TABLE public.merchant_refresh_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.merchant_refresh_runs FROM anon, authenticated;
GRANT ALL ON public.merchant_refresh_runs TO service_role;