import { MOVES } from '../data/battle-data.mjs'
import { typeEffectiveness } from '../engine/damage.mjs'
import { ROLE_META, rolesForMember } from './roles.mjs'

const isFrontline = (role) => role === 'tank' || role === 'support'

function matchupEdge(mon, foes) {
  if (!foes?.length) return 0
  let score = 0
  for (const f of foes) {
    const atkBest = Math.max(
      0,
      ...(mon.moves ?? [])
        .map((m) => MOVES[typeof m === 'string' ? m : m?.id])
        .filter((mv) => mv && !mv.unsupported && mv.cls !== 'status')
        .map((mv) => typeEffectiveness(mv.type, f.types ?? ['normal']))
    )
    const defWorst = Math.max(1, ...(f.types ?? ['normal']).map((t) => typeEffectiveness(t, mon.types ?? ['normal'])))
    score += atkBest * 2 - defWorst
  }
  return score / foes.length
}

/**
 * Choose opening 1 (1v1/2v1) or 2 (2v2) Pokémon and assign role-based 3×3 grid coordinates.
 * Frontline (`tank`/`support`) takes `col: 0`; `brawler` shadows behind frontline in same lane (`col: 1`);
 * `ranged` takes `col: 2` on an open lane away from frontline.
 */
export function selectOpeningFormation(team, foes = [], mode = '2v2', config = null, { startCol = 1 } = {}) {
  const living = (team ?? []).filter((c) => c && !c.fainted)
  const count = mode === '1v1' ? 1 : Math.min(2, living.length)
  if (!count) return { activeUids: [], positions: {} }

  const withRoles = living.map((c, idx) => ({
    c,
    idx,
    role: rolesForMember(config, c.uid, c),
    edge: matchupEdge(c, foes),
  }))

  let chosen
  if (count === 1) {
    const ranked = [...withRoles].sort((a, b) => {
      const aFront = a.role.primary === 'tank' || a.role.primary === 'support' ? -3 : 0
      const bFront = b.role.primary === 'tank' || b.role.primary === 'support' ? -3 : 0
      return (b.edge + bFront) - (a.edge + aFront) || a.idx - b.idx
    })
    chosen = [ranked[0]]
  } else {
    let bestPair = [withRoles[0], withRoles[1]]
    let bestScore = -Infinity
    for (let i = 0; i < withRoles.length; i++) {
      for (let j = i + 1; j < withRoles.length; j++) {
        const a = withRoles[i], b = withRoles[j]
        const aFront = isFrontline(a.role.primary), bFront = isFrontline(b.role.primary)
        let s = a.edge + b.edge
        if (aFront !== bFront) s += 8 // ideal: 1 frontline + 1 carry
        else if (aFront && bFront) s -= 4 // avoid double passive frontline when carries exist
        if ((a.role.primary === 'tank' && b.role.primary === 'brawler') || (b.role.primary === 'tank' && a.role.primary === 'brawler')) s += 2
        if ((a.role.primary === 'support' && b.role.primary === 'ranged') || (b.role.primary === 'support' && a.role.primary === 'ranged')) s += 2
        if (s > bestScore) { bestScore = s; bestPair = [a, b] }
      }
    }
    chosen = bestPair
  }

  // Order frontline first so carry places relative to it
  chosen.sort((a, b) => (isFrontline(b.role.primary) ? 1 : 0) - (isFrontline(a.role.primary) ? 1 : 0))
  const positions = {}
  const foeLanes = (foes ?? []).map((f) => f.pos?.lane).filter((n) => Number.isInteger(n))
  const baseLane = chosen.length === 1 ? 1 : (foeLanes.includes(0) ? 0 : 1)

  if (chosen.length === 1) {
    const { c, role } = chosen[0]
    const col = ROLE_META[role.primary]?.col ?? startCol
    positions[c.uid] = { lane: 1, col }
    return { activeUids: [c.uid], positions }
  }

  const [first, second] = chosen
  const r1 = first.role.primary
  const r2 = second.role.primary
  const p1 = { lane: baseLane, col: ROLE_META[r1]?.col ?? startCol }
  let p2
  if (isFrontline(r1) && (r2 === 'brawler' || r2 === 'disruptor')) {
    p2 = { lane: p1.lane, col: 1 } // sheltered behind frontline in the same lane
  } else if (isFrontline(r1) && r2 === 'ranged') {
    const offLane = p1.lane === 0 ? 2 : p1.lane === 2 ? 0 : 2
    p2 = { lane: offLane, col: 2 } // furthest corner away from frontline
  } else if (r1 === 'brawler' && r2 === 'ranged') {
    p2 = { lane: p1.lane === 0 ? 2 : 0, col: 2 }
  } else {
    const altLane = p1.lane === 0 ? 2 : 0
    const col2 = ROLE_META[r2]?.col ?? startCol
    p2 = { lane: altLane, col: col2 }
  }
  if (`${p1.lane}:${p1.col}` === `${p2.lane}:${p2.col}`) {
    p2 = { lane: p1.lane === 0 ? 2 : 0, col: p2.col }
  }
  positions[first.c.uid] = p1
  positions[second.c.uid] = p2
  return { activeUids: chosen.map((x) => x.c.uid), positions }
}

/**
 * Compute optimal 3×3 landing cell for `incomingUid` entering active `slot` on `sideIdx` (0 or 1),
 * respecting surviving ally's role/cell and avoiding all `takenPositions`.
 */
export function planReplacementPlacement(state, incomingUid, slot, config = null, takenPositions = [], sideIdx = 0) {
  const side = state.sides?.[sideIdx]
  const incoming = side?.team?.find((m) => m.uid === incomingUid)
  const role = rolesForMember(config, incomingUid, incoming ?? {}).primary
  const wantedCol = ROLE_META[role]?.col ?? 1

  const occupied = new Set(takenPositions.filter(Boolean).map((p) => `${p.lane}:${p.col}`))
  const allies = (side?.active ?? [])
    .filter((_, idx) => idx !== slot)
    .map((uid) => side.team.find((m) => m.uid === uid))
    .filter((m) => m && !m.fainted)
  for (const a of allies) if (a.pos) occupied.add(`${a.pos.lane}:${a.pos.col}`)

  const partner = allies[0] ?? null
  const partnerRole = partner ? rolesForMember(config, partner.uid, partner).primary : null
  const candidates = []

  if (partner && partner.pos) {
    if (isFrontline(role) && !isFrontline(partnerRole)) {
      // Tank/Support steps right in front of an offensive partner's lane
      candidates.push({ lane: partner.pos.lane, col: 0 })
    } else if ((role === 'brawler' || role === 'disruptor') && isFrontline(partnerRole)) {
      // Brawler enters safely behind frontline partner
      if (partner.pos.col < 2) candidates.push({ lane: partner.pos.lane, col: partner.pos.col + 1 })
    } else if (role === 'ranged') {
      // Ranged avoids crowding partner's lane and prefers col 2
      for (const l of [0, 2, 1]) if (l !== partner.pos.lane) candidates.push({ lane: l, col: 2 })
    }
  }

  for (const col of [wantedCol, 1, 0, 2]) {
    for (const lane of [1, 0, 2]) candidates.push({ lane, col })
  }
  return candidates.find((p) => !occupied.has(`${p.lane}:${p.col}`)) ?? { lane: 1, col: 1 }
}
