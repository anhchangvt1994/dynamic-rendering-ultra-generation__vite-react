-- Run only on an isolated fixture database AFTER held-items down SQL, inside a rollback transaction.
begin;
do $$
declare u uuid := gen_random_uuid(); p uuid := gen_random_uuid(); t uuid := gen_random_uuid(); snap jsonb;
begin
  insert into auth.users(id) values(u);
  perform set_config('request.jwt.claim.sub',u::text,true);
  insert into public.pokemon_species_base values(25,35,55,40,50,50,90,'medium',4,'[]') on conflict do nothing;
  insert into public.pokemon_individuals(id,user_id,pokemon_id,personality,appearance,potential)
    values(p,u,25,1,'{"v":3,"palette":"origin","shift":[[0,0,0],[0,0,0],[0,0,0]]}','{"stars":3}');
  insert into public.trainer_profiles(user_id,team) values(u,array[p]);
  insert into public.battle_tickets(id,user_id,kind,target,slot,seed) values(t,u,'gym','kanto-brock',1,1);
  perform public.battle_claim(t);
  select roster into snap from public.battle_rank_snapshots where ticket=t;
  if snap->0->>'species' <> '25' or snap->0->>'item' is not null then raise exception 'rollback snapshot invalid %',snap; end if;
  if (select status from public.battle_tickets where id=t)<>'playing' then raise exception 'claim failed'; end if;
end $$;
rollback;
