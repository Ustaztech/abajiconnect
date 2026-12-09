INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'community-media',
  'community-media',
  false,
  10485760,
  ARRAY['image/jpeg', 'audio/webm', 'audio/ogg', 'audio/mp4', 'video/mp4', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Chat members and active status viewers read community media"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'community-media'
    AND (
      (
        (storage.foldername(name))[1] = 'status'
        AND EXISTS (
          SELECT 1
          FROM public.status_updates
          WHERE media_path = name
            AND expires_at > now()
        )
      )
      OR (
        (storage.foldername(name))[1] <> 'status'
        AND auth.role() = 'authenticated'
        AND public.is_chat_member((storage.foldername(name))[2]::uuid)
      )
    )
  );

CREATE POLICY "Users upload their own chat or status media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'community-media'
    AND (
      (
        (storage.foldername(name))[1] = auth.uid()::text
        AND public.is_chat_member((storage.foldername(name))[2]::uuid)
      )
      OR (
        (storage.foldername(name))[1] = 'status'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

CREATE POLICY "Users replace their own community media"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'community-media'
    AND (
      (
        (storage.foldername(name))[1] = auth.uid()::text
        AND public.is_chat_member((storage.foldername(name))[2]::uuid)
      )
      OR (
        (storage.foldername(name))[1] = 'status'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  )
  WITH CHECK (
    bucket_id = 'community-media'
    AND (
      (
        (storage.foldername(name))[1] = auth.uid()::text
        AND public.is_chat_member((storage.foldername(name))[2]::uuid)
      )
      OR (
        (storage.foldername(name))[1] = 'status'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

CREATE POLICY "Users delete their own community media"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'community-media'
    AND (
      (
        (storage.foldername(name))[1] = auth.uid()::text
        AND public.is_chat_member((storage.foldername(name))[2]::uuid)
      )
      OR (
        (storage.foldername(name))[1] = 'status'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );
