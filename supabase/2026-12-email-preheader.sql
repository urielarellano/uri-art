-- Adds the preview text ("preheader") to emails: the line shown after the subject in the inbox list.
-- Run once in the Supabase SQL editor (safe to run again).
alter table public.emails
  add column if not exists preheader text not null default '' check (char_length(preheader) <= 200);
