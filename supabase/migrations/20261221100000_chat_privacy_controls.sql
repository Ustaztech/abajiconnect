CREATE TABLE public.blocked_users (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, blocked_user_id),
  CHECK (user_id <> blocked_user_id)
);

ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.blocked_users TO authenticated;

CREATE POLICY "Users manage their own blocked users"
  ON public.blocked_users FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.is_user_blocked(_user_id uuid)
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
      FROM public.blocked_users
      WHERE user_id = auth.uid()
        AND blocked_user_id = _user_id
    );
$$;

CREATE OR REPLACE FUNCTION public.set_user_blocked(_user_id uuid, _blocked boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'Choose another signed-in member to block or unblock.';
  END IF;

  IF _blocked THEN
    INSERT INTO public.blocked_users (user_id, blocked_user_id)
    VALUES (auth.uid(), _user_id)
    ON CONFLICT (user_id, blocked_user_id) DO NOTHING;
  ELSE
    DELETE FROM public.blocked_users
    WHERE user_id = auth.uid()
      AND blocked_user_id = _user_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_chat_muted(_chat_id uuid, _muted boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR _chat_id IS NULL OR _muted IS NULL THEN
    RAISE EXCEPTION 'A signed-in chat member is required.';
  END IF;

  UPDATE public.chat_members
  SET muted = _muted
  WHERE chat_id = _chat_id
    AND user_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'You are not a member of this conversation.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.is_user_blocked(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_user_blocked(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_chat_muted(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_user_blocked(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_user_blocked(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_chat_muted(uuid, boolean) TO authenticated;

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
    AND NOT EXISTS (
      SELECT 1
      FROM public.blocked_users AS blocked
      WHERE (blocked.user_id = auth.uid() AND blocked.blocked_user_id = _recipient_id)
         OR (blocked.user_id = _recipient_id AND blocked.blocked_user_id = auth.uid())
    )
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

CREATE OR REPLACE FUNCTION public.can_view_status(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    auth.uid() = _user_id
    OR (
      (auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.blocked_users AS blocked
        WHERE (blocked.user_id = auth.uid() AND blocked.blocked_user_id = _user_id)
           OR (blocked.user_id = _user_id AND blocked.blocked_user_id = auth.uid())
      ))
      AND CASE COALESCE(
        (SELECT privacy.status_visibility
         FROM public.user_privacy AS privacy
         WHERE privacy.user_id = _user_id),
        'everyone'
      )
        WHEN 'everyone' THEN true
        WHEN 'contacts' THEN public.are_direct_contacts(_user_id)
        ELSE false
      END
    ),
    false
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
    OR (
      (auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.blocked_users AS blocked
        WHERE (blocked.user_id = auth.uid() AND blocked.blocked_user_id = _user_id)
           OR (blocked.user_id = _user_id AND blocked.blocked_user_id = auth.uid())
      ))
      AND (
        public.has_role(auth.uid(), 'admin')
        OR CASE COALESCE(
          (SELECT privacy.profile_photo_visibility
           FROM public.user_privacy AS privacy
           WHERE privacy.user_id = _user_id),
          'everyone'
        )
          WHEN 'everyone' THEN true
          WHEN 'contacts' THEN public.are_direct_contacts(_user_id)
          ELSE false
        END
      )
    ),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.open_direct_chat(_recipient_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  existing_chat_id uuid;
  new_chat_id uuid;
BEGIN
  IF current_user_id IS NULL OR _recipient_id IS NULL OR current_user_id = _recipient_id THEN
    RAISE EXCEPTION 'A different authenticated recipient is required.';
  END IF;
  IF NOT public.can_start_direct_chat(_recipient_id) THEN
    RAISE EXCEPTION 'This user is not accepting direct chats from you.';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      least(current_user_id::text, _recipient_id::text) || ':' ||
      greatest(current_user_id::text, _recipient_id::text),
      0
    )
  );

  SELECT chat.id INTO existing_chat_id
  FROM public.chats AS chat
  JOIN public.chat_members AS first_member
    ON first_member.chat_id = chat.id AND first_member.user_id = current_user_id
  JOIN public.chat_members AS second_member
    ON second_member.chat_id = chat.id AND second_member.user_id = _recipient_id
  WHERE chat.kind = 'direct'
    AND (SELECT count(*) FROM public.chat_members AS member WHERE member.chat_id = chat.id) = 2
  LIMIT 1;

  IF existing_chat_id IS NOT NULL THEN
    RETURN existing_chat_id;
  END IF;

  INSERT INTO public.chats (kind, created_by)
  VALUES ('direct', current_user_id)
  RETURNING id INTO new_chat_id;

  INSERT INTO public.chat_members (chat_id, user_id, role)
  VALUES
    (new_chat_id, current_user_id, 'owner'),
    (new_chat_id, _recipient_id, 'member');

  RETURN new_chat_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.can_post_to_chat(_chat_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.chats AS chat
    JOIN public.chat_members AS member ON member.chat_id = chat.id
    WHERE chat.id = _chat_id
      AND member.user_id = auth.uid()
      AND (chat.kind <> 'channel' OR member.role IN ('owner', 'admin'))
      AND (
        chat.kind <> 'direct'
        OR NOT EXISTS (
          SELECT 1
          FROM public.chat_members AS peer
          JOIN public.blocked_users AS blocked
            ON (blocked.user_id = member.user_id AND blocked.blocked_user_id = peer.user_id)
            OR (blocked.user_id = peer.user_id AND blocked.blocked_user_id = member.user_id)
          WHERE peer.chat_id = chat.id
            AND peer.user_id <> member.user_id
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_start_direct_chat(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_view_status(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_view_profile_photo(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.open_direct_chat(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_post_to_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_start_direct_chat(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_status(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_profile_photo(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_direct_chat(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_post_to_chat(uuid) TO authenticated;
