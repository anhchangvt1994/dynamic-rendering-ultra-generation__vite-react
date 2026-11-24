import { hasAnyStatus } from './statuses.mjs'
import { applyBoosts, chip, healTo, inflictStatus } from './effects.mjs'
import { setTerrain, setWeather } from './field.mjs'
import { chance } from './rng.mjs'
import { activeOf } from './state.mjs'

const ROCK = { rain: 'damprock', sun: 'heatrock', sand: 'smoothrock', snow: 'icyrock' }
const contact = (move) => move.flags.includes('contact')
const lowHp = (c) => c.hp * 3 <= c.maxHp

const weatherOnEntry = (weather) => ({
  hooks: { onSwitchIn: (ctx, c, role, state) => setWeather(state, weather, c.item === ROCK[weather] ? 8 : 5, ctx.events) },
})
const terrainOnEntry = (terrain) => ({
  hooks: { onSwitchIn: (ctx, c, role, state) => setTerrain(state, terrain, c.item === 'terrainextender' ? 8 : 5, ctx.events) },
})
const speedIn = (cond) => ({ hooks: { modifySpeed: (ctx, c, role, state) => cond(state, c) && ctx.mods.push(8192) } })
const pinch = (type) => ({ hooks: { modifyStat: (ctx, c) => (ctx.stat === 'atk' || ctx.stat === 'spa') && ctx.attacking && ctx.move.type === type && lowHp(c) && ctx.mods.push(6144) } })
// absorbs a type: immune, then a heal or a stat boost
const absorb = (type, onHit) => ({
  breakable: true,
  hooks: {
    onTryHit: (ctx, c, role, state) => {
      if (role !== 'target' || ctx.move.type !== type || ctx.user.uid === c.uid) return
      ctx.immune = true
      onHit(state, c, ctx.events)
    },
  },
})
const powerFor = (test, num) => ({ hooks: { modifyBasePower: (ctx, c, role) => role === 'user' && test(ctx.move) && ctx.mods.push(num) } })
const immuneTo = (...statuses) => ({ immuneStatus: statuses, hooks: {} })

export const ABILITIES = {
  intimidate: {
    hooks: {
      onSwitchIn: (ctx, c, role, state) => {
        for (const foe of activeOf(state, 1 - c.side)) {
          if (['owntempo', 'innerfocus', 'oblivious'].includes(foe.ability)) continue
          applyBoosts(state, foe, { atk: -1 }, ctx.events, c)
        }
      },
    },
  },
  levitate: {
    breakable: true,
    hooks: { onTryHit: (ctx, c, role, state) => role === 'target' && ctx.move.type === 'ground' && !(state.field.gravity > 0) && !ctx.move.flags.includes('ignoreLevitate') && (ctx.immune = true) },
  },
  hugepower: { hooks: { modifyStat: (ctx) => ctx.stat === 'atk' && ctx.attacking && ctx.mods.push(8192) } },
  purepower: { hooks: { modifyStat: (ctx) => ctx.stat === 'atk' && ctx.attacking && ctx.mods.push(8192) } },
  guts: { hooks: { modifyStat: (ctx, c) => ctx.stat === 'atk' && ctx.attacking && hasAnyStatus(c) && ctx.mods.push(6144) } },
  technician: powerFor((m) => m.power > 0 && m.power <= 60, 6144),
  adaptability: { hooks: { modifyStab: (ctx) => ctx.stab === 6144 && (ctx.stab = 8192) } },
  multiscale: { breakable: true, hooks: { modifyDamage: (ctx, c, role) => role === 'target' && c.hp === c.maxHp && ctx.mods.push(2048) } },
  sturdy: {
    breakable: true,
    hooks: {
      onLethal: (ctx, c) => c.hp === c.maxHp && (ctx.amount = c.hp - 1),
      onTryHit: (ctx, c, role) => role === 'target' && ctx.move.ohko && (ctx.immune = true),
    },
  },
  speedboost: { hooks: { onResidual: (ctx, c, role, state) => applyBoosts(state, c, { spe: 1 }, ctx.events) } },
  moxie: { hooks: { onAfterMove: (ctx, c, role, state) => role === 'user' && ctx.koed && applyBoosts(state, c, { atk: 1 }, ctx.events) } },
  magicguard: { hooks: { onResidualDamage: (ctx) => ctx.cause !== 'confusion' && (ctx.cancel = true) } },
  poisonheal: {
    hooks: {
      onResidualDamage: (ctx) => {
        if (ctx.cause !== 'poison' && ctx.cause !== 'toxic') return
        ctx.cancel = true
        ctx.heal = Math.max(1, Math.floor(ctx.c.maxHp / 8))
      },
    },
  },
  drought: weatherOnEntry('sun'),
  drizzle: weatherOnEntry('rain'),
  sandstream: weatherOnEntry('sand'),
  snowwarning: weatherOnEntry('snow'),
  electricsurge: terrainOnEntry('electric'),
  psychicsurge: terrainOnEntry('psychic'),
  grassysurge: terrainOnEntry('grassy'),
  mistysurge: terrainOnEntry('misty'),
  swiftswim: speedIn((s) => s.field.weather === 'rain'),
  chlorophyll: speedIn((s) => s.field.weather === 'sun'),
  sandrush: speedIn((s) => s.field.weather === 'sand'),
  slushrush: speedIn((s) => s.field.weather === 'snow'),
  surgesurfer: speedIn((s) => s.field.terrain === 'electric'),
  unburden: speedIn((s, c) => c.itemUsed),
  blaze: pinch('fire'),
  torrent: pinch('water'),
  overgrow: pinch('grass'),
  swarm: pinch('bug'),
  thickfat: { breakable: true, hooks: { modifyDamage: (ctx, c, role) => role === 'target' && (ctx.move.type === 'fire' || ctx.move.type === 'ice') && ctx.mods.push(2048) } },
  marvelscale: { breakable: true, hooks: { modifyStat: (ctx, c) => ctx.stat === 'def' && !ctx.attacking && hasAnyStatus(c) && ctx.mods.push(6144) } },
  flashfire: {
    breakable: true,
    hooks: {
      onTryHit: (ctx, c, role) => {
        if (role !== 'target' || ctx.move.type !== 'fire' || ctx.user.uid === c.uid) return
        ctx.immune = true
        c.volatile.flashFire = 1
      },
      modifyStat: (ctx, c) => (ctx.stat === 'atk' || ctx.stat === 'spa') && ctx.attacking && c.volatile.flashFire && ctx.move.type === 'fire' && ctx.mods.push(6144),
    },
  },
  waterabsorb: absorb('water', (state, c, events) => healTo(state, c, Math.floor(c.maxHp / 4), events, { cause: 'waterabsorb' })),
  voltabsorb: absorb('electric', (state, c, events) => healTo(state, c, Math.floor(c.maxHp / 4), events, { cause: 'voltabsorb' })),
  stormdrain: absorb('water', (state, c, events) => applyBoosts(state, c, { spa: 1 }, events)),
  lightningrod: absorb('electric', (state, c, events) => applyBoosts(state, c, { spa: 1 }, events)),
  sapsipper: absorb('grass', (state, c, events) => applyBoosts(state, c, { atk: 1 }, events)),
  motordrive: absorb('electric', (state, c, events) => applyBoosts(state, c, { spe: 1 }, events)),
  solidrock: { breakable: true, hooks: { modifyDamage: (ctx, c, role) => role === 'target' && ctx.effectiveness > 1 && ctx.mods.push(3072) } },
  filter: { breakable: true, hooks: { modifyDamage: (ctx, c, role) => role === 'target' && ctx.effectiveness > 1 && ctx.mods.push(3072) } },
  tintedlens: { hooks: { modifyDamage: (ctx, c, role) => role === 'user' && ctx.effectiveness < 1 && ctx.mods.push(8192) } },
  sheerforce: powerFor((m) => m.secondary.length > 0, 5325),
  ironfist: powerFor((m) => m.flags.includes('punch'), 4915),
  strongjaw: powerFor((m) => m.flags.includes('bite'), 6144),
  toughclaws: powerFor(contact, 5325),
  compoundeyes: { hooks: { modifyAccuracy: (ctx, c, role) => role === 'user' && ctx.mods.push(5325) } },
  hustle: {
    hooks: {
      modifyStat: (ctx) => ctx.stat === 'atk' && ctx.attacking && ctx.mods.push(6144),
      modifyAccuracy: (ctx, c, role) => role === 'user' && ctx.move.cls === 'physical' && ctx.mods.push(3277),
    },
  },
  sandveil: { breakable: true, hooks: { modifyAccuracy: (ctx, c, role, state) => role === 'target' && state.field.weather === 'sand' && ctx.mods.push(3277) } },
  snowcloak: { breakable: true, hooks: { modifyAccuracy: (ctx, c, role, state) => role === 'target' && state.field.weather === 'snow' && ctx.mods.push(3277) } },
  roughskin: { hooks: { onDamagingHit: (ctx, c, role, state) => role === 'target' && contact(ctx.move) && ctx.damage > 0 && chip(state, ctx.user, ctx.user.maxHp / 8, ctx.events, 'roughskin') } },
  static: {
    hooks: {
      onDamagingHit: (ctx, c, role, state) => role === 'target' && contact(ctx.move) && ctx.damage > 0 && chance(state.rng, 3, 10) && inflictStatus(state, ctx.user, 'par', ctx.events, c),
    },
  },
  flamebody: {
    hooks: {
      onDamagingHit: (ctx, c, role, state) => role === 'target' && contact(ctx.move) && ctx.damage > 0 && chance(state.rng, 3, 10) && inflictStatus(state, ctx.user, 'brn', ctx.events, c),
    },
  },
  serenegrace: { hooks: {} }, // secondary chances doubled in move.mjs
  prankster: { hooks: { modifyPriority: (ctx) => ctx.move.cls === 'status' && (ctx.priority += 1) } },
  unaware: {
    breakable: true,
    hooks: {
      modifyBoosts: (ctx, c, role) => {
        if (role === 'target') ctx.ob = 0
        else ctx.db = 0
      },
    },
  },
  defiant: { hooks: { onStatDrop: (ctx, c, role, state) => ctx.source && ctx.source.side !== c.side && applyBoosts(state, c, { atk: 2 }, ctx.events) } },
  competitive: { hooks: { onStatDrop: (ctx, c, role, state) => ctx.source && ctx.source.side !== c.side && applyBoosts(state, c, { spa: 2 }, ctx.events) } },
  owntempo: { hooks: {} },
  innerfocus: { hooks: {} },
  oblivious: { hooks: {} },
  limber: immuneTo('par'),
  immunity: immuneTo('psn', 'tox'),
  insomnia: immuneTo('slp'),
  rockhead: { hooks: {} }, // no recoil, in move.mjs
  moldbreaker: { hooks: {} },
}
