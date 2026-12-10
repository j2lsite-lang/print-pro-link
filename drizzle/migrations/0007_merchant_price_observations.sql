CREATE TABLE public.merchant_price_observations (
  sku text NOT NULL,
  config_key text NOT NULL,
  supplier_ht numeric NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (sku, config_key)
);
ALTER TABLE public.merchant_price_observations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read observed prices" ON public.merchant_price_observations FOR SELECT TO anon USING (true);
GRANT SELECT ON public.merchant_price_observations TO anon;