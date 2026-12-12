CREATE OR REPLACE FUNCTION public.can_invite_chat_member(_chat_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.chats AS chat
    JOIN public.chat_members AS member
      ON member.chat_id = chat.id
    WHERE chat.id = _chat_id
      AND chat.kind IN ('group', 'channel')
      AND member.user_id = auth.uid()
      AND member.role IN ('owner', 'admin')
  );
$$;

REVOKE ALL ON FUNCTION public.can_invite_chat_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_invite_chat_member(uuid) TO authenticated;

DROP POLICY "Chat owners add members" ON public.chat_members;
CREATE POLICY "Chat admins add regular members"
  ON public.chat_members FOR INSERT TO authenticated
  WITH CHECK (
    role = 'member'
    AND public.can_invite_chat_member(chat_id)
    OR (
      user_id = auth.uid()
      AND role = 'owner'
      AND public.is_chat_creator(chat_id)
    )
  );

DROP POLICY "Members leave or owners remove members" ON public.chat_members;
REVOKE UPDATE, DELETE ON public.chat_members FROM authenticated;

CREATE OR REPLACE FUNCTION public.manage_chat_member(
  _chat_id uuid,
  _target_user_id uuid,
  _action text,
  _role text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  chat_kind text;
  actor_role text;
  target_role text;
BEGIN
  IF current_user_id IS NULL OR _target_user_id IS NULL THEN
    RAISE EXCEPTION 'A signed-in member is required.';
  END IF;

  SELECT kind INTO chat_kind
  FROM public.chats
  WHERE id = _chat_id;

  IF chat_kind IS NULL OR chat_kind NOT IN ('group', 'channel') THEN
    RAISE EXCEPTION 'Group or channel not found.';
  END IF;

  SELECT role INTO actor_role
  FROM public.chat_members
  WHERE chat_id = _chat_id
    AND user_id = current_user_id
  FOR UPDATE;

  IF actor_role IS NULL THEN
    RAISE EXCEPTION 'You are not a member of this group or channel.';
  END IF;

  SELECT role INTO target_role
  FROM public.chat_members
  WHERE chat_id = _chat_id
    AND user_id = _target_user_id
  FOR UPDATE;

  IF _action = 'leave' THEN
    IF _target_user_id <> current_user_id OR target_role IS NULL THEN
      RAISE EXCEPTION 'You can only leave as yourself.';
    END IF;
    IF target_role = 'owner' THEN
      RAISE EXCEPTION 'Transfer ownership before leaving this group or channel.';
    END IF;

    DELETE FROM public.chat_members
    WHERE chat_id = _chat_id
      AND user_id = current_user_id;
  ELSIF _action = 'remove' THEN
    IF actor_role NOT IN ('owner', 'admin') THEN
      RAISE EXCEPTION 'Only an owner or admin can remove members.';
    END IF;
    IF _target_user_id = current_user_id THEN
      RAISE EXCEPTION 'Use the leave action to leave this group or channel.';
    END IF;
    IF target_role IS NULL THEN
      RAISE EXCEPTION 'That user is not a member of this group or channel.';
    END IF;
    IF target_role = 'owner' OR (actor_role = 'admin' AND target_role <> 'member') THEN
      RAISE EXCEPTION 'You do not have permission to remove this member.';
    END IF;

    DELETE FROM public.chat_members
    WHERE chat_id = _chat_id
      AND user_id = _target_user_id;
  ELSIF _action = 'set_role' THEN
    IF actor_role <> 'owner' THEN
      RAISE EXCEPTION 'Only the owner can change member roles.';
    END IF;
    IF _target_user_id = current_user_id OR target_role IS NULL OR target_role = 'owner' THEN
      RAISE EXCEPTION 'Choose an existing non-owner member.';
    END IF;
    IF _role IS NULL OR _role NOT IN ('admin', 'member') THEN
      RAISE EXCEPTION 'Choose a valid member role.';
    END IF;

    UPDATE public.chat_members
    SET role = _role
    WHERE chat_id = _chat_id
      AND user_id = _target_user_id;
  ELSIF _action = 'transfer_ownership' THEN
    IF actor_role <> 'owner' THEN
      RAISE EXCEPTION 'Only the owner can transfer ownership.';
    END IF;
    IF _target_user_id = current_user_id OR target_role IS NULL THEN
      RAISE EXCEPTION 'Choose another existing member.';
    END IF;

    UPDATE public.chat_members
    SET role = 'admin'
    WHERE chat_id = _chat_id
      AND role = 'owner';

    UPDATE public.chat_members
    SET role = 'owner'
    WHERE chat_id = _chat_id
      AND user_id = _target_user_id;

    UPDATE public.chats
    SET created_by = _target_user_id
    WHERE id = _chat_id;
  ELSE
    RAISE EXCEPTION 'Unknown member action.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.manage_chat_member(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_chat_member(uuid, uuid, text, text) TO authenticated;
