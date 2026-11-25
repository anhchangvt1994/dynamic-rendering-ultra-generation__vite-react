import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { loadAtlas } from '../fx/gpu/atlas.mjs'
import { registerDefaultPrimitives } from '../fx/gpu/index.mjs'
import { createStage } from '../fx/gpu/stage.mjs'
import { compile } from '../fx/compile.mjs'
import FloatingNumbers from './FloatingNumbers'

const bell = (u: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, u)))

/** Drive per-sprite hit tint, anticipation squash, dodge afterimage and buff lift on the DOM sprites (no React renders). */
function applySprites(root: HTMLElement | null, fx: any[], beat: number, reduced: boolean) {
  if (!root) return
  const els = root.querySelectorAll<HTMLElement>('.bt-mon[data-uid] > *')
  els.forEach((el) => {
    const uid = (el.parentElement as HTMLElement).dataset.uid
    const active = fx.filter((f) => f.uid === uid && beat >= f.t0 && beat <= f.t1)
    let tx = 0, ty = 0, sx = 1, sy = 1
    const filters: string[] = []
    for (const f of active) {
      const u = (beat - f.t0) / Math.max(0.05, f.t1 - f.t0)
      const k = bell(u)
      if (f.scale && !reduced) { sx *= 1 + (f.scale[0] - 1) * k; sy *= 1 + (f.scale[1] - 1) * k }
      if (f.offset && !reduced) { tx += f.offset[0] * k; ty += f.offset[1] * k }
      if (f.lift && !reduced) ty += f.lift * Math.min(1, u * 4) * (1 - Math.max(0, u - 0.8) * 5)
      if (f.shake && !reduced) tx += Math.sin(beat * 90) * f.shake * (1 - u)
      if (f.tint) filters.push(`brightness(${(1 + 0.9 * (1 - u)).toFixed(2)})`, `drop-shadow(0 0 ${Math.round(10 * (1 - u))}px ${f.tint})`)
      if (f.glow) filters.push(`drop-shadow(0 0 ${Math.round(4 + 8 * k)}px ${f.glow})`)
      if (f.dim) filters.push(`brightness(${(1 - 0.35 * k).toFixed(2)}) saturate(${(1 - 0.5 * k).toFixed(2)})`)
      if (f.afterimage && !reduced) {
        const dir = el.closest('.bt-mon')?.getAttribute('data-side') === '0' ? -1 : 1
        filters.push(`drop-shadow(${dir * 14}px 0 0 rgba(255,255,255,${(0.55 * k).toFixed(2)}))`, `drop-shadow(${dir * 28}px 0 0 rgba(147,197,253,${(0.35 * k).toFixed(2)}))`)
        tx += -dir * 10 * k
      }
    }
    const translate = tx || ty ? `${tx.toFixed(1)}px ${ty.toFixed(1)}px` : ''
    const scale = sx !== 1 || sy !== 1 ? `${sx.toFixed(3)} ${sy.toFixed(3)}` : ''
    const filter = filters.join(' ')
    if (el.style.translate !== translate) el.style.translate = translate
    if (el.style.scale !== scale) el.style.scale = scale
    if (el.style.filter !== filter) el.style.filter = filter
  })
}

type Props = {
  beats: any[]
  clock: () => number
  reduced: boolean
  playing: boolean
  arena: any
  locate: (p: any) => any
  positions?: Record<string, any>
  persistentJobs?: any[]
  quality?: 'high' | 'medium' | 'low'
  timeScale?: number
}

/** One Three.js context, two 2D outputs separated around the DOM sprites, plus camera shake/flash and crisp floating numbers. */
export default function FxStage({ beats, clock, reduced, playing, arena, locate, positions = {}, persistentJobs = [], quality = 'high', timeScale = 1 }: Props) {
  const under = useRef<HTMLCanvasElement>(null)
  const over = useRef<HTMLCanvasElement>(null)
  const stage = useRef<any>(null)
  // Re-compile jobs once the board has real DOM cell geometry (after mount and on resize)
  const [layoutRev, setLayoutRev] = useState(0)

  const compiled = useMemo(
    () => compile(beats, { positions, locate, arena, quality, reduced, timeScale, width: typeof window !== 'undefined' ? window.innerWidth : 1280 }),
    [beats, positions, locate, arena, quality, reduced, timeScale, layoutRev]
  )

  const latest = useRef({ compiled, persistentJobs, clock, playing, quality, reduced })
  latest.current = { compiled, persistentJobs, clock, playing, quality, reduced }

  useEffect(() => {
    const u = under.current
    const o = over.current
    if (!u || !o) return
    let live = true
    let raf = 0
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    let current: any
    try {
      current = createStage({ THREE, under: u, over: o, dpr: ratio, quality: latest.current.quality })
      registerDefaultPrimitives(current, THREE)
      stage.current = current
    } catch {
      return
    }
    // Body-hugging status shaders sample the live DOM sprite: its texture and on-screen box inside the field
    current.spriteOf = (uid: string) => {
      const el = u.parentElement?.querySelector<HTMLElement>(`.bt-mon[data-uid="${uid}"]`)
      const img = el?.querySelector('img') as HTMLImageElement | null
      if (!img || !img.complete || !img.naturalWidth) return null
      const fr = (u.parentElement as HTMLElement).getBoundingClientRect()
      const r = img.getBoundingClientRect()
      const sx = fr.width / ((u.parentElement as HTMLElement).offsetWidth || fr.width)
      return { img, x: (r.left + r.width / 2 - fr.left) / sx, y: (r.top + r.height / 2 - fr.top) / sx, w: r.width / sx, h: r.height / sx, flip: el?.getAttribute('data-side') === '0' }
    }
    void loadAtlas(THREE, '/fx/atlas.webp').then((atlas) => { if (live) current.setAtlas(atlas) }).catch(() => {})
    const resize = () => {
      const r = u.parentElement?.getBoundingClientRect()
      if (r && r.width > 0 && r.height > 0) {
        current.resize(r.width, r.height)
        setLayoutRev((n) => n + 1)
      }
    }
    const ro = new ResizeObserver(resize)
    if (u.parentElement) ro.observe(u.parentElement)
    resize()
    const fieldEl = u.parentElement as HTMLElement | null
    const frame = () => {
      if (!live) return
      const p = latest.current
      current.setQuality(p.quality)
      const beat = p.playing ? p.clock() : Infinity
      const wall = performance.now() / 1000
      const jobs = [...p.persistentJobs, ...(p.playing ? p.compiled.jobs : p.compiled.decals)]
      const shock = p.playing ? p.compiled.postFx.shock.filter((s: any) => beat >= s.t0 && beat <= s.t1).map((s: any) => ({ ...s, t: (beat - s.t0) / Math.max(0.05, s.t1 - s.t0) })) : []
      const heat = p.playing ? p.compiled.postFx.heat.filter((h: any) => beat >= h.t0 && beat <= h.t1).map((h: any) => ({ ...h, t: beat })) : []
      current.frame(jobs, beat, wall, { bloom: p.compiled.postFx.bloom, shock, heat })

      applySprites(fieldEl, p.playing ? p.compiled.spriteFx : [], beat, p.reduced)

      // Apply camera shake / zoom / super-effective border on the field without React re-renders
      if (fieldEl) {
        const activeCam = p.playing && !p.reduced ? p.compiled.camera.filter((c: any) => beat >= c.t0 && beat <= c.t1) : []
        if (activeCam.length) {
          const maxShake = Math.max(0, ...activeCam.map((c: any) => c.shake ?? 0))
          const zoom = Math.max(0, ...activeCam.map((c: any) => c.zoom ?? 0))
          const sx = maxShake ? Math.sin(beat * 95) * maxShake : 0
          const sy = maxShake ? Math.cos(beat * 112) * maxShake * 0.7 : 0
          fieldEl.style.transform = sx || sy || zoom ? `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) scale(${(1 + zoom).toFixed(4)})` : ''
          const border = (activeCam.find((c: any) => c.border) as any)?.border
          fieldEl.style.boxShadow = border ? `0 5px 0 var(--ink), inset 0 0 0 4px ${border}, 0 0 24px ${border}` : ''
        } else {
          fieldEl.style.transform = ''
          fieldEl.style.boxShadow = ''
        }
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      live = false
      cancelAnimationFrame(raf)
      ro.disconnect()
      if (fieldEl) { fieldEl.style.transform = ''; fieldEl.style.boxShadow = ''; applySprites(fieldEl, [], 0, true) }
      current.dispose()
      if (stage.current === current) stage.current = null
    }
  }, [])

  return (
    <>
      <canvas ref={under} className="bt-fx-under" aria-hidden="true" />
      <canvas ref={over} className="bt-fx-over" aria-hidden="true" />
      <FloatingNumbers numbers={compiled.numbers as any} clock={clock} locate={locate} positions={positions} playing={playing} reduced={reduced} />
    </>
  )
}
