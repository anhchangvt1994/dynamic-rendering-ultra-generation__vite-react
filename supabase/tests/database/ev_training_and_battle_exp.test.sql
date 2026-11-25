-- Integration tests for EV training (20261126000000) + battle EXP/TP (20261125000400), inside a rollback transaction.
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
  v_ev int[];
begin
  insert into auth.users (id, email) values (v_uid, 'iv-test-' || v_uid || '@example.com');
  perform set_config('request.jwt.claim.sub', v_uid::text, true);

  insert into public.pokemon_individuals (id, user_id, pokemon_id, personality, appearance, potential)
    values (v_ind, v_uid, 6, 3, '{"v":3,"palette":"origin","shift":[[0,0,0],[0,0,0],[0,0,0]]}'::jsonb, '{"stars":3}'::jsonb);
  insert into public.trainer_profiles (user_id, team, active_team)
    values (v_uid, array[v_ind]::uuid[], 1);
  insert into public.pokemon_growth (individual_id, user_id, iv, bonus_exp, training_points)
    values (v_ind, v_uid, array[19, 30, 31, 20, 26, 15]::smallint[], 0, 700);
  if to_regprocedure('public.pokemon_train_iv(uuid,uuid,smallint)') is not null then raise exception 'pokemon_train_iv must be dropped'; end if;
  insert into public.bag (user_id, item_id, count) values
    (v_uid, 'hp-up', 2), (v_uid, 'protein', 2), (v_uid, 'iron', 1);

  -- 1. Vitamins: +10 EV to their stat, item_uses unchanged, IV untouched, replay idempotent; full stat -> ev_maxed without losing the item
  v_op := gen_random_uuid();
  v_res := public.pokemon_use_item(v_op, v_ind, 'hp-up', null);
  if (v_res->'ev'->>0)::int <> 10 then raise exception 'hp-up expected 10 EV got %', v_res->'ev'; end if;
  if (v_res->'iv'->>0)::int <> 19 then raise exception 'vitamin must not touch IV: %', v_res->'iv'; end if;
  if (v_res->>'itemUses')::int <> 0 then raise exception 'vitamin should not bump itemUses'; end if;
  if public.pokemon_use_item(v_op, v_ind, 'hp-up', null) <> v_res then raise exception 'vitamin replay mismatch'; end if;
  select count into v_bag_cnt from public.bag where user_id = v_uid and item_id = 'hp-up';
  if v_bag_cnt <> 1 then raise exception 'hp-up bag count expected 1 got %', v_bag_cnt; end if;

  update public.pokemon_growth set ev_bonus = array[10, 0, 252, 0, 0, 0]::smallint[] where individual_id = v_ind;
  begin
    perform public.pokemon_use_item(gen_random_uuid(), v_ind, 'iron', null);
    raise exception 'iron at 252 EV should have failed';
  exception when others then
    if sqlerrm <> 'ev_maxed' then raise; end if;
  end;
  select count into v_bag_cnt from public.bag where user_id = v_uid and item_id = 'iron';
  if v_bag_cnt <> 1 then raise exception 'iron should not be consumed on ev_maxed'; end if;

  -- 2. pokemon_train_ev: 20 TP -> +4 EV; total 510 cap grants only what fits; not_enough_tp; ev_maxed keeps TP
  v_op := gen_random_uuid();
  v_res := public.pokemon_train_ev(v_op, v_ind, 5::smallint);
  if (v_res->'ev'->>5)::int <> 4 or (v_res->>'trainingPoints')::int <> 680 then raise exception 'train_ev failed: %', v_res; end if;
  if public.pokemon_train_ev(v_op, v_ind, 5::smallint) <> v_res then raise exception 'train_ev replay failed'; end if;

  update public.pokemon_growth set ev_bonus = array[252, 252, 5, 0, 0, 0]::smallint[] where individual_id = v_ind;
  v_res := public.pokemon_train_ev(gen_random_uuid(), v_ind, 3::smallint);
  if (v_res->'ev'->>3)::int <> 1 or (v_res->>'trainingPoints')::int <> 660 then raise exception 'total-cap grant failed: %', v_res; end if;
  begin
    perform public.pokemon_train_ev(gen_random_uuid(), v_ind, 4::smallint);
    raise exception 'expected ev_maxed at 510 total';
  exception when others then
    if sqlerrm <> 'ev_maxed' then raise; end if;
  end;
  if (select training_points from public.pokemon_growth where individual_id = v_ind) <> 660 then raise exception 'ev_maxed must not spend TP'; end if;

  update public.pokemon_growth set ev_bonus = array[0, 0, 0, 0, 0, 0]::smallint[], training_points = 10 where individual_id = v_ind;
  begin
    perform public.pokemon_train_ev(gen_random_uuid(), v_ind, 0::smallint);
    raise exception 'expected not_enough_tp';
  exception when others then
    if sqlerrm <> 'not_enough_tp' then raise; end if;
  end;
  update public.pokemon_growth set training_points = 50 where individual_id = v_ind;

  -- 2b. Feeding (care stats) never lowers trained EV nor exceeds 252 / 510
  update public.pokemon_growth set ev_bonus = array[200, 0, 0, 0, 0, 0]::smallint[] where individual_id = v_ind;
  insert into public.pokemon_care (individual_id, user_id, hunger, clean, fun, needs_at, friendship, power, beauty, wisdom, happiness, agility)
    values (v_ind, v_uid, 100, 100, 100, now(), 999, 999, 999, 999, 999, 999);
  v_res := public.pokemon_build(v_ind);
  select array_agg(x::int) into v_ev from jsonb_array_elements_text(v_res->'ev') x;
  if v_ev[1] < 200 then raise exception 'trained EV was lowered: %', v_ev; end if;
  if (select max(x) from unnest(v_ev) x) > 252 or (select sum(x) from unnest(v_ev) x) > 510 then raise exception 'EV caps violated: %', v_ev; end if;
  -- 2c. Care EV above (252 - trained) on a stat must not eat the 510 budget: shown total 504 -> +4 still fits
  update public.pokemon_care set friendship = 999, power = 0, beauty = 0, wisdom = 0, happiness = 0, agility = 0 where individual_id = v_ind;
  update public.pokemon_growth set ev_bonus = array[100, 252, 0, 0, 0, 0]::smallint[], training_points = 50 where individual_id = v_ind;
  v_res := public.pokemon_train_ev(gen_random_uuid(), v_ind, 2::smallint);
  if (v_res->'ev'->>2)::int <> 4 then raise exception 'care overflow wasted EV budget: %', v_res->'ev'; end if;
  delete from public.pokemon_care where individual_id = v_ind;
  update public.pokemon_growth set ev_bonus = array[0, 0, 0, 0, 0, 0]::smallint[], training_points = 50 where individual_id = v_ind;

  -- 3. pokemon_room_train: hungry check, 3/day cap, needs deduction floored at 25, +40 TP +15 EXP
  insert into public.pokemon_care (individual_id, user_id, hunger, clean, fun, needs_at)
    values (v_ind, v_uid, 35, 80, 80, now());
  begin
    perform public.pokemon_room_train(gen_random_uuid(), v_ind, 1::smallint);
    raise exception 'expected too_hungry';
  exception when others then
    if sqlerrm <> 'too_hungry' then raise; end if;
  end;

  update public.pokemon_care set hunger = 100, clean = 100, fun = 100, needs_at = now() where individual_id = v_ind;
  v_res := public.pokemon_room_train(gen_random_uuid(), v_ind, 1::smallint);
  if (v_res->'build'->>'trainingPoints')::int <> 70 or (v_res->'build'->>'trainedToday')::int <> 1
    or (v_res->'gain'->>'ev')::int <> 8 or (v_res->'build'->'ev'->>1)::int <> 8 then
    raise exception 'room_train 1 failed: %', v_res;
  end if;
  if coalesce((v_res->'care'->'needs'->>'hunger')::numeric, -1) <> 78 then
    raise exception 'room_train hunger expected 78 got %', v_res->'care'->'needs'->>'hunger';
  end if;

  update public.pokemon_care set hunger = 100, clean = 100, fun = 100, needs_at = now() where individual_id = v_ind;
  perform public.pokemon_room_train(gen_random_uuid(), v_ind, 1::smallint);
  update public.pokemon_care set hunger = 45, clean = 40, fun = 36, needs_at = now() where individual_id = v_ind;
  update public.pokemon_growth set ev_bonus = array[252, 252, 6, 0, 0, 0]::smallint[] where individual_id = v_ind;
  v_res := public.pokemon_room_train(gen_random_uuid(), v_ind, 1::smallint);
  if (v_res->'gain'->>'ev')::int <> 0 or (v_res->'gain'->>'tp')::int <> 20 or (v_res->'build'->>'trainedToday')::int <> 3 then
    raise exception 'EV-full room session must still pay TP and count: %', v_res->'gain';
  end if;
  update public.pokemon_growth set ev_bonus = array[0, 0, 0, 0, 0, 0]::smallint[] where individual_id = v_ind;
  if coalesce((v_res->'care'->'needs'->>'hunger')::numeric, -1) <> 25
    or coalesce((v_res->'care'->'needs'->>'clean')::numeric, -1) <> 25
    or coalesce((v_res->'care'->'needs'->>'fun')::numeric, -1) <> 25 then
    raise exception 'room_train floor 25 violated: %', v_res->'care';
  end if;
  update public.pokemon_care set hunger = 100, clean = 100, fun = 100, needs_at = now() where individual_id = v_ind;
  begin
    perform public.pokemon_room_train(gen_random_uuid(), v_ind, 1::smallint);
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
  if (v_res->'rewards'->'growth'->'team'->0->>'ev')::int <> 3 or (v_res->'rewards'->'growth'->'team'->0->>'evStat')::int <> 3 then
    raise exception 'battle win EV wrong: %', v_res->'rewards'->'growth'->'team'->0;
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
  if (v_res->'rewards'->'growth'->'team'->0->>'ev')::int <> 0 then raise exception 'loss must give 0 EV'; end if;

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

select 'EV_TRAINING_SQL_OK';
rollback;
