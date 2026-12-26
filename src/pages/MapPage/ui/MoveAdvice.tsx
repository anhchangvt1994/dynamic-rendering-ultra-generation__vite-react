import { useState } from 'react'
import { compareText, reasonText, roleText } from 'pages/BattlePage/advisor/moveAdviceText.mjs'
import { ADVICE_DEADLINE_MS, KIND_LABEL, moveName, useMoveAdvice, type Variant } from 'pages/BattlePage/advisor/useMoveAdvice'
import { withDeadline } from 'pages/BattlePage/advisor/withDeadline.mjs'

type Compared = Record<string, { oldWins: number; newWins: number; draws: number; verdict: string }>
type Props = {
  gymId: string
  /** null = read the saved team when asked */
  team: any[] | null
  label: string
  disabled: boolean
  nameOf: (species: number) => string
  /** the shared Worker transport of the card */
  estimate: (args: any) => Promise<any>
  onBusy: (busy: boolean) => void
  /** saves the suggested team first, when there is one to save */
  beforeApply?: () => Promise<void>
  /** saved moves changed, even if only in part */
  onApplied: () => void
}

/** Moveset advice for one team against one Gym: shown at once, compared by simulation on request, saved only when confirmed. */
export default function MoveAdvice({ gymId, team, label, disabled, nameOf, estimate, onBusy, beforeApply, onApplied }: Props) {
  const [compared, setCompared] = useState<Compared | null>(null)
  const { advice, shown, kind, setKind, busy, saved, note, work, advise, save, undo } = useMoveAdvice({
    load: async () => {
      setCompared(null)
      const [client, advisor, loader] = await Promise.all([
        import('pages/BattlePage/advisor/movesetClient.mjs'),
        import('pages/BattlePage/advisor/moveAdvisor.mjs'),
        import('pages/BattlePage/loadTeam.mjs'),
      ])
      const own = team ?? (await loader.loadPlayerTeam())
      if (!own.length) throw Error('Đội hình đang trống.')
      const [options, roles] = await Promise.all([client.loadMoveOptions(own), client.loadSavedRoles()])
      return { team: own, roles, variants: advisor.proposeMovesets({ team: own, gymId, options, roles }) as Variant[] }
    },
    onBusy, beforeApply, onApplied,
    nameOf: (uid) => memberName(uid),
  })

  const memberName = (uid: string) => {
    const c = advice?.team.find((x) => x.uid === uid)
    return c?.name || nameOf(c?.species)
  }
  const compare = () => work('sim', async (signal) => {
    if (!advice) return
    const result = await withDeadline((async () => {
      const [{ searchTeams }, { MOVE_ADVICE, pairedVerdict }] = await Promise.all([
        import('pages/BattlePage/advisor/teamSearch.mjs'), import('pages/BattlePage/advisor/moveAdvisor.mjs'),
      ])
      const { results } = await (searchTeams as (args: any) => Promise<any>)({
        teams: [advice.team, ...advice.variants.map((v) => v.team)], gymId, roles: advice.roles, estimate, signal,
        draws: MOVE_ADVICE.draws, domain: MOVE_ADVICE.domain,
      })
      const [old, ...next] = results
      return advice.variants.map((v, i) => [v.kind as string, {
        oldWins: old.summary.wins, newWins: next[i].summary.wins, draws: MOVE_ADVICE.draws, verdict: pairedVerdict(old.outcomes, next[i].outcomes).verdict,
      }] as const)
    })(), ADVICE_DEADLINE_MS)
    if (signal.aborted) return
    setCompared(Object.fromEntries(result))
    setKind([...result].sort((a, b) => b[1].newWins - a[1].newWins)[0][0] as Variant['kind'])
  })

  const off = disabled || Boolean(busy)
  const result = compared?.[kind]
  const changes = shown?.members.some((m) => m.changes.length)
  return (
    <section className="mp-advice" aria-label={label}>
      <button type="button" className="mp-auto-pill" disabled={off} aria-busy={busy === 'load'} onClick={advise}>
        {busy === 'load' ? 'Đang xem chiêu…' : label}
      </button>
      {note && <small role={note.error ? 'alert' : 'status'} className="mp-auto-note" data-err={note.error}>{note.text}</small>}
      {advice && shown && (
        <>
          {advice.variants.length > 1 && (
            <div className="mp-auto-row" role="group" aria-label="Kiểu bộ chiêu">
              {advice.variants.map((v) => (
                <button key={v.kind} type="button" className="mp-auto-pill" data-on={v.kind === kind} aria-pressed={v.kind === kind} disabled={off || Boolean(saved)} onClick={() => setKind(v.kind)}>
                  {KIND_LABEL[v.kind]}
                </button>
              ))}
            </div>
          )}
          <ul className="mp-moves">
            {shown.members.map((m) => {
              return (
                <li key={m.uid}>
                  <b>{memberName(m.uid)}</b> · {roleText(m)}
                  {m.changes.map((x) => (
                    <p key={x.slot}>{moveName(x.from)} → <b>{moveName(x.to)}</b>: {reasonText(x.why)}{x.lost && <em className="mp-moves-locked"> · Đổi rồi chưa lấy lại được {moveName(x.from)} ({x.lost})</em>}</p>
                  ))}
                  {!m.changes.length && <p>Giữ nguyên bộ chiêu.</p>}
                  {m.locked && <p className="mp-moves-locked">Mạnh hơn nhưng chưa mở: {moveName(m.locked.move)} ({m.locked.reason})</p>}
                </li>
              )
            })}
          </ul>
          {changes && <p>{result ? compareText(result) : 'Gợi ý theo hệ, tầm đánh và vai trò; chưa so bằng mô phỏng.'}</p>}
          {!saved && changes && (
            <div className="mp-auto-row">
              <button type="button" className="mp-auto-pill" disabled={off || Boolean(compared)} aria-busy={busy === 'sim'} onClick={compare}>
                {busy === 'sim' ? 'Đang so sánh…' : 'So với bộ cũ (16 trận mỗi bộ)'}
              </button>
              <button type="button" className="mp-auto-pill" disabled={off} aria-busy={busy === 'save'} onClick={save}>
                {beforeApply ? 'Dùng đội và bộ chiêu này' : 'Dùng bộ chiêu này'}
              </button>
            </div>
          )}
          {saved && <button type="button" className="mp-auto-pill" disabled={off} aria-busy={busy === 'save'} onClick={undo}>Trả lại chiêu cũ</button>}
        </>
      )}
    </section>
  )
}
