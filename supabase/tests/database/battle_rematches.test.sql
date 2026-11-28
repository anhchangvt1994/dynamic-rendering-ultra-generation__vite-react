begin;
do $$
declare
  v_uid uuid := gen_random_uuid();
  v_ind uuid := gen_random_uuid();
  v_t1 uuid; v_t2 uuid; v_t3 uuid; v_t4 uuid; v_t5 uuid; v_t6 uuid;
  v_claim jsonb;
  v_r1 jsonb; v_r2 jsonb; v_r3 jsonb; v_r4 jsonb; v_r5 jsonb; v_r6 jsonb;
  v_full_exp int; v_full_tp int; v_full_ev int;
  v_rematch_exp int; v_rematch_tp int; v_rematch_ev int;
begin
  insert into auth.users (id, email) values (v_uid, 'rematch-' || v_uid || '@example.com');
  perform set_config('request.jwt.claim.sub', v_uid::text, true);
  insert into public.pokemon_individuals (id, user_id, pokemon_id, personality, appearance, potential)
    values (v_ind, v_uid, 6, 3, '{"v":3,"palette":"origin","shift":[[0,0,0],[0,0,0],[0,0,0]]}'::jsonb, '{"stars":3}'::jsonb);
  insert into public.trainer_profiles (user_id, team, active_team) values (v_uid, array[v_ind]::uuid[], 1);

  -- Ladder rule still blocks Misty before Brock
  begin
    perform public.battle_issue('gym', 'kanto-misty', 'kanto', null);
    raise exception 'misty should be locked before brock';
  exception when others then
    if sqlerrm <> 'not_unlocked' then raise; end if;
  end;

  -- First win against Brock: full rewards + badge + roster snapshot fields
  v_t1 := (public.battle_issue('gym', 'kanto-brock', 'kanto', null) ->> 'ticket')::uuid;
  v_claim := public.battle_claim(v_t1);
  if not (v_claim ? 'rosterDay' and v_claim ? 'rosterSeed' and (v_claim ->> 'rosterVersion')::int = 1) then
    raise exception 'claim missing roster snapshot fields: %', v_claim;
  end if;
  update public.battle_tickets set claimed_at = now() - interval '10 seconds' where id = v_t1;
  v_r1 := public.battle_finish(v_t1, 'player', 4);
  if (v_r1 -> 'rewards' ->> 'rematch')::boolean <> false or (v_r1 -> 'rewards' ->> 'rewardScale')::numeric <> 1 then
    raise exception 'first win must be full reward scale 1: %', v_r1;
  end if;
  if (v_r1 -> 'rewards' ->> 'badge') <> 'kanto-brock' then raise exception 'expected badge on first win'; end if;
  v_full_exp := (v_r1 -> 'rewards' -> 'growth' ->> 'exp')::int;
  v_full_tp := (v_r1 -> 'rewards' -> 'growth' ->> 'tp')::int;
  v_full_ev := (v_r1 -> 'rewards' -> 'growth' -> 'team' -> 0 ->> 'ev')::int;

  -- Replay same first ticket: identical result and must not consume rematch quota
  if public.battle_finish(v_t1, 'player', 4) <> v_r1 then raise exception 'replay mismatch'; end if;

  -- Rematch #1 (win): allowed, no duplicate badge/title, 25% rewards
  v_t2 := (public.battle_issue('gym', 'kanto-brock', 'kanto', null) ->> 'ticket')::uuid;
  perform public.battle_claim(v_t2);
  update public.battle_tickets set claimed_at = now() - interval '10 seconds' where id = v_t2;
  v_r2 := public.battle_finish(v_t2, 'player', 4);
  if (v_r2 -> 'rewards' ->> 'rematch')::boolean <> true
     or (v_r2 -> 'rewards' ->> 'rewardScale')::numeric <> 0.25
     or (v_r2 -> 'rewards' ->> 'rematchOrdinal')::int <> 1
     or (v_r2 -> 'rewards' ->> 'badge') is not null
     or jsonb_array_length(coalesce(v_r2 -> 'rewards' -> 'titles', '[]'::jsonb)) <> 0 then
    raise exception 'rematch #1 bad metadata/badges: %', v_r2;
  end if;
  v_rematch_exp := (v_r2 -> 'rewards' -> 'growth' ->> 'exp')::int;
  v_rematch_tp := (v_r2 -> 'rewards' -> 'growth' ->> 'tp')::int;
  v_rematch_ev := (v_r2 -> 'rewards' -> 'growth' -> 'team' -> 0 ->> 'ev')::int;
  if v_rematch_exp <> floor(v_full_exp * 0.25)::int or v_rematch_tp <> floor(v_full_tp * 0.25)::int or v_rematch_ev <> floor(v_full_ev * 0.25)::int then
    raise exception 'rematch #1 growth not floored 25 pct: full=%,%,% rematch=%,%,%', v_full_exp, v_full_tp, v_full_ev, v_rematch_exp, v_rematch_tp, v_rematch_ev;
  end if;

  -- Rematch #2 (loss): consumes ordinal 2, loss growth scaled by 0.25 (floor, not min 1)
  v_t3 := (public.battle_issue('gym', 'kanto-brock', 'kanto', null) ->> 'ticket')::uuid;
  perform public.battle_claim(v_t3);
  update public.battle_tickets set claimed_at = now() - interval '10 seconds' where id = v_t3;
  v_r3 := public.battle_finish(v_t3, 'foe', 4);
  if (v_r3 -> 'rewards' ->> 'rematchOrdinal')::int <> 2 or (v_r3 -> 'rewards' -> 'growth' ->> 'tp')::int <> 0 then
    raise exception 'rematch #2 loss unexpected: %', v_r3;
  end if;

  -- Unused ticket does NOT consume ordinal 3
  v_t4 := (public.battle_issue('gym', 'kanto-brock', 'kanto', null) ->> 'ticket')::uuid;

  -- Rematch #3 (win): consumes ordinal 3 at 0.25
  v_t5 := (public.battle_issue('gym', 'kanto-brock', 'kanto', null) ->> 'ticket')::uuid;
  perform public.battle_claim(v_t5);
  update public.battle_tickets set claimed_at = now() - interval '10 seconds' where id = v_t5;
  v_r5 := public.battle_finish(v_t5, 'player', 4);
  if (v_r5 -> 'rewards' ->> 'rematchOrdinal')::int <> 3 or (v_r5 -> 'rewards' ->> 'rewardScale')::numeric <> 0.25 then
    raise exception 'rematch #3 should be ordinal 3 at 0.25: %', v_r5;
  end if;

  -- Rematch #4 (win): ordinal 4 -> practice mode, 0 scale, 0 growth/items/shards
  v_t6 := (public.battle_issue('gym', 'kanto-brock', 'kanto', null) ->> 'ticket')::uuid;
  perform public.battle_claim(v_t6);
  update public.battle_tickets set claimed_at = now() - interval '10 seconds' where id = v_t6;
  v_r6 := public.battle_finish(v_t6, 'player', 4);
  if (v_r6 -> 'rewards' ->> 'rematchOrdinal')::int <> 4
     or (v_r6 -> 'rewards' ->> 'rewardScale')::numeric <> 0
     or (v_r6 -> 'rewards' -> 'growth' ->> 'exp')::int <> 0
     or (v_r6 -> 'rewards' -> 'growth' ->> 'tp')::int <> 0
     or (v_r6 -> 'rewards' -> 'items') <> '{}'::jsonb
     or (v_r6 -> 'rewards' ->> 'shards') is not null then
    raise exception 'rematch #4 must pay zero: %', v_r6;
  end if;

  -- UTC day boundary: yesterday's 4 rematches do not block today's 25% rematch quota
  update public.battle_daily_rematches set utc_day = ((now() at time zone 'utc')::date - 1) where user_id = v_uid and opponent_key = 'gym:kanto-brock';
  v_t2 := (public.battle_issue('gym', 'kanto-brock', 'kanto', null) ->> 'ticket')::uuid;
  perform public.battle_claim(v_t2);
  update public.battle_tickets set claimed_at = now() - interval '10 seconds' where id = v_t2;
  v_r2 := public.battle_finish(v_t2, 'player', 4);
  if (v_r2 -> 'rewards' ->> 'rematchOrdinal')::int <> 1 or (v_r2 -> 'rewards' ->> 'rewardScale')::numeric <> 0.25 then
    raise exception 'new UTC day should reset rematch ordinal to 1: %', v_r2;
  end if;

  -- Concurrent/duplicate first-win protection on an NPC: second settled win cannot claim first-win status or full rewards
  v_t1 := (public.battle_issue('npc', 'kanto-npc-1', 'kanto', 'grass') ->> 'ticket')::uuid;
  perform public.battle_claim(v_t1);
  v_t2 := (public.battle_issue('npc', 'kanto-npc-1', 'kanto', 'grass') ->> 'ticket')::uuid;
  perform public.battle_claim(v_t2);
  update public.battle_tickets set claimed_at = now() - interval '10 seconds' where id in (v_t1, v_t2);
  v_r1 := public.battle_finish(v_t1, 'player', 4);
  v_r2 := public.battle_finish(v_t2, 'player', 4);
  if (v_r1 -> 'rewards' ->> 'rematch')::boolean <> false or (v_r2 -> 'rewards' ->> 'rematch')::boolean <> true or (v_r2 -> 'rewards' ->> 'rematchOrdinal')::int <> 1 then
    raise exception 'second simultaneous win on same NPC must settle as rematch ordinal 1: r1=% r2=%', v_r1, v_r2;
  end if;

  -- Replaying ticket #6 still returns exact stored v_r6
  if public.battle_finish(v_t6, 'player', 4) <> v_r6 then raise exception 'rematch #4 replay mismatch'; end if;

  -- Wild pokemon in same slot remains defeated (one-time per 10-min slot)
  v_t1 := (public.battle_issue('pokemon', '19', 'kanto', 'grass') ->> 'ticket')::uuid;
  perform public.battle_claim(v_t1);
  update public.battle_tickets set claimed_at = now() - interval '10 seconds' where id = v_t1;
  perform public.battle_finish(v_t1, 'player', 3);
  begin
    perform public.battle_issue('pokemon', '19', 'kanto', 'grass');
    raise exception 'defeated wild pokemon in same slot must still be blocked';
  exception when others then
    if sqlerrm <> 'defeated' then raise; end if;
  end;
end $$;
rollback;
