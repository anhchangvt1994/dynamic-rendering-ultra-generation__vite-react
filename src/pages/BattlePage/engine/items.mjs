import { applyBoosts, chip, cureStatus, healTo, inflictStatus } from './effects.mjs'
import { chance } from './rng.mjs'

const consume = (c, events) => {
  c.itemUsed = true
  events.push({ t: 'item', uid: c.uid, item: c.item, consumed: true })
}
const contact = (move) => move.flags.includes('contact')

export const ITEMS = {
  leftovers: { hooks: {} }, // healed in residual.mjs
  blacksludge: { hooks: {} }, // residual.mjs
  lifeorb: {
    hooks: {
      modifyDamage: (ctx, c, role) => role === 'user' && ctx.mods.push(5324),
      onAfterMove: (ctx, c, role, state) => role === 'user' && ctx.dealt > 0 && chip(state, c, c.maxHp / 10, ctx.events, 'lifeorb'),
    },
  },
  choiceband: { hooks: { modifyStat: (ctx) => ctx.stat === 'atk' && ctx.attacking && ctx.mods.push(6144) } },
  choicespecs: { hooks: { modifyStat: (ctx) => ctx.stat === 'spa' && ctx.attacking && ctx.mods.push(6144) } },
  choicescarf: { hooks: { modifySpeed: (ctx) => ctx.mods.push(6144) } },
  focussash: {
    hooks: {
      onLethal: (ctx, c) => {
        if (c.hp !== c.maxHp) return
        ctx.amount = c.hp - 1
        consume(c, ctx.events)
      },
    },
  },
  focusband: { hooks: { onLethal: (ctx, c, role, state) => chance(state.rng, 1, 10) && (ctx.amount = c.hp - 1) } },
  sitrusberry: {
    hooks: {
      onUpdate: (ctx, c, role, state) => {
        if (c.fainted || c.hp * 2 > c.maxHp) return
        consume(c, ctx.events)
        healTo(state, c, Math.floor(c.maxHp / 4), ctx.events, { cause: 'sitrusberry' })
      },
    },
  },
  oranberry: {
    hooks: {
      onUpdate: (ctx, c, role, state) => {
        if (c.fainted || c.hp * 2 > c.maxHp) return
        consume(c, ctx.events)
        healTo(state, c, 10, ctx.events, { cause: 'oranberry' })
      },
    },
  },
  salacberry: {
    hooks: {
      onUpdate: (ctx, c, role, state) => {
        if (c.fainted || c.hp * 4 > c.maxHp) return
        consume(c, ctx.events)
        applyBoosts(state, c, { spe: 1 }, ctx.events)
      },
    },
  },
  assaultvest: { hooks: { modifyStat: (ctx) => ctx.stat === 'spd' && ctx.mods.push(6144) } },
  eviolite: { hooks: { modifyStat: (ctx, c) => (ctx.stat === 'def' || ctx.stat === 'spd') && c.canEvolve && ctx.mods.push(6144) } },
  rockyhelmet: {
    hooks: {
      onDamagingHit: (ctx, c, role, state) => role === 'target' && contact(ctx.move) && ctx.damage > 0 && chip(state, ctx.user, ctx.user.maxHp / 6, ctx.events, 'rockyhelmet'),
    },
  },
  expertbelt: { hooks: { modifyDamage: (ctx, c, role) => role === 'user' && ctx.effectiveness > 1 && ctx.mods.push(4915) } },
  flameorb: { hooks: { onResidual: (ctx, c, role, state) => inflictStatus(state, c, 'brn', ctx.events, null) } },
  toxicorb: { hooks: { onResidual: (ctx, c, role, state) => inflictStatus(state, c, 'tox', ctx.events, null) } },
  weaknesspolicy: {
    hooks: {
      onDamagingHit: (ctx, c, role, state) => {
        if (role !== 'target' || c.fainted || !(ctx.effectiveness > 1)) return
        consume(c, ctx.events)
        applyBoosts(state, c, { atk: 2, spa: 2 }, ctx.events)
      },
    },
  },
  lightclay: { hooks: {} }, // field.mjs
  shellbell: { hooks: { onAfterMove: (ctx, c, role, state) => role === 'user' && ctx.dealt > 0 && healTo(state, c, Math.max(1, Math.floor(ctx.dealt / 8)), ctx.events, { cause: 'shellbell' }) } },
  quickclaw: { hooks: { modifyPriority: (ctx, c, role, state) => chance(state.rng, 1, 5) && (ctx.priority += 0.1) } },
  scopelens: { hooks: { modifyCritStage: (ctx) => (ctx.stage += 1) } },
  razorclaw: { hooks: { modifyCritStage: (ctx) => (ctx.stage += 1) } },
  widelens: { hooks: { modifyAccuracy: (ctx, c, role) => role === 'user' && ctx.mods.push(4505) } },
  zoomlens: { hooks: { modifyAccuracy: (ctx, c, role, state) => role === 'user' && state.acted?.includes(ctx.target.uid) && ctx.mods.push(4915) } },
  brightpowder: { hooks: { modifyAccuracy: (ctx, c, role) => role === 'target' && ctx.mods.push(3686) } },
  muscleband: { hooks: { modifyBasePower: (ctx, c, role) => role === 'user' && ctx.move.cls === 'physical' && ctx.mods.push(4505) } },
  wiseglasses: { hooks: { modifyBasePower: (ctx, c, role) => role === 'user' && ctx.move.cls === 'special' && ctx.mods.push(4505) } },
  airballoon: {
    hooks: {
      onTryHit: (ctx, c, role, state) => role === 'target' && ctx.move.type === 'ground' && !(state.field.gravity > 0) && (ctx.immune = true),
      onDamagingHit: (ctx, c, role) => {
        if (role !== 'target' || !(ctx.damage > 0)) return
        c.itemUsed = true
        ctx.events.push({ t: 'item', uid: c.uid, item: 'airballoon', popped: true })
      },
    },
  },
  bigroot: { hooks: { modifyHeal: (ctx) => ctx.cause === 'drain' && ctx.mods.push(5324) } },
  heavydutyboots: { hooks: {} }, // field.mjs
  damprock: { hooks: {} },
  heatrock: { hooks: {} },
  smoothrock: { hooks: {} },
  icyrock: { hooks: {} },
  terrainextender: { hooks: {} },
}

// berries that cure a status once
const CURES = { chestoberry: ['slp'], rawstberry: ['brn'], cheriberry: ['par'], pechaberry: ['psn', 'tox'], aspearberry: ['frz'] }
for (const [id, statuses] of Object.entries(CURES)) {
  ITEMS[id] = {
    hooks: {
      onUpdate: (ctx, c) => {
        if (!statuses.some((id) => id in c.statuses)) return
        consume(c, ctx.events)
        cureStatus(c, ctx.events, statuses)
      },
    },
  }
}
ITEMS.persimberry = {
  hooks: {
    onUpdate: (ctx, c) => {
      if (!c.volatile.confusion) return
      consume(c, ctx.events)
      delete c.volatile.confusion
      ctx.events.push({ t: 'cure', uid: c.uid, status: 'confusion', source: { kind: 'item', id: c.item } })
    },
  },
}
ITEMS.lumberry = {
  hooks: {
    onUpdate: (ctx, c) => {
      if (!Object.keys(c.statuses).length && !c.volatile.confusion) return
      consume(c, ctx.events)
      cureStatus(c, ctx.events)
      if (c.volatile.confusion) {
        delete c.volatile.confusion
        ctx.events.push({ t: 'cure', uid: c.uid, status: 'confusion', source: { kind: 'item', id: c.item } })
      }
    },
  },
}

// type-boost items: +20% to moves of one type
const TYPE_ITEMS = {
  charcoal: 'fire', mysticwater: 'water', magnet: 'electric', miracleseed: 'grass', nevermeltice: 'ice', blackbelt: 'fighting',
  poisonbarb: 'poison', softsand: 'ground', sharpbeak: 'flying', twistedspoon: 'psychic', silverpowder: 'bug', hardstone: 'rock',
  spelltag: 'ghost', dragonfang: 'dragon', blackglasses: 'dark', metalcoat: 'steel', silkscarf: 'normal', pixieplate: 'fairy',
}
for (const [id, type] of Object.entries(TYPE_ITEMS)) {
  ITEMS[id] = { hooks: { modifyBasePower: (ctx, c, role) => role === 'user' && ctx.move.type === type && ctx.mods.push(4915) } }
}
