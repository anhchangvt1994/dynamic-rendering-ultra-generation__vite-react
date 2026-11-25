-- S4: per-account default Auto Battle (APK) configuration stored on trainer_profiles.

alter table public.trainer_profiles
  add column if not exists battle_auto jsonb not null default '{}'::jsonb;

create or replace function public.battle_auto_get()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_cfg jsonb;
begin
  if v_user is null then
    raise exception 'not_signed_in' using errcode = 'P0001';
  end if;
  insert into public.trainer_profiles (user_id) values (v_user) on conflict do nothing;
  select coalesce(battle_auto, '{}'::jsonb) into v_cfg
    from public.trainer_profiles
    where user_id = v_user;
  return coalesce(v_cfg, '{}'::jsonb);
end;
$$;

create or replace function public.battle_auto_set(p_config jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not_signed_in' using errcode = 'P0001';
  end if;
  if p_config is null or jsonb_typeof(p_config) <> 'object' then
    raise exception 'bad_auto_config' using errcode = 'P0001';
  end if;
  if coalesce(p_config->>'v', '') <> '1' then
    raise exception 'bad_auto_version' using errcode = 'P0001';
  end if;
  if octet_length(p_config::text) > 16384 then
    raise exception 'auto_config_too_large' using errcode = 'P0001';
  end if;
  insert into public.trainer_profiles (user_id, battle_auto)
    values (v_user, p_config)
    on conflict (user_id) do update set battle_auto = excluded.battle_auto;
  return p_config;
end;
$$;

revoke execute on function public.battle_auto_get(), public.battle_auto_set(jsonb) from public, anon;
grant execute on function public.battle_auto_get(), public.battle_auto_set(jsonb) to authenticated;
