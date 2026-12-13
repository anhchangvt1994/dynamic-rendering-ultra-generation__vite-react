#!/usr/bin/env node
/** Opt-in local PostgreSQL verification. Never connects to a remote database.
 * node scripts/pokemon-battle/held-db-check.mjs
 * Creates a schema-only database in the named local Docker container; retains it for inspection.
 */
import fs from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'

const container = 'supabase_db_pokedex'
const database = `held_verify_${Date.now()}`
const root = new URL('../../', import.meta.url)
function run(args, input) {
  const result = spawnSync('docker', ['exec', '-i', container, ...args], {
    input, encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024,
  })
  if (result.status !== 0) throw new Error(result.stderr.slice(-2500) || result.stdout.slice(-2500))
  return result.stdout
}
const sql = (input) => run(['psql', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1', '-At'], input)
function session(input) {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1', '-At'])
    let output = ''
    const timer = setTimeout(() => { child.kill(); reject(new Error('Concurrent SQL session timed out')) }, 30000)
    child.stdout.on('data', (chunk) => { output += chunk })
    child.stderr.on('data', (chunk) => { output += chunk })
    child.on('error', (error) => { clearTimeout(timer); reject(error) })
    child.on('exit', (code) => { clearTimeout(timer); code === 0 ? resolve(output) : reject(new Error(output)) })
    child.stdin.end(input)
  })
}

try {
  console.log(`Local isolated test database: ${database}`)
  run(['createdb', '-U', 'postgres', database])
  const schema = run(['pg_dump', '-U', 'postgres', '-d', 'postgres', '--schema-only', '--no-owner', '--no-privileges'])
  sql(schema)
  const migration = fs.readFileSync(new URL('supabase/migrations/20261213000000_held_items.sql', root), 'utf8')
  const hasItems = sql("select coalesce(to_regclass('public.held_items')::text,'');").trim()
  if (!hasItems) {
    sql(migration)
    sql(fs.readFileSync(new URL('supabase/migrations/20261213000100_held_item_confirmed_donor.sql', root), 'utf8'))
  } else {
    // A schema-only copy includes migrated functions/tables but intentionally no catalogue rows.
    const catalogue = migration.match(/insert into public\.held_items[^;]+;/g)
    if (!catalogue?.length) throw new Error('Held-item catalogue seed not found')
    sql(catalogue.join('\n'))
    // pg_dump omits ACLs to avoid extension-owner permissions; restore this feature's explicit ACL contract.
    sql(`grant usage on schema public to authenticated;
      grant select on public.held_items,public.held_bag to authenticated;
      revoke execute on function public.battle_held_rules(),public.battle_give_held(uuid,text,text,numeric) from public,anon,authenticated;
      revoke execute on function public.pokemon_hold_item(uuid,text,uuid) from public,anon;
      grant execute on function public.pokemon_hold_item(uuid,text,uuid) to authenticated;`)
  }
  sql(fs.readFileSync(new URL('supabase/tests/database/held_items.test.sql', root), 'utf8'))
  console.log('PASS: rollback SQL behavior, permissions, reward replay and drop distribution')
  const owner = '10000000-0000-0000-0000-000000000001'
  const a = '20000000-0000-0000-0000-000000000001'
  const b = '20000000-0000-0000-0000-000000000002'
  sql(`insert into auth.users(id) values('${owner}');
    insert into public.pokemon_individuals(id,user_id,pokemon_id,personality,appearance,potential) values
    ('${a}','${owner}',25,1,'{"v":3,"palette":"origin","shift":[[0,0,0],[0,0,0],[0,0,0]]}','{"stars":3}'),
    ('${b}','${owner}',6,2,'{"v":3,"palette":"origin","shift":[[0,0,0],[0,0,0],[0,0,0]]}','{"stars":3}');
    insert into public.held_bag values('${owner}','lifeorb',1);`)
  const equip = (id) => `begin; set local role authenticated;
    select set_config('request.jwt.claim.sub','${owner}',true);
    select public.pokemon_hold_item('${id}','lifeorb'); select pg_sleep(0.5); commit;`
  await Promise.all([session(equip(a)), session(equip(b))])
  const total = sql(`select (select count(*) from public.pokemon_individuals where user_id='${owner}' and held_item='lifeorb')
    + coalesce((select sum(count) from public.held_bag where user_id='${owner}' and item_id='lifeorb'),0);`).trim()
  if (total !== '1') throw new Error(`Copy conservation failed: ${total}`)
  console.log('PASS: overlapping authenticated equips preserve exactly one copy')
  console.log('Test database retained; no source database data copied or changed.')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
