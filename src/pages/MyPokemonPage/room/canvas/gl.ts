/**
 * The room's three.js scene: one quad, one shader (shader.ts), on its own
 * context (the room) or through one shared context (the battle field). The
 * only module that imports three, so three stays in this lazy chunk.
 */
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  DataTexture,
  FloatType,
  LinearFilter,
  Mesh,
  NoBlending,
  NearestFilter,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three'
import type { Rig } from './rig'
import { FRAGMENT, VERTEX } from './shader'

export type Uniforms = {
  count: number
  source: Float32Array
  target: Float32Array
  effect: number
  dark: Float32Array
  light: Float32Array
  accent: Float32Array
}

/** The marks, redrawn whole for each frame where the body has taken them. */
export type MarkLayer = {
  canvas: HTMLCanvasElement
  /** draws frame K's marks into `canvas`; false when it already holds them */
  frame(K: number): boolean
  /** follows the marks through the other frames; calls `done` when it has */
  track(done: () => void): void
  /** the skin field once `track` has made it (field.mjs): where each frame's skin sat in frame 0 */
  field?: { grid: number; cols: number; rows: number; data: Float32Array } | null
}

export type Scene3 = {
  /** where the context's lost and restored events arrive */
  glCanvas: HTMLCanvasElement
  setFrame(i: number): void
  setMood(mood: string | undefined): void
  setFlip(back: boolean): void
  setSize(width: number, height: number, ratio: number): void
  render(): void
  /** frees the scene; `keepContext` when the context just came back */
  dispose(keepContext?: boolean): void
}

const MOODS: Record<string, number> = { sad: 1, angry: 2 }

const texture = (image: TexImageSource | HTMLCanvasElement) => {
  const t =
    image instanceof HTMLCanvasElement
      ? new CanvasTexture(image)
      : new Texture(image as ImageBitmap)
  t.flipY = false
  t.colorSpace = NoColorSpace
  t.generateMipmaps = false
  t.minFilter = LinearFilter
  t.magFilter = LinearFilter
  t.wrapS = ClampToEdgeWrapping
  t.wrapT = ClampToEdgeWrapping
  t.needsUpdate = true
  return t
}

const vec3s = (a: Float32Array) =>
  [0, 1, 2].map((i) => new Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]))

type Quad = ReturnType<typeof makeQuad>

/** The rig's quad and shader, with no renderer: either scene below draws it. */
function makeQuad(rig: Rig, uniforms: Uniforms, layer: MarkLayer | null) {
  const { json } = rig
  const sheets = rig.sheets.map((b) => texture(b))
  const eye = texture(rig.eye)
  const region = texture(rig.region)
  let fieldTex: DataTexture | null = null
  layer?.frame(0)
  const marks = layer ? texture(layer.canvas) : null
  const [dark, light, accent] = [
    uniforms.dark,
    uniforms.light,
    uniforms.accent,
  ].map((v) => new Vector3(v[0], v[1], v[2]))
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    uniforms: {
      uSheet0: { value: sheets[0] },
      uSheet1: { value: sheets[1] ?? sheets[0] },
      uSheet2: { value: sheets[2] ?? sheets[0] },
      uSheet3: { value: sheets[3] ?? sheets[0] },
      uPer: { value: json.sheet.per },
      uSheetSize: {
        value: new Vector2(rig.sheets[0].width, rig.sheets[0].height),
      },
      uCell: { value: new Vector2(json.frame.w, json.frame.h) },
      uCols: { value: json.sheet.cols },
      uFrame: { value: 0 },
      uEye: { value: eye },
      uEyeSize: { value: new Vector2(rig.eye.width, rig.eye.height) },
      uEyeCell: { value: new Vector2(json.eye.w, json.eye.h) },
      uEyeCols: { value: json.eye.cols },
      uRegion: { value: region },
      uField: { value: null as DataTexture | null },
      uFieldInfo: { value: new Vector4(0, 1, 0, 0) },
      uMarks: { value: marks ?? eye },
      uHasMarks: { value: marks ? 1 : 0 },
      uCount: { value: uniforms.count },
      uSource: { value: vec3s(uniforms.source) },
      uTarget: { value: vec3s(uniforms.target) },
      uEffect: { value: uniforms.effect },
      uDark: { value: dark },
      uLight: { value: light },
      uAccent: { value: accent },
      uLock: { value: new Vector2(json.lock.ink, json.lock.light) },
      uMood: { value: 0 },
      uFlip: { value: 0 },
      uFit: { value: new Vector2(1, 1) },
    },
  })
  const geometry = new PlaneGeometry(2, 2)
  const scene = new Scene()
  scene.add(new Mesh(geometry, material))
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const u = material.uniforms
  return {
    scene,
    camera,
    setFrame: (i: number) => {
      u.uFrame.value = Math.max(0, Math.min(json.frames - 1, i))
      const f = layer?.field
      if (f && !fieldTex) {
        fieldTex = new DataTexture(f.data, f.cols * f.grid, f.rows * f.grid, RGBAFormat, FloatType)
        fieldTex.minFilter = fieldTex.magFilter = NearestFilter
        fieldTex.needsUpdate = true
        u.uField.value = fieldTex
        u.uFieldInfo.value.set(f.grid, f.cols, f.rows, 1)
      }
      if (marks && layer?.frame(u.uFrame.value)) marks.needsUpdate = true
    },
    setMood: (mood: string | undefined) => {
      u.uMood.value = MOODS[mood ?? ''] ?? 0
    },
    setFlip: (back: boolean) => {
      u.uFlip.value = back ? 1 : 0
    },
    /** the frame contained in a width × height box, as an <img> would be */
    fit: (width: number, height: number) => {
      const box = width / height
      const frame = json.frame.w / json.frame.h
      u.uFit.value.set(
        frame < box ? frame / box : 1,
        frame > box ? box / frame : 1
      )
    },
    dispose: () => {
      geometry.dispose()
      material.dispose()
      sheets.forEach((t) => t.dispose())
      eye.dispose()
      region.dispose()
      fieldTex?.dispose()
      marks?.dispose()
    },
  }
}

const quadScene = (quad: Quad) => ({
  setFrame: quad.setFrame,
  setMood: quad.setMood,
  setFlip: quad.setFlip,
})

/** The scene on `canvas`; throws when WebGL is not there. */
export function startScene(
  canvas: HTMLCanvasElement,
  rig: Rig,
  uniforms: Uniforms,
  layer: MarkLayer | null
): Scene3 {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    powerPreference: 'low-power',
  })
  renderer.setClearColor(0x000000, 0)
  const quad = makeQuad(rig, uniforms, layer)
  return {
    ...quadScene(quad),
    glCanvas: canvas,
    setSize: (width, height, ratio) => {
      renderer.setPixelRatio(ratio)
      renderer.setSize(width, height, false)
      quad.fit(width, height)
    },
    render: () => renderer.render(quad.scene, quad.camera),
    dispose: (keepContext = false) => {
      quad.dispose()
      renderer.dispose()
      if (!keepContext) renderer.forceContextLoss()
    },
  }
}

/**
 * One WebGL context for many pictures (the battle field holds up to six of
 * the player's Pokémon, and browsers allow only a handful of contexts): each
 * scene renders into the corner of this offscreen canvas and copies it to its
 * own 2D canvas. It lives while a scene uses it, plus a moment, so a scene
 * rebuilt after a lost context finds the same one.
 */
type Shared = {
  renderer: WebGLRenderer
  canvas: HTMLCanvasElement
  users: number
  timer: number
}
let shared: Shared | null = null
const RELEASE_MS = 1000

function acquireShared(): Shared {
  if (shared) {
    window.clearTimeout(shared.timer)
    shared.users++
    return shared
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    // copied out after each render: the buffer must still hold it
    preserveDrawingBuffer: true,
    powerPreference: 'low-power',
  })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(1)
  shared = { renderer, canvas, users: 1, timer: 0 }
  return shared
}

function releaseShared(s: Shared) {
  if (--s.users > 0) return
  s.timer = window.setTimeout(() => {
    if (shared !== s || s.users > 0) return
    shared = null
    const lost = s.renderer.getContext().isContextLost()
    s.renderer.dispose()
    if (!lost) s.renderer.forceContextLoss()
  }, RELEASE_MS)
}

/** The scene drawn into `target`'s 2D context through the shared renderer; throws when WebGL or 2D is not there. */
export function startSharedScene(
  target: HTMLCanvasElement,
  rig: Rig,
  uniforms: Uniforms,
  layer: MarkLayer | null
): Scene3 {
  const ctx = target.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  const s = acquireShared()
  let quad: Quad
  try {
    quad = makeQuad(rig, uniforms, layer)
  } catch (e) {
    releaseShared(s)
    throw e
  }
  let released = false
  return {
    ...quadScene(quad),
    glCanvas: s.canvas,
    setSize: (width, height, ratio) => {
      target.width = Math.max(1, Math.round(width * ratio))
      target.height = Math.max(1, Math.round(height * ratio))
      quad.fit(width, height)
    },
    render: () => {
      const { width: w, height: h } = target
      const gl = s.renderer
      // grow only: resizing the drawing buffer for every picture would be slow
      if (s.canvas.width < w || s.canvas.height < h)
        gl.setSize(Math.max(s.canvas.width, w), Math.max(s.canvas.height, h), false)
      gl.setViewport(0, 0, w, h)
      gl.render(quad.scene, quad.camera)
      ctx.clearRect(0, 0, w, h)
      // the viewport sits at the buffer's bottom-left; a canvas image counts rows from the top
      ctx.drawImage(s.canvas, 0, s.canvas.height - h, w, h, 0, 0, w, h)
    },
    dispose: () => {
      if (released) return
      released = true
      quad.dispose()
      releaseShared(s)
    },
  }
}
