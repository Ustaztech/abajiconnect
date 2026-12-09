CREATE TABLE public.user_roles (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'moderator', 'user')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role)
);

CREATE TABLE public.user_lookup_rate_limits (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0
);
REVOKE ALL ON public.user_lookup_rate_limits FROM PUBLIC, anon, authenticated;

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

REVOKE ALL ON FUNCTION public.has_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, text) TO authenticated;

CREATE POLICY "Profiles are publicly viewable"
  ON public.profiles FOR SELECT TO anon, authenticated
  USING (true);
GRANT SELECT ON public.profiles TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.lookup_user_by_email(_email text)
RETURNS TABLE (id uuid, name text, ward text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  requester_id uuid := auth.uid();
  attempt_count integer;
BEGIN
  IF requester_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required.';
  END IF;

  INSERT INTO public.user_lookup_rate_limits (user_id, attempts)
  VALUES (requester_id, 1)
  ON CONFLICT (user_id) DO UPDATE
  SET
    window_started_at = CASE
      WHEN public.user_lookup_rate_limits.window_started_at <= now() - interval '10 minutes'
      THEN now()
      ELSE public.user_lookup_rate_limits.window_started_at
    END,
    attempts = CASE
      WHEN public.user_lookup_rate_limits.window_started_at <= now() - interval '10 minutes'
      THEN 1
      ELSE public.user_lookup_rate_limits.attempts + 1
    END
  RETURNING attempts INTO attempt_count;

  IF attempt_count > 40 THEN
    RAISE EXCEPTION 'Too many account lookups. Try again later.';
  END IF;

  RETURN QUERY
  SELECT p.id, p.name, p.ward
  FROM auth.users AS u
  JOIN public.profiles AS p ON p.id = u.id
  WHERE lower(u.email) = lower(trim(_email))
    AND u.deleted_at IS NULL
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.lookup_user_by_email(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lookup_user_by_email(text) TO authenticated;

CREATE TABLE public.chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('direct', 'group', 'channel')),
  title text NOT NULL DEFAULT '',
  ward text NOT NULL DEFAULT '',
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.is_chat_creator(_chat_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.chats
    WHERE id = _chat_id
      AND created_by = auth.uid()
  );
$$;

CREATE TABLE public.chat_members (
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  muted boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chat_id, user_id)
);

CREATE INDEX chat_members_user_id_idx ON public.chat_members(user_id);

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

  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      least(current_user_id::text, _recipient_id::text) || ':' ||
      greatest(current_user_id::text, _recipient_id::text),
      0
    )
  );

  SELECT c.id INTO existing_chat_id
  FROM public.chats AS c
  JOIN public.chat_members AS first_member
    ON first_member.chat_id = c.id AND first_member.user_id = current_user_id
  JOIN public.chat_members AS second_member
    ON second_member.chat_id = c.id AND second_member.user_id = _recipient_id
  WHERE c.kind = 'direct'
    AND (SELECT count(*) FROM public.chat_members AS member WHERE member.chat_id = c.id) = 2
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

REVOKE ALL ON FUNCTION public.open_direct_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.open_direct_chat(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_chat_member(_chat_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.chat_members
    WHERE chat_id = _chat_id
      AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_chat_admin(_chat_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.chat_members
    WHERE chat_id = _chat_id
      AND user_id = auth.uid()
      AND role IN ('owner', 'admin')
  );
$$;

REVOKE ALL ON FUNCTION public.is_chat_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_chat_admin(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_chat_creator(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_chat_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_chat_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_chat_creator(uuid) TO authenticated;

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('text', 'voice', 'image', 'document', 'product')),
  body jsonb NOT NULL,
  media_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (pg_column_size(body) <= 6291456)
);

CREATE INDEX messages_chat_created_idx ON public.messages(chat_id, created_at DESC);
CREATE INDEX messages_sender_created_idx ON public.messages(sender_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.enforce_message_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  recent_messages integer;
BEGIN
  NEW.created_at := now();
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.sender_id::text, 0));

  IF EXISTS (
    SELECT 1 FROM public.messages WHERE client_id = NEW.client_id
  ) THEN
    RETURN NEW;
  END IF;

  SELECT count(*) INTO recent_messages
  FROM public.messages
  WHERE sender_id = NEW.sender_id
    AND created_at > now() - interval '1 minute';

  IF recent_messages >= 60 THEN
    RAISE EXCEPTION 'Message rate limit exceeded. Wait a minute before sending more.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER messages_rate_limit
  BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_message_rate_limit();
REVOKE ALL ON FUNCTION public.enforce_message_rate_limit() FROM PUBLIC, anon, authenticated;

CREATE TABLE public.message_receipts (
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  delivered_at timestamptz,
  read_at timestamptz,
  PRIMARY KEY (message_id, user_id)
);

CREATE TABLE public.businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  category text NOT NULL CHECK (length(trim(category)) BETWEEN 1 AND 60),
  ward text NOT NULL,
  review_status text NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'approved', 'rejected')),
  hours text NOT NULL DEFAULT '',
  about text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX businesses_public_idx ON public.businesses(ward, category) WHERE review_status = 'approved';
CREATE INDEX businesses_owner_idx ON public.businesses(owner_id);

CREATE TABLE public.catalog_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  price numeric(12, 2) NOT NULL CHECK (price >= 0),
  unit text NOT NULL CHECK (length(trim(unit)) BETWEEN 1 AND 40),
  in_stock boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX catalog_items_business_idx ON public.catalog_items(business_id);

CREATE TABLE public.artisans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  trade text NOT NULL CHECK (length(trim(trade)) BETWEEN 1 AND 80),
  ward text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL DEFAULT '',
  about text NOT NULL DEFAULT '',
  review_status text NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX artisans_public_idx ON public.artisans(ward, trade) WHERE review_status = 'approved';
CREATE INDEX artisans_owner_idx ON public.artisans(user_id);

CREATE TABLE public.status_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  text text NOT NULL CHECK (length(trim(text)) BETWEEN 1 AND 700),
  media_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  CHECK (expires_at <= created_at + interval '24 hours')
);

CREATE INDEX status_updates_active_idx ON public.status_updates(expires_at DESC);

CREATE TABLE public.emergency_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  phone text NOT NULL CHECK (length(trim(phone)) BETWEEN 1 AND 32),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artisans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read their own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "Admins manage user roles"
  ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Chat members read chats"
  ON public.chats FOR SELECT TO authenticated
  USING (public.is_chat_member(id));
CREATE POLICY "Users create chats"
  ON public.chats FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());
CREATE POLICY "Chat owners update chats"
  ON public.chats FOR UPDATE TO authenticated
  USING (created_by = auth.uid() OR public.is_chat_admin(id))
  WITH CHECK (created_by = auth.uid() OR public.is_chat_admin(id));
CREATE POLICY "Chat owners delete chats"
  ON public.chats FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR public.is_chat_admin(id));

CREATE POLICY "Members read chat membership"
  ON public.chat_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_chat_member(chat_id));
CREATE POLICY "Chat owners add members"
  ON public.chat_members FOR INSERT TO authenticated
  WITH CHECK (
    public.is_chat_admin(chat_id)
    OR (
      user_id = auth.uid()
      AND public.is_chat_creator(chat_id)
    )
  );
CREATE POLICY "Members leave or owners remove members"
  ON public.chat_members FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_chat_admin(chat_id));

CREATE POLICY "Members read messages"
  ON public.messages FOR SELECT TO authenticated
  USING (public.is_chat_member(chat_id));
CREATE POLICY "Members send messages"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND public.is_chat_member(chat_id));

CREATE POLICY "Members read their receipts"
  ON public.message_receipts FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.messages
    WHERE id = message_id AND public.is_chat_member(chat_id)
  ));
CREATE POLICY "Recipients create receipts"
  ON public.message_receipts FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.messages
      WHERE id = message_id AND public.is_chat_member(chat_id)
    )
  );
CREATE POLICY "Recipients update receipts"
  ON public.message_receipts FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.messages
      WHERE id = message_id AND public.is_chat_member(chat_id)
    )
  );

CREATE POLICY "Read approved or owned businesses"
  ON public.businesses FOR SELECT TO anon, authenticated
  USING (review_status = 'approved' OR owner_id = auth.uid());
CREATE POLICY "Admins read all businesses"
  ON public.businesses FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users create their businesses"
  ON public.businesses FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() AND review_status = 'pending');
CREATE POLICY "Owners update non-approved businesses"
  ON public.businesses FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() AND review_status IN ('pending', 'rejected'))
  WITH CHECK (owner_id = auth.uid() AND review_status IN ('pending', 'rejected'));
CREATE POLICY "Owners delete non-approved businesses"
  ON public.businesses FOR DELETE TO authenticated
  USING (owner_id = auth.uid() AND review_status IN ('pending', 'rejected'));
CREATE POLICY "Admins moderate businesses"
  ON public.businesses FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins remove businesses"
  ON public.businesses FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Read catalog for visible businesses"
  ON public.catalog_items FOR SELECT TO anon, authenticated
  USING (EXISTS (
    SELECT 1 FROM public.businesses
    WHERE id = business_id AND (review_status = 'approved' OR owner_id = auth.uid())
  ));
CREATE POLICY "Business owners manage catalog"
  ON public.catalog_items FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.businesses
    WHERE id = business_id AND owner_id = auth.uid()
  ));
CREATE POLICY "Business owners update catalog"
  ON public.catalog_items FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.businesses
    WHERE id = business_id AND owner_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.businesses
    WHERE id = business_id AND owner_id = auth.uid()
  ));
CREATE POLICY "Business owners delete catalog"
  ON public.catalog_items FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.businesses
    WHERE id = business_id AND owner_id = auth.uid()
  ));

CREATE POLICY "Read approved or owned artisans"
  ON public.artisans FOR SELECT TO anon, authenticated
  USING (review_status = 'approved' OR user_id = auth.uid());
CREATE POLICY "Admins read all artisans"
  ON public.artisans FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users create their artisan listing"
  ON public.artisans FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND review_status = 'pending');
CREATE POLICY "Owners update non-approved artisan listings"
  ON public.artisans FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND review_status IN ('pending', 'rejected'))
  WITH CHECK (user_id = auth.uid() AND review_status IN ('pending', 'rejected'));
CREATE POLICY "Owners delete non-approved artisan listings"
  ON public.artisans FOR DELETE TO authenticated
  USING (user_id = auth.uid() AND review_status IN ('pending', 'rejected'));
CREATE POLICY "Admins moderate artisans"
  ON public.artisans FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins remove artisans"
  ON public.artisans FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Read active updates"
  ON public.status_updates FOR SELECT TO anon, authenticated
  USING (expires_at > now() OR author_id = auth.uid());
CREATE POLICY "Admins read all updates"
  ON public.status_updates FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'));
CREATE POLICY "Users post their own updates"
  ON public.status_updates FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid());
CREATE POLICY "Authors or moderators delete updates"
  ON public.status_updates FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'));

CREATE POLICY "Read emergency contacts"
  ON public.emergency_contacts FOR SELECT TO anon, authenticated
  USING (true);
CREATE POLICY "Admins manage emergency contacts"
  ON public.emergency_contacts FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

GRANT SELECT ON public.businesses, public.catalog_items, public.artisans, public.status_updates, public.emergency_contacts TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles, public.chats, public.chat_members, public.messages, public.message_receipts TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.businesses, public.catalog_items, public.artisans, public.status_updates, public.emergency_contacts TO authenticated;

DO $$
DECLARE
  target_table text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH target_table IN ARRAY ARRAY['chats', 'chat_members', 'messages', 'message_receipts', 'businesses', 'catalog_items', 'artisans', 'status_updates', 'emergency_contacts']
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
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
