import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { beatsFromEvents } from '../fx/choreo.mjs'
import { createPlayer } from '../fx/player.mjs'
import { aiLevel, scaleLevel } from '../ai/levels.mjs'
import { decideAutoCommands } from '../engine/auto.mjs'
import { createAiClient } from './aiClient.mjs'
import { createSession } from './session.mjs'
import { enemyChooseOpts } from './livePolicy.mjs'
import { applyBeatToSnapshot, snapshotOf } from './playback.mjs'
import { appendLog, emergencyMoveEntry, logEntries } from '../ui/logModel.mjs'
import { fetchBattleLearnset } from '../learnsetLoader.mjs'

export type Phase = 'choose' | 'playing' | 'replace' | 'over'
export type Winrate = { p0: number; p1: number; draws: number }
type Snapshot = any

const clone = <T,>(x: T): T => structuredClone(x)

/** Engine state is authoritative. `display` advances beat-by-beat and snaps to the final state on skip. */
export function useBattle(setup: any, seed: number, speciesName: (id: number) => string = (id) => `#${id}`, opts: { timeScale?: 1 | 2 | 4; auto?: boolean } = {}) {
  const timeScaleRef = useRef<number>(opts.timeScale ?? 1)
  // while Auto plays, nobody reads the win-rate bar between turns: skip its 150-game estimate so the next turn starts sooner
  const autoRef = useRef<boolean>(opts.auto ?? false)
  autoRef.current = opts.auto ?? false
  const session = useMemo(() => createSession(setup, seed), [setup, seed])
  const level = useMemo(() => aiLevel(setup?.ai), [setup])
  const ai = useRef<ReturnType<typeof createAiClient> | null>(null)
  const alive = useRef(true)
  const [phase, setPhase] = useState<Phase>('choose')
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const [view, setView] = useState<{ before: Snapshot; after: Snapshot; display: Snapshot }>(() => {
    const state = clone(session.state)
    return { before: state, after: state, display: snapshotOf(state) }
  })
  const latest = useRef(view)
  latest.current = view
  const [beats, setBeats] = useState<any[]>([])
  const [turnKey, setTurnKey] = useState(0)
  const [thinking, setThinking] = useState(false)
  const [winrate, setWinrate] = useState<Winrate | null>(null)
  const [learnsets, setLearnsets] = useState<Record<number, any[]>>(() => {
    const out: Record<number, any[]> = {}
    for (const c of setup?.sides?.[0]?.team ?? []) {
      if (c?.species && Array.isArray(c.build?.battleLearnset)) out[c.species] = c.build.battleLearnset
    }
    return out
  })
  const [learnsetState, setLearnsetState] = useState<Record<number, 'idle' | 'loading' | 'error'>>({})
  const learnsetReq = useRef(new Set<number>())
  const busy = useRef(false)
  const player = useRef<ReturnType<typeof createPlayer> | null>(null)
  // the battle log only grows with actions that have finished playing, so opening it mid-turn spoils nothing
  const [log, setLog] = useState<any[]>([])
  const queued = useRef<any[]>([])
  const release = useCallback((upTo: number) => {
    const ready = queued.current.filter((x) => x.act < upTo)
    if (!ready.length) return
    queued.current = queued.current.filter((x) => x.act >= upTo)
    setLog((l) => appendLog(l, ready))
  }, [])

  const nameOf = useCallback((uid: string) => {
    for (const side of session.state.sides) {
      const c = side.team.find((m: any) => m.uid === uid)
      if (c) return c.name ?? speciesName(c.species)
    }
    return uid
  }, [session, speciesName])

  const refreshWinrate = useCallback(() => {
    const client = ai.current
    if (!client || session.result() || autoRef.current) return
    const snap = clone(session.state)
    client.winrate(snap, { games: 150, seed: seed + session.turn }).then((w) => {
      if (alive.current && w && snap.turn === session.turn) setWinrate(w)
    })
  }, [session, seed])

  useEffect(() => {
    alive.current = true
    let worker: Worker | null = null
    let autoWorker: Worker | null = null
    try {
      worker = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' })
      // Auto's search gets its own thread: it no longer waits behind the opponent's search and the win-rate estimate
      try { autoWorker = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' }) } catch { autoWorker = null }
    } catch { worker = null }
    ai.current = createAiClient({ worker, autoWorker, deadlineMs: level.deadlineMs })
    refreshWinrate()
    return () => { alive.current = false; ai.current?.dispose(); ai.current = null }
  }, [refreshWinrate, level])
  // Auto switched off: bring the win-rate bar up to date again
  useEffect(() => { if (!opts.auto && phaseRef.current === 'choose') refreshWinrate() }, [opts.auto, refreshWinrate])

  const play = useCallback((events: any[], before: Snapshot) => {
    const positions = Object.fromEntries(before.sides.flatMap((s: any) => s.active.map((u: string) => {
      const c = s.team.find((m: any) => m.uid === u)
      return [u, { side: c.side, lane: c.pos.lane, col: c.pos.col }]
    })))
    const timeline = beatsFromEvents(events, { positions, nameOf })
    release(Infinity)
    const sideOf = (uid: string) => session.state.sides.findIndex((s: any) => s.team.some((m: any) => m.uid === uid))
    queued.current = logEntries(events, { nameOf, sideOf, turn: session.turn })
    player.current?.skip()
    player.current = createPlayer(timeline, {
      reduced: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
      timeScale: timeScaleRef.current,
    })
    const next = { before, after: clone(session.state), display: snapshotOf(before) }
    latest.current = next
    setView(next)
    setBeats(timeline)
    setTurnKey((k) => k + 1)
    setPhase('playing')
  }, [session, nameOf, release])

  // The AI never sees the player's orders (turns are simultaneous), so its answer is worked out while the player
  // is still choosing; confirming then starts the turn at once instead of waiting for the search.
  const pending = useRef<{ key: string; answer: Promise<any> } | null>(null)
  const aiFor = useCallback((turn: number, rev: number = session.revision) => {
    // a replacement or emergency move change alters the field without a new turn: the key follows both
    const key = `${turn}:${rev}:${session.state.sides.map((s: any) => s.active.join(',')).join('|')}`
    if (pending.current?.key !== key) {
      pending.current = {
        key,
        answer: ai.current!.choose(clone(session.state), 1, enemyChooseOpts({
          level: scaleLevel(level, timeScaleRef.current),
          lastSwitched: session.enemyLastSwitched(),
          tacticalRoles: session.state.tacticalRoles,
          seed,
          turn,
        })),
      }
    }
    return pending.current.answer
  }, [session, seed, level])
  useEffect(() => {
    const nextRate = opts.timeScale ?? 1
    timeScaleRef.current = nextRate
    player.current?.setTimeScale?.(nextRate)
  }, [opts.timeScale])

  useEffect(() => {
    if (phase === 'choose' && ai.current && !session.result()) void aiFor(session.turn, session.revision)
  }, [phase, aiFor, session, view.after])

  const choose = useCallback(async (playerCommands: any[]) => {
    if (busy.current || phase !== 'choose') return
    busy.current = true
    setThinking(true)
    try {
      const turn = session.turn
      const rev = session.revision
      const before = clone(session.state)
      let { commands } = await aiFor(turn, rev)
      if (!alive.current) return
      if (session.revision !== rev) {
        ;({ commands } = await aiFor(turn, session.revision))
        if (!alive.current) return
      }
      const result = session.submit(turn, playerCommands, commands)
      if (!result.stale) play(result.events, before)
    } finally {
      busy.current = false
      if (alive.current) setThinking(false)
    }
  }, [session, phase, play, aiFor])

  const retryLearnset = useCallback(async (species: number) => {
    if (!species || learnsetReq.current.has(species)) return null
    learnsetReq.current.add(species)
    setLearnsetState((s) => ({ ...s, [species]: 'loading' }))
    try {
      const rows = await fetchBattleLearnset(species)
      if (!alive.current) return rows
      setLearnsets((m) => ({ ...m, [species]: rows }))
      setLearnsetState((s) => ({ ...s, [species]: 'idle' }))
      return rows
    } catch {
      if (alive.current) setLearnsetState((s) => ({ ...s, [species]: 'error' }))
      return null
    } finally {
      learnsetReq.current.delete(species)
    }
  }, [])

  const replaceMove = useCallback((uid: string, slot: number, moveId: string) => {
    if (busy.current || phase !== 'choose') throw Object.assign(new Error('Chưa thể đổi chiêu lúc này.'), { code: 'bad_emergency_move' })
    const c = session.state.sides[0]?.team.find((m: any) => m.uid === uid)
    const rows = c ? (learnsets[c.species] ?? c.build?.battleLearnset ?? null) : null
    const change = session.replaceMove(uid, slot, moveId, rows)
    const snap = clone(session.state)
    const next = { before: snap, after: snap, display: snapshotOf(snap) }
    latest.current = next
    setView(next)
    setLog((l) => appendLog(l, [emergencyMoveEntry({ turn: session.turn, uid, nameOf, from: change.from, to: change.to })]))
    if (ai.current && !session.result()) void aiFor(session.turn, session.revision)
    refreshWinrate()
    return change
  }, [session, phase, learnsets, nameOf, aiFor, refreshWinrate])

  const chooseAuto = useCallback(async (config: any, ctx: any = {}) => {
    if (busy.current || phaseRef.current !== 'choose' || session.result()) return null
    const turn = session.turn
    const rev = session.revision
    const snap = clone(session.state)
    const res = ai.current
      ? await ai.current.chooseAuto(snap, config, ctx)
      : { ...decideAutoCommands(snap, config, ctx), source: 'local' }
    if (!res || !alive.current || busy.current || phaseRef.current !== 'choose' || session.turn !== turn || session.revision !== rev || session.result()) {
      return null
    }
    return res
  }, [session])

  const setRoles = useCallback((cfg: any) => {
    session.setRoles?.(cfg)
    if (phaseRef.current === 'choose') {
      const snap = clone(session.state)
      const next = { before: snap, after: snap, display: snapshotOf(snap) }
      latest.current = next
      setView(next)
      if (ai.current && !session.result()) void aiFor(session.turn, session.revision)
      refreshWinrate()
    }
  }, [session, aiFor, refreshWinrate])

  /** `picks`: one uid (or `{ uid, pos }`) per empty slot of the player's side, in slot order. */
  const replace = useCallback((picks: string | (string | { uid: string; pos?: { lane: number; col: number } })[]) => {
    if (busy.current || phase !== 'replace') return
    const before = clone(session.state)
    const result = session.submitReplacement(session.turn, picks)
    if (!result.stale) play(result.events, before)
  }, [session, phase, play])

  const advancePlayback = useCallback((dt: number) => {
    const activePlayer = player.current
    if (!activePlayer || phase !== 'playing') return { started: [], done: true }
    const started = activePlayer.update(dt)
    // an action is in the log once the next one starts (or the turn is over)
    const acting = started.reduce((m: number, b: any) => Math.max(m, b.act ?? -1), -1)
    if (acting >= 0) release(acting)
    if (activePlayer.done()) release(Infinity)
    if (started.length) {
      const display = started.reduce(applyBeatToSnapshot, latest.current.display)
      const next = { ...latest.current, display }
      latest.current = next
      setView(next)
    }
    return { started, done: activePlayer.done() }
  }, [phase, release])

  const clock = useCallback(() => player.current?.time() ?? 0, [])

  const finishPlayback = useCallback(() => {
    if (phase !== 'playing') return
    player.current?.skip()
    release(Infinity)
    const next = { before: latest.current.after, after: latest.current.after, display: snapshotOf(latest.current.after) }
    latest.current = next
    setView(next)
    setPhase(session.result() ? 'over' : session.phase === 'replace' ? 'replace' : 'choose')
    refreshWinrate()
  }, [phase, session, refreshWinrate, release])

  const skipPlayback = useCallback(() => {
    if (phase !== 'playing') return
    finishPlayback()
  }, [phase, finishPlayback])

  return {
    session,
    revision: session.revision,
    state: view.after as Snapshot,
    before: view.before as Snapshot,
    display: view.display as Snapshot,
    phase,
    beats,
    turnKey,
    thinking,
    winrate,
    learnsets,
    learnsetState,
    retryLearnset,
    replaceMove,
    setRoles,
    chooseAuto,
    choose,
    replace,
    advancePlayback,
    /** seconds into the turn on the player's clock (it holds still during a hit-stop) */
    clock,
    skipPlayback,
    finishPlayback,
    pending: phase === 'replace' ? session.pending() : [],
    /** battle log entries (see ui/logModel.mjs), only for actions already played */
    log,
  }
}
