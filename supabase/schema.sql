-- A casa: run as project owner in Supabase SQL Editor.
-- No plaintext names, meals, recovery keys or encryption keys are stored here.
begin;
create schema if not exists ac_private;
revoke all on schema ac_private from public, anon, authenticated;
create table if not exists ac_private.rooms (
  id uuid primary key,
  token_hash bytea not null check (octet_length(token_hash) = 32),
  revision bigint not null default 0 check (revision >= 0),
  envelope jsonb,
  updated_at timestamptz not null default now()
);
alter table ac_private.rooms enable row level security;
revoke all on ac_private.rooms from public, anon, authenticated;

create or replace function public.ac_read(p_room uuid, p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r ac_private.rooms;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    return jsonb_build_object('error', 'access');
  end if;
  select * into r from ac_private.rooms
    where id = p_room and token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8'));
  if not found then return jsonb_build_object('error', 'access'); end if;
  return jsonb_build_object('revision', r.revision, 'envelope', r.envelope);
end;
$$;

create or replace function public.ac_write(p_room uuid, p_token text, p_revision bigint, p_envelope jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare next_revision bigint;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    return jsonb_build_object('error', 'access');
  end if;
  if not exists (select 1 from ac_private.rooms where id = p_room and token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8'))) then
    return jsonb_build_object('error', 'access');
  end if;
  if p_envelope is null or jsonb_typeof(p_envelope) <> 'object'
    or (p_envelope ->> 'v') is distinct from '1'
    or (p_envelope ->> 'iv') is null or (p_envelope ->> 'iv') !~ '^[A-Za-z0-9_-]{16}$'
    or (p_envelope ->> 'ciphertext') is null
    or (p_envelope ->> 'ciphertext') !~ '^[A-Za-z0-9_-]+$'
    or length(p_envelope ->> 'ciphertext') < 22
    or length(p_envelope ->> 'ciphertext') > 1400000
    or octet_length(p_envelope::text) > 1500000 then
    raise exception 'Invalid encrypted envelope' using errcode = '22023';
  end if;
  update ac_private.rooms set envelope = p_envelope, revision = revision + 1, updated_at = now()
    where id = p_room and revision = p_revision returning revision into next_revision;
  if not found then return jsonb_build_object('conflict', true); end if;
  return jsonb_build_object('ok', true, 'revision', next_revision);
end;
$$;
revoke all on function public.ac_read(uuid, text) from public;
revoke all on function public.ac_write(uuid, text, bigint, jsonb) from public;
grant execute on function public.ac_read(uuid, text) to anon, authenticated;
grant execute on function public.ac_write(uuid, text, bigint, jsonb) to anon, authenticated;
commit;
