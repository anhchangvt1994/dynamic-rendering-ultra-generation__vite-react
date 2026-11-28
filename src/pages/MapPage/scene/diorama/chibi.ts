import {
  BufferGeometry, Color, CylinderGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildFace, buildHair, buildHeadgear, buildSculptedHead } from './chibiArchetypes'
import { Bucket, CHIBI_TORSO, RBOX, SPH, addPart, darker, lighter, limbPose, sneaker, taperedTube } from './chibiParts'

type Look = { cls: string; hair: number; hairColor: number; skin: number; hat: number; outfit: number; accent: number; accessory: number }

const HAIR = ['#3c2418', '#5b3722', '#9c5f2c', '#df9f44', '#ffd84d', '#e4dfd4', '#d13b2c', '#ff699e', '#3c78e8', '#2ac896', '#8d56ec', '#28335c']
const SKIN = ['#ffe2ca', '#fcd0a8', '#efb082', '#d7925d', '#b47446', '#865734', '#f7dccb', '#e2aaa4']
const OUTFIT = ['#3d7af0', '#ea4c3b', '#32bc76', '#945bf0', '#ff9f24', '#1ea8c8', '#f05a94', '#5f739a', '#a87440', '#2b3256', '#95d42c', '#f2efe6']
const ACCENT = ['#ffd24a', '#ff5f8a', '#48e6b8', '#7cd2ff', '#ffffff', '#ff923a', '#b694ff', '#45485c', '#aee848', '#ff4d4d', '#38e8f0', '#f4a8ff']
const EYE = ['#543118', '#2a70c8', '#28965c', '#824bd4', '#bf5b28', '#33344a']
const at = <T,>(l: T[], i: number) => l[((i % l.length) + l.length) % l.length]

/** Height of a built character in model units; the caller scales it. */
export const CHIBI_H = 12.2

const CYL = new CylinderGeometry(1, 1, 1, 16, 1)

function buildParts(look: Look) {
  const b: Bucket = { clay: [], gloss: [], metal: [] }
  const skin = at(SKIN, look.skin)
  const hair = at(HAIR, look.hairColor)
  const outfit = at(OUTFIT, look.outfit)
  const accent = at(ACCENT, look.accent)
  const eye = at(EYE, look.outfit + look.hair)
  const pants = darker(outfit, 0.24)
  const shoe = look.outfit % 3 === 0 ? '#f6f3ec' : outfit

  const hash = (look.hair * 7 + look.hat * 13 + look.outfit * 5 + look.accessory * 11) % 24
  const pose = hash % 5
  const ty = 0.92 // raise torso/head for snappier cartoon legs (Image #21-#25 proportions!)
  const hy = 7.75 + ty

  // ---- Longer cartoon legs + rolled cuffs + chunky sneakers
  const leftFoot: [number, number, number] = pose === 2 ? [-1.25, 0.25, 0.35] : pose === 4 ? [-1.1, 0, 0.75] : [-1.05, 0, 0]
  const rightFoot: [number, number, number] = pose === 2 ? [1.25, 0.25, 0.35] : pose === 4 ? [1.1, 0, -0.5] : [1.05, 0, 0]
  const lKnee: [number, number, number] = [leftFoot[0] * 0.96, 1.8 + leftFoot[1] * 0.6, leftFoot[2] * 0.5 + 0.14]
  const rKnee: [number, number, number] = [rightFoot[0] * 0.96, 1.8 + rightFoot[1] * 0.6, rightFoot[2] * 0.5 + 0.14]
  limbPose(b, [[-1.02, 2.55 + ty, 0], lKnee, [leftFoot[0], leftFoot[1] + 0.72, leftFoot[2]]], [0.76, 0.7, 0.6], pants, lighter(pants, 0.08))
  limbPose(b, [[1.02, 2.55 + ty, 0], rKnee, [rightFoot[0], rightFoot[1] + 0.72, rightFoot[2]]], [0.76, 0.7, 0.6], pants, lighter(pants, 0.08))
  addPart(b, 'clay', CYL, lighter(pants, 0.12), { p: [leftFoot[0], leftFoot[1] + 0.85, leftFoot[2]], s: [0.78, 0.32, 0.78] })
  addPart(b, 'clay', CYL, lighter(pants, 0.12), { p: [rightFoot[0], rightFoot[1] + 0.85, rightFoot[2]], s: [0.78, 0.32, 0.78] })
  sneaker(b, leftFoot[0], leftFoot[1], leftFoot[2], pose === 2 ? -0.25 : 0.1, shoe, '#ffffff', accent, 0.92)
  sneaker(b, rightFoot[0], rightFoot[1], rightFoot[2], pose === 2 ? 0.25 : -0.1, shoe, '#ffffff', accent, 0.92)

  // ---- Clothed Torso: hoodie with drawstrings / open jacket over striped tee / puffer
  const jacketStyle = (look.outfit + look.accessory) % 3
  addPart(b, 'clay', CHIBI_TORSO, outfit, { p: [0, 3.78 + ty, 0] }, { top: lighter(outfit, 0.1) })
  addPart(b, 'clay', CYL, darker(outfit, 0.08), { p: [0, 2.38 + ty, 0], s: [2.25, 0.38, 1.75] })
  if (jacketStyle === 0) {
    addPart(b, 'clay', SPH, lighter(outfit, 0.06), { p: [0, 5.15 + ty, -0.35], s: [2.15, 0.75, 1.75] })
    addPart(b, 'clay', RBOX, darker(outfit, 0.08), { p: [0, 3.05 + ty, 1.65], s: [2.3, 1.15, 0.6] })
    for (const s of [-1, 1]) {
      addPart(b, 'clay', CYL, '#ffffff', { p: [s * 0.48, 4.45 + ty, 1.72], s: [0.11, 1.05, 0.11], r: [0.12, 0, s * 0.08] })
    }
    addPart(b, 'metal', SPH, accent, { p: [0.85, 4.35 + ty, 1.82], s: [0.46, 0.46, 0.22] })
  } else if (jacketStyle === 1) {
    addPart(b, 'clay', RBOX, '#ffffff', { p: [0, 3.9 + ty, 1.48], s: [1.55, 2.35, 0.6] })
    addPart(b, 'clay', RBOX, accent, { p: [0, 4.15 + ty, 1.68], s: [1.45, 0.32, 0.3] })
    addPart(b, 'clay', RBOX, accent, { p: [0, 3.45 + ty, 1.68], s: [1.45, 0.32, 0.3] })
    addPart(b, 'metal', RBOX, '#ffcb47', { p: [0, 2.48 + ty, 1.75], s: [0.72, 0.45, 0.28] })
  } else {
    for (const py of [3.0, 3.8, 4.6]) {
      addPart(b, 'clay', CYL, lighter(outfit, 0.08), { p: [0, py + ty, 0], s: [2.52 - (py - 3) * 0.25, 0.48, 1.98 - (py - 3) * 0.2] })
    }
    addPart(b, 'clay', CYL, accent, { p: [0, 5.15 + ty, 0], s: [1.85, 0.55, 1.45] })
  }

  // ---- Dynamic Asymmetric Posed Arms + Hands + Handheld Prop
  const armTargets: Record<number, { l: [number, number, number][]; r: [number, number, number][] }> = {
    0: {
      l: [[-2.35, 4.65 + ty, 0.05], [-3.1, 3.65 + ty, 0.25], [-2.95, 2.75 + ty, 0.6]],
      r: [[2.35, 4.65 + ty, 0.05], [3.4, 5.15 + ty, 0.3], [4.1, 6.25 + ty, 0.55]],
    },
    1: {
      l: [[-2.35, 4.65 + ty, 0.05], [-3.45, 3.8 + ty, 0.1], [-2.55, 2.85 + ty, 0.55]],
      r: [[2.35, 4.65 + ty, 0.05], [3.45, 3.8 + ty, 0.1], [2.55, 2.85 + ty, 0.55]],
    },
    2: {
      l: [[-2.35, 4.75 + ty, 0.05], [-3.45, 5.5 + ty, 0.25], [-3.85, 6.65 + ty, 0.45]],
      r: [[2.35, 4.75 + ty, 0.05], [3.45, 5.5 + ty, 0.25], [3.85, 6.65 + ty, 0.45]],
    },
    3: {
      l: [[-2.35, 4.65 + ty, 0.05], [-3.15, 3.55 + ty, 0.2], [-2.85, 2.65 + ty, 0.5]],
      r: [[2.35, 4.65 + ty, 0.05], [3.1, 4.0 + ty, 1.1], [1.25, 5.7 + ty, 2.25]],
    },
    4: {
      l: [[-2.35, 4.65 + ty, 0.05], [-3.15, 3.65 + ty, -0.45], [-3.35, 2.75 + ty, -0.7]],
      r: [[2.35, 4.65 + ty, 0.05], [3.15, 3.7 + ty, 0.75], [2.7, 3.55 + ty, 1.8]],
    },
  }
  const armP = armTargets[pose]
  for (const pts of [armP.l, armP.r]) {
    limbPose(b, pts, [0.74, 0.66, 0.56], outfit, lighter(outfit, 0.08))
    const hand = pts[2]
    addPart(b, 'clay', SPH, accent, { p: hand, s: [0.64, 0.42, 0.64] })
    addPart(b, 'clay', SPH, skin, { p: [hand[0] * 1.02, hand[1] - 0.15, hand[2] + 0.12], s: 0.7 })
  }
  if (pose === 4) {
    const h = armP.r[2]
    addPart(b, 'gloss', CYL, '#e49a5a', { p: [h[0], h[1] + 0.55, h[2] + 0.45], s: [0.58, 1.25, 0.58] }, { top: '#fff2dc' })
    addPart(b, 'clay', CYL, '#2ca86e', { p: [h[0], h[1] + 1.45, h[2] + 0.45], s: [0.1, 0.85, 0.1] })
  }

  // ---- Neck + Sculpted Blush Head + Face
  addPart(b, 'clay', CYL, skin, { p: [0, 5.25 + ty, 0], s: [0.88, 0.75, 0.88] })
  buildSculptedHead(b, skin, hy)

  const expr = (look.hair + look.outfit) % 5
  const eyewear = look.accessory % 6 === 1 ? 1 : look.accessory % 6 === 2 ? 2 : look.accessory % 6 === 3 ? 3 : look.accessory % 6 === 4 ? 4 : 0
  buildFace(b, skin, eye, hair, expr, eyewear, hy)

  // ---- Hair vs Wild Costume Headpiece:
  const useWildHat = (look.hat % 10) >= 4
  if (!useWildHat) {
    const hasSmallHat = look.hat % 3 === 1 || look.hat % 3 === 2
    buildHair(b, hair, look.hair, hy, hasSmallHat)
    if (look.hat % 3 === 1) buildHeadgear(b, 0, accent, outfit, hy)
    else if (look.hat % 3 === 2) buildHeadgear(b, 1, accent, outfit, hy)
  } else {
    buildHair(b, hair, 0, hy, true)
    buildHeadgear(b, (look.hat % 8) + 2, accent, outfit, hy)
  }

  // ---- Extra Accessories (Backpack / Headphones / Scarf)
  const acc = look.accessory % 8
  if (acc === 5) addPart(b, 'clay', RBOX, accent, { p: [0, 3.85 + ty, -2.1], s: [2.8, 2.7, 1.2] }, { top: lighter(accent, 0.1) })
  if (acc === 6) addPart(b, 'clay', CYL, accent, { p: [0, 5.18 + ty, 0], s: [2.1, 0.58, 1.75] })
  if (acc === 7 && !useWildHat) {
    for (const s of [-1, 1]) addPart(b, 'gloss', CYL, accent, { p: [s * 3.55, hy - 0.1, 0], s: [0.95, 0.62, 0.95], r: [0, 0, Math.PI / 2] })
    const band = taperedTube([[-3.5, hy, 0], [-2.5, hy + 3.2, -0.2], [0, hy + 4.1, -0.3], [2.5, hy + 3.2, -0.2], [3.5, hy, 0]], [0.22, 0.25, 0.28, 0.25, 0.22], 8, 14)
    addPart(b, 'gloss', band, lighter(accent, 0.15), {})
    band.dispose()
  }

  const merge = (list: BufferGeometry[]) => {
    if (!list.length) return null
    const g = mergeGeometries(list, false)
    list.forEach((p) => p.dispose())
    g?.computeBoundingSphere()
    return g
  }
  return { clay: merge(b.clay), gloss: merge(b.gloss), metal: merge(b.metal) }
}

const cache = new Map<string, { clay: BufferGeometry | null; gloss: BufferGeometry | null; metal: BufferGeometry | null }>()

const warmRim = (intensity: number) => (s: any) => {
  s.fragmentShader = s.fragmentShader.replace(
    '#include <dithering_fragment>',
    `float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.5);
     gl_FragColor.rgb += rim * vec3(1.0, 0.92, 0.82) * ${intensity.toFixed(2)};
     #include <dithering_fragment>`
  )
}

// Matte clay/vinyl sheen material for skin, hair, and clothing
const clayMat = new MeshPhysicalMaterial({
  vertexColors: true,
  roughness: 0.66,
  metalness: 0,
  sheen: 0.48,
  sheenRoughness: 0.72,
  sheenColor: new Color('#fff0dc'),
  emissive: new Color('#fff0de'),
  emissiveIntensity: 0.04,
})
clayMat.onBeforeCompile = warmRim(0.18)
clayMat.customProgramCacheKey = () => 'chibi-clay'

// Glossy clearcoat material for wet eyes, visors, tinted shades, and plastic accents
const glossMat = new MeshPhysicalMaterial({
  vertexColors: true,
  roughness: 0.07,
  metalness: 0.05,
  clearcoat: 1.0,
  clearcoatRoughness: 0.06,
})

// Metallic material for belt buckles, monocles, and chest badges
const metalMat = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.24,
  metalness: 0.72,
})

export function chibiModel(look: Look) {
  const key = JSON.stringify(look)
  let entry = cache.get(key)
  if (!entry) cache.set(key, (entry = buildParts(look)))
  const grp = new Group()
  if (entry.clay) grp.add(new Mesh(entry.clay, clayMat))
  if (entry.gloss) grp.add(new Mesh(entry.gloss, glossMat))
  if (entry.metal) grp.add(new Mesh(entry.metal, metalMat))
  return grp
}

export const disposeChibi = () => {
  for (const e of cache.values()) {
    e.clay?.dispose()
    e.gloss?.dispose()
    e.metal?.dispose()
  }
  cache.clear()
}
