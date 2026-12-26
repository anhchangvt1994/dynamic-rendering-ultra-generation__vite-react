import { getSupabase } from 'app/supabase/client'
import { fetchIndividuals } from 'pages/BagPage/individuals/individualStore'
import { readTeams, readStatus, readCares, saveTeams } from 'pages/MiniGamePage/client.mjs'
import { fetchBuild, fetchLearnset } from 'pages/MyPokemonPage/build/client.mjs'
import { membersToCombatants } from '../loadTeam.mjs'
import { loadOwnedRoster, applySuggestedTeam } from './ownedRoster.mjs'

export async function ownedRosterDeps() {
  const supabase=await getSupabase()
  const deps={mode:'server',supabase}
  const learnsets=new Map()
  return {
    async readState(){
      const {data,error}=await supabase.auth.getUser()
      if(error||!data.user)throw Error('Đăng nhập để phân tích Pokémon sở hữu.')
      const [teams,status,cares,individuals]=await Promise.all([readTeams(deps),readStatus(deps),readCares(deps),fetchIndividuals('server',null)])
      return {account:data.user.id,teams:teams.rows,active:teams.active,trainerLevel:status.trainer.level,cares,individuals}
    },
    fetchBuild:(id)=>fetchBuild(deps,id),
    async convert(individual,build){
      const sp=individual.speciesId
      if(!learnsets.has(sp))learnsets.set(sp,fetchLearnset(deps,sp))
      const { learnset }=await learnsets.get(sp)
      return membersToCombatants([individual.id],new Map([[individual.id,individual]]),new Map([[individual.id,build]]),(id)=>`#${id}`,new Map([[sp,learnset]]))[0]
    },
    save:(teams,active)=>saveTeams(deps,teams,active),
  }
}
export async function loadPlayerRoster(options){return loadOwnedRoster(await ownedRosterDeps(),options)}
export async function applyPlayerSuggestion(snapshot,ids,options){return applySuggestedTeam(await ownedRosterDeps(),snapshot,ids,options)}
