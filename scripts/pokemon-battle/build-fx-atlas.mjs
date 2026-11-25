import sharp from 'sharp'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ALL_FRAMES, COLS, FLIPBOOK_FRAMES, TILE } from '../../src/pages/BattlePage/fx/gpu/atlas.mjs'

const COLORS = {
  flame: ['#fff2a1', '#ff792e', '#c93422'], ember: ['#fff0a0', '#ff5a22', '#b82027'], smoke: ['#e3d8ff', '#907cb5', '#45405f'],
  splash: ['#ffffff', '#78e5ff', '#2389e0'], droplet: ['#efffff', '#74d9ff', '#2c81ca'], bubble: ['#ffffff', '#9bf0ff', '#53a6d0'],
  leaf: ['#e4ff8a', '#61d443', '#207840'], petal: ['#fff3ff', '#ff86c8', '#c8449b'], shard: ['#ffffff', '#a4f0ff', '#528cc7'],
  spark: ['#ffffff', '#fff06b', '#f3a92d'], dust: ['#fff1c2', '#c7a16c', '#765b40'], feather: ['#ffffff', '#bceaff', '#688bc7'],
  star: ['#ffffff', '#ffe982', '#f2a831'], glint: ['#ffffff', '#d9f8ff', '#7db9ed'], skull: ['#ebe2ff', '#9c81d0', '#574477'], rune: ['#fff0ff', '#bd87ff', '#7142be'],
  'fire-loop': ['#fff5b5', '#ff7425', '#c82d1f'], 'smoke-puff': ['#f3eaff', '#a28dbc', '#544965'], explode: ['#fff8ca', '#ffb632', '#e5402e'], 'water-burst': ['#f3ffff', '#71dcff', '#287ec1'],
  scorch: ['#ffbe5b', '#642b24', '#241b24'], frost: ['#ffffff', '#79def8', '#315f9b'], crack: ['#fff0c0', '#724f36', '#40303a'],
  puddle: ['#e5ffff', '#57c9ed', '#28649a'], web: ['#f5eeff', '#b09bce', '#5f527b'], grass: ['#e4ff91', '#55ba4f', '#1c7145'], 'rune-floor': ['#fbe8ff', '#9b70db', '#533c95'],
  'stat-atk': ['#fff1dc', '#f24f3f', '#812627'], 'stat-def': ['#edf7ff', '#3a8bf5', '#243e83'], 'stat-spa': ['#fff0ff', '#a855e8', '#603190'],
  'stat-spd': ['#eafffb', '#13b8a6', '#17685e'], 'stat-spe': ['#fff8cf', '#eab308', '#8b5a08'], 'stat-acc': ['#ffffff', '#e2e8f0', '#64748b'], 'stat-eva': ['#f8fafc', '#94a3b8', '#536278'],
  chevron: ['#ffffff', '#e2e8f0', '#526077'], zzz: ['#ffffff', '#83caff', '#5c55a1'], bolt: ['#fffbb3', '#ffe34d', '#ba691b'], 'bubble-p': ['#fff1ff', '#be66dc', '#733881'], chain: ['#fff6dc', '#d9a446', '#735222'], spiral: ['#f7eaff', '#ac84df', '#58428e'],
  fist: ['#fff0d0', '#ff684c', '#9e2a1f'], crumb: ['#fff6cc', '#e5a94c', '#8c5319'], berry: ['#ffe5f0', '#e94f8a', '#7c1c46'],
  'spark-mark': ['#fffbb3', '#f5b82e', '#613c0c'], 'stone-chips': ['#f3e5c8', '#9f8764', '#4d3e2c'], 'shadow-pool': ['#e0c4ff', '#5e3d85', '#1d122e'],
}
const SHAPES = {
  flame: '<path d="M64 9C71 35 47 37 60 58C65 44 84 40 83 17C109 43 107 68 92 90C77 112 40 111 27 89C14 68 28 44 42 33C40 52 51 55 52 68C68 50 57 33 64 9Z"/>',
  ember: '<path d="M64 6L76 49L117 64L76 78L64 122L51 78L10 64L51 49Z"/>',
  smoke: '<path d="M29 91C10 79 20 55 38 51C33 31 57 19 72 32C90 25 107 44 96 59C115 74 100 98 81 94C68 110 44 108 39 94Z"/>',
  splash: '<path d="M64 18C75 37 97 42 94 67C91 89 74 103 53 94C30 84 28 64 43 48C55 36 54 27 64 18ZM27 36L42 49L25 53Z"/>',
  droplet: '<path d="M64 8C51 34 29 55 31 75C33 102 53 114 72 106C100 94 99 70 86 51C77 38 70 24 64 8Z"/>',
  bubble: '<circle cx="64" cy="66" r="37"/><path d="M45 48Q54 34 69 39" fill="none" stroke-width="7"/>',
  leaf: '<path d="M19 98C28 35 68 12 111 22C108 70 82 109 19 98Z"/><path d="M24 96L93 35" fill="none" stroke-width="5"/>',
  petal: '<path d="M64 64C24 53 36 18 62 21C89 23 79 52 64 64ZM64 64C67 22 102 34 99 57C96 79 72 75 64 64ZM64 64C108 67 97 101 73 99C52 97 55 74 64 64ZM64 64C62 107 29 95 31 72C33 50 56 53 64 64ZM64 64C20 62 31 28 54 30C77 32 73 56 64 64Z"/>',
  shard: '<path d="M57 8L93 42L72 118L32 77Z"/><path d="M57 8L55 70L32 77Z" fill="#fff" opacity=".55"/>',
  spark: '<path d="M66 5L54 51L92 39L39 119L50 69L17 78Z"/>',
  dust: '<circle cx="34" cy="65" r="10"/><circle cx="73" cy="39" r="7"/><circle cx="93" cy="77" r="12"/><circle cx="60" cy="96" r="6"/>',
  feather: '<path d="M27 105C42 42 77 20 102 17C97 64 69 95 27 105Z"/><path d="M29 101L91 29M51 77L45 54M67 60L63 39M52 78L78 82" fill="none" stroke-width="4"/>',
  star: '<path d="M64 8L77 49L119 51L85 75L97 116L64 91L31 116L43 75L9 51L51 49Z"/>',
  glint: '<path d="M64 8L73 54L119 64L73 74L64 120L55 74L9 64L55 54Z"/>',
  skull: '<path d="M64 16C35 16 25 39 29 65C31 80 40 88 47 92L47 111L58 105L66 113L75 105L84 111L84 90C97 82 101 68 99 50C97 29 83 16 64 16Z"/><circle cx="48" cy="62" r="9" fill="#30203c"/><circle cx="80" cy="62" r="9" fill="#30203c"/>',
  rune: '<path d="M64 13L103 37L94 86L64 111L34 86L25 37Z"/><circle cx="64" cy="63" r="17" fill="none" stroke="#fff" stroke-width="5"/><path d="M64 20V40M98 42L81 51M91 83L76 74M37 83L52 74M30 42L48 51" fill="none" stroke="#fff" stroke-width="4"/>',
  scorch: '<path d="M23 77L37 68L32 53L50 59L61 38L70 57L94 48L85 68L106 80L82 84L73 105L59 89L39 101L43 83Z"/>',
  frost: '<path d="M61 14H67V46L84 29L89 34L72 51L95 51V58H71L88 75L83 80L67 63V96H61V63L45 80L40 75L57 58H34V51H57L40 34L45 29L61 46Z"/>',
  crack: '<path d="M64 12L56 47L73 52L51 83L58 62L42 57Z"/><path d="M60 61L35 105M67 54L100 30" fill="none" stroke-width="5"/>',
  puddle: '<path d="M17 69C29 49 44 59 57 56C77 50 95 53 109 69C102 92 80 102 54 98C31 95 18 86 17 69Z"/>',
  web: '<circle cx="64" cy="64" r="46" fill="none"/><path d="M64 18V110M18 64H110M31 31L97 97M97 31L31 97M38 40Q64 53 90 40M27 52Q64 69 101 52M27 77Q64 59 101 77M38 90Q64 75 90 90" fill="none" stroke-width="3"/>',
  grass: '<path d="M15 102Q22 64 32 53Q28 82 36 101Q38 48 52 29Q49 69 53 102Q61 59 75 48Q69 77 68 102Q81 61 100 53Q88 84 85 103Z"/>',
  'rune-floor': '<circle cx="64" cy="64" r="43" fill="none" stroke-width="5"/><circle cx="64" cy="64" r="27" fill="none" stroke-width="3"/><path d="M64 10V30M64 98V118M10 64H30M98 64H118M27 27L41 41M87 87L101 101M101 27L87 41M41 87L27 101" fill="none" stroke-width="4"/>',
  'stat-atk': '<path d="M27 93L91 29L101 40L38 103L27 93ZM78 27L94 13L112 31L98 47ZM18 106L35 101L25 91Z"/>',
  'stat-def': '<path d="M64 14L104 29L98 74Q90 98 64 113Q38 98 30 74L24 29Z"/><path d="M64 29V96M43 50H85" fill="none" stroke="#fff" stroke-width="6"/>',
  'stat-spa': '<path d="M64 9L77 48L118 51L85 76L97 115L64 91L31 115L43 76L10 51L51 48Z"/>',
  'stat-spd': '<path d="M64 14C45 34 25 38 27 62C29 85 45 104 64 115C83 104 99 85 101 62C103 38 83 34 64 14Z"/><path d="M42 65L58 81L87 48" fill="none" stroke="#fff" stroke-width="7"/>',
  'stat-spe': '<path d="M69 7L29 69H57L47 120L96 52H67Z"/>',
  'stat-acc': '<circle cx="64" cy="64" r="40" fill="none" stroke-width="8"/><circle cx="64" cy="64" r="6"/><path d="M64 12V37M64 91V116M12 64H37M91 64H116" fill="none" stroke-width="6"/>',
  'stat-eva': '<path d="M64 21C39 21 19 48 12 64C19 80 39 107 64 107C89 107 109 80 116 64C109 48 89 21 64 21Z"/><circle cx="64" cy="64" r="17" fill="#354052"/>',
  chevron: '<path d="M23 40L64 81L105 40L116 51L64 108L12 51Z"/>',
  zzz: '<path d="M31 25H94L39 77H98V96H23V79L77 44H31Z"/>',
  bolt: '<path d="M67 8L37 67H58L49 119L91 53H69Z"/>',
  'bubble-p': '<circle cx="54" cy="55" r="34"/><circle cx="88" cy="86" r="16"/><path d="M42 42Q51 32 62 38" fill="none" stroke="#fff" stroke-width="5"/>',
  chain: '<path d="M43 38L54 27Q68 14 82 28L93 39Q105 52 92 66L78 80M84 90L73 101Q59 115 45 101L34 90Q22 77 35 63L49 49M46 82L82 46" fill="none" stroke-width="10"/>',
  spiral: '<path d="M64 18C39 18 25 35 25 56C25 78 43 88 60 82C75 76 73 61 64 58C55 55 52 67 59 68C48 80 35 69 39 54C43 38 62 34 76 43C100 58 91 94 66 101C37 109 15 88 17 61C19 31 42 12 70 13" fill="none" stroke-width="9"/>',
  fist: '<path d="M32 54V36Q32 28 42 28T52 36V28Q52 20 62 20T72 28V32Q72 24 82 24T92 32V42Q92 34 100 36Q108 38 106 54L100 84Q95 106 66 106Q38 106 32 82Z"/>',
  crumb: '<polygon points="44,30 88,26 102,66 74,102 30,86 24,52"/><circle cx="52" cy="58" r="7" fill="#fff" opacity=".6"/><circle cx="78" cy="68" r="5" fill="#fff" opacity=".5"/>',
  berry: '<path d="M64 32C40 32 24 52 28 78C32 104 54 114 64 114C74 114 96 104 100 78C104 52 88 32 64 32Z"/><path d="M64 32Q54 14 40 16Q52 24 58 32M64 32Q74 12 90 18Q78 24 70 32" fill="#4ade80" stroke="#166534" stroke-width="3"/>',
  'spark-mark': '<path d="M64 12L58 50L94 34L70 62L112 74L68 78L76 116L54 82L18 94L46 66L16 42L52 54Z"/>',
  'stone-chips': '<polygon points="22,68 44,44 62,64 46,84"/><polygon points="62,38 92,32 104,58 76,66"/><polygon points="54,78 86,72 96,98 62,106"/>',
  'shadow-pool': '<path d="M18 70C24 44 48 48 64 42C82 36 108 48 110 72C112 94 86 106 60 100C34 94 12 94 18 70Z"/>',
}
const FLIP_KEYS = { 'fire-loop': 'flame', 'smoke-puff': 'smoke', explode: 'star', 'water-burst': 'splash' }

const svgFor = (name, frame, seed) => {
  const base = FLIP_KEYS[name] ?? name
  const [light, color, dark] = COLORS[base] ?? COLORS.glint
  const shape = SHAPES[base] ?? SHAPES.glint
  const phase = (frame * 7 + seed * 13) % 360
  const t = frame / 15
  const scale = FLIP_KEYS[name] ? 0.72 + Math.sin(t * Math.PI) * 0.28 : 1
  const rot = FLIP_KEYS[name] ? frame * 22.5 : 0
  const sparkles = FLIP_KEYS[name]
    ? Array.from({ length: 6 }, (_, i) => {
        const a = ((i * 60 + phase) * Math.PI) / 180
        const r = 24 + ((i * 11 + frame * 3) % 30)
        return `<circle cx="${(64 + Math.cos(a) * r).toFixed(1)}" cy="${(64 + Math.sin(a) * r).toFixed(1)}" r="${2.5 + (i % 3)}" fill="${light}" opacity="${(0.9 - t * 0.4).toFixed(2)}"/>`
      }).join('')
    : ''
  // Each tile is rasterized in its own standalone SVG, so local radial gradients never leak across atlas cells.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}" viewBox="0 0 128 128"><defs><radialGradient id="g" cx="42%" cy="38%" r="65%"><stop stop-color="${light}"/><stop offset=".55" stop-color="${color}"/><stop offset="1" stop-color="${dark}"/></radialGradient></defs><g fill="url(#g)" stroke="${light}" stroke-width="${base === 'web' ? 3 : 2}" stroke-linejoin="round" transform="translate(64 64) rotate(${rot}) scale(${scale.toFixed(3)}) translate(-64 -64)">${shape}</g>${sparkles}</svg>`
}

/** 2D occupancy grid packer: guarantees zero overlap between 1×1 icons and 4×4 flipbook blocks. */
function packFrames() {
  const used = new Set()
  const free = (c, r, w, h) => {
    if (c + w > COLS) return false
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (used.has(`${c + dx},${r + dy}`)) return false
    return true
  }
  const defs = []
  let maxRow = 1
  for (const name of ALL_FRAMES) {
    const span = FLIPBOOK_FRAMES.has(name) ? 4 : 1
    let placed = false
    for (let r = 0; !placed; r++) {
      for (let c = 0; c <= COLS - span; c++) {
        if (!free(c, r, span, span)) continue
        for (let dy = 0; dy < span; dy++) for (let dx = 0; dx < span; dx++) used.add(`${c + dx},${r + dy}`)
        defs.push({ name, cols: span, rows: span, count: span * span, x: c * TILE, y: r * TILE, w: span * TILE, h: span * TILE })
        maxRow = Math.max(maxRow, r + span)
        placed = true
        break
      }
    }
  }
  return { defs, size: { width: COLS * TILE, height: maxRow * TILE } }
}

/** Build a deterministic procedural atlas into `outDir`. */
export async function generateAtlas(outDir, { seed = 7 } = {}) {
  await fs.mkdir(outDir, { recursive: true })
  const { defs, size } = packFrames()
  const frames = Object.fromEntries(defs.map(({ name, x, y, w, h, cols, rows, count }) => [name, { x, y, w, h, cols, rows, count }]))
  const base = sharp({ create: { width: size.width, height: size.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  const layers = []
  for (const d of defs) {
    for (let f = 0; f < d.count; f++) {
      const tile = Buffer.from(svgFor(d.name, f, seed))
      const raw = await sharp(tile).resize(TILE, TILE).png().toBuffer()
      layers.push({ input: raw, left: d.x + (f % d.cols) * TILE, top: d.y + Math.floor(f / d.cols) * TILE })
    }
  }
  const outWebp = path.join(outDir, 'atlas.webp')
  await base.composite(layers).webp({ lossless: true, effort: 6 }).toFile(outWebp)
  await fs.writeFile(path.join(outDir, 'atlas.json'), JSON.stringify({ size, frames }, null, 2) + '\n')
  return { size, frames, image: sharp(outWebp) }
}

// Run as CLI when executed directly
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
  const OUT = path.join(ROOT, 'src/assets/static/fx')
  const seed = Number(process.env.FX_ATLAS_SEED ?? 7)
  const atlas = await generateAtlas(OUT, { seed })
  const bytes = (await fs.stat(path.join(OUT, 'atlas.webp'))).size
  console.log(`FX atlas: ${atlas.size.width}x${atlas.size.height}, ${bytes} bytes, ${Object.keys(atlas.frames).length} frames → ${OUT}`)
}
