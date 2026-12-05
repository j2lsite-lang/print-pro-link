DROP POLICY IF EXISTS "Anyone can insert devis requests" ON public.devis_requests;
CREATE POLICY "Visitors submit valid devis requests" ON public.devis_requests FOR INSERT TO anon, authenticated
WITH CHECK (
  status = 'new'
  AND length(btrim(name)) BETWEEN 1 AND 200
  AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND length(email) <= 320
  AND (phone IS NULL OR length(phone) <= 50)
  AND (product IS NULL OR length(product) <= 500)
  AND (message IS NULL OR length(message) <= 20000)
);

DROP POLICY IF EXISTS "Anyone can insert callback requests" ON public.callback_requests;
CREATE POLICY "Visitors submit valid callback requests" ON public.callback_requests FOR INSERT TO anon, authenticated
WITH CHECK (
  status = 'new'
  AND length(btrim(name)) BETWEEN 1 AND 200
  AND length(btrim(phone)) BETWEEN 4 AND 50
  AND (time_slot IS NULL OR length(time_slot) <= 100)
  AND (subject IS NULL OR length(subject) <= 500)
  AND (message IS NULL OR length(message) <= 20000)
);

DROP POLICY IF EXISTS "Anyone can upload quote files" ON storage.objects;
CREATE POLICY "Anyone can upload quote files" ON storage.objects FOR INSERT TO anon, authenticated
WITH CHECK (
  bucket_id = 'print-files'
  AND (storage.foldername(name))[1] = 'quotes'
  AND length(name) <= 400
  AND name !~ '\.\.'
  AND (owner_id IS NULL OR owner_id = (select auth.uid()::text))
);