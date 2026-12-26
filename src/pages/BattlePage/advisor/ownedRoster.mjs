import { bondOf, canJoinTeam, slotsFor } from '../../MiniGamePage/minigame.mjs'
import { SEARCH } from './teamSearch.mjs'

const check = (signal) => { if (signal?.aborted) throw Object.assign(Error('Cancelled'),{code:'aborted'}) }
const fingerprint = (state) => JSON.stringify([state.account,state.active,state.teams])
const buildKey = (individual,build) => JSON.stringify([individual,build])
const activeRow = (state) => state.teams.find(t=>t.slot===state.active) ?? state.teams[0]

export async function loadOwnedRoster(deps,{signal}={}) {
  check(signal)
  const state=await deps.readState();check(signal)
  const ids=(activeRow(state)?.members??[]).filter(Boolean)
  const people=new Map(state.individuals.map(i=>[i.id,i]))
  if(ids.some(id=>!people.has(id))) throw Error('Đội hình đã đổi hoặc Pokémon không còn trong tài khoản.')
  // Current members first, then one of each species before duplicate species; deterministic and bounded.
  const remaining=state.individuals.filter(i=>!ids.includes(i.id)).sort((a,b)=>a.speciesId-b.speciesId||a.id.localeCompare(b.id))
  const seen=new Set(ids.map(id=>people.get(id).speciesId)),first=[],duplicates=[]
  for(const i of remaining){if(seen.has(i.speciesId))duplicates.push(i);else{seen.add(i.speciesId);first.push(i)}}
  const selected=[...ids.map(id=>people.get(id)),...first,...duplicates].slice(0,SEARCH.builds)
  const builds=new Map(),pool=[],skipped=[]
  let cursor=0
  await Promise.all(Array.from({length:SEARCH.concurrency},async()=>{
    while(cursor<selected.length){check(signal);const i=selected[cursor++]
      try{const build=await deps.fetchBuild(i.id);check(signal);builds.set(i.id,build)}
      catch(e){if(signal?.aborted||ids.includes(i.id))throw e;skipped.push(i.id)}
    }
  }))
  for(const i of selected){
    const build=builds.get(i.id);if(!build)continue
    const admitted=ids.includes(i.id)||canJoinTeam({trainerLevel:state.trainerLevel,bond:bondOf(state.cares[i.id]?.affection??0),pokemonLevel:build.level})
    if(!admitted)continue
    try{pool.push(await deps.convert(i,build))}catch(e){if(ids.includes(i.id))throw e;skipped.push(i.id)}
    check(signal)
  }
  const current=ids.map(id=>pool.find(c=>c.uid===id))
  if(current.some(c=>!c))throw Error('Không tải đủ build đội hiện tại.')
  const snapshot={state:fingerprint(state),account:state.account,active:state.active,builds:Object.fromEntries(selected.filter(i=>builds.has(i.id)).map(i=>[i.id,buildKey(i,builds.get(i.id))]))}
  return {current,pool,slots:slotsFor(state.trainerLevel),snapshot,ownedCount:state.individuals.length,loadedCount:builds.size,skipped,truncated:selected.length<state.individuals.length}
}

export async function applySuggestedTeam(deps,snapshot,ids,{signal}={}) {
  check(signal)
  const state=await deps.readState();check(signal)
  if(fingerprint(state)!==snapshot.state)throw Error('Đội hình hoặc tài khoản đã đổi. Hãy tìm lại phương án.')
  if(!ids.length||ids.length>slotsFor(state.trainerLevel)||new Set(ids).size!==ids.length)throw Error('Đội đề xuất không hợp lệ.')
  const original=(activeRow(state)?.members??[]).filter(Boolean)
  for(const id of new Set([...original,...ids])){
    const individual=state.individuals.find(i=>i.id===id)
    if(!individual)throw Error('Pokémon không còn trong tài khoản.')
    const build=await deps.fetchBuild(id);check(signal)
    if(buildKey(individual,build)!==snapshot.builds[id])throw Error('Build Pokémon đã đổi. Hãy tìm lại phương án.')
    if(!original.includes(id)&&!canJoinTeam({trainerLevel:state.trainerLevel,bond:bondOf(state.cares[id]?.affection??0),pokemonLevel:build.level}))throw Error('Pokémon chưa đủ điều kiện vào đội.')
  }
  const latest=await deps.readState();check(signal)
  if(fingerprint(latest)!==snapshot.state)throw Error('Đội hình hoặc tài khoản đã đổi trong lúc kiểm tra. Hãy tìm lại phương án.')
  const teams=latest.teams.some(t=>t.slot===latest.active)
    ? latest.teams.map(t=>t.slot===latest.active?{...t,members:[...ids]}:t)
    : [...latest.teams,{slot:latest.active,name:`Đội ${latest.active}`,members:[...ids]}]
  return deps.save(teams,latest.active)
}
