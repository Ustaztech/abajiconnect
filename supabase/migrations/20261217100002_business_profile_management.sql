CREATE OR REPLACE FUNCTION public.update_business_profile(
  _business_id uuid,
  _name text,
  _category text,
  _ward text,
  _hours text,
  _about text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  normalized_name text := trim(_name);
  normalized_category text := trim(_category);
  normalized_ward text := trim(_ward);
  normalized_hours text := trim(_hours);
  normalized_about text := trim(_about);
  saved_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to update this business.';
  END IF;

  IF length(normalized_name) NOT BETWEEN 1 AND 80
    OR length(normalized_category) NOT BETWEEN 1 AND 60
    OR length(normalized_ward) NOT BETWEEN 1 AND 80
    OR length(normalized_hours) > 100
    OR length(normalized_about) > 500
  THEN
    RAISE EXCEPTION 'Check the business details and try again.';
  END IF;

  UPDATE public.businesses
  SET
    name = normalized_name,
    category = normalized_category,
    ward = normalized_ward,
    hours = normalized_hours,
    about = normalized_about,
    review_status = 'pending'
  WHERE id = _business_id
    AND owner_id = auth.uid()
  RETURNING review_status INTO saved_status;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only the business owner can update this listing.';
  END IF;

  RETURN saved_status;
END;
$$;

REVOKE ALL ON FUNCTION public.update_business_profile(uuid, text, text, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_business_profile(uuid, text, text, text, text, text)
  TO authenticated;
