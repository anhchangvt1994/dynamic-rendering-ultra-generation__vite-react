import { TYPE_DATA } from 'components/pokemon-page/type-data.mjs'
import { statusChips } from '../engine/preview.mjs'
import { GLYPHS, iconOf } from './conditionIcons.mjs'

export function TypeChips({ types }: { types: string[] }) {
  return (
    <>
      {types.map((t) => (
        <span key={t} className="bt-chip" style={{ background: (TYPE_DATA as any)[t]?.color, color: '#fff' }}>
          {(TYPE_DATA as any)[t]?.label ?? t}
        </span>
      ))}
    </>
  )
}

/** How many condition pills fit under a card; the rest fold into a "…" pill whose title lists them. */
const SHOWN = 3

/** A condition glyph from conditionIcons.mjs, coloured by its own tone. */
function Glyph({ id }: { id: string }) {
  const g = (GLYPHS as any)[id]
  if (!g) return null
  return (
    <svg className="bt-ic-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ color: g.color }}>
      {g.parts.map((p: any, i: number) => p.f
        ? <path key={i} d={p.f} fill="currentColor" fillRule={p.evenodd ? 'evenodd' : undefined} />
        : <path key={i} d={p.s} fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" />)}
    </svg>
  )
}

/** 1–3 stacked chevrons: green pointing up for a raised stat, red pointing down for a lowered one. */
function Steps({ dir, steps }: { dir: 'up' | 'down'; steps: number }) {
  return (
    <svg className="bt-ic-steps" data-dir={dir} viewBox="0 0 10 16" aria-hidden="true" focusable="false">
      {Array.from({ length: steps }, (_, i) => {
        const y = dir === 'up' ? 4 + i * 4.5 : 12 - i * 4.5
        const d = dir === 'up' ? `M1.5 ${y + 2.5}L5 ${y - 1}l3.5 3.5` : `M1.5 ${y - 2.5}L5 ${y + 1}l3.5-3.5`
        return <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      })}
    </svg>
  )
}

/** Stat-stage, status and volatile icons of one Pokémon, read from the replay mirror (not the final state). */
export function ConditionChips({ combatant, boosts, statuses, side = null }: { combatant: any; boosts: Record<string, number>; statuses: Record<string, number>; side?: Record<string, number> | null }) {
  const chips = statusChips({ ...combatant, boosts, statuses }, side)
  if (!chips.length) return null
  const shown = chips.length > SHOWN ? chips.slice(0, SHOWN - 1) : chips
  const rest = chips.slice(shown.length)
  return (
    <div className="bt-icons" role="list" aria-label="Hiệu ứng đang có">
      {shown.map((c: any) => {
        const { icon, dir, steps } = iconOf(c)
        return (
          <span key={c.label} role="listitem" className="bt-ic" data-kind={c.kind} data-dir={dir ?? undefined} title={`${c.label} · ${c.detail}`} aria-label={`${c.label}: ${c.detail}`}>
            <Glyph id={icon} />
            {dir && steps > 0 && <Steps dir={dir as 'up' | 'down'} steps={steps} />}
          </span>
        )
      })}
      {rest.length > 0 && (
        <span role="listitem" className="bt-ic" data-kind="more" title={rest.map((c: any) => `${c.label} · ${c.detail}`).join('\n')} aria-label={rest.map((c: any) => `${c.label}: ${c.detail}`).join(', ')}>
          <svg className="bt-ic-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="5" cy="12" r="2.4" fill="#fff" /><circle cx="12" cy="12" r="2.4" fill="#fff" /><circle cx="19" cy="12" r="2.4" fill="#fff" /></svg>
        </span>
      )}
    </div>
  )
}
