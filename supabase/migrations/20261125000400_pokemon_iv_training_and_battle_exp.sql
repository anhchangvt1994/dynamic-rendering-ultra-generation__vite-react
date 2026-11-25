-- Pokémon IV training (6 vitamins + Training Points from Battle, Mini-games, and Room Training)
-- plus Battle EXP for carried team members (100% on win, 10% on loss/draw).

alter table public.pokemon_growth
  add column if not exists training_points integer not null default 0 check (training_points >= 0),
  add column if not exists trained_day date,
  add column if not exists trained_today smallint not null default 0 check (trained_today >= 0);

-- Snapshot the player's carried team at battle_claim so mid-battle team swaps cannot redirect EXP/TP.
alter table public.battle_tickets
  add column if not exists team uuid[];

-- 1. pokemon_build: include trainingPoints, trainedToday, trainDailyLimit (preserving pokemon_moves_of)
create or replace function public.pokemon_build(p_individual uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  i public.pokemon_individuals;
  b public.pokemon_species_base;
  g public.pokemon_growth;
  c public.pokemon_care;
  v_genes jsonb;
  v_iv smallint[];
  v_ev smallint[];
  v_base integer[];
  v_stats integer[] := '{}';
  v_stars integer;
  v_cap integer;
  v_exp integer;
  v_level integer;
  v_today date := (now() at time zone 'utc')::date;
  k integer;
begin
  select * into i from public.pokemon_individuals where id = p_individual;
  if not found or i.user_id is distinct from auth.uid() then
    raise exception 'not your Pokémon' using errcode = '42501';
  end if;
  select * into b from public.pokemon_species_base where species = i.pokemon_id;
  if not found then raise exception 'no species data for %', i.pokemon_id; end if;
  select * into g from public.pokemon_growth where individual_id = i.id;
  select * into c from public.pokemon_care where individual_id = i.id;

  v_iv := coalesce(g.iv, public.pokemon_birth_iv(i.potential));
  v_stars := public.pokemon_build_stars(i.id);
  v_cap := least(100, 50 + 10 * v_stars);
  v_exp := coalesce(c.affection, 0) + coalesce(g.bonus_exp, 0);
  v_level := public.pokemon_level_from_exp(b.growth, v_exp, v_cap);
  v_genes := public.pokemon_build_genes(i.id, i.pokemon_id);
  v_ev := public.pokemon_build_ev(i.id);
  v_base := array[b.hp, b.atk, b.def, b.spa, b.spd, b.spe];
  for k in 0..5 loop
    v_stats := v_stats || public.pokemon_stat_value(
      v_base[k + 1], v_iv[k + 1], v_ev[k + 1], v_level, k = 0,
      public.pokemon_nature_mult((v_genes ->> 'nature')::smallint, k::smallint));
  end loop;

  return v_genes || jsonb_build_object(
    'species', i.pokemon_id,
    'level', v_level,
    'exp', v_exp,
    'expFloor', public.pokemon_level_exp(b.growth, v_level),
    'expNext', case when v_level >= v_cap then null else public.pokemon_level_exp(b.growth, v_level + 1) end,
    'cap', v_cap,
    'capped', v_level >= v_cap,
    'stars', v_stars,
    'bonusStars', coalesce(g.bonus_stars, 0),
    'awakened', coalesce(g.bonus_stars, 0) > 0,
    'itemUses', coalesce(g.item_uses, 0),
    'trainingPoints', coalesce(g.training_points, 0),
    'trainedToday', case when g.trained_day = v_today then coalesce(g.trained_today, 0) else 0 end,
    'trainDailyLimit', 3,
    'iv', to_jsonb(v_iv),
    'ev', to_jsonb(v_ev),
    'stats', to_jsonb(v_stats),
    'moves', to_jsonb(public.pokemon_moves_of(i.id, i.pokemon_id, v_level, coalesce(g.moves_custom, false)))
  );
end;
$$;

-- 2. pokemon_use_item: support the 6 vitamins (+2 IV below 20, +1 IV from 20..30, capped at 31, not counted in item_uses)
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
  v_gain smallint;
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
    if g.iv[v_stat + 1] >= 31 then raise exception 'iv_maxed' using errcode = 'P0001'; end if;
    v_gain := case when g.iv[v_stat + 1] < 20 then 2 else 1 end;
    g.iv[v_stat + 1] := least(31, g.iv[v_stat + 1] + v_gain);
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

-- 3. pokemon_train_iv: spend Training Points (100 / 200 / 350) for +1 IV on any stat 0..5
create or replace function public.pokemon_train_iv(p_operation uuid, p_individual uuid, p_stat smallint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.quiz_user();
  v_replay jsonb := public.pokemon_build_begin(p_operation, p_individual, 'train_iv', null, p_stat);
  g public.pokemon_growth;
  v_cur smallint;
  v_cost integer;
  v_result jsonb;
begin
  if v_replay is not null then return v_replay; end if;
  if p_stat is null or p_stat not between 0 and 5 then raise exception 'invalid_stat' using errcode = 'P0001'; end if;
  select * into g from public.pokemon_growth where individual_id = p_individual for update;
  v_cur := g.iv[p_stat + 1];
  if v_cur >= 31 then raise exception 'iv_maxed' using errcode = 'P0001'; end if;
  v_cost := case when v_cur < 20 then 100 when v_cur <= 25 then 200 else 350 end;
  if coalesce(g.training_points, 0) < v_cost then raise exception 'not_enough_tp' using errcode = 'P0001'; end if;

  g.iv[p_stat + 1] := v_cur + 1;
  update public.pokemon_growth
    set iv = g.iv, training_points = g.training_points - v_cost
    where individual_id = p_individual;
  v_result := public.pokemon_build(p_individual);
  insert into public.pokemon_build_ops (user_id, operation_id, individual_id, kind, item, stat, result)
    values (v_user, p_operation, p_individual, 'train_iv', null, p_stat, v_result);
  return v_result;
end;
$$;

-- 4. pokemon_room_train: daily room workout (max 3/day UTC, uses care needs -> +40 TP +15 EXP)
create or replace function public.pokemon_room_train(p_operation uuid, p_individual uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.quiz_user();
  v_replay jsonb := public.pokemon_build_begin(p_operation, p_individual, 'room_train', null, null);
  v_ind public.pokemon_individuals;
  g public.pokemon_growth;
  v_care public.pokemon_care;
  v_now timestamptz := now();
  v_today date := (v_now at time zone 'utc')::date;
  v_used smallint;
  v_floor numeric := 25;
  v_result jsonb;
begin
  if v_replay is not null then return v_replay; end if;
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

  update public.pokemon_growth
    set training_points = training_points + 40,
        bonus_exp = bonus_exp + 5,
        trained_day = v_today,
        trained_today = v_used + 1
    where individual_id = p_individual;

  v_result := jsonb_build_object(
    'operationId', p_operation,
    'individualId', p_individual,
    'care', public.pokemon_care_json(v_care),
    'build', public.pokemon_build(p_individual),
    'gain', jsonb_build_object('tp', 40, 'exp', 5)
  );
  insert into public.pokemon_build_ops (user_id, operation_id, individual_id, kind, item, stat, result)
    values (v_user, p_operation, p_individual, 'room_train', null, null, v_result);
  return v_result;
end;
$$;

-- 5. Snapshot team on battle_claim, grant Battle EXP + TP to that snapshotted team, and guard every outcome against too_fast
create or replace function public.battle_claim(p_ticket uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_t public.battle_tickets;
  v_team uuid[];
  v_active_slot integer;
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
  select team, active_team into v_team, v_active_slot from public.trainer_profiles where user_id = v_user;
  if v_team is null or coalesce(array_length(v_team, 1), 0) = 0 then
    select array_remove(members, null) into v_team
      from public.trainer_teams
      where user_id = v_user and slot = coalesce(v_active_slot, 1)
      limit 1;
  end if;
  update public.battle_tickets set status = 'playing', claimed_at = now(), team = v_team where id = v_t.id;
  return jsonb_build_object('kind', v_t.kind, 'id', v_t.target, 'region', v_t.region, 'zone', v_t.zone, 'slot', v_t.slot, 'seed', v_t.seed);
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
    v_rows := v_rows || jsonb_build_object(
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

create or replace function public.battle_finish(p_ticket uuid, p_winner text, p_turns integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_t public.battle_tickets;
  v_status text;
  v_rewards jsonb;
  v_growth jsonb;
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_winner is null or p_winner not in ('player', 'foe', 'draw') or p_turns is null or p_turns not between 1 and 200 then
    raise exception 'bad_result' using errcode = 'P0001';
  end if;
  select * into v_t from public.battle_tickets where id = p_ticket and user_id = v_user for update;
  if v_t.id is null then raise exception 'missing' using errcode = 'P0001'; end if;
  if v_t.status in ('won', 'lost', 'draw') then
    select rewards into v_rewards from public.battle_rewards where ticket = v_t.id;
    return jsonb_build_object('status', v_t.status, 'rewards', v_rewards);
  end if;
  if v_t.status <> 'playing' then raise exception 'used' using errcode = 'P0001'; end if;
  -- Guard EVERY outcome (including loss/draw, which now grants 10% EXP): at least 2s floor and 0.4s/turn (allows real x4 Auto, blocks instant farming loops).
  if v_t.claimed_at > now() - make_interval(secs => greatest(2.0, p_turns * 0.4)) then
    raise exception 'too_fast' using errcode = 'P0001';
  end if;
  v_status := case p_winner when 'player' then 'won' when 'foe' then 'lost' else 'draw' end;
  update public.battle_tickets set status = v_status, turns = p_turns, finished_at = now() where id = v_t.id;
  if v_status = 'won' then
    insert into public.battle_defeated (user_id, key, slot, ticket)
    values (v_user, public.battle_key(v_t.kind, v_t.target, v_t.region, v_t.slot), case when v_t.kind = 'pokemon' then v_t.slot end, v_t.id)
    on conflict (user_id, key) do nothing;
    delete from public.battle_defeated where user_id = v_user and slot is not null and slot < public.battle_slot() - 1;
    v_growth := public.battle_grant_growth(v_user, v_t, true);
    v_rewards := public.battle_grant(v_user, v_t) || jsonb_build_object('growth', v_growth);
  else
    v_growth := public.battle_grant_growth(v_user, v_t, false);
    v_rewards := jsonb_build_object('growth', v_growth);
  end if;
  insert into public.battle_rewards (ticket, user_id, rewards) values (v_t.id, v_user, v_rewards)
    on conflict (ticket) do nothing;
  return jsonb_build_object('status', v_status, 'rewards', v_rewards);
end;
$$;

-- 6. minigame_settle: preserve full 6-game logic from 20261123000400_minigame_jigsaw.sql, adding buddy TP (+25/+45/+75 on win)
create or replace function public.minigame_settle(p_round uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_rules jsonb := public.minigame_rules(); v_round public.minigame_rounds; v_ind public.pokemon_individuals;
  v_care public.pokemon_care; v_win boolean; v_d int; v_pairs int; v_bond int := 1; v_base numeric; v_left numeric;
  v_exp int := 0; v_tp int := 0; v_gifts text[] := '{}'; v_cost jsonb := '{"hunger":0,"clean":0,"fun":0}'; v_per jsonb;
  v_needs jsonb := 'null'; v_floor numeric := 25; v_xp int; v_before int; v_after int; v_len int; v_combo numeric := 0; v_receipt jsonb; v_special jsonb;
  v_hunger numeric; v_clean numeric; v_fun numeric; v_flawless boolean;
begin
  select * into v_round from public.minigame_rounds where id = p_round for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if v_round.status <> 'open' then return v_round.receipt; end if;
  v_d := v_round.difficulty; v_len := coalesce((v_round.progress ->> 'best')::int, 0);
  if v_round.game = 'memory' then
    v_pairs := (v_rules -> 'GRID' -> (v_d - 1) ->> 'pairs')::int;
    v_win := p_status = 'won' or (p_status = 'expired' and jsonb_array_length(v_round.progress -> 'matched') = 2 * v_pairs);
  elsif v_round.game = 'candy' then v_win := p_status = 'won'; v_pairs := 0;
  elsif v_round.game = 'tile-safari' then v_win := p_status = 'won' or (p_status = 'expired' and jsonb_array_length(coalesce(v_round.progress -> 'removed', '[]'::jsonb)) = jsonb_array_length(v_round.layout -> 'tiles')); v_pairs := 0;
  elsif v_round.game = 'block-lab' then v_win := p_status = 'won'; v_pairs := 0;
  elsif v_round.game = 'silhouette-atelier' then v_win := coalesce((v_round.progress ->> 'solved')::boolean, false); v_pairs := 0;
  elsif v_round.game = 'lucky-spin' then v_win := coalesce((v_round.progress ->> 'spun')::boolean, false); v_pairs := 0; p_status := 'won';
  else raise exception 'bad_game' using errcode = 'P0001';
  end if;
  if v_round.game = 'tile-safari' and v_win and jsonb_array_length(coalesce(v_round.progress -> 'removed', '[]'::jsonb)) <> jsonb_array_length(v_round.layout -> 'tiles') then raise exception 'not_finished' using errcode = 'P0001'; end if;
  if v_round.game = 'memory' and v_win and jsonb_array_length(v_round.progress -> 'matched') <> 2 * v_pairs then raise exception 'not_finished' using errcode = 'P0001'; end if;
  if v_round.game = 'candy' and v_win then v_pairs := 0; end if;
  if v_round.game = 'silhouette-atelier' and v_win and not coalesce((v_round.progress ->> 'solved')::boolean, false) then raise exception 'not_finished' using errcode = 'P0001'; end if;
  if v_round.game = 'lucky-spin' and v_win and not coalesce((v_round.progress ->> 'spun')::boolean, false) then raise exception 'not_finished' using errcode = 'P0001'; end if;
  if v_round.individual_id is not null then
    select * into v_ind from public.pokemon_individuals where id = v_round.individual_id for update;
    if found then
      select * into v_care from public.pokemon_care where individual_id = v_ind.id for update;
      if not found then v_care.individual_id := v_ind.id; v_care.user_id := v_ind.user_id; v_care.hunger := (public.pokemon_care_rules() ->> 'START')::numeric; v_care.clean := v_care.hunger; v_care.fun := v_care.hunger; v_care.needs_at := v_ind.created_at; v_care.affection := 0; end if;
      v_bond := public.trainer_bond(v_care.affection);
      v_base := (v_rules -> 'BASE_EXP' ->> (v_d - 1))::numeric * (1 + (v_rules ->> 'BOND_STEP')::numeric * (v_bond - 1));
      if v_win and v_round.game in ('memory', 'candy') and v_len >= 2 then v_combo := least((v_rules ->> 'COMBO_MAX')::numeric, (v_rules ->> 'COMBO_STEP')::numeric * (v_len - 1)); end if;
      if v_win then
        v_left := greatest(0, least(
          (v_rules ->> 'DURATION_S')::numeric,
          extract(epoch from v_round.deadline - coalesce((v_round.progress ->> 'doneAt')::timestamptz, now()))
        ));
        v_exp := round(v_base * (1 + (v_rules ->> 'SPEED_MAX')::numeric * v_left / (v_rules ->> 'DURATION_S')::numeric + v_combo))::int;
        -- Only skill mini-games grant TP (lucky-spin is a free prize wheel)
        v_tp := case when v_round.game = 'lucky-spin' then 0 else (array[25, 45, 75])[least(3, greatest(1, v_d))] end;
      else
        v_exp := round((v_rules ->> 'LOSE_EXP_RATIO')::numeric * round(v_base))::int;
        v_tp := 0;
      end if;
      insert into public.pokemon_growth(individual_id, user_id, iv, bonus_exp, training_points)
        values (v_ind.id, v_ind.user_id, public.pokemon_birth_iv(v_ind.potential), v_exp, v_tp)
        on conflict (individual_id) do update
          set bonus_exp = public.pokemon_growth.bonus_exp + excluded.bonus_exp,
              training_points = public.pokemon_growth.training_points + excluded.training_points;
      v_care := public.pokemon_care_now(v_care, now()); v_per := case when v_win then v_rules -> 'COST_WIN' else v_rules -> 'COST_LOSE' end;
      v_hunger := greatest(v_care.hunger - (v_per ->> 'hunger')::numeric * v_d, least(v_care.hunger, v_floor));
      v_clean := greatest(v_care.clean - (v_per ->> 'clean')::numeric * v_d, least(v_care.clean, v_floor));
      v_fun := greatest(v_care.fun - (v_per ->> 'fun')::numeric * v_d, least(v_care.fun, v_floor));
      v_cost := jsonb_build_object('hunger', v_care.hunger - v_hunger, 'clean', v_care.clean - v_clean, 'fun', v_care.fun - v_fun);
      v_needs := jsonb_build_object('hunger', v_hunger, 'clean', v_clean, 'fun', v_fun);
      insert into public.pokemon_care(individual_id, user_id, hunger, clean, fun, needs_at)
        values (v_ind.id, v_ind.user_id, v_hunger, v_clean, v_fun, now())
        on conflict (individual_id) do update set hunger = excluded.hunger, clean = excluded.clean, fun = excluded.fun, needs_at = excluded.needs_at;
    end if;
  end if;
  v_before := coalesce((select public.trainer_level(xp) from public.trainer_profiles where user_id = v_round.user_id), 1);
  if v_round.game = 'lucky-spin' and v_win then
    v_special := coalesce(v_round.progress -> 'rewards', '{}'::jsonb);
    v_gifts := array(select jsonb_array_elements_text(coalesce(v_special -> 'items', '[]'::jsonb)));
    v_xp := (v_special ->> 'xp')::int;
    insert into public.bag(user_id, item_id, count) select v_round.user_id, item, count(*) from unnest(v_gifts) item where item is not null group by item
      on conflict (user_id, item_id) do update set count = public.bag.count + excluded.count;
  elsif v_win then
    v_gifts := public.quiz_chest((v_rules -> 'CHEST' -> (v_d - 1) ->> 'size')::int, (v_rules -> 'CHEST' -> (v_d - 1) ->> 'sure')::int, v_rules -> 'CHEST_SURE_W', v_rules -> 'CHEST_REST_W');
    insert into public.bag(user_id, item_id, count) select v_round.user_id, item, count(*) from unnest(v_gifts) item where item is not null group by item
      on conflict (user_id, item_id) do update set count = public.bag.count + excluded.count;
  end if;
  if v_win then
    insert into public.minigame_players(user_id, game, wins) values (v_round.user_id, v_round.game, 1)
      on conflict (user_id, game) do update set wins = public.minigame_players.wins + 1;
  end if;
  v_xp := case when v_win then (v_rules ->> 'XP_WIN')::int * v_d else (v_rules ->> 'XP_LOSE')::int end;
  perform public.trainer_grant_xp(v_round.user_id, v_xp); perform public.quest_bump(v_round.user_id, 'play', 1);
  if v_win then
    perform public.quest_bump(v_round.user_id, 'win', 1);
    v_flawless := case when v_round.game = 'candy' then (v_round.progress ->> 'movesLeft')::int >= ceil((v_rules -> 'CANDY' ->> 'FLAWLESS_LEFT')::numeric * (v_rules -> 'CANDY' -> 'MOVES' ->> (v_d - 1))::numeric)
      when v_round.game = 'tile-safari' then (v_round.progress ->> 'moves')::int <= ((jsonb_array_length(v_round.layout -> 'tiles') / 2) + 2)
      else (v_round.progress ->> 'flips')::int = 2 * v_pairs end;
    if v_flawless then perform public.quest_bump(v_round.user_id, 'flawless', 1); end if;
  end if;
  select public.trainer_level(xp) into v_after from public.trainer_profiles where user_id = v_round.user_id;
  v_receipt := jsonb_build_object('round', v_round.id, 'status', case when v_win then 'won' else p_status end, 'difficulty', v_d,
    'exp', v_exp, 'tp', v_tp, 'gifts', to_jsonb(v_gifts), 'cost', v_cost, 'xp', v_xp, 'level', v_after, 'levelUp', v_after > v_before,
    'comboLen', v_len, 'combo', v_combo, 'needs', v_needs, 'flips', (v_round.progress ->> 'flips')::int,
    'spinOutcome', v_round.progress -> 'outcome', 'spinRewards', v_special, 'score', (v_round.progress ->> 'score')::int, 'moves', (v_round.progress ->> 'moves')::int);
  update public.minigame_rounds set status = case when v_win then 'won' else p_status end, receipt = v_receipt where id = p_round;
  return v_receipt;
end;
$$;

revoke execute on function
  public.pokemon_train_iv(uuid, uuid, smallint),
  public.pokemon_room_train(uuid, uuid),
  public.battle_grant_growth(uuid, public.battle_tickets, boolean),
  public.minigame_settle(uuid, text)
  from public, anon;
revoke execute on function public.battle_grant_growth(uuid, public.battle_tickets, boolean), public.minigame_settle(uuid, text) from authenticated;
grant execute on function
  public.pokemon_build(uuid),
  public.pokemon_use_item(uuid, uuid, text, smallint),
  public.pokemon_train_iv(uuid, uuid, smallint),
  public.pokemon_room_train(uuid, uuid),
  public.battle_claim(uuid),
  public.battle_finish(uuid, text, integer)
  to authenticated;
