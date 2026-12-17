#!/usr/bin/env node
/** READ-ONLY audit of the LOCAL Supabase database after real battles were played in the app.
 *   node scripts/pokemon-battle/rankings-local-audit.mjs [--database postgres]
 * Fixed container supabase_db_pokedex only; every statement runs in a read-only transaction. No ids, emails or tokens are printed.
 * It verifies what the played battles actually left behind. It cannot prove a victory was honest: results stay client-reported.
 */
import { spawnSync } from 'node:child_process'

const database = process.argv.includes('--database') ? process.argv[process.argv.indexOf('--database') + 1] : 'postgres'
if (!/^[a-z0-9_]{1,63}$/.test(database)) throw new Error('bad database name')
function query(sql) {
  const r = spawnSync('docker', ['exec', '-i', 'supabase_db_pokedex', 'psql', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1', '-At'], {
    input: `begin read only;\n${sql}\nrollback;`, encoding: 'utf8', timeout: 60000,
  })
  if (r.status !== 0) throw new Error((r.stderr || r.stdout).slice(-1500))
  return r.stdout.split('\n').filter((l) => l && l !== 'BEGIN' && l !== 'ROLLBACK').join('\n')
}
const checks = []
const check = (name, ok, detail = '') => { checks.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}${detail ? ` — ${detail}` : ''}`) }

try {
  const installed = query("select to_regclass('public.battle_rank_snapshots') is not null and to_regprocedure('public.battle_rankings(text,integer)') is not null;") === 't'
  check('ranking migration is applied to this database', installed, installed ? '' : 'apply supabase/migrations/20261216000000_battle_rankings.sql first (see docs/release/rankings-integration-test.md)')
  if (!installed) process.exit(1)

  // Tickets claimed BEFORE the migration never get a snapshot (nothing is reconstructed). Pass --since <ISO time> = when it was applied;
  // without it, the first stored snapshot marks the start, so a first post-migration claim that failed to snapshot would go unnoticed.
  const sinceIndex = process.argv.indexOf('--since')
  const sinceArg = sinceIndex > 0 ? process.argv[sinceIndex + 1] : null
  if (sinceArg && Number.isNaN(Date.parse(sinceArg))) throw new Error('--since needs an ISO timestamp')
  const since = sinceArg ?? query('select coalesce(min(captured_at)::text, \'\') from public.battle_rank_snapshots;')
  const rows = since
    ? query(`select t.status, (s.ticket is not null)::int, coalesce(jsonb_array_length(s.roster),0)
        from public.battle_tickets t left join public.battle_rank_snapshots s on s.ticket = t.id
        where t.kind='gym' and t.status in ('playing','won','lost','draw') and t.claimed_at >= '${since.replace(/[^0-9TZ:.+ -]/g, '')}'::timestamptz
        order by t.claimed_at desc limit 20;`).split('\n').filter(Boolean).map((l) => l.split('|'))
    : []
  console.log(`Gym tickets claimed since ${since || '(no snapshot yet)'}: ${rows.length}`)
  const noSnap = rows.filter(([, snap]) => snap === '0').length
  check('every gym ticket claimed since the migration has a snapshot', rows.length > 0 && noSnap === 0,
    rows.length === 0 ? 'no gym battle claimed since the migration: play one first (or pass --since)' : noSnap ? `${noSnap} of ${rows.length} claimed without a snapshot` : `${rows.length} checked`)

  const leaked = query(`select count(*) from public.battle_rank_snapshots s join auth.users u on u.id = s.user_id
    where s.roster::text like '%' || u.id::text || '%' or s.roster::text like '%' || coalesce(u.email,'~none~') || '%'
       or exists (select 1 from jsonb_array_elements(s.roster) e where e ? 'uid' or e ? 'id' or e ? 'nickname');`)
  check('no snapshot contains an account id, email, individual id or nickname', leaked === '0', `${leaked} offending`)

  // publication is checked through the real RPC, per opponent, as an authenticated owner of one of its snapshots
  const targets = query("select distinct target from public.battle_rank_snapshots order by target limit 30;").split('\n').filter(Boolean)
  let publishedLoss = 0, duplicateOwner = 0, tooMany = 0
  for (const target of targets) {
    const owner = query(`select user_id from public.battle_rank_snapshots where target='${target.replace(/[^a-z0-9-]/g, '')}' limit 1;`)
    const ranked = query(`set local role authenticated; select set_config('request.jwt.claim.sub','${owner}',true);
      select (e->>'id'), (e->>'turns') from jsonb_array_elements(public.battle_rankings('${target.replace(/[^a-z0-9-]/g, '')}',20)) e;`)
      .split('\n').filter((l) => /^[0-9a-f-]{36}\|/.test(l)).map((l) => l.split('|')[0])
    if (ranked.length > 20) tooMany++
    if (new Set(ranked).size !== ranked.length) duplicateOwner++
    if (ranked.length) {
      const bad = query(`select count(*) from public.battle_tickets where id in (${ranked.map((id) => `'${id}'`).join(',')}) and status <> 'won';`)
      publishedLoss += Number(bad)
    }
  }
  check('rankings never list a ticket that was not won', publishedLoss === 0, `${targets.length} opponent(s) with snapshots`)
  check('rankings return at most 20 entries and no repeated entry', tooMany === 0 && duplicateOwner === 0)

  const unsupported = query("select count(*) from public.battle_rank_snapshots where jsonb_typeof(roster) <> 'array' or jsonb_array_length(roster) not between 1 and 6;")
  check('every snapshot is a 1–6 member array', unsupported === '0', `${unsupported} invalid`)
  console.log('\nManual follow-ups the audit cannot see: team/item edited AFTER claim must not change a stored snapshot (compare in the app), copy preview on a second account, phone layout.')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
if (checks.some((c) => !c.ok)) process.exitCode = 1
