-- Artworks and posts in more than one series. Run once in the Supabase SQL editor
-- (safe to run again), then deploy the code that uses it.
--
-- Membership moves from columns on artworks/posts (series_id, series_position,
-- series_pinned) to series_items: one row per piece per series, with its own
-- place and pin in that series. The old columns are copied, not removed, so the
-- site keeps working until the new code is live; drop-old-series-columns.sql
-- removes them afterwards.
--
-- series_items has its own id as primary key (not series + item) on purpose: the
-- database API then doesn't treat it as a link table, so the old code's
-- "artworks -> series" lookups stay unambiguous in the meantime.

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
