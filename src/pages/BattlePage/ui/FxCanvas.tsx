import { useEffect, useRef } from 'react'
import { createFx, createFrame, clearFrame, composite, loadEffect } from '../fx/pixel.mjs'
import { weatherEffects } from '../arena/weatherFx.mjs'

const W = 320
const H = 180

type Props = { beats: any[]; positions: Record<string, any>; arena: any; reduced: boolean; weather?: string | null; playing?: boolean; ambientOnly?: boolean; locate?: (p: any) => { x: number; y: number } | null; className?: string }

type LiveFx = { fx: any; end: number }

/** Low-resolution pixel canvas composited above the board. It paints the current arena ambience and only shows attacks as their beats become due. */
export default function FxCanvas({ beats, positions, arena, reduced, weather = null, playing = true, ambientOnly = false, locate, className }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  // read through refs so a re-render (every beat updates the display) does not restart the timeline
  const live$ = useRef({ positions, locate })
  live$.current = { positions, locate }
  useEffect(() => {
    const el = canvas.current
    if (!el || reduced || !playing) return
    const ctx = el.getContext('2d', { alpha: true })
    if (!ctx) return
    let live = true
    let raf = 0
    let last = performance.now()
    let t = 0
    let idx = 0
    const frame = createFrame(W, H)
    const bytes = new Uint8ClampedArray(W * H * 4)
    let attacks: LiveFx[] = []
    let ambient: LiveFx[] = []
    const img = new ImageData(W, H)
    ctx.imageSmoothingEnabled = false

    const makeFx = async (d: any, p: any, end: number): Promise<LiveFx | null> => {
      if (!d?.id) return null
      try {
        const mod = await loadEffect(d.id)
        if (!live) return null
        const xy = cellPoint(p, W, H, live$.current.locate)
        const fx = createFx(mod, { x: xy.x, y: xy.y, seed: ((t * 997) | 0) + (d.id.length * 37), ...(d.palette ? { palette: d.palette } : {}), flip: p?.side === 1, angle: d.angle ?? 0 })
        return { fx, end: t + Math.min(d.dur ?? mod.meta.duration, mod.meta.duration) }
      } catch {
        return null
      }
    }

    const syncWeather = async (w: string | null) => {
      const defs = weatherEffects(w).filter((d) => d.id)
      const keep = new Set(defs.map((d) => d.id))
      ambient = ambient.filter((a) => {
        if (keep.has(a.fx.meta?.name) || keep.has((a as any).id)) return true
        a.fx.stop()
        return false
      })
      for (const d of defs) {
        if (ambient.some((a) => (a as any).id === d.id)) continue
        const a = await makeFx(d, { side: 0, lane: 2, col: 2 }, Infinity)
        if (a) ambient.push(Object.assign(a, { id: d.id }))
      }
    }

    const update = async (now: number) => {
      if (!live) return
      raf = requestAnimationFrame((n) => void update(n))
      if (document.hidden) {
        last = now
        return
      }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      t += dt
      while (idx < beats.length && beats[idx].at <= t) {
        const beat = beats[idx++]
        if (beat.kind === 'weather') await syncWeather(beat.weather)
        else if (!ambientOnly && beat.fx && ['cast', 'travel', 'impact', 'status', 'heal', 'boost'].includes(beat.kind)) {
          const pos = live$.current.positions
          const p = beat.cell ?? beat.from ?? beat.to ?? pos[beat.uid] ?? pos[beat.target] ?? { side: 0, lane: 1, col: 1 }
          const a = await makeFx(beat.fx, { ...p, side: p.side }, beat.at + beat.dur)
          if (a) attacks.push(a)
        }
      }
      clearFrame(frame)
      attacks = attacks.filter((a) => t < a.end)
      for (const a of [...ambient, ...attacks]) {
        a.fx.update(dt)
        a.fx.draw(frame, 'back')
      }
      for (const a of attacks) a.fx.draw(frame, 'front')
      composite(frame, bytes, null)
      img.data.set(bytes)
      ctx.putImageData(img, 0, 0)
    }
    void syncWeather(weather)
    raf = requestAnimationFrame((n) => void update(n))
    return () => {
      live = false
      cancelAnimationFrame(raf)
      for (const a of [...ambient, ...attacks]) a.fx.stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beats, arena, reduced, weather, playing, ambientOnly])

  return <canvas ref={canvas} className={`bt-fx ${className ?? ''}`} width={W} height={H} aria-hidden="true" />
}

function cellPoint(p: any, w: number, h: number, locate?: (p: any) => { x: number; y: number } | null) {
  const at = locate?.(p)
  if (at) return { x: at.x * w, y: at.y * h }
  const x = p.side === 0 ? ((2 - p.col + 0.5) / 6) * w : ((3 + p.col + 0.5) / 6) * w
  const y = ((p.lane + 0.5) / 3) * h
  return { x, y }
}
