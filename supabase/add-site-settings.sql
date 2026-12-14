-- Site settings (reactions, home page layout, current-thing links). Run: Supabase -> SQL Editor -> New query -> paste -> Run.
-- Safe to re-run. The same section is at the end of schema.sql.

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
