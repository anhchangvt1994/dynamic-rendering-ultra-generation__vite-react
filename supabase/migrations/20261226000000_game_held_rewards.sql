-- Add held items without changing ordinary quiz/minigame rewards. Old rounds remain ineligible.
alter table public.quiz_rounds add column held_reward_version smallint not null default 0;
alter table public.quiz_rounds alter column held_reward_version set default 1;
alter table public.minigame_rounds add column held_reward_version smallint not null default 0;
alter table public.minigame_rounds alter column held_reward_version set default 1;
alter table public.quiz_unopened_chests add column held jsonb not null default '{}';

create function public.game_held_rules() returns jsonb
language sql immutable set search_path = '' as $$
  select '{"combo":0.30,"special":0.65,"minigame":[0.20,0.25,0.30],"lucky-spin":0.20,"tiers":[60,30,10,0]}'::jsonb;
$$;

create function public.game_give_held(p_user uuid, p_source text, p_difficulty integer)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v_rules jsonb := public.game_held_rules();
  v_chance numeric;
  v_tier integer;
  v_item text;
begin
  if p_user is null then return '{}'::jsonb; end if;
  if p_source = 'minigame' then
    if p_difficulty is null or p_difficulty not between 1 and 3 then return '{}'::jsonb; end if;
    v_chance := (v_rules->'minigame'->>(p_difficulty - 1))::numeric;
  elsif p_source in ('combo','special','lucky-spin') then
    v_chance := (v_rules->>p_source)::numeric;
  else return '{}'::jsonb;
  end if;
  if v_chance is null or random() >= v_chance then return '{}'::jsonb; end if;
  v_tier := public.battle_pick_tier(array(select (v_rules->'tiers'->>(i - 1))::numeric from generate_series(1,4) i order by i));
  select id into v_item from public.held_items where tier = v_tier order by random() limit 1;
  if v_item is null then return '{}'::jsonb; end if;
  insert into public.held_bag(user_id,item_id,count) values(p_user,v_item,1)
    on conflict(user_id,item_id) do update set count = public.held_bag.count + 1;
  return jsonb_build_object(v_item,1);
end;
$$;

-- Keep the original functions intact and private; wrappers share their row locks and transaction.
alter function public.quiz_answer(uuid,smallint) rename to quiz_answer_before_game_held;
create function public.quiz_answer(p_round uuid, p_choice smallint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.quiz_user();
  v_round public.quiz_rounds;
  v_result jsonb;
  v_chest jsonb;
  v_chests jsonb := '[]';
  v_held jsonb;
begin
  select * into v_round from public.quiz_rounds where id=p_round and user_id=v_user for update;
  if not found then raise exception 'no_round' using errcode='P0001'; end if;
  v_result := public.quiz_answer_before_game_held(p_round,p_choice);
  if v_round.held_reward_version <> 1 then return v_result; end if;
  for v_chest in select value from jsonb_array_elements(v_result->'chests') loop
    v_held := public.game_give_held(v_user,v_chest->>'kind',1);
    update public.quiz_unopened_chests set held=v_held where round_id=p_round and kind=v_chest->>'kind' and user_id=v_user;
    v_chests := v_chests || jsonb_build_array(v_chest || jsonb_build_object('held',v_held));
  end loop;
  return v_result || jsonb_build_object('chests',v_chests);
end;
$$;

create or replace function public.quiz_unopened(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'round',round_id,'kind',kind,'gifts',to_jsonb(gifts),'chest_reward_version',chest_reward_version,'held',held
  ) order by created_at,round_id,kind='special'),'[]') from public.quiz_unopened_chests where user_id=p_user;
$$;

alter function public.minigame_settle(uuid,text) rename to minigame_settle_before_game_held;
create function public.minigame_settle(p_round uuid,p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_round public.minigame_rounds;
  v_result jsonb;
  v_held jsonb := '{}';
begin
  -- Internal entry, called only after the public game endpoints validate ownership and replay.
  select * into v_round from public.minigame_rounds where id=p_round for update;
  if not found then raise exception 'not_found' using errcode='P0001'; end if;
  if v_round.status <> 'open' then return v_round.receipt; end if;
  v_result := public.minigame_settle_before_game_held(p_round,p_status);
  if v_round.held_reward_version <> 1 then return v_result; end if;
  if v_result->>'status' = 'won' then
    if v_round.game = 'lucky-spin' then
      if coalesce((v_round.progress->>'spun')::boolean,false) and jsonb_array_length(coalesce(v_round.progress->'spins','[]')) = 3 then
        v_held := public.game_give_held(v_round.user_id,'lucky-spin',v_round.difficulty);
      end if;
    else
      v_held := public.game_give_held(v_round.user_id,'minigame',v_round.difficulty);
    end if;
  end if;
  v_result := v_result || jsonb_build_object('held',v_held);
  update public.minigame_rounds set receipt=v_result where id=p_round;
  return v_result;
end;
$$;

revoke all on function public.game_held_rules(),public.game_give_held(uuid,text,integer),public.quiz_answer_before_game_held(uuid,smallint),public.minigame_settle_before_game_held(uuid,text),public.minigame_settle(uuid,text) from public,anon,authenticated;
revoke all on function public.quiz_answer(uuid,smallint) from public,anon;
grant execute on function public.quiz_answer(uuid,smallint) to authenticated;
