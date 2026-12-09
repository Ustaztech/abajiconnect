INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'profile-avatars',
  'profile-avatars',
  true,
  2097152,
  ARRAY['image/jpeg']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Users read their own profile avatar objects"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND name = auth.uid()::text || '/avatar.jpg'
  );

CREATE POLICY "Users upload their own profile avatar objects"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'profile-avatars'
    AND name = auth.uid()::text || '/avatar.jpg'
  );

CREATE POLICY "Users update their own profile avatar objects"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND name = auth.uid()::text || '/avatar.jpg'
  )
  WITH CHECK (
    bucket_id = 'profile-avatars'
    AND name = auth.uid()::text || '/avatar.jpg'
  );
