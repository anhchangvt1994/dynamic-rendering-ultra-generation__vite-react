-- Living map rematches, atomic daily quota (first 3 completed rematches/opponent/UTC day at 25%, then 0),
-- and server-pinned ticket roster snapshot (roster_day, roster_seed, roster_version).

alter table public.battle_tickets
  add column if not exists roster_day date,
  add column if not exists roster_seed bigint,
  add column if not exists roster_version integer not null default 1;

create table if not exists public.battle_daily_rematches (
  user_id uuid not null references auth.users on delete cascade,
  opponent_key text not null,
  utc_day date not null,
  completed_count integer not null default 0,
  primary key (user_id, opponent_key, utc_day)
);

alter table public.battle_daily_rematches enable row level security;
revoke all on public.battle_daily_rematches from anon, authenticated;

create or replace function public.battle_issue(p_kind text, p_target text, p_region text, p_zone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_slot bigint := public.battle_slot();
  v_day date := (now() at time zone 'utc')::date;
  v_id uuid;
  v_order jsonb;
  v_pos integer;
  v_rseed bigint;
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_kind is null or p_kind not in ('gym', 'npc', 'pokemon') or p_target is null or p_target !~ '^[a-z0-9-]{1,64}$' then
    raise exception 'bad_target' using errcode = 'P0001';
  end if;
  if p_kind = 'pokemon' and (p_target !~ '^[0-9]{1,4}$' or p_target::integer not between 1 and 1025) then
    raise exception 'bad_target' using errcode = 'P0001';
  end if;
  -- Only wild pokemon in the active 10-minute slot are blocked once caught/beaten; gyms and NPCs allow rematches.
  if p_kind = 'pokemon' and exists (select 1 from public.battle_defeated where user_id = v_user and key = public.battle_key(p_kind, p_target, p_region, v_slot)) then
    raise exception 'defeated' using errcode = 'P0001';
  end if;
  if p_kind = 'gym' and not (public.battle_unlock()->'free' ? p_target) then
    select value into v_order from jsonb_each(public.battle_unlock()->'order') where value ? p_target;
    if v_order is null then raise exception 'bad_target' using errcode = 'P0001'; end if;
    select ordinality - 1 into v_pos from jsonb_array_elements_text(v_order) with ordinality where value = p_target;
    if v_pos > 0 and not exists (select 1 from public.battle_defeated where user_id = v_user and key = 'gym:' || (v_order->>(v_pos - 1))) then
      raise exception 'not_unlocked' using errcode = 'P0001';
    end if;
  end if;
  v_rseed := ('x' || substr(md5(v_day::text || '|' || p_kind || '|' || p_target || '|v1'), 1, 8))::bit(32)::bigint;
  update public.battle_tickets set status = 'expired', finished_at = now() where user_id = v_user and status = 'open';
  insert into public.battle_tickets (user_id, kind, target, region, zone, slot, seed, roster_day, roster_seed, roster_version)
  values (v_user, p_kind, p_target, nullif(p_region, ''), nullif(p_zone, ''), v_slot,
    ('x' || substr(md5(gen_random_uuid()::text), 1, 8))::bit(32)::bigint, v_day, v_rseed, 1)
  returning id into v_id;
  return jsonb_build_object('ticket', v_id);
end;
$$;

create or replace function public.battle_claim(p_ticket uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_t public.battle_tickets;
  v_team uuid[];
  v_active_slot integer;
  v_day date;
  v_rseed bigint;
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into v_t from public.battle_tickets where id = p_ticket and user_id = v_user for update;
  if v_t.id is null then raise exception 'missing' using errcode = 'P0001'; end if;
  if v_t.status <> 'open' then raise exception 'used' using errcode = 'P0001'; end if;
  if v_t.created_at < now() - interval '1 day' then
    update public.battle_tickets set status = 'expired', finished_at = now() where id = v_t.id;
    raise exception 'used' using errcode = 'P0001';
  end if;
  if v_t.kind = 'pokemon' and exists (select 1 from public.battle_defeated where user_id = v_user and key = public.battle_key(v_t.kind, v_t.target, v_t.region, v_t.slot)) then
    raise exception 'defeated' using errcode = 'P0001';
  end if;
  select team, active_team into v_team, v_active_slot from public.trainer_profiles where user_id = v_user;
  if v_team is null or coalesce(array_length(v_team, 1), 0) = 0 then
    select array_remove(members, null) into v_team
      from public.trainer_teams
      where user_id = v_user and slot = coalesce(v_active_slot, 1)
      limit 1;
  end if;
  v_day := coalesce(v_t.roster_day, (v_t.created_at at time zone 'utc')::date);
  v_rseed := coalesce(v_t.roster_seed, ('x' || substr(md5(v_day::text || '|' || v_t.kind || '|' || v_t.target || '|v1'), 1, 8))::bit(32)::bigint);
  update public.battle_tickets
    set status = 'playing', claimed_at = now(), team = v_team, roster_day = v_day, roster_seed = v_rseed
    where id = v_t.id;
  return jsonb_build_object(
    'kind', v_t.kind,
    'id', v_t.target,
    'region', v_t.region,
    'zone', v_t.zone,
    'slot', v_t.slot,
    'seed', v_t.seed,
    'rosterDay', v_day::text,
    'rosterSeed', v_rseed,
    'rosterVersion', coalesce(v_t.roster_version, 1)
  );
end;
$$;

drop function if exists public.battle_grant(uuid, public.battle_tickets);
drop function if exists public.battle_grant_growth(uuid, public.battle_tickets, boolean);

create or replace function public.battle_grant(p_user uuid, p_ticket public.battle_tickets, p_scale numeric default 1, p_first_win boolean default true)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v_rules jsonb := public.battle_reward_rules();
  v_rule jsonb;
  v_gym jsonb;
  v_kind text := p_ticket.kind;
  v_lo integer;
  v_hi integer;
  v_n integer;
  v_w numeric[];
  v_items jsonb := '{}'::jsonb;
  v_shards jsonb := null;
  v_badge text := null;
  v_meta jsonb;
  v_r numeric;
  v_s numeric;
  v_species integer;
  v_titles text[] := '{}'::text[];
  v_raw numeric;
begin
  if p_scale <= 0 then
    return jsonb_build_object('items', '{}'::jsonb, 'shards', null, 'badge', null, 'titles', '[]'::jsonb);
  end if;
  if v_kind = 'gym' then
    select g into v_gym from jsonb_array_elements(public.battle_gyms()) g where g->>'id' = p_ticket.target;
    if v_gym is null then return jsonb_build_object('items', '{}'::jsonb); end if;
    v_kind := v_gym->>'kind';
  end if;
  v_rule := v_rules->v_kind;
  v_lo := (v_rule->'items'->>0)::integer;
  v_hi := (v_rule->'items'->>1)::integer;

  if v_kind = 'pokemon' then
    select metadata into v_meta from public.pokemon_shard_catalog
      where pokemon_id = p_ticket.target::integer order by version desc limit 1;
    v_r := greatest(least((255 - coalesce((v_meta->>'captureRate')::numeric, 255)) / 254, 1), 0,
      case when (v_meta->>'mythical')::boolean then 0.95 when (v_meta->>'legendary')::boolean then 0.9 else 0 end);
    v_s := 0.5 * v_r + 0.5 * coalesce((v_meta->>'powerLevel')::numeric, 0) / 9;
    v_hi := v_lo + round(5 * v_s)::integer;
    select array_agg((1 - v_s) * (v_rule->'weak'->>(i - 1))::numeric + v_s * (v_rule->'strong'->>(i - 1))::numeric order by i)
      into v_w from generate_series(1, 4) i;
    v_raw := (v_lo + floor(random() * (v_hi - v_lo + 1))) * p_scale;
    v_n := floor(v_raw)::integer + case when random() < (v_raw - floor(v_raw)) then 1 else 0 end;
    if v_n > 0 then v_items := public.battle_give_items(p_user, v_n, v_w); end if;
    if random() < (((v_rule->'shard'->>0)::numeric + v_s * ((v_rule->'shard'->>1)::numeric - (v_rule->'shard'->>0)::numeric)) * p_scale) then
      v_shards := public.battle_give_shards(p_user, p_ticket.target::integer, 1);
    end if;
  else
    select array_agg((v_rule->'tiers'->>(i - 1))::numeric order by i) into v_w from generate_series(1, 4) i;
    v_raw := (v_lo + floor(random() * (v_hi - v_lo + 1))) * p_scale;
    v_n := floor(v_raw)::integer + case when random() < (v_raw - floor(v_raw)) then 1 else 0 end;
    if v_n > 0 then v_items := public.battle_give_items(p_user, v_n, v_w); end if;
    if v_rule ? 'shards' and random() < ((v_rule->'shards'->>'chance')::numeric * p_scale) then
      select pokemon_id into v_species from public.pokemon_shard_catalog
        where version = (select max(version) from public.pokemon_shard_catalog)
          and metadata->'types' ? (v_gym->>'type')
          and not (metadata->>'legendary')::boolean and not (metadata->>'mythical')::boolean
        order by random() limit 1;
      v_shards := public.battle_give_shards(p_user, v_species,
        (v_rule->'shards'->'count'->>0)::integer + floor(random() * ((v_rule->'shards'->'count'->>1)::integer - (v_rule->'shards'->'count'->>0)::integer + 1))::integer);
    end if;
    if p_first_win then
      v_badge := v_gym->>'id';
      if v_kind in ('gym', 'kahuna') then
        insert into public.battle_badges (user_id, gym_id, region) values (p_user, v_gym->>'id', v_gym->>'region') on conflict do nothing;
      end if;
    end if;
  end if;
  if p_first_win then
    v_titles := public.battle_award_titles(p_user);
  end if;
  return jsonb_build_object('items', coalesce(v_items, '{}'::jsonb), 'shards', v_shards, 'badge', v_badge, 'titles', to_jsonb(v_titles));
end;
$$;

create or replace function public.battle_grant_growth(p_user uuid, p_ticket public.battle_tickets, p_won boolean, p_scale numeric default 1)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_team_ids uuid[] := p_ticket.team;
  v_id uuid;
  v_ind public.pokemon_individuals;
  v_base public.pokemon_species_base;
  v_c public.pokemon_care;
  v_g public.pokemon_growth;
  v_avg_lv numeric := 0;
  v_count integer := 0;
  v_L integer := 1;
  v_kind text := p_ticket.kind;
  v_gym jsonb;
  v_meta jsonb;
  v_r numeric;
  v_s numeric := 0;
  v_win_exp integer := 0;
  v_win_tp integer := 0;
  v_exp integer := 0;
  v_tp integer := 0;
  v_ev_amt integer := 0;
  v_wild_stat smallint := null;
  v_ev_stat smallint;
  v_ev_added integer;
  v_exp_before integer;
  v_stars integer;
  v_cap integer;
  v_lv_before integer;
  v_lv_after integer;
  v_rows jsonb := '[]'::jsonb;
begin
  if p_scale <= 0 then
    return jsonb_build_object('exp', 0, 'tp', 0, 'team', '[]'::jsonb);
  end if;
  if v_team_ids is null or coalesce(array_length(v_team_ids, 1), 0) = 0 then
    return jsonb_build_object('exp', 0, 'tp', 0, 'team', '[]'::jsonb);
  end if;

  foreach v_id in array v_team_ids[1:6] loop
    if v_id is null then continue; end if;
    select * into v_ind from public.pokemon_individuals where id = v_id and user_id = p_user;
    if not found then continue; end if;
    select * into v_base from public.pokemon_species_base where species = v_ind.pokemon_id;
    if not found then continue; end if;
    select * into v_c from public.pokemon_care where individual_id = v_id;
    select * into v_g from public.pokemon_growth where individual_id = v_id;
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
    v_ev_amt := floor(case
      when v_kind = 'pokemon' then 2 + round(2 * v_s)::integer
      when v_kind in ('gym', 'kahuna') then 6
      when v_kind = 'elite4' then 10
      when v_kind = 'champion' then 15
      else 3 end * p_scale)::integer;
  end if;
  if p_ticket.kind = 'pokemon' then v_wild_stat := public.pokemon_top_stat(p_ticket.target::integer); end if;

  if p_won then
    v_exp := floor(v_win_exp * p_scale)::integer;
    v_tp := floor(v_win_tp * p_scale)::integer;
  else
    v_exp := case when p_scale >= 1 then greatest(1, round(0.10 * v_win_exp)::integer) else floor(round(0.10 * v_win_exp) * p_scale)::integer end;
    v_tp := 0;
  end if;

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

create or replace function public.battle_finish(p_ticket uuid, p_winner text, p_turns integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_t public.battle_tickets;
  v_status text;
  v_key text;
  v_today date := (now() at time zone 'utc')::date;
  v_was_defeated boolean := false;
  v_rematch boolean := false;
  v_ordinal integer := 0;
  v_scale numeric := 1;
  v_rewards jsonb;
  v_growth jsonb;
  v_inserted_key text;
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
  if v_t.claimed_at > now() - make_interval(secs => greatest(2.0, p_turns * 0.4)) then
    raise exception 'too_fast' using errcode = 'P0001';
  end if;

  v_status := case p_winner when 'player' then 'won' when 'foe' then 'lost' else 'draw' end;
  update public.battle_tickets set status = v_status, turns = p_turns, finished_at = now() where id = v_t.id;

  v_key := public.battle_key(v_t.kind, v_t.target, v_t.region, v_t.slot);
  if v_t.kind in ('gym', 'npc') then
    v_was_defeated := exists (select 1 from public.battle_defeated where user_id = v_user and key = v_key);
    if v_was_defeated then
      v_rematch := true;
      insert into public.battle_daily_rematches (user_id, opponent_key, utc_day, completed_count)
      values (v_user, v_key, v_today, 1)
      on conflict (user_id, opponent_key, utc_day)
      do update set completed_count = public.battle_daily_rematches.completed_count + 1
      returning completed_count into v_ordinal;
      v_scale := case when v_ordinal <= 3 then 0.25 else 0 end;
    elsif v_status = 'won' then
      -- Atomic insert guards concurrent first-win tickets: only the thread inserting the row gets full first-win rewards.
      insert into public.battle_defeated (user_id, key, slot, ticket)
      values (v_user, v_key, null, v_t.id)
      on conflict (user_id, key) do nothing
      returning key into v_inserted_key;
      if v_inserted_key is null then
        v_rematch := true;
        insert into public.battle_daily_rematches (user_id, opponent_key, utc_day, completed_count)
        values (v_user, v_key, v_today, 1)
        on conflict (user_id, opponent_key, utc_day)
        do update set completed_count = public.battle_daily_rematches.completed_count + 1
        returning completed_count into v_ordinal;
        v_scale := case when v_ordinal <= 3 then 0.25 else 0 end;
      end if;
    end if;
  elsif v_status = 'won' then
    insert into public.battle_defeated (user_id, key, slot, ticket)
    values (v_user, v_key, v_t.slot, v_t.id)
    on conflict (user_id, key) do nothing;
    delete from public.battle_defeated where user_id = v_user and slot is not null and slot < public.battle_slot() - 1;
  end if;

  if v_status = 'won' then
    v_growth := public.battle_grant_growth(v_user, v_t, true, v_scale);
    v_rewards := public.battle_grant(v_user, v_t, v_scale, not v_rematch)
      || jsonb_build_object('growth', v_growth, 'rematch', v_rematch, 'rewardScale', v_scale, 'rematchOrdinal', v_ordinal);
  else
    v_growth := public.battle_grant_growth(v_user, v_t, false, v_scale);
    v_rewards := jsonb_build_object('growth', v_growth, 'rematch', v_rematch, 'rewardScale', v_scale, 'rematchOrdinal', v_ordinal);
  end if;

  insert into public.battle_rewards (ticket, user_id, rewards) values (v_t.id, v_user, v_rewards)
    on conflict (ticket) do nothing;
  return jsonb_build_object('status', v_status, 'rewards', v_rewards);
end;
$$;

create or replace function public.battle_rematch_counts()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(opponent_key, completed_count), '{}'::jsonb)
  from public.battle_daily_rematches
  where user_id = (select auth.uid()) and utc_day = (now() at time zone 'utc')::date;
$$;

revoke execute on function
  public.battle_grant(uuid, public.battle_tickets, numeric, boolean),
  public.battle_grant_growth(uuid, public.battle_tickets, boolean, numeric)
  from public, anon, authenticated;
grant execute on function public.battle_rematch_counts() to authenticated;
