-- Integration tests for 20261125000400_pokemon_iv_training_and_battle_exp.sql (runs inside rollback transaction).
begin;

do $$
declare
  v_uid uuid := gen_random_uuid();
  v_ind uuid := gen_random_uuid();
  v_op uuid;
  v_res jsonb;
  v_res2 jsonb;
  v_ticket uuid;
  v_ticket_lose uuid;
  v_round uuid;
  v_exp_win int;
  v_exp_lose int;
  v_bag_cnt int;
begin
  insert into auth.users (id, email) values (v_uid, 'iv-test-' || v_uid || '@example.com');
  perform set_config('request.jwt.claim.sub', v_uid::text, true);

  insert into public.pokemon_individuals (id, user_id, pokemon_id, personality, appearance, potential)
    values (v_ind, v_uid, 6, 3, '{"v":3,"palette":"origin","shift":[[0,0,0],[0,0,0],[0,0,0]]}'::jsonb, '{"stars":3}'::jsonb);
  insert into public.trainer_profiles (user_id, team, active_team)
    values (v_uid, array[v_ind]::uuid[], 1);
  insert into public.pokemon_growth (individual_id, user_id, iv, bonus_exp, training_points)
    values (v_ind, v_uid, array[19, 30, 31, 20, 26, 15]::smallint[], 0, 700);
  insert into public.bag (user_id, item_id, count) values
    (v_uid, 'hp-up', 2), (v_uid, 'protein', 2), (v_uid, 'iron', 1);

  -- 1. Vitamins: hp-up at 19 -> 21 (+2), protein at 30 -> 31 (+1), iron at 31 -> iv_maxed without losing item; item_uses stays 0
  v_op := gen_random_uuid();
  v_res := public.pokemon_use_item(v_op, v_ind, 'hp-up', null);
  if (v_res->'iv'->>0)::int <> 21 then raise exception 'hp-up expected 21 got %', v_res->'iv'->>0; end if;
  if (v_res->>'itemUses')::int <> 0 then raise exception 'vitamin should not bump itemUses'; end if;
  -- Idempotent replay
  v_res2 := public.pokemon_use_item(v_op, v_ind, 'hp-up', null);
  if v_res2 <> v_res then raise exception 'vitamin replay mismatch'; end if;
  select count into v_bag_cnt from public.bag where user_id = v_uid and item_id = 'hp-up';
  if v_bag_cnt <> 1 then raise exception 'hp-up bag count expected 1 got %', v_bag_cnt; end if;

  v_res := public.pokemon_use_item(gen_random_uuid(), v_ind, 'protein', null);
  if (v_res->'iv'->>1)::int <> 31 then raise exception 'protein expected 31 got %', v_res->'iv'->>1; end if;

  begin
    perform public.pokemon_use_item(gen_random_uuid(), v_ind, 'iron', null);
    raise exception 'iron at 31 should have failed';
  exception when others then
    if sqlerrm <> 'iv_maxed' then raise; end if;
  end;
  select count into v_bag_cnt from public.bag where user_id = v_uid and item_id = 'iron';
  if v_bag_cnt <> 1 then raise exception 'iron should not be consumed on iv_maxed'; end if;

  -- 2. pokemon_train_iv: stat 5 (15 -> 16 costs 100 TP -> 600 left), stat 3 (20 -> 21 costs 200 TP -> 400 left), stat 4 (26 -> 27 costs 350 TP -> 50 left), then not_enough_tp
  v_op := gen_random_uuid();
  v_res := public.pokemon_train_iv(v_op, v_ind, 5::smallint);
  if (v_res->'iv'->>5)::int <> 16 or (v_res->>'trainingPoints')::int <> 600 then raise exception 'tier 100 failed: %', v_res; end if;
  if public.pokemon_train_iv(v_op, v_ind, 5::smallint) <> v_res then raise exception 'train_iv replay failed'; end if;

  v_res := public.pokemon_train_iv(gen_random_uuid(), v_ind, 3::smallint);
  if (v_res->'iv'->>3)::int <> 21 or (v_res->>'trainingPoints')::int <> 400 then raise exception 'tier 200 failed: %', v_res; end if;

  v_res := public.pokemon_train_iv(gen_random_uuid(), v_ind, 4::smallint);
  if (v_res->'iv'->>4)::int <> 27 or (v_res->>'trainingPoints')::int <> 50 then raise exception 'tier 350 failed: %', v_res; end if;

  begin
    perform public.pokemon_train_iv(gen_random_uuid(), v_ind, 5::smallint);
    raise exception 'expected not_enough_tp';
  exception when others then
    if sqlerrm <> 'not_enough_tp' then raise; end if;
  end;

  -- 3. pokemon_room_train: hungry check, 3/day cap, needs deduction floored at 25, +40 TP +15 EXP
  insert into public.pokemon_care (individual_id, user_id, hunger, clean, fun, needs_at)
    values (v_ind, v_uid, 35, 80, 80, now());
  begin
    perform public.pokemon_room_train(gen_random_uuid(), v_ind);
    raise exception 'expected too_hungry';
  exception when others then
    if sqlerrm <> 'too_hungry' then raise; end if;
  end;

  update public.pokemon_care set hunger = 100, clean = 100, fun = 100, needs_at = now() where individual_id = v_ind;
  v_res := public.pokemon_room_train(gen_random_uuid(), v_ind);
  if (v_res->'build'->>'trainingPoints')::int <> 90 or (v_res->'build'->>'trainedToday')::int <> 1 then
    raise exception 'room_train 1 failed: %', v_res;
  end if;
  if coalesce((v_res->'care'->'needs'->>'hunger')::numeric, -1) <> 78 then
    raise exception 'room_train hunger expected 78 got %', v_res->'care'->'needs'->>'hunger';
  end if;

  update public.pokemon_care set hunger = 100, clean = 100, fun = 100, needs_at = now() where individual_id = v_ind;
  perform public.pokemon_room_train(gen_random_uuid(), v_ind);
  update public.pokemon_care set hunger = 45, clean = 40, fun = 36, needs_at = now() where individual_id = v_ind;
  v_res := public.pokemon_room_train(gen_random_uuid(), v_ind);
  if coalesce((v_res->'care'->'needs'->>'hunger')::numeric, -1) <> 25
    or coalesce((v_res->'care'->'needs'->>'clean')::numeric, -1) <> 25
    or coalesce((v_res->'care'->'needs'->>'fun')::numeric, -1) <> 25 then
    raise exception 'room_train floor 25 violated: %', v_res->'care';
  end if;
  update public.pokemon_care set hunger = 100, clean = 100, fun = 100, needs_at = now() where individual_id = v_ind;
  begin
    perform public.pokemon_room_train(gen_random_uuid(), v_ind);
    raise exception 'expected train_daily_limit';
  exception when others then
    if sqlerrm <> 'train_daily_limit' then raise; end if;
  end;

  -- 4. battle_claim snapshots team; instant loss is rejected (too_fast); switching team mid-battle does not redirect EXP
  v_ticket := gen_random_uuid();
  insert into public.battle_tickets (id, user_id, kind, target, region, slot, seed, status)
    values (v_ticket, v_uid, 'npc', 'npc-test', 'kanto', public.battle_slot(), 123, 'open');
  perform public.battle_claim(v_ticket);
  -- Instant loss (< 2s) must fail with too_fast
  begin
    perform public.battle_finish(v_ticket, 'foe', 1);
    raise exception 'instant loss should have failed with too_fast';
  exception when others then
    if sqlerrm <> 'too_fast' then raise; end if;
  end;
  -- Clear trainer_profiles.team mid-battle: EXP must still go to the snapshotted team from battle_claim
  update public.trainer_profiles set team = '{}'::uuid[] where user_id = v_uid;
  update public.battle_tickets set claimed_at = now() - interval '20 seconds' where id = v_ticket;
  v_res := public.battle_finish(v_ticket, 'player', 4);
  v_exp_win := (v_res->'rewards'->'growth'->>'exp')::int;
  if v_exp_win < 5 or v_exp_win > 25 or (v_res->'rewards'->'growth'->>'tp')::int <> 30 or jsonb_array_length(v_res->'rewards'->'growth'->'team') <> 1 then
    raise exception 'battle win growth wrong: %', v_res->'rewards'->'growth';
  end if;
  -- Idempotent replay must return identical rewards without double-granting
  v_res2 := public.battle_finish(v_ticket, 'player', 4);
  if v_res2 <> v_res then raise exception 'battle_finish replay mismatch'; end if;

  -- Restore team at Lv 50 (500 EXP for medium-slow) -> NPC win ~6 EXP, loss 10% = 1 EXP (no massive level jump!)
  update public.trainer_profiles set team = array[v_ind]::uuid[] where user_id = v_uid;
  update public.pokemon_growth set bonus_exp = 500 where individual_id = v_ind;
  v_ticket_lose := gen_random_uuid();
  insert into public.battle_tickets (id, user_id, kind, target, region, slot, seed, status)
    values (v_ticket_lose, v_uid, 'npc', 'npc-test-2', 'kanto', public.battle_slot(), 124, 'open');
  perform public.battle_claim(v_ticket_lose);
  update public.battle_tickets set claimed_at = now() - interval '20 seconds' where id = v_ticket_lose;
  v_res := public.battle_finish(v_ticket_lose, 'foe', 3);
  v_exp_lose := (v_res->'rewards'->'growth'->>'exp')::int;
  if v_exp_lose <> 1 or (v_res->'rewards'->'growth'->>'tp')::int <> 0 then
    raise exception 'battle lose growth wrong: % (expected 1 exp, 0 tp)', v_res->'rewards'->'growth';
  end if;

  -- 5. minigame_settle: skill game win grants +45 TP, loss grants 0 TP, lucky-spin grants 0 TP
  v_round := gen_random_uuid();
  insert into public.minigame_rounds (id, user_id, game, difficulty, seed, individual_id, status, deadline, layout, progress)
    values (v_round, v_uid, 'block-lab', 2, 1, v_ind, 'open', now() + interval '60 seconds', '{}'::jsonb, '{}'::jsonb);
  v_res := public.minigame_settle(v_round, 'won');
  if (v_res->>'tp')::int <> 45 then raise exception 'minigame win tp expected 45 got %', v_res->>'tp'; end if;

  v_round := gen_random_uuid();
  insert into public.minigame_rounds (id, user_id, game, difficulty, seed, individual_id, status, deadline, layout, progress)
    values (v_round, v_uid, 'block-lab', 2, 2, v_ind, 'open', now() + interval '60 seconds', '{}'::jsonb, '{}'::jsonb);
  v_res := public.minigame_settle(v_round, 'lost');
  if (v_res->>'tp')::int <> 0 then raise exception 'minigame lose tp expected 0 got %', v_res->>'tp'; end if;

  v_round := gen_random_uuid();
  insert into public.minigame_rounds (id, user_id, game, difficulty, seed, individual_id, status, deadline, layout, progress)
    values (v_round, v_uid, 'lucky-spin', 3, 3, v_ind, 'open', now() + interval '60 seconds', '{}'::jsonb, '{"spun":true,"rewards":{"items":[],"xp":5}}'::jsonb);
  v_res := public.minigame_settle(v_round, 'won');
  if (v_res->>'tp')::int <> 0 then raise exception 'lucky-spin should grant 0 tp got %', v_res->>'tp'; end if;
end $$;

select 'IV_TRAINING_SQL_OK';
rollback;
