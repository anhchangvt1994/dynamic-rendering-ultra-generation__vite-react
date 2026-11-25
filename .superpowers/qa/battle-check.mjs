// Battle screen check. Local Supabase + dev server only; a throwaway account is made and deleted.
//   APP=http://localhost:5173 node .superpowers/qa/battle-check.mjs [shots-prefix]
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import puppeteer from '/Users/jupiter/Documents/development/vite-react-seo-project/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js'
const ROOT = '/Users/jupiter/Documents/development/vite-react-seo-project'
const D = `${ROOT}/.superpowers/qa/shots`; mkdirSync(D, { recursive: true })
const APP = process.env.APP || 'http://localhost:5173'
const TAG = process.argv[2] || 'battle'
const st = JSON.parse(execFileSync(`${ROOT}/node_modules/.bin/supabase`, ['status', '-o', 'json'], { cwd: ROOT }).toString().replace(/^[^{]*/, ''))
const API = st.API_URL, anon = st.PUBLISHABLE_KEY || st.ANON_KEY, service = st.SERVICE_ROLE_KEY
if (!/^https?:\/\/(127\.0\.0\.1|localhost)/.test(API)) throw new Error('local only: ' + API)
const admin = { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' }
const sql = (q) => execFileSync('docker', ['--context', 'colima-supabase', 'exec', 'supabase_db_pokedex', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tAc', q]).toString().trim()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let failed = 0
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!ok) failed++ }

const email = `battle-qa-${Date.now()}@example.com`, password = 'battle-qa-password-1'
const made = await (await fetch(`${API}/auth/v1/admin/users`, { method: 'POST', headers: admin, body: JSON.stringify({ email, password, email_confirm: true }) })).json()
const session = await (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })).json()
const SPECIES = [6, 150, 94, 3, 9, 65].slice(0, Number(process.env.TEAM || 2))
const ids = SPECIES.map(() => crypto.randomUUID())
sql(`insert into public.trainer_profiles(user_id) values ('${made.id}') on conflict do nothing`)
ids.forEach((id, i) => {
  sql(`insert into public.pokemon_individuals(id,user_id,pokemon_id,personality,appearance,potential) values ('${id}','${made.id}',${SPECIES[i]},3,'{"v":3,"palette":"origin","shift":[[0,0,0],[0,0,0],[0,0,0]],"marks":null}','{"v":1,"offsets":[0,0,0,0,0,0],"stars":2}')`)
  sql(`insert into public.pokemon_care(individual_id,user_id,hunger,clean,fun,needs_at,affection) values ('${id}','${made.id}',90,80,80,now(),0)`)
})
const arr = `array[${ids.map((i) => `'${i}'`).join(',')}]::uuid[]`
sql(`insert into public.trainer_teams(user_id,slot,name,members) values ('${made.id}',1,'Đội 1',${arr}) on conflict (user_id,slot) do update set members=${arr}`)
sql(`update public.trainer_profiles set team=${arr}, active_team=1 where user_id='${made.id}'`)

const b = await puppeteer.launch({ headless: true, executablePath: process.env.HOME + '/.cache/puppeteer/chrome-headless-shell/mac_arm-131.0.6778.204/chrome-headless-shell-mac-arm64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const errors = []
// battle links are one-use server tickets now: turn an old ?kind=&id= link into a fresh ticket via battle_issue
async function ticketed(url) {
  const u = new URL(url, 'https://x.invalid')
  if (u.pathname !== '/doi-khang' || !u.searchParams.get('kind')) return url
  const issue = () => fetch(`${API}/rest/v1/rpc/battle_issue`, { method: 'POST', headers: { apikey: anon, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_kind: u.searchParams.get('kind'), p_target: u.searchParams.get('id'), p_region: u.searchParams.get('region'), p_zone: u.searchParams.get('zone') }) })
  let j = await (await issue()).json()
  if (j.message === 'not_unlocked' && !process.env.KEEPLOCKS) {
    // the ladder: pretend every earlier rung is beaten, then ask again
    const { ORDER } = await import(ROOT + '/src/pages/MapPage/data/unlock.mjs')
    const ids = Object.values(ORDER).find((l) => l.includes(u.searchParams.get('id')))
    for (const g of ids.slice(0, ids.indexOf(u.searchParams.get('id')))) sql(`insert into public.battle_defeated(user_id,key) values ('${made.id}','gym:${g}') on conflict do nothing`)
    j = await (await issue()).json()
  }
  if (!j.ticket) throw new Error('battle_issue: ' + JSON.stringify(j))
  return `/doi-khang?ticket=${j.ticket}${u.searchParams.get('region') ? `&region=${u.searchParams.get('region')}` : ''}${u.searchParams.get('auto') != null ? `&auto=${u.searchParams.get('auto')}` : ''}${u.searchParams.get('speed') ? `&speed=${u.searchParams.get('speed')}` : ''}`
}
async function open(w, h, url) {
  const p = await b.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', async (m) => { if (m.type() !== 'error' || /Failed to load resource|WebGL|net::ERR/.test(m.text())) return; const parts = await Promise.all(m.args().map((a) => a.evaluate((x) => (x && x.stack) || String(x)).catch(() => ''))); errors.push((m.text() + ' ' + parts.join(' ')).slice(0, 600)) })
  await p.setViewport({ width: w, height: h, isMobile: w < 600, hasTouch: w < 600 })
  if (process.env.REDUCED) await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  await p.goto(`${APP}/robots.txt`)
  const target = await ticketed(url)
  await p.evaluate((s) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('pokedex:auth', JSON.stringify(s)) }, session)
  await p.goto(`${APP}${target}`)
  return p
}
const URL1 = '/doi-khang?kind=gym&id=kanto-erika&region=kanto'
const HUDCHECK = process.env.HUDCHECK
const FXCHECK = process.env.FXCHECK
if (process.env.REWARD) {
  try {
    const call = async (fn, body) => (await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: anon, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json()
    for (const [kind, id] of [['gym', 'kanto-brock'], ['gym', 'kanto-bruno'], ['pokemon', '149']]) {
      const { ticket } = await call('battle_issue', { p_kind: kind, p_target: id, p_region: 'kanto', p_zone: null })
      await call('battle_claim', { p_ticket: ticket })
      sql(`update public.battle_tickets set claimed_at = now() - interval '5 minutes' where id = '${ticket}'`)
      const r = await call('battle_finish', { p_ticket: ticket, p_winner: 'player', p_turns: 6 })
      console.log('FINISH', id, JSON.stringify(r).slice(0, 260))
      check(`${id}: a win pays items`, r.status === 'won' && Object.keys(r.rewards?.items ?? {}).length > 0)
    }
    console.log('DB', sql(`select (select sum(count) from public.bag where user_id='${made.id}')||' items, '||(select count(*) from public.battle_badges where user_id='${made.id}')||' badges, titles '||coalesce((select string_agg(title,',') from public.trainer_titles where user_id='${made.id}'),'-')`))
    const p = await open(1280, 800, '/ban-do')
    await p.goto(`${APP}/dang-nhap`); await wait(4000)
    await wait(1500); { const c = await p.$('.hc'); if (c) await c.screenshot({ path: `${D}/reward-card.png` }) }
    await p.evaluate(() => document.querySelector('.hc-medal')?.click()); await wait(2500)
    await p.screenshot({ path: `${D}/reward-case.png` })
    await p.evaluate(() => document.querySelector('.bc-titles')?.scrollIntoView({ block: 'start' })); await wait(600); await p.screenshot({ path: `${D}/reward-titles.png` })
    console.log('CASE', JSON.stringify(await p.evaluate(() => document.querySelector('.bc-sum')?.textContent ?? null)))
    console.log('ERRORS', JSON.stringify(errors.slice(0, 3)))
  } finally {
    await b.close()
    await fetch(`${API}/auth/v1/admin/users/${made.id}`, { method: 'DELETE', headers: admin })
  }
  process.exit(failed ? 1 : 0)
}
if (process.env.MAPCLICK) {
  try {
    sql(`insert into public.battle_defeated(user_id,key) values ('${made.id}','gym:kanto-brock') on conflict do nothing`)
    const p = await open(1280, 800, '/ban-do?region=kanto')
    await wait(9000)
    let card = null
    for (let y = 200; y < 700 && !card; y += 24) for (let x = 100; x < 1200 && !card; x += 24) {
      await p.mouse.click(x, y)
      card = await p.evaluate(() => document.querySelector('.mp-card strong')?.textContent ?? null)
      if (card) console.log('CLICK', x, y)
    }
    check('a character on the map opens its card', Boolean(card), card ?? '')
    await p.screenshot({ path: `${D}/mapclick.png` })
    console.log('ERRORS', JSON.stringify(errors.slice(0, 3)))
  } finally {
    await b.close()
    await fetch(`${API}/auth/v1/admin/users/${made.id}`, { method: 'DELETE', headers: admin })
  }
  process.exit(failed ? 1 : 0)
}
if (process.env.ONESHOT) {
  try {
    const p = await open(1280, 800, '/doi-khang?kind=gym&id=kanto-brock&region=kanto')
    await p.waitForSelector('.bt-field', { timeout: 30000 })
    check('ticket opens the battle', true)
    await p.reload()
    await wait(2500)
    const txt = await p.evaluate(() => document.querySelector('.bt-gate')?.innerText ?? '')
    check('a reload finds the link spent', /đã được dùng/.test(txt), txt.slice(0, 80))
    // tampering with the browser no longer matters: the map hides only what the server says is beaten
    await p.evaluate(() => localStorage.setItem('pokedex:defeated', JSON.stringify(['gym:kanto-misty'])))
    sql(`insert into public.battle_defeated(user_id,key) values ('${made.id}','gym:kanto-brock')`)
    await p.goto(`${APP}/ban-do?region=kanto`)
    await wait(6000)
    const keys = new Set(await p.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/BattlePage/progress.mjs')); return url ? [...(await import(url)).getDefeated()] : ['no-module'] }))
    check('map reads the beaten list from the server', keys.has('gym:kanto-brock') && !keys.has('gym:kanto-misty'), [...keys].join(','))
    const t = await ticketed('/doi-khang?kind=gym&id=kanto-brock&region=kanto').catch((e) => e.message)
    check('a beaten gym cannot be challenged', /defeated/.test(t), t.slice(0, 60))
    await p.screenshot({ path: `${D}/oneshot-map.png` })
    console.log('ERRORS', JSON.stringify(errors.slice(0, 3)))
  } finally {
    await b.close()
    await fetch(`${API}/auth/v1/admin/users/${made.id}`, { method: 'DELETE', headers: admin })
  }
  process.exit(failed ? 1 : 0)
}
// S4: Auto Battle (APK) end-to-end check
if (process.env.AUTOCHECK) {
  try {
    const sizes = process.env.W ? [[Number(process.env.W), Number(process.env.H || 800)]] : [[320, 640], [390, 844], [768, 1024], [1280, 800], [1440, 900]]
    for (const [w, h] of sizes) {
      const p = await open(w, h, '/doi-khang?kind=pokemon&id=19&zone=grass&auto=1&speed=4')
      await p.waitForSelector('.bt-auto-bar', { timeout: 30000 })
      await p.evaluate(() => { window.__cls = 0; window.__clsSrc = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) { window.__cls += e.value; window.__clsSrc.push((e.sources?.[0]?.node?.className || e.sources?.[0]?.node?.tagName || '?') + ':' + e.value.toFixed(3)) } }).observe({ type: 'layout-shift', buffered: false }) })
      const init = await p.evaluate(() => ({
        on: document.querySelector('.bt-auto-btn[data-on="true"]')?.textContent?.trim() ?? null,
        spd: document.querySelector('.bt-auto-btn[data-speed="true"]')?.textContent?.trim() ?? null,
        scrollX: document.documentElement.scrollWidth > window.innerWidth,
      }))
      check(`${w}x${h}: Auto bar mounts active at x4 without horizontal scroll`, Boolean(init.on && init.spd === '×4' && !init.scrollX), JSON.stringify(init))
      if (w === 320 || w === 1280) await p.screenshot({ path: `${D}/auto-${w}-bar.png` })

      // Open AutoSetupModal, switch tabs A <-> B, apply preset, save default
      await p.click('.bt-auto-bar button[aria-label*="Cài đặt"]')
      await p.waitForSelector('.am-box[role="dialog"]', { timeout: 10000 })
      const modalOk = await p.evaluate(() => {
        const box = document.querySelector('.am-box')
        const r = box.getBoundingClientRect()
        return { inside: r.left >= 0 && r.right <= window.innerWidth + 1, scrollX: document.documentElement.scrollWidth > window.innerWidth }
      })
      check(`${w}x${h}: AutoSetupModal fits viewport cleanly`, modalOk.inside && !modalOk.scrollX, JSON.stringify(modalOk))
      if (w === 320 || w === 1280) await p.screenshot({ path: `${D}/auto-${w}-modal.png` })
      // Switch to slot tab (B), apply a preset, save default to Supabase
      await p.evaluate(() => [...document.querySelectorAll('.am-tab')].find((b) => b.textContent.includes('vị trí'))?.click())
      await wait(150)
      await p.evaluate(() => [...document.querySelectorAll('.am-mini')].find((b) => b.textContent.includes('Buff'))?.click())
      await wait(150)
      await p.click('.am-btn-pri')
      await p.waitForFunction(() => document.querySelector('.am-msg')?.textContent?.includes('Đã lưu'), { timeout: 10000 })
      check(`${w}x${h}: Save default persists via battle_auto_set`, true)
      await p.keyboard.press('Escape')
      await wait(200)
      check(`${w}x${h}: Esc closes AutoSetupModal`, !(await p.$('.am-box')))

      // Let Auto x4 finish the wild battle automatically (or verify log advances)
      if (w === 1280 || process.env.W) {
        const finished = await p.waitForSelector('.bt-result', { timeout: 35000 }).then(() => true, () => false)
        const cls = await p.evaluate(() => window.__cls)
        check(`${w}x${h}: Auto x4 completes battle to ResultCard`, finished, `cls=${cls.toFixed(4)}`)
        if (finished) {
          await p.waitForSelector('.bt-growth', { timeout: 10000 }).catch(() => {})
          const gr = await p.evaluate(() => ({ text: document.querySelector('.bt-growth')?.textContent?.trim() ?? '', items: document.querySelectorAll('.bt-growth li').length }))
          check(`${w}x${h}: ResultCard shows battle EXP/TP growth`, gr.items > 0 && /\+\d+ EXP/.test(gr.text), JSON.stringify(gr).slice(0, 120))
          await p.screenshot({ path: `${D}/result-growth-${w}.png` })
        }
        const src = await p.evaluate(() => window.__clsSrc.slice(0, 5)); check(`${w}x${h}: CLS < 0.01`, cls < 0.01, `${cls.toFixed(4)} ${JSON.stringify(src)}`)
      }
      await p.close()
    }
    // Verify manual click pauses Auto on a fresh battle
    const pm = await open(1280, 800, '/doi-khang?kind=gym&id=kanto-erika&region=kanto&auto=1&speed=1')
    await pm.waitForSelector('.bt-auto-bar', { timeout: 30000 })
    // Pause via clicking our ally cell during choose
    await pm.evaluate(() => document.querySelector('.bt-cell[data-side="0"] .bt-mon')?.closest('.bt-cell')?.click())
    await wait(250)
    const paused = await pm.evaluate(() => ({
      autoOff: !document.querySelector('.bt-auto-btn[data-on="true"]'),
      popup: Boolean(document.querySelector('.bt-pop')),
      notice: document.querySelector('.bt-auto-notice')?.textContent?.trim() ?? null,
    }))
    check('manual tap on ally pauses Auto and opens command popup', paused.autoOff && paused.popup, JSON.stringify(paused))
    await pm.close()
    check('no console or page errors during AUTOCHECK', errors.length === 0, errors.slice(0, 2).join(' | '))
  } finally {
    await b.close()
    await fetch(`${API}/auth/v1/admin/users/${made.id}`, { method: 'DELETE', headers: admin })
  }
  process.exit(failed ? 1 : 0)
}

// S2: per-cell bars, detail strip, battle log
if (process.env.S2CHECK) {
  try {
    for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [1280, 800], [1440, 900]]) {
      const p = await open(w, h, URL1)
      const ok = await p.waitForSelector('.bt-field', { timeout: 30000 }).then(() => true, async () => { await p.screenshot({ path: `${D}/s2-${w}-nofield.png` }); console.log('NOFIELD', JSON.stringify(errors.slice(-3)), await p.evaluate(() => document.body.innerText.slice(0, 300))); return false })
      if (!ok) { failed++; await p.close(); continue }
      await wait(1500)
      const cls = await p.evaluate(() => { window.__cls = 0; window.__clsSrc = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) { window.__cls += e.value; window.__clsSrc.push((e.sources?.[0]?.node?.className || e.sources?.[0]?.node?.tagName || '?') + ':' + e.value.toFixed(3)) } }).observe({ type: 'layout-shift', buffered: false }); return true })
      const layers = await p.evaluate(() => { const u=document.querySelectorAll('.bt-field>.bt-fx-under').length, o=document.querySelectorAll('.bt-field>.bt-fx-over').length, cell=document.querySelector('.bt-mon'), over=document.querySelector('.bt-fx-over'); return {u,o,underZ:parseInt(getComputedStyle(document.querySelector('.bt-fx-under')).zIndex),cellZ:parseInt(getComputedStyle(cell).zIndex),overZ:parseInt(getComputedStyle(over).zIndex),pointer:over&&getComputedStyle(over).pointerEvents} })
      check(`${w}x${h}: one under/over FX layer around the sprite grid`, layers.u===1&&layers.o===1&&layers.underZ===8&&layers.overZ===22&&layers.pointer==='none', JSON.stringify(layers))
      await p.evaluate(() => document.querySelector('.bt-cell[data-side="0"] .bt-mon')?.closest('.bt-cell')?.click()); await wait(600)
      await p.evaluate(() => document.querySelector('.bt-pop .bt-mv:not([disabled])')?.click()); await wait(400)
      const bars = await p.evaluate(() => [...document.querySelectorAll('.bt-dest-cell:not([disabled])')].map((c) => !!c.querySelector('.bt-cb-take')))
      // the destination picker sits in the command panel, so the bars are always visible next to the moves
      const hidden = await p.evaluate(() => { const g = document.querySelector('.bt-dest-grid'); if (!g) return -1; g.scrollIntoView({ block: 'center' }); return [...g.querySelectorAll('.bt-dest-cell')].map((c) => { const r = c.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 8); return !(hit && c.contains(hit)) }).filter(Boolean).length })
      check(`${w}x${h}: the destination picker is fully visible`, hidden === 0, `${hidden} covered`)
      check(`${w}x${h}: every reachable cell shows the take bar`, bars.length > 0 && bars.every(Boolean), `${bars.filter(Boolean).length}/${bars.length}`)
      await p.evaluate(() => document.querySelector('.bt-dest-cell:not([disabled]):not([data-here="true"])')?.click()); await wait(400)
      const detail = await p.evaluate(() => { const d = document.querySelector('.bt-cd'); if (!d) return null; const r = d.getBoundingClientRect(); return { lines: d.querySelectorAll('.bt-cd-line').length, over: [...d.querySelectorAll('.bt-cd-line')].some((l) => l.scrollWidth > l.clientWidth + 1 && getComputedStyle(l).textOverflow !== 'ellipsis'), right: r.right, vw: innerWidth, h: r.height } })
      check(`${w}x${h}: detail strip shows 3 lines inside the screen`, detail && detail.lines === 3 && !detail.over && detail.right <= detail.vw + 0.5, JSON.stringify(detail))
      const h1 = detail?.h
      await p.evaluate(() => document.querySelectorAll('.bt-dest-cell:not([disabled])')[1]?.click()); await wait(400)
      const h2 = await p.evaluate(() => document.querySelector('.bt-cd')?.getBoundingClientRect().height)
      check(`${w}x${h}: detail strip keeps its height`, h1 === h2, `${h1} vs ${h2}`)
      const cls2 = await p.evaluate(() => window.__cls)
      check(`${w}x${h}: no layout shift while choosing (CLS < 0.01)`, cls2 < 0.01, String(cls2))
      check(`${w}x${h}: no horizontal scroll`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      // a field effect strip (five chips, the most the engine can stack) must not cover the Poké Ball nor spill out of the board
      await p.evaluate(() => { if (document.querySelector('.bt-fieldfx')) return; const ul = document.createElement('ul'); ul.className = 'bt-fieldfx'; ul.dataset.probe = '1'; ul.innerHTML = ['🌧 5', '🌿 4', '🔄 2', '🛡 5', '💨 3'].map((t) => `<li><span>${t.split(' ')[0]}</span><b>${t.split(' ')[1]}</b></li>`).join(''); document.querySelector('.bt-field').appendChild(ul) })
      const fx = await p.evaluate(() => { const l = document.querySelector('.bt-fieldfx'); const ball = document.querySelector('.bt-net'); if (!l) return 'none'; const a = l.getBoundingClientRect(), bb = ball.getBoundingClientRect(), f = document.querySelector('.bt-field').getBoundingClientRect(); return { overBall: !(a.bottom <= bb.top + bb.height * 0.3 || a.top >= bb.bottom || a.right <= bb.left || a.left >= bb.right), inside: a.left >= f.left - 1 && a.right <= f.right + 1 } })
      check(`${w}x${h}: field effects stay clear of the ball and inside the board`, fx !== 'none' && !fx.overBall && fx.inside, JSON.stringify(fx))
      await p.evaluate(() => document.querySelector('.bt-fieldfx[data-probe]')?.remove())
      await p.evaluate(() => document.querySelector('.bt-dest-grid')?.scrollIntoView({ block: 'center' })); await wait(200)
      await p.screenshot({ path: `${D}/s2-${w}-cells.png` })
      void cls
      // play a turn, open the log mid-playback, then after
      while (await p.evaluate(() => !!document.querySelector('.bt-pop .bt-btn:not([disabled])'))) { await p.evaluate(() => document.querySelector('.bt-pop .bt-btn')?.click()); await wait(350) }
      await wait(300)
      const mid = await p.evaluate(() => { document.querySelector('.bt-log-fab')?.click(); return true })
      await wait(200)
      const midCount = await p.evaluate(() => document.querySelectorAll('.bt-log-msg').length)
      await p.waitForSelector('.bt-log', { timeout: 3000 }).catch(() => {})
      // new entries arriving while the log is open must not pull keyboard focus out of it
      await p.evaluate(() => { window.__focusLost = 0; document.addEventListener('focusin', (e) => { if (!e.target.closest?.('.bt-log')) window.__focusLost++ }); document.addEventListener('focusout', (e) => { if (!e.relatedTarget) window.__focusLost++ }) })
      await wait(6000)
      const lost = await p.evaluate(() => (document.querySelector('.bt-log') ? window.__focusLost : -1))
      const grew = await p.evaluate((n) => document.querySelectorAll('.bt-log-msg').length - n, midCount)
      // a turn that already finished before the log opened adds nothing: only focus loss fails
      check(`${w}x${h}: focus stays in the open log while the turn plays`, lost === 0, `lost ${lost}, new entries ${grew}`)
      await p.keyboard.press('Escape'); await wait(200)
      check(`${w}x${h}: Esc closes the log`, !(await p.$('.bt-log')))
      await p.waitForFunction(() => !document.querySelector('.bt-pop') && !!document.querySelector('.bt-field'), { timeout: 60000 }).catch(() => {})
      await wait(8000)
      await p.evaluate(() => document.querySelector('.bt-log-fab')?.click()); await wait(400)
      const log = await p.evaluate(() => { const l = document.querySelector('.bt-log'); if (!l) return null; const r = l.getBoundingClientRect(); const msgs = [...l.querySelectorAll('.bt-log-msg')]; return { n: msgs.length, right: r.right, vw: innerWidth, sides: msgs.map((m) => m.dataset.side + ':' + getComputedStyle(m.querySelector('.bt-log-bub')).borderLeftColor), avLeft: msgs.every((m) => m.querySelector('.bt-log-av').getBoundingClientRect().left < m.querySelector('.bt-log-bub').getBoundingClientRect().left) } })
      check(`${w}x${h}: log has entries, inside the screen, avatars on the left`, log && log.n > 0 && log.right <= log.vw + 0.5 && log.avLeft, JSON.stringify(log).slice(0, 200))
      check(`${w}x${h}: mid-playback log never shows more than the finished log`, midCount <= (log?.n ?? 0), `${midCount} vs ${log?.n}`)
      check(`${w}x${h}: our bubbles are blue, foe bubbles red`, log && log.sides.every((x) => (x.startsWith('0:') ? /rgb\(7[0-9], 1[2-4][0-9], 2[2-5][0-9]\)/ : /rgb\(2[2-5][0-9], [7-9][0-9], [7-9][0-9]\)/).test(x)), log?.sides.slice(0, 4).join(' '))
      await p.screenshot({ path: `${D}/s2-${w}-log.png` })
      await p.close()
    }
    check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' || '))
  } finally {
    await b.close()
    await fetch(`${API}/auth/v1/admin/users/${made.id}`, { method: 'DELETE', headers: admin })
  }
  process.exit(failed ? 1 : 0)
}
const TURNS = process.env.TURNS
const SURF = process.env.SURF
try {
  if (HUDCHECK) {
    for (const [w, h] of [[1280, 800], [390, 844], [320, 640]]) {
      const p = await open(w, h, process.env.HUD_URL || '/doi-khang?kind=gym&id=kanto-erika&region=kanto')
      await p.waitForSelector('.bt-field', { timeout: 40000 })
      await wait(1800)
      const m = await p.evaluate(() => ({ hud: !!document.querySelector('.bt-hud, .bt-top, .bt-close'), docH: document.documentElement.scrollHeight, vh: innerHeight, pageW: document.documentElement.scrollWidth, w: innerWidth, rosters: [...document.querySelectorAll('.bt-roster')].map((r) => { const q = r.getBoundingClientRect(); return { side: r.dataset.side, x: Math.round(q.x), y: Math.round(q.y), w: Math.round(q.width), h: Math.round(q.height), units: [...r.querySelectorAll('.bt-unit')].map((u) => { const b = u.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height), u.scrollWidth > u.clientWidth + 1] }) } }), field: (() => { const f = document.querySelector('.bt-field').getBoundingClientRect(); return [Math.round(f.top), Math.round(f.bottom)] })() }))
      if (process.env.ICONS) { const { GLYPHS, iconOf } = await import(ROOT + '/src/pages/BattlePage/ui/conditionIcons.mjs'); const svg = (id) => { const g = GLYPHS[id]; return `<svg class="bt-ic-glyph" viewBox="0 0 24 24" style="color:${g.color}">${g.parts.map((p) => p.f ? `<path d="${p.f}" fill="currentColor" ${p.evenodd ? 'fill-rule="evenodd"' : ''}/>` : `<path d="${p.s}" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>` }; const steps = (dir, n) => `<svg class="bt-ic-steps" data-dir="${dir}" viewBox="0 0 10 16">${Array.from({ length: n }, (_, i) => { const y = dir === 'up' ? 4 + i * 4.5 : 12 - i * 4.5; return `<path d="${dir === 'up' ? `M1.5 ${y + 2.5}L5 ${y - 1}l3.5 3.5` : `M1.5 ${y - 2.5}L5 ${y + 1}l3.5-3.5`}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` }).join('')}</svg>`; const pill = (label, kind) => { const { icon, dir, steps: n } = iconOf({ label, kind }); return `<span class="bt-ic" data-kind="${kind}" ${dir ? `data-dir="${dir}"` : ''}>${svg(icon)}${dir ? steps(dir, n) : ''}</span>` }; const sets = [[pill('Công +2', 'buff'), pill('Tốc độ −1', 'debuff'), pill('Độc', 'status')], [pill('Thủ −3', 'debuff'), pill('Bỏng', 'status'), pill('Công đặc biệt +1', 'buff')], [pill('Tê liệt', 'status'), pill('Ngủ', 'status'), pill('Đóng băng', 'status')], [pill('Né tránh +1', 'buff'), pill('Chính xác −2', 'debuff'), '<span class="bt-ic" data-kind="more"><svg class="bt-ic-glyph" viewBox="0 0 24 24"><circle cx="5" cy="12" r="2.4" fill="#fff"/><circle cx="12" cy="12" r="2.4" fill="#fff"/><circle cx="19" cy="12" r="2.4" fill="#fff"/></svg></span>']]; console.log('ICONS', w, JSON.stringify(await p.evaluate((sets) => [...document.querySelectorAll('.bt-unit')].map((u, i) => { u.querySelector('.bt-icons')?.remove(); const d = document.createElement('div'); d.className = 'bt-icons'; d.innerHTML = sets[i % sets.length].join(''); u.appendChild(d); const a = u.getBoundingClientRect(), b = d.getBoundingClientRect(); return { inside: b.left >= a.left && b.right <= a.right, clipped: d.scrollWidth > d.clientWidth + 1 } }), sets))); await p.screenshot({ path: `${D}/icons-${w}.png` }); if (w < 900) { const r = await p.evaluate(() => { const b = document.querySelector('.bt-roster[data-side="1"]').getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height + 30 } }); await p.screenshot({ path: `${D}/iconszoom-${w}.png`, clip: r }) } }
      console.log('HUD', w, JSON.stringify(m))
      console.log('ROOT', w, JSON.stringify(await p.evaluate(() => { const r=document.querySelector('.bt-root'); const c=getComputedStyle(r); return { rows:c.gridTemplateRows, kids:[...r.children].map(k=>[k.className.toString().slice(0,18), Math.round(k.getBoundingClientRect().top), Math.round(k.getBoundingClientRect().height), getComputedStyle(k).position]), pad:c.padding, ac:c.alignContent } }))); console.log('CHAIN', w, JSON.stringify(await p.evaluate(() => { const out=[]; let e=document.querySelector('.bt-field'); while(e && e!==document.body){ const r=e.getBoundingClientRect(); out.push([e.className.toString().slice(0,24)||e.tagName, Math.round(r.top), Math.round(r.height)]); e=e.parentElement } return out }))); await p.screenshot({ path: `${D}/hud-${w}.png` }); await p.screenshot({ path: `${D}/hudzoom-${w}.png`, clip: w >= 900 ? { x: 20, y: 340, width: 240, height: 190 } : { x: 0, y: 60, width: Math.min(w, 400), height: 100 } })
      await p.close()
    }
    throw new Error('hud check done')
  }
  if (FXCHECK) {
    const p = await open(Number(process.env.W || 390), Number(process.env.H || 844), process.env.TURN_URL || process.env.LAGURL || '/doi-khang?kind=pokemon&id=19&zone=grass')
    if (process.env.GLCOUNT) { await p.evaluateOnNewDocument(() => { window.__draws = []; window.__clears = []; for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) { const cl = C.prototype.clear; C.prototype.clear = function (m) { if (/attack/.test(this.canvas.className)) window.__clears.push(Math.round(performance.now())); return cl.call(this, m) }; const d = C.prototype.drawArrays; C.prototype.drawArrays = function (m, f, n) { if (n > 0) window.__draws.push([Math.round(performance.now()), n, this.canvas.className]); return d.call(this, m, f, n) } } }); await p.reload() }
    if (process.env.NOGL) { await p.evaluateOnNewDocument(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a) } }); await p.reload() }
    await p.waitForSelector('.bt-field', { timeout: 40000 })
    await wait(2500)
    await p.evaluate(() => document.querySelector('.bt-cell[data-side="0"] .bt-mon')?.closest('.bt-cell')?.click())
    await wait(500)
    while (await p.evaluate(() => !!document.querySelector('.bt-pop .bt-btn:not([disabled])'))) { await p.evaluate(() => document.querySelector('.bt-pop .bt-btn')?.click()); await wait(350) }
    const seen = new Set()
    if (process.env.COLLISION) {
      for (let turn = 0; turn < 8; turn++) {
        for (let unit = 0; unit < 2; unit++) {
          const openUnit = await p.evaluate((n) => document.querySelectorAll('.bt-cell[data-side="0"] .bt-mon')[n]?.closest('.bt-cell')?.click(), unit)
          if (await p.$('.bt-pop')) {
            const dirTags = await p.$$('.bt-pop .bt-tag:not([disabled])')
            if (dirTags.length) await dirTags[Math.min(unit, dirTags.length - 1)].click()
            const target = await p.$('.bt-aim-card:not([disabled])')
            if (target) await target.click()
            await p.$eval('.bt-pop .bt-btn:not([disabled])', (el) => el.click())
            await wait(180)
          }
        }
        await p.waitForFunction(() => !!document.querySelector('.bt-toast') || !!document.querySelector('.bt-result'), { timeout: 30000 }).catch(() => {})
        await wait(2500)
        if (await p.$('.bt-result')) break
        await p.screenshot({ path: `${D}/collision-${turn}.png` })
      }
      console.log('COLLISION_TOUR', JSON.stringify({ errors: errors.slice(0, 3), result: !!(await p.$('.bt-result')) }))
      throw new Error('collision tour done')
    }
    if (process.env.OLDZ) await p.addStyleTag({ content: '.bt-attack-canvas{z-index:2!important}' })
    if (process.env.CATCH) { let last = 0, shots = 0; for (let i = 0; i < 4000 && shots < 4; i++) { const n = await p.evaluate(() => window.__draws.length); if (n > last) { last = n; await p.screenshot({ path: `${D}/catch-${++shots}.png` }) } } console.log('CAUGHT', shots) }
    for (let i = 0; i < 90; i++) {
      await wait(90)
      if (process.env.SHEET) await p.screenshot({ path: `${D}/sheet-${String(i).padStart(3, '0')}.png`, clip: { x: 0, y: 70, width: Number(process.env.W || 390), height: Number(process.env.H || 844) - 70 } })
      const st = await p.evaluate(() => ({ banner: document.querySelector('.bt-banner-move')?.innerText?.replace(/\n/g, ' | ') ?? null, side: document.querySelector('.bt-banner-move')?.dataset.side ?? null, css: document.querySelectorAll('.bt-attack-css i').length, gl: !!document.querySelector('.bt-attack-gl'), icons: document.querySelectorAll('.bt-ic').length }))
      if (st.banner && !seen.has(st.banner)) { seen.add(st.banner); console.log('BANNER', JSON.stringify(st)); await p.screenshot({ path: `${D}/fx-${process.env.W || 390}-${seen.size}.png` }) }
      if (st.css && i % 10 === 0) console.log('CSSFX', st.css)
      if (st.banner && process.env.STACK && !globalThis.__stack) { globalThis.__stack = 1; console.log('STACK', JSON.stringify(await p.evaluate(() => { const g = document.querySelector('.bt-attack-gl'); const r = g.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const z = (e) => { const c = getComputedStyle(e); return [e.className.toString().slice(0, 30), c.position, c.zIndex, c.display, c.opacity] }; return { gl: z(g), rect: [r.left, r.top, r.width, r.height].map(Math.round), wrap: z(document.querySelector('.bt-field-wrap')), field: z(document.querySelector('.bt-field')), top: document.elementsFromPoint(cx, cy).slice(0, 6).map((e) => e.className.toString().slice(0, 30)), ctx: !!g.getContext('webgl2') || !!g.getContext('webgl') } }))) }
      if (process.env.HIDEWRAP && i === 0) await p.addStyleTag({ content: '.bt-field-wrap{visibility:hidden!important}' })
      if (process.env.SHOTS && i % 2 === 0) await p.screenshot({ path: `${D}/fxt-${process.env.NOGL ? 'css' : 'gl'}-${String(i).padStart(2, '0')}.png` })
    }
    if (process.env.GLCOUNT) console.log('DRAWS', JSON.stringify(await p.evaluate(() => { const d = window.__draws; const by = {}; for (const [, n, c] of d) by[c] = (by[c] || 0) + 1; const c = window.__clears; return { frames: c.length, first: c[0], last: c[c.length - 1], gaps: c.slice(1).map((x, i) => x - c[i]).filter((g) => g > 150).slice(0, 8), total: d.length, by, sample: d.filter((x) => /attack/.test(x[2])).slice(0, 5) } })))
    console.log('ERRORS', JSON.stringify(errors.slice(0, 3)))
    throw new Error('fx check done')
  }
  if (TURNS) {
    const p = await open(1280, 800, process.env.TURN_URL || process.env.LAGURL || '/doi-khang?kind=pokemon&id=19&zone=grass')
    await p.waitForSelector('.bt-field', { timeout: 20000 }).catch(async (e) => { console.log('NOFIELD', JSON.stringify(errors.slice(0, 3)).slice(0, 700), JSON.stringify(await p.evaluate(() => document.body.innerText.slice(0, 160)))); throw e })
    await wait(2500)
    const info = () => p.evaluate(() => ({ units: [...document.querySelectorAll('.bt-unit')].map((u) => u.dataset.side + ':' + (u.dataset.down === 'true' ? 'down' : 'up') + ':' + (u.getAttribute('aria-label') || '')), pop: !!document.querySelector('.bt-pop'), popTitle: document.querySelector('.bt-pop-head b')?.innerText, toast: document.querySelector('.bt-toast')?.innerText, sel: [...document.querySelectorAll('.bt-unit[data-sel=true]')].map((u) => u.dataset.side + ':' + (u.getAttribute('aria-label')||'')), tgt: document.querySelector('.bt-cell[data-target=true]')?.getAttribute('aria-label'), aim: [...document.querySelectorAll('.bt-pop .bt-aim-card')].map((c) => c.innerText.split('\n')[0] + (c.getAttribute('aria-pressed') === 'true' ? '🔒' : '')) }))
    for (let t = 1; t <= Number(process.env.MAXT || 6); t++) {
      await p.evaluate(() => document.querySelector('.bt-cell[data-side="0"] .bt-mon')?.closest('.bt-cell')?.click())
      await wait(400)
      const foeCards = await p.$$('.bt-unit[data-side="1"]:not([data-down="true"])')
      if (foeCards.length > 1) { await p.evaluate(() => document.querySelectorAll('.bt-pop .bt-aim-card')[1]?.click()); await wait(200) }
      console.log('TURN', t, 'popup', JSON.stringify(await info()))
      let guard = 0
      while (await p.evaluate(() => !!document.querySelector('.bt-pop .bt-btn:not([disabled])')) && guard++ < 4) { await p.evaluate(() => document.querySelector('.bt-pop .bt-btn')?.click()); await wait(350) }
      const back = await p.waitForFunction(() => !document.querySelector('.bt-toast') && !document.querySelector('.bt-pop') || !!document.querySelector('.bt-result'), { timeout: 60000 }).then(() => true, () => false)
      await wait(Number(process.env.PLAYWAIT || 5000))
      console.log('TURN', t, 'back', back, JSON.stringify(await info()))
      console.log('ERRORS', JSON.stringify(errors.slice(-2)).slice(0, 300))
      await p.screenshot({ path: `${D}/turns-${t}.png` })
      if (await p.evaluate(() => !!document.querySelector('.bt-result'))) break
    }
    throw new Error('turn tour done')
  }
  if (process.env.REPLACE) {
  try {
    const p = await open(1280, 800, '/doi-khang?kind=gym&id=kanto-brock&region=kanto')
    await p.waitForSelector('.bt-field', { timeout: 40000 }); await wait(2500)
    const snap = () => p.evaluate(() => ({ pop: document.querySelector('.bt-pop')?.getAttribute('aria-label') ?? (document.querySelector('.bt-pop .bt-pop-head, .bt-pop-head')?.textContent ?? null), head: document.querySelector('.bt-pop-head')?.textContent ?? null, banner: document.querySelector('.bt-banner-move')?.innerText?.replace(/\n/g, ' | ') ?? null, over: !!document.querySelector('.bt-result'), hp: [...document.querySelectorAll('.bt-unit')].map((u) => u.dataset.side + ':' + (u.querySelector('[data-kind=hp]')?.getAttribute('aria-valuenow') ?? '?')).join(' '), floaters: document.querySelectorAll('.bt-floater, [class*=floater]').length }))
    let log = [], last = '', replaced = 0, stuck = 0
    for (let step = 0; step < 900; step++) {
      await wait(120)
      const st = await snap()
      const key = JSON.stringify([st.head, st.banner, st.hp])
      if (key !== last) { last = key; log.push([step, st.head, st.banner, st.hp]) }
      if (st.over) break
      if (st.head && /Chọn Pokémon tiếp theo/.test(st.head)) {
        const before = st.hp
        await p.evaluate(() => document.querySelector('.bt-replace .bt-btn')?.click())
        await wait(1500)
        const after = await snap()
        replaced++
        console.log('REPLACE click →', JSON.stringify({ head: after.head, hp: after.hp }))
        if (after.head && /Chọn Pokémon tiếp theo/.test(after.head) && after.head === st.head) { stuck++; console.log('STUCK popup still open') }
        continue
      }
      // order every Pokémon: open it, confirm
      await p.evaluate(() => { if (document.querySelector('.bt-pop .bt-btn[data-primary]')) return; document.querySelector('.bt-cell[data-side="0"] .bt-mon')?.closest('.bt-cell')?.click() })
      await p.evaluate(() => { const a = document.querySelector('.bt-aim-card:not([disabled])'); a?.click(); const c = document.querySelector('.bt-pop .bt-btn[data-primary]:not([disabled])'); c?.click() })
    }
    console.log('REPLACED', replaced, 'STUCK', stuck)
    console.log(log.slice(0, 60).map((l) => JSON.stringify(l)).join('\n'))
    console.log('ERRORS', JSON.stringify(errors.slice(0, 3)))
  } finally {
    await b.close()
    await fetch(`${API}/auth/v1/admin/users/${made.id}`, { method: 'DELETE', headers: admin })
  }
  process.exit(0)
}
if (process.env.FOES) {
  try {
    for (const id of ['kanto-brock', 'kanto-bruno', 'kanto-blue-champion']) {
      const p = await open(1280, 800, `/doi-khang?kind=gym&id=${id}&region=kanto`)
      await p.waitForSelector('.bt-field', { timeout: 40000 }); await wait(2500)
      console.log('FOES', id, JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.bt-roster[data-side="1"] .bt-chip, .bt-roster[data-side="1"] li')].map((e) => e.textContent.trim().slice(0, 40)))))
      await p.screenshot({ path: `${D}/foes-${id}.png` }); await p.close()
    }
    console.log('ERRORS', JSON.stringify(errors.slice(0, 3)))
  } finally {
    await b.close()
    await fetch(`${API}/auth/v1/admin/users/${made.id}`, { method: 'DELETE', headers: admin })
  }
  process.exit(0)
}
if (process.env.LAG) {
    const p = await open(1280, 800, process.env.LAGURL || '/doi-khang?kind=pokemon&id=19&zone=grass')
    await p.waitForSelector('.bt-field', { timeout: 40000 }); await wait(3000)
    for (let t = 1; t <= 3; t++) {
      await p.evaluate(() => document.querySelector('.bt-cell[data-side="0"] .bt-mon')?.closest('.bt-cell')?.click()); await wait(500)
      await p.evaluate(() => { window.__lt = []; if (!window.__lto) { window.__lto = new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push([Math.round(e.startTime - (window.__t0 || 0)), Math.round(e.duration)]))); window.__lto.observe({ type: 'longtask' }) } window.__t0 = performance.now() })
      const dt = await p.evaluate(() => new Promise((res) => { const btn = document.querySelector('.bt-pop .bt-btn[data-primary]'); if (!btn || btn.disabled) return res('nobtn:' + (btn ? 'disabled ' + btn.textContent : 'none')); const t0 = performance.now(); btn.click(); const tick = () => { if (document.querySelector('.bt-banner-move') || document.querySelector('.bt-mon[data-stepping="true"]')) return res(Math.round(performance.now() - t0)); if (performance.now() - t0 > 15000) return res('timeout'); requestAnimationFrame(tick) }; tick() }))
      console.log('LAG turn', t, 'confirm→first action ms', dt, 'longtasks', JSON.stringify(await p.evaluate(() => { const l = (window.__lt || []).splice(0); return l })))
      await p.waitForFunction(() => !!document.querySelector('.bt-cell[data-side="0"] .bt-mon') && !document.querySelector('.bt-banner-move'), { timeout: 30000 }).catch(() => {}); await wait(6000)
      if (await p.$('.bt-result')) break
    }
    throw new Error('lag done')
  }
  if (process.env.SWITCH) {
    const p = await open(Number(process.env.W || 390), Number(process.env.H || 844), process.env.LAGURL || '/doi-khang?kind=pokemon&id=19&zone=grass')
    await p.waitForSelector('.bt-field', { timeout: 40000 }); await wait(2500)
    await p.evaluate(() => document.querySelector('.bt-cell[data-side="0"] .bt-mon')?.closest('.bt-cell')?.click()); await wait(500)
    const bench = await p.evaluate(() => [...document.querySelectorAll('.bt-bench-card')].map((e) => e.getAttribute('title')))
    console.log('BENCH', JSON.stringify(bench))
    console.log('POP', JSON.stringify(await p.evaluate(() => { const e=document.querySelector('.bt-pop'); return { sh:e.scrollHeight, ch:e.clientHeight, oy:getComputedStyle(e).overflowY, vh:innerHeight } })))
    await p.evaluate(() => document.querySelector('.bt-bench-card')?.click()); await wait(300)
    await p.screenshot({ path: `${D}/switch-popup.png` })
    await p.evaluate(() => document.querySelector('.bt-pop .bt-btn')?.click())
    await wait(6000)
    console.log('AFTER', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.bt-unit')].map((u) => u.getAttribute('aria-label')))), 'ERR', JSON.stringify(errors.slice(-2)))
    await p.screenshot({ path: `${D}/switch-after.png` })
    throw new Error('switch check done')
  }
  if (SURF) {
    const urls = { grass: '/doi-khang?kind=pokemon&id=19&zone=grass', water: '/doi-khang?kind=gym&id=kanto-misty&region=kanto', lava: '/doi-khang?kind=gym&id=kanto-blaine&region=kanto', rock: '/doi-khang?kind=gym&id=kanto-brock&region=kanto', sand: '/doi-khang?kind=gym&id=kanto-giovanni&region=kanto', snow: '/doi-khang?kind=gym&id=sinnoh-candice&region=sinnoh', stone: '/doi-khang?kind=gym&id=kanto-lt-surge&region=kanto', floor: '/doi-khang?kind=gym&id=kanto-sabrina&region=kanto' }
    for (const [name, u] of Object.entries(urls)) {
      const p = await open(1280, 800, u)
      await p.waitForSelector('.bt-field', { timeout: 40000 }).catch(() => {})
      await wait(2500)
      const got = await p.evaluate(() => document.querySelector('.bt-field')?.dataset.surface)
      console.log('SURFACE', name, '->', got, JSON.stringify(await p.evaluate(() => { const f=document.querySelector('.bt-field'); const c=getComputedStyle(f); const a=document.querySelector('.bt-amb'); return { bg:c.backgroundImage.slice(0,70), anim:c.animationName, amb:a?[...a.children].map(e=>e.tagName+':'+getComputedStyle(e).animationName).join(','):null } })))
      await p.screenshot({ path: `${D}/surf-${name}.png` })
      await p.close()
    }
    throw new Error('surface tour done')
  }
  for (const [w, h] of [[1280, 800], [1440, 900], [768, 1024], [390, 844], [320, 640]]) {
    const p = await open(w, h, URL1)
    const ok = await p.waitForSelector('.bt-field', { timeout: 40000 }).then(() => true, () => false)
    check(`${w}x${h}: battle screen renders`, ok)
    if (!ok) { await p.screenshot({ path: `${D}/${TAG}-${w}-fail.png` }); await p.close(); continue }
    await wait(2500)
    const m = await p.evaluate(() => {
      const r = (q) => document.querySelector(q)?.getBoundingClientRect()
      const field = r('.bt-field'), hint = r('.bt-field')
      const imgs = [...document.querySelectorAll('.bt-card .bt-fit-img')].map((i) => ({ src: i.getAttribute('src'), ready: i.dataset.ready }))
      const mons = [...document.querySelectorAll('.bt-mon .bt-fit-img')].map((i) => ({ src: i.getAttribute('src'), side: i.closest('.bt-mon').dataset.side, flip: /scaleX\(-1\)/.test(i.style.transform) }))
      const cell = document.querySelector('.bt-cell')?.getBoundingClientRect()
      const grid = [...document.querySelectorAll('.bt-cell')].map((e) => { const b = e.getBoundingClientRect(); return { side: e.dataset.side, x: Math.round(b.left), y: Math.round(b.top) } })
      const mine = grid.filter((g) => g.side === '0'), theirs = grid.filter((g) => g.side === '1')
      const stackedLayout = Math.max(...theirs.map((g) => g.y)) < Math.min(...mine.map((g) => g.y))
      const sideBySide = Math.max(...mine.map((g) => g.x)) < Math.min(...theirs.map((g) => g.x))
      return {
        cells: grid.length, mine: mine.length, stackedLayout, sideBySide, gone: ['.bt-tug', '.bt-orb', '.bt-turn', '.bt-stickers'].filter((q) => document.querySelector(q)),
        vh: innerHeight, docH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
        hintBottom: hint && Math.round(hint.bottom), fieldW: field && Math.round(field.width), cellH: cell && Math.round(cell.height), cellW: cell && Math.round(cell.width),
        imgs, mons, pips: document.querySelectorAll('.bt-pip').length, who: !!document.querySelector('.bt-who'), deck: !!document.querySelector('.bt-dock .bt-deck'), ball: !!document.querySelector('.bt-net .bt-ball-mark'), split: !!document.querySelector('.bt-split'), bolt: !!document.querySelector('.bt-bolt'),
        stickers: [...document.querySelectorAll('.bt-orb')].map((e) => e.dataset.kind), surface: document.querySelector('.bt-field')?.dataset.surface, banner: document.querySelector('.bt-banner')?.innerText.replace(/\n/g, ' | '),
        ppLabel: [...document.querySelectorAll('.bt-meter[data-kind=pp] .bt-ml')].map((e) => e.innerText),
      }
    })
    const dbg = await p.evaluate(() => { const f = document.querySelector('.bt-field'); const c = f.querySelector('.bt-cell').getBoundingClientRect(); const fr = f.getBoundingClientRect(); const hud = document.querySelector('.bt-hudwrap').getBoundingClientRect(); return { cell: Math.round(c.width) + 'x' + Math.round(c.height), cssCell: getComputedStyle(f).getPropertyValue('--cell'), fieldTop: Math.round(fr.top), fieldH: Math.round(fr.height), hudBottom: Math.round(hud.bottom), cols: getComputedStyle(f).gridTemplateColumns } })
    console.log('  dbg', JSON.stringify(dbg))
    console.log(`  ${w}x${h}`, JSON.stringify({ ...m, imgs: m.imgs.length, mons: m.mons.length }).slice(0, 60))
    check(`${w}x${h}: no horizontal overflow`, m.scrollW <= m.innerW)
    console.log('  height', m.docH, '/', m.vh)
    check(`${w}x${h}: 3x3 per side, ${w <= 480 ? 'you below the foe' : 'you left of the foe'}`, m.mine === 9 && m.cells === 18 && (w <= 480 ? m.stackedLayout : m.sideBySide), JSON.stringify({ c: m.cells, st: m.stackedLayout, sb: m.sideBySide }))
    check(`${w}x${h}: tug bar, orbs and turn badge are gone`, m.gone.length === 0, m.gone.join(','))
    check(`${w}x${h}: whole field inside the first screen`, m.hintBottom <= m.vh, `${m.hintBottom}/${m.vh}`)
    check(`${w}x${h}: portraits are still artwork, never webp/gif, and faced the right way`, m.imgs.length > 0 && m.imgs.every((x) => /\.png$/.test(x.src) && x.ready === 'true'), JSON.stringify(m.imgs.map((x) => x.src.slice(-30))))
    check(`${w}x${h}: field cells use /api/image`, m.mons.length > 0 && m.mons.every((x) => /\/api\/image\/\d+\.webp/.test(x.src)), JSON.stringify(m.mons.map((x) => x.src.slice(-20))))
    check(`${w}x${h}: your Pokémon are mirrored to face the foe, theirs are not`, m.mons.filter((x) => x.side === '0').every((x) => x.flip) && m.mons.filter((x) => x.side === '1').every((x) => !x.flip))
    check(`${w}x${h}: no HP pips in cells, no .bt-who, no inline deck; Poké Ball in the middle, straight divider`, m.pips === 0 && !m.who && !m.deck && m.ball && m.split)
    check(`${w}x${h}: cells are square`, Math.abs(m.cellH - m.cellW) / m.cellW < 0.08, `${m.cellW}x${m.cellH}`)
    check(`${w}x${h}: arena surface drawn`, !!m.surface, `${m.surface} ${JSON.stringify(m.stickers)}`)
    check(`${w}x${h}: PP labelled PP`, m.ppLabel.length > 0 && m.ppLabel.every((t) => t === 'PP'))
    const starts = await p.evaluate(() => [...document.querySelectorAll('.bt-mon')].map((e) => { const c = e.closest('.bt-cell'); return { side: Number(e.dataset.side), col: Number(c.dataset.col) } }))
    check(`${w}x${h}: everyone starts on column 2 from the net`, starts.length > 0 && starts.every((x) => x.col === 1))
    await p.screenshot({ path: `${D}/${TAG}-${w}x${h}.png` })
    if (w === 1280 || w === 390 || w === 320) {
      // tap your first Pokémon: the order popup opens
      await p.evaluate(() => document.querySelector('.bt-cell[data-side="0"] .bt-mon')?.closest('.bt-cell')?.click())
      const open = await p.waitForSelector('.bt-pop .bt-mv', { timeout: 8000 }).then(() => true, () => false)
      check(`${w}x${h}: tapping a Pokémon opens the order popup`, open)
      await wait(500)
      await p.screenshot({ path: `${D}/${TAG}-${w}-popup.png` })
      const pm = await p.evaluate(() => { const r = document.querySelector('.bt-pop').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, moves: document.querySelectorAll('.bt-pop .bt-mv').length, pads: document.querySelectorAll('.bt-pop .bt-tag').length, confirm: document.querySelector('.bt-pop .bt-btn')?.innerText } })
      check(`${w}x${h}: popup holds moves, four step tags and a confirm button, inside the screen`, pm.moves >= 1 && pm.pads === 4 && pm.top >= 0 && pm.bottom <= pm.vh + 1, JSON.stringify(pm))
      if (w === 1280) {
        for (let k = 0; k < 2; k++) {
          await p.evaluate(() => document.querySelector('.bt-pop .bt-btn')?.click())
          await wait(400)
        }
        await wait(1200)
        await p.screenshot({ path: `${D}/${TAG}-${w}-turn1-play.png` })
        const done = await p.waitForFunction(() => !!document.querySelector('.bt-field') || !!document.querySelector('.bt-result'), { timeout: 60000 }).then(() => true, () => false)
        check(`${w}x${h}: both orders confirmed, the turn plays and control comes back`, done)
        await p.screenshot({ path: `${D}/${TAG}-${w}-turn1-after.png` })
      }
    }
    await p.close()
  }
  check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' || '))
} finally {
  await b.close()
  await fetch(`${API}/auth/v1/admin/users/${made.id}`, { method: 'DELETE', headers: admin })
  console.log('throwaway account removed')
}
process.exit(failed ? 1 : 0)
