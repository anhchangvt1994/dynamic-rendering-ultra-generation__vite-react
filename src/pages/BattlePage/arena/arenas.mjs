import { defaultFieldForArena } from '../engine/field.mjs'

/**
 * The eight battlefields. tile = [top face, bottom face, edge] of a cell on the player's side, foeTile the same for
 * the opponent's side; sky = two colours for the backdrop; props = scenery drawn behind the field.
 */
export const ARENAS = {
  grass: {
    surface: 'grass',
    name: 'Đồng cỏ', sky: ['#9fdcff', '#eaffd0'], tile: ['#d8f2a8', '#a8d86a', '#5f9a2a'], foeTile: ['#c8ecb8', '#8fcf7a', '#4f8a3a'],
    props: [{ kind: 'tree', x: 0.08, s: 1 }, { kind: 'tuft', x: 0.3, s: 0.6 }, { kind: 'flower', x: 0.62, s: 0.6 }, { kind: 'tree', x: 0.92, s: 1.1 }], ambient: 'weather/falling-leaves',
  },
  water: {
    surface: 'water',
    name: 'Hồ nước', sky: ['#7fd0ff', '#d6f1ff'], tile: ['#cfeeff', '#8fd0f5', '#3b82c4'], foeTile: ['#bfe3ff', '#7fbdf0', '#2f6fb4'],
    props: [{ kind: 'wave', x: 0.1, s: 1 }, { kind: 'reed', x: 0.34, s: 0.8 }, { kind: 'lily', x: 0.66, s: 0.7 }, { kind: 'wave', x: 0.9, s: 1 }], ambient: 'weather/clouds',
  },
  desert: {
    surface: 'sand',
    name: 'Sa mạc', sky: ['#ffd9a0', '#fff1d0'], tile: ['#f6dfa8', '#e8c47a', '#b98a3a'], foeTile: ['#f2d49a', '#e0b66a', '#a87a2a'],
    props: [{ kind: 'cactus', x: 0.1, s: 1 }, { kind: 'dune', x: 0.38, s: 1.2 }, { kind: 'rock', x: 0.64, s: 0.7 }, { kind: 'cactus', x: 0.9, s: 0.8 }], ambient: 'weather/god-rays',
  },
  snow: {
    surface: 'snow',
    name: 'Núi tuyết', sky: ['#cfe9ff', '#f4fbff'], tile: ['#ffffff', '#dcecfa', '#8fb4d8'], foeTile: ['#f2f8ff', '#cfe2f5', '#7aa2c8'],
    props: [{ kind: 'pine', x: 0.08, s: 1.1 }, { kind: 'iceberg', x: 0.36, s: 0.9 }, { kind: 'snowman', x: 0.66, s: 0.6 }, { kind: 'pine', x: 0.92, s: 1 }], ambient: 'weather/snow',
  },
  volcano: {
    surface: 'lava',
    name: 'Núi lửa', sky: ['#ff9a5a', '#ffe6c4'], tile: ['#e9a77c', '#c97a52', '#6b3a28'], foeTile: ['#e39a70', '#bf6c46', '#5e3222'],
    props: [{ kind: 'volcano', x: 0.12, s: 1.3 }, { kind: 'lava', x: 0.4, s: 0.9 }, { kind: 'rock', x: 0.66, s: 0.8 }, { kind: 'lava', x: 0.9, s: 0.7 }], ambient: 'weather/god-rays',
  },
  cave: {
    surface: 'rock',
    name: 'Hang động', sky: ['#cfc4ea', '#f0eaff'], tile: ['#d6cbe6', '#a99bc4', '#5a4a7a'], foeTile: ['#cbbfdc', '#9a8cb8', '#4e3f6e'],
    props: [{ kind: 'crystal', x: 0.1, s: 1 }, { kind: 'stalactite', x: 0.34, s: 1.2 }, { kind: 'rock', x: 0.62, s: 0.8 }, { kind: 'crystal', x: 0.9, s: 0.9 }], ambient: 'weather/fireflies',
  },
  city: {
    surface: 'stone',
    name: 'Thành phố', sky: ['#bfd8ff', '#ffe9f4'], tile: ['#e6e8f2', '#bcc2d8', '#5a6384'], foeTile: ['#dde0ee', '#b0b7d0', '#4e5878'],
    props: [{ kind: 'tower', x: 0.1, s: 1.2 }, { kind: 'lamp', x: 0.34, s: 0.8 }, { kind: 'billboard', x: 0.62, s: 0.9 }, { kind: 'tower', x: 0.9, s: 1 }], ambient: 'weather/clouds',
  },
  gym: {
    surface: 'floor',
    name: 'Sân gym', sky: ['#ffe9a8', '#fff7dc'], tile: ['#fff0c4', '#f2d68a', '#a88a3a'], foeTile: ['#ffe8b0', '#e8c978', '#98782a'],
    props: [{ kind: 'banner', x: 0.1, s: 1 }, { kind: 'pillar', x: 0.34, s: 1.1 }, { kind: 'pillar', x: 0.66, s: 1.1 }, { kind: 'banner', x: 0.9, s: 1 }], ambient: null,
  },
}
export const ARENA_IDS = Object.keys(ARENAS)

const MOUNTAIN = { hoenn: 'volcano', paldea: 'volcano', alola: 'volcano', sinnoh: 'snow', galar: 'snow', kalos: 'snow', unova: 'desert', kanto: 'cave', johto: 'cave' }

/** The arena for a zone of the map (kind from MapPage/layout.mjs) in a region. */
export function arenaForZone(kind, regionId) {
  switch (kind) {
    case 'lake':
    case 'sea': return 'water'
    case 'cave': return 'cave'
    case 'mountain': return MOUNTAIN[regionId] ?? 'cave'
    case 'town': return 'city'
    default: return 'grass'
  }
}

const BY_TYPE = {
  water: 'water', fire: 'volcano', ice: 'snow', ground: 'desert', rock: 'cave', grass: 'grass', electric: 'city', psychic: 'gym', ghost: 'cave',
  dragon: 'volcano', steel: 'city', fighting: 'gym', poison: 'cave', flying: 'grass', bug: 'grass', dark: 'cave', fairy: 'grass', normal: 'gym',
}
export const arenaForType = (type) => BY_TYPE[type] ?? 'gym'
/** Leaders fight on a field of their type; the Elite Four and Champions on the grand gym floor. */
export const arenaForGym = (gym) => (gym.kind === 'gym' || gym.kind === 'kahuna' ? arenaForType(gym.type) : 'gym')
export const fieldFor = (arenaId) => defaultFieldForArena(arenaId)
