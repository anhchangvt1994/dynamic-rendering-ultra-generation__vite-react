-- Bind a confirmed transfer to its named donor; stale confirmations never choose a different Pokémon.
drop function public.pokemon_hold_item(uuid, text);
create function public.pokemon_hold_item(p_individual uuid, p_item text, p_from uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_cur text;
  v_have integer;
  v_from uuid;
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 7));
  select held_item into v_cur from public.pokemon_individuals where id = p_individual and user_id = v_user for update;
  if not found then raise exception 'not_owner' using errcode = 'P0001'; end if;
  if p_item is not null and not exists (select 1 from public.held_items where id = p_item) then
    raise exception 'unknown_item' using errcode = 'P0001';
  end if;
  if p_item is not distinct from v_cur then
    return jsonb_build_object('individual', p_individual, 'item', v_cur, 'returned', null, 'movedFrom', null);
  end if;
  if p_item is not null then
    if p_from is not null then
      select id into v_from from public.pokemon_individuals
        where id = p_from and user_id = v_user and held_item = p_item and id <> p_individual for update;
      if v_from is null then raise exception 'no_item' using errcode = 'P0001'; end if;
      update public.pokemon_individuals set held_item = null where id = v_from;
    else
      select count into v_have from public.held_bag where user_id = v_user and item_id = p_item for update;
      if coalesce(v_have, 0) >= 1 then
        if v_have = 1 then delete from public.held_bag where user_id = v_user and item_id = p_item;
        else update public.held_bag set count = count - 1 where user_id = v_user and item_id = p_item;
        end if;
      else
        -- Compatibility for older clients which did not send a donor.
        select id into v_from from public.pokemon_individuals
          where user_id = v_user and held_item = p_item and id <> p_individual limit 1 for update;
        if v_from is null then raise exception 'no_item' using errcode = 'P0001'; end if;
        update public.pokemon_individuals set held_item = null where id = v_from;
      end if;
    end if;
  end if;
  if v_cur is not null then
    insert into public.held_bag(user_id,item_id,count) values(v_user,v_cur,1)
      on conflict(user_id,item_id) do update set count = public.held_bag.count + 1;
  end if;
  update public.pokemon_individuals set held_item = p_item where id = p_individual;
  return jsonb_build_object('individual',p_individual,'item',p_item,'returned',v_cur,'movedFrom',v_from);
end;
$$;
revoke execute on function public.pokemon_hold_item(uuid,text,uuid) from public, anon;
grant execute on function public.pokemon_hold_item(uuid,text,uuid) to authenticated;
