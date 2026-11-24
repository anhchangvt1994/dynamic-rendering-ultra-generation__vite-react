import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import * as THREE from 'three'
import { CAP, GLOW_ADD, createBuffer, fillParticles } from '../fx/motifs.mjs'
import { jobsOf } from '../fx/timeline.mjs'
import { VOL_FRAG, VOL_VERT, volumeFor, volumeUniforms, writeVolume } from '../fx/volumes.mjs'

type Point = { x: number; y: number }
type Props = { clock?: () => number; beats: any[]; positions: Record<string, any>; locate?: (p: any) => Point | null; reduced: boolean; playing: boolean; arena: any; className?: string }

const VERT = `
  attribute float aSize; attribute float aAlpha; attribute float aMix; attribute vec3 aColor; attribute float aShape; attribute float aRot; attribute float aAdd;
  varying float vA; varying float vM; varying vec3 vC; varying float vS; varying float vR; varying float vAdd;
  uniform float uDpr;
  void main(){ vA = aAlpha; vM = aMix; vC = aColor; vS = aShape; vR = aRot; vAdd = aAdd; gl_PointSize = aSize * 2.0 * uDpr; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
// every point is a small painted sprite: the shape ids are SHAPE in fx/motifs.mjs. sd is a signed distance (negative inside).
const FRAG = `
  varying float vA; varying float vM; varying vec3 vC; varying float vS; varying float vR; varying float vAdd;
  float lens(vec2 q, float r, float o){ return max(length(q - vec2(0.0, o)) - r, length(q + vec2(0.0, o)) - r); }
  float tear(vec2 q){ float c = length(q + vec2(0.3, 0.0)) - 0.5; float t = max(abs(q.y) - (0.85 - q.x) * 0.5, q.x - 0.85); return min(c, max(t, -q.x - 0.3)); }
  void main(){
    vec2 q = (gl_PointCoord - 0.5) * 2.0;
    float cr = cos(vR), sr = sin(vR);
    q = vec2(cr * q.x + sr * q.y, -sr * q.x + cr * q.y) * 1.18;
    int sh = int(vS + 0.5);
    float sd;
    if (sh == 1) { sd = (sqrt(abs(q.x)) + sqrt(abs(q.y)) - 1.0) * 0.55; }
    else if (sh == 2) { sd = (abs(q.x) * 0.75 + abs(q.y) * 1.7 - 1.0) * 0.5; }
    else if (sh == 3) { sd = abs(length(q) - 0.68) - 0.16; }
    else if (sh == 4) { sd = max(length(q) - 0.85, -(length(q - vec2(0.38, 0.1)) - 0.72)); }
    else if (sh == 5) { sd = tear(q); }
    else if (sh == 6) { sd = lens(q.yx * vec2(1.0, 1.0), 0.95, 0.55) * 0.9; sd = lens(vec2(q.x, q.y), 1.0, 0.62) * 0.9; }
    else if (sh == 7) { vec2 f = vec2(-q.x, q.y + sin(q.x * 5.0) * 0.1); sd = tear(f); }
    else if (sh == 8) { float a = atan(q.y, q.x); float k = abs(mod(a + 0.5236, 1.0472) - 0.5236); float arm = length(q) * sin(k); sd = max(arm - 0.1, length(q) - 0.95); }
    else if (sh == 9) { sd = (length(vec2(q.x * 0.5, q.y * 2.6)) - 0.75) * 0.6; }
    else if (sh == 10) { vec2 h = vec2(q.x * 1.25, -q.y * 1.25 + 0.2); float f = pow(h.x * h.x + h.y * h.y - 1.0, 3.0) - h.x * h.x * h.y * h.y * h.y; sd = f * 0.5; }
    else if (sh == 11) { sd = min(max(abs(q.x) - 0.88, abs(q.y) - 0.2), max(abs(q.y) - 0.88, abs(q.x) - 0.2)); }
    else if (sh == 12) { sd = length(vec2(q.x * (q.x < 0.0 ? 1.0 : 0.7), q.y * 1.5)) - 0.78; }
    else { sd = length(q) - 0.85; }
    float body = 1.0 - smoothstep(-0.07, 0.07, sd);
    if (body <= 0.003) discard;
    float core = clamp(-sd * 2.4, 0.0, 1.0);
    if (sh == 0) core = 1.0 - smoothstep(0.0, 1.0, length(q) / 1.18);
    vec3 lit = mix(vC, vec3(1.0), vM * smoothstep(0.2, 0.9, core));
    vec3 rim = vC * vC * 0.85;
    vec3 col = mix(rim, lit, smoothstep(0.0, 0.55, core));
    float a = vA * body * (sh == 0 ? smoothstep(1.18, 0.8, length(q)) : 1.0);
    // premultiplied: vAdd 0 covers what is behind it like paint, 1 only adds light
    gl_FragColor = vec4(col * a, a * (1.0 - vAdd));
  }`

const unitOf = (rect: DOMRect) => Math.max(34, Math.min(rect.width / 6.6, rect.height / 3.4, 96))
const SLOTS = CAP * 6 * 2

/** One persistent WebGL context draws every move as glowing points; the CSS twin keeps the same path and timing when WebGL is gone. */
export default function AttackFx({ clock, beats, positions, locate, reduced, playing, className }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const flashEl = useRef<HTMLDivElement>(null)
  const [css, setCss] = useState(false)
  const [tick, setTick] = useState(0)
  const live = useRef({ beats, positions, locate })
  live.current = { beats, positions, locate }
  const jobs = useMemo(() => jobsOf(beats), [beats])
  const jobsRef = useRef(jobs)
  jobsRef.current = jobs

  // The WebGL context, shader and buffers are made once per battle and compiled up front: building them when a turn
  // starts blocked the main thread for ~0.4 s, which delayed the first step and cast after confirming.
  const gl = useRef<null | { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera; geometry: THREE.BufferGeometry; uniforms: { uDpr: { value: number } }; arrays: { position: Float32Array; aSize: Float32Array; aAlpha: Float32Array; aMix: Float32Array; aColor: Float32Array; aShape: Float32Array; aRot: Float32Array; aAdd: Float32Array }; volumes: { mesh: THREE.Mesh; uniforms: any }[]; sized: string }>(null)
  useEffect(() => {
    const el = canvas.current
    if (!el || reduced) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas: el, alpha: true, antialias: false, powerPreference: 'high-performance' })
    } catch {
      setCss(true)
      return
    }
    setCss(false)
    renderer.setClearColor(0x000000, 0)
    const scene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1)
    const geometry = new THREE.BufferGeometry()
    const arrays = { position: new Float32Array(SLOTS * 3), aSize: new Float32Array(SLOTS), aAlpha: new Float32Array(SLOTS), aMix: new Float32Array(SLOTS), aColor: new Float32Array(SLOTS * 3), aShape: new Float32Array(SLOTS), aRot: new Float32Array(SLOTS), aAdd: new Float32Array(SLOTS) }
    geometry.setAttribute('position', new THREE.BufferAttribute(arrays.position, 3).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('aSize', new THREE.BufferAttribute(arrays.aSize, 1).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('aAlpha', new THREE.BufferAttribute(arrays.aAlpha, 1).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('aMix', new THREE.BufferAttribute(arrays.aMix, 1).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('aColor', new THREE.BufferAttribute(arrays.aColor, 3).setUsage(THREE.DynamicDrawUsage))
    for (const n of ['aShape', 'aRot', 'aAdd']) geometry.setAttribute(n, new THREE.BufferAttribute((arrays as any)[n], 1).setUsage(THREE.DynamicDrawUsage))
    geometry.setDrawRange(0, 0)
    const uniforms = { uDpr: { value: 1 } }
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor })
    const points = new THREE.Points(geometry, material)
    points.frustumCulled = false
    points.renderOrder = 1
    scene.add(points)
    // a small pool of painted quads under the sprites: flame, lightning, water, ... (fx/volumes.mjs)
    const plane = new THREE.PlaneGeometry(1, 1)
    const volumes = Array.from({ length: 8 }, () => {
      const uniforms = volumeUniforms(THREE)
      const vm = new THREE.ShaderMaterial({ uniforms, vertexShader: VOL_VERT, fragmentShader: VOL_FRAG, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor })
      const mesh = new THREE.Mesh(plane, vm)
      mesh.frustumCulled = false
      mesh.visible = true
      scene.add(mesh)
      return { mesh, uniforms }
    })
    // compile and draw one empty frame now, while the player is still choosing
    renderer.compile(scene, camera)
    renderer.render(scene, camera)
    for (const v of volumes) v.mesh.visible = false
    const lost = (event: Event) => { event.preventDefault(); setCss(true) }
    el.addEventListener('webglcontextlost', lost)
    gl.current = { renderer, scene, camera, geometry, uniforms, arrays, volumes, sized: '' }
    return () => {
      gl.current = null
      el.removeEventListener('webglcontextlost', lost)
      geometry.dispose()
      material.dispose()
      plane.dispose()
      for (const v of volumes) (v.mesh.material as THREE.Material).dispose()
      renderer.dispose()
    }
  }, [reduced])

  useEffect(() => {
    const el = canvas.current
    const g = gl.current
    if (!el || !g || !playing || reduced) return
    const { renderer, scene, camera, geometry, uniforms } = g
    const { position, aSize, aAlpha, aMix, aColor, aShape, aRot, aAdd } = g.arrays
    const buf = createBuffer()
    const color = new THREE.Color()
    const accent = new THREE.Color()
    const field = el.closest('.bt-field') as HTMLElement | null ?? document.querySelector('.bt-field') as HTMLElement | null
    let raf = 0
    let start: number | null = null
    const pointOf = (p: any) => (p ? live.current.locate?.(p) ?? null : null)
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (document.hidden) return
      const rect = el.getBoundingClientRect()
      const dpr = Math.min(devicePixelRatio || 1, 2)
      const key = `${rect.width}:${rect.height}:${dpr}`
      if (rect.width && rect.height && key !== g.sized) {
        g.sized = key
        renderer.setPixelRatio(dpr)
        renderer.setSize(rect.width, rect.height, false)
        camera.right = rect.width
        camera.bottom = rect.height
        camera.updateProjectionMatrix()
        uniforms.uDpr.value = dpr
      }
      if (start == null) start = now
      // the turn's own clock when there is one: the effect then lands exactly when the beat takes the HP, hit-stops included
      const t = clock ? clock() : (now - start) / 1000
      const unit = unitOf(rect)
      let k = 0
      let vi = 0
      let shake = 0
      let flash = 0
      for (const job of jobsRef.current) {
        if (t < job.at || t > job.at + job.dur) continue
        const p = (t - job.at) / job.dur
        const b = job.beat
        const from = pointOf(b.from) ?? pointOf(live.current.positions[b.uid]) ?? pointOf(b.cell)
        const to = pointOf(b.to) ?? pointOf(b.cell) ?? pointOf(live.current.positions[b.target]) ?? from
        if (!from || !to) continue
        const ctx = { from: { x: from.x * rect.width, y: from.y * rect.height }, to: { x: to.x * rect.width, y: to.y * rect.height }, unit }
        // a cast and the self auras play at the user; the rest follow the beat's anchors
        // a shot that missed flies on past its target and slips to one side
        if (b.missed && job.phase === 'travel') {
          const dx = ctx.to.x - ctx.from.x, dy = ctx.to.y - ctx.from.y, side = job.look.seed % 2 ? 1 : -1
          ctx.to = { x: ctx.from.x + dx * 1.55 - dy * 0.22 * side, y: ctx.from.y + dy * 1.55 + dx * 0.22 * side }
        }
        if (job.phase === 'impact' && (b.kind === 'status' || b.kind === 'heal' || b.kind === 'boost' || b.kind === 'aura')) ctx.to = ctx.from
        const n = fillParticles(buf, job.look, job.phase, p, ctx)
        color.set(job.look.color)
        if (job.look.hue) color.offsetHSL(job.look.hue / 360, 0, 0)
        accent.set(job.look.accent ?? '#ffffff')
        const vol = vi < g.volumes.length ? volumeFor(job.look, job.phase, p, ctx) : null
        if (vol) { const slot = g.volumes[vi++]; writeVolume(slot.mesh, slot.uniforms, vol, t - job.at, color, accent) }
        if (job.phase === 'impact' && b.kind === 'impact' && p < 0.22) { shake = Math.max(shake, (b.shake ?? 2) * (1 - p / 0.22)); flash = Math.max(flash, (b.flash ?? 0.5) * (1 - p / 0.22)) }
        const add = GLOW_ADD[job.look.type as keyof typeof GLOW_ADD] ?? 0.3
        const put = (i: number, size: number, alpha: number, mix: number, c: THREE.Color, shape: number, glow: number) => {
          if (k >= SLOTS) return
          position[k * 3] = buf.pos[i * 2]
          position[k * 3 + 1] = buf.pos[i * 2 + 1]
          position[k * 3 + 2] = 0
          aSize[k] = size
          aAlpha[k] = alpha
          aMix[k] = mix
          aColor[k * 3] = c.r
          aColor[k * 3 + 1] = c.g
          aColor[k * 3 + 2] = c.b
          aShape[k] = shape
          aRot[k] = buf.rot[i]
          aAdd[k] = glow
          k++
        }
        // two passes: a wide soft halo of the type colour, then a bright core that leans to the accent colour
        for (let i = 0; i < n; i += 2) put(i, buf.size[i] * 2.1, buf.alpha[i] * 0.17, 0, color, 0, Math.min(1, add + 0.15))
        for (let i = 0; i < n; i++) put(i, buf.size[i] * 1.25, buf.alpha[i], Math.min(1, buf.mix[i] + 0.15), i % 3 === 0 ? accent : color, buf.shape[i], add * 0.8)
      }
      for (let j = vi; j < g.volumes.length; j++) g.volumes[j].mesh.visible = false
      if (field) { const a = shake * 2.2; field.style.translate = a > 0.05 ? `${Math.sin(now * 0.09) * a}px ${Math.cos(now * 0.11) * a * 0.7}px` : '' }
      if (flashEl.current) flashEl.current.style.opacity = String(Math.min(0.55, flash * 0.55))
      geometry.setDrawRange(0, k)
      for (const name of ['position', 'aSize', 'aAlpha', 'aMix', 'aColor', 'aShape', 'aRot', 'aAdd']) (geometry.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      if (field) field.style.translate = ''
      if (flashEl.current) flashEl.current.style.opacity = '0'
      geometry.setDrawRange(0, 0)
      for (const v of g.volumes) v.mesh.visible = false
      renderer.render(scene, camera)
    }
  }, [beats, playing, reduced, clock])

  // the CSS twin: one glowing dot per phase that follows the same path with the same timing
  useEffect(() => {
    if (!css || !playing || reduced) return
    const id = window.setInterval(() => setTick((n) => n + 1), 80)
    return () => window.clearInterval(id)
  }, [css, playing, reduced, beats])
  const startedAt = useRef(0)
  useEffect(() => { startedAt.current = performance.now() }, [beats, css])
  const elapsed = (performance.now() - startedAt.current) / 1000
  const active = css && playing && !reduced ? jobs.filter((j) => elapsed >= j.at && elapsed < j.at + j.dur) : []
  void tick
  return <>
    <canvas ref={canvas} className={`bt-attack-gl ${className ?? ''}`} aria-hidden="true" />
    <div ref={flashEl} className="bt-attack-flash" aria-hidden="true" />
    {css && <div className="bt-attack-css" aria-hidden="true">{active.map((j, i) => {
      const b = j.beat
      const loc = (p: any) => (p ? locate?.(p) ?? null : null)
      const a = loc(b.from) ?? loc(positions[b.uid]) ?? loc(b.cell)
      const z = loc(b.to) ?? loc(b.cell) ?? loc(positions[b.target]) ?? a
      const travel = j.phase === 'travel'
      return <i key={`${j.at}-${j.look.id}-${j.phase}-${i}`} data-path={j.look.path} data-phase={j.phase} data-cast={j.look.cast} data-impact={j.look.impact} style={{ '--c': j.look.color, '--d': `${j.dur}s`, left: `${((travel ? a?.x : j.phase === 'cast' ? a?.x : z?.x) ?? 0.5) * 100}%`, top: `${((travel ? a?.y : j.phase === 'cast' ? a?.y : z?.y) ?? 0.5) * 100}%`, '--tx': `${((z?.x ?? 0.5) - (a?.x ?? 0.5)) * 100}%`, '--ty': `${((z?.y ?? 0.5) - (a?.y ?? 0.5)) * 100}%`, '--spin': `${j.look.spin * 120}deg`, '--n': j.look.rays } as CSSProperties} />
    })}</div>}
  </>
}
