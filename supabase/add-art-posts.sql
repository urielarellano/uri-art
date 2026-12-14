-- Adds what posts written in the admin need. Run once: Supabase -> SQL Editor -> New query -> paste -> Run.
-- Safe to re-run. The same section is at the end of schema.sql.

-- ---------- Posts written in the admin (art and text) ----------
-- The published text and artworks, as a small document (see src/lib/post-doc.ts).
-- Null for posts imported from a Google Doc, which use content_html.
alter table public.posts add column if not exists body jsonb;

-- The working copy the editor saves to. Kept apart from posts, so unfinished
-- changes to a published post stay private until they're published.
create table if not exists public.post_drafts (
  post_id uuid primary key references public.posts on delete cascade,
  title text not null default '',
  slug text not null default '',
  excerpt text not null default '',
  body jsonb not null,
  revision int not null default 1,   -- goes up with every save, to notice edits from another tab
  saved_at timestamptz not null default now()
);

-- History of a draft. Cleared when the post is published.
create table if not exists public.post_versions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  title text not null default '',
  slug text not null default '',
  excerpt text not null default '',
  body jsonb not null,
  automatic boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists post_versions_post_idx on public.post_versions (post_id, created_at desc);

-- Which artworks are in which published post.
create table if not exists public.post_artworks (
  post_id uuid not null references public.posts on delete cascade,
  artwork_id uuid not null references public.artworks on delete cascade,
  primary key (post_id, artwork_id)
);
create index if not exists post_artworks_artwork_idx on public.post_artworks (artwork_id);

alter table public.post_drafts enable row level security;
alter table public.post_versions enable row level security;
alter table public.post_artworks enable row level security;

-- Drafts and history: admins only.
revoke all on public.post_drafts, public.post_versions from anon;
grant select, insert, update, delete on public.post_drafts, public.post_versions to authenticated;
drop policy if exists "admin only" on public.post_drafts;
create policy "admin only" on public.post_drafts for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin only" on public.post_versions;
create policy "admin only" on public.post_versions for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.post_artworks to anon, authenticated;
grant insert, update, delete on public.post_artworks to authenticated;
drop policy if exists "public read" on public.post_artworks;
create policy "public read" on public.post_artworks for select
  using (public.is_admin() or exists (select 1 from public.posts p where p.id = post_id and p.published));
drop policy if exists "admin write" on public.post_artworks;
create policy "admin write" on public.post_artworks for all to authenticated using (public.is_admin()) with check (public.is_admin());

notify pgrst, 'reload schema';
