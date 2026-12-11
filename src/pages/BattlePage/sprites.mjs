import { SPECIES } from './data/battle-data.mjs'
import { getPokemonAltImage, getPokemonImage, getPokemonSprite } from '../PokemonPage/navigation.mjs'

const SHOWDOWN = 'https://play.pokemonshowdown.com/sprites'

/** Showdown's file id for a species ("mr-mime" → "mrmime"); null when we do not know it. */
export const showdownId = (speciesId) => SPECIES[speciesId]?.sd ?? null

const unique = (list) => [...new Set(list.filter(Boolean))]

/** Pixel sprite urls for a cell, best first: Showdown's animated gif, then the static PokéAPI sprite. */
export function spriteChain(speciesId, side = 'front') {
  const sd = showdownId(speciesId)
  const dir = side === 'back' ? 'ani-back' : 'ani'
  return unique([sd && `${SHOWDOWN}/${dir}/${sd}.gif`, getPokemonSprite(speciesId)])
}

/** Avatar urls, best first: our animated webp, the artwork on two hosts, then the 2 KB sprite. */
export const avatarChain = (speciesId) =>
  unique([`/api/image/${speciesId}.webp`, getPokemonImage(speciesId), getPokemonAltImage(speciesId), getPokemonSprite(speciesId)])

/** Still pictures only, best first: the official artwork, its mirror host, then the 96px sprite. */
export const staticChain = (speciesId) => unique([getPokemonImage(speciesId), getPokemonAltImage(speciesId), getPokemonSprite(speciesId)])

/** Compact animation for small battle fields; old uploads retain the desktop fallback. */
export const cellChain = (speciesId, { mobile = typeof DeviceInfo !== 'undefined' && (DeviceInfo?.isMobile === true || DeviceInfo?.isMobile === 'true') } = {}) =>
  unique([mobile && `/api/image/mobile/${speciesId}.webp`, `/api/image/${speciesId}.webp`, ...staticChain(speciesId)])

const browserLoader = (url) =>
  new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(true)
    img.onerror = () => resolve(false)
    img.src = url
  })

/** Our own server's picture is the one we want: it gets longer than a third-party host before the chain moves on. */
const OWN = '/api/image/'
const OWN_TIMEOUT_MS = 12000
const OTHER_TIMEOUT_MS = 4000

/**
 * The first preferred url that loads; optionally shows a small preview while waiting.
 * @param {string[]} urls
 * @param {{loader?: (url: string) => Promise<unknown>, timeoutMs?: number, onPreview?: (url: string) => void}} options
 */
export async function preload(urls, { loader = browserLoader, timeoutMs, onPreview } = {}) {
  // The last fallback is the tiny sprite. Show it without waiting for a large animation,
  // then upgrade in preferred order. Do not let a late preview overwrite the final image.
  let finished = false
  if (onPreview && urls.length > 1) {
    Promise.resolve().then(() => loader(urls.at(-1))).then((ok) => {
      if (ok && !finished) onPreview(urls.at(-1))
    }).catch(() => {})
  }
  for (const url of urls) {
    let timer
    const limit = timeoutMs ?? (url.startsWith(OWN) ? OWN_TIMEOUT_MS : OTHER_TIMEOUT_MS)
    const ok = await Promise.race([
      Promise.resolve().then(() => loader(url)).catch(() => false),
      new Promise((resolve) => { timer = setTimeout(() => resolve(false), limit) }),
    ])
    clearTimeout(timer)
    if (ok) { finished = true; return url }
  }
  finished = true
  return null
}

/**
 * Start fetching our /api/image picture of every species at once and resolve when they are all in, or after `waitMs`
 * (the rest keep loading and the browser cache hands them to the cells). Never rejects. Used while the battle is
 * still on its loading screen, so the board opens with its pictures instead of filling in one by one.
 */
export function warmArt(speciesIds, { loader = browserLoader, waitMs = 3000 } = {}) {
  let timer
  const loads = [...new Set(speciesIds)].filter(Boolean).map((id) => Promise.resolve().then(() => loader(`${OWN}${id}.webp`)).catch(() => false))
  return Promise.race([Promise.all(loads), new Promise((resolve) => { timer = setTimeout(resolve, waitMs) })]).then(() => { clearTimeout(timer) })
}
