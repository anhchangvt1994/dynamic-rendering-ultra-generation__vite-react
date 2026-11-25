-- EV training replaces IV training (docs/superpowers/specs/2026-11-26-pokemon-ev-training-design.md):
-- vitamins +10 EV, TP +4 EV per 20 TP, room training +8 EV on a chosen stat, battle wins yield EV.
-- Trained EV (ev_bonus) is never reduced; only care-derived EV is scaled into the 510 budget it leaves.

alter table public.pokemon_growth
  add column if not exists ev_bonus smallint[] not null default '{0,0,0,0,0,0}'
    check (cardinality(ev_bonus) = 6 and 0 <= all (ev_bonus) and 252 >= all (ev_bonus));

drop function if exists public.pokemon_train_iv(uuid, uuid, smallint);
drop function if exists public.pokemon_room_train(uuid, uuid);

-- the index (0..5 = hp, atk, def, spa, spd, spe) of a species' highest base stat (first on ties)
create or replace function public.pokemon_top_stat(p_species integer)
returns smallint language sql stable set search_path = '' as $$
  select (t.o - 1)::smallint
    from public.pokemon_species_base b,
      pg_catalog.unnest(array[b.hp, b.atk, b.def, b.spa, b.spd, b.spe]) with ordinality t(v, o)
    where b.species = p_species
    order by t.v desc, t.o asc
    limit 1
$$;

-- care-derived EV (friendship, power, beauty, wisdom, happiness, agility -> hp..spe), scaled into 510 - sum(trained EV)
create or replace function public.pokemon_ev_care(p_individual uuid, p_bonus smallint[])
returns integer[] language plpgsql stable security definer set search_path = '' as $$
declare
  r jsonb := public.pokemon_care_rules();
  v_cap integer := (r ->> 'CAP_BASE')::integer + (r ->> 'CAP_PER_STAR')::integer * public.pokemon_build_stars(p_individual);
  c public.pokemon_care;
  v_care integer[];
  v_sum integer;
  v_room integer;
begin
  select * into c from public.pokemon_care where individual_id = p_individual;
  if not found then return array[0, 0, 0, 0, 0, 0]; end if;
  -- each stat's care EV only fills what training left below 252, so care can never waste the 510 budget
  select array_agg(greatest(0, least(252 - coalesce(p_bonus[o], 0), 252 * s / v_cap))::integer order by o) into v_care
    from pg_catalog.unnest(array[c.friendship, c.power, c.beauty, c.wisdom, c.happiness, c.agility]) with ordinality t(s, o);
  select coalesce(sum(x), 0) into v_sum from pg_catalog.unnest(v_care) x;
  select greatest(0, 510 - coalesce(sum(x), 0)) into v_room
    from pg_catalog.unnest(coalesce(p_bonus, array[0, 0, 0, 0, 0, 0]::smallint[])) x;
  if v_sum > v_room then
    if v_room = 0 then return array[0, 0, 0, 0, 0, 0]; end if;
    select array_agg((e * v_room / v_sum)::integer order by o) into v_care from pg_catalog.unnest(v_care) with ordinality t(e, o);
  end if;
  return v_care;
end;
$$;

-- final EV: trained EV + scaled care EV, each stat capped at 252
create or replace function public.pokemon_build_ev(p_individual uuid)
returns smallint[] language plpgsql stable security definer set search_path = '' as $$
declare
  v_bonus smallint[];
  v_care integer[];
  v_ev smallint[] := '{}';
  k integer;
begin
  select ev_bonus into v_bonus from public.pokemon_growth where individual_id = p_individual;
  v_bonus := coalesce(v_bonus, array[0, 0, 0, 0, 0, 0]::smallint[]);
  v_care := public.pokemon_ev_care(p_individual, v_bonus);
  for k in 1..6 loop
    v_ev := v_ev || least(252, v_care[k] + v_bonus[k])::smallint;
  end loop;
  return v_ev;
end;
$$;

-- add up to p_amount EV to one stat; returns what was really added (252 per stat, 510 total, other stats untouched)
create or replace function public.pokemon_ev_grant(p_individual uuid, p_stat smallint, p_amount integer)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  v_bonus smallint[];
  v_care integer[];
  v_cur integer;
  v_raw integer;
  v_allowed integer;
begin
  if p_stat is null or p_stat not between 0 and 5 or coalesce(p_amount, 0) <= 0 then return 0; end if;
  select ev_bonus into v_bonus from public.pokemon_growth where individual_id = p_individual for update;
  if not found then return 0; end if;
  v_care := public.pokemon_ev_care(p_individual, v_bonus);
  v_cur := least(252, v_care[p_stat + 1] + v_bonus[p_stat + 1]);
  select coalesce(sum(x), 0) into v_raw from pg_catalog.unnest(v_care) x;
  v_raw := v_raw + (select coalesce(sum(x), 0) from pg_catalog.unnest(v_bonus) x);
  v_allowed := greatest(0, least(p_amount, 252 - v_cur, 510 - v_raw));
  if v_allowed > 0 then
    v_bonus[p_stat + 1] := v_bonus[p_stat + 1] + v_allowed;
    update public.pokemon_growth set ev_bonus = v_bonus where individual_id = p_individual;
  end if;
  return v_allowed;
end;
$$;

-- spend 20 Training Points for +4 EV on one stat
create or replace function public.pokemon_train_ev(p_operation uuid, p_individual uuid, p_stat smallint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.quiz_user();
  v_replay jsonb := public.pokemon_build_begin(p_operation, p_individual, 'train_ev', null, p_stat);
  g public.pokemon_growth;
  v_added integer;
  v_result jsonb;
begin
  if v_replay is not null then return v_replay; end if;
  if p_stat is null or p_stat not between 0 and 5 then raise exception 'invalid_stat' using errcode = 'P0001'; end if;
  select * into g from public.pokemon_growth where individual_id = p_individual for update;
  if coalesce(g.training_points, 0) < 20 then raise exception 'not_enough_tp' using errcode = 'P0001'; end if;
  v_added := public.pokemon_ev_grant(p_individual, p_stat, 4);
  if v_added = 0 then raise exception 'ev_maxed' using errcode = 'P0001'; end if;
  update public.pokemon_growth set training_points = training_points - 20 where individual_id = p_individual;
  v_result := public.pokemon_build(p_individual);
  insert into public.pokemon_build_ops (user_id, operation_id, individual_id, kind, item, stat, result)
    values (v_user, p_operation, p_individual, 'train_ev', null, p_stat, v_result);
  return v_result;
end;
$$;

create or replace function public.pokemon_use_item(p_operation uuid, p_individual uuid, p_item text, p_stat smallint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.quiz_user();
  v_replay jsonb := public.pokemon_build_begin(p_operation, p_individual, 'item', p_item, p_stat);
  g public.pokemon_growth;
  v_count integer;
  v_build jsonb;
  v_result jsonb;
  v_stat smallint;
  v_added integer;
  v_is_vitamin boolean := false;
begin
  if v_replay is not null then return v_replay; end if;
  select * into g from public.pokemon_growth where individual_id = p_individual for update;
  select count into v_count from public.bag where user_id = v_user and item_id = p_item for update;
  if not found then raise exception 'no_item' using errcode = 'P0001'; end if;

  if p_item in ('hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos') then
    v_is_vitamin := true;
    v_stat := case p_item
      when 'hp-up' then 0
      when 'protein' then 1
      when 'iron' then 2
      when 'calcium' then 3
      when 'zinc' then 4
      else 5
    end;
    -- vitamins raise EV (+10, capped 252 per stat / 510 total); a full stat refuses without consuming the item
    v_added := public.pokemon_ev_grant(p_individual, v_stat, 10);
    if v_added = 0 then raise exception 'ev_maxed' using errcode = 'P0001'; end if;
  elsif p_item = 'bottle-cap' then
    if p_stat is null or p_stat not between 0 and 5 then raise exception 'invalid_stat' using errcode = 'P0001'; end if;
    if g.iv[p_stat + 1] >= 31 then raise exception 'iv_maxed' using errcode = 'P0001'; end if;
    g.iv[p_stat + 1] := 31;
  elsif p_item = 'gold-bottle-cap' then
    if g.iv = array[31, 31, 31, 31, 31, 31]::smallint[] then raise exception 'iv_maxed' using errcode = 'P0001'; end if;
    g.iv := array[31, 31, 31, 31, 31, 31]::smallint[];
  elsif p_item = 'rare-candy' then
    v_build := public.pokemon_build(p_individual);
    if (v_build ->> 'capped')::boolean then raise exception 'level_capped' using errcode = 'P0001'; end if;
    g.bonus_exp := g.bonus_exp + ((v_build ->> 'expNext')::integer - (v_build ->> 'exp')::integer);
  else
    raise exception 'invalid_item' using errcode = 'P0001';
  end if;

  if v_count = 1 then
    delete from public.bag where user_id = v_user and item_id = p_item;
  else
    update public.bag set count = count - 1 where user_id = v_user and item_id = p_item;
  end if;
  update public.pokemon_growth
    set iv = g.iv,
        bonus_exp = g.bonus_exp,
        item_uses = g.item_uses + case when p_item = 'gold-bottle-cap' or v_is_vitamin then 0 else 1 end
    where individual_id = p_individual;
  v_result := public.pokemon_build(p_individual);
  insert into public.pokemon_build_ops (user_id, operation_id, individual_id, kind, item, stat, result)
    values (v_user, p_operation, p_individual, 'item', p_item, p_stat, v_result);
  return v_result;
end;
$$;

create or replace function public.pokemon_room_train(p_operation uuid, p_individual uuid, p_stat smallint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.quiz_user();
  v_replay jsonb := public.pokemon_build_begin(p_operation, p_individual, 'room_train', null, p_stat);
  v_ind public.pokemon_individuals;
  g public.pokemon_growth;
  v_care public.pokemon_care;
  v_now timestamptz := now();
  v_today date := (v_now at time zone 'utc')::date;
  v_used smallint;
  v_floor numeric := 25;
  v_result jsonb;
  v_added integer;
begin
  if v_replay is not null then return v_replay; end if;
  if p_stat is null or p_stat not between 0 and 5 then raise exception 'invalid_stat' using errcode = 'P0001'; end if;
  select * into v_ind from public.pokemon_individuals where id = p_individual and user_id = v_user;
  select * into g from public.pokemon_growth where individual_id = p_individual for update;
  v_used := case when g.trained_day = v_today then coalesce(g.trained_today, 0) else 0 end;
  if v_used >= 3 then raise exception 'train_daily_limit' using errcode = 'P0001'; end if;

  select * into v_care from public.pokemon_care where individual_id = p_individual for update;
  if not found then
    v_care.individual_id := v_ind.id;
    v_care.user_id := v_user;
    v_care.hunger := (public.pokemon_care_rules() ->> 'START')::numeric;
    v_care.clean := v_care.hunger;
    v_care.fun := v_care.hunger;
    v_care.needs_at := v_ind.created_at;
    v_care.affection := 0;
    v_care.power := 0; v_care.beauty := 0; v_care.happiness := 0;
    v_care.agility := 0; v_care.wisdom := 0; v_care.friendship := 0;
    v_care.pet_window_count := 0;
  end if;
  v_care := public.pokemon_care_now(v_care, v_now);

  if v_care.hunger < 40 then raise exception 'too_hungry' using errcode = 'P0001'; end if;
  if v_care.clean < 35 then raise exception 'too_dirty' using errcode = 'P0001'; end if;
  if v_care.fun < 35 then raise exception 'too_tired' using errcode = 'P0001'; end if;

  v_care.hunger := greatest(v_floor, v_care.hunger - 22);
  v_care.clean := greatest(v_floor, v_care.clean - 18);
  v_care.fun := greatest(v_floor, v_care.fun - 12);
  v_care.needs_at := v_now;
  v_care.last_cared_at := v_now;

  insert into public.pokemon_care select v_care.*
    on conflict (individual_id) do update set
      hunger = excluded.hunger, clean = excluded.clean, fun = excluded.fun,
      needs_at = excluded.needs_at, last_cared_at = excluded.last_cared_at;

  -- +8 EV to the chosen stat (0 when EV is full: the session still pays TP and EXP)
  v_added := public.pokemon_ev_grant(p_individual, p_stat, 8);
  update public.pokemon_growth
    set training_points = training_points + 20,
        bonus_exp = bonus_exp + 5,
        trained_day = v_today,
        trained_today = v_used + 1
    where individual_id = p_individual;

  v_result := jsonb_build_object(
    'operationId', p_operation,
    'individualId', p_individual,
    'care', public.pokemon_care_json(v_care),
    'build', public.pokemon_build(p_individual),
    'gain', jsonb_build_object('ev', v_added, 'evStat', p_stat, 'tp', 20, 'exp', 5)
  );
  insert into public.pokemon_build_ops (user_id, operation_id, individual_id, kind, item, stat, result)
    values (v_user, p_operation, p_individual, 'room_train', null, p_stat, v_result);
  return v_result;
end;
$$;

create or replace function public.battle_grant_growth(p_user uuid, p_ticket public.battle_tickets, p_won boolean)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v_team_ids uuid[];
  v_active_slot integer;
  v_kind text := p_ticket.kind;
  v_gym jsonb;
  v_meta jsonb;
  v_r numeric;
  v_s numeric := 0;
  v_avg_lv numeric := 0;
  v_count integer := 0;
  v_id uuid;
  v_ind public.pokemon_individuals;
  v_base public.pokemon_species_base;
  v_g public.pokemon_growth;
  v_c public.pokemon_care;
  v_stars integer;
  v_cap integer;
  v_exp_before integer;
  v_lv_before integer;
  v_lv_after integer;
  v_win_exp integer;
  v_win_tp integer;
  v_exp integer;
  v_tp integer;
  v_L integer;
  v_rows jsonb := '[]'::jsonb;
  v_ev_amt integer := 0;
  v_wild_stat smallint;
  v_ev_stat smallint;
  v_ev_added integer;
begin
  -- Prefer the team snapshotted at battle_claim; only fall back for legacy tickets claimed before this migration.
  v_team_ids := p_ticket.team;
  if v_team_ids is null or coalesce(array_length(v_team_ids, 1), 0) = 0 then
    select team, active_team into v_team_ids, v_active_slot from public.trainer_profiles where user_id = p_user;
    if v_team_ids is null or coalesce(array_length(v_team_ids, 1), 0) = 0 then
      select array_remove(members, null) into v_team_ids
        from public.trainer_teams
        where user_id = p_user and slot = coalesce(v_active_slot, 1)
        limit 1;
    end if;
  end if;
  if v_team_ids is null or coalesce(array_length(v_team_ids, 1), 0) = 0 then
    return jsonb_build_object('exp', 0, 'tp', 0, 'team', '[]'::jsonb);
  end if;

  -- First pass: compute average carried team level
  foreach v_id in array v_team_ids[1:6] loop
    if v_id is null then continue; end if;
    select * into v_ind from public.pokemon_individuals where id = v_id and user_id = p_user;
    if not found then continue; end if;
    select * into v_base from public.pokemon_species_base where species = v_ind.pokemon_id;
    if not found then continue; end if;
    select * into v_g from public.pokemon_growth where individual_id = v_id;
    select * into v_c from public.pokemon_care where individual_id = v_id;
    v_stars := public.pokemon_build_stars(v_id);
    v_cap := least(100, 50 + 10 * v_stars);
    v_exp_before := coalesce(v_c.affection, 0) + coalesce(v_g.bonus_exp, 0);
    v_avg_lv := v_avg_lv + public.pokemon_level_from_exp(v_base.growth, v_exp_before, v_cap);
    v_count := v_count + 1;
  end loop;
  if v_count = 0 then
    return jsonb_build_object('exp', 0, 'tp', 0, 'team', '[]'::jsonb);
  end if;
  v_L := greatest(1, round(v_avg_lv / v_count)::integer);

  if v_kind = 'gym' then
    select g into v_gym from jsonb_array_elements(public.battle_gyms()) g where g ->> 'id' = p_ticket.target;
    if v_gym is not null then v_kind := v_gym ->> 'kind'; end if;
  elsif v_kind = 'pokemon' then
    select metadata into v_meta from public.pokemon_shard_catalog
      where pokemon_id = p_ticket.target::integer order by version desc limit 1;
    v_r := greatest(least((255 - coalesce((v_meta ->> 'captureRate')::numeric, 255)) / 254, 1), 0,
      case when (v_meta ->> 'mythical')::boolean then 0.95 when (v_meta ->> 'legendary')::boolean then 0.9 else 0 end);
    v_s := 0.5 * v_r + 0.5 * coalesce((v_meta ->> 'powerLevel')::numeric, 0) / 9;
  end if;

  -- Scaled to pokemon_level_exp (raw / 250): ~1 level at level L costs ~0.012 * L^2 EXP.
  if v_kind = 'pokemon' then
    v_win_exp := greatest(3, round((0.0015 + 0.0020 * v_s) * v_L * v_L)::integer);
    v_win_tp := 15 + round(25 * v_s)::integer;
  elsif v_kind = 'npc' then
    v_win_exp := greatest(5, round(0.0025 * v_L * v_L)::integer);
    v_win_tp := 30;
  elsif v_kind in ('gym', 'kahuna') then
    v_win_exp := greatest(10, round(0.0050 * v_L * v_L)::integer);
    v_win_tp := 60;
  elsif v_kind = 'elite4' then
    v_win_exp := greatest(16, round(0.0085 * v_L * v_L)::integer);
    v_win_tp := 100;
  elsif v_kind = 'champion' then
    v_win_exp := greatest(24, round(0.0120 * v_L * v_L)::integer);
    v_win_tp := 150;
  else
    v_win_exp := greatest(5, round(0.0025 * v_L * v_L)::integer);
    v_win_tp := 30;
  end if;

  -- EV yield (wins only): wild -> the beaten species' top base stat; trainers -> each member's own top base stat
  if p_won then
    v_ev_amt := case
      when v_kind = 'pokemon' then 2 + round(2 * v_s)::integer
      when v_kind in ('gym', 'kahuna') then 6
      when v_kind = 'elite4' then 10
      when v_kind = 'champion' then 15
      else 3 end;
  end if;
  if p_ticket.kind = 'pokemon' then v_wild_stat := public.pokemon_top_stat(p_ticket.target::integer); end if;

  if p_won then
    v_exp := v_win_exp;
    v_tp := v_win_tp;
  else
    v_exp := greatest(1, round(0.10 * v_win_exp)::integer);
    v_tp := 0;
  end if;

  -- Second pass: apply EXP and TP to every carried team member
  foreach v_id in array v_team_ids[1:6] loop
    if v_id is null then continue; end if;
    select * into v_ind from public.pokemon_individuals where id = v_id and user_id = p_user for update;
    if not found then continue; end if;
    select * into v_base from public.pokemon_species_base where species = v_ind.pokemon_id;
    if not found then continue; end if;
    select * into v_c from public.pokemon_care where individual_id = v_id;
    insert into public.pokemon_growth (individual_id, user_id, iv, bonus_exp, training_points)
      values (v_id, p_user, public.pokemon_birth_iv(v_ind.potential), 0, 0)
      on conflict (individual_id) do nothing;
    select * into v_g from public.pokemon_growth where individual_id = v_id for update;
    v_stars := public.pokemon_build_stars(v_id);
    v_cap := least(100, 50 + 10 * v_stars);
    v_exp_before := coalesce(v_c.affection, 0) + coalesce(v_g.bonus_exp, 0);
    v_lv_before := public.pokemon_level_from_exp(v_base.growth, v_exp_before, v_cap);
    update public.pokemon_growth
      set bonus_exp = bonus_exp + v_exp,
          training_points = training_points + v_tp
      where individual_id = v_id;
    v_lv_after := public.pokemon_level_from_exp(v_base.growth, v_exp_before + v_exp, v_cap);
    v_ev_stat := coalesce(v_wild_stat, public.pokemon_top_stat(v_ind.pokemon_id::integer));
    v_ev_added := case when v_ev_amt > 0 then public.pokemon_ev_grant(v_id, v_ev_stat, v_ev_amt) else 0 end;
    v_rows := v_rows || jsonb_build_object(
      'ev', v_ev_added,
      'evStat', v_ev_stat,
      'id', v_id,
      'species', v_ind.pokemon_id,
      'nickname', v_ind.nickname,
      'exp', v_exp,
      'tp', v_tp,
      'levelBefore', v_lv_before,
      'levelAfter', v_lv_after
    );
  end loop;

  return jsonb_build_object('exp', v_exp, 'tp', v_tp, 'team', v_rows);
end;
$$;

revoke execute on function
  public.pokemon_top_stat(integer),
  public.pokemon_ev_care(uuid, smallint[]),
  public.pokemon_build_ev(uuid),
  public.pokemon_ev_grant(uuid, smallint, integer),
  public.battle_grant_growth(uuid, public.battle_tickets, boolean)
  from public, anon, authenticated;
revoke execute on function
  public.pokemon_train_ev(uuid, uuid, smallint),
  public.pokemon_room_train(uuid, uuid, smallint),
  public.pokemon_use_item(uuid, uuid, text, smallint)
  from public, anon;
grant execute on function
  public.pokemon_train_ev(uuid, uuid, smallint),
  public.pokemon_room_train(uuid, uuid, smallint),
  public.pokemon_use_item(uuid, uuid, text, smallint)
  to authenticated;
