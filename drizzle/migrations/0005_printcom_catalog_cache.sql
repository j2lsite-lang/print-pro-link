CREATE TABLE public.printcom_catalog_cache (
  cache_key text PRIMARY KEY,
  body text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.printcom_catalog_cache TO service_role;
ALTER TABLE public.printcom_catalog_cache ENABLE ROW LEVEL SECURITY;