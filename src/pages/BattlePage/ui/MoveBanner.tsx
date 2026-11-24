import { useEffect, useRef, useState } from 'react'
import { staticChain } from '../sprites.mjs'
import Fitted from './Fitted'
import { TYPE_COLOR } from '../fx/moveVisuals.mjs'

export type Banner = { at: number; dur: number; uid: string; side: number; move: string; moveName: string; name: string; species: number; type?: string }

/** The red/blue strip that sweeps in from whoever attacks: their picture, their name and the move. One at a time, in beat order.
 * On desktop it sits in the free strip beside the attacker's court (above the player's, below the foe's), never over the Pokémon. */
export default function MoveBanner({ banners, playing, turnKey }: { banners: Banner[]; playing: boolean; turnKey: number }) {
  const [shown, setShown] = useState<Banner | null>(null)
  const latest = useRef(banners)
  latest.current = banners
  useEffect(() => {
    setShown(null)
    if (!playing) return
    const timers = latest.current.map((b) => [window.setTimeout(() => setShown(b), b.at * 1000), window.setTimeout(() => setShown((s) => (s === b ? null : s)), (b.at + b.dur) * 1000)]).flat()
    return () => timers.forEach(window.clearTimeout)
  }, [playing, turnKey])
  if (!shown) return <div className="bt-banner-slot"><div className="bt-sr" role="status" aria-live="polite" /></div>
  return (
    <div className="bt-banner-slot" data-side={shown.side}>
      <div className="bt-sr" role="status" aria-live="polite">{`${shown.name} dùng ${shown.moveName}`}</div>
      <div key={`${turnKey}-${shown.at}-${shown.uid}`} className="bt-banner-move" data-side={shown.side} style={{ ['--mc' as string]: (TYPE_COLOR as any)[shown.type ?? 'normal'] ?? '#fff', ['--len' as string]: Math.min(1, 9 / Math.max(6, shown.moveName.length)) }} aria-hidden="true">
        <i className="bt-bm-streaks" />
        <i className="bt-bm-burst" />
        <span className="bt-banner-pic"><Fitted chain={staticChain(shown.species)} alt="" fill={0.98} flip={shown.side === 0} /></span>
        <span className="bt-banner-text"><small>{shown.name}</small><b className="bt-disp">{shown.moveName}</b></span>
        <em className="bt-bm-type" />
      </div>
    </div>
  )
}
