import Avatar, { type Anim } from './Avatar'
import { ConditionChips } from './Chips'
import { effectiveSpeed } from '../engine/order.mjs'
import { frameMeters } from './avatarMeters.mjs'

type Props = {
  side: 0 | 1
  state: any
  display: any
  anims: Record<string, Anim>
  initiative: { order: string[]; reasons: Record<string, string> }
  nameOf: (species: number, c: any) => string
  selected: string | null
  targeted: string | null
  onPick: (uid: string, side: 0 | 1) => void
}

/** One side's active Pokémon as info cards that live in the free space of the field (side columns on wide screens, a strip above/below on narrow ones). */
export default function Roster({ side, state, display, anims, initiative, nameOf, selected, targeted, onPick }: Props) {
  const byUid = new Map<string, any>(state.sides.flatMap((s: any) => s.team).map((c: any) => [c.uid, c]))
  return (
    <div className="bt-roster" data-side={side} data-count={display.active[side].length} role="group" aria-label={side === 0 ? 'Đội của bạn' : 'Đội đối thủ'}>
      {display.active[side].map((uid: string) => {
        const c = byUid.get(uid)
        const name = nameOf(c.species, c)
        const first = initiative.order[0] === uid
        const m = frameMeters({ hp: display.hp[uid], maxHp: c.maxHp, energy: display.energy[uid] })
        const speed = effectiveSpeed(state, c)
        return (
          <button key={uid} type="button" className="bt-unit" data-unit={uid} data-side={side} data-sel={selected === uid || targeted === uid} data-down={display.fainted[uid]} title={`${name} · Cấp ${c.level}`} aria-label={side === 0 ? `Ra lệnh cho ${name} (cấp ${c.level})` : `Nhắm vào ${name} (cấp ${c.level})`} onClick={() => onPick(uid, side)}>
            <Avatar species={c.species} name={name} anim={anims[uid]} down={display.fainted[uid]} first={first} flip={side === 0} />
            <span className="bt-info">
              <span className="bt-nameline">
                <b className="bt-disp bt-name">{name}</b>
                <span className="bt-speed" title={initiative.reasons[uid] ?? ''} aria-label={`Tốc độ ${speed}`}>{first ? '⚡' : ''}{speed}</span>
              </span>
              <span className="bt-bar" data-kind="hp" role="progressbar" aria-label={`HP của ${name}`} aria-valuemin={0} aria-valuemax={c.maxHp} aria-valuenow={Math.max(0, Math.round(display.hp[uid]))}>
                <i style={{ width: `${m.hp.ratio * 100}%`, background: m.hp.tone }} />
                <em>{Math.max(0, Math.round(display.hp[uid]))}<s>/{c.maxHp}</s></em>
              </span>
              <span className="bt-bar" data-kind="pp" role="progressbar" aria-label={`PP của ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(display.energy[uid])}>
                <i style={{ width: `${m.pp.ratio * 100}%`, background: m.pp.tone }} />
                <em>PP {Math.round(display.energy[uid])}</em>
              </span>
            </span>
            <ConditionChips combatant={c} boosts={display.boosts[uid]} statuses={display.statuses[uid] ?? {}} side={display.sides?.[side] ?? null} />
          </button>
        )
      })}
    </div>
  )
}
