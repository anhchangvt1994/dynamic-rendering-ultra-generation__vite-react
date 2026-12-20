#!/usr/bin/env node
/** Local-only isolated ranking tests, including held-item down/up compatibility. No source data copied. */
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
const database = `rank_verify_${Date.now()}`
const container = 'supabase_db_pokedex'
const root = new URL('../../', import.meta.url)
function run(args, input) {
  const r = spawnSync('docker', ['exec', '-i', container, ...args], { input, encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024 })
  if (r.status !== 0) throw new Error((r.stderr || r.stdout).slice(-2500))
  return r.stdout
}
const sql = (input) => run(['psql', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1', '-At'], input)
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8')
try {
  console.log(`Isolated database: ${database}`)
  run(['createdb', '-U', 'postgres', database])
  sql(run(['pg_dump', '-U', 'postgres', '-d', 'postgres', '--schema-only', '--no-owner', '--no-privileges']))
  const held = read('supabase/migrations/20261213000000_held_items.sql')
  if (!sql("select coalesce(to_regclass('public.held_items')::text,'')").trim()) {
    sql(held)
    sql(read('supabase/migrations/20261213000100_held_item_confirmed_donor.sql'))
  } else {
    sql(held.match(/insert into public\.held_items[^;]+;/g).join('\n'))
    sql(`grant usage on schema public to authenticated;
      grant select on public.held_items,public.held_bag to authenticated;
      revoke execute on function public.battle_held_rules(),public.battle_give_held(uuid,text,text,numeric) from public,anon,authenticated;
      revoke execute on function public.pokemon_hold_item(uuid,text,uuid) from public,anon;
      grant execute on function public.pokemon_hold_item(uuid,text,uuid) to authenticated;`)
  }
  // The source local schema may already contain rankings; never reapply CREATE TABLE.
  if (!sql("select coalesce(to_regclass('public.battle_rank_snapshots')::text,'')").trim()) {
    sql(read('supabase/migrations/20261216000000_battle_rankings.sql'))
  } else {
    // pg_dump --no-privileges omits ACLs; reapply only this migration's explicit grants.
    sql(`revoke all on public.battle_rank_snapshots from public,anon,authenticated;
      revoke all on function public.battle_rank_capture() from public,anon,authenticated;
      revoke all on function public.battle_rankings(text,integer) from public,anon;
      grant execute on function public.battle_rankings(text,integer) to authenticated;`)
  }
  sql(read('supabase/tests/database/battle_rankings.test.sql'))
  console.log('PASS: ranking snapshot, lifecycle, best-result deduplication and ACL tests')
  sql(read('supabase/rollbacks/20261213_held_items_down.sql'))
  sql(read('supabase/tests/database/battle_rankings_without_items.test.sql'))
  console.log('PASS: gym claim and snapshot survive held-item rollback')
  sql(held)
  sql(read('supabase/migrations/20261213000100_held_item_confirmed_donor.sql'))
  sql(read('supabase/tests/database/battle_rankings.test.sql'))
  sql(read('supabase/tests/database/held_items.test.sql'))
  console.log('PASS: held migrations reapply; ranking and held behavior tests pass together')
  console.log('Fixture database retained. No source/production database or ledger changed.')
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
