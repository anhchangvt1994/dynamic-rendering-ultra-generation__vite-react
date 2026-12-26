-- Setting a move marks the moveset as chosen by the player, and nothing ever cleared that mark: putting the level-up moves back
-- (undo, or by hand) left a Pokémon that no longer learned new ones. When the four slots are the level-up moves again, in the
-- same order, nothing chosen is left, so they follow the level like before the first change.
do $$
declare
  v_old text := 'v_result := public.pokemon_build(p_individual);';
  v_def text := pg_get_functiondef('public.pokemon_set_move(uuid,uuid,smallint,text)'::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then raise exception 'pokemon_set_move changed shape'; end if;
  execute replace(v_def, v_old, $new$if public.pokemon_moves_of(p_individual, v_species, v_level, true)
     is not distinct from public.pokemon_moves_of(p_individual, v_species, v_level, false) then
    delete from public.pokemon_moveset where individual_id = p_individual;
    update public.pokemon_growth set moves_custom = false where individual_id = p_individual;
  end if;

  $new$ || v_old);
end $$;
