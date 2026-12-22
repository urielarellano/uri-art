-- Stage 2 of the email list: writing and sending your own emails.
-- Run this once in the Supabase SQL editor (it's safe to run again).
-- Then run supabase/2026-12-email-cron.sql to make scheduled sends happen.

-- New settings (edited in admin Emails -> Email settings).
alter table public.site_settings
  add column if not exists email_timezone text not null default 'America/Chicago',
  add column if not exists email_footer text not null default '' check (char_length(email_footer) <= 2000),
  add column if not exists email_name_fallback text not null default 'friend' check (char_length(email_name_fallback) between 1 and 40);

-- An email you wrote. `blocks` is the content (see src/lib/email/blocks.ts).
create table if not exists public.emails (
  id uuid primary key default gen_random_uuid(),
  subject text not null default '' check (char_length(subject) <= 300),
  blocks jsonb not null default '[]'::jsonb,
  -- draft -> scheduled (also "send now": scheduled for right now) -> sending -> sent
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
