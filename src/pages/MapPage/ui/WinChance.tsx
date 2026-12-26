import { useEffect, useRef, useState } from 'react'
import { useAccount } from 'app/supabase/account'
import { winChanceText } from './winChanceText.mjs'
import { withDeadline } from 'pages/BattlePage/advisor/withDeadline.mjs'
import { useSpeciesNames } from 'pages/MiniGamePage/useSpeciesNames'
import MoveAdvice from './MoveAdvice'

type Summary = { samples: number; wins: number; timeouts: number; probability: number; percent: number; low: number; high: number }
type State = { status: 'idle' | 'running' } | { status: 'done'; summary: Summary; evidence?: string | null; teamLabel?: string; savedRoles?: boolean } | { status: 'unavailable'; reason: string } | { status: 'failed'; code: string }
type Suggestion = { roster: any; results: { team: any[]; summary: Summary }[]; bestIndex: number }
const DEADLINE_MS = 30_000
const order = (team: any[]) => team.map((c) => c.uid).join('|')
const createWorker = () => new Worker(new URL('../../BattlePage/advisor/winChance.worker.ts', import.meta.url), { type: 'module' })

export default function WinChance({ gymId }: { gymId: string }) {
  const account = useAccount()
  const nameOf = useSpeciesNames()
  const [state, setState] = useState<State>({ status: 'idle' })
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null)
  const [searching, setSearching] = useState(false)
  const [applying, setApplying] = useState(false)
  const [message, setMessage] = useState('')
  const [applied, setApplied] = useState(false)
  const [advising, setAdvising] = useState(false)
  // bumped when the saved team or its moves change elsewhere, so advice made for the old ones is dropped
  const [savedVersion, setSavedVersion] = useState(0)
  const ctl = useRef<AbortController | null>(null)
  useEffect(() => {
    ctl.current?.abort()
    setState({ status: 'idle' }); setSuggestion(null); setSearching(false); setApplying(false); setMessage(''); setApplied(false); setAdvising(false)
    return () => ctl.current?.abort()
  }, [gymId, account.user?.id])
  const begin = () => { ctl.current?.abort(); const mine = new AbortController(); ctl.current = mine; return mine }
  const transport = async (wc: any, args: any) => wc.estimateWinChance({ ...args, createWorker, workers: wc.workerCount(navigator.hardwareConcurrency) })
  const run = async (selected?: any[]) => {
    const mine = begin()
    setState({ status: 'running' }); setMessage('')
    try {
      const result = await withDeadline((async (): Promise<State> => {
        const [{ loadPlayerTeam }, wc, { loadSavedRoles }] = await Promise.all([import('pages/BattlePage/loadTeam.mjs'), import('pages/BattlePage/advisor/winChance.mjs'), import('pages/BattlePage/advisor/movesetClient.mjs')])
        const [team, roles] = await Promise.all([selected ?? loadPlayerTeam(), loadSavedRoles()])
        if (mine.signal.aborted) throw Error('aborted')
        const reason = wc.winChanceEligibility(team)
        if (reason) return { status: 'unavailable', reason }
        const summary = await transport(wc, { jobs: wc.winChanceJobs({ gymId, team, roles, ...(selected ? { domain: 'owned-team-confirm-v1' } : {}) }), signal: mine.signal })
        const savedRoles = team.some((c: any) => roles[c.uid]?.primary)
        return { status: 'done', summary, savedRoles, evidence: wc.winChanceEvidence(team) ?? (savedRoles ? 'roles' : null), teamLabel: selected ? 'đội đề xuất chưa áp dụng' : 'đội hình hiện tại' }
      })(), DEADLINE_MS)
      if (!mine.signal.aborted) setState(result)
    } catch (e: any) {
      if (!mine.signal.aborted) { setState({ status: 'failed', code: e?.code ?? 'error' }); mine.abort() }
    }
  }
  const search = async () => {
    const mine = begin(); setSearching(true); setSuggestion(null); setApplied(false); setMessage(''); setState({ status: 'idle' })
    try {
      const result = await withDeadline((async () => {
        const [client, searcher, wc, { loadSavedRoles }] = await Promise.all([import('pages/BattlePage/advisor/ownedRosterClient.mjs'), import('pages/BattlePage/advisor/teamSearch.mjs'), import('pages/BattlePage/advisor/winChance.mjs'), import('pages/BattlePage/advisor/movesetClient.mjs')])
        const [roster, roles] = await Promise.all([client.loadPlayerRoster({ signal: mine.signal }), loadSavedRoles()])
        const teams = searcher.candidateTeams({ current: roster.current, pool: roster.pool, slots: roster.slots, gymId, roles })
        const compared = await searcher.searchTeams({ teams, gymId, roles, signal: mine.signal, estimate: (args: any) => transport(wc, args) })
        return { roster, ...compared }
      })(), DEADLINE_MS)
      if (!mine.signal.aborted) setSuggestion(result)
    } catch (e: any) {
      if (!mine.signal.aborted) { setMessage(e?.code === 'deadline' ? 'Quá 30 giây nên đã dừng; chưa có so sánh đầy đủ.' : e?.message ?? 'Không tìm được phương án.'); mine.abort() }
    } finally { if (ctl.current === mine) setSearching(false) }
  }
  const saveTeam = async (signal?: AbortSignal) => {
    if (!suggestion) return
    const { applyPlayerSuggestion } = await import('pages/BattlePage/advisor/ownedRosterClient.mjs')
    await applyPlayerSuggestion(suggestion.roster.snapshot, suggestion.results[suggestion.bestIndex].team.map(c => c.uid), { signal })
    setApplied(true); setSavedVersion((v) => v + 1)
  }
  const apply = async () => {
    const mine = begin(); setApplying(true); setMessage('')
    try {
      await saveTeam(mine.signal)
      if (!mine.signal.aborted) { setMessage('Đã áp dụng đội đề xuất. Bạn có thể ước tính lại đội hiện tại.'); setState({ status: 'idle' }) }
    } catch (e: any) { if (!mine.signal.aborted) setMessage(e?.message ?? 'Không lưu được đội hình.') }
    finally { if (ctl.current === mine) setApplying(false) }
  }
  const workers = async (args: any) => transport(await import('pages/BattlePage/advisor/winChance.mjs'), args)
  const text = winChanceText(state)
  const busy = state.status === 'running' || searching || applying || advising
  const best = suggestion?.results[suggestion.bestIndex]
  const currentIds = new Set<string>(suggestion?.roster.current.map((c: any) => c.uid) ?? [])
  const bestIds = new Set<string>(best?.team.map(c => c.uid) ?? [])
  const changed = best && order(suggestion?.roster.current ?? []) !== order(best.team)
  const label = (c: any) => `${c.name || nameOf(c.species)} · Lv ${c.level}${c.item ? ` · ${c.item}` : ''}`
  return (
    <div className="mp-auto-row" role="group" aria-label="Ước tính tỷ lệ thắng">
      <button type="button" className="mp-auto-pill" onClick={() => run()} disabled={busy} aria-busy={state.status === 'running'}>
        {state.status === 'running' ? 'Đang ước tính…' : 'Ước tính tỷ lệ Auto thắng'}
      </button>
      <button type="button" className="mp-auto-pill" disabled={busy} onClick={search}>{searching ? 'Đang tìm đội thay thế…' : 'Tìm đội thay thế từ Pokémon sở hữu'}</button>
      {text.headline && <strong className="mp-win-chance">{text.headline}</strong>}
      <small className="mp-auto-note" role={text.error ? 'alert' : 'status'} data-err={text.error}>{text.note ?? ''}</small>
      {message && <small role="status">{message}</small>}
      <MoveAdvice key={`saved:${gymId}:${account.user?.id}:${savedVersion}`} gymId={gymId} team={null} label="Gợi ý chiêu cho đội hiện tại" disabled={busy} nameOf={nameOf} estimate={workers}
        onBusy={setAdvising} onApplied={() => { setState({ status: 'idle' }); setSuggestion(null) }} />
      {suggestion && best && <section className="mp-advice" aria-label="Đội hình đề xuất">
        <strong>{changed ? 'Phương án tốt nhất trong các đội đã thử' : 'Chưa tìm thấy phương án tốt hơn đội hiện tại'}</strong>
        <p>Đã tải {suggestion.roster.loadedCount}/{suggestion.roster.ownedCount} Pokémon; thử {suggestion.results.length} đội, 8 trận/đội. {suggestion.roster.truncated ? 'Kho lớn: chỉ xét danh sách rút gọn.' : ''} {suggestion.roster.skipped.length ? `Bỏ qua ${suggestion.roster.skipped.length} Pokémon không tải được.` : ''}</p>
        <p>Mô phỏng tìm kiếm: {best.summary.wins}/8 trận thắng ({best.summary.percent}%; khoảng lấy mẫu {best.summary.low}–{best.summary.high}%). Chỉ tham khảo, chưa kiểm định độ chính xác; không bảo đảm tối ưu hoặc cải thiện thực tế.</p>
        {suggestion.roster.current.length > 0 && <p>Đội hiện tại: {suggestion.results[0].summary.wins}/8 trận thắng.</p>}
        <ol>{best.team.map(c => <li key={c.uid}>{currentIds.has(c.uid) ? 'Giữ / xếp lại: ' : 'Thêm: '}{label(c)}</li>)}</ol>
        {suggestion.roster.current.filter((c: any) => !bestIds.has(c.uid)).map((c: any) => <p key={c.uid}>Bỏ khỏi đội: {label(c)}</p>)}
        {/* once saved it is the current team: the button above reads it fresh, with any new moves */}
        {!applied && <button type="button" className="mp-auto-pill" disabled={busy} onClick={() => run(best.team)}>Kiểm tra đội này bằng 32 trận độc lập</button>}
        {changed && !applied && <button type="button" className="mp-auto-pill" disabled={busy} onClick={apply}>Xác nhận dùng đội đề xuất</button>}
        {changed && <MoveAdvice key={order(best.team)} gymId={gymId} team={applied ? null : best.team} label="Gợi ý chiêu cho đội đề xuất" disabled={busy} nameOf={nameOf} estimate={workers}
          onBusy={setAdvising} beforeApply={applied ? undefined : () => saveTeam()} onApplied={() => { setState({ status: 'idle' }); setSavedVersion((v) => v + 1) }} />}
      </section>}
    </div>
  )
}
