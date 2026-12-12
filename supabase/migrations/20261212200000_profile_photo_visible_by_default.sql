CREATE OR REPLACE FUNCTION public.can_view_profile_photo(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    _user_id IS NOT NULL
    AND (
      auth.uid() = _user_id
      OR COALESCE(
        (SELECT privacy.profile_photo_visibility
         FROM public.user_privacy AS privacy
         WHERE privacy.user_id = _user_id),
        'everyone'
      ) <> 'nobody'
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.can_view_profile_photo(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_profile_photo(uuid) TO anon, authenticated;
