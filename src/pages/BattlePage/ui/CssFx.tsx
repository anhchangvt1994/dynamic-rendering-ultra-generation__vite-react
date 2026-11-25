import { useEffect, useRef } from 'react'
import { applyCamera, applySprites } from './fxApply'

/** WebGL-free fallback: reads only camera, sprite tracks and the type colour of each hit from `compile()`; numbers are drawn by FloatingNumbers. */
export default function CssFx({ compiled, clock, playing, reduced }: { compiled: any; clock: () => number; playing: boolean; reduced: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const latest = useRef({ compiled, clock, playing, reduced })
  latest.current = { compiled, clock, playing, reduced }
  useEffect(() => {
    const el = root.current
    const field = el?.parentElement as HTMLElement | null
    if (!el || !field) return
    let raf = 0
    const tick = () => {
      const p = latest.current
      const beat = p.playing ? p.clock() : Infinity
      applySprites(field, p.playing ? p.compiled.spriteFx : [], beat, p.reduced)
      applyCamera(field, p.compiled.camera, beat, p.playing, p.reduced)
      const flash = p.playing && !p.reduced ? p.compiled.camera.find((c: any) => c.flash && beat >= c.flash.at && beat <= c.flash.at + 0.25) : null
      el.style.background = flash ? flash.flash.color : 'transparent'
      el.style.opacity = flash ? String(0.35 * (1 - (beat - flash.flash.at) / 0.25)) : '0'
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); applySprites(field, [], 0, true); field.style.transform = ''; field.style.boxShadow = '' }
  }, [])
  return <div ref={root} className="bt-fx-css" aria-hidden="true" />
}
