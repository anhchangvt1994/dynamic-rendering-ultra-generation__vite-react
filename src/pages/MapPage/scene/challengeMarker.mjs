// The map-only eligibility display. The info card and server authorization still use the shared lockOf rule.
export function challengeMarker(kind, id, states) {
  if (kind !== 'gym') return null
  return states?.get(id) ? 'locked' : 'open'
}

/** Small, restrained ground halo. A phase in radians is supplied by the billboard's deterministic id phase. */
export function markerGlyph(state) {
  return state === 'open' ? 'sword' : state === 'locked' ? 'lock' : null
}

export function challengeCueGeometry(width, height, state) {
  return {
    ringScale: width * (state === 'locked' ? 0.86 : 1.04),
    iconScale: width * (state === 'locked' ? 0.42 : 0.54),
    iconY: height * 0.98,
  }
}

export function challengeVisual(state, reduced, phase) {
  if (state === 'locked') return { ringScale: 0.86, ringOpacity: 0.18, iconOpacity: 0.56 }
  const pulse = reduced ? 1 : 1 + Math.sin(phase) * 0.08
  return { ringScale: pulse, ringOpacity: reduced ? 0.5 : 0.4 + 0.18 * Math.sin(phase), iconOpacity: 0.96 }
}

