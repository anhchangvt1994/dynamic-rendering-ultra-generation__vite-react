-- Rewards for a won map battle, rolled on the server: bag items, amber shards, gym badges and trainer titles.
-- battle_reward_rules() is src/pages/BattlePage/rewards.mjs REWARDS and battle_gyms() its SERVER_GYMS
-- (src/pages/BattlePage/sqlParity.test.mjs keeps them equal).

create function public.battle_reward_rules()
returns jsonb language sql immutable set search_path = '' as $fn$
  select $rules${"npc":{"items":[1,3],"tiers":[70,25,5,0]},"gym":{"items":[2,8],"tiers":[50,30,15,5],"shards":{"chance":0.5,"count":[1,5]}},"kahuna":{"items":[2,8],"tiers":[50,30,15,5],"shards":{"chance":0.5,"count":[1,5]}},"elite4":{"items":[6,14],"tiers":[20,30,30,20],"shards":{"chance":0.5,"count":[1,5]}},"champion":{"items":[10,20],"tiers":[10,20,35,35],"shards":{"chance":0.5,"count":[1,5]}},"pokemon":{"items":[2,7],"weak":[75,20,5,0],"strong":[30,30,25,15],"shard":[0.9,0.7]}}$rules$::jsonb
$fn$;

create function public.battle_gyms()
returns jsonb language sql immutable set search_path = '' as $fn$
  select $gyms$[{"id":"kanto-brock","region":"kanto","kind":"gym","type":"rock","badge":"Boulder"},{"id":"kanto-misty","region":"kanto","kind":"gym","type":"water","badge":"Cascade"},{"id":"kanto-lt-surge","region":"kanto","kind":"gym","type":"electric","badge":"Thunder"},{"id":"kanto-erika","region":"kanto","kind":"gym","type":"grass","badge":"Rainbow"},{"id":"kanto-koga","region":"kanto","kind":"gym","type":"poison","badge":"Soul"},{"id":"kanto-sabrina","region":"kanto","kind":"gym","type":"psychic","badge":"Marsh"},{"id":"kanto-blaine","region":"kanto","kind":"gym","type":"fire","badge":"Volcano"},{"id":"kanto-giovanni","region":"kanto","kind":"gym","type":"ground","badge":"Earth"},{"id":"kanto-lorelei","region":"kanto","kind":"elite4","type":"ice","badge":""},{"id":"kanto-bruno","region":"kanto","kind":"elite4","type":"fighting","badge":""},{"id":"kanto-agatha","region":"kanto","kind":"elite4","type":"ghost","badge":""},{"id":"kanto-lance","region":"kanto","kind":"elite4","type":"dragon","badge":""},{"id":"kanto-blue-champion","region":"kanto","kind":"champion","type":"normal","badge":""},{"id":"johto-falkner","region":"johto","kind":"gym","type":"flying","badge":"Zephyr"},{"id":"johto-bugsy","region":"johto","kind":"gym","type":"bug","badge":"Hive"},{"id":"johto-whitney","region":"johto","kind":"gym","type":"normal","badge":"Plain"},{"id":"johto-morty","region":"johto","kind":"gym","type":"ghost","badge":"Fog"},{"id":"johto-chuck","region":"johto","kind":"gym","type":"fighting","badge":"Storm"},{"id":"johto-jasmine","region":"johto","kind":"gym","type":"steel","badge":"Mineral"},{"id":"johto-pryce","region":"johto","kind":"gym","type":"ice","badge":"Glacier"},{"id":"johto-clair","region":"johto","kind":"gym","type":"dragon","badge":"Rising"},{"id":"johto-will","region":"johto","kind":"elite4","type":"psychic","badge":""},{"id":"johto-karen","region":"johto","kind":"elite4","type":"dark","badge":""},{"id":"johto-lance-champion","region":"johto","kind":"champion","type":"dragon","badge":""},{"id":"hoenn-roxanne","region":"hoenn","kind":"gym","type":"rock","badge":"Stone"},{"id":"hoenn-brawly","region":"hoenn","kind":"gym","type":"fighting","badge":"Knuckle"},{"id":"hoenn-wattson","region":"hoenn","kind":"gym","type":"electric","badge":"Dynamo"},{"id":"hoenn-flannery","region":"hoenn","kind":"gym","type":"fire","badge":"Heat"},{"id":"hoenn-norman","region":"hoenn","kind":"gym","type":"normal","badge":"Balance"},{"id":"hoenn-winona","region":"hoenn","kind":"gym","type":"flying","badge":"Feather"},{"id":"hoenn-tate-liza","region":"hoenn","kind":"gym","type":"psychic","badge":"Mind"},{"id":"hoenn-wallace","region":"hoenn","kind":"gym","type":"water","badge":"Rain"},{"id":"hoenn-sidney","region":"hoenn","kind":"elite4","type":"dark","badge":""},{"id":"hoenn-phoebe","region":"hoenn","kind":"elite4","type":"ghost","badge":""},{"id":"hoenn-glacia","region":"hoenn","kind":"elite4","type":"ice","badge":""},{"id":"hoenn-drake","region":"hoenn","kind":"elite4","type":"dragon","badge":""},{"id":"hoenn-steven-champion","region":"hoenn","kind":"champion","type":"steel","badge":""},{"id":"sinnoh-roark","region":"sinnoh","kind":"gym","type":"rock","badge":"Coal"},{"id":"sinnoh-gardenia","region":"sinnoh","kind":"gym","type":"grass","badge":"Forest"},{"id":"sinnoh-maylene","region":"sinnoh","kind":"gym","type":"fighting","badge":"Cobble"},{"id":"sinnoh-crasher-wake","region":"sinnoh","kind":"gym","type":"water","badge":"Fen"},{"id":"sinnoh-fantina","region":"sinnoh","kind":"gym","type":"ghost","badge":"Relic"},{"id":"sinnoh-byron","region":"sinnoh","kind":"gym","type":"steel","badge":"Mine"},{"id":"sinnoh-candice","region":"sinnoh","kind":"gym","type":"ice","badge":"Icicle"},{"id":"sinnoh-volkner","region":"sinnoh","kind":"gym","type":"electric","badge":"Beacon"},{"id":"sinnoh-aaron","region":"sinnoh","kind":"elite4","type":"bug","badge":""},{"id":"sinnoh-bertha","region":"sinnoh","kind":"elite4","type":"ground","badge":""},{"id":"sinnoh-flint","region":"sinnoh","kind":"elite4","type":"fire","badge":""},{"id":"sinnoh-lucian","region":"sinnoh","kind":"elite4","type":"psychic","badge":""},{"id":"sinnoh-cynthia-champion","region":"sinnoh","kind":"champion","type":"dragon","badge":""},{"id":"unova-cilan","region":"unova","kind":"gym","type":"grass","badge":"Trio"},{"id":"unova-lenora","region":"unova","kind":"gym","type":"normal","badge":"Basic"},{"id":"unova-burgh","region":"unova","kind":"gym","type":"bug","badge":"Insect"},{"id":"unova-elesa","region":"unova","kind":"gym","type":"electric","badge":"Bolt"},{"id":"unova-clay","region":"unova","kind":"gym","type":"ground","badge":"Quake"},{"id":"unova-skyla","region":"unova","kind":"gym","type":"flying","badge":"Jet"},{"id":"unova-brycen","region":"unova","kind":"gym","type":"ice","badge":"Freeze"},{"id":"unova-drayden","region":"unova","kind":"gym","type":"dragon","badge":"Legend"},{"id":"unova-shauntal","region":"unova","kind":"elite4","type":"ghost","badge":""},{"id":"unova-marshal","region":"unova","kind":"elite4","type":"fighting","badge":""},{"id":"unova-grimsley","region":"unova","kind":"elite4","type":"dark","badge":""},{"id":"unova-caitlin","region":"unova","kind":"elite4","type":"psychic","badge":""},{"id":"unova-alder-champion","region":"unova","kind":"champion","type":"bug","badge":""},{"id":"kalos-viola","region":"kalos","kind":"gym","type":"bug","badge":"Bug"},{"id":"kalos-grant","region":"kalos","kind":"gym","type":"rock","badge":"Cliff"},{"id":"kalos-korrina","region":"kalos","kind":"gym","type":"fighting","badge":"Rumble"},{"id":"kalos-ramos","region":"kalos","kind":"gym","type":"grass","badge":"Plant"},{"id":"kalos-clemont","region":"kalos","kind":"gym","type":"electric","badge":"Voltage"},{"id":"kalos-valerie","region":"kalos","kind":"gym","type":"fairy","badge":"Fairy"},{"id":"kalos-olympia","region":"kalos","kind":"gym","type":"psychic","badge":"Psychic"},{"id":"kalos-wulfric","region":"kalos","kind":"gym","type":"ice","badge":"Iceberg"},{"id":"kalos-malva","region":"kalos","kind":"elite4","type":"fire","badge":""},{"id":"kalos-siebold","region":"kalos","kind":"elite4","type":"water","badge":""},{"id":"kalos-wikstrom","region":"kalos","kind":"elite4","type":"steel","badge":""},{"id":"kalos-drasna","region":"kalos","kind":"elite4","type":"dragon","badge":""},{"id":"kalos-diantha-champion","region":"kalos","kind":"champion","type":"fairy","badge":""},{"id":"alola-hala","region":"alola","kind":"kahuna","type":"fighting","badge":"Fighting Z"},{"id":"alola-olivia","region":"alola","kind":"kahuna","type":"rock","badge":"Rock Z"},{"id":"alola-nanu","region":"alola","kind":"kahuna","type":"dark","badge":"Dark Z"},{"id":"alola-hapu","region":"alola","kind":"kahuna","type":"ground","badge":"Ground Z"},{"id":"alola-acerola","region":"alola","kind":"elite4","type":"ghost","badge":""},{"id":"alola-kahili","region":"alola","kind":"elite4","type":"flying","badge":""},{"id":"alola-kukui-champion","region":"alola","kind":"champion","type":"normal","badge":""},{"id":"galar-milo","region":"galar","kind":"gym","type":"grass","badge":"Grass"},{"id":"galar-nessa","region":"galar","kind":"gym","type":"water","badge":"Water"},{"id":"galar-kabu","region":"galar","kind":"gym","type":"fire","badge":"Fire"},{"id":"galar-bea","region":"galar","kind":"gym","type":"fighting","badge":"Fighting"},{"id":"galar-opal","region":"galar","kind":"gym","type":"fairy","badge":"Fairy"},{"id":"galar-gordie","region":"galar","kind":"gym","type":"rock","badge":"Rock"},{"id":"galar-piers","region":"galar","kind":"gym","type":"dark","badge":"Dark"},{"id":"galar-raihan","region":"galar","kind":"gym","type":"dragon","badge":"Dragon"},{"id":"galar-leon-champion","region":"galar","kind":"champion","type":"fire","badge":""},{"id":"paldea-katy","region":"paldea","kind":"gym","type":"bug","badge":"Bug"},{"id":"paldea-brassius","region":"paldea","kind":"gym","type":"grass","badge":"Grass"},{"id":"paldea-iono","region":"paldea","kind":"gym","type":"electric","badge":"Electric"},{"id":"paldea-kofu","region":"paldea","kind":"gym","type":"water","badge":"Water"},{"id":"paldea-larry","region":"paldea","kind":"gym","type":"normal","badge":"Normal"},{"id":"paldea-ryme","region":"paldea","kind":"gym","type":"ghost","badge":"Ghost"},{"id":"paldea-tulip","region":"paldea","kind":"gym","type":"psychic","badge":"Psychic"},{"id":"paldea-grusha","region":"paldea","kind":"gym","type":"ice","badge":"Ice"},{"id":"paldea-rika","region":"paldea","kind":"elite4","type":"ground","badge":""},{"id":"paldea-poppy","region":"paldea","kind":"elite4","type":"steel","badge":""},{"id":"paldea-hassel","region":"paldea","kind":"elite4","type":"dragon","badge":""},{"id":"paldea-geeta-champion","region":"paldea","kind":"champion","type":"normal","badge":""}]$gyms$::jsonb
$fn$;

-- one badge per gym leader / kahuna beaten
create table public.battle_badges (
  user_id uuid not null references auth.users(id) on delete cascade,
  gym_id text not null,
  region text not null,
  earned_at timestamptz not null default now(),
  primary key (user_id, gym_id)
);
create table public.trainer_titles (
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (title ~ '^[a-z0-9_]{1,40}$'),
  earned_at timestamptz not null default now(),
  primary key (user_id, title)
);
alter table public.trainer_profiles add column title text;
-- what each won ticket paid out, for the result card and the history
create table public.battle_rewards (
  ticket uuid primary key references public.battle_tickets(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  rewards jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.battle_badges enable row level security;
alter table public.trainer_titles enable row level security;
alter table public.battle_rewards enable row level security;
revoke all on public.battle_badges, public.trainer_titles, public.battle_rewards from anon, authenticated;

-- a tier 1..4 drawn with weights
create function public.battle_pick_tier(p_w numeric[])
returns integer language plpgsql volatile set search_path = '' as $$
declare
  v_r numeric := random() * (p_w[1] + p_w[2] + p_w[3] + p_w[4]);
  i integer;
begin
  for i in 1..4 loop
    if v_r < p_w[i] then return i; end if;
    v_r := v_r - p_w[i];
  end loop;
  return 1;
end;
$$;

-- n random items into the bag; returns { item: count }
create function public.battle_give_items(p_user uuid, p_n integer, p_w numeric[])
returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v_out jsonb := '{}'::jsonb;
  v_item text;
  i integer;
begin
  for i in 1..greatest(p_n, 0) loop
    select id into v_item from public.quiz_items where tier = public.battle_pick_tier(p_w) order by random() limit 1;
    if v_item is null then continue; end if;
    v_out := jsonb_set(v_out, array[v_item], to_jsonb(coalesce((v_out->>v_item)::integer, 0) + 1));
  end loop;
  insert into public.bag (user_id, item_id, count)
  select p_user, key, value::integer from jsonb_each_text(v_out)
  on conflict (user_id, item_id) do update set count = public.bag.count + excluded.count;
  return v_out;
end;
$$;

create function public.battle_give_shards(p_user uuid, p_pokemon integer, p_n integer)
returns jsonb language plpgsql volatile set search_path = '' as $$
begin
  if p_pokemon is null or p_n < 1 then return null; end if;
  insert into public.pokemon_shards (user_id, pokemon_id, count) values (p_user, p_pokemon, p_n)
  on conflict (user_id, pokemon_id) do update set count = public.pokemon_shards.count + excluded.count;
  return jsonb_build_object('pokemon', p_pokemon, 'count', p_n);
end;
$$;

-- titles earned from badges and beaten leaders; returns the new ones
create function public.battle_award_titles(p_user uuid)
returns text[] language plpgsql volatile set search_path = '' as $$
declare
  v_badges integer;
  v_all integer;
  v_new text[] := '{}';
  v_id text;
begin
  select count(*) into v_badges from public.battle_badges where user_id = p_user;
  select count(*) into v_all from jsonb_array_elements(public.battle_gyms()) g where g->>'kind' in ('gym', 'kahuna');
  for v_id in
    select x from unnest(array[
      case when v_badges >= 1 then 'challenger' end,
      case when v_badges >= 8 then 'badges_8' end,
      case when v_badges >= 24 then 'badges_24' end,
      case when v_badges >= v_all then 'badges_all' end]) x where x is not null
    union all
    -- a region's group is done when every one of its leaders of that kind is beaten
    select r.region || '_' || r.grp from (
      select g->>'region' region,
        case when g->>'kind' in ('gym', 'kahuna') then 'gyms' when g->>'kind' = 'elite4' then 'elite4' else 'champion' end grp,
        bool_and(exists (select 1 from public.battle_defeated d where d.user_id = p_user and d.key = 'gym:' || (g->>'id'))) done
      from jsonb_array_elements(public.battle_gyms()) g group by 1, 2
    ) r where r.done
    union all
    select 'legend' where (
      select bool_and(exists (select 1 from public.battle_defeated d where d.user_id = p_user and d.key = 'gym:' || (g->>'id')))
      from jsonb_array_elements(public.battle_gyms()) g where g->>'kind' = 'champion')
  loop
    insert into public.trainer_titles (user_id, title) values (p_user, v_id) on conflict do nothing;
    if found then v_new := v_new || v_id; end if;
  end loop;
  return v_new;
end;
$$;

-- everything a won ticket pays out (called once, by battle_finish)
create function public.battle_grant(p_user uuid, p_ticket public.battle_tickets)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v_rules jsonb := public.battle_reward_rules();
  v_rule jsonb;
  v_gym jsonb;
  v_kind text := p_ticket.kind;
  v_lo integer;
  v_hi integer;
  v_w numeric[];
  v_items jsonb;
  v_shards jsonb;
  v_badge text;
  v_meta jsonb;
  v_r numeric;
  v_s numeric;
  v_species integer;
  v_titles text[];
begin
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
    -- strength 0..1: rarity (capture rate, legendary floors) and power level (evolution stage, stats)
    v_r := greatest(least((255 - coalesce((v_meta->>'captureRate')::numeric, 255)) / 254, 1), 0,
      case when (v_meta->>'mythical')::boolean then 0.95 when (v_meta->>'legendary')::boolean then 0.9 else 0 end);
    v_s := 0.5 * v_r + 0.5 * coalesce((v_meta->>'powerLevel')::numeric, 0) / 9;
    v_hi := v_lo + round(5 * v_s)::integer;
    select array_agg((1 - v_s) * (v_rule->'weak'->>(i - 1))::numeric + v_s * (v_rule->'strong'->>(i - 1))::numeric order by i)
      into v_w from generate_series(1, 4) i;
    v_items := public.battle_give_items(p_user, v_lo + floor(random() * (v_hi - v_lo + 1))::integer, v_w);
    if random() < (v_rule->'shard'->>0)::numeric + v_s * ((v_rule->'shard'->>1)::numeric - (v_rule->'shard'->>0)::numeric) then
      v_shards := public.battle_give_shards(p_user, p_ticket.target::integer, 1);
    end if;
  else
    select array_agg((v_rule->'tiers'->>(i - 1))::numeric order by i) into v_w from generate_series(1, 4) i;
    v_items := public.battle_give_items(p_user, v_lo + floor(random() * (v_hi - v_lo + 1))::integer, v_w);
    if v_rule ? 'shards' and random() < (v_rule->'shards'->>'chance')::numeric then
      -- shards of one species of the leader's type (no legendary or mythical)
      select pokemon_id into v_species from public.pokemon_shard_catalog
        where version = (select max(version) from public.pokemon_shard_catalog)
          and metadata->'types' ? (v_gym->>'type')
          and not (metadata->>'legendary')::boolean and not (metadata->>'mythical')::boolean
        order by random() limit 1;
      v_shards := public.battle_give_shards(p_user, v_species,
        (v_rule->'shards'->'count'->>0)::integer + floor(random() * ((v_rule->'shards'->'count'->>1)::integer - (v_rule->'shards'->'count'->>0)::integer + 1))::integer);
    end if;
    -- every leader-rank win pays its badge, always: gyms and kahunas store it, the Elite Four and champions are stamped on the result
    v_badge := v_gym->>'id';
    if v_kind in ('gym', 'kahuna') then
      insert into public.battle_badges (user_id, gym_id, region) values (p_user, v_gym->>'id', v_gym->>'region') on conflict do nothing;
    end if;
  end if;
  v_titles := public.battle_award_titles(p_user);
  return jsonb_build_object('items', coalesce(v_items, '{}'::jsonb), 'shards', v_shards, 'badge', v_badge, 'titles', to_jsonb(v_titles));
end;
$$;

-- battle_finish, now paying a win out
create or replace function public.battle_finish(p_ticket uuid, p_winner text, p_turns integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_t public.battle_tickets;
  v_status text;
  v_rewards jsonb;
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
    delete from public.battle_defeated where user_id = v_user and slot is not null and slot < public.battle_slot() - 1;
    v_rewards := public.battle_grant(v_user, v_t);
    insert into public.battle_rewards (ticket, user_id, rewards) values (v_t.id, v_user, v_rewards);
  end if;
  return jsonb_build_object('status', v_status, 'rewards', v_rewards);
end;
$$;

-- the trainer's case: badges, titles, the title worn, the leaders beaten
create function public.battle_profile()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'badges', coalesce((select jsonb_agg(jsonb_build_object('gym', gym_id, 'at', earned_at) order by earned_at) from public.battle_badges where user_id = (select auth.uid())), '[]'::jsonb),
    'titles', coalesce((select jsonb_agg(title order by earned_at) from public.trainer_titles where user_id = (select auth.uid())), '[]'::jsonb),
    'title', (select title from public.trainer_profiles where user_id = (select auth.uid())),
    'beaten', coalesce((select jsonb_agg(substr(key, 5)) from public.battle_defeated where user_id = (select auth.uid()) and key like 'gym:%'), '[]'::jsonb))
$$;

-- wear an earned title (null takes it off)
create function public.battle_set_title(p_title text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_title is not null and not exists (select 1 from public.trainer_titles where user_id = v_user and title = p_title) then
    raise exception 'locked' using errcode = 'P0001';
  end if;
  insert into public.trainer_profiles (user_id) values (v_user) on conflict do nothing;
  update public.trainer_profiles set title = p_title where user_id = v_user;
  return jsonb_build_object('title', p_title);
end;
$$;

revoke execute on function public.battle_reward_rules(), public.battle_gyms(), public.battle_pick_tier(numeric[]),
  public.battle_give_items(uuid, integer, numeric[]), public.battle_give_shards(uuid, integer, integer),
  public.battle_award_titles(uuid), public.battle_grant(uuid, public.battle_tickets),
  public.battle_profile(), public.battle_set_title(text) from public, anon, authenticated;
grant execute on function public.battle_finish(uuid, text, integer), public.battle_profile(), public.battle_set_title(text) to authenticated;
