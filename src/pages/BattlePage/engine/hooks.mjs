import { ABILITIES } from './abilities.mjs'
import { ITEMS } from './items.mjs'
import { src, withSource } from './source.mjs'

/**
 * Run `name` on each holder's ability and item. A hook is `(ctx, holder, role, state) => void` and edits `ctx`.
 * `holders` is a list of [combatant, role]; Mold Breaker skips `breakable` abilities of a 'target' holder.
 */
export function runHook(state, name, ctx, holders) {
  const breaker = ctx.user?.ability === 'moldbreaker'
  for (const [c, role] of holders) {
    if (!c) continue
    const ability = c.ability ? ABILITIES[c.ability] : null
    if (ability?.hooks?.[name] && !(breaker && role === 'target' && ability.breakable)) withSource(src('ability', c.ability), () => ability.hooks[name](ctx, c, role, state))
    const item = c.item && !c.itemUsed && !(state.field.magicRoom > 0) && !(c.volatile.embargo > 0) ? ITEMS[c.item] : null
    if (item?.hooks?.[name]) withSource(src('item', c.item), () => item.hooks[name](ctx, c, role, state))
  }
  return ctx
}

/** Ids we do not know are no-ops; the caller can report them once. */
export const isKnownAbility = (id) => !id || id in ABILITIES
export const isKnownItem = (id) => !id || id in ITEMS

/** Stat after the holder's own item/ability modifiers (Choice Band, Huge Power, Assault Vest…). */
export function modifyStat(state, owner, stat, value, ctx) {
  const mods = []
  runHook(state, 'modifyStat', { ...ctx, stat, owner, mods }, [[owner, 'self']])
  return mods.length ? Math.floor((value * chain(mods) + 2047) / 4096) : value
}
const chain = (nums) => nums.reduce((m, n) => Math.floor((m * n + 2048) / 4096), 4096)
