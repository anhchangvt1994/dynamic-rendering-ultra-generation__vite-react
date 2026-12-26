import { useEffect, useRef, useState } from 'react'
import { titleCase } from 'pages/MyPokemonPage/build/format.mjs'
import { compareText, deadlineText, reasonText, roleText } from './moveAdviceText.mjs'
import { withDeadline } from './withDeadline.mjs'

type Change = { slot: number; from: string | null; to: string; why: any }
type Member = { uid: string; before: (string | null)[]; after: (string | null)[]; changes: Change[]; locked: { move: string; reason: string } | null; roleBefore: string; roleAfter: string }
type Variant = { kind: 'attack' | 'role'; team: any[]; members: Member[] }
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
const DEADLINE_MS = 30_000
const KIND = { attack: 'Thiên tấn công', role: 'Theo vai trò' }
const move = (id: string | null) => (id ? titleCase(id) : 'ô trống')

/** Moveset advice for one team against one Gym: shown at once, compared by simulation on request, saved only when confirmed. */
export default function MoveAdvice({ gymId, team, label, disabled, nameOf, estimate, onBusy, beforeApply, onApplied }: Props) {
  const [advice, setAdvice] = useState<{ team: any[]; roles: any; variants: Variant[] } | null>(null)
  const [kind, setKind] = useState<'attack' | 'role'>('attack')
  const [compared, setCompared] = useState<Compared | null>(null)
  const [busy, setBusy] = useState<'' | 'load' | 'sim' | 'save'>('')
  const [saved, setSaved] = useState<Member[] | null>(null)
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null)
  const ctl = useRef<AbortController | null>(null)
  // cleared too, so an unmounted panel never reports "not busy" for the one that replaced it
  useEffect(() => () => { ctl.current?.abort(); ctl.current = null }, [])

  const work = async (what: 'load' | 'sim' | 'save', job: (signal: AbortSignal) => Promise<void>) => {
    ctl.current?.abort()
    const mine = new AbortController()
    ctl.current = mine
    setBusy(what); onBusy(true); setNote(null)
    try {
      await job(mine.signal)
    } catch (e: any) {
      if (!mine.signal.aborted) {
        setNote({ text: e?.code === 'deadline' ? deadlineText(what) : e?.message ?? 'Chưa làm được, hãy thử lại.', error: true })
        mine.abort()
      }
    } finally {
      if (ctl.current === mine) { setBusy(''); onBusy(false) }
    }
  }

  const advise = () => work('load', async (signal) => {
    setAdvice(null); setCompared(null); setSaved(null)
    const result = await withDeadline((async () => {
      const [client, advisor, loader] = await Promise.all([
        import('pages/BattlePage/advisor/movesetClient.mjs'),
        import('pages/BattlePage/advisor/moveAdvisor.mjs'),
        import('pages/BattlePage/loadTeam.mjs'),
      ])
      const own = team ?? (await loader.loadPlayerTeam())
      if (!own.length) throw Error('Đội hình đang trống.')
      const [options, roles] = await Promise.all([client.loadMoveOptions(own), client.loadSavedRoles()])
      return { team: own, roles, variants: advisor.proposeMovesets({ team: own, gymId, options, roles }) as Variant[] }
    })(), DEADLINE_MS)
    if (signal.aborted) return
    setAdvice(result)
    setKind(result.variants[0]?.kind ?? 'attack')
    if (!result.variants.length) setNote({ text: 'Chưa tìm thấy chiêu nào hợp hơn trong số chiêu bạn dùng được.' })
  })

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
    })(), DEADLINE_MS)
    if (signal.aborted) return
    setCompared(Object.fromEntries(result))
    setKind([...result].sort((a, b) => b[1].newWins - a[1].newWins)[0][0] as Variant['kind'])
  })

  const shown = advice?.variants.find((v) => v.kind === kind)
  const save = () => work('save', async (signal) => {
    if (!shown) return
    const { applyPlayerMoves } = await import('pages/BattlePage/advisor/movesetClient.mjs')
    await beforeApply?.()
    try {
      await applyPlayerMoves(shown.members, { signal })
    } catch (e: any) {
      if (e?.code === 'partial') onApplied()
      throw beforeApply ? Error(`Đã lưu đội đề xuất, nhưng chưa lưu được chiêu: ${e?.message ?? 'hãy thử lại.'}`) : e
    }
    if (signal.aborted) return
    setSaved(shown.members)
    setNote({ text: 'Đã lưu bộ chiêu mới. Các trận khác cũng sẽ dùng bộ này.' })
    onApplied()
  })
  const undo = () => work('save', async (signal) => {
    if (!saved) return
    const [{ applyPlayerMoves }, { inverseChanges }] = await Promise.all([
      import('pages/BattlePage/advisor/movesetClient.mjs'), import('pages/BattlePage/advisor/moveApply.mjs'),
    ])
    try {
      await applyPlayerMoves(inverseChanges(saved), { signal })
    } catch (e: any) {
      if (e?.code === 'partial') onApplied()
      throw e
    }
    if (signal.aborted) return
    setSaved(null)
    setNote({ text: 'Đã trả lại bộ chiêu cũ.' })
    onApplied()
  })

  const off = disabled || Boolean(busy)
  const byUid = new Map(advice?.team.map((c) => [c.uid, c]) ?? [])
  const result = compared?.[kind]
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
                  {KIND[v.kind]}
                </button>
              ))}
            </div>
          )}
          <ul className="mp-moves">
            {shown.members.map((m) => {
              const c = byUid.get(m.uid)
              return (
                <li key={m.uid}>
                  <b>{c?.name || nameOf(c?.species)}</b> · {roleText(m)}
                  {m.changes.map((x) => (
                    <p key={x.slot}>{move(x.from)} → <b>{move(x.to)}</b>: {reasonText(x.why)}</p>
                  ))}
                  {!m.changes.length && <p>Giữ nguyên bộ chiêu.</p>}
                  {m.locked && <p className="mp-moves-locked">Mạnh hơn nhưng chưa mở: {move(m.locked.move)} ({m.locked.reason})</p>}
                </li>
              )
            })}
          </ul>
          <p>{result ? compareText(result) : 'Gợi ý theo hệ, tầm đánh và vai trò; chưa so bằng mô phỏng.'}</p>
          {!saved && (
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
