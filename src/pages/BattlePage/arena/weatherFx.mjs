import { ramp } from '../fx/moveFx.mjs'

const SAND = ramp('#d9b36a')

/** The looping backdrop effects of a weather ([{ id, palette? }]); [] for clear skies. */
export function weatherEffects(weather) {
  switch (weather) {
    case 'rain': return [{ id: 'weather/rain' }]
    case 'snow': return [{ id: 'weather/snow' }]
    case 'sun': return [{ id: 'weather/god-rays' }]
    case 'sand': return [{ id: 'weather/fog', palette: SAND }]
    default: return []
  }
}

const TINT = { electric: '#ffd24a', grassy: '#5fe39a', misty: '#ff9ad8', psychic: '#c79bff' }
/** The colour a terrain gives the edge of every cell. */
export const terrainTint = (terrain) => TINT[terrain] ?? null
