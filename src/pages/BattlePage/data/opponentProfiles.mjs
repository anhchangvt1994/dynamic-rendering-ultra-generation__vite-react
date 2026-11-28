import { suggestRolesFor } from '../auto/roles.mjs'
import { GYMS } from '../../MapPage/data/gyms.mjs'

// All 34 NPC classes explicitly profiled with signature types, preferred tactical role template, and iconic species.
export const CLASS_PROFILES = {
  'bug-catcher': { types: ['bug'], roles: ['disruptor', 'brawler', 'ranged'], prefer: [12, 15, 123, 214] },
  fisher: { types: ['water'], roles: ['ranged', 'tank', 'brawler'], prefer: [130, 121, 99, 131] },
  swimmer: { types: ['water'], roles: ['brawler', 'ranged', 'support'], prefer: [55, 73, 134, 184] },
  hiker: { types: ['rock', 'ground'], roles: ['tank', 'brawler', 'disruptor'], prefer: [76, 112, 208, 248] },
  camper: { types: ['grass', 'bug'], roles: ['support', 'brawler', 'ranged'], prefer: [45, 71, 214, 389] },
  picnicker: { types: ['grass', 'normal'], roles: ['support', 'ranged', 'tank'], prefer: [103, 182, 36, 143] },
  youngster: { types: ['normal'], roles: ['brawler', 'disruptor', 'ranged'], prefer: [20, 128, 143, 474] },
  lass: { types: ['normal', 'fairy'], roles: ['ranged', 'support', 'disruptor'], prefer: [36, 40, 282, 700] },
  'ace-trainer': { types: ['dragon', 'fighting', 'electric'], roles: ['brawler', 'ranged', 'tank'], prefer: [149, 448, 376, 445] },
  breeder: { types: ['normal', 'grass'], roles: ['support', 'tank', 'ranged'], prefer: [242, 113, 197, 531] },
  ranger: { types: ['grass', 'flying'], roles: ['ranged', 'support', 'brawler'], prefer: [18, 123, 254, 663] },
  scientist: { types: ['electric', 'steel'], roles: ['ranged', 'disruptor', 'tank'], prefer: [82, 101, 462, 137] },
  psychic: { types: ['psychic'], roles: ['ranged', 'disruptor', 'support'], prefer: [65, 97, 196, 282] },
  'black-belt': { types: ['fighting'], roles: ['brawler', 'tank', 'brawler'], prefer: [68, 106, 107, 448] },
  sailor: { types: ['water', 'fighting'], roles: ['brawler', 'tank', 'ranged'], prefer: [62, 130, 131, 68] },
  biker: { types: ['poison', 'dark'], roles: ['disruptor', 'brawler', 'tank'], prefer: [110, 89, 169, 452] },
  rocker: { types: ['electric'], roles: ['ranged', 'disruptor', 'brawler'], prefer: [26, 101, 125, 466] },
  gentleman: { types: ['normal', 'electric'], roles: ['tank', 'support', 'ranged'], prefer: [59, 53, 135, 143] },
  lady: { types: ['fairy', 'grass'], roles: ['support', 'ranged', 'disruptor'], prefer: [38, 182, 468, 700] },
  collector: { types: ['psychic', 'ghost', 'rock'], roles: ['disruptor', 'tank', 'ranged'], prefer: [94, 132, 302, 442] },
  'ruin-maniac': { types: ['rock', 'ground'], roles: ['tank', 'brawler', 'disruptor'], prefer: [141, 139, 344, 450] },
  miner: { types: ['rock', 'steel'], roles: ['tank', 'brawler', 'disruptor'], prefer: [76, 208, 306, 530] },
  birdkeeper: { types: ['flying'], roles: ['ranged', 'brawler', 'support'], prefer: [18, 22, 85, 398] },
  'dragon-tamer': { types: ['dragon'], roles: ['brawler', 'ranged', 'tank'], prefer: [149, 330, 373, 445] },
  skier: { types: ['ice'], roles: ['ranged', 'tank', 'disruptor'], prefer: [87, 91, 124, 131] },
  surfer: { types: ['water'], roles: ['ranged', 'brawler', 'support'], prefer: [26, 121, 134, 230] },
  gardener: { types: ['grass'], roles: ['support', 'disruptor', 'ranged'], prefer: [45, 71, 407, 465] },
  photographer: { types: ['electric', 'flying'], roles: ['disruptor', 'ranged', 'support'], prefer: [26, 121, 479, 587] },
  backpacker: { types: ['normal', 'ground'], roles: ['tank', 'brawler', 'support'], prefer: [143, 217, 232, 508] },
  cook: { types: ['normal', 'fire'], roles: ['support', 'tank', 'brawler'], prefer: [143, 108, 241, 820] },
  'fairy-tale': { types: ['fairy', 'ghost'], roles: ['support', 'disruptor', 'ranged'], prefer: [36, 282, 303, 778] },
  stargazer: { types: ['psychic', 'fairy'], roles: ['ranged', 'support', 'disruptor'], prefer: [36, 121, 337, 338] },
  diver: { types: ['water', 'ice'], roles: ['tank', 'ranged', 'brawler'], prefer: [87, 91, 131, 369] },
  artist: { types: ['normal', 'grass', 'fairy'], roles: ['disruptor', 'support', 'ranged'], prefer: [235, 196, 407, 700] },
}

export const LEADER_SIGNATURES = {
  'kanto-brock': { ace: 248, roles: ['tank', 'brawler', 'disruptor', 'ranged'] },
  'kanto-misty': { ace: 121, roles: ['ranged', 'support', 'brawler', 'tank'] },
  'kanto-lt-surge': { ace: 26, roles: ['brawler', 'disruptor', 'ranged', 'tank'] },
  'kanto-erika': { ace: 45, roles: ['support', 'disruptor', 'ranged', 'tank'] },
  'kanto-koga': { ace: 110, roles: ['disruptor', 'tank', 'brawler', 'ranged'] },
  'kanto-sabrina': { ace: 65, roles: ['ranged', 'disruptor', 'support', 'brawler'] },
  'kanto-blaine': { ace: 59, roles: ['brawler', 'ranged', 'disruptor', 'tank'] },
  'kanto-giovanni': { ace: 112, roles: ['tank', 'brawler', 'disruptor', 'ranged'] },
  'kanto-lorelei': { ace: 131, roles: ['tank', 'ranged', 'support', 'disruptor', 'brawler'] },
  'kanto-bruno': { ace: 68, roles: ['brawler', 'tank', 'brawler', 'disruptor', 'ranged'] },
  'kanto-agatha': { ace: 94, roles: ['disruptor', 'ranged', 'tank', 'support', 'brawler'] },
  'kanto-lance': { ace: 149, roles: ['brawler', 'ranged', 'tank', 'disruptor', 'ranged'] },
  'kanto-blue-champion': { ace: 6, roles: ['tank', 'ranged', 'brawler', 'disruptor', 'support', 'ranged'] },
}

/** Resolve themed types, preferred roster anchors, and role templates for an NPC class or Gym/League leader. */
export function opponentProfile(kind, id, cls = null) {
  if (kind === 'npc') {
    return CLASS_PROFILES[cls] ?? CLASS_PROFILES['ace-trainer']
  }
  if (kind === 'gym') {
    const sig = LEADER_SIGNATURES[id]
    const gym = GYMS.find((g) => g.id === id)
    const types = gym ? [gym.type] : ['normal']
    const defaultRoles = gym?.kind === 'champion'
      ? ['tank', 'brawler', 'ranged', 'disruptor', 'support', 'ranged']
      : gym?.kind === 'elite4'
        ? ['tank', 'ranged', 'brawler', 'disruptor', 'support', 'brawler']
        : ['tank', 'brawler', 'ranged', 'disruptor']
    return {
      types,
      prefer: sig?.ace ? [sig.ace] : [],
      roles: sig?.roles ?? defaultRoles,
    }
  }
  return { types: [], prefer: [], roles: ['brawler'] }
}

/** Build enemy tactical role map `{ [uid]: { primary, secondary } }` aligned with each unit's stats/moves and class archetype. */
export function buildOpponentRoles(team, profileRoles = []) {
  const out = {}
  team.forEach((c, idx) => {
    const base = suggestRolesFor(c)
    const targetRole = profileRoles[idx]
    out[c.uid] = targetRole && targetRole !== base.primary
      ? { primary: targetRole, secondary: base.primary }
      : base
  })
  return out
}
