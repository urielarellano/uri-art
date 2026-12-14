-- Run AFTER the code using series_items (add-multiple-series.sql) is live.
-- Removes the old one-series-per-piece columns, which nothing reads anymore.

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
