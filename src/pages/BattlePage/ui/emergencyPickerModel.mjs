import { TYPE_DATA } from '../../../components/pokemon-page/type-data.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { energyCost } from '../engine/constants.mjs'

export const pickerKey = ({ uid, species, revision }) => `${uid ?? ''}:${species ?? 0}:${revision ?? 0}`

export function defaultEmergencySlot(moves = []) {
  const max = Math.min(4, moves.length)
  if (max <= 0) return 0
  const statusIdx = moves.slice(0, max).findIndex((m) => MOVES[m.id]?.cls === 'status')
  return statusIdx >= 0 ? statusIdx : max - 1
}

export function filterCandidates(candidates = [], query = '') {
  const q = String(query ?? '').trim().toLowerCase()
  return [...candidates]
    .map((id) => {
      const m = MOVES[id]
      if (!m) return null
      const t = TYPE_DATA[m.type]
      return {
        id,
        name: m.name ?? id,
        type: m.type,
        typeLabel: t?.label ?? m.type,
        typeColor: t?.color ?? '#9fa19f',
        power: m.power || null,
        accuracy: m.acc,
        energyCost: energyCost(m.pp),
      }
    })
    .filter((item) => {
      if (!item) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.typeLabel.toLowerCase().includes(q)
      )
    })
    .sort((a, b) => (b.power ?? 0) - (a.power ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

export function canConfirmEmergency({ eligible, candidates, slot, moveId, busy, loading, error, key, activeKey, submittedKey }) {
  if (!eligible || busy || loading || error) return false
  if (!key || key !== activeKey || submittedKey === key) return false
  if (!Number.isInteger(slot) || slot < 0 || slot >= 4) return false
  return Array.isArray(candidates) && candidates.includes(moveId)
}

export function emergencyBadgeFor(record, slotIndex) {
  if (!record || record.slot !== slotIndex) return null
  return { from: record.from, to: record.to, label: 'Tạm thời' }
}

export function postSwapChoice({ moves = [], energy = 0, newMove, currentTarget = null, foes = [] }) {
  const canPay = (id) => {
    const m = moves.find((x) => x.id === id)
    if (!m) return false
    const cost = m.energyCost ?? energyCost(MOVES[id]?.pp ?? 10)
    return energy >= cost
  }
  const picked = canPay(newMove) ? newMove : (moves.find((x) => canPay(x.id))?.id ?? null)
  const target = currentTarget && foes.some((f) => f.uid === currentTarget) ? currentTarget : (foes[0]?.uid ?? null)
  return { move: picked, path: [], target, switch: null }
}
