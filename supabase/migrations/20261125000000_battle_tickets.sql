-- Battles from the map: one-use tickets and the opponents each trainer has beaten, kept on the server.
-- The browser never chooses the seed, never reuses a ticket and never writes the beaten list directly.
-- Keys mirror src/pages/BattlePage/progress.mjs defeatedKey(): gym:<id>, npc:<id>, pokemon:<region>:<id>:<slot>.
-- A spawn slot is 10 minutes (src/pages/MapPage/spawn.mjs SLOT_MS).

create table public.battle_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('gym', 'npc', 'pokemon')),
  target text not null check (target ~ '^[a-z0-9-]{1,64}$'),
  region text check (region ~ '^[a-z-]{1,20}$'),
  zone text check (zone in ('sea', 'lake', 'mountain', 'cave', 'grass', 'route')),
  slot bigint not null,
  seed bigint not null,
  status text not null default 'open' check (status in ('open', 'playing', 'won', 'lost', 'draw', 'expired')),
  turns integer,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  finished_at timestamptz
);
create index battle_tickets_user on public.battle_tickets (user_id, status);
alter table public.battle_tickets enable row level security;
revoke all on public.battle_tickets from anon, authenticated;

create table public.battle_defeated (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  slot bigint,
  ticket uuid references public.battle_tickets(id) on delete set null,
  defeated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.battle_defeated enable row level security;
revoke all on public.battle_defeated from anon, authenticated;

create function public.battle_slot() returns bigint language sql stable set search_path = '' as $$
  select floor(extract(epoch from now()) * 1000 / 600000)::bigint
$$;

create function public.battle_key(p_kind text, p_target text, p_region text, p_slot bigint)
returns text language sql immutable set search_path = '' as $$
  select case when p_kind = 'pokemon' then 'pokemon:' || coalesce(p_region, '') || ':' || p_target || ':' || p_slot
    else p_kind || ':' || p_target end
$$;

-- A press on "Thách đấu": a fresh ticket; any older unplayed ticket of the trainer is void.
create function public.battle_issue(p_kind text, p_target text, p_region text, p_zone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_slot bigint := public.battle_slot();
  v_id uuid;
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_kind is null or p_kind not in ('gym', 'npc', 'pokemon') or p_target is null or p_target !~ '^[a-z0-9-]{1,64}$' then
    raise exception 'bad_target' using errcode = 'P0001';
  end if;
  if p_kind = 'pokemon' and (p_target !~ '^[0-9]{1,4}$' or p_target::integer not between 1 and 1025) then
    raise exception 'bad_target' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.battle_defeated where user_id = v_user and key = public.battle_key(p_kind, p_target, p_region, v_slot)) then
    raise exception 'defeated' using errcode = 'P0001';
  end if;
  update public.battle_tickets set status = 'expired', finished_at = now() where user_id = v_user and status = 'open';
  insert into public.battle_tickets (user_id, kind, target, region, zone, slot, seed)
  values (v_user, p_kind, p_target, nullif(p_region, ''), nullif(p_zone, ''), v_slot,
    ('x' || substr(md5(gen_random_uuid()::text), 1, 8))::bit(32)::bigint)
  returning id into v_id;
  return jsonb_build_object('ticket', v_id);
end;
$$;

-- The battle page opening a ticket: works once, within a day, while the opponent is still unbeaten.
create function public.battle_claim(p_ticket uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_t public.battle_tickets;
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into v_t from public.battle_tickets where id = p_ticket and user_id = v_user for update;
  if v_t.id is null then raise exception 'missing' using errcode = 'P0001'; end if;
  if v_t.status <> 'open' then raise exception 'used' using errcode = 'P0001'; end if;
  if v_t.created_at < now() - interval '1 day' then
    update public.battle_tickets set status = 'expired', finished_at = now() where id = v_t.id;
    raise exception 'used' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.battle_defeated where user_id = v_user and key = public.battle_key(v_t.kind, v_t.target, v_t.region, v_t.slot)) then
    raise exception 'defeated' using errcode = 'P0001';
  end if;
  update public.battle_tickets set status = 'playing', claimed_at = now() where id = v_t.id;
  return jsonb_build_object('kind', v_t.kind, 'id', v_t.target, 'region', v_t.region, 'zone', v_t.zone, 'slot', v_t.slot, 'seed', v_t.seed);
end;
$$;

-- The end of a claimed battle, once. A win needs at least one turn, and each turn takes at least a second to play.
create function public.battle_finish(p_ticket uuid, p_winner text, p_turns integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_t public.battle_tickets;
  v_status text;
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_winner is null or p_winner not in ('player', 'foe', 'draw') or p_turns is null or p_turns not between 1 and 200 then
    raise exception 'bad_result' using errcode = 'P0001';
  end if;
  select * into v_t from public.battle_tickets where id = p_ticket and user_id = v_user for update;
  if v_t.id is null then raise exception 'missing' using errcode = 'P0001'; end if;
  if v_t.status <> 'playing' then raise exception 'used' using errcode = 'P0001'; end if;
  if p_winner = 'player' and v_t.claimed_at > now() - make_interval(secs => p_turns) then
    raise exception 'too_fast' using errcode = 'P0001';
  end if;
  v_status := case p_winner when 'player' then 'won' when 'foe' then 'lost' else 'draw' end;
  update public.battle_tickets set status = v_status, turns = p_turns, finished_at = now() where id = v_t.id;
  if v_status = 'won' then
    insert into public.battle_defeated (user_id, key, slot, ticket)
    values (v_user, public.battle_key(v_t.kind, v_t.target, v_t.region, v_t.slot), case when v_t.kind = 'pokemon' then v_t.slot end, v_t.id)
    on conflict (user_id, key) do nothing;
    -- wild Pokémon beaten in spawn windows long gone no longer matter
    delete from public.battle_defeated where user_id = v_user and slot is not null and slot < public.battle_slot() - 1;
  end if;
  return jsonb_build_object('status', v_status);
end;
$$;

-- What the map hides for this trainer.
create function public.battle_defeated_keys()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(key order by key), '[]'::jsonb) from public.battle_defeated
  where user_id = (select auth.uid()) and (slot is null or slot >= public.battle_slot() - 1)
$$;

revoke execute on function public.battle_slot(), public.battle_key(text, text, text, bigint),
  public.battle_issue(text, text, text, text), public.battle_claim(uuid), public.battle_finish(uuid, text, integer),
  public.battle_defeated_keys() from public, anon, authenticated;
grant execute on function public.battle_issue(text, text, text, text), public.battle_claim(uuid),
  public.battle_finish(uuid, text, integer), public.battle_defeated_keys() to authenticated;
