-- The clock behind the reminders. Run once on the live database, after schema.sql and after the function "ring" is there.
-- Two secrets in the vault, made here and shown to nobody: ring_secret, the password of the clock, and vapid_key, which
-- the function makes itself the first time. Put the address of the project in ring_url.
-- Nothing leaves the database in a minute in which nothing is due.
create extension if not exists pg_net;
create extension if not exists pg_cron;

select vault.create_secret('https://lygloqbpqlwxtdopxlwq.supabase.co/functions/v1/ring', 'ring_url') where not exists (select 1 from vault.secrets where name = 'ring_url');
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'ring_secret') where not exists (select 1 from vault.secrets where name = 'ring_secret');

-- for the function "ring" only
create or replace function public.ring_keys(fresh jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if fresh is not null and not exists (select 1 from vault.secrets where name = 'vapid_key') then
    begin perform vault.create_secret(fresh::text, 'vapid_key'); exception when unique_violation then null; end;          -- two at the same moment: the first one stays
  end if;
  return jsonb_build_object('bell', (select decrypted_secret from vault.decrypted_secrets where name = 'ring_secret'), 'vapid', (select decrypted_secret::jsonb from vault.decrypted_secrets where name = 'vapid_key'));
end $$;
revoke execute on function public.ring_keys(jsonb) from public, anon, authenticated;
grant execute on function public.ring_keys(jsonb) to service_role;

create or replace function app.ring() returns void
language plpgsql security definer set search_path = '' as $$
declare list jsonb := app.due();
begin
  if list is null then return; end if;
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'ring_url'),
    headers := jsonb_build_object('content-type', 'application/json', 'x-ring', (select decrypted_secret from vault.decrypted_secrets where name = 'ring_secret')),
    body := jsonb_build_object('list', list), timeout_milliseconds := 20000);
end $$;
revoke execute on function app.ring() from public, anon, authenticated;

select cron.schedule('gn-reminders', '* * * * *', 'select app.ring()');
-- the diary of the clock itself grows by a line a minute
select cron.schedule('gn-reminders-tidy', '17 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$);
