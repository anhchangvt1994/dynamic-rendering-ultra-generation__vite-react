import Avatar, { type Anim } from './Avatar'
import StatPanel from './StatPanel'

/** Both teams' Pokémon on the field as tilted portrait cards with their numbers beside them. */
export default function TopStage({
  state,
  display,
  anims,
  initiative,
  nameOf,
}: {
  state: any
  display: any
  anims: Record<string, Anim>
  initiative: { order: string[]; reasons: Record<string, string> }
  nameOf: (species: number, c: any) => string
}) {
  const byUid = new Map<string, any>(state.sides.flatMap((s: any) => s.team).map((c: any) => [c.uid, c]))
  return (
    <section className="bt-stage" aria-label="Hai Pokémon đang đối đầu">
      {[0, 1].map((side) => {
        const list: string[] = display.active[side]
        return (
          <div key={side} className="bt-side" data-side={side} data-count={list.length}>
            {list.map((uid) => {
              const c = byUid.get(uid)
              const name = nameOf(c.species, c)
              return (
                <div key={uid} className="bt-unit">
                  <Avatar species={c.species} name={name} anim={anims[uid]} down={display.fainted[uid]} first={initiative.order[0] === uid} flip={side === 0} />
                  <StatPanel combatant={c} display={display} reason={initiative.reasons[uid] ?? ''} first={initiative.order[0] === uid} name={name} side={side as 0 | 1} />
                </div>
              )
            })}
          </div>
        )
      })}
      <div className="bt-vs bt-disp" aria-hidden="true">VS</div>
    </section>
  )
}
