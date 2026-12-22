-- Uri (art site): the whole database, as it is now.
--
-- To set up a new Supabase project: create your own login first
-- (Authentication -> Users; turn public sign-ups off), then SQL Editor -> New
-- query -> paste this file -> Run. The last step makes every existing user an admin.
--
-- Safe to run again on the live database: it only creates what's missing and
-- re-applies the access rules and functions. It does NOT add new columns to
-- tables that already exist; for a change to an existing table, write a small
-- one-off script (alter table ... add column if not exists ...), run it, and
-- update this file to match.
--
-- Contents:
--   1. Admins
--   2. Content: series, artworks, posts, series_items, post_artworks
--   3. Posts written in the admin: post_drafts, post_versions
--   4. Home page: current_note, now_entries, site_settings
--   5. Contact messages
--   6. Emoji reactions
--   7. Email list: subscribers, emails, email_recipients, form_events
--   8. Image storage
--   9. Functions used by the site
--  10. Make you the admin

-- ===================================================================
-- 1. Admins
-- ===================================================================

-- Only users listed here can change anything.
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

-- ===================================================================
-- 2. Content
-- ===================================================================
-- Everyone can read what's published; admins can read and change everything.

-- A series is a collection (art opens in the viewer) or an ordered story
-- (numbered parts, each opens its own page). It holds artworks and posts
-- through series_items.
create table if not exists public.series (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text,
  cover_path text,                   -- chosen thumbnail; else the first item's
  is_story boolean not null default false,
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
  sort_order int not null default 0,
  image_path text not null,          -- large web version, in the "media" bucket
  thumb_path text,                   -- small version for grids
  image_width int,
  image_height int,
  made_on date,
  published boolean not null default false,
  -- When it was first published (set by a trigger, kept if unpublished later); the weekly email uses it.
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A post is written in the admin (body) or imported from a Google Doc (content_html).
-- Scheduled publishing: a published post with published_at in the future stays
-- hidden from visitors until then (see the "public read" rule below).
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  excerpt text,
  body jsonb,                        -- posts written in the admin (see src/lib/post-doc.ts)
  content_html text not null default '', -- posts imported from a Google Doc
  source_doc_id text unique,         -- the Google Doc it was imported from
  synced_at timestamptz,
  thumb_path text,                   -- small, for the writing list
  image_path text,                   -- large, for the post page
  image_width int,
  image_height int,
  image_position text not null default 'above' check (image_position in ('above', 'below')),
  published boolean not null default false,
  published_at timestamptz,          -- its date on the site; in the future = scheduled
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Which artworks and posts are in which series. A piece can be in several, each
-- with its own place and pin. The primary key is its own id (not series + item)
-- on purpose: the database API then doesn't see this as a link table between
-- artworks and posts, which would make "artworks -> posts" ambiguous.
create table if not exists public.series_items (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references public.series on delete cascade,
  artwork_id uuid references public.artworks on delete cascade,
  post_id uuid references public.posts on delete cascade,
  -- Order: pinned first, then by position. No position (just added): first in a
  -- collection, last in a story (see src/lib/series.ts).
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

-- Which artworks are in which published post written in the admin.
create table if not exists public.post_artworks (
  post_id uuid not null references public.posts on delete cascade,
  artwork_id uuid not null references public.artworks on delete cascade,
  primary key (post_id, artwork_id)
);
create index if not exists post_artworks_artwork_idx on public.post_artworks (artwork_id);

alter table public.series enable row level security;
alter table public.artworks enable row level security;
alter table public.posts enable row level security;
alter table public.series_items enable row level security;
alter table public.post_artworks enable row level security;

grant select on public.series, public.artworks, public.posts, public.series_items, public.post_artworks to anon, authenticated;
grant insert, update, delete on public.series, public.artworks, public.posts, public.series_items, public.post_artworks to authenticated;

drop policy if exists "public read" on public.series;
create policy "public read" on public.series for select using (published or public.is_admin());
drop policy if exists "admin write" on public.series;
create policy "admin write" on public.series for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read" on public.artworks;
create policy "public read" on public.artworks for select using (published or public.is_admin());
drop policy if exists "admin write" on public.artworks;
create policy "admin write" on public.artworks for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Posts: only published ones whose time has come (scheduled posts wait).
drop policy if exists "public read" on public.posts;
create policy "public read" on public.posts for select
  using ((published and (published_at is null or published_at <= now())) or public.is_admin());
drop policy if exists "admin write" on public.posts;
create policy "admin write" on public.posts for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Series membership: visible for published series. (The pieces themselves still
-- follow their own rules: drafts and scheduled posts stay hidden.)
drop policy if exists "public read" on public.series_items;
create policy "public read" on public.series_items for select
  using (public.is_admin() or exists (select 1 from public.series s where s.id = series_id and s.published));
drop policy if exists "admin write" on public.series_items;
create policy "admin write" on public.series_items for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Art in posts: the same rule as the posts.
drop policy if exists "public read" on public.post_artworks;
create policy "public read" on public.post_artworks for select
  using (public.is_admin() or exists (
    select 1 from public.posts p
    where p.id = post_id and p.published and (p.published_at is null or p.published_at <= now())
  ));
drop policy if exists "admin write" on public.post_artworks;
create policy "admin write" on public.post_artworks for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ===================================================================
-- 3. Posts written in the admin
-- ===================================================================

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

-- Admins only.
alter table public.post_drafts enable row level security;
alter table public.post_versions enable row level security;
revoke all on public.post_drafts, public.post_versions from anon;
grant select, insert, update, delete on public.post_drafts, public.post_versions to authenticated;
drop policy if exists "admin only" on public.post_drafts;
create policy "admin only" on public.post_drafts for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin only" on public.post_versions;
create policy "admin only" on public.post_versions for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ===================================================================
-- 4. Home page
-- ===================================================================

-- The "current thing". Exactly one row. It can link to a post, an artwork or a
-- series (only one is set).
create table if not exists public.current_note (
  id int primary key default 1 check (id = 1),
  title text not null default '',
  body text not null default '',
  image_path text,
  image_width int,
  image_height int,
  post_id uuid references public.posts on delete set null,
  artwork_id uuid references public.artworks on delete set null,
  series_id uuid references public.series on delete set null,
  -- The link's text; empty uses the default ("Read more", "See the piece", "See the series").
  link_label text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.current_note (id) values (1) on conflict do nothing;

-- The "Now" log, shown on /now: one entry per day the current thing was saved
-- (the last save of the day). Same fields as the current thing.
create table if not exists public.now_entries (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  body text not null default '',
  -- Can share the current thing's picture file.
  image_path text,
  image_width int,
  image_height int,
  post_id uuid references public.posts on delete set null,
  artwork_id uuid references public.artworks on delete set null,
  series_id uuid references public.series on delete set null,
  link_label text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists now_entries_created on public.now_entries (created_at desc);

-- Settings the admin changes in admin Home. One row.
create table if not exists public.site_settings (
  id int primary key default 1 check (id = 1),
  -- The emojis visitors can react with (empty turns reactions off).
  reaction_emojis text[] not null default array['❤️', '🔥', '😮', '😂', '😢'],
  -- Which home page sections show, in order (ids: see src/lib/home-sections.ts).
  home_sections jsonb not null default
    '[{"id": "current", "on": true}, {"id": "highlight", "on": true}, {"id": "art", "on": true}, {"id": "writing", "on": true}, {"id": "signup", "on": false}]'::jsonb,
  -- The home page's email signup box (edited in admin Emails).
  signup_heading text not null default 'Get new work by email' check (char_length(signup_heading) <= 200),
  signup_text text not null default 'A short email when I post new art or writing. Unsubscribe anytime.' check (char_length(signup_text) <= 1000),
  -- The link preview image (Open Graph) for pages without their own picture:
  -- a 1200x630 JPEG in the media bucket, "site/<id>/preview.jpg".
  og_image_path text,
  -- Email settings (admin Emails -> Email settings).
  email_timezone text not null default 'America/Chicago',
  email_footer text not null default '' check (char_length(email_footer) <= 2000),
  email_name_fallback text not null default 'friend' check (char_length(email_name_fallback) between 1 and 40),
  -- The weekly update email (admin Emails -> Email settings). Day: 0 = Sunday ... 6; hour in email_timezone.
  weekly_on boolean not null default false,
  weekly_day int not null default 2 check (weekly_day between 0 and 6),
  weekly_hour int not null default 10 check (weekly_hour between 0 and 23),
  weekly_subject text not null default 'New this week' check (char_length(weekly_subject) <= 300),
  -- Everything published up to here has already been announced.
  weekly_anchor timestamptz,
  -- The latest send slot dealt with (sent, held or empty).
  weekly_last_slot timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.site_settings (id) values (1) on conflict do nothing;

alter table public.current_note enable row level security;
alter table public.now_entries enable row level security;
alter table public.site_settings enable row level security;
grant select on public.current_note, public.now_entries, public.site_settings to anon, authenticated;
grant update on public.current_note, public.site_settings to authenticated;
grant insert, update, delete on public.now_entries to authenticated;

drop policy if exists "public read" on public.current_note;
create policy "public read" on public.current_note for select using (true);
drop policy if exists "admin write" on public.current_note;
create policy "admin write" on public.current_note for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read" on public.now_entries;
create policy "public read" on public.now_entries for select using (true);
drop policy if exists "admin write" on public.now_entries;
create policy "admin write" on public.now_entries for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read" on public.site_settings;
create policy "public read" on public.site_settings for select using (true);
drop policy if exists "admin write" on public.site_settings;
create policy "admin write" on public.site_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ===================================================================
-- 5. Contact messages
-- ===================================================================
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
create policy "anyone can send" on public.messages for insert to anon, authenticated with check (read = false);
drop policy if exists "admin read" on public.messages;
create policy "admin read" on public.messages for select to authenticated using (public.is_admin());
drop policy if exists "admin update" on public.messages;
create policy "admin update" on public.messages for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin delete" on public.messages;
create policy "admin delete" on public.messages for delete to authenticated using (public.is_admin());

-- ===================================================================
-- 6. Emoji reactions
-- ===================================================================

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
-- this visitor picked.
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
-- Only on published art and live posts. Spam limits: 20 changes an hour per
-- visitor, 60 an hour per network address.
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

-- ===================================================================
-- 7. Email list
-- ===================================================================
-- People who signed up on the home page. Only the site's server (with the
-- Supabase secret key, which skips these rules) adds, confirms and
-- unsubscribes them; admins can read and delete in admin Emails. Visitors
-- can't touch this table through the API at all.

create table if not exists public.subscribers (
  id uuid primary key default gen_random_uuid(),
  -- Always saved in lowercase, so one address can't sign up twice.
  email text not null unique check (char_length(email) between 3 and 320 and email = lower(email)),
  first_name text not null check (char_length(first_name) between 1 and 100),
  last_name text not null default '' check (char_length(last_name) <= 100),
  -- pending: signed up, hasn't clicked the confirmation link yet.
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'unsubscribed')),
  -- Secret part of this person's confirm and unsubscribe links.
  token uuid not null unique default gen_random_uuid(),
  -- When the last confirmation email went out (limits how often it's resent).
  confirm_sent_at timestamptz,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unsubscribed_at timestamptz
);
create index if not exists subscribers_status on public.subscribers (status);

alter table public.subscribers enable row level security;
revoke all on public.subscribers from anon;
grant select, delete on public.subscribers to authenticated;

drop policy if exists "admin read" on public.subscribers;
create policy "admin read" on public.subscribers for select to authenticated using (public.is_admin());
drop policy if exists "admin delete" on public.subscribers;
create policy "admin delete" on public.subscribers for delete to authenticated using (public.is_admin());

-- Emails written in admin Emails, and who each went to (the sending queue and history).
-- Scheduled sends are triggered every 5 minutes by Supabase pg_cron: see supabase/2026-12-email-cron.sql.
-- An email you wrote. `blocks` is the content (see src/lib/email/blocks.ts).
create table if not exists public.emails (
  id uuid primary key default gen_random_uuid(),
  subject text not null default '' check (char_length(subject) <= 300),
  -- Preview text: shown after the subject in the inbox list, hidden in the opened email.
  preheader text not null default '' check (char_length(preheader) <= 200),
  blocks jsonb not null default '[]'::jsonb,
  -- draft -> scheduled (also "send now": scheduled for right now) -> sending -> sent
  -- 'weekly' for the weekly update; there's always one draft waiting for the next send slot.
  kind text not null default 'manual' check (kind in ('manual', 'weekly')),
  weekly_held boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sending', 'sent')),
  scheduled_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists emails_status on public.emails (status, scheduled_at);

-- One row per person an email goes to: the sending queue and the history.
create table if not exists public.email_recipients (
  id uuid primary key default gen_random_uuid(),
  email_id uuid not null references public.emails on delete cascade,
  -- Kept even if the subscriber is removed later; the link token stays valid for the unsubscribe link.
  subscriber_id uuid references public.subscribers on delete set null,
  to_email text not null,
  first_name text not null default '',
  -- pending: waiting; sending: being sent right now; sent; failed (can be retried); skipped (unsubscribed before it went out)
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  error text,
  attempts int not null default 0,
  claimed_at timestamptz,
  sent_at timestamptz,
  unique (email_id, to_email)
);
create index if not exists email_recipients_queue on public.email_recipients (email_id, status);
create index if not exists email_recipients_sent on public.email_recipients (sent_at) where status = 'sent';

alter table public.emails enable row level security;
alter table public.email_recipients enable row level security;
revoke all on public.emails, public.email_recipients from anon;
grant select, insert, update, delete on public.emails to authenticated;
grant select on public.email_recipients to authenticated;

drop policy if exists "admin all" on public.emails;
create policy "admin all" on public.emails for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin read" on public.email_recipients;
create policy "admin read" on public.email_recipients for select to authenticated using (public.is_admin());
-- (The server writes email_recipients with the secret key, which skips these rules.)

-- Recent sends from the signup and contact forms, only for spam limits (a few
-- an hour per network address). Holds a one-way hash of the address, never
-- the address itself. Rows older than a day are removed. Server only.
create table if not exists public.form_events (
  form text not null,
  ip_hash text not null,
  at timestamptz not null default now()
);
create index if not exists form_events_lookup on public.form_events (form, ip_hash, at);
alter table public.form_events enable row level security;
revoke all on public.form_events from anon, authenticated;

-- ===================================================================
-- 8. Image storage
-- ===================================================================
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

-- ===================================================================
-- 9. Functions used by the site
-- ===================================================================

-- Saves the whole order of a series in one go (admin series page). Runs with the
-- caller's rights, so the access rules above still apply.
create or replace function public.set_series_order(target_series uuid, item_ids uuid[])
returns void
language sql security invoker
set search_path = ''
as $$
  update public.series_items i set position = o.n
    from unnest(item_ids) with ordinality as o(id, n)
    where i.series_id = target_series and coalesce(i.artwork_id, i.post_id) = o.id;
$$;
revoke execute on function public.set_series_order(uuid, uuid[]) from public, anon;
grant execute on function public.set_series_order(uuid, uuid[]) to authenticated;

-- When the next scheduled post goes live (null if none), so the site knows when
-- to refresh its saved pages (src/lib/scheduled.ts). Only the time is shared.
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

-- Sets artworks.published_at the first time a piece is published (any route).
create or replace function public.set_artwork_published_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.published and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists set_artwork_published_at on public.artworks;
create trigger set_artwork_published_at
  before insert or update on public.artworks
  for each row execute function public.set_artwork_published_at();

-- ===================================================================
-- 10. Make you the admin
-- ===================================================================
-- Adds every user that exists right now (just you, with sign-ups off).
insert into public.admins (user_id) select id from auth.users on conflict do nothing;

-- Make the API notice any changes right away.
notify pgrst, 'reload schema';
