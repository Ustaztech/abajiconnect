ALTER TABLE public.businesses
  ADD COLUMN contact_phone text NOT NULL DEFAULT ''
  CHECK (length(contact_phone) <= 32);

CREATE OR REPLACE FUNCTION public.set_business_contact_phone(_business_id uuid, _phone text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  normalized_phone text := trim(_phone);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication is required.';
  END IF;
  IF length(normalized_phone) > 32 THEN
    RAISE EXCEPTION 'Phone numbers must be 32 characters or fewer.';
  END IF;

  UPDATE public.businesses
  SET contact_phone = normalized_phone
  WHERE id = _business_id
    AND owner_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only the business owner can change this contact number.';
  END IF;
  RETURN normalized_phone;
END;
$$;

REVOKE ALL ON FUNCTION public.set_business_contact_phone(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_business_contact_phone(uuid, text) TO authenticated;

ALTER TABLE public.user_roles
  DROP CONSTRAINT IF EXISTS user_roles_role_check;
ALTER TABLE public.user_roles
  ADD CONSTRAINT user_roles_role_check
  CHECK (role IN ('admin', 'moderator', 'user', 'poster'));

ALTER TABLE public.profiles
  ADD COLUMN avatar_path text
  CHECK (avatar_path IS NULL OR avatar_path = id::text || '/avatar.jpg');

UPDATE public.profiles AS profile
SET avatar_path = profile.id::text || '/avatar.jpg'
WHERE EXISTS (
  SELECT 1
  FROM storage.objects AS object
  WHERE object.bucket_id = 'profile-avatars'
    AND object.name = profile.id::text || '/avatar.jpg'
);

CREATE TABLE public.user_privacy (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_photo_visibility text NOT NULL DEFAULT 'everyone'
    CHECK (profile_photo_visibility IN ('everyone', 'contacts', 'nobody')),
  status_visibility text NOT NULL DEFAULT 'everyone'
    CHECK (status_visibility IN ('everyone', 'contacts', 'nobody')),
  chat_visibility text NOT NULL DEFAULT 'everyone'
    CHECK (chat_visibility IN ('everyone', 'contacts', 'nobody')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_privacy ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.user_privacy TO authenticated;

CREATE POLICY "Users manage their own privacy settings"
  ON public.user_privacy FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.are_direct_contacts(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND _user_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.chats AS chat
      JOIN public.chat_members AS viewer
        ON viewer.chat_id = chat.id
       AND viewer.user_id = auth.uid()
      JOIN public.chat_members AS contact
        ON contact.chat_id = chat.id
       AND contact.user_id = _user_id
      WHERE chat.kind = 'direct'
    );
$$;

CREATE OR REPLACE FUNCTION public.can_view_profile_photo(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    auth.uid() = _user_id
    OR public.has_role(auth.uid(), 'admin')
    OR CASE COALESCE(
      (SELECT privacy.profile_photo_visibility
       FROM public.user_privacy AS privacy
       WHERE privacy.user_id = _user_id),
      'everyone'
    )
      WHEN 'everyone' THEN true
      WHEN 'contacts' THEN public.are_direct_contacts(_user_id)
      ELSE false
    END,
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.can_view_status(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    auth.uid() = _user_id
    OR CASE COALESCE(
      (SELECT privacy.status_visibility
       FROM public.user_privacy AS privacy
       WHERE privacy.user_id = _user_id),
      'everyone'
    )
      WHEN 'everyone' THEN true
      WHEN 'contacts' THEN public.are_direct_contacts(_user_id)
      ELSE false
    END,
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.can_start_direct_chat(_recipient_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    auth.uid() IS NOT NULL
    AND _recipient_id IS NOT NULL
    AND auth.uid() <> _recipient_id
    AND CASE COALESCE(
      (SELECT privacy.chat_visibility
       FROM public.user_privacy AS privacy
       WHERE privacy.user_id = _recipient_id),
      'everyone'
    )
      WHEN 'everyone' THEN true
      WHEN 'contacts' THEN public.are_direct_contacts(_recipient_id)
      ELSE false
    END,
    false
  );
$$;

REVOKE ALL ON FUNCTION public.are_direct_contacts(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_view_profile_photo(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_view_status(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_start_direct_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.are_direct_contacts(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_profile_photo(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_status(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_start_direct_chat(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.visible_profile_avatars(_user_ids uuid[])
RETURNS TABLE (user_id uuid, object_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT profile.id, profile.avatar_path
  FROM public.profiles AS profile
  WHERE profile.id = ANY(COALESCE(_user_ids, ARRAY[]::uuid[]))
    AND profile.avatar_path IS NOT NULL
    AND public.can_view_profile_photo(profile.id);
$$;

REVOKE ALL ON FUNCTION public.visible_profile_avatars(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.visible_profile_avatars(uuid[]) TO anon, authenticated;

DROP POLICY IF EXISTS "Users read their own profile avatar objects" ON storage.objects;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'profile-avatars',
  'profile-avatars',
  false,
  2097152,
  ARRAY['image/jpeg']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Users read permitted profile avatar objects"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/avatar[.]jpg$'
    AND public.can_view_profile_photo(
      CASE
        WHEN split_part(name, '/', 1) ~*
          '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN split_part(name, '/', 1)::uuid
        ELSE NULL
      END
    )
  );

CREATE POLICY "Users delete their own profile avatar objects"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND name = auth.uid()::text || '/avatar.jpg'
  );

CREATE OR REPLACE FUNCTION public.enforce_direct_chat_privacy()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target_kind text;
  recipient_id uuid;
BEGIN
  SELECT chat.kind, member.user_id
  INTO target_kind, recipient_id
  FROM public.chats AS chat
  LEFT JOIN public.chat_members AS member
    ON member.chat_id = chat.id
   AND member.user_id <> NEW.sender_id
  WHERE chat.id = NEW.chat_id
  LIMIT 1;

  IF target_kind = 'direct'
    AND recipient_id IS NOT NULL
    AND NOT public.can_start_direct_chat(recipient_id)
  THEN
    RAISE EXCEPTION 'This user is not accepting direct messages from you.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_direct_chat_privacy() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER enforce_direct_chat_privacy
  BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_direct_chat_privacy();

CREATE OR REPLACE FUNCTION public.enforce_direct_chat_member_privacy()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target_kind text;
BEGIN
  SELECT kind INTO target_kind
  FROM public.chats
  WHERE id = NEW.chat_id;

  IF target_kind = 'direct'
    AND NEW.user_id <> auth.uid()
    AND NOT public.can_start_direct_chat(NEW.user_id)
  THEN
    RAISE EXCEPTION 'This user is not accepting new direct chats from you.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_direct_chat_member_privacy() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER enforce_direct_chat_member_privacy
  BEFORE INSERT ON public.chat_members
  FOR EACH ROW EXECUTE FUNCTION public.enforce_direct_chat_member_privacy();

DROP POLICY IF EXISTS "Read active updates" ON public.status_updates;
CREATE POLICY "Read visible active updates"
  ON public.status_updates FOR SELECT TO anon, authenticated
  USING (
    (expires_at > now() AND public.can_view_status(author_id))
    OR author_id = auth.uid()
  );

CREATE TABLE public.community_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  publisher_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 3000),
  ward text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.community_announcements ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.community_announcements TO anon, authenticated;
GRANT INSERT, DELETE ON public.community_announcements TO authenticated;

CREATE POLICY "Anyone reads community announcements"
  ON public.community_announcements FOR SELECT TO anon, authenticated
  USING (true);
CREATE POLICY "Approved posters publish announcements"
  ON public.community_announcements FOR INSERT TO authenticated
  WITH CHECK (
    publisher_id = auth.uid()
    AND (
      public.has_role(auth.uid(), 'poster')
      OR public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'moderator')
    )
  );
CREATE POLICY "Publishers or moderators remove announcements"
  ON public.community_announcements FOR DELETE TO authenticated
  USING (
    publisher_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'moderator')
  );

CREATE TABLE public.moderation_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_kind text NOT NULL
    CHECK (target_kind IN ('artisan', 'business', 'status_update', 'community_announcement')),
  target_id uuid NOT NULL,
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 5 AND 1000),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'resolved', 'dismissed')),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX one_open_report_per_reporter_and_target
  ON public.moderation_reports(reporter_id, target_kind, target_id)
  WHERE status = 'open';
CREATE INDEX moderation_reports_status_created_idx
  ON public.moderation_reports(status, created_at DESC);

ALTER TABLE public.moderation_reports ENABLE ROW LEVEL SECURITY;
GRANT INSERT ON public.moderation_reports TO authenticated;
GRANT SELECT, UPDATE ON public.moderation_reports TO authenticated;

CREATE POLICY "Users submit reports for themselves"
  ON public.moderation_reports FOR INSERT TO authenticated
  WITH CHECK (
    reporter_id = auth.uid()
    AND status = 'open'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
  );
CREATE POLICY "Moderators review reports"
  ON public.moderation_reports FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'moderator')
  );
CREATE POLICY "Moderators resolve reports"
  ON public.moderation_reports FOR UPDATE TO authenticated
  USING (
    status = 'open'
    AND (
      public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'moderator')
    )
  )
  WITH CHECK (
    status IN ('resolved', 'dismissed')
    AND reviewed_by = auth.uid()
    AND reviewed_at IS NOT NULL
    AND (
      public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'moderator')
    )
  );

CREATE OR REPLACE FUNCTION public.admin_list_users()
RETURNS TABLE (
  id uuid,
  email text,
  name text,
  about text,
  ward text,
  business text,
  created_at timestamptz,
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
    COALESCE(array_agg(role.role ORDER BY role.role)
      FILTER (WHERE role.role IS NOT NULL), ARRAY[]::text[])
  FROM auth.users AS account
  LEFT JOIN public.profiles AS profile ON profile.id = account.id
  LEFT JOIN public.user_roles AS role ON role.user_id = account.id
  WHERE account.deleted_at IS NULL
  GROUP BY account.id, account.email, profile.name, profile.about,
    profile.ward, profile.business, account.created_at
  ORDER BY account.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_users() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users() TO authenticated;

DO $$
DECLARE
  target_table text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH target_table IN ARRAY ARRAY['community_announcements', 'moderation_reports']
    LOOP
      IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = target_table
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', target_table);
      END IF;
    END LOOP;
  END IF;
END;
$$;
