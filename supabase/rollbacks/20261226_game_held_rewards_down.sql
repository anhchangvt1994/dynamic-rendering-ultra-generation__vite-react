-- Removes the extra reward source, not held items already earned or other game rewards.
drop function public.quiz_answer(uuid,smallint);
alter function public.quiz_answer_before_game_held(uuid,smallint) rename to quiz_answer;
grant execute on function public.quiz_answer(uuid,smallint) to authenticated;
drop function public.minigame_settle(uuid,text);
alter function public.minigame_settle_before_game_held(uuid,text) rename to minigame_settle;

create or replace function public.quiz_unopened(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'round',round_id,'kind',kind,'gifts',to_jsonb(gifts),'chest_reward_version',chest_reward_version
  ) order by created_at,round_id,kind='special'),'[]') from public.quiz_unopened_chests where user_id=p_user;
$$;
drop function public.game_give_held(uuid,text,integer);
drop function public.game_held_rules();
alter table public.quiz_unopened_chests drop column held;
alter table public.quiz_rounds drop column held_reward_version;
alter table public.minigame_rounds drop column held_reward_version;
