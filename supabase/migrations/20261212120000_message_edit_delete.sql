ALTER TABLE public.messages
  ADD COLUMN edited_at timestamptz;

CREATE OR REPLACE FUNCTION public.edit_own_text_message(_client_id uuid, _text text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  message_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication is required.';
  END IF;
  IF _text IS NULL OR length(btrim(_text)) = 0 THEN
    RAISE EXCEPTION 'A message cannot be empty.';
  END IF;
  IF length(btrim(_text)) > 4000 THEN
    RAISE EXCEPTION 'Messages can contain at most 4,000 characters.';
  END IF;

  UPDATE public.messages
  SET body = jsonb_set(body, '{text}', to_jsonb(btrim(_text)), false),
      edited_at = now()
  WHERE client_id = _client_id
    AND sender_id = auth.uid()
    AND kind = 'text'
    AND body->>'type' = 'text'
    AND created_at >= now() - interval '15 minutes'
    AND public.is_chat_member(chat_id);

  GET DIAGNOSTICS message_count = ROW_COUNT;
  IF message_count = 0 THEN
    RAISE EXCEPTION 'This message can no longer be edited.';
  END IF;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_own_text_message(_client_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  message_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication is required.';
  END IF;

  DELETE FROM public.messages
  WHERE client_id = _client_id
    AND sender_id = auth.uid()
    AND kind = 'text'
    AND public.is_chat_member(chat_id);

  GET DIAGNOSTICS message_count = ROW_COUNT;
  IF message_count = 0 THEN
    RAISE EXCEPTION 'This message cannot be deleted.';
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.edit_own_text_message(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_own_text_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.edit_own_text_message(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_own_text_message(uuid) TO authenticated;
