import { REGIONS } from './data/regions.mjs'

const REGION_IDS = new Set(REGIONS.map(({ id }) => id))

export function regionFromMapUrl(search) {
  const region = new URLSearchParams(search).get('region')
  return REGION_IDS.has(region) ? region : null
}
