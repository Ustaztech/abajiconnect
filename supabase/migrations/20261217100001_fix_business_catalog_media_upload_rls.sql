CREATE OR REPLACE FUNCTION public.owns_business_catalog_media(_business_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.businesses AS business
    WHERE business.id::text = _business_id
      AND business.owner_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.owns_business_catalog_media(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owns_business_catalog_media(text) TO authenticated;

DROP POLICY IF EXISTS "Business owners upload catalog images" ON storage.objects;
CREATE POLICY "Business owners upload catalog images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[3] IN ('logo', 'products')
    AND public.owns_business_catalog_media((storage.foldername(name))[2])
  );

DROP POLICY IF EXISTS "Business owners replace catalog images" ON storage.objects;
CREATE POLICY "Business owners replace catalog images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[3] IN ('logo', 'products')
    AND public.owns_business_catalog_media((storage.foldername(name))[2])
  )
  WITH CHECK (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[3] IN ('logo', 'products')
    AND public.owns_business_catalog_media((storage.foldername(name))[2])
  );

DROP POLICY IF EXISTS "Business owners remove catalog images" ON storage.objects;
CREATE POLICY "Business owners remove catalog images"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[3] IN ('logo', 'products')
    AND public.owns_business_catalog_media((storage.foldername(name))[2])
  );
