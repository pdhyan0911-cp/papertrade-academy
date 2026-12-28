-- Scheduler: calls the site every 5 minutes so that limit and stop orders fill, leveraged
-- positions are closed before the close, options and futures settle, and price alerts fire
-- while nobody is logged in. It runs inside the Supabase database (free, exact timing).
--
-- Before you run it, replace the two placeholders:
--   <YOUR_CRON_SECRET>  the same value as the CRON_SECRET variable in Vercel (16+ characters)
--   <YOUR_SITE_URL>     your site address with no trailing slash, for example https://example.vercel.app
--
-- Run it once in the Supabase dashboard (SQL Editor). It is safe to run again.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
create schema if not exists private;

-- The secret lives in Supabase Vault, not in the job definition.
do $$
begin
  if exists (select 1 from vault.secrets where name = 'papertrade_cron_secret') then
    perform vault.update_secret((select id from vault.secrets where name = 'papertrade_cron_secret'), '<YOUR_CRON_SECRET>');
  else
    perform vault.create_secret('<YOUR_CRON_SECRET>', 'papertrade_cron_secret', 'Bearer secret for the site cron endpoint');
  end if;
end $$;

-- Kept in a schema the public API does not expose, and closed to the API roles.
create or replace function private.papertrade_tick() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  s text;
  rid bigint;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'papertrade_cron_secret';
  if s is null then
    raise exception 'papertrade_cron_secret is missing from Vault';
  end if;
  select net.http_get(
    url := '<YOUR_SITE_URL>/api/cron/process',
    headers := jsonb_build_object('Authorization', 'Bearer ' || s),
    timeout_milliseconds := 30000
  ) into rid;
  return rid;
end
$$;
revoke all on function private.papertrade_tick() from public, anon, authenticated;

select cron.schedule('papertrade-tick', '*/5 * * * *', $job$select private.papertrade_tick()$job$);

-- Check that it works (wait a few seconds after running the line below):
--   select private.papertrade_tick();
--   select status_code, left(content, 200) from net._http_response order by id desc limit 3;
-- A status_code of 200 means the site answered. 401 means the secrets do not match.
-- Stop the scheduler:  select cron.unschedule('papertrade-tick');
