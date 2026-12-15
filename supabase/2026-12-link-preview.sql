-- One-off: link preview image (Dec 2026). Run once in Supabase -> SQL Editor -> New query.
-- Safe to run twice. schema.sql already includes this; delete this file once
-- it has been run on the live database.

-- The link preview image (Open Graph) for pages without their own picture:
-- a 1200x630 JPEG in the media bucket, "site/<id>/preview.jpg".
alter table public.site_settings add column if not exists og_image_path text;

-- Make the API notice the change right away.
notify pgrst, 'reload schema';
