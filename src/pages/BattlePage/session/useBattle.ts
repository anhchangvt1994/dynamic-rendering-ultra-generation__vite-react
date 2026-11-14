import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { beatsFromEvents } from '../fx/choreo.mjs'
import { createAiClient } from './aiClient.mjs'
import { createSession } from './session.mjs'

export type Phase = 'choose' | 'playing' | 'replace' | 'over'
export type Winrate = { p0: number; p1: number; draws: number }
type Snapshot = any

const clone = <T,>(x: T): T => structuredClone(x)

/**
 * Drives one battle for the UI. The engine state is the truth; `beats` is only the replay of the last step.
 * Cutting a replay short (skip, unmount) never changes the state, and a turn can be submitted only once.
 */
export function useBattle(setup: any, seed: number, speciesName: (id: number) => string = (id) => `#${id}`) {
  const session = useMemo(() => createSession(setup, seed), [setup, seed])
  const ai = useRef<ReturnType<typeof createAiClient> | null>(null)
  const alive = useRef(true)
  const [phase, setPhase] = useState<Phase>('choose')
  const [view, setView] = useState<{ before: Snapshot; after: Snapshot }>(() => ({ before: clone(session.state), after: clone(session.state) }))
  const [beats, setBeats] = useState<any[]>([])
  const [turnKey, setTurnKey] = useState(0)
  const [thinking, setThinking] = useState(false)
  const [winrate, setWinrate] = useState<Winrate | null>(null)
  const busy = useRef(false)

  const nameOf = useCallback(
    (uid: string) => {
      for (const side of session.state.sides) {
        const c = side.team.find((m: any) => m.uid === uid)
        if (c) return c.name ?? speciesName(c.species)
      }
      return uid
    },
    [session, speciesName]
  )

  const refreshWinrate = useCallback(() => {
    const client = ai.current
    if (!client || session.result()) return
    const snap = clone(session.state)
    client.winrate(snap, { games: 150, seed: seed + session.turn }).then((w) => {
      if (alive.current && w && snap.turn === session.turn) setWinrate(w)
    })
  }, [session, seed])

  useEffect(() => {
    alive.current = true
    let worker: Worker | null = null
    try {
      worker = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      worker = null // no Worker here: the client then runs the search itself
    }
    ai.current = createAiClient({ worker, deadlineMs: 1200 })
    refreshWinrate()
    return () => {
      alive.current = false
      ai.current?.dispose()
      ai.current = null
    }
  }, [refreshWinrate])

  const play = useCallback(
    (events: any[], before: Snapshot) => {
      setBeats(beatsFromEvents(events, { positions: Object.fromEntries(before.sides.flatMap((s: any) => s.active.map((u: string) => { const c = s.team.find((m: any) => m.uid === u); return [u, { side: c.side, lane: c.pos.lane, col: c.pos.col }] }))), nameOf }))
      setView({ before, after: clone(session.state) })
      setTurnKey((k) => k + 1)
      setPhase('playing')
    },
    [session, nameOf]
  )

  const choose = useCallback(
    async (playerCommands: any[]) => {
      if (busy.current || phase !== 'choose') return
      busy.current = true
      setThinking(true)
      try {
        const turn = session.turn
        const before = clone(session.state)
        const { commands } = await ai.current!.choose(clone(session.state), 1, { evals: 150, budgetMs: 300, seed: seed + turn })
        if (!alive.current) return
        const r = session.submit(turn, playerCommands, commands)
        if (!r.stale) play(r.events, before)
      } finally {
        busy.current = false
        if (alive.current) setThinking(false)
      }
    },
    [session, seed, phase, play]
  )

  const replace = useCallback(
    (uid: string) => {
      if (busy.current || phase !== 'replace') return
      const before = clone(session.state)
      const r = session.submitReplacement(session.turn, uid)
      if (!r.stale) play(r.events, before)
    },
    [session, phase, play]
  )

  /** The replay is over (or was skipped): show what the state says is next. */
  const finishPlayback = useCallback(() => {
    if (phase !== 'playing') return
    setView((v) => ({ before: v.after, after: v.after }))
    setPhase(session.result() ? 'over' : session.phase === 'replace' ? 'replace' : 'choose')
    refreshWinrate()
  }, [phase, session, refreshWinrate])

  return { session, state: view.after as Snapshot, before: view.before as Snapshot, phase, beats, turnKey, thinking, winrate, choose, replace, finishPlayback, pending: phase === 'replace' ? session.pending() : [] }
}
