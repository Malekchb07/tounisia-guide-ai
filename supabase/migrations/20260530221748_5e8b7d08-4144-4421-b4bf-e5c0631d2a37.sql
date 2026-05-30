
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "public read location images" ON storage.objects;
CREATE POLICY "public read location images" ON storage.objects FOR SELECT
  USING (bucket_id = 'location-images' AND (storage.foldername(name))[1] IS NOT NULL);
