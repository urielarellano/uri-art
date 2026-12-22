-- Makes scheduled emails go out: every 5 minutes, Supabase asks the site to
-- send whatever is due (the site's /api/cron/emails).
--
-- Before running:
--   1. Replace PASTE_CRON_SECRET_HERE below with the value of CRON_SECRET (the same
--      one Vercel uses; Vercel -> Settings -> Environment Variables). It must match exactly.
--   2. Check the address on the "url" line is your live site.
-- Run in the Supabase SQL editor. Safe to run again (it replaces the old job).

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobid) from cron.job where jobname = 'send-emails';

select cron.schedule(
  'send-emails',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://urielarellano.com/api/cron/emails',
    headers := jsonb_build_object('Authorization', 'Bearer PASTE_CRON_SECRET_HERE'),
    timeout_milliseconds := 60000
  );
  $$
);

-- To check it's running (after 5+ minutes): select * from cron.job_run_details order by start_time desc limit 5;
-- To stop it: select cron.unschedule('send-emails');
