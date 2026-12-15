-- Run after schema.sql. Subscription addresses are private; calendar contents stay encrypted.
begin;
grant execute on function public.ac_read(uuid, text) to service_role;
create table if not exists ac_private.push_devices (
  room uuid not null references ac_private.rooms(id) on delete cascade,
  device uuid not null,
  subscription jsonb not null,
  primary key (room, device)
);
alter table ac_private.push_devices enable row level security;
revoke all on ac_private.push_devices from public, anon, authenticated;

create or replace function public.ac_push_register(p_room uuid, p_token text, p_device uuid, p_subscription jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  -- Lock the family row to enforce the device limit even for concurrent subscriptions.
  perform 1 from ac_private.rooms where id = p_room
    and token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8')) for update;
  if not found then return jsonb_build_object('error', 'access'); end if;
  if p_subscription is null or p_subscription = 'null'::jsonb then
    delete from ac_private.push_devices where room = p_room and device = p_device;
    return jsonb_build_object('ok', true);
  end if;
  if p_device is null or octet_length(p_subscription::text) > 5000
    or (p_subscription->>'endpoint') is null
    or (p_subscription->>'endpoint') !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com)/[^[:space:]#]+$'
    or (p_subscription#>>'{keys,p256dh}') is null or (p_subscription#>>'{keys,p256dh}') !~ '^[A-Za-z0-9_-]{87}={0,1}$'
    or (p_subscription#>>'{keys,auth}') is null or (p_subscription#>>'{keys,auth}') !~ '^[A-Za-z0-9_-]{22}={0,2}$' then
    raise exception 'Invalid push subscription' using errcode = '22023';
  end if;
  if not exists (select 1 from ac_private.push_devices where room = p_room and device = p_device)
    and (select count(*) from ac_private.push_devices where room = p_room) >= 12 then
    raise exception 'Too many devices' using errcode = '22023';
  end if;
  insert into ac_private.push_devices values (p_room, p_device, p_subscription)
    on conflict (room, device) do update set subscription = excluded.subscription;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.ac_push_register(uuid, text, uuid, jsonb) from public;
grant execute on function public.ac_push_register(uuid, text, uuid, jsonb) to anon, authenticated, service_role;

create or replace function public.ac_push_recipients(p_room uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('device', device, 'subscription', subscription)), '[]'::jsonb)
    from ac_private.push_devices where room = p_room;
$$;
create or replace function public.ac_push_remove(p_room uuid, p_device uuid)
returns void language sql security definer set search_path = '' as $$
  delete from ac_private.push_devices where room = p_room and device = p_device;
$$;
revoke all on function public.ac_push_recipients(uuid) from public, anon, authenticated;
revoke all on function public.ac_push_remove(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ac_push_recipients(uuid) to service_role;
grant execute on function public.ac_push_remove(uuid, uuid) to service_role;
commit;
