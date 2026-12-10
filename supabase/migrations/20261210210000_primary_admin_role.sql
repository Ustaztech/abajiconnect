DO $$
DECLARE
  admin_user_id uuid;
BEGIN
  SELECT id
  INTO admin_user_id
  FROM auth.users
  WHERE lower(email) = 'yahayazaid2021@gmail.com'
    AND deleted_at IS NULL
  LIMIT 1;

  IF admin_user_id IS NULL THEN
    RAISE EXCEPTION
      'Cannot grant admin role: create the Supabase Auth account yahayazaid2021@gmail.com before applying this migration.';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (admin_user_id, 'admin')
  ON CONFLICT (user_id, role) DO NOTHING;
END;
$$;
