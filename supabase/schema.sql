-- Art site schema. Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to re-run: everything uses "if not exists" / "on conflict" / "or replace".
--
-- Run it AFTER creating your own login (Authentication -> Users), because the
-- last step makes every existing user an admin.

-- ---------- Admins ----------
-- Only users listed here can change anything. Public sign-ups should also be off.
create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.admins enable row level security;
-- (No policies on admins: nobody can read or edit it through the API.)

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

-- ---------- Content ----------
create table if not exists public.series (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text,
  cover_path text,
  sort_order int not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.artworks (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  slug text not null unique,
  description text,
  category text not null check (category in ('sketch', 'finished')),
  series_id uuid references public.series on delete set null,
  sort_order int not null default 0,
  image_path text not null,          -- large web version, in the "media" bucket
  thumb_path text,                   -- small version for grids
  image_width int,
  image_height int,
  made_on date,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  excerpt text,
  content_html text not null default '',
  source_doc_id text unique,         -- Google Doc it was imported from
  synced_at timestamptz,
  published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- The homepage "current thing". Exactly one row.
create table if not exists public.current_note (
  id int primary key default 1 check (id = 1),
  body text not null default '',
  image_path text,
  post_id uuid references public.posts on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.current_note (id) values (1) on conflict do nothing;

-- ---------- Access rules ----------
alter table public.series enable row level security;
alter table public.artworks enable row level security;
alter table public.posts enable row level security;
alter table public.current_note enable row level security;

grant select on public.series, public.artworks, public.posts, public.current_note to anon, authenticated;
grant insert, update, delete on public.series, public.artworks, public.posts, public.current_note to authenticated;

-- Everyone can read published things; admins can read and change everything.
drop policy if exists "public read" on public.series;
create policy "public read" on public.series for select using (published or public.is_admin());
drop policy if exists "admin write" on public.series;
create policy "admin write" on public.series for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read" on public.artworks;
create policy "public read" on public.artworks for select using (published or public.is_admin());
drop policy if exists "admin write" on public.artworks;
create policy "admin write" on public.artworks for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read" on public.posts;
create policy "public read" on public.posts for select using (published or public.is_admin());
drop policy if exists "admin write" on public.posts;
create policy "admin write" on public.posts for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read" on public.current_note;
create policy "public read" on public.current_note for select using (true);
drop policy if exists "admin write" on public.current_note;
create policy "admin write" on public.current_note for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- Image storage ----------
-- Public bucket: anyone can view images by URL; only admins can upload or delete.
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do update set public = true;

drop policy if exists "media admin select" on storage.objects;
create policy "media admin select" on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_admin());
drop policy if exists "media admin insert" on storage.objects;
create policy "media admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_admin());
drop policy if exists "media admin update" on storage.objects;
create policy "media admin update" on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_admin());
drop policy if exists "media admin delete" on storage.objects;
create policy "media admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());

-- ---------- Make you the admin ----------
-- Adds every user that exists right now (just you, with sign-ups off).
insert into public.admins (user_id) select id from auth.users on conflict do nothing;

-- =====================================================================
-- Added later (safe to re-run the whole file; these only add what's missing)
-- =====================================================================

-- ---------- Post thumbnails ----------
alter table public.posts add column if not exists thumb_path text;   -- small, for the writing list
alter table public.posts add column if not exists image_path text;   -- large, for the post page
alter table public.posts add column if not exists image_width int;
alter table public.posts add column if not exists image_height int;
alter table public.posts add column if not exists image_position text not null default 'above';
alter table public.posts drop constraint if exists posts_image_position_check;
alter table public.posts add constraint posts_image_position_check check (image_position in ('above', 'below'));

-- ---------- Homepage "current thing": a heading and image size ----------
alter table public.current_note add column if not exists title text not null default '';
alter table public.current_note add column if not exists image_width int;
alter table public.current_note add column if not exists image_height int;

-- ---------- Contact messages ----------
-- Visitors can send (insert) but never read. Only admins can read or delete.
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  name text not null default '' check (char_length(name) <= 200),
  email text not null check (char_length(email) between 3 and 320),
  body text not null check (char_length(body) between 1 and 5000),
  read boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.messages enable row level security;
grant insert on public.messages to anon, authenticated;
grant select, update, delete on public.messages to authenticated;

drop policy if exists "anyone can send" on public.messages;
create policy "anyone can send" on public.messages for insert to anon, authenticated
  with check (read = false);
drop policy if exists "admin read" on public.messages;
create policy "admin read" on public.messages for select to authenticated using (public.is_admin());
drop policy if exists "admin update" on public.messages;
create policy "admin update" on public.messages for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin delete" on public.messages;
create policy "admin delete" on public.messages for delete to authenticated using (public.is_admin());

-- ---------- Series: posts, order and pins ----------
-- A series holds artworks and posts. Order: pinned first, then by position.
-- Items without a position (just added) come before the others, newest first.
alter table public.posts add column if not exists series_id uuid references public.series on delete set null;
alter table public.posts add column if not exists series_position int;
alter table public.posts add column if not exists series_pinned boolean not null default false;
alter table public.artworks add column if not exists series_position int;
alter table public.artworks add column if not exists series_pinned boolean not null default false;

-- Saves the whole order of a series in one go. Runs with the caller's rights,
-- so the access rules above still apply.
create or replace function public.set_series_order(target_series uuid, item_ids uuid[])
returns void
language sql security invoker
set search_path = ''
as $$
  update public.artworks a set series_position = o.n
    from unnest(item_ids) with ordinality as o(id, n)
    where a.id = o.id and a.series_id = target_series;
  update public.posts p set series_position = o.n
    from unnest(item_ids) with ordinality as o(id, n)
    where p.id = o.id and p.series_id = target_series;
$$;
revoke execute on function public.set_series_order(uuid, uuid[]) from public, anon;
grant execute on function public.set_series_order(uuid, uuid[]) to authenticated;

-- Make the API notice the new columns right away.
notify pgrst, 'reload schema';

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

-- ---------- Series: collection or story ----------
-- A series is a collection (false) or an ordered story (true).
alter table public.series add column if not exists is_story boolean not null default false;

notify pgrst, 'reload schema';
