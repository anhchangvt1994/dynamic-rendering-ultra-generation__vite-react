import { CLASSES } from './npc.mjs'
import { GYMS } from './data/gyms.mjs'
const npcIds=new Set(CLASSES.map(c=>c.id))
const leaderIds=new Set(GYMS.map(g=>g.id))
/** Verified sheet identities: class asset for generated NPCs, individual asset for each leader. */
export function characterSticker(kind,id){
 if(kind==='npc' && npcIds.has(id))return `/assets/map-characters/npc-${id}.webp`
 if(kind==='gym' && leaderIds.has(id))return `/assets/map-characters/leader-${id}.webp`
 return null
}
