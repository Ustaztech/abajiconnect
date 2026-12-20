CREATE OR REPLACE FUNCTION public.owns_business_catalog_media(_business_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.businesses AS business
    WHERE business.id::text = _business_id
      AND business.owner_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.owns_business_catalog_media(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owns_business_catalog_media(text) TO authenticated;

DROP POLICY IF EXISTS "Business owners upload catalog images" ON storage.objects;
CREATE POLICY "Business owners upload catalog images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[3] IN ('logo', 'products')
    AND public.owns_business_catalog_media((storage.foldername(name))[2])
  );

DROP POLICY IF EXISTS "Business owners replace catalog images" ON storage.objects;
CREATE POLICY "Business owners replace catalog images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[3] IN ('logo', 'products')
    AND public.owns_business_catalog_media((storage.foldername(name))[2])
  )
  WITH CHECK (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[3] IN ('logo', 'products')
    AND public.owns_business_catalog_media((storage.foldername(name))[2])
  );

DROP POLICY IF EXISTS "Business owners remove catalog images" ON storage.objects;
CREATE POLICY "Business owners remove catalog images"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'business-catalog-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[3] IN ('logo', 'products')
    AND public.owns_business_catalog_media((storage.foldername(name))[2])
  );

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
  );
$$;

REVOKE ALL ON FUNCTION public.can_post_to_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_post_to_chat(uuid) TO authenticated;

DROP POLICY IF EXISTS "Members send messages" ON public.messages;
CREATE POLICY "Members send messages"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND public.can_post_to_chat(chat_id));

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
    RAISE EXCEPTION 'Enter a group or channel name between 1 and 80 characters.';
  END IF;
  IF _description IS NULL OR char_length(btrim(_description)) > 500 THEN
    RAISE EXCEPTION 'Description must be 500 characters or fewer.';
  END IF;
  IF _ward IS NULL OR btrim(_ward) NOT IN (
    'Abaji Central',
    'Agyana/Pandagi',
    'Alu/Mamagi',
    'Gawu',
    'Nuku',
    'Rimba/Ebagi',
    'Yaba',
    'Northeast',
    'Southeast'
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
