-- Undo 20261226000100: a moveset stays marked as chosen even when it equals the level-up moves. No data changes.
do $$
declare
  v_def text := pg_get_functiondef('public.pokemon_set_move(uuid,uuid,smallint,text)'::regprocedure);
  v_from integer := position('if public.pokemon_moves_of(p_individual, v_species, v_level, true)' in v_def);
  v_to integer := position('v_result := public.pokemon_build(p_individual);' in v_def);
begin
  if v_from = 0 or v_to < v_from then raise exception 'pokemon_set_move changed shape'; end if;
  execute left(v_def, v_from - 1) || substr(v_def, v_to);
end $$;
