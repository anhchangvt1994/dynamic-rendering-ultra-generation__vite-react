-- Held items (20261213000000): stock, one item per Pokémon, moving an item between Pokémon, errors. yarn db:test
-- Runs inside a rollback transaction; verified locally with the migration in the same transaction.
begin;

do $$
declare
  v_uid uuid := gen_random_uuid();
  v_other uuid := gen_random_uuid();
  v_a uuid := gen_random_uuid();
  v_b uuid := gen_random_uuid();
  v_foreign uuid := gen_random_uuid();
  v_res jsonb;
  v_n integer;
  v_msg text;
  v_look jsonb := '{"v":3,"palette":"origin","shift":[[0,0,0],[0,0,0],[0,0,0]]}'::jsonb;
  v_i integer;
  v_item text;
  v_tier integer;
  v_t1 integer := 0;
  v_t2 integer := 0;
  v_t4 integer := 0;
  v_drops integer := 0;
  v_ticket uuid := gen_random_uuid();
  v_first jsonb;
  v_stock jsonb;
  v_before integer;
  v_after integer;
  v_paid boolean := false;
begin
  insert into auth.users (id, email) values (v_uid, 'held-' || v_uid || '@example.com'), (v_other, 'held-' || v_other || '@example.com');
  perform set_config('request.jwt.claim.sub', v_uid::text, true);
  insert into public.pokemon_individuals (id, user_id, pokemon_id, personality, appearance, potential) values
    (v_a, v_uid, 25, 1, v_look, '{"stars":3}'::jsonb),
    (v_b, v_uid, 6, 2, v_look, '{"stars":3}'::jsonb),
    (v_foreign, v_other, 9, 3, v_look, '{"stars":3}'::jsonb);
  insert into public.held_bag (user_id, item_id, count) values (v_uid, 'lifeorb', 1);

  -- the stock goes onto the Pokémon: the bag row disappears at zero
  v_res := public.pokemon_hold_item(v_a, 'lifeorb');
  if (select held_item from public.pokemon_individuals where id = v_a) is distinct from 'lifeorb' then raise exception 'A should hold lifeorb'; end if;
  select count(*) into v_n from public.held_bag where user_id = v_uid and item_id = 'lifeorb';
  if v_n <> 0 then raise exception 'stock should be empty, rows %', v_n; end if;
  if (v_res->>'movedFrom') is not null then raise exception 'nothing was moved yet'; end if;

  -- with the stock empty, the same item moves from A to B: one copy only
  v_res := public.pokemon_hold_item(v_b, 'lifeorb');
  if (v_res->>'movedFrom')::uuid is distinct from v_a then raise exception 'item should move from A, got %', v_res; end if;
  if (select held_item from public.pokemon_individuals where id = v_a) is not null then raise exception 'A should be empty after the move'; end if;
  if (select held_item from public.pokemon_individuals where id = v_b) is distinct from 'lifeorb' then raise exception 'B should hold lifeorb'; end if;
  select count(*) into v_n from public.pokemon_individuals where user_id = v_uid and held_item = 'lifeorb';
  if v_n <> 1 then raise exception 'exactly one copy may be worn, got %', v_n; end if;

  -- asking for what it already holds changes nothing
  v_res := public.pokemon_hold_item(v_b, 'lifeorb');
  if (v_res->>'returned') is not null or (v_res->>'item') <> 'lifeorb' then raise exception 'no-op expected, got %', v_res; end if;

  -- taking it off returns it to the stock
  v_res := public.pokemon_hold_item(v_b, null);
  if (v_res->>'returned') <> 'lifeorb' then raise exception 'lifeorb should come back, got %', v_res; end if;
  select count into v_n from public.held_bag where user_id = v_uid and item_id = 'lifeorb';
  if v_n <> 1 then raise exception 'stock should be 1, got %', v_n; end if;

  -- replacing an item puts the old one back in the stock
  insert into public.held_bag (user_id, item_id, count) values (v_uid, 'leftovers', 1);
  perform public.pokemon_hold_item(v_a, 'lifeorb');
  v_res := public.pokemon_hold_item(v_a, 'leftovers');
  if (v_res->>'returned') <> 'lifeorb' then raise exception 'swap should return lifeorb, got %', v_res; end if;
  select count into v_n from public.held_bag where user_id = v_uid and item_id = 'lifeorb';
  if v_n <> 1 then raise exception 'lifeorb back in stock, got %', v_n; end if;

  -- errors leave everything as it was
  begin
    perform public.pokemon_hold_item(v_a, 'not-an-item');
    raise exception 'unknown_item expected';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'unknown_item' then raise exception 'wrong error: %', v_msg; end if;
  end;
  begin
    perform public.pokemon_hold_item(v_b, 'focussash');
    raise exception 'no_item expected';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'no_item' then raise exception 'wrong error: %', v_msg; end if;
  end;
  begin
    perform public.pokemon_hold_item(v_foreign, 'lifeorb');
    raise exception 'not_owner expected';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'not_owner' then raise exception 'wrong error: %', v_msg; end if;
  end;

  -- a rematch with no reward scale, or an unknown gym, drops nothing
  if public.battle_give_held(v_uid, 'npc', 'anything', 0) <> '{}'::jsonb then raise exception 'scale 0 must drop nothing'; end if;
  if public.battle_give_held(v_uid, 'gym', 'no-such-gym', 1) <> '{}'::jsonb then raise exception 'unknown gym must drop nothing'; end if;

  -- the tier is drawn once per drop (not once per candidate item): 'npc' pays tiers [60,30,10,0]; scale 20 makes every call drop.
  -- Expected over 500 drops: ~300 tier-1, ~150 tier-2, 0 tier-4. A draw per candidate row would flood tier 2 (18 items) and lose drops.
  for v_i in 1..500 loop
    v_res := public.battle_give_held(v_uid, 'npc', 'anything', 20);
    select k into v_item from jsonb_object_keys(v_res) k limit 1;
    if v_item is null then raise exception 'a guaranteed drop (scale 20) returned nothing'; end if;
    select tier into v_tier from public.held_items where id = v_item;
    if v_tier = 1 then v_t1 := v_t1 + 1; elsif v_tier = 2 then v_t2 := v_t2 + 1; elsif v_tier = 4 then v_t4 := v_t4 + 1; end if;
  end loop;
  if v_t4 <> 0 then raise exception 'tier 4 has weight 0 but dropped % times', v_t4; end if;
  if v_t1 not between 230 and 370 then raise exception 'tier 1 drops % of 500, expected about 300', v_t1; end if;
  if v_t2 not between 90 and 210 then raise exception 'tier 2 drops % of 500, expected about 150', v_t2; end if;
  -- Named donor: two equipped copies and an empty bag must not choose the other holder.
  insert into public.pokemon_individuals(id,user_id,pokemon_id,personality,appearance,potential)
    values(v_foreign, v_uid, 9, 3, v_look, '{"stars":3}') on conflict(id) do update set user_id=v_uid;
  update public.pokemon_individuals set held_item='lifeorb' where id in(v_a,v_b);
  delete from public.held_bag where user_id=v_uid and item_id='lifeorb';
  v_res := public.pokemon_hold_item(v_foreign,'lifeorb',v_b);
  if v_res->>'movedFrom' is distinct from v_b::text then raise exception 'wrong confirmed donor'; end if;
  if (select held_item from public.pokemon_individuals where id=v_a) is distinct from 'lifeorb' then raise exception 'unconfirmed donor lost item'; end if;
  begin
    perform public.pokemon_hold_item(v_a,'leftovers',v_b);
    raise exception 'stale donor must fail';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'no_item' then raise exception 'wrong stale donor error: %',v_msg; end if;
  end;
  -- Restore foreign ownership for the RLS case below.
  update public.pokemon_individuals set user_id=v_other where id=v_foreign;

  -- Quarter-scale rematches: champion chance .9 * .25 = .225, not .9.
  perform setseed(0.314159);
  for v_i in 1..2000 loop
    if public.battle_give_held(v_uid, 'champion', 'test', 0.25) <> '{}'::jsonb then
      v_drops := v_drops + 1;
    end if;
  end loop;
  if v_drops not between 350 and 550 then raise exception 'quarter-scale drops %, expected about 450/2000', v_drops; end if;

  -- Execute the equip RPC as a real authenticated role; RLS hides the other owner's stock.
  insert into public.held_bag(user_id, item_id, count) values (v_other, 'lifeorb', 7);
  execute 'set local role authenticated';
  if (select count(*) from public.held_bag where user_id = v_other) <> 0 then raise exception 'foreign bag leaked'; end if;
  perform public.pokemon_hold_item(v_b, 'lifeorb');
  begin
    insert into public.held_bag values (v_uid, 'focussash', 99);
    raise exception 'direct insert must be denied';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.battle_give_held(v_uid, 'champion', 'test', 1);
    raise exception 'reward helper must be denied';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';

  -- Finishing an already-won ticket returns the same reward and cannot grant again.
  insert into public.battle_tickets(id,user_id,kind,target,region,zone,slot,seed,status,claimed_at,team)
  values(v_ticket,v_uid,'npc','held-test','kanto','route',0,1,'playing',now()-interval '10 minutes',array[v_a,v_b]);
  v_first := public.battle_finish(v_ticket, 'player', 5);
  select coalesce(jsonb_object_agg(item_id,count),'{}'::jsonb) into v_stock from public.held_bag where user_id=v_uid;
  if public.battle_finish(v_ticket, 'player', 5) is distinct from v_first then raise exception 'replayed reward differs'; end if;
  if (select coalesce(jsonb_object_agg(item_id,count),'{}'::jsonb) from public.held_bag where user_id=v_uid) is distinct from v_stock then raise exception 'replay changed held stock'; end if;
  if (select count(*) from public.battle_rewards where ticket=v_ticket) <> 1 then raise exception 'replay duplicated reward row'; end if;

  -- Real reward roll through battle_finish, not a forced battle_give_held call.
  -- Distinct synthetic NPC identities avoid rematch scaling; all fixture changes roll back.
  perform setseed(0.271828);
  for v_i in 1..300 loop
    select coalesce(sum(count),0) into v_before from public.held_bag where user_id=v_uid;
    v_ticket := gen_random_uuid();
    insert into public.battle_tickets(id,user_id,kind,target,region,zone,slot,seed,status,claimed_at,team)
      values(v_ticket,v_uid,'npc','held-roll-'||v_i,'kanto','route',0,v_i,'playing',now()-interval '10 minutes',array[v_a,v_b]);
    v_first := public.battle_finish(v_ticket,'player',5);
    select coalesce(sum(count),0) into v_after from public.held_bag where user_id=v_uid;
    if v_first->'rewards'->'held' <> '{}'::jsonb then
      if v_after <> v_before+1 then raise exception 'winning held reward not credited exactly once'; end if;
      select key into v_item from jsonb_each(v_first->'rewards'->'held') limit 1;
      if (v_first->'rewards'->'held'->>v_item)::integer <> 1 then raise exception 'wrong held payout quantity'; end if;
      select coalesce(jsonb_object_agg(item_id,count),'{}'::jsonb) into v_stock from public.held_bag where user_id=v_uid;
      if public.battle_finish(v_ticket,'player',5) is distinct from v_first then raise exception 'held-drop replay differs'; end if;
      if (select coalesce(jsonb_object_agg(item_id,count),'{}'::jsonb) from public.held_bag where user_id=v_uid) is distinct from v_stock then raise exception 'held-drop replay duplicated stock'; end if;
      v_paid := true;
      exit;
    elsif v_after <> v_before then
      raise exception 'bag changed without declared held reward';
    end if;
  end loop;
  if not v_paid then raise exception 'seeded reward fixture never exercised a held payout'; end if;
end $$;

rollback;
