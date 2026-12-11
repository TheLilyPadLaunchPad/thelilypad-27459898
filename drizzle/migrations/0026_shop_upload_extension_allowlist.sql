-- Shop files are uploaded directly; storage checks the folder, account, file extension, and the bucket's size/type limits at write time.
DROP POLICY IF EXISTS "Users can upload their own shop item files" ON storage.objects;
CREATE POLICY "Users can upload their own shop item files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'shop-items'
    AND COALESCE((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
    AND lower(storage.extension(name)) = ANY (ARRAY['png','jpg','jpeg','webp','gif','svg','mp3','wav','ogg','mp4','webm','pdf','zip','json','txt'])
    AND (
      (storage.foldername(name))[1] = (auth.uid())::text
      OR ((storage.foldername(name))[1] = 'platform' AND public.has_role(auth.uid(), 'admin'::public.app_role))
    )
  );