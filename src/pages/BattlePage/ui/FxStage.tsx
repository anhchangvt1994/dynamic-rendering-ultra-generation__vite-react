import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { loadAtlas } from '../fx/gpu/atlas.mjs'
import { registerDefaultPrimitives } from '../fx/gpu/index.mjs'
import { createStage } from '../fx/gpu/stage.mjs'
import { compile } from '../fx/compile.mjs'
import FloatingNumbers from './FloatingNumbers'
import CssFx from './CssFx'
import { applyCamera, applySprites } from './fxApply'
import { createGovernor } from '../fx/quality.mjs'
import { persistentJobs as buildPersistent } from '../fx/persistent.mjs'
import { preloadRecipes } from '../fx/recipes/index.mjs'

type Props = {
  beats: any[]
  clock: () => number
  reduced: boolean
  playing: boolean
  arena: any
  locate: (p: any) => any
  positions?: Record<string, any>
  persistent?: { state: any; trans: any[] }
  quality?: 'high' | 'medium' | 'low'
  timeScale?: number
  onStats?: (s: { ms: number; level: string; calls: number; geometries: number; textures: number; mode: string }) => void
}

/** One Three.js context, two 2D outputs around the DOM sprites, crisp numbers; falls back to CSS when WebGL is missing or lost. */
export default function FxStage({ beats, clock, reduced, playing, arena, locate, positions = {}, persistent, quality, timeScale = 1, onStats }: Props) {
  const under = useRef<HTMLCanvasElement>(null)
  const over = useRef<HTMLCanvasElement>(null)
  const stage = useRef<any>(null)
  const governor = useRef<any>(null)
  if (!governor.current) governor.current = createGovernor()
  // Re-compile jobs once the board has real DOM cell geometry (after mount and on resize)
  const [layoutRev, setLayoutRev] = useState(0)
  const [mode, setMode] = useState<'gpu' | 'css'>('gpu')
  const [lost, setLost] = useState(false)
  const paused = useRef(false)
  const [level, setLevel] = useState<'high' | 'medium' | 'low'>(quality ?? (governor.current.level() as any))
  useEffect(() => { governor.current.onChange = null }, [])

  const effective = quality ?? level
  // build the tier-S recipes of the moves in play while the board loads, not mid-attack
  useMemo(() => preloadRecipes(beats.filter((b) => b.move).map((b) => b.move)), [beats])
  const compiled = useMemo(
    () => compile(beats, { positions, locate, arena, quality: effective, reduced, timeScale, width: typeof window !== 'undefined' ? window.innerWidth : 1280 }),
    [beats, positions, locate, arena, effective, reduced, timeScale, layoutRev]
  )

  const persistentJobs = useMemo(
    () => (persistent ? buildPersistent(persistent.state, persistent.trans, { quality: effective, reduced, locate, positions, arena }) : []),
    [persistent, effective, reduced, locate, positions, arena, layoutRev]
  )
  const latest = useRef({ compiled, persistentJobs, clock, playing, quality: effective, reduced, onStats })
  latest.current = { compiled, persistentJobs, clock, playing, quality: effective, reduced, onStats }

  useEffect(() => {
    if (mode !== 'gpu') return
    const u = under.current
    const o = over.current
    if (!u || !o) return
    let live = true
    let raf = 0
    let current: any
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const fieldEl = u.parentElement as HTMLElement | null
    // probe first: THREE logs a console error when it cannot get a context
    const probe = document.createElement('canvas')
    const pc = (probe.getContext('webgl2') || probe.getContext('webgl')) as WebGLRenderingContext | null
    if (!pc) { setMode('css'); return }
    pc.getExtension('WEBGL_lose_context')?.loseContext()
    try {
      current = createStage({ THREE, under: u, over: o, dpr: ratio, quality: latest.current.quality })
      registerDefaultPrimitives(current, THREE)
      stage.current = current
    } catch {
      try { current?.dispose() } catch { /* nothing to free */ }
      setMode('css')
      return
    }
    const glCanvas: HTMLCanvasElement | undefined = current.renderer?.domElement
    // keep the renderer alive through a loss: three re-creates its GL resources itself on restore
    const onLost = (e: Event) => {
      e.preventDefault()
      paused.current = true
      u.getContext('2d')?.clearRect(0, 0, u.width, u.height)
      o.getContext('2d')?.clearRect(0, 0, o.width, o.height)
      setLost(true)
    }
    const onRestored = () => { paused.current = false; setLost(false) }
    glCanvas?.addEventListener('webglcontextlost', onLost)
    glCanvas?.addEventListener('webglcontextrestored', onRestored)
    current.spriteOf = (uid: string) => {
      const el = fieldEl?.querySelector<HTMLElement>(`.bt-mon[data-uid="${uid}"]`)
      const img = el?.querySelector('img') as HTMLImageElement | null
      if (!img || !img.complete || !img.naturalWidth || !fieldEl) return null
      const fr = fieldEl.getBoundingClientRect()
      const r = img.getBoundingClientRect()
      const sx = fr.width / (fieldEl.offsetWidth || fr.width)
      return { img, x: (r.left + r.width / 2 - fr.left) / sx, y: (r.top + r.height / 2 - fr.top) / sx, w: r.width / sx, h: r.height / sx, flip: el?.getAttribute('data-side') === '0' }
    }
    void loadAtlas(THREE, '/fx/atlas.webp').then((atlas) => { if (live) current.setAtlas(atlas) }).catch(() => {})
    const resize = () => {
      // offsetWidth ignores the camera's zoom transform
      const w = fieldEl?.offsetWidth ?? 0
      const h = fieldEl?.offsetHeight ?? 0
      if (w > 0 && h > 0) {
        current.resize(w, h)
        setLayoutRev((n) => n + 1)
      }
    }
    const ro = new ResizeObserver(resize)
    if (fieldEl) ro.observe(fieldEl)
    resize()
    const gov = governor.current
    gov.onChange = (l: any) => { if (live) setLevel(l) }
    let last = performance.now()
    let lastStat = 0
    const frame = () => {
      if (!live) return
      const now = performance.now()
      const p = latest.current
      if (paused.current || document.hidden) { last = now; raf = requestAnimationFrame(frame); return }
      try {
      gov.sample(now - last)
      const ms = now - last
      last = now
      current.setQuality(p.quality)
      const beat = p.playing ? p.clock() : Infinity
      const wall = now / 1000
      const jobs = [...p.persistentJobs, ...(p.playing ? p.compiled.jobs : p.compiled.decals)]
      const shock = p.playing ? p.compiled.postFx.shock.filter((s: any) => beat >= s.t0 && beat <= s.t1).map((s: any) => ({ ...s, t: (beat - s.t0) / Math.max(0.05, s.t1 - s.t0) })) : []
      const heat = p.playing ? p.compiled.postFx.heat.filter((h: any) => beat >= h.t0 && beat <= h.t1).map((h: any) => ({ ...h, t: beat })) : []
      current.frame(jobs, beat, wall, { bloom: p.compiled.postFx.bloom, shock, heat })
      applySprites(fieldEl, p.playing ? p.compiled.spriteFx : [], beat, p.reduced)
      applyCamera(fieldEl, p.compiled.camera, beat, p.playing, p.reduced)
      if (p.onStats && now - lastStat > 500) {
        lastStat = now
        const info = current.renderer.info
        p.onStats({ ms, level: gov.level(), calls: info.render.calls, geometries: info.memory.geometries, textures: info.memory.textures, mode: 'gpu' })
      }
      } catch {
        live = false
        setMode('css')
        return
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      live = false
      cancelAnimationFrame(raf)
      ro.disconnect()
      glCanvas?.removeEventListener('webglcontextlost', onLost)
      glCanvas?.removeEventListener('webglcontextrestored', onRestored)
      gov.onChange = null
      if (fieldEl) { fieldEl.style.transform = ''; fieldEl.style.boxShadow = ''; applySprites(fieldEl, [], 0, true) }
      current.dispose()
      if (stage.current === current) stage.current = null
    }
  }, [mode])

  return (
    <>
      {mode === 'gpu' && (
        <>
          <canvas ref={under} className="bt-fx-under" aria-hidden="true" />
          <canvas ref={over} className="bt-fx-over" aria-hidden="true" />
        </>
      )}
      {(mode === 'css' || lost) && <CssFx compiled={compiled} clock={clock} playing={playing} reduced={reduced} />}
      <FloatingNumbers numbers={compiled.numbers as any} clock={clock} locate={locate} positions={positions} playing={playing} reduced={reduced} />
    </>
  )
}
