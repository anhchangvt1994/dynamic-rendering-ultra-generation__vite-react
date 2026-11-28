import { Color, CylinderGeometry, TorusGeometry } from 'three'
import { Bucket, CHIBI_HEAD, RBOX, SPH, TOR, TOR_FULL, addPart, darker, hairLock, lighter, taperedTube } from './chibiParts'

const CYL = new CylinderGeometry(1, 1, 1, 20, 1)
const CONE = new CylinderGeometry(0, 1, 1, 16, 1)

/** Surface Z on the front of CHIBI_HEAD at local (x, dy) around head center. */
function headFrontZ(x: number, dy: number) {
  const t = Math.min(1, Math.max(0, (dy / 2.85 + 1) * 0.5))
  const cheek = 1 + 0.085 * Math.exp(-(((t - 0.36) / 0.18) ** 2))
  const rx = 3.24 * cheek
  const ry = 2.83
  const rz = 3.02 * cheek
  return rz * Math.sqrt(Math.max(0.04, 1 - (x / rx) ** 2 - (dy / ry) ** 2))
}

/** Paint smooth radial peach blush onto the sculpted head cheeks (Pixar/vinyl look, zero floating cheek discs). */
export function buildSculptedHead(buckets: Bucket, skinHex: string, hy: number) {
  const base = new Color(skinHex)
  const warmTop = lighter(skinHex, 0.06)
  const blush = new Color('#ff7f76')
  addPart(buckets, 'clay', CHIBI_HEAD, base, { p: [0, hy, 0] }, {
    paintFn(x, y, z) {
      const c = base.clone().lerp(warmTop, Math.min(1, Math.max(0, (y - (hy - 2.7)) / 5.4)))
      const dL = Math.hypot(x + 1.85, y - (hy - 0.8), z - 2.45)
      const dR = Math.hypot(x - 1.85, y - (hy - 0.8), z - 2.45)
      const b = Math.max(Math.exp(-(dL * dL) / 0.9), Math.exp(-(dR * dR) / 0.9))
      return c.lerp(blush, b * 0.52)
    },
  })
  for (const s of [-1, 1]) {
    addPart(buckets, 'clay', SPH, skinHex, { p: [s * 3.28, hy - 0.2, -0.05], s: [0.58, 0.82, 0.52] })
  }
}

/** Sculpted flowing hair strands (Pixar swept bangs, chunky curls, twin puffs, messy spikes). */
export function buildHair(buckets: Bucket, hairHex: string, style: number, hy: number, hasHat = false) {
  const hi = lighter(hairHex, 0.14)
  const lo = darker(hairHex, 0.06)
  const addLock = (pts: [number, number, number][], widths: number[], thick = 0.58, topCol = hi) => {
    const g = hairLock(pts, widths, thick)
    addPart(buckets, 'clay', g, hairHex, {}, { top: topCol })
    g.dispose()
  }

  // Only draw the upper hair dome when NOT covered by a hat/hood (prevents dome clipping through hats!)
  if (!hasHat) {
    addPart(buckets, 'clay', SPH, lo, { p: [0, hy + 0.65, -0.45], s: [3.46, 2.75, 3.2] }, { top: hi })
  } else {
    // Back/sides hair rim cleanly tucked under hat
    addPart(buckets, 'clay', SPH, lo, { p: [0, hy + 0.1, -0.75], s: [3.25, 2.15, 2.75] }, { top: hi })
  }

  const s = style % 6
  if (hasHat) {
    // Lush solid clay bangs peeking cleanly below hat/hood brim
    addLock([[-2.55, hy + 0.85, 2.15], [-1.1, hy + 1.5, 3.1], [0.5, hy + 1.4, 3.3], [2.05, hy + 0.85, 2.65]], [0.35, 0.86, 0.9, 0.35], 0.72)
    addLock([[-2.1, hy + 0.35, 2.48], [-0.4, hy + 1.15, 3.32], [1.3, hy + 0.9, 3.08]], [0.28, 0.68, 0.28], 0.68)
    for (const side of [-1, 1]) {
      addLock([[side * 2.95, hy + 1.0, 0.9], [side * 3.38, hy + 0.1, 1.15], [side * 3.15, hy - 0.9, 0.95]], [0.52, 0.56, 0.24], 0.65)
    }
    return
  }

  if (s === 0 || s === 5) {
    // Swept Pixar bangs + crown waves proud of the forehead (Images #24 & #25)
    addLock([[-3.1, hy + 1.05, 1.5], [-1.55, hy + 2.35, 2.65], [0.35, hy + 2.55, 2.95], [2.4, hy + 1.7, 2.35]], [0.38, 0.98, 1.08, 0.35], 0.62)
    addLock([[-2.55, hy + 0.4, 2.25], [-1.1, hy + 1.45, 3.15], [0.65, hy + 1.55, 3.3], [2.05, hy + 0.9, 2.85]], [0.25, 0.7, 0.78, 0.24], 0.54)
    addLock([[0.15, hy + 2.95, 2.05], [-0.45, hy + 3.8, 0.45], [-1.0, hy + 3.25, -1.75]], [0.45, 1.25, 0.55], 0.68)
    addLock([[1.25, hy + 2.65, 1.85], [2.05, hy + 3.45, 0.25], [2.55, hy + 2.55, -1.65]], [0.35, 1.0, 0.45], 0.62)
    for (const side of [-1, 1]) {
      addLock([[side * 3.05, hy + 1.75, 0.7], [side * 3.5, hy + 0.5, 1.1], [side * 3.28, hy - 0.85, 0.95]], [0.62, 0.66, 0.22], 0.62)
    }
    if (s === 5) {
      for (const [tx, tz, dx] of [[-1.6, 0.8, -0.95], [0, 0.45, 0.45], [1.5, 0.65, 1.05]] as number[][]) {
        addLock([[tx, hy + 2.5, tz], [tx + dx * 0.5, hy + 3.9, tz - 0.35], [tx + dx, hy + 4.45, tz - 1.1]], [0.98, 0.74, 0.16], 0.62)
      }
    }
  } else if (s === 1) {
    // Lush curly clay puffs cloud (Image #21 #2)
    for (let i = 0; i < 16; i++) {
      const a = (i / 15) * Math.PI * 1.55 - Math.PI * 0.78
      const r = 3.25 + (i % 2) * 0.45
      const y = hy + 1.35 + ((i % 3) - 1) * 0.85
      addPart(buckets, 'clay', SPH, i % 2 ? hairHex : hi, { p: [Math.sin(a) * r, y, Math.cos(a) * (r * 0.72) - 0.35], s: [1.05, 0.95, 1.05] }, { top: hi })
    }
    for (let i = -2; i <= 2; i++) {
      addPart(buckets, 'clay', SPH, hairHex, { p: [i * 1.15, hy + 2.95 + (i % 2) * 0.3, 0.6], s: 1.08 }, { top: hi })
    }
  } else if (s === 2) {
    // Dreadlock/chunky fringe (Image #22 #6)
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.85
      addLock([[x * 0.7, hy + 3.0, 0.65], [x * 0.95, hy + 2.1, 2.4], [x, hy + 0.95, 2.88]], [0.55, 0.52, 0.42], 0.85)
    }
  } else if (s === 3) {
    // Twin fluffy puffs + bangs (Image #21 #11)
    addLock([[-2.8, hy + 1.1, 1.45], [-0.8, hy + 2.15, 2.4], [1.4, hy + 1.85, 2.35], [2.9, hy + 0.95, 1.55]], [0.3, 0.88, 0.82, 0.3], 0.55)
    for (const side of [-1, 1]) {
      addPart(buckets, 'clay', SPH, hairHex, { p: [side * 3.45, hy + 1.75, -0.65], s: [1.65, 1.75, 1.55] }, { top: hi })
    }
  } else {
    // Sleek parted bob + flowing tail (Image #24 #2)
    addLock([[-2.8, hy + 1.05, 1.35], [-1.1, hy + 2.15, 2.4], [0.1, hy + 1.55, 2.75]], [0.3, 0.92, 0.25], 0.55)
    addLock([[2.8, hy + 1.05, 1.35], [1.1, hy + 2.15, 2.4], [-0.1, hy + 1.55, 2.75]], [0.3, 0.92, 0.25], 0.55)
    addLock([[0, hy + 1.15, -2.9], [0.4, hy - 0.4, -3.55], [0.8, hy - 2.35, -3.15]], [1.5, 1.25, 0.4], 0.65)
  }
}

/** Expressive faces + eyewear inspired by Images #21–#25. */
export function buildFace(buckets: Bucket, skinHex: string, eyeHex: string, hairHex: string, expr: number, eyewear: number, hy: number) {
  const eMode = expr % 5
  const ey = hy - 0.12

  for (const s of [-1, 1]) {
    const x = s * 1.18
    const z = headFrontZ(x, -0.12)
    const isWink = eMode === 1 && s === 1
    if (eMode === 2 || isWink) {
      // Happy crescent ^^ or cute wink (#24 #2, #24 #3, #21 #11)
      addPart(buckets, 'clay', TOR, '#241a2e', { p: [x, ey - 0.05, z + 0.08], s: [0.62, 0.56, 0.3] })
    } else if (eMode === 3) {
      // Sleepy relaxed eyes (#23 #8)
      addPart(buckets, 'clay', TOR, '#241a2e', { p: [x, ey + 0.1, z + 0.08], s: [0.6, 0.45, 0.28], r: [0, 0, Math.PI] })
    } else {
      // Big expressive glossy Pixar eyes sitting cleanly proud on the face surface
      const scale = eMode === 4 ? 0.8 : 1.02
      addPart(buckets, 'gloss', SPH, '#ffffff', { p: [x, ey, z - 0.06], s: [0.86 * scale, 1.02 * scale, 0.44] })
      addPart(buckets, 'gloss', SPH, eyeHex, { p: [x, ey - 0.03, z + 0.16], s: [0.66 * scale, 0.82 * scale, 0.34] }, { top: lighter(eyeHex, 0.16) })
      addPart(buckets, 'gloss', SPH, '#140f1e', { p: [x, ey - 0.05, z + 0.32], s: [0.42 * scale, 0.54 * scale, 0.24] })
      addPart(buckets, 'gloss', SPH, '#ffffff', { p: [x - 0.22 * scale, ey + 0.28 * scale, z + 0.48], s: [0.24 * scale, 0.24 * scale, 0.14] })
      addPart(buckets, 'gloss', SPH, '#ffffff', { p: [x + 0.18 * scale, ey - 0.28 * scale, z + 0.46], s: [0.12 * scale, 0.12 * scale, 0.08] })
    }
    const browTilt = eMode === 4 ? s * 0.25 : -s * 0.12
    const browG = taperedTube([[-0.48, 0, 0], [0, 0.14, 0], [0.48, 0, 0]], [0.12, 0.16, 0.11], 8, 8)
    addPart(buckets, 'clay', browG, darker(hairHex, 0.1), { p: [x, hy + 1.18, headFrontZ(x, 1.18) + 0.06], r: [0, 0, browTilt] })
    browG.dispose()
  }

  // Cute nose tinted from the character's own skin tone (never pale stripe on dark skin)
  addPart(buckets, 'clay', SPH, darker(skinHex, 0.07), { p: [0, hy - 0.72, headFrontZ(0, -0.72) + 0.12], s: [0.32, 0.24, 0.28] })

  // Expressive mouths (#21-#25)
  const mz = headFrontZ(0, -1.42) + 0.08
  if (eMode === 2) {
    addPart(buckets, 'clay', SPH, '#3a1420', { p: [0, hy - 1.48, mz - 0.06], s: [0.82, 0.62, 0.28] })
    addPart(buckets, 'clay', SPH, '#ff6d7a', { p: [0, hy - 1.72, mz + 0.08], s: [0.5, 0.28, 0.22] })
    addPart(buckets, 'clay', RBOX, '#ffffff', { p: [0, hy - 1.2, mz + 0.08], s: [1.02, 0.22, 0.2] })
  } else if (eMode === 4) {
    addPart(buckets, 'clay', SPH, '#2f1422', { p: [0, hy - 1.48, mz - 0.04], s: [0.46, 0.54, 0.26] })
  } else if (eMode === 3) {
    const mG = taperedTube([[-1.15, -0.2, 0], [-0.4, 0.12, 0.2], [0, 0, 0.25], [0.4, 0.12, 0.2], [1.15, -0.2, 0]], [0.1, 0.24, 0.2, 0.24, 0.1], 8, 12)
    addPart(buckets, 'clay', mG, hairHex, { p: [0, hy - 1.18, mz + 0.04] })
    mG.dispose()
  } else {
    addPart(buckets, 'clay', TOR, '#b44842', { p: [0, hy - 1.38, mz + 0.05], s: [0.54, 0.42, 0.22], r: [0, 0, Math.PI] })
  }

  // Funky eyewear from Images #21-#23
  const ew = eyewear % 6
  if (ew === 1) {
    for (const s of [-1, 1]) {
      const gz = headFrontZ(s * 1.24, -0.05) + 0.42
      addPart(buckets, 'gloss', CYL, '#ff5f8a', { p: [s * 1.24, ey - 0.04, gz], s: [1.12, 0.16, 1.12], r: [Math.PI / 2, 0, 0] }, { top: '#ffb35a' })
      addPart(buckets, 'clay', TOR_FULL, '#f5c24a', { p: [s * 1.24, ey - 0.04, gz], s: [1.12, 1.12, 0.45] })
    }
    addPart(buckets, 'clay', RBOX, '#f5c24a', { p: [0, ey + 0.04, headFrontZ(0, 0) + 0.42], s: [0.65, 0.16, 0.16] })
  } else if (ew === 2) {
    const gz = headFrontZ(0, 0) + 0.45
    addPart(buckets, 'clay', RBOX, '#ffffff', { p: [0, ey, gz], s: [4.5, 1.55, 0.34] })
    addPart(buckets, 'gloss', RBOX, '#ff3548', { p: [-1.1, ey, gz + 0.14], s: [1.75, 1.18, 0.2] })
    addPart(buckets, 'gloss', RBOX, '#28c8ff', { p: [1.1, ey, gz + 0.14], s: [1.75, 1.18, 0.2] })
  } else if (ew === 3) {
    const gz = headFrontZ(0, 0) + 0.45
    addPart(buckets, 'gloss', RBOX, '#2fd8ff', { p: [0, ey + 0.04, gz], s: [4.5, 1.45, 0.5] }, { top: '#ff52d8' })
    addPart(buckets, 'clay', RBOX, '#1f1d2e', { p: [0, ey + 0.04, gz - 0.14], s: [4.85, 1.7, 0.42] })
  } else if (ew === 4) {
    const gz = headFrontZ(1.2, 0) + 0.45
    addPart(buckets, 'metal', TOR_FULL, '#ffcb47', { p: [1.2, ey, gz], s: [1.05, 1.05, 0.45] })
    addPart(buckets, 'gloss', CYL, '#ffeaa8', { p: [1.2, ey, gz], s: [0.95, 0.12, 0.95], r: [Math.PI / 2, 0, 0] })
  }
}

/** Wild creative headwear & costume hoods directly from Images #21-#25. */
export function buildHeadgear(buckets: Bucket, kind: number, accentHex: string, outfitHex: string, hy: number) {
  const k = kind % 10
  if (k === 0) {
    // Backwards Snapback Cap (#24 #2)
    addPart(buckets, 'clay', SPH, accentHex, { p: [0, hy + 1.3, -0.25], s: [3.48, 2.25, 3.38] }, { top: lighter(accentHex, 0.12) })
    addPart(buckets, 'clay', RBOX, darker(accentHex, 0.12), { p: [0, hy + 0.6, -3.45], s: [2.7, 0.32, 1.9], r: [-0.15, 0, 0] })
    addPart(buckets, 'clay', RBOX, '#ffffff', { p: [0, hy + 1.0, -3.15], s: [1.4, 0.45, 0.3] })
  } else if (k === 1) {
    // Ribbed Knit Beanie (#24 #6)
    addPart(buckets, 'clay', SPH, accentHex, { p: [0, hy + 1.45, -0.2], s: [3.48, 2.35, 3.34] }, { top: lighter(accentHex, 0.12) })
    addPart(buckets, 'clay', TOR_FULL, darker(accentHex, 0.08), { p: [0, hy + 1.1, -0.1], s: [3.18, 3.08, 3.12], r: [Math.PI / 2 - 0.15, 0, 0] })
    addPart(buckets, 'clay', RBOX, '#c88a4a', { p: [1.6, hy + 1.1, 2.8], s: [0.85, 0.55, 0.25], r: [0, 0.45, 0] })
  } else if (k === 2) {
    // Frog Bucket Hat with giant bulging eyes on top (#23 #2)
    const lime = '#7ee048'
    addPart(buckets, 'clay', CYL, lime, { p: [0, hy + 1.25, 0], s: [4.6, 0.35, 4.6], r: [-0.08, 0, 0] }, { top: '#a8f070' })
    addPart(buckets, 'clay', SPH, lime, { p: [0, hy + 2.05, -0.15], s: [3.55, 2.0, 3.4] }, { top: '#a8f070' })
    for (const s of [-1, 1]) {
      addPart(buckets, 'clay', SPH, lime, { p: [s * 1.65, hy + 3.65, 1.35], s: [1.05, 1.05, 1.0] })
      addPart(buckets, 'gloss', SPH, '#ffffff', { p: [s * 1.65, hy + 3.65, 2.05], s: [0.78, 0.78, 0.45] })
      addPart(buckets, 'gloss', SPH, '#161224', { p: [s * 1.65, hy + 3.65, 2.35], s: [0.42, 0.42, 0.25] })
    }
  } else if (k === 3) {
    // Crab Hat with eyestalks & pincer claws (#22 #2)
    const crab = '#ff9230'
    addPart(buckets, 'clay', CYL, crab, { p: [0, hy + 1.25, 0], s: [4.5, 0.38, 4.5] }, { top: '#ffb85a' })
    addPart(buckets, 'clay', SPH, crab, { p: [0, hy + 2.1, -0.1], s: [3.6, 2.1, 3.4] }, { top: '#ffbe6a' })
    for (const s of [-1, 1]) {
      addPart(buckets, 'clay', CYL, crab, { p: [s * 1.5, hy + 3.7, 1.1], s: [0.35, 1.2, 0.35], r: [0.2, 0, -s * 0.2] })
      addPart(buckets, 'gloss', SPH, '#ffffff', { p: [s * 1.65, hy + 4.4, 1.3], s: 0.72 })
      addPart(buckets, 'gloss', SPH, '#161224', { p: [s * 1.65, hy + 4.4, 1.85], s: 0.4 })
      addPart(buckets, 'clay', SPH, '#ff6824', { p: [s * 4.3, hy + 3.2, 0.2], s: [1.25, 1.55, 0.85], r: [0, 0, s * 0.4] }, { top: '#ffa84a' })
    }
  } else if (k === 4) {
    // Cat / Fox Animal Onesie Hood sitting around/behind face (#23 #1, #22 #4)
    const hood = outfitHex
    addPart(buckets, 'clay', SPH, hood, { p: [0, hy + 0.55, -0.9], s: [3.9, 3.5, 3.4] }, { top: lighter(hood, 0.1) })
    addPart(buckets, 'clay', TOR_FULL, hood, { p: [0, hy + 0.2, 0.7], s: [3.35, 3.1, 2.4] }, { top: lighter(hood, 0.1) })
    for (const s of [-1, 1]) {
      addPart(buckets, 'clay', CONE, hood, { p: [s * 2.15, hy + 3.9, -0.1], s: [1.2, 2.2, 1.1], r: [0.1, 0, -s * 0.28] }, { top: lighter(hood, 0.12) })
      addPart(buckets, 'clay', CONE, '#ff9fb8', { p: [s * 2.1, hy + 3.7, 0.25], s: [0.65, 1.3, 0.55], r: [0.1, 0, -s * 0.28] })
    }
    addPart(buckets, 'clay', SPH, '#ffffff', { p: [0, hy + 2.85, 2.55], s: [1.0, 0.6, 0.65] })
    addPart(buckets, 'gloss', SPH, '#2a1f36', { p: [0, hy + 3.05, 3.08], s: 0.3 })
  } else if (k === 5) {
    // Red Spotted Toadstool Mushroom Cap (#21 #9)
    const cap = '#ef3d32'
    addPart(buckets, 'clay', CONE, cap, { p: [0, hy + 2.9, -0.15], s: [4.9, 4.2, 4.9] }, { top: '#ff6f5a' })
    addPart(buckets, 'clay', CYL, '#ffe9c6', { p: [0, hy + 1.2, -0.15], s: [4.6, 0.6, 4.6] })
    for (const [sx, sy, sz] of [[-2.0, 2.5, 2.2], [2.1, 2.8, 1.8], [0.1, 3.7, 1.9], [-1.5, 3.1, -2.1], [1.8, 2.3, -2.0]] as number[][]) {
      addPart(buckets, 'clay', SPH, '#ffffff', { p: [sx, hy + sy, sz], s: 0.62 })
    }
  } else if (k === 6) {
    // Tall Striped Top Hat (#21 #4, #22 #3)
    addPart(buckets, 'clay', CYL, '#f2433a', { p: [0, hy + 1.6, -0.1], s: [4.9, 0.35, 4.9] })
    const cols = ['#ff483b', '#ffba2b', '#44c85a', '#3588f5']
    cols.forEach((col, i) => {
      addPart(buckets, 'clay', CYL, col, { p: [0, hy + 2.4 + i * 0.7, -0.1], s: [3.2 + i * 0.08, 0.72, 3.2 + i * 0.08] }, { top: lighter(col, 0.08) })
    })
  } else if (k === 7) {
    // Koala Onesie Hood framing the face with big side ears & glossy button eyes (#23 #8)
    const fur = '#7d8fa4'
    addPart(buckets, 'clay', SPH, fur, { p: [0, hy + 0.55, -0.95], s: [3.95, 3.55, 3.4] }, { top: '#9fb0c4' })
    addPart(buckets, 'clay', TOR_FULL, fur, { p: [0, hy + 0.25, 0.7], s: [3.38, 3.15, 2.4] }, { top: '#9fb0c4' })
    for (const s of [-1, 1]) {
      addPart(buckets, 'clay', SPH, fur, { p: [s * 3.35, hy + 2.9, -0.35], s: [1.5, 1.6, 0.72] })
      addPart(buckets, 'clay', SPH, '#ffa8bf', { p: [s * 3.35, hy + 2.9, 0.14], s: [0.92, 1.02, 0.36] })
      addPart(buckets, 'gloss', SPH, '#ffffff', { p: [s * 1.25, hy + 3.05, 2.0], s: [0.55, 0.55, 0.38] })
      addPart(buckets, 'gloss', SPH, '#161224', { p: [s * 1.25, hy + 3.05, 2.26], s: [0.34, 0.34, 0.24] })
    }
    addPart(buckets, 'clay', SPH, '#353e4a', { p: [0, hy + 3.15, 2.25], s: [0.62, 0.78, 0.5] })
  } else if (k === 8) {
    // Chef Toque (#21 #3)
    addPart(buckets, 'clay', CYL, '#f7f7fc', { p: [0, hy + 2.1, -0.2], s: [3.15, 1.9, 3.15] }, { top: '#ffffff' })
    addPart(buckets, 'clay', SPH, '#ffffff', { p: [0, hy + 3.45, -0.2], s: [3.9, 1.85, 3.65] })
  } else {
    // Antler Beanie (#22 #12)
    addPart(buckets, 'clay', SPH, '#8f9aa8', { p: [0, hy + 1.5, -0.2], s: [3.48, 2.2, 3.38] }, { top: '#b8c4d2' })
    for (const s of [-1, 1]) {
      const ant = taperedTube([[s * 1.4, hy + 3.0, 0], [s * 2.7, hy + 4.3, 0.2], [s * 3.4, hy + 5.6, -0.3]], [0.36, 0.28, 0.14], 8, 10)
      addPart(buckets, 'clay', ant, '#e4ba88', {}, { top: '#f7d9b0' })
      ant.dispose()
    }
  }
}
