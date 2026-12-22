-- Records when each artwork was first published (the weekly update email, stage 3,
-- announces what was published since the last one). Run once in the Supabase SQL
-- editor (safe to run again).

alter table public.artworks add column if not exists published_at timestamptz;

-- Art that's already published: use the upload date, the best we know.
update public.artworks set published_at = created_at where published and published_at is null;

-- From now on: set the first time a piece is published (by any route: upload, the
-- Published checkbox, ...). Unpublishing keeps it, like posts keep their first date.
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
