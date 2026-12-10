CREATE OR REPLACE FUNCTION public.get_unread_message_counts()
RETURNS TABLE (chat_id uuid, unread_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT membership.chat_id, count(message.id)
  FROM public.chat_members AS membership
  JOIN public.messages AS message
    ON message.chat_id = membership.chat_id
  LEFT JOIN public.message_receipts AS read_receipt
    ON read_receipt.message_id = message.id
    AND read_receipt.user_id = auth.uid()
    AND read_receipt.read_at IS NOT NULL
  WHERE membership.user_id = auth.uid()
    AND message.sender_id <> auth.uid()
    AND read_receipt.message_id IS NULL
  GROUP BY membership.chat_id;
$$;

REVOKE ALL ON FUNCTION public.get_unread_message_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_unread_message_counts() TO authenticated;
