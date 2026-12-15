-- Installed by scripts/setup-push.mjs with a generated secret. Requires Supabase Vault.
create extension if not exists pg_net with schema extensions;
create or replace function ac_private.notify_calendar_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare webhook_secret text;
begin
  if new.envelope is not distinct from old.envelope then return new; end if;
  if new.envelope->'notify' = 'false'::jsonb then return new; end if;
  select decrypted_secret into webhook_secret from vault.decrypted_secrets where name = 'ac_push_webhook';
  if webhook_secret is not null then
    perform net.http_post(
      url := 'https://xlbqpqgnyntqlhmindqv.supabase.co/functions/v1/ac-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_XgFpKSirpbWhssNpgGX7IQ_qHkN6tCC', 'x-ac-webhook', webhook_secret),
      body := jsonb_build_object('action', 'dispatch', 'room', new.id),
      timeout_milliseconds := 10000
    );
  end if;
  return new;
exception when others then
  -- Push must never prevent a family's calendar from being saved.
  raise warning 'A casa: push enqueue failed';
  return new;
end;
$$;
revoke all on function ac_private.notify_calendar_change() from public, anon, authenticated;
drop trigger if exists ac_calendar_push on ac_private.rooms;
create trigger ac_calendar_push after update of envelope on ac_private.rooms
for each row execute function ac_private.notify_calendar_change();
