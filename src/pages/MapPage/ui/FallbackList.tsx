import { REGIONS } from '../data/regions.mjs'
import { challengeStates } from '../data/unlock.mjs'

/** The map without WebGL: every region with its gyms and the Pokémon out now. */
export default function FallbackList({
  gyms,
  beaten = [],
  pokemon,
  nameOf,
  onPick,
}: {
  gyms: { id: string; region: string; kind: string; leader: string }[]
  beaten?: string[]
  pokemon: { id: number; zone?: string; regionId: string }[]
  nameOf: (id: number) => string
  onPick: (kind: string, id: string) => void
}) {
  const states = challengeStates(beaten)
  const beatenSet = new Set(beaten)
  return (
    <div className="mp-fallback">
      <p className="mp-note">Thiết bị này chưa hiển thị được bản đồ 3D. Đây là danh sách các vùng.</p>
      {REGIONS.map((r) => (
        <section key={r.id} style={{ ['--c' as string]: r.palette.glow }}>
          <h3>{r.name}</h3>
          <ul>
            {gyms.filter((g) => g.region === r.id && (g.kind === 'gym' || g.kind === 'kahuna')).map((g) => {
              const won = beatenSet.has(`gym:${g.id}`)
              const locked = Boolean(states.get(g.id))
              const status = won ? 'won' : locked ? 'locked' : 'open'
              const label = won ? 'Đã giành huy hiệu · Tái đấu' : locked ? 'Chưa mở khoá' : 'Có thể thách đấu'
              return (
                <li key={g.id}>
                  <button type="button" onClick={() => onPick('gym', g.id)} data-challenge={status}>
                    {g.leader}<small aria-label={label}> · {label}</small>
                  </button>
                </li>
              )
            })}
          </ul>
          <p>
            {pokemon
              .filter((p) => p.regionId === r.id)
              .slice(0, 12)
              .map((p) => (
                <button type="button" key={`${p.zone}-${p.id}`} onClick={() => onPick('pokemon', String(p.id))}>
                  {nameOf(p.id)}
                </button>
              ))}
          </p>
        </section>
      ))}
    </div>
  )
}
