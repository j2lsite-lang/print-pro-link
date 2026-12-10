CREATE TABLE public.merchant_refresh_attempts (sku text PRIMARY KEY, attempted_at timestamptz NOT NULL DEFAULT now(), status int NOT NULL DEFAULT 0);
ALTER TABLE public.merchant_refresh_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.merchant_refresh_attempts FROM anon, authenticated;
GRANT ALL ON public.merchant_refresh_attempts TO service_role;