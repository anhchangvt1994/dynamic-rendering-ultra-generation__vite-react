import { paperTone } from './paperTone.mjs'
// Art bible for the floating low-poly dioramas: one hand-tuned biome palette per region + the shared light rig.
// Colours live here (never inline in scene code) so every island reads as one family.

export const LIGHT = {
  sun: '#fff0d2',
  sunDir: [-0.5, 0.78, 0.38].map((v, _, a) => v / Math.hypot(...a)),
  sunIntensity: 2.4,
  sky: '#cfe6ff',
  ground: '#f1c9a0',
  fillIntensity: 1.15,
  fog: '#eaf4ff',
}

const P = (o) => o

const paperBiome = (p) => ({ ...p, sand: paperTone(p.sand), grassTop: paperTone(p.grassTop), grassEdge: paperTone(p.grassEdge), soil: paperTone(p.soil), strata: p.strata.map(c => paperTone(c)), rockLight: paperTone(p.rockLight), rockDark: paperTone(p.rockDark), trunk: paperTone(p.trunk), foliage: p.foliage.map(c => paperTone(c)), water: paperTone(p.water, { mute: 0.42, cap: 0.34 }), waterDeep: paperTone(p.waterDeep, { mute: 0.42, cap: 0.34 }), sky: Object.fromEntries(Object.entries(p.sky).map(([k, c]) => [k, paperTone(c, { mute: 0.35, cap: 0.24 })])) })

export const PALETTES = {
  // temperate: sunlit meadow, warm cream sand, terracotta-plum strata, crystal turquoise sea (refs #27-#29)
  kanto: P({ sand: '#f0e3bd', grassTop: '#a9cd7c', grassEdge: '#cfe19f', soil: '#c4ad82', strata: ['#e4d9b4', '#d3c196', '#b9a77f', '#a1906c'], rockLight: '#eadfc0', rockDark: '#b3a587', trunk: paperTone('#876447'), foliage: ['#77a85a', '#a3c778', '#569578'], water: '#85bdb9', waterDeep: paperTone('#527f8c'), foam: '#fff8e9', sky: { top: '#b0d5d1', mid: '#d5e5cf', low: '#f6edcd' } }),
  // autumn
  johto: P({ sand: '#f1dfae', grassTop: '#c9d96a', grassEdge: '#e5d58a', soil: '#9a6a44', strata: ['#d9ae80', '#b78358', '#96603f', '#6d4532'], rockLight: '#d6bd9c', rockDark: '#8a6c58', trunk: '#7c4f30', foliage: ['#e08a3a', '#c9542f', '#e8b53f'], water: '#6cc8dc', waterDeep: '#3592b0', foam: '#ffffff', sky: { top: '#9ccfff', mid: '#ffe8c4', low: '#fff1d8' } }),
  // tropical
  hoenn: P({ sand: '#f6e6b8', grassTop: '#56d690', grassEdge: '#a7e58b', soil: '#8d6446', strata: ['#d8b88e', '#b88a64', '#946248', '#6a4638'], rockLight: '#d4c2a4', rockDark: '#85705e', trunk: '#8a5c38', foliage: ['#2fbf71', '#58d68d', '#1f9d5a'], water: '#3cc9ea', waterDeep: '#1c8ec0', foam: '#ffffff', sky: { top: '#7fd0ff', mid: '#c9f2ff', low: '#f2fff4' } }),
  // snow / lavender
  sinnoh: P({ sand: '#e8e4f4', grassTop: '#c4b8f0', grassEdge: '#e2dcfa', soil: '#8a7a9a', strata: ['#cfc6e0', '#aa9fc4', '#8479a6', '#5f567f'], rockLight: '#e4e0f0', rockDark: '#8f88ae', trunk: '#6a5a7a', foliage: ['#9ec9d8', '#b9ddd5', '#7fb3c9'], water: '#8cc0f2', waterDeep: '#5a8fd0', foam: '#ffffff', sky: { top: '#a7c4ff', mid: '#e6e0ff', low: '#fff5fb' } }),
  // stone and city
  unova: P({ sand: '#eadcc6', grassTop: '#e8b0a0', grassEdge: '#f0cdbc', soil: '#8e6a62', strata: ['#d0b0a4', '#ae8a82', '#8c6a64', '#664a48'], rockLight: '#d8c8c4', rockDark: '#8a7478', trunk: '#7a5646', foliage: ['#d98a7a', '#e8a698', '#c4705f'], water: '#7cc2f0', waterDeep: '#4a8ecb', foam: '#ffffff', sky: { top: '#9fc8ff', mid: '#ffe0d6', low: '#fff0e8' } }),
  // garden / pink
  kalos: P({ sand: '#f6e0d2', grassTop: '#f4a8c8', grassEdge: '#f8cade', soil: '#946a66', strata: ['#dcb4aa', '#ba8e88', '#946a68', '#6c4a4e'], rockLight: '#dcc8c6', rockDark: '#8e7478', trunk: '#80584a', foliage: ['#f08fb4', '#f7b3cd', '#e0709c'], water: '#8ad4f2', waterDeep: '#52a0d2', foam: '#ffffff', sky: { top: '#a8d0ff', mid: '#ffd8ea', low: '#fff2f6' } }),
  // beach
  alola: P({ sand: '#f8e4a8', grassTop: '#9fe06a', grassEdge: '#d8ec86', soil: '#9a6a42', strata: ['#e0b684', '#c08a5a', '#9c6440', '#70462e'], rockLight: '#dcc09a', rockDark: '#8e6e54', trunk: '#8c5c34', foliage: ['#3fbf6a', '#5fd57c', '#2fa05a'], water: '#2fd6c8', waterDeep: '#16a0b0', foam: '#ffffff', sky: { top: '#7cd0ff', mid: '#ffe6bc', low: '#fff3d6' } }),
  // moor
  galar: P({ sand: '#ece4cc', grassTop: '#9fd89a', grassEdge: '#c4e4a8', soil: '#8a6c52', strata: ['#c8b496', '#a89074', '#86705a', '#625042'], rockLight: '#cfc8b8', rockDark: '#82786c', trunk: '#76563a', foliage: ['#5fb07a', '#7cc48c', '#4a9468'], water: '#76c4e6', waterDeep: '#4390b8', foam: '#ffffff', sky: { top: '#a4cdf6', mid: '#dcefe4', low: '#f4fbf0' } }),
  // mesa
  paldea: P({ sand: '#f4d9b0', grassTop: '#e8a070', grassEdge: '#f0c08c', soil: '#a65a46', strata: ['#e29a6e', '#c4704e', '#a05038', '#743828'], rockLight: '#e0b896', rockDark: '#94604c', trunk: '#80503a', foliage: ['#d98a4a', '#e8a85a', '#c4703a'], water: '#62c8e8', waterDeep: '#3590b8', foam: '#ffffff', sky: { top: '#92c8ff', mid: '#ffd8bc', low: '#fff0e0' } }),
}
for (const [id, p] of Object.entries(PALETTES)) if (id !== 'kanto') PALETTES[id] = paperBiome(p)

// Shared house tones: wall + roof + roof highlight + trim (annex walls) + thatch, so every part of a house agrees.
export const HOUSE_TONES = [
  { wall: '#fff4dc', roof: '#ee4b3f', top: '#ff8a78', trim: '#ffe6b8', thatch: '#ffc13d' },
  { wall: '#fff4dc', roof: '#1f7fe8', top: '#6fb6ff', trim: '#d4f4e6', thatch: '#6fd8b4' },
  { wall: '#fff0cf', roof: '#ff8a1f', top: '#ffb860', trim: '#fff0c4', thatch: '#ffd23f' },
  { wall: '#fff2e0', roof: '#16bfa8', top: '#6fe8d4', trim: '#fbe0d6', thatch: '#ff9ab8' },
]

// Calm warm-cool ground: young grass, soft meadow patches and cream sand.
export const GROUND = { grass: '#a9cd7c', grassEdge: '#cfe19f', sand: '#f0e3bd', meadow: '#d4dd96' }

// Fresh Kanto lighting tints: light violet-blue shadows, a strong warm lift, cream sand and a green rim.
export const FRESH = { shadow: '#b9b79a', lift: 0.34, sand: '#ffe28a', rim: '#46e08a' }

// Hoenn: red-brown clay and ash on the volcano, vivid tropical greens, warm sand, hot-spring turquoise.
export const HOENN = Object.fromEntries(Object.entries({ clay: '#c8693f', red: '#b3452f', ash: '#6f5a60', grass: '#3cf07a', sand: '#ffe28a', spring: '#5ff2da', sea: '#12c8f2', seaDeep: '#0a72e0' }).map(([k, v]) => [k, paperTone(v)]))
PALETTES.hoenn = { ...PALETTES.kanto, sand: HOENN.sand, grassTop: HOENN.grass, grassEdge: '#a6f067', soil: HOENN.clay, strata: ['#e08a5a', HOENN.clay, HOENN.red, '#7e3b3a'], water: HOENN.sea, waterDeep: HOENN.seaDeep, foliage: ['#1fd06a', '#52e87a', '#17b88a'] }
