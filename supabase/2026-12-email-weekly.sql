-- Stage 3 of the email list: the weekly update. Run once in the Supabase SQL
-- editor (safe to run again). Run 2026-12-art-published-at.sql first.

alter table public.site_settings
  add column if not exists weekly_on boolean not null default false,
  -- 0 = Sunday ... 6 = Saturday, and the hour (0-23) in the "My time zone" of Email settings.
  add column if not exists weekly_day int not null default 2 check (weekly_day between 0 and 6),
  add column if not exists weekly_hour int not null default 10 check (weekly_hour between 0 and 23),
  add column if not exists weekly_subject text not null default 'New this week' check (char_length(weekly_subject) <= 300),
  -- Everything published up to this moment has already been announced (or was there before the weekly update was turned on).
  add column if not exists weekly_anchor timestamptz,
  -- The most recent send slot that was dealt with (sent, held or empty), so each slot is handled once.
  add column if not exists weekly_last_slot timestamptz;

alter table public.emails
  -- 'weekly' for the weekly update (one draft is always waiting for the next slot).
  add column if not exists kind text not null default 'manual' check (kind in ('manual', 'weekly')),
  -- "Hold this week": skip the next slot; what was published rolls into the one after.
  add column if not exists weekly_held boolean not null default false;
