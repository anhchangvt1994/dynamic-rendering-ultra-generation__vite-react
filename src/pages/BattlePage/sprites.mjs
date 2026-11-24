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

/** Field-cell pictures: our /api/image first, then the still ones. */
export const cellChain = (speciesId) => unique([`/api/image/${speciesId}.webp`, ...staticChain(speciesId)])

const browserLoader = (url) =>
  new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(true)
    img.onerror = () => resolve(false)
    img.src = url
  })

/** The first url in `urls` that loads (null if none): each gets `timeoutMs`, and a failing loader just moves on. */
export async function preload(urls, { loader = browserLoader, timeoutMs = 4000 } = {}) {
  for (const url of urls) {
    let timer
    const ok = await Promise.race([
      Promise.resolve().then(() => loader(url)).catch(() => false),
      new Promise((resolve) => { timer = setTimeout(() => resolve(false), timeoutMs) }),
    ])
    clearTimeout(timer)
    if (ok) return url
  }
  return null
}
