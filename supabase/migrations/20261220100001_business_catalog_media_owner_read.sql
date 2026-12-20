DROP POLICY IF EXISTS "Business owners read catalog images" ON storage.objects;
CREATE POLICY "Business owners read catalog images"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[3] IN ('logo', 'products')
    AND public.owns_business_catalog_media((storage.foldername(name))[2])
  );
