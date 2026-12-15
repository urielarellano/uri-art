-- One-off: email signup (Dec 2026). Run once in Supabase -> SQL Editor -> New query.
-- Safe to run twice. schema.sql already includes all of this; delete this file
-- once it has been run on the live database.

-- The home page's email signup box text (edited in admin Emails).
alter table public.site_settings
  add column if not exists signup_heading text not null default 'Get new work by email' check (char_length(signup_heading) <= 200),
  add column if not exists signup_text text not null default 'A short email when I post new art or writing. Unsubscribe anytime.' check (char_length(signup_text) <= 1000);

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

-- Make the API notice the changes right away.
notify pgrst, 'reload schema';
