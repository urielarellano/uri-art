-- Scheduled publishing for posts. Run once in the Supabase SQL editor (safe to run again).
--
-- A scheduled post is a published post whose published_at is still in the future.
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
