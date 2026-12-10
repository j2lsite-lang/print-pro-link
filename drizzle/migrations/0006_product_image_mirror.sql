CREATE TABLE public.product_image_mirror (
  source_key text PRIMARY KEY,
  storage_path text NOT NULL,
  content_type text NOT NULL,
  byte_size integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX product_image_mirror_path_idx ON public.product_image_mirror (storage_path);
ALTER TABLE public.product_image_mirror ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_image_mirror FROM anon, authenticated;