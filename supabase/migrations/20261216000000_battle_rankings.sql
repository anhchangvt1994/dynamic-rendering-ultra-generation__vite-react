-- Client-reported rankings: immutable owned roster at claim, never proof of engine execution.
create table public.battle_rank_snapshots (
  ticket uuid primary key references public.battle_tickets(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  target text not null,
  roster jsonb not null,
  captured_at timestamptz not null default now()
);
alter table public.battle_rank_snapshots enable row level security;
revoke all on public.battle_rank_snapshots from public, anon, authenticated;
create index battle_rank_snapshots_target on public.battle_rank_snapshots(target,user_id);

create function public.battle_rank_capture() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  v_id uuid; v_build jsonb; v_item text; v_roster jsonb := '[]';
begin
  if new.status <> 'playing' or old.status <> 'open' or new.kind <> 'gym' then return new; end if;
  -- Claim is caller-scoped. No capture from administrative updates or legacy terminal tickets.
  if new.user_id is distinct from auth.uid() then return new; end if;
  foreach v_id in array coalesce(new.team,'{}'::uuid[]) loop
    if jsonb_array_length(v_roster)>=6 then exit; end if;
    -- Row JSON keeps the optional held-item feature removable without breaking claims.
    select to_jsonb(i)->>'held_item' into v_item from public.pokemon_individuals i where id=v_id and user_id=new.user_id;
    if not found then continue; end if;
    v_build := public.pokemon_build(v_id);
    v_roster := v_roster || jsonb_build_array(jsonb_build_object(
      'species',(v_build->>'species')::integer,'level',(v_build->>'level')::integer,
      'moves',v_build->'moves','item',v_item));
  end loop;
  if jsonb_array_length(v_roster)>0 then
    insert into public.battle_rank_snapshots(ticket,user_id,target,roster)
      values(new.id,new.user_id,new.target,v_roster) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.battle_rank_capture() from public,anon,authenticated;
create trigger battle_rank_capture after update of status on public.battle_tickets
for each row execute function public.battle_rank_capture();

create function public.battle_rankings(p_target text,p_limit integer default 20)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_rows jsonb;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_target is null or p_target !~ '^[a-z0-9-]{1,64}$' then raise exception 'bad_target'; end if;
  select coalesce(jsonb_agg(x.entry order by x.turns,x.finished_at,x.ticket),'[]'::jsonb) into v_rows
  from (
    select best.turns,best.finished_at,best.ticket,jsonb_build_object(
      'id',best.ticket,'turns',best.turns,'finishedAt',best.finished_at,'roster',best.roster,
      'rosterDay',best.roster_day,'rosterVersion',best.roster_version,'verification','client-reported') as entry
    from (
      select distinct on (s.user_id) s.ticket,s.roster,t.turns,t.finished_at,t.roster_day,t.roster_version
      from public.battle_rank_snapshots s join public.battle_tickets t on t.id=s.ticket
      where s.target=p_target and t.kind='gym' and t.status='won' and t.turns between 1 and 200
      order by s.user_id,t.turns,t.finished_at,s.ticket
    ) best order by best.turns,best.finished_at,best.ticket
    limit greatest(1,least(coalesce(p_limit,20),50))
  ) x;
  return v_rows;
end $$;
revoke all on function public.battle_rankings(text,integer) from public,anon;
grant execute on function public.battle_rankings(text,integer) to authenticated;
