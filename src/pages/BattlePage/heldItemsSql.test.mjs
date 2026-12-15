import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { HELD_ITEMS, HELD_REWARDS } from './heldItems.mjs'

const read = (name) => readFileSync(new URL(`../../../supabase/migrations/${name}`, import.meta.url), 'utf8')
const sql = read('20261213000000_held_items.sql')
const previous = read('20261128000000_living_map_rematches.sql')
const byId = (a, b) => a.id.localeCompare(b.id)
const fnBody = (text, name) => {
  const from = text.indexOf(`create or replace function public.${name}(`)
  assert.ok(from >= 0, `${name} not found`)
  return text.slice(from, text.indexOf('\n$$;', from) + 4)
}

test('seeded items equal the JS catalogue', () => {
  const rows = [...sql.matchAll(/\('([a-z]+)', (\d)(?:, '([a-z]+)')?\)/g)].map((m) => ({ id: m[1], tier: Number(m[2]), ...(m[3] ? { type: m[3] } : {}) }))
  assert.deepEqual(rows.sort(byId), [...HELD_ITEMS].map((i) => ({ ...i })).sort(byId))
})

test('battle_held_rules() equals HELD_REWARDS', () => {
  assert.deepEqual(JSON.parse(sql.split('$held$')[1]), HELD_REWARDS)
})

test('battle_finish is the previous definition plus exactly one scaled held drop on wins', () => {
  const before = fnBody(previous, 'battle_finish')
  const after = fnBody(sql, 'battle_finish')
  const drop = ")\n      || jsonb_build_object('held', public.battle_give_held(v_user, v_t.kind, v_t.target, v_scale));"
  assert.ok(after.includes(drop), 'held drop missing')
  assert.equal(after.replace(drop, ');'), before)
})

test('pokemon_hold_item serialises per user, locks the row, checks ownership, item and stock, and can move an item', () => {
  const fn = sql.slice(sql.indexOf('function public.pokemon_hold_item'))
  for (const part of ['pg_advisory_xact_lock', 'for update', 'not_owner', 'no_item', 'unknown_item', 'movedFrom', 'security definer']) assert.ok(fn.includes(part), part)
})

test('the rollback restores the previous battle_finish exactly and drops every held object, nothing else', () => {
  const down = readFileSync(new URL('../../../supabase/rollbacks/20261213_held_items_down.sql', import.meta.url), 'utf8')
  assert.ok(down.includes(fnBody(previous, 'battle_finish')), 'previous battle_finish body must be restored verbatim')
  for (const dropped of ['function if exists public.pokemon_hold_item(uuid, text, uuid)', 'function if exists public.pokemon_hold_item(uuid, text)', 'function if exists public.battle_give_held(uuid, text, text, numeric)', 'function if exists public.battle_held_rules()', 'table if exists public.held_bag', 'table if exists public.held_items']) assert.ok(down.includes(`drop ${dropped}`), dropped)
  assert.match(down, /alter table public\.pokemon_individuals drop column if exists held_item/)
  assert.deepEqual([...down.matchAll(/^drop table if exists (\S+);/gm)].map((m) => m[1]), ['public.held_bag', 'public.held_items'])
  assert.match(down, /^begin;$/m)
  assert.match(down, /^commit;$/m)
})

test('held tables have RLS and no direct write grants; the drop function is internal', () => {
  assert.match(sql, /alter table public\.held_bag enable row level security/)
  assert.match(sql, /revoke all on public\.held_items, public\.held_bag from anon, authenticated/)
  assert.match(sql, /revoke execute on function[\s\S]*battle_give_held[\s\S]*from public, anon, authenticated/)
  assert.match(sql, /grant execute on function public\.pokemon_hold_item\(uuid, text\) to authenticated/)
})

test('the tier of a drop is drawn once into a variable, never inside a query predicate (battle_pick_tier is volatile)', () => {
  const from = sql.indexOf('function public.battle_give_held')
  const fn = sql.slice(from, sql.indexOf('\n$$;', from))
  assert.match(fn, /v_tier\s*:=\s*public\.battle_pick_tier\(/)
  assert.doesNotMatch(fn, /where[^;]*battle_pick_tier/i)
  assert.match(fn, /where tier = v_tier/)
})
