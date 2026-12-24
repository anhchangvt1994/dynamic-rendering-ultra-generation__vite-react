import { useEffect, useRef, useState } from 'react'
import { winChanceText } from './winChanceText.mjs'

type State =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'done'; summary: { samples: number; wins: number; timeouts: number; probability: number; percent: number } }
  | { status: 'unavailable'; reason: string }
  | { status: 'failed'; code: string }

const createWorker = () => new Worker(new URL('../../BattlePage/advisor/winChance.worker.ts', import.meta.url), { type: 'module' })

/**
 * Explicit, on-request estimate on a Gym card: the battle code and the player's team load only when pressed,
 * the draws run in Workers, and anything slower than 30 seconds is stopped without a number.
 */
export default function WinChance({ gymId }: { gymId: string }) {
  const [state, setState] = useState<State>({ status: 'idle' })
  const ctl = useRef<AbortController | null>(null)
  useEffect(() => {
    setState({ status: 'idle' })
    return () => ctl.current?.abort()
  }, [gymId])
  const run = async () => {
    if (state.status === 'running') return
    ctl.current?.abort()
    const mine = new AbortController()
    ctl.current = mine
    setState({ status: 'running' })
    try {
      const [{ loadPlayerTeam }, wc] = await Promise.all([import('pages/BattlePage/loadTeam.mjs'), import('pages/BattlePage/advisor/winChance.mjs')])
      const team = await loadPlayerTeam()
      if (mine.signal.aborted) return
      const reason = wc.winChanceEligibility(team)
      if (reason) return setState({ status: 'unavailable', reason })
      const summary = await wc.estimateWinChance({ jobs: wc.winChanceJobs({ gymId, team }), createWorker, signal: mine.signal })
      if (!mine.signal.aborted) setState({ status: 'done', summary })
    } catch (e: any) {
      if (!mine.signal.aborted) setState({ status: 'failed', code: e?.code ?? 'error' })
    }
  }
  const text = winChanceText(state)
  const running = state.status === 'running'
  return (
    <div className="mp-auto-row" role="group" aria-label="Ước tính tỷ lệ thắng">
      <button type="button" className="mp-auto-pill" onClick={run} disabled={running} aria-busy={running}>
        {running ? 'Đang ước tính…' : state.status === 'done' ? 'Ước tính lại' : 'Ước tính tỷ lệ Auto thắng'}
      </button>
      {text.headline && <strong className="mp-win-chance">{text.headline}</strong>}
      <small className="mp-auto-note" role={text.error ? 'alert' : 'status'} data-err={text.error}>{text.note ?? ''}</small>
    </div>
  )
}
