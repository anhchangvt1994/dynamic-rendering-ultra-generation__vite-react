-- ROLLBACK for supabase/migrations/20261213000000_held_items.sql and 20261213000100_held_item_confirmed_donor.sql.
-- NOT a migration: it lives outside supabase/migrations so no tool applies it by accident. Run it by hand, once, inside a window where
-- nobody is equipping items. DESTRUCTIVE: every worn held item and every held_bag row is deleted (players lose them);
-- battle_rewards rows keep their stored "held" key, which old clients ignore. Take a backup first (see docs/release/held-items-release.md).
begin;

-- 1. battle_finish back to the 20261128000000_living_map_rematches.sql definition (no held drop on wins)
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

-- 2. the held-item functions
drop function if exists public.pokemon_hold_item(uuid, text, uuid);
drop function if exists public.pokemon_hold_item(uuid, text);
drop function if exists public.battle_give_held(uuid, text, text, numeric);
drop function if exists public.battle_held_rules();

-- 3. the data: worn items first (a foreign key), then the stock and the catalogue
alter table public.pokemon_individuals drop column if exists held_item;
drop table if exists public.held_bag;
drop table if exists public.held_items;

commit;
