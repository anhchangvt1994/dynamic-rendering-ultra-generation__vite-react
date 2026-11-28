// Map-only eligibility & earned-emblem display. Server unlock rules and battle_badges remain authoritative.
export function challengeMarker(kind, id, states, defeated = null) {
  if (kind !== 'gym' && kind !== 'npc') return null
  if (defeated?.has?.(`${kind}:${id}`)) return 'won'
  if (kind === 'gym') return states?.get(id) ? 'locked' : 'open'
  return 'open'
}

/** Enamel-style symbolic markers matching the diorama art: no lock or sword icons. */
export function markerGlyph(state, kind = 'gym', gymKind = 'gym') {
  if (!state) return null
  if (state === 'locked') return 'subdued'
  if (state === 'won') {
    if (kind === 'npc') return 'medal'
    return gymKind === 'elite4' || gymKind === 'champion' ? 'stamp' : 'badge'
  }
  return kind === 'npc' ? 'crest' : 'type'
}

/** Offset cleanly above-right of the character so the sticker's face is never obscured. */
export function challengeCueGeometry(width, height, state) {
  return {
    ringScale: width * (state === 'locked' ? 0.86 : state === 'won' ? 0.96 : 1.04),
    iconScale: width * (state === 'locked' ? 0.38 : 0.48),
    iconX: width * 0.34,
    iconY: height * 0.92,
  }
}

export function challengeVisual(state, reduced, phase) {
  if (state === 'locked') return { ringScale: 0.86, ringOpacity: 0.18, iconOpacity: 0.62 }
  if (state === 'won') return { ringScale: 0.96, ringOpacity: 0.45, iconOpacity: 1 }
  const pulse = reduced ? 1 : 1 + Math.sin(phase) * 0.08
  return { ringScale: pulse, ringOpacity: reduced ? 0.5 : 0.4 + 0.18 * Math.sin(phase), iconOpacity: 0.98 }
}
