import { useEffect, useRef, useState } from 'react'
import { titleCase } from 'pages/MyPokemonPage/build/format.mjs'
import { errorText, undoText } from './moveAdviceText.mjs'
import { withDeadline } from './withDeadline.mjs'

export type Change = { slot: number; from: string | null; to: string; why: any; /** why the replaced move could not be learned back now, or null */ lost: string | null }
export type Member = { uid: string; before: (string | null)[]; after: (string | null)[]; changes: Change[]; locked: { move: string; reason: string } | null; roleBefore: string; roleAfter: string }
export type Variant = { kind: 'attack' | 'role'; team: any[]; members: Member[] }
export type Advice = { team: any[]; roles: any; variants: Variant[] }
type Work = 'load' | 'sim' | 'save'
type Options = {
  /** the team, its saved roles and the variants; `advise` stops waiting after 30 seconds */
  load: () => Promise<Advice>
  onBusy: (busy: boolean, what: Work) => void
  /** what to call a member in messages */
  nameOf: (uid: string) => string
  /** saves something else first (the suggested team) */
  beforeApply?: () => Promise<void>
  /** saved moves changed, even if only in part; not called once the panel is gone */
  onApplied?: () => void
  /** a write ended, whatever its result and even when the panel is gone */
  onSettled?: () => void
}
export const ADVICE_DEADLINE_MS = 30_000
export const KIND_LABEL = { attack: 'Thiên tấn công', role: 'Theo vai trò' }
export const moveName = (id: string | null) => (id ? titleCase(id) : 'ô trống')

/** Moveset advice of one panel: load, pick a variant, save it when confirmed, undo. One job at a time; a new one cancels the last. */
export function useMoveAdvice({ load, onBusy, nameOf, beforeApply, onApplied, onSettled }: Options) {
  const [advice, setAdvice] = useState<Advice | null>(null)
  const [kind, setKind] = useState<Variant['kind']>('attack')
  const [busy, setBusy] = useState<'' | Work>('')
  const [saved, setSaved] = useState<Member[] | null>(null)
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null)
  const ctl = useRef<AbortController | null>(null)
  // cleared too, so an unmounted panel never reports "not busy" for the one that replaced it
  useEffect(() => () => { ctl.current?.abort(); ctl.current = null }, [])

  const work = async (what: Work, job: (signal: AbortSignal) => Promise<void>) => {
    ctl.current?.abort()
    const mine = new AbortController()
    ctl.current = mine
    setBusy(what); onBusy(true, what); setNote(null)
    try {
      await job(mine.signal)
    } catch (e: any) {
      if (!mine.signal.aborted) {
        setNote({ text: errorText(e, what, nameOf), error: true })
        mine.abort()
      }
    } finally {
      if (ctl.current === mine) { setBusy(''); onBusy(false, what) }
    }
  }

  const advise = () => work('load', async (signal) => {
    setAdvice(null); setSaved(null)
    const result = await withDeadline(load(), ADVICE_DEADLINE_MS)
    if (signal.aborted) return
    setAdvice(result)
    setKind(result.variants[0]?.kind ?? 'attack')
    if (!result.variants.some((v) => v.members.some((m) => m.changes.length))) setNote({ text: 'Chưa tìm thấy chiêu nào hợp hơn trong số chiêu bạn dùng được.' })
  })

  const shown = advice?.variants.find((v) => v.kind === kind)

  const write = async <T,>(send: (client: typeof import('./movesetClient.mjs')) => Promise<T>, signal: AbortSignal) => {
    try {
      return await send(await import('./movesetClient.mjs'))
    } catch (e: any) {
      if (e?.code === 'partial' && !signal.aborted) onApplied?.()
      // made for a set that is no longer there: neither saving nor undoing it can work any more
      if (e?.code === 'stale' && !signal.aborted) { setAdvice(null); setSaved(null) }
      throw e
    } finally {
      onSettled?.()
    }
  }
  const save = () => work('save', async (signal) => {
    if (!shown) return
    await beforeApply?.()
    try {
      await write((client) => client.applyPlayerMoves(shown.members, { signal }), signal)
    } catch (e: any) {
      throw beforeApply ? Error(`Đã lưu đội đề xuất, nhưng chưa lưu được chiêu: ${errorText(e, 'save', nameOf)}`) : e
    }
    if (signal.aborted) return
    setSaved(shown.members)
    setNote({ text: 'Đã lưu bộ chiêu mới. Các trận khác cũng sẽ dùng bộ này.' })
    onApplied?.()
  })
  const undo = () => work('save', async (signal) => {
    if (!saved) return
    const { kept, returned } = await write((client) => client.undoPlayerMoves(saved, { signal }), signal)
    if (signal.aborted) return
    setSaved(null)
    // the advice was for the set before: with a move missing it no longer fits
    if (kept.length) setAdvice(null)
    setNote({ text: undoText(kept.map((k: any) => ({ name: nameOf(k.uid), move: moveName(k.move), reason: k.reason })), returned) })
    onApplied?.()
  })

  /** Drops advice made for moves that have changed since; an error stays, it may be about that change. */
  const reset = () => { setAdvice(null); setSaved(null); setNote((n) => (n?.error ? n : null)) }

  return { reset, advice, shown, kind, setKind, busy, saved, note, work, advise, save, undo }
}
