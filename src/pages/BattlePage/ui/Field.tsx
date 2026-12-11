import { occupants } from './fieldView.mjs'
import { lazy, Suspense, memo, useMemo, type CSSProperties, type ReactNode } from 'react'
import { cellChain } from '../sprites.mjs'
import Fitted from './Fitted'
import { lookOf } from './battleLook.mjs'
import { displayTrackOf, phoneRowOf, phoneTrackOf, slotOf } from './fieldView.mjs'
import CellBars, { cellSummary } from './CellBars'
import { fieldEffects } from './fieldView.mjs'
// GPU effects must not hold up the route, team requests, or DOM battle board.
const FxStage = lazy(() => import('./FxStage'))

const Mon = memo(function Mon({ uid, species, side, name, down, stepMotion, look }: { uid: string; species: number; side: 0 | 1; name: string; down: boolean; stepMotion?: { dx: number; dy: number; active: boolean }; look: ReturnType<typeof lookOf> }) {
  // a new turn hands over an equal look as a new object: only a new look is new
  const lookKey = look ? JSON.stringify(look.appearance) : ''
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const own = useMemo(() => (look ? { appearance: look.appearance, speciesId: species } : null), [lookKey, species])
  return (
    <div className="bt-mon" data-uid={uid} data-down={down} data-side={side} data-stepping={stepMotion?.active} style={stepMotion ? { '--step-x': `${stepMotion.active ? stepMotion.dx : 0}px`, '--step-y': `${stepMotion.active ? stepMotion.dy : 0}px` } as CSSProperties : undefined}>
      <Fitted chain={cellChain(species)} alt={name} fill={look?.fill ?? 0.92} anchor="feet" flip={side === 0} fallback={name} look={own} />
    </div>
  )
})

const Ball = () => (
  <svg className="bt-ball-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <circle cx="24" cy="24" r="21" fill="#fff" />
    <path d="M3 24a21 21 0 0 1 42 0Z" fill="#ff4d5e" />
    <path d="M3 24h42" stroke="#3b2a52" strokeWidth="4" />
    <circle cx="24" cy="24" r="21" fill="none" stroke="#3b2a52" strokeWidth="3.5" />
    <circle cx="24" cy="24" r="7" fill="#fff" stroke="#3b2a52" strokeWidth="3.5" />
    <circle cx="24" cy="24" r="2.6" fill="#ffd24a" />
  </svg>
)

/** Scenery particles of a surface (bubbles, embers, leaves, dust…): purely decorative, drawn by CSS. */
const Ambient = ({ surface }: { surface: string }) => (
  <div className="bt-amb" data-surface={surface} aria-hidden="true">
    <b />
    <b />
    <b />
    {Array.from({ length: 16 }, (_, i) => (
      <i key={i} style={{ ['--x' as string]: `${(i * 37 + 7) % 100}%`, ['--d' as string]: `${-((i * 53) % 70) / 10}s`, ['--t' as string]: `${5 + ((i * 29) % 40) / 10}s`, ['--s' as string]: `${3 + ((i * 17) % 6)}px` }} />
    ))}
  </div>
)

/** Field-wide effects next to the Poké Ball, each with turns left (∞ for an arena's permanent weather). */
function FieldFx({ state }: { state: any }) {
  const list = fieldEffects(state)
  if (!list.length) return null
  return (
    <ul className="bt-fieldfx" aria-label="Hiệu ứng sân">
      {list.map((f: any) => (
        <li key={`${f.id}:${f.side ?? ''}`} data-side={f.side ?? undefined} data-last={f.turns === 1} style={f.turns > 0 ? ({ '--turns': Math.min(1, f.turns / 5) } as CSSProperties) : undefined} title={`${f.label}${f.side != null ? (f.side === 0 ? ' (phe ta)' : ' (đối thủ)') : ''} · ${f.turns < 0 ? 'cố định' : `còn ${f.turns} lượt`}`} aria-label={`${f.label}${f.side != null ? (f.side === 0 ? ', phe ta' : ', đối thủ') : ''}, ${f.turns < 0 ? 'cố định' : `còn ${f.turns} lượt`}`}>
          <svg className="bt-fx-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" /></svg><span aria-hidden="true">{f.icon}</span><b aria-hidden="true">{f.turns < 0 ? '∞' : f.turns}</b>
        </li>
      ))}
    </ul>
  )
}

/** Two 3×3 fields facing each other across the net; the effects canvas and stickers go in as children. */
export default function Field({ state, display, cells, selected, targeted, ordered, stepMotion = {}, anims = {}, surface, onCell, nameOf, corner, children, previews = null, picked = null, stacked = false, fx = null }: {
  state: any
  display: any
  cells: any[]
  selected: string | null
  targeted: string | null
  ordered: Record<string, boolean>
  stepMotion?: Record<string, { dx: number; dy: number; active: boolean }>
  anims?: Record<string, string>
  surface: string
  onCell: (cell: any) => void
  nameOf: (species: number, c: any) => string
  /** sits on the board's top-right corner, outside its clipping box */
  corner?: ReactNode
  children?: ReactNode
  /** per-cell numbers of the Pokémon being ordered ("lane:col" of its own court) */
  previews?: Map<string, any> | null
  picked?: string | null
  stacked?: boolean
  fx?: { beats: any[]; clock: () => number; reduced: boolean; playing: boolean; arena: any; locate: (p: any) => any; positions?: Record<string, any>; persistent?: { state: any; trans: any[] }; quality?: 'high' | 'medium' | 'low'; timeScale?: number; onStats?: (s: any) => void } | null
}) {
  const byUid = new Map<string, any>(state.sides.flatMap((s: any) => s.team).map((c: any) => [c.uid, c]))
  const at = occupants(display) as Record<string, string>
  const flags = new Map(cells.map((c) => [`${c.side}:${c.lane}:${c.col}`, c]))
  const out: ReactNode[] = []
  for (let lane = 0; lane < 3; lane++) {
    for (let slot = 0; slot < 6; slot++) {
      const side = slot < 3 ? 0 : 1
      const col = side === 0 ? 2 - slot : slot - 3
      const key = `${side}:${lane}:${col}`
      const uid = at[key]
      const c = uid ? byUid.get(uid) : null
      const f = flags.get(key)
      const pv = side === 0 ? previews?.get(`${lane}:${col}`) ?? null : null
      const step = Boolean(f?.legalStep)
      out.push(
        <button
          key={key}
          type="button"
          className="bt-cell"
          data-side={side}
          data-occ={Boolean(uid)}
          data-lane={lane}
          data-col={col}
          data-step={step}
          data-chosen={Boolean(uid && uid === selected)}
          data-target={Boolean(uid && side === 1 && uid === targeted)}
          data-ok={Boolean(uid && ordered[uid])}
          data-danger={Boolean(f?.danger) && side === 0}
          data-hit={Boolean(uid && anims[uid] === 'hit')}
          data-picked={Boolean(pv && picked === `${lane}:${col}`)}
          data-pv={Boolean(pv)}
          disabled={!step && !uid}
          aria-label={pv && step ? `Bước tới làn ${lane + 1}, cột ${col + 1}: ${cellSummary(pv)}` : step ? `Bước tới làn ${lane + 1}, cột ${col + 1}` : uid ? `${nameOf(c.species, c)}: làn ${lane + 1}, cột ${col + 1}` : `Ô làn ${lane + 1}, cột ${col + 1}`}
          onClick={() => onCell({ side, lane, col, uid, legalStep: step })}
          style={{ ['--dc' as string]: displayTrackOf(slot), ['--dr' as string]: lane + 1, ['--mc' as string]: phoneTrackOf(lane), ['--mr' as string]: phoneRowOf(side, col), ['--n' as string]: lane * 6 + slot, ['--zd' as string]: 10 + lane, ['--zm' as string]: 10 + slot }}
        >
          <i className="bt-tex" aria-hidden="true" />
          <i className="bt-wx" aria-hidden="true" />
          <span className="bt-fx" aria-hidden="true"><b /><b /><b /></span>
          {pv && <CellBars p={pv} stacked={stacked} />}
          {c && <Mon uid={uid} species={c.species} side={side as 0 | 1} name={nameOf(c.species, c)} down={display.fainted[uid]} stepMotion={stepMotion[uid]} look={lookOf(c)} /> }
        </button>
      )
    }
  }
  return (
    <div className="bt-field-wrap">
      <div className="bt-field" data-surface={surface} role="group" aria-label="Hai sân đấu 3 hàng, 3 cột, mỗi đội một bên của lưới">
        {fx && <Suspense fallback={null}><FxStage {...fx} /></Suspense>}
        {out}
        <div className="bt-net" aria-hidden="true"><Ball /></div>
        <FieldFx state={state} />
        <div className="bt-weather" aria-hidden="true" />
        <Ambient surface={surface} />
        {children}
      </div>
      {corner}
    </div>
  )
}
export { slotOf }
