CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() = _user_id
    AND EXISTS (
      SELECT 1
      FROM public.user_roles
      WHERE user_id = _user_id
        AND role = _role
    );
$$;

CREATE OR REPLACE FUNCTION public.protect_primary_admin_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.role = 'admin' THEN
    IF TG_OP = 'DELETE' AND EXISTS (
      SELECT 1
      FROM auth.users
      WHERE id = OLD.user_id
        AND lower(email) = 'yahayazaid2021@gmail.com'
    ) THEN
      RAISE EXCEPTION 'The primary administrator role cannot be removed.';
    END IF;

    IF TG_OP = 'UPDATE'
      AND (NEW.role <> OLD.role OR NEW.user_id <> OLD.user_id)
      AND EXISTS (
        SELECT 1
        FROM auth.users
        WHERE id = OLD.user_id
          AND lower(email) = 'yahayazaid2021@gmail.com'
      )
    THEN
      RAISE EXCEPTION 'The primary administrator role cannot be changed.';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_primary_admin_role() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS protect_primary_admin_role ON public.user_roles;
CREATE TRIGGER protect_primary_admin_role
  BEFORE UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.protect_primary_admin_role();

DROP FUNCTION public.admin_list_users();
CREATE FUNCTION public.admin_list_users()
RETURNS TABLE (
  id uuid,
  email text,
  name text,
  about text,
  ward text,
  business text,
  created_at timestamptz,
  banned_until timestamptz,
  roles text[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only administrators can list user accounts.';
  END IF;

  RETURN QUERY
  SELECT
    account.id,
    account.email::text,
    COALESCE(profile.name, ''),
    COALESCE(profile.about, ''),
    COALESCE(profile.ward, ''),
    COALESCE(profile.business, ''),
    account.created_at,
    account.banned_until,
    COALESCE(array_agg(role.role ORDER BY role.role)
      FILTER (WHERE role.role IS NOT NULL), ARRAY[]::text[])
  FROM auth.users AS account
  LEFT JOIN public.profiles AS profile ON profile.id = account.id
  LEFT JOIN public.user_roles AS role ON role.user_id = account.id
  WHERE account.deleted_at IS NULL
  GROUP BY account.id, account.email, profile.name, profile.about,
    profile.ward, profile.business, account.created_at, account.banned_until
  ORDER BY account.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_users() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users() TO authenticated;
