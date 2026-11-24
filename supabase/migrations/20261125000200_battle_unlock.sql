-- Who can be challenged when (src/pages/MapPage/data/unlock.mjs; sqlParity.test.mjs keeps them equal).
-- Each region is a ladder; an opponent opens when the one before it is beaten, except the free ones.
create function public.battle_unlock()
returns jsonb language sql immutable set search_path = '' as $unlock$
  select $u${"order":{"kanto":["kanto-brock","kanto-misty","kanto-lt-surge","kanto-erika","kanto-koga","kanto-sabrina","kanto-blaine","kanto-giovanni","kanto-lorelei","kanto-bruno","kanto-agatha","kanto-lance","kanto-blue-champion"],"johto":["johto-falkner","johto-bugsy","johto-whitney","johto-morty","johto-chuck","johto-jasmine","johto-pryce","johto-clair","johto-will","johto-karen","johto-lance-champion"],"hoenn":["hoenn-roxanne","hoenn-brawly","hoenn-wattson","hoenn-flannery","hoenn-norman","hoenn-winona","hoenn-tate-liza","hoenn-wallace","hoenn-sidney","hoenn-phoebe","hoenn-glacia","hoenn-drake","hoenn-steven-champion"],"sinnoh":["sinnoh-roark","sinnoh-gardenia","sinnoh-maylene","sinnoh-crasher-wake","sinnoh-fantina","sinnoh-byron","sinnoh-candice","sinnoh-volkner","sinnoh-aaron","sinnoh-bertha","sinnoh-flint","sinnoh-lucian","sinnoh-cynthia-champion"],"unova":["unova-cilan","unova-lenora","unova-burgh","unova-elesa","unova-clay","unova-skyla","unova-brycen","unova-drayden","unova-shauntal","unova-marshal","unova-grimsley","unova-caitlin","unova-alder-champion"],"kalos":["kalos-viola","kalos-grant","kalos-korrina","kalos-ramos","kalos-clemont","kalos-valerie","kalos-olympia","kalos-wulfric","kalos-malva","kalos-siebold","kalos-wikstrom","kalos-drasna","kalos-diantha-champion"],"alola":["alola-hala","alola-olivia","alola-nanu","alola-hapu","alola-acerola","alola-kahili","alola-kukui-champion"],"galar":["galar-milo","galar-nessa","galar-kabu","galar-bea","galar-opal","galar-gordie","galar-piers","galar-raihan","galar-leon-champion"],"paldea":["paldea-katy","paldea-brassius","paldea-iono","paldea-kofu","paldea-larry","paldea-ryme","paldea-tulip","paldea-grusha","paldea-rika","paldea-poppy","paldea-hassel","paldea-geeta-champion"]},"free":["kanto-brock","kanto-koga","kanto-bruno","johto-falkner","johto-chuck","johto-karen","hoenn-roxanne","hoenn-norman","hoenn-phoebe","sinnoh-roark","sinnoh-fantina","sinnoh-bertha","unova-cilan","unova-clay","unova-marshal","kalos-viola","kalos-clemont","kalos-siebold","alola-hala","alola-hapu","alola-kahili","galar-milo","galar-opal","paldea-katy","paldea-larry","paldea-poppy"]}$u$::jsonb
$unlock$;

revoke execute on function public.battle_unlock() from public, anon, authenticated;

-- battle_issue: the same checks as before, plus the ladder
create or replace function public.battle_issue(p_kind text, p_target text, p_region text, p_zone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_slot bigint := public.battle_slot();
  v_id uuid;
  v_order jsonb;
  v_pos integer;
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_kind is null or p_kind not in ('gym', 'npc', 'pokemon') or p_target is null or p_target !~ '^[a-z0-9-]{1,64}$' then
    raise exception 'bad_target' using errcode = 'P0001';
  end if;
  if p_kind = 'pokemon' and (p_target !~ '^[0-9]{1,4}$' or p_target::integer not between 1 and 1025) then
    raise exception 'bad_target' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.battle_defeated where user_id = v_user and key = public.battle_key(p_kind, p_target, p_region, v_slot)) then
    raise exception 'defeated' using errcode = 'P0001';
  end if;
  if p_kind = 'gym' and not (public.battle_unlock()->'free' ? p_target) then
    select value into v_order from jsonb_each(public.battle_unlock()->'order') where value ? p_target;
    if v_order is null then raise exception 'bad_target' using errcode = 'P0001'; end if;
    select ordinality - 1 into v_pos from jsonb_array_elements_text(v_order) with ordinality where value = p_target;
    if v_pos > 0 and not exists (select 1 from public.battle_defeated where user_id = v_user and key = 'gym:' || (v_order->>(v_pos - 1))) then
      raise exception 'not_unlocked' using errcode = 'P0001';
    end if;
  end if;
  update public.battle_tickets set status = 'expired', finished_at = now() where user_id = v_user and status = 'open';
  insert into public.battle_tickets (user_id, kind, target, region, zone, slot, seed)
  values (v_user, p_kind, p_target, nullif(p_region, ''), nullif(p_zone, ''), v_slot,
    ('x' || substr(md5(gen_random_uuid()::text), 1, 8))::bit(32)::bigint)
  returning id into v_id;
  return jsonb_build_object('ticket', v_id);
end;
$$;
