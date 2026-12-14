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

-- ---------- Emoji reactions (also in add-site-settings.sql) ----------

-- ---------- Site settings ----------
-- One row of settings the admin can change. For now: the emojis visitors can react with.
create table if not exists public.site_settings (
  id int primary key default 1 check (id = 1),
  reaction_emojis text[] not null default array['❤️', '🔥', '😮', '😂', '😢'],
  updated_at timestamptz not null default now()
);
insert into public.site_settings (id) values (1) on conflict do nothing;

alter table public.site_settings enable row level security;
grant select on public.site_settings to anon, authenticated;
grant update on public.site_settings to authenticated;
drop policy if exists "public read" on public.site_settings;
create policy "public read" on public.site_settings for select using (true);
drop policy if exists "admin write" on public.site_settings;
create policy "admin write" on public.site_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- Home page layout ----------
-- Which home page sections show, in order. Set by dragging in admin Home.
-- ids: current (the current thing), art (recent art), writing (recent writing).
alter table public.site_settings add column if not exists home_sections jsonb not null
  default '[{"id": "current", "on": true}, {"id": "art", "on": true}, {"id": "writing", "on": true}]'::jsonb;

-- ---------- Current thing: link to art or a series too ----------
-- The home page's current thing can link to a post (post_id), an artwork or a
-- series; only one of the three is set.
alter table public.current_note add column if not exists artwork_id uuid references public.artworks on delete set null;
alter table public.current_note add column if not exists series_id uuid references public.series on delete set null;
-- The link's text; empty uses the default ("Read more", "See the piece", "See the series").
alter table public.current_note add column if not exists link_label text not null default '';

-- ---------- Reactions ----------
-- For the one-way hash in set_reaction (on by default in Supabase).
create extension if not exists pgcrypto with schema extensions;

-- One reaction per visitor per artwork or post. `visitor` is a random id kept
-- in the visitor's browser (a cookie), not tied to who they are.
create table if not exists public.reactions (
  item_kind text not null check (item_kind in ('art', 'post')),
  item_id uuid not null,
  visitor uuid not null,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (item_kind, item_id, visitor)
);
create index if not exists reactions_item on public.reactions (item_kind, item_id);

-- Recent reaction changes, only for spam limits. Holds a one-way hash of the
-- network address, never the address itself. Rows older than a day are removed.
create table if not exists public.reaction_events (
  visitor uuid not null,
  ip_hash text,
  at timestamptz not null default now()
);
create index if not exists reaction_events_at on public.reaction_events (at);

-- Nobody reads or writes these tables directly: only through the functions below.
alter table public.reactions enable row level security;
alter table public.reaction_events enable row level security;
revoke all on public.reactions, public.reaction_events from anon, authenticated;

-- Counts for one item, limited to the emojis currently offered, and which one
-- this visitor picked (null if none).
create or replace function public.reaction_counts(p_kind text, p_item uuid, p_visitor uuid)
returns table (emoji text, count bigint, mine boolean)
language sql
stable
security definer
set search_path = public
as $$
  select r.emoji, count(*), bool_or(r.visitor = p_visitor)
  from public.reactions r
  where r.item_kind = p_kind and r.item_id = p_item
    and exists (select 1 from public.site_settings s where s.id = 1 and r.emoji = any (s.reaction_emojis))
  group by r.emoji;
$$;

-- React, change the reaction, or remove it (p_emoji null). Returns the new counts.
-- Spam limits: 20 changes an hour per visitor, 60 an hour per network address.
create or replace function public.set_reaction(p_kind text, p_item uuid, p_visitor uuid, p_emoji text)
returns table (emoji text, count bigint, mine boolean)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  headers json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  ip text := coalesce(nullif(split_part(headers ->> 'x-forwarded-for', ',', 1), ''), headers ->> 'cf-connecting-ip');
  ip_key text := case when ip is null then null else encode(extensions.digest(trim(ip), 'sha256'), 'hex') end;
begin
  if p_kind not in ('art', 'post') or p_visitor is null then
    raise exception 'Bad reaction';
  end if;
  if p_emoji is not null and not exists (
    select 1 from public.site_settings s where s.id = 1 and p_emoji = any (s.reaction_emojis)
  ) then
    raise exception 'That emoji isn''t offered';
  end if;
  if p_kind = 'art' and not exists (select 1 from public.artworks where id = p_item and published) then
    raise exception 'Not found';
  end if;
  if p_kind = 'post' and not exists (select 1 from public.posts where id = p_item and published) then
    raise exception 'Not found';
  end if;

  delete from public.reaction_events where at < now() - interval '1 day';
  if (select count(*) from public.reaction_events where visitor = p_visitor and at > now() - interval '1 hour') >= 20
     or (ip_key is not null and (select count(*) from public.reaction_events where ip_hash = ip_key and at > now() - interval '1 hour') >= 60) then
    raise exception 'Too many reactions for now. Try again later.';
  end if;
  insert into public.reaction_events (visitor, ip_hash) values (p_visitor, ip_key);

  if p_emoji is null then
    delete from public.reactions where item_kind = p_kind and item_id = p_item and visitor = p_visitor;
  else
    insert into public.reactions (item_kind, item_id, visitor, emoji)
    values (p_kind, p_item, p_visitor, p_emoji)
    on conflict (item_kind, item_id, visitor) do update set emoji = excluded.emoji, created_at = now();
  end if;

  return query select * from public.reaction_counts(p_kind, p_item, p_visitor);
end;
$$;

revoke all on function public.reaction_counts(text, uuid, uuid), public.set_reaction(text, uuid, uuid, text) from public;
grant execute on function public.reaction_counts(text, uuid, uuid), public.set_reaction(text, uuid, uuid, text) to anon, authenticated;

-- Reactions of deleted art and posts go too.
create or replace function public.delete_reactions_of()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.reactions where item_kind = tg_argv[0] and item_id = old.id;
  return old;
end;
$$;
drop trigger if exists delete_reactions on public.artworks;
create trigger delete_reactions after delete on public.artworks for each row execute function public.delete_reactions_of('art');
drop trigger if exists delete_reactions on public.posts;
create trigger delete_reactions after delete on public.posts for each row execute function public.delete_reactions_of('post');

-- ---------- The "Now" log (also in add-now-log.sql) ----------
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

-- ---------- Scheduled publishing (also in add-scheduled-publishing.sql) ----------
-- Visitors can't read it until then, so it appears by itself at that time: in lists,
-- on its page, in series, in links from the home page and in the daily highlight.

-- Posts: visitors only see published posts whose time has come.
drop policy if exists "public read" on public.posts;
create policy "public read" on public.posts for select
  using ((published and (published_at is null or published_at <= now())) or public.is_admin());

-- Which artworks are in which post: the same rule.
drop policy if exists "public read" on public.post_artworks;
create policy "public read" on public.post_artworks for select
  using (public.is_admin() or exists (
    select 1 from public.posts p
    where p.id = post_id and p.published and (p.published_at is null or p.published_at <= now())
  ));

-- When the next scheduled post goes live (null if none), so the site knows when to
-- refresh its saved pages. Only the time is shared, nothing about the post.
create or replace function public.next_scheduled_post()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select min(published_at) from public.posts where published and published_at > now();
$$;
revoke all on function public.next_scheduled_post() from public;
grant execute on function public.next_scheduled_post() to anon, authenticated;

-- Reactions: no reacting to a post before it's live.
create or replace function public.set_reaction(p_kind text, p_item uuid, p_visitor uuid, p_emoji text)
returns table (emoji text, count bigint, mine boolean)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  headers json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  ip text := coalesce(nullif(split_part(headers ->> 'x-forwarded-for', ',', 1), ''), headers ->> 'cf-connecting-ip');
  ip_key text := case when ip is null then null else encode(extensions.digest(trim(ip), 'sha256'), 'hex') end;
begin
  if p_kind not in ('art', 'post') or p_visitor is null then
    raise exception 'Bad reaction';
  end if;
  if p_emoji is not null and not exists (
    select 1 from public.site_settings s where s.id = 1 and p_emoji = any (s.reaction_emojis)
  ) then
    raise exception 'That emoji isn''t offered';
  end if;
  if p_kind = 'art' and not exists (select 1 from public.artworks where id = p_item and published) then
    raise exception 'Not found';
  end if;
  if p_kind = 'post' and not exists (
    select 1 from public.posts where id = p_item and published and (published_at is null or published_at <= now())
  ) then
    raise exception 'Not found';
  end if;

  delete from public.reaction_events where at < now() - interval '1 day';
  if (select count(*) from public.reaction_events where visitor = p_visitor and at > now() - interval '1 hour') >= 20
     or (ip_key is not null and (select count(*) from public.reaction_events where ip_hash = ip_key and at > now() - interval '1 hour') >= 60) then
    raise exception 'Too many reactions for now. Try again later.';
  end if;
  insert into public.reaction_events (visitor, ip_hash) values (p_visitor, ip_key);

  if p_emoji is null then
    delete from public.reactions where item_kind = p_kind and item_id = p_item and visitor = p_visitor;
  else
    insert into public.reactions (item_kind, item_id, visitor, emoji)
    values (p_kind, p_item, p_visitor, p_emoji)
    on conflict (item_kind, item_id, visitor) do update set emoji = excluded.emoji, created_at = now();
  end if;

  return query select * from public.reaction_counts(p_kind, p_item, p_visitor);
end;
$$;

-- ---------- Pieces in more than one series (also in add-multiple-series.sql) ----------
create table if not exists public.series_items (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references public.series on delete cascade,
  artwork_id uuid references public.artworks on delete cascade,
  post_id uuid references public.posts on delete cascade,
  -- Place in the series (null: just added) and whether it's pinned to the top.
  position int,
  pinned boolean not null default false,
  -- When it joined this series: its page shows the earliest series first.
  added_at timestamptz not null default now(),
  constraint series_items_one_item check ((artwork_id is null) <> (post_id is null)),
  constraint series_items_artwork_once unique (series_id, artwork_id),
  constraint series_items_post_once unique (series_id, post_id)
);
create index if not exists series_items_artwork on public.series_items (artwork_id);
create index if not exists series_items_post on public.series_items (post_id);

-- Copy what's there now.
insert into public.series_items (series_id, artwork_id, position, pinned, added_at)
  select series_id, id, series_position, series_pinned, created_at from public.artworks where series_id is not null
  on conflict do nothing;
insert into public.series_items (series_id, post_id, position, pinned, added_at)
  select series_id, id, series_position, series_pinned, created_at from public.posts where series_id is not null
  on conflict do nothing;

alter table public.series_items enable row level security;
grant select on public.series_items to anon, authenticated;
grant insert, update, delete on public.series_items to authenticated;
-- Visitors see which pieces are in published series. (The pieces themselves still
-- follow their own rules: drafts and scheduled posts stay hidden.)
drop policy if exists "public read" on public.series_items;
create policy "public read" on public.series_items for select
  using (public.is_admin() or exists (select 1 from public.series s where s.id = series_id and s.published));
drop policy if exists "admin write" on public.series_items;
create policy "admin write" on public.series_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Saves the whole order of a series in one go. (Also updates the old columns,
-- for as long as they exist.)
create or replace function public.set_series_order(target_series uuid, item_ids uuid[])
returns void
language sql security invoker
set search_path = ''
as $$
  update public.series_items i set position = o.n
    from unnest(item_ids) with ordinality as o(id, n)
    where i.series_id = target_series and coalesce(i.artwork_id, i.post_id) = o.id;
  update public.artworks a set series_position = o.n
    from unnest(item_ids) with ordinality as o(id, n)
    where a.id = o.id and a.series_id = target_series;
  update public.posts p set series_position = o.n
    from unnest(item_ids) with ordinality as o(id, n)
    where p.id = o.id and p.series_id = target_series;
$$;
revoke execute on function public.set_series_order(uuid, uuid[]) from public, anon;
grant execute on function public.set_series_order(uuid, uuid[]) to authenticated;

notify pgrst, 'reload schema';


-- ---------- Old one-series columns removed (also in drop-old-series-columns.sql) ----------
create or replace function public.set_series_order(target_series uuid, item_ids uuid[])
returns void
language sql security invoker
set search_path = ''
as $$
  update public.series_items i set position = o.n
    from unnest(item_ids) with ordinality as o(id, n)
    where i.series_id = target_series and coalesce(i.artwork_id, i.post_id) = o.id;
$$;

alter table public.artworks drop column if exists series_id;
alter table public.artworks drop column if exists series_position;
alter table public.artworks drop column if exists series_pinned;
alter table public.posts drop column if exists series_id;
alter table public.posts drop column if exists series_position;
alter table public.posts drop column if exists series_pinned;

notify pgrst, 'reload schema';

