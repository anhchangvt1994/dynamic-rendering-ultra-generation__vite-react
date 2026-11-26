-- Admission checks apply to new members, not existing members that grew
-- through battle EXP. Ownership, duplicates and capacity are always checked.
create or replace function public.trainer_save_teams(p_teams jsonb, p_active integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_level integer;
  v_slots integer;
  v_team jsonb;
  v_slot integer;
  v_members uuid[];
  v_id uuid;
  v_affection integer;
  v_active uuid[];
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_teams) is distinct from 'array' or jsonb_array_length(p_teams) not between 1 and 10 then
    raise exception 'bad_teams' using errcode = 'P0001';
  end if;
  perform public.trainer_grant_xp(v_user, 0);
  perform 1 from public.trainer_profiles where user_id = v_user for update;
  v_level := public.trainer_level((select xp from public.trainer_profiles where user_id = v_user));
  v_slots := public.trainer_team_slots(v_level);
  if (select count(distinct (t->>'slot')) from jsonb_array_elements(p_teams) t) <> jsonb_array_length(p_teams) then
    raise exception 'bad_teams' using errcode = 'P0001';
  end if;
  for v_team in select * from jsonb_array_elements(p_teams) loop
    v_slot := (v_team->>'slot')::integer;
    if v_slot is null or v_slot not between 1 and 10 then raise exception 'bad_teams' using errcode = 'P0001'; end if;
    select coalesce(array_agg(x::uuid order by ord), '{}') into v_members
      from jsonb_array_elements_text(coalesce(v_team->'members', '[]'::jsonb)) with ordinality as e(x, ord);
    if (select count(distinct m) from unnest(v_members) m) <> cardinality(array_remove(v_members, null)) then
      raise exception 'duplicate' using errcode = 'P0001';
    end if;
    if cardinality(v_members) > v_slots then raise exception 'team_full' using errcode = 'P0001'; end if;
    foreach v_id in array v_members loop
      continue when v_id is null;
      if not exists (select 1 from public.pokemon_individuals where id = v_id and user_id = v_user) then
        raise exception 'not_found' using errcode = 'P0001';
      end if;
      -- Read the saved team, never the submitted roster, to decide whether
      -- this is admission or merely retaining/reordering a grown member.
      if not exists (
        select 1 from public.trainer_teams
        where user_id = v_user and slot = v_slot and v_id = any(members)
      ) then
        select coalesce(affection, 0) into v_affection from public.pokemon_care where individual_id = v_id;
        if v_level + 2 * public.trainer_bond(coalesce(v_affection, 0)) < (public.pokemon_build(v_id) ->> 'level')::integer then
          raise exception 'not_eligible' using errcode = 'P0001';
        end if;
      end if;
    end loop;
    if v_slot = p_active then v_active := array_remove(v_members, null); end if;
  end loop;
  if v_active is null then raise exception 'bad_teams' using errcode = 'P0001'; end if;

  delete from public.trainer_teams where user_id = v_user;
  insert into public.trainer_teams (user_id, slot, name, members)
  select v_user, (t->>'slot')::smallint,
    coalesce(nullif(left(btrim(regexp_replace(coalesce(t->>'name', ''), '\s+', ' ', 'g')), 20), ''), 'Đội ' || (t->>'slot')),
    coalesce((select array_agg(x::uuid order by ord) from jsonb_array_elements_text(coalesce(t->'members', '[]'::jsonb)) with ordinality as e(x, ord)), '{}')
  from jsonb_array_elements(p_teams) t;
  update public.trainer_profiles set team = v_active, active_team = p_active where user_id = v_user;
  return (select jsonb_build_object('avatar', avatar, 'xp', xp, 'team', to_jsonb(team), 'active', active_team)
    from public.trainer_profiles where user_id = v_user);
end;
$$;
revoke execute on function public.trainer_save_teams(jsonb, integer) from public, anon;
grant execute on function public.trainer_save_teams(jsonb, integer) to authenticated;
