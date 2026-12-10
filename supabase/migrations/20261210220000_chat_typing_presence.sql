CREATE POLICY "Chat members read typing presence"
  ON realtime.messages FOR SELECT TO authenticated
  USING (
    realtime.messages.extension = 'presence'
    AND CASE
      WHEN realtime.topic() ~ '^chat-typing:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      THEN public.is_chat_member(substring(realtime.topic() FROM 13)::uuid)
      ELSE false
    END
  );

CREATE POLICY "Chat members send typing presence"
  ON realtime.messages FOR INSERT TO authenticated
  WITH CHECK (
    realtime.messages.extension = 'presence'
    AND CASE
      WHEN realtime.topic() ~ '^chat-typing:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      THEN public.is_chat_member(substring(realtime.topic() FROM 13)::uuid)
      ELSE false
    END
  );
