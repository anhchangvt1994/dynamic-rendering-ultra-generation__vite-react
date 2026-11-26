import { TYPE_DATA } from 'components/pokemon-page/type-data.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { previewMove } from '../engine/preview.mjs'
import { moveTraits } from './moveTraits.mjs'
import { isSelfTarget } from '../engine/turn.mjs'
import { emergencyBadgeFor } from './emergencyPickerModel.mjs'

const CLS: Record<string, string> = { physical: 'Vật lý', special: 'Đặc biệt', status: 'Trạng thái' }

/** Four compact move cards for the selected Pokémon, with numbers worked out for where it would stand after the chosen step. */
export default function MoveDeck({ state, unit, path, use, targetUid, emergencyRecord = null, onPick }: { state: any; unit: any; path: string[]; use: string | null; targetUid: string | null; emergencyRecord?: { slot: number; from: string; to: string } | null; onPick: (move: string) => void }) {
  return (
    <div className="bt-deck" role="group" aria-label={`Chiêu của ${unit.name ?? 'Pokémon'}`}>
      {unit.moves.map((m: any, i: number) => {
        const data = (MOVES as any)[m.id]
        const p = previewMove(state, unit.uid, { move: m.id, target: isSelfTarget(data) ? null : targetUid }, path as any)
        const off = m.energyCost > unit.energy || !p.affordable || p.unsupported
        const color = (TYPE_DATA as any)[data?.type]?.color ?? '#9fa19f'
        const badge = emergencyBadgeFor(emergencyRecord, i)
        const origName = badge ? ((MOVES as any)[badge.from]?.name ?? badge.from) : null
        return (
          <button key={m.id} type="button" className="bt-mv" style={{ ['--tc' as string]: color }} aria-pressed={use === m.id} data-off={off} disabled={off} aria-disabled={off} onClick={() => onPick(m.id)} aria-keyshortcuts={String(i + 1)} title={`${CLS[data?.cls] ?? ''}${origName ? ` · Đổi tạm từ ${origName}` : ''}${p.note ? ` · ${p.note}` : ''}`}>
            <span className="bt-mv-top">
              <span className="bt-mv-name">{data?.name ?? m.id}</span>
              <span className="bt-mv-type">{(TYPE_DATA as any)[data?.type]?.label ?? data?.type}</span>
            </span>
            <span className="bt-mv-stats">
              <span>⚔ {p.power ?? '—'}</span>
              <span>◎ {p.accuracy === true ? '∞' : `${Math.round(Number(p.accuracy))}%`}</span>
              <span>PP −{p.energyCost}</span>
            </span>
            {(badge || moveTraits(data).length > 0) && (
              <span className="bt-mv-traits">
                {badge && <span className="bt-mv-temp" title={`Đổi tạm từ ${origName}`}>{badge.label}</span>}
                {moveTraits(data).map((t: any) => <span key={t.id} className="bt-trait" data-trait={t.id} title={t.hint}><i aria-hidden="true" />{t.label}</span>)}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
