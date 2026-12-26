import { useEffect } from 'react'
import type { Individual } from 'pages/BagPage/individuals/client'
import { fitsMoves, reasonText, roleText } from 'pages/BattlePage/advisor/moveAdviceText.mjs'
import { KIND_LABEL, moveName, useMoveAdvice } from 'pages/BattlePage/advisor/useMoveAdvice'

type Props = {
  item: Individual
  /** the moves on screen: advice made for other ones is dropped */
  moves: (string | null)[]
  disabled: boolean
  /** true while moves are being saved; reading advice blocks nothing */
  onSaving: (saving: boolean) => void
  /** reads the build again after a write */
  onSettled: () => void
}

/** General moveset advice for one Pokémon: its own role against the foes of every Gym. Rules only, saved when confirmed. */
export default function MoveSuggest({ item, moves, disabled, onSaving, onSettled }: Props) {
  const { advice, shown, kind, setKind, busy, saved, note, advise, save, undo, reset } = useMoveAdvice({
    load: async () => {
      const [client, { proposeMovesets, moveSlots }] = await Promise.all([
        import('pages/BattlePage/advisor/movesetClient.mjs'),
        import('pages/BattlePage/advisor/moveAdvisor.mjs'),
      ])
      const [team, roles] = await Promise.all([client.loadOwnedPokemon(item), client.loadSavedRoles()])
      // changed on another device: bring the screen up to date with what the advice is for
      if (moveSlots(team[0]).some((move, i) => (moves[i] ?? null) !== move)) onSettled()
      const options = await client.loadMoveOptions(team)
      return { team, roles, variants: proposeMovesets({ team, gymId: null, options, roles }) as any[] }
    },
    onBusy: (on, what) => what === 'save' && onSaving(on),
    // here and not in onBusy alone: replaced while saving (evolution), only this still runs
    onSettled: () => { onSaving(false); onSettled() },
    nameOf: () => item.nickname ?? 'Pokémon này',
  })
  const off = disabled || Boolean(busy)
  const member = shown?.members[0]
  const live = member && fitsMoves(member, moves)
  const onScreen = moves.join()
  useEffect(() => {
    if (member && !live && busy !== 'save') reset()
    // only when the moves on screen change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onScreen])

  return (
    <div className="bp-suggest">
      <button type="button" className="rm-btn" disabled={off} aria-busy={busy === 'load'} onClick={advise}>
        {busy === 'load' ? 'Đang xem chiêu…' : 'Gợi ý bộ chiêu'}
      </button>
      {note && (
        <p role={note.error ? 'alert' : 'status'} data-err={note.error || undefined}>
          {note.text}
        </p>
      )}
      {member && !live && !busy && <p role="status">Bộ chiêu vừa đổi. Hãy gợi ý lại.</p>}
      {advice && member && live && (
        <>
          {advice.variants.length > 1 && (
            <div className="bp-suggest-row" role="group" aria-label="Kiểu bộ chiêu">
              {advice.variants.map((v) => (
                <button
                  key={v.kind}
                  type="button"
                  className={v.kind === kind ? 'rm-btn rm-primary' : 'rm-btn'}
                  aria-pressed={v.kind === kind}
                  disabled={off || Boolean(saved)}
                  onClick={() => setKind(v.kind)}
                >
                  {KIND_LABEL[v.kind]}
                </button>
              ))}
            </div>
          )}
          <p>
            Vai trò: <b>{roleText(member)}</b>
          </p>
          {member.changes.length > 0 && (
            <ul>
              {member.changes.map((x) => (
                <li key={x.slot}>
                  {moveName(x.from)} → <b>{moveName(x.to)}</b>: {reasonText(x.why)}
                  {x.lost && <small> · Đổi rồi chưa lấy lại được {moveName(x.from)} ({x.lost})</small>}
                </li>
              ))}
            </ul>
          )}
          {member.locked && (
            <p>
              Mạnh hơn nhưng chưa mở: <b>{moveName(member.locked.move)}</b> ({member.locked.reason})
            </p>
          )}
          {member.changes.length > 0 && (
            <>
              <small>
                Gợi ý chung, xét đối thủ của mọi Gym và chưa so bằng mô phỏng. Muốn đánh một Gym cụ thể, hãy xem gợi ý trên thẻ Gym đó.
              </small>
              <button type="button" className={saved ? 'rm-btn' : 'rm-btn rm-primary'} disabled={off} aria-busy={busy === 'save'} onClick={saved ? undo : save}>
                {saved ? 'Trả lại chiêu cũ' : 'Dùng bộ chiêu này'}
              </button>
            </>
          )}
        </>
      )}
    </div>
  )
}
