-- The "Now" log: past versions of the home page's current thing, shown at /now.
-- Run once: Supabase -> SQL Editor -> New query -> paste -> Run. Safe to re-run.
-- The same section is at the end of schema.sql. Needs add-site-settings.sql first.

create table if not exists public.now_entries (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  body text not null default '',
  -- Shares the current thing's picture file at the time it was saved.
  image_path text,
  image_width int,
  image_height int,
  -- What it linked to (only one is set), and the link's own text if any.
  post_id uuid references public.posts on delete set null,
  artwork_id uuid references public.artworks on delete set null,
  series_id uuid references public.series on delete set null,
  link_label text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists now_entries_created on public.now_entries (created_at desc);

alter table public.now_entries enable row level security;
grant select on public.now_entries to anon, authenticated;
grant insert, update, delete on public.now_entries to authenticated;
drop policy if exists "public read" on public.now_entries;
create policy "public read" on public.now_entries for select using (true);
drop policy if exists "admin write" on public.now_entries;
create policy "admin write" on public.now_entries for all to authenticated using (public.is_admin()) with check (public.is_admin());
