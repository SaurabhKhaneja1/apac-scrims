-- Run once in the Supabase SQL Editor. Re-running preserves board contents.
begin;
create table if not exists public.scrims_board (
  id smallint primary key check (id = 1),
  revision bigint not null default 0,
  data jsonb not null check (jsonb_typeof(data) = 'object')
);
alter table public.scrims_board enable row level security;
revoke all on public.scrims_board from public, anon, authenticated;
grant select, update on public.scrims_board to service_role;

insert into public.scrims_board (id, data)
values (1, '{"version":0,"users":[],"teams":[],"posts":[],"requests":[],"audit":[]}'::jsonb)
on conflict (id) do nothing;

-- Only the database owner can bootstrap an admin. Use the Auth UUID, never
-- a display name or a user-supplied role.
create schema if not exists scrims_private;
revoke all on schema scrims_private from public, anon, authenticated;
create or replace function scrims_private.grant_admin(captain_uuid uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  board jsonb;
  captain jsonb;
  captain_index text;
  event jsonb;
begin
  select data into strict board from public.scrims_board where id = 1 for update;
  select item, (position_number - 1)::text into captain, captain_index
    from jsonb_array_elements(board->'users') with ordinality as users(item, position_number)
    where item->>'authId' = captain_uuid::text;
  if captain is null or not exists (select 1 from auth.users where id = captain_uuid) then
    raise exception 'Sign in to APAC Scrims first and check your Auth user UUID';
  end if;
  if captain->>'suspended' = 'true' then
    raise exception 'Restore the suspended account before granting access';
  end if;
  if captain->>'admin' = 'true' then return; end if;
  board := jsonb_set(board, array['users', captain_index, 'admin'], 'true'::jsonb);
  board := jsonb_set(board, '{version}', to_jsonb((board->>'version')::bigint + 1));
  event := jsonb_build_object('at', floor(extract(epoch from now()) * 1000),
                              'by', 'Database owner', 'action', 'Granted admin',
                              'target', captain->>'name');
  board := jsonb_set(board, '{audit}', jsonb_build_array(event) || (board->'audit'));
  update public.scrims_board set data = board, revision = revision + 1 where id = 1;
end;
$$;
revoke all on function scrims_private.grant_admin(uuid) from public, anon, authenticated;
commit;
