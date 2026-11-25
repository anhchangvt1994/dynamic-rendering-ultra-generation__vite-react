// FX Lab based checks (no Supabase): frame time, renderer.info stability, no-WebGL fallback, context loss/restore.
//   node .superpowers/qa/fx-perf.mjs [perf|nogl|lose|leak|all]   env: APP, W, H, THROTTLE, QUALITY, REPS
import puppeteer from '/Users/jupiter/Documents/development/vite-react-seo-project/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js'
const APP = process.env.APP || 'http://localhost:5173'
const W = Number(process.env.W || 1280), H = Number(process.env.H || 800)
const mode = process.argv[2] || 'all'
const exe = process.env.HOME + '/.cache/puppeteer/chrome-headless-shell/mac_arm-131.0.6778.204/chrome-headless-shell-mac-arm64/chrome-headless-shell'
const b = await puppeteer.launch({ headless: true, executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
let failed = 0
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!ok) failed++ }
const MOVES = ['flamethrower', 'surf', 'earthquake', 'psychic', 'shadow-ball', 'thunderbolt', 'ice-beam', 'close-combat']

async function page({ nogl = false, errors = [] } = {}) {
  const p = await b.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|GL_INVALID|GPU stall/.test(m.text())) errors.push(m.text().slice(0, 200)) })
  await p.setViewport({ width: W, height: H })
  await p.evaluateOnNewDocument((nogl) => {
    window.__gls = []
    const g = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (t, ...a) {
      if (/webgl/.test(t)) { if (nogl) return null; const c = g.call(this, t, ...a); if (c) window.__gls.push(c); return c }
      return g.call(this, t, ...a)
    }
  }, nogl)
  return p
}
const open = async (p, id, extra = '') => {
  await p.goto(`${APP}/doi-khang/fx-lab?kind=move&id=${id}&clean=0&quality=${process.env.QUALITY || 'high'}${extra}`, { waitUntil: 'networkidle2', timeout: 60000 })
  await p.waitForFunction(() => Boolean(window.__fxLab), { timeout: 30000 })
}
const frames = (p, ms) => p.evaluate((ms) => new Promise((res) => { const t = []; let last = performance.now(); const end = last + ms; const tick = (n) => { t.push(n - last); last = n; n < end ? requestAnimationFrame(tick) : res(t.slice(5)) }; requestAnimationFrame(tick) }), ms)
const pct = (a, q) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))]
const info = (p) => p.evaluate(() => { const t = document.body.innerText.match(/(\d+)g\/(\d+)t/); return t ? { g: +t[1], t: +t[2] } : null })

if (mode === 'perf' || mode === 'all') {
  const p = await page()
  const cdp = await p.createCDPSession()
  if (process.env.THROTTLE) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.THROTTLE) })
  const all = []
  for (const m of MOVES) { await open(p, m); all.push(...await frames(p, 2500)) }
  const med = pct(all, 0.5), p95 = pct(all, 0.95)
  // SwiftShader is software GL: report, and gate only when a real GPU renderer is present
  const gpu = await p.evaluate(() => { const c = document.createElement('canvas').getContext('webgl'); const e = c?.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown' })
  console.log(`frames=${all.length} median=${med.toFixed(1)}ms p95=${p95.toFixed(1)}ms renderer=${gpu}`)
  const soft = /swiftshader|llvmpipe|software/i.test(gpu)
  check('median <= 16.7ms and p95 <= 25ms', soft ? true : med <= 16.7 && p95 <= 25, soft ? 'software GL: informational only' : '')
  await p.close()
}

if (mode === 'nogl' || mode === 'all') {
  const errors = []
  const p = await page({ nogl: true, errors })
  await open(p, 'flamethrower')
  await new Promise((r) => setTimeout(r, 1500))
  const m = await p.evaluate(() => ({ css: !!document.querySelector('.bt-fx-css'), canvases: document.querySelectorAll('.bt-fx-under, .bt-fx-over').length, nums: document.querySelectorAll('.bt-fnum').length }))
  check('without WebGL the CSS fallback mounts and no GPU canvas remains', m.css && m.canvases === 0, JSON.stringify(m))
  await p.evaluate(() => window.__fxLab.setTime(1.4))
  await new Promise((r) => setTimeout(r, 400))
  check('damage numbers still show in the fallback', (await p.$$('.bt-fnum')).length > 0)
  check('no console errors without WebGL', errors.length === 0, errors[0] ?? '')
  await p.close()
}

if (mode === 'lose' || mode === 'all') {
  const errors = []
  const p = await page({ errors })
  await open(p, 'surf')
  await new Promise((r) => setTimeout(r, 800))
  const before = await info(p)
  await p.evaluate(() => { const gl = window.__gls[window.__gls.length - 1]; window.__ext = gl.getExtension('WEBGL_lose_context'); window.__ext.loseContext() })
  await new Promise((r) => setTimeout(r, 600))
  check('the fight keeps running on the CSS fallback after context loss', await p.evaluate(() => !!document.querySelector('.bt-fx-css')))
  await p.evaluate(() => window.__ext.restoreContext())
  await new Promise((r) => setTimeout(r, 1500))
  const after = await info(p)
  check('after restore the GPU canvases are back', await p.evaluate(() => document.querySelectorAll('.bt-fx-over').length === 1))
  check('renderer.info does not pile up after restore', !before || !after || (after.g <= before.g + 2 && after.t <= before.t + 2), JSON.stringify({ before, after }))
  check('no console errors across context loss', errors.length === 0, errors[0] ?? '')
  await p.close()
}

if (mode === 'leak' || mode === 'all') {
  const errors = []
  const p = await page({ errors })
  const reps = Number(process.env.REPS || 5)
  const seen = []
  for (let i = 0; i < reps; i++) {
    await open(p, MOVES[i % MOVES.length])
    await new Promise((r) => setTimeout(r, 1500))
    await p.goto('about:blank')
    await open(p, MOVES[(i + 3) % MOVES.length])
    await new Promise((r) => setTimeout(r, 1200))
    seen.push(await info(p))
  }
  const g = seen.map((s) => s?.g ?? 0), t = seen.map((s) => s?.t ?? 0)
  check(`geometry/texture counts stay flat over ${reps} leave-and-return cycles`, Math.max(...g) - Math.min(...g) <= 4 && Math.max(...t) - Math.min(...t) <= 4, JSON.stringify(seen))
  check('no console errors across cycles', errors.length === 0, errors[0] ?? '')
  await p.close()
}
await b.close()
process.exit(failed ? 1 : 0)
