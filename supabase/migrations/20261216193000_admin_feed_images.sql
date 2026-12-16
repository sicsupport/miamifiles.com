create policy admin_feed_images on storage.objects
for select to authenticated
using (bucket_id = 'feed-images' and (select public.is_site_admin()));
