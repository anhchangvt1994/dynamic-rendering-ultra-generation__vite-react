-- Held (battle) items: a trainer's own stock, one item carried per Pokémon, and a drop on wins.
-- The catalogue and the drop rules are generated from src/pages/BattlePage/heldItems.mjs; heldItemsSql.test.mjs keeps them equal.

create table public.held_items (
  id text primary key,
  tier smallint not null check (tier between 1 and 4),
  type text
);
insert into public.held_items (id, tier) values
  ('leftovers', 1),
  ('sitrusberry', 1),
  ('expertbelt', 1),
  ('lifeorb', 3),
  ('choiceband', 3),
  ('choicespecs', 3),
  ('choicescarf', 3),
  ('assaultvest', 3),
  ('eviolite', 3),
  ('rockyhelmet', 3),
  ('focussash', 4);
insert into public.held_items (id, tier, type) values
  ('charcoal', 2, 'fire'),
  ('mysticwater', 2, 'water'),
  ('magnet', 2, 'electric'),
  ('miracleseed', 2, 'grass'),
  ('nevermeltice', 2, 'ice'),
  ('blackbelt', 2, 'fighting'),
  ('poisonbarb', 2, 'poison'),
  ('softsand', 2, 'ground'),
  ('sharpbeak', 2, 'flying'),
  ('twistedspoon', 2, 'psychic'),
  ('silverpowder', 2, 'bug'),
  ('hardstone', 2, 'rock'),
  ('spelltag', 2, 'ghost'),
  ('dragonfang', 2, 'dragon'),
  ('blackglasses', 2, 'dark'),
  ('metalcoat', 2, 'steel'),
  ('silkscarf', 2, 'normal'),
  ('pixieplate', 2, 'fairy');

create table public.held_bag (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null references public.held_items (id),
  count integer not null check (count > 0),
  primary key (user_id, item_id)
);

alter table public.pokemon_individuals add column held_item text references public.held_items (id);

alter table public.held_items enable row level security;
alter table public.held_bag enable row level security;
create policy "held_items: read" on public.held_items for select to authenticated using (true);
create policy "held_bag: read own" on public.held_bag for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.held_items, public.held_bag from anon, authenticated;
grant select on public.held_items, public.held_bag to authenticated;

create function public.battle_held_rules()
returns jsonb language sql immutable set search_path = '' as $fn$
  select $held${"gym":{"chance":0.35,"tiers":[40,35,20,5]},"kahuna":{"chance":0.35,"tiers":[40,35,20,5]},"elite4":{"chance":0.6,"tiers":[20,30,30,20]},"champion":{"chance":0.9,"tiers":[10,20,35,35]},"pokemon":{"chance":0.05,"tiers":[60,30,10,0]},"npc":{"chance":0.05,"tiers":[60,30,10,0]}}$held$::jsonb;
$fn$;

-- One win may drop one held item: the chance and tier weights come from battle_held_rules() for the opponent's rank,
-- the chance is scaled by the reward scale (rematches), and a leader of a type with a boosting item drops it half of the time.
create function public.battle_give_held(p_user uuid, p_kind text, p_target text, p_scale numeric)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v_rules jsonb := public.battle_held_rules();
  v_kind text := p_kind;
  v_type text;
  v_gym jsonb;
  v_rule jsonb;
  v_item text;
  v_tier integer;
begin
  if p_scale is null or p_scale <= 0 then return '{}'::jsonb; end if;
  if p_kind = 'gym' then
    select g into v_gym from jsonb_array_elements(public.battle_gyms()) g where g->>'id' = p_target;
    if v_gym is null then return '{}'::jsonb; end if;
    v_kind := v_gym->>'kind';
    v_type := v_gym->>'type';
  end if;
  v_rule := v_rules->v_kind;
  if v_rule is null or random() >= (v_rule->>'chance')::numeric * p_scale then return '{}'::jsonb; end if;
  if v_type is not null and random() < 0.5 then
    select id into v_item from public.held_items where type = v_type limit 1;
  end if;
  if v_item is null then
    -- one tier draw per drop: battle_pick_tier is volatile, so it is called here, not inside the query below (that would roll once per candidate row)
    v_tier := public.battle_pick_tier(array(select (v_rule->'tiers'->>(i - 1))::numeric from generate_series(1, 4) i order by i));
    select id into v_item from public.held_items where tier = v_tier order by random() limit 1;
  end if;
  if v_item is null then return '{}'::jsonb; end if;
  insert into public.held_bag (user_id, item_id, count) values (p_user, v_item, 1)
    on conflict (user_id, item_id) do update set count = public.held_bag.count + 1;
  return jsonb_build_object(v_item, 1);
end;
$$;

-- Gives one Pokémon an item (or none). The item comes from the stock, or is moved from another Pokémon of the same
-- trainer when the stock is empty; the item it carried goes back to the stock. One lock per trainer serialises every
-- hold call, so two tabs can never duplicate a copy.
create function public.pokemon_hold_item(p_individual uuid, p_item text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_cur text;
  v_have integer;
  v_from uuid;
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 7));
  select held_item into v_cur from public.pokemon_individuals where id = p_individual and user_id = v_user for update;
  if not found then raise exception 'not_owner' using errcode = 'P0001'; end if;
  if p_item is not null and not exists (select 1 from public.held_items where id = p_item) then
    raise exception 'unknown_item' using errcode = 'P0001';
  end if;
  if p_item is not distinct from v_cur then
    return jsonb_build_object('individual', p_individual, 'item', v_cur, 'returned', null, 'movedFrom', null);
  end if;
  if p_item is not null then
    select count into v_have from public.held_bag where user_id = v_user and item_id = p_item for update;
    if coalesce(v_have, 0) >= 1 then
      if v_have = 1 then
        delete from public.held_bag where user_id = v_user and item_id = p_item;
      else
        update public.held_bag set count = count - 1 where user_id = v_user and item_id = p_item;
      end if;
    else
      select id into v_from from public.pokemon_individuals
        where user_id = v_user and held_item = p_item and id <> p_individual limit 1 for update;
      if v_from is null then raise exception 'no_item' using errcode = 'P0001'; end if;
      update public.pokemon_individuals set held_item = null where id = v_from;
    end if;
  end if;
  if v_cur is not null then
    insert into public.held_bag (user_id, item_id, count) values (v_user, v_cur, 1)
      on conflict (user_id, item_id) do update set count = public.held_bag.count + 1;
  end if;
  update public.pokemon_individuals set held_item = p_item where id = p_individual;
  return jsonb_build_object('individual', p_individual, 'item', p_item, 'returned', v_cur, 'movedFrom', v_from);
end;
$$;

-- battle_finish: the definition of 20261128000000_living_map_rematches.sql plus one scaled held drop on wins.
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
      || jsonb_build_object('growth', v_growth, 'rematch', v_rematch, 'rewardScale', v_scale, 'rematchOrdinal', v_ordinal)
      || jsonb_build_object('held', public.battle_give_held(v_user, v_t.kind, v_t.target, v_scale));
  else
    v_growth := public.battle_grant_growth(v_user, v_t, false, v_scale);
    v_rewards := jsonb_build_object('growth', v_growth, 'rematch', v_rematch, 'rewardScale', v_scale, 'rematchOrdinal', v_ordinal);
  end if;

  insert into public.battle_rewards (ticket, user_id, rewards) values (v_t.id, v_user, v_rewards)
    on conflict (ticket) do nothing;
  return jsonb_build_object('status', v_status, 'rewards', v_rewards);
end;
$$;

revoke execute on function public.battle_held_rules(), public.battle_give_held(uuid, text, text, numeric)
  from public, anon, authenticated;
revoke execute on function public.pokemon_hold_item(uuid, text) from public, anon;
grant execute on function public.pokemon_hold_item(uuid, text) to authenticated;
