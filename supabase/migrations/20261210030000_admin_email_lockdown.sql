CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() = _user_id
    AND (
      _role NOT IN ('admin', 'moderator')
      OR lower(COALESCE(auth.jwt() ->> 'email', '')) = 'yahayazaid2021@gmail.com'
    )
    AND EXISTS (
      SELECT 1
      FROM public.user_roles
      WHERE user_id = _user_id
        AND role = _role
    );
$$;
