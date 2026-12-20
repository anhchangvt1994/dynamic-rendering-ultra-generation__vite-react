begin;
do $$
declare
  u uuid := gen_random_uuid(); p uuid := gen_random_uuid(); t uuid := gen_random_uuid();
  lost uuid := gen_random_uuid(); result jsonb; snap jsonb;
begin
  insert into auth.users(id) values(u);
  perform set_config('request.jwt.claim.sub',u::text,true);
  insert into public.pokemon_species_base values(25,35,55,40,50,50,90,'medium',4,'[]') on conflict do nothing;
  insert into public.pokemon_individuals(id,user_id,pokemon_id,personality,appearance,potential,held_item)
    values(p,u,25,1,'{"v":3,"palette":"origin","shift":[[0,0,0],[0,0,0],[0,0,0]]}','{"stars":3}','leftovers');
  insert into public.trainer_profiles(user_id,team) values(u,array[p]);
  insert into public.battle_tickets(id,user_id,kind,target,slot,seed) values(t,u,'gym','brock',1,1);
  perform public.battle_claim(t);
  select roster into snap from public.battle_rank_snapshots where ticket=t;
  if snap->0->>'species' <> '25' or snap->0->>'item' <> 'leftovers' then raise exception 'snapshot missing build'; end if;
  if (snap->0) ? 'uid' or snap::text like '%'||p::text||'%' or snap::text like '%'||u::text||'%' then raise exception 'private identity leaked'; end if;
  update public.pokemon_individuals set held_item=null where id=p;
  if (select roster from public.battle_rank_snapshots where ticket=t) <> snap then raise exception 'snapshot changed'; end if;
  update public.battle_tickets set status='won',turns=7,finished_at=now() where id=t;
  result := public.battle_rankings('brock',20);
  if jsonb_array_length(result)<>1 or result->0->'roster'<>snap or result->0->>'verification'<>'client-reported' then raise exception 'ranking incorrect %',result; end if;
  update public.battle_tickets set finished_at=finished_at where id=t;
  if jsonb_array_length(public.battle_rankings('brock',20))<>1 then raise exception 'replay duplicated'; end if;
  insert into public.battle_tickets(id,user_id,kind,target,slot,seed) values(lost,u,'gym','brock',2,2);
  perform public.battle_claim(lost);
  update public.battle_tickets set status='lost',turns=1,finished_at=now() where id=lost;
  if jsonb_array_length(public.battle_rankings('brock',20))<>1 then raise exception 'loss published'; end if;
  -- A later real claim by this player takes only their one best slot.
  insert into public.battle_tickets(id,user_id,kind,target,slot,seed) values(gen_random_uuid(),u,'gym','brock',3,3) returning id into lost;
  perform public.battle_claim(lost);
  update public.battle_tickets set status='won',turns=4,finished_at=now() where id=lost;
  result := public.battle_rankings('brock',20);
  if jsonb_array_length(result)<>1 or result->0->>'turns'<>'4' then raise exception 'best result not deduplicated %',result; end if;
  -- Legacy terminal tickets have no historical roster: never reconstruct one.
  insert into public.battle_tickets(user_id,kind,target,slot,seed,status,turns,finished_at) values(u,'gym','brock',4,4,'won',1,now());
  if jsonb_array_length(public.battle_rankings('brock',20))<>1 then raise exception 'legacy ticket manufactured snapshot'; end if;
  if has_table_privilege('authenticated','public.battle_rank_snapshots','SELECT') then raise exception 'private snapshots readable'; end if;
  if has_function_privilege('anon','public.battle_rankings(text,integer)','EXECUTE') then raise exception 'anon ranking access'; end if;
  if has_function_privilege('authenticated','public.battle_rank_capture()','EXECUTE') then raise exception 'internal capture executable'; end if;
  if not has_function_privilege('authenticated','public.battle_rankings(text,integer)','EXECUTE') then raise exception 'read RPC denied'; end if;
  -- A distinct viewer sees the public roster, never the owner's identities or snapshot table.
  -- These are synthetic SQL lifecycle fixtures, not engine-earned victories.
  declare
    viewer uuid := gen_random_uuid(); viewed jsonb;
  begin
    insert into auth.users(id) values(viewer);
    perform set_config('request.jwt.claim.sub', viewer::text, true);
    viewed := public.battle_rankings('brock',20);
    if jsonb_array_length(viewed) <> 1 or viewed->0->'roster' <> result->0->'roster' then
      raise exception 'second account cannot read published roster %', viewed;
    end if;
    if viewed::text like '%'||u::text||'%' or viewed::text like '%'||p::text||'%' then
      raise exception 'second account received private owner identity';
    end if;
    if exists(select 1 from public.pokemon_individuals where user_id=viewer) then
      raise exception 'reading rankings created owned Pokemon';
    end if;
  end;
  perform set_config('request.jwt.claim.sub','',true);
  begin
    perform public.battle_rankings('brock',20);
    raise exception 'anonymous call allowed';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'not_signed_in' then raise; end if;
  end;
end $$;
rollback;
