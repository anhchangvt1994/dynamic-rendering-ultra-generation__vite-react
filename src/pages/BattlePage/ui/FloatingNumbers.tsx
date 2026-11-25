import { useEffect, useState } from 'react'

type FloatingNumber = { t0: number; t1: number; uid: string; text: string; tone: string; size: 'sm' | 'md' | 'lg'; offsetY: number; static?: boolean; source?: string }

/** Crisp DOM overlay for floating damage/heal/stat numbers, synchronised with the battle playback clock. */
export default function FloatingNumbers({ numbers, clock, locate, positions, playing, reduced }: {
  numbers: FloatingNumber[]
  clock: () => number
  locate: (p: any) => { x: number; y: number } | null
  positions: Record<string, any>
  playing: boolean
  reduced: boolean
}) {
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (!playing || !numbers.length) return
    let raf = 0
    const tick = () => { setNow(clock()); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, numbers, clock])

  if (!playing || !numbers.length) return null
  const active = numbers.filter((n) => now >= n.t0 && now <= n.t1)
  if (!active.length) return null
  return (
    <div className="bt-fnums" aria-hidden="true">
      {active.map((n, i) => {
        const pt = locate(positions[n.uid] ?? null)
        if (!pt) return null
        const u = Math.min(1, Math.max(0, (now - n.t0) / Math.max(0.05, n.t1 - n.t0)))
        const rise = reduced || n.static ? 0 : -24 * (1 - (1 - u) ** 2)
        const opacity = u > 0.72 ? Math.max(0, (1 - u) / 0.28) : 1
        return (
          <span key={`${n.t0}:${n.uid}:${i}`} className="bt-fnum" data-tone={n.tone} data-size={n.size} style={{ left: `${pt.x}px`, top: `${pt.y - 26 + n.offsetY + rise}px`, opacity }}>
            <b>{n.text}</b>
            {n.source && <small>{n.source}</small>}
          </span>
        )
      })}
    </div>
  )
}
