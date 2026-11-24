import { ConditionChips, TypeChips } from './Chips'

/** Name, level, who moves first, HP, energy and conditions of one Pokémon. */
export default function StatPanel({
  combatant,
  display,
  reason,
  first,
  name,
  side,
}: {
  combatant: any
  display: any
  reason: string
  first: boolean
  name: string
  side: 0 | 1
}) {
  const hp = display.hp[combatant.uid]
  const max = combatant.maxHp
  const energy = display.energy[combatant.uid]
  const pct = Math.max(0, Math.min(100, (100 * hp) / max))
  const tone = pct > 50 ? 'linear-gradient(90deg,#3fd17a,#8be36b)' : pct > 20 ? 'linear-gradient(90deg,#ffc83d,#ffe27a)' : 'linear-gradient(90deg,#ff4d5e,#ff8a8a)'
  return (
    <div className="bt-panel" data-side={side}>
      <div className="bt-row" style={{ marginTop: 0 }}>
        {side === 1 && <TypeChips types={combatant.types} />}
        <span className="bt-chip" data-tone="gold">Cấp {combatant.level}</span>
        {side === 0 && <TypeChips types={combatant.types} />}
      </div>
      <div className="bt-disp bt-name">{name}</div>
      <div className="bt-row">
        {first ? (
          <span className="bt-chip" data-tone="red">⚡ ĐÁNH TRƯỚC{reason ? ` · ${reason.toLowerCase()}` : ''}</span>
        ) : (
          <span className="bt-chip" data-tone="mute">Đánh sau{reason ? ` · ${reason.toLowerCase()}` : ''}</span>
        )}
      </div>
      <div className="bt-meters">
        <span>HP</span>
        <div className="bt-bar" role="progressbar" aria-label={`HP của ${name}`} aria-valuemin={0} aria-valuemax={max} aria-valuenow={hp}>
          <i style={{ width: `${pct}%`, background: tone }} />
        </div>
        <span>{hp}/{max}</span>
        <span>Điện</span>
        <div className="bt-bar" role="progressbar" aria-label={`Năng lượng của ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={energy}>
          <i style={{ width: `${energy}%`, background: 'linear-gradient(90deg,#3b82ff,#7ac8ff)' }} />
        </div>
        <span>{energy}/100</span>
      </div>
      <ConditionChips combatant={combatant} boosts={display.boosts[combatant.uid]} statuses={display.statuses[combatant.uid] ?? {}} />
    </div>
  )
}
