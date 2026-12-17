ALTER TABLE public.businesses
  ADD COLUMN logo_path text
  CHECK (
    logo_path IS NULL
    OR logo_path LIKE owner_id::text || '/' || id::text || '/logo/%'
  );

ALTER TABLE public.catalog_items
  ADD COLUMN image_path text;

CREATE OR REPLACE FUNCTION public.validate_catalog_item_image_path()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  business_owner uuid;
BEGIN
  IF NEW.image_path IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT owner_id INTO business_owner
  FROM public.businesses
  WHERE id = NEW.business_id;

  IF NOT FOUND
    OR business_owner IS NULL
    OR NEW.image_path NOT LIKE business_owner::text || '/' || NEW.business_id::text || '/products/%'
  THEN
    RAISE EXCEPTION 'Choose a product picture uploaded for this business.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects
    WHERE bucket_id = 'business-catalog-media'
      AND name = NEW.image_path
  ) THEN
    RAISE EXCEPTION 'The uploaded product picture could not be found.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_catalog_item_image_path() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER validate_catalog_item_image_path
  BEFORE INSERT OR UPDATE ON public.catalog_items
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_catalog_item_image_path();

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'business-catalog-media',
  'business-catalog-media',
  false,
  2097152,
  ARRAY['image/jpeg']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Read approved business catalog images"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'business-catalog-media'
    AND EXISTS (
      SELECT 1
      FROM public.businesses AS business
      WHERE business.id::text = (storage.foldername(name))[2]
        AND business.owner_id::text = (storage.foldername(name))[1]
        AND (
          business.owner_id = auth.uid()
          OR (
            business.review_status = 'approved'
            AND (
              business.logo_path = name
              OR EXISTS (
                SELECT 1
                FROM public.catalog_items AS item
                WHERE item.business_id = business.id
                  AND item.image_path = name
              )
            )
          )
        )
    )
  );

CREATE POLICY "Business owners upload catalog images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.businesses AS business
      WHERE business.id::text = (storage.foldername(name))[2]
        AND business.owner_id = auth.uid()
    )
  );

CREATE POLICY "Business owners replace catalog images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.businesses AS business
      WHERE business.id::text = (storage.foldername(name))[2]
        AND business.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.businesses AS business
      WHERE business.id::text = (storage.foldername(name))[2]
        AND business.owner_id = auth.uid()
    )
  );

CREATE POLICY "Business owners remove catalog images"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.businesses AS business
      WHERE business.id::text = (storage.foldername(name))[2]
        AND business.owner_id = auth.uid()
    )
  );

CREATE OR REPLACE FUNCTION public.update_business_logo(
  _business_id uuid,
  _logo_path text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  saved_path text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to update this store logo.';
  END IF;

  IF _logo_path IS NOT NULL THEN
    IF _logo_path NOT LIKE auth.uid()::text || '/' || _business_id::text || '/logo/%' THEN
      RAISE EXCEPTION 'Choose a logo uploaded for this business.';
    END IF;
    IF NOT EXISTS (
      SELECT 1
      FROM storage.objects
      WHERE bucket_id = 'business-catalog-media'
        AND name = _logo_path
    ) THEN
      RAISE EXCEPTION 'The uploaded store logo could not be found.';
    END IF;
  END IF;

  UPDATE public.businesses
  SET logo_path = _logo_path
  WHERE id = _business_id
    AND owner_id = auth.uid()
  RETURNING logo_path INTO saved_path;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only the business owner can update this store logo.';
  END IF;

  RETURN saved_path;
END;
$$;

REVOKE ALL ON FUNCTION public.update_business_logo(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_business_logo(uuid, text) TO authenticated;
