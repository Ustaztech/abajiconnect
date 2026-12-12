CREATE TABLE public.message_reactions (
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.messages(client_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (emoji IN ('👍', '❤️', '😂', '😮', '😢', '🙏')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (client_id, user_id)
);

CREATE INDEX message_reactions_chat_idx ON public.message_reactions(chat_id, client_id);

ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.message_reactions TO authenticated;

CREATE POLICY "Chat members read message reactions"
  ON public.message_reactions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.messages AS message
      WHERE message.client_id = message_reactions.client_id
        AND message.chat_id = message_reactions.chat_id
        AND public.is_chat_member(message.chat_id)
    )
  );

CREATE POLICY "Chat members add their own reactions"
  ON public.message_reactions FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.messages AS message
      WHERE message.client_id = message_reactions.client_id
        AND message.chat_id = message_reactions.chat_id
        AND public.is_chat_member(message.chat_id)
    )
  );

CREATE POLICY "Chat members update their own reactions"
  ON public.message_reactions FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.messages AS message
      WHERE message.client_id = message_reactions.client_id
        AND message.chat_id = message_reactions.chat_id
        AND public.is_chat_member(message.chat_id)
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.messages AS message
      WHERE message.client_id = message_reactions.client_id
        AND message.chat_id = message_reactions.chat_id
        AND public.is_chat_member(message.chat_id)
    )
  );

CREATE POLICY "Chat members remove their own reactions"
  ON public.message_reactions FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.messages AS message
      WHERE message.client_id = message_reactions.client_id
        AND message.chat_id = message_reactions.chat_id
        AND public.is_chat_member(message.chat_id)
    )
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'message_reactions'
    )
  THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reactions;
  END IF;
END;
$$;
