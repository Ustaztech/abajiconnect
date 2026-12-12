ALTER TABLE public.chats
  ADD COLUMN description text NOT NULL DEFAULT ''
    CHECK (char_length(description) <= 500);

DROP POLICY "Chat owners update chats" ON public.chats;
REVOKE UPDATE ON public.chats FROM authenticated;

CREATE OR REPLACE FUNCTION public.update_chat_profile(
  _chat_id uuid,
  _title text,
  _ward text,
  _description text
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
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'A signed-in member is required.';
  END IF;

  SELECT kind INTO chat_kind
  FROM public.chats
  WHERE id = _chat_id
  FOR UPDATE;

  IF chat_kind IS NULL OR chat_kind NOT IN ('group', 'channel') THEN
    RAISE EXCEPTION 'Group or channel not found.';
  END IF;

  SELECT role INTO actor_role
  FROM public.chat_members
  WHERE chat_id = _chat_id
    AND user_id = current_user_id;

  IF actor_role IS NULL OR actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only an owner or admin can edit group details.';
  END IF;
  IF _title IS NULL OR char_length(btrim(_title)) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Enter a group name between 1 and 80 characters.';
  END IF;
  IF _description IS NULL OR char_length(btrim(_description)) > 500 THEN
    RAISE EXCEPTION 'Group description must be 500 characters or fewer.';
  END IF;
  IF _ward IS NULL OR btrim(_ward) NOT IN (
    'Abaji Central',
    'Agyana/Pandagi',
    'Alu/Mamagi',
    'Gawu',
    'Nuku',
    'Rimba/Ebagi',
    'Yaba'
  ) THEN
    RAISE EXCEPTION 'Choose a valid ward.';
  END IF;

  UPDATE public.chats
  SET
    title = btrim(_title),
    ward = btrim(_ward),
    description = btrim(_description)
  WHERE id = _chat_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_chat_profile(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_chat_profile(uuid, text, text, text) TO authenticated;
