import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAccount } from 'app/supabase/account'
import { getSupabase } from 'app/supabase/client'
import { useNavigate } from 'react-router'
import { useSpeciesNames } from 'pages/MiniGamePage/useSpeciesNames'
import { BattleStyle } from '../styles'
import { initiative } from '../engine/preview.mjs'
import { legalCommands } from '../engine/turn.mjs'
import { decideAutoReplacement } from '../engine/auto.mjs'
import { stepCost } from '../engine/mobility.mjs'
import { useBattle } from '../session/useBattle'
import { planEmergencyAuto } from '../session/emergencyAuto.mjs'
import { emergencyOptions } from '../engine/emergencyMove.mjs'
import { displayModelOf, snapshotOf } from '../session/playback.mjs'
import { ARENAS } from '../arena/arenas.mjs'
import { cellsOf } from './fieldView.mjs'
import { commandsForPlayer, isSelfMove, nextPath, nextToOrder, pickPathMove } from './commands.mjs'
import { pathTo } from './fieldView.mjs'
import { cellPreviews } from './cellPreview.mjs'
import { cellAfterPath } from '../engine/grid.mjs'
import { AUTO_SPEEDS } from '../auto/schema.mjs'
import { loadAutoConfig, readCachedAutoConfig } from '../auto/store.mjs'
import { createAutoRemember } from '../auto/remember.mjs'
import AutoSetupModal from './AutoSetupModal'
import CellDetail from './CellDetail'
import MovePad from './MovePad'
import BattleLog from './BattleLog'
import { maxCells } from '../engine/mobility.mjs'
import Roster from './Roster'
import { benchView } from './benchView.mjs'
import { postSwapChoice } from './emergencyPickerModel.mjs'
import Field from './Field'
import BattlePopup from './BattlePopup'
import MoveBanner from './MoveBanner'
import { bannersOf } from '../fx/timeline.mjs'
import { persistentState, transitions } from '../fx/persistent.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { mapReturnUrl } from '../route.mjs'
import ResultCard from './ResultCard'

type Choice = { path: string[]; move: string | null; target: string | null; switch?: string | null; ok?: boolean }
type Speed = 1 | 2 | 4

/** The battle screen: two fields, side-by-side active teams, a move deck and a playback view. */
export default function GameSheet({ encounter, seed, initialAuto = {}, onResult }: {
  encounter: any
  seed: number
  initialAuto?: { enabled?: boolean; speed?: Speed }
  onResult?: (over: { winner: 0 | 1 | 'draw'; turns: number; stalemate?: boolean }) => Promise<any> | void
}) {
  const navigate = useNavigate()
  const account = useAccount()
  const speciesName = useSpeciesNames()
  const [autoConfig, setAutoConfig] = useState(() => encounter?.autoConfig ?? readCachedAutoConfig())
  const [autoOn, setAutoOn] = useState<boolean>(() => initialAuto.enabled ?? readCachedAutoConfig().enabled)
  const [speed, setSpeed] = useState<Speed>(() => (initialAuto.speed ?? readCachedAutoConfig().speed ?? 1) as Speed)
  const [autoModalOpen, setAutoModalOpen] = useState(false)
  const [autoSaving, setAutoSaving] = useState(false)
  const [autoMsg, setAutoMsg] = useState<string | null>(null)
  const [autoErr, setAutoErr] = useState<string | null>(null)
  const [autoNotice, setAutoNotice] = useState<string | null>(null)
  const userTouchedAuto = useRef(initialAuto.enabled != null)
  const userTouchedSpeed = useRef(initialAuto.speed != null)
  const lastSwitchedRef = useRef<Record<number, number>>({})
  const b = useBattle(encounter, seed, (id) => speciesName(id), { timeScale: speed, auto: autoOn })
  const [selectedUid, setSelectedUid] = useState<string | null>(null)
  const [popup, setPopup] = useState(false)
  const [commands, setCommands] = useState<Record<string, Choice>>({})
  const [anims, setAnims] = useState<Record<string, 'cast' | 'hit' | 'dodge' | 'faint'>>({})
  const [stepMotion, setStepMotion] = useState<Record<string, { dx: number; dy: number; active: boolean }>>({})
  const [floaters, setFloaters] = useState<any[]>([])
  const [skipping, setSkipping] = useState(false)
  const [reduced, setReduced] = useState(false)
  const [stacked, setStacked] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const arena = ARENAS[encounter.arena] ?? ARENAS.grass
  const view = b.phase === 'playing' ? b.before : b.state
  const display = useMemo(() => displayModelOf(b.phase === 'playing' ? b.display : snapshotOf(b.state)), [b.phase, b.display, b.state])
  const all = [0, 1].flatMap((side) => view.sides[side].team)
  const player = (view.sides[0].active as string[]).map((uid) => all.find((c: any) => c.uid === uid)).filter((c: any) => c && !display.fainted[c.uid]) as any[]
  const foe = (view.sides[1].active as string[]).map((uid) => all.find((c: any) => c.uid === uid)).filter((c: any) => c && !display.fainted[c.uid]) as any[]
  const selected = player.some((c) => c.uid === selectedUid) ? selectedUid : player[0]?.uid ?? null
  const unit = player.find((c) => c.uid === selected) ?? player[0]
  const choice: Choice = selected ? commands[selected] ?? { path: [], move: unit?.moves[0]?.id ?? null, target: foe[0]?.uid ?? null } : { path: [], move: null, target: null }
  const legal = selected ? legalCommands(view, selected) : { moves: ['stay'], paths: [] as string[][], uses: [], stepUses: [], stepUsesFor: (_p: string[]) => [] as any[], switches: [] as string[] }
  const [logOpen, setLogOpen] = useState(false)
  const [logFilter, setLogFilter] = useState<'all' | 'mine' | 'foe'>('all')
  const [logSeen, setLogSeen] = useState(0)
  const unread = Math.max(0, b.log.length - logSeen)
  const logLen = useRef(0)
  logLen.current = b.log.length
  const closeLog = useCallback(() => { setLogOpen(false); setLogSeen(logLen.current) }, [])
  const cells = useMemo(() => cellsOf(view, 0, { selected, positions: display.combatants }), [view, display, selected])
  // numbers for every cell the ordered Pokémon can end on, recomputed only when the Pokémon, move or target changes
  const previews = useMemo(() => (popup && selected && b.phase === 'choose' ? cellPreviews(view, selected, { move: choice.move, target: choice.target }) : null), [popup, selected, b.phase, view, choice.move, choice.target])
  const pickedKey = unit && popup ? (() => { const e = cellAfterPath(unit.pos, choice.path ?? []); return `${e.lane}:${e.col}` })() : null
  const selectedPriority = useMemo(() => Object.fromEntries(Object.entries(commands).filter(([, c]) => c.move).map(([uid, c]) => [uid, c.move])), [commands])
  const first: { order: string[]; reasons: Record<string, string> } = useMemo(() => initiative(view, selectedPriority) as { order: string[]; reasons: Record<string, string> }, [view, selectedPriority])
  const ready = b.phase === 'choose' && !b.thinking
  // several of your Pokémon can fall in one turn: each empty slot is asked in turn, then all picks go at once
  const [picked, setPicked] = useState<string[]>([])
  const pending: any = b.pending[picked.length] ?? b.pending[0]
  const pickReplacement = (uid: string) => {
    const next = [...picked, uid]
    if (next.length >= b.pending.length) { setPicked([]); b.replace(next) } else setPicked(next)
  }
  useEffect(() => { if (b.phase !== 'replace') setPicked([]) }, [b.phase])
  const enemyTeam = view.sides[1].team as any[]
  const userTeam = view.sides[0].team as any[]
  const nameOf = useCallback((id: number, c: any) => c?.name ?? speciesName(id), [speciesName])
  const unitName = useCallback((uid: string | null) => { const c = uid ? view.sides.flatMap((s: any) => s.team).find((x: any) => x.uid === uid) : null; return c ? nameOf(c.species, c) : '' }, [view, nameOf])
  const taken = new Set(Object.entries(commands).filter(([uid, c]) => uid !== selected && c.switch).map(([, c]) => c.switch))
  const bench = unit ? benchView(view, unit, legal.switches ?? [], taken) : { members: [], reason: null }
  const reserves = bench.members.map((m: any) => ({ uid: m.uid, species: m.species, name: nameOf(m.species, m), level: m.level, hpPct: Math.max(0, (100 * m.hp) / m.maxHp), reason: m.reason }))
  const unitLearnset = unit ? (b.learnsets[unit.species] ?? unit.build?.battleLearnset ?? null) : null
  const unitLearnStatus = unit ? (b.learnsetState[unit.species] ?? 'idle') : 'idle'
  const emergencyOpts = useMemo(
    () => (unit && unit.side === 0 ? emergencyOptions(view, unit.uid, unitLearnset) : { eligible: false, reason: null, candidates: [] }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view, b.revision, unit?.uid, unit?.side, unitLearnset]
  )
  const emergencyRecord = unit ? (view.emergencyMoves?.[unit.uid] ?? null) : null
  useEffect(() => {
    if (!popup || !unit || unit.side !== 0 || b.phase !== 'choose') return
    if (emergencyOpts.eligible && unitLearnset === null && unitLearnStatus === 'idle') {
      void b.retryLearnset(unit.species)
    }
  }, [popup, unit, b.phase, emergencyOpts.eligible, unitLearnset, unitLearnStatus, b.retryLearnset])
  const goBack = () => navigate(mapReturnUrl(`${window.location.pathname}${window.location.search}`))
  const teamRef = useRef(all)
  teamRef.current = all
  const banners = useMemo(() => bannersOf(b.beats, (uid: string) => { const c = teamRef.current.find((x: any) => x.uid === uid); return c ? nameOf(c.species, c) : uid }, (id: string) => (MOVES as any)[id]?.name ?? (id === 'struggle' ? 'Struggle' : id), (uid: string) => teamRef.current.find((x: any) => x.uid === uid)?.species ?? 0), [b.beats, nameOf])

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(media.matches)
    update()
    media.addEventListener?.('change', update)
    const narrow = window.matchMedia('(max-width: 899px)')
    const onNarrow = () => setStacked(narrow.matches)
    onNarrow()
    narrow.addEventListener?.('change', onNarrow)
    return () => {
      media.removeEventListener?.('change', update)
      narrow.removeEventListener?.('change', onNarrow)
    }
  }, [])

  // Advance the deterministic timeline using requestAnimationFrame; hit-stop is already part of the player clock.
  useEffect(() => {
    if (b.phase !== 'playing') return
    let raf = 0
    let last = performance.now()
    const turn = b.turnKey
    const tick = (now: number) => {
      if (turn !== b.turnKey) return
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      const { started, done } = b.advancePlayback(dt)
      for (const beat of started) {
        if (beat.kind === 'step' && beat.uid) {
          const from = locate({ side: beat.side, ...beat.from })
          const to = locate({ side: beat.side, ...beat.to })
          const root = rootRef.current?.getBoundingClientRect()
          if (from && to && root) {
            const motion = { dx: (from.x - to.x) * root.width, dy: (from.y - to.y) * root.height, active: true }
            setStepMotion((s) => ({ ...s, [beat.uid]: motion }))
            requestAnimationFrame(() => requestAnimationFrame(() => setStepMotion((s) => ({ ...s, [beat.uid]: { ...motion, active: false } }))))
          }
        }
        if (beat.kind === 'cast' && beat.uid) setAnims((s) => ({ ...s, [beat.uid]: 'cast' }))
        if (beat.kind === 'miss' && beat.reason === 'dodged' && beat.uid) setAnims((s) => ({ ...s, [beat.uid]: 'dodge' }))
        if (beat.kind === 'impact' && beat.target) {
          setAnims((s) => ({ ...s, [beat.target]: 'hit' }))
          const target = rootRef.current?.querySelector(`[data-unit="${CSS.escape(beat.target)}"]`)
          const a = target?.getBoundingClientRect()
          const r = rootRef.current?.getBoundingClientRect()
          if (a && r && beat.hp?.delta) setFloaters((xs) => [...xs, { id: `${turn}-${beat.target}-${xs.length}`, x: a.left - r.left + a.width / 2, y: a.top - r.top + a.height / 3, amount: Math.abs(beat.hp.delta), crit: beat.crit, heal: beat.hp.delta > 0 }])
        }
        if (beat.kind === 'faint' && beat.uid) setAnims((s) => ({ ...s, [beat.uid]: 'faint' }))
        if (beat.kind === 'heal' && beat.uid && beat.hp?.delta > 0) {
          const target = rootRef.current?.querySelector(`[data-unit="${CSS.escape(beat.uid)}"]`)
          const a = target?.getBoundingClientRect()
          const r = rootRef.current?.getBoundingClientRect()
          if (a && r) setFloaters((xs) => [...xs, { id: `${turn}-heal-${beat.uid}-${xs.length}`, x: a.left - r.left + a.width / 2, y: a.top - r.top + a.height / 3, amount: beat.hp.delta, crit: false, heal: true }])
        }
      }
      if (skipping || done) {
        setFloaters([])
        setAnims({})
        setStepMotion({})
        setSkipping(false)
        b.finishPlayback()
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [b.phase, b.turnKey, b.advancePlayback, b.finishPlayback, b, skipping])

  // the chosen move is kept; a path it cannot pay for is refused instead of quietly swapping the move
  const choosePath = (path: string[]) => {
    if (!selected) return
    const pick = pickPathMove(choice.move, legal.uses, path.length ? legal.stepUsesFor(path) : legal.uses)
    if (!pick) return
    patch(selected, pick.move === choice.move ? { path } : { path, move: pick.move, target: pick.target ?? choice.target })
  }
  const chooseDir = (dir: string) => {
    if (!selected || !unit) return
    choosePath(nextPath(choice.path, dir, maxCells(view, unit)))
  }
  const submit = (orders: Record<string, Choice> = commands) => {
    if (!unit || b.phase !== 'choose' || b.thinking) return
    const legalSteps = Object.fromEntries(player.map((c: any) => { const l = legalCommands(view, c.uid); return [c.uid, [...l.moves, ...l.paths.filter((p: string[]) => p.length === 2)]] }))
    const legalSwitches = Object.fromEntries(player.map((c: any) => [c.uid, legalCommands(view, c.uid).switches ?? []]))
    const stepCosts = Object.fromEntries(player.map((c: any) => [c.uid, stepCost(view, c)]))
    const playerCommands = commandsForPlayer(player, foe, orders, legalSteps, legalSwitches, stepCosts).map((command: any) => {
      if (command.switch || !command.use) return { uid: command.uid, move: command.move, ...(command.switch ? { switch: command.switch } : {}) }
      const legal = legalCommands(view, command.uid)
      const walk = Array.isArray(command.move) ? command.move : command.move === 'stay' ? [] : [command.move]
      const options = walk.length ? legal.stepUsesFor(walk) : legal.uses
      const use = options.find((m: any) => m.move === command.use.move && (m.target ?? null) === (command.use.target ?? null)) ?? options.find((m: any) => m.move === command.use.move) ?? options[0]
      return { uid: command.uid, move: command.move, ...(use ? { use } : {}) }
    })
    setSkipping(false)
    void b.choose(playerCommands)
  }
  // the result is final: reported once, no rematch
  const reported = useRef(false)
  const over = b.phase === 'over' ? b.state.over : null
  const [rewards, setRewards] = useState<{ state: 'waiting' | 'ready' | 'failed'; data?: any } | null>(null)
  const report = useCallback(() => {
    if (!over) return
    const pending = onResult?.(over)
    if (!pending) return
    setRewards({ state: 'waiting' })
    pending.then((data) => setRewards(data ? { state: 'ready', data } : { state: 'failed' }), () => setRewards({ state: 'failed' }))
  }, [over, onResult])
  useEffect(() => {
    if (!over || reported.current) return
    reported.current = true
    report()
  }, [over, report])
  useEffect(() => {
    setCommands({})
    setPopup(false)
  }, [b.turnKey])
  useEffect(() => {
    setCommands((prev) => {
      let changed = false
      const next: Record<string, Choice> = {}
      for (const [uid, c] of Object.entries(prev)) {
        const mon = b.state.sides[0]?.team.find((m: any) => m.uid === uid)
        if (mon && c.move && !mon.moves.some((m: any) => m.id === c.move)) {
          changed = true
          next[uid] = { path: [], move: mon.moves[0]?.id ?? null, target: null }
        } else next[uid] = c
      }
      return changed ? next : prev
    })
  }, [b.revision, b.state.sides])
  // Sync live tactical roles on the battle session whenever Auto config updates
  const appliedAutoCfgRef = useRef(autoConfig)
  useEffect(() => {
    if (appliedAutoCfgRef.current === autoConfig) return
    appliedAutoCfgRef.current = autoConfig
    b.setRoles(autoConfig)
  }, [b, autoConfig])
  // Hydrate account Auto Battle defaults once signed in without overwriting explicit URL/user choices.
  useEffect(() => {
    if (account.status !== 'signed-in') return
    let live = true
    const loaded = getSupabase().then((supabase) => loadAutoConfig({ supabase }))
    void rememberRef.current!.hydrate(loaded).then((cfg) => {
      if (!live) return
      setAutoConfig(cfg)
      if (!userTouchedAuto.current) setAutoOn(cfg.enabled)
      if (!userTouchedSpeed.current) setSpeed(cfg.speed as Speed)
    }).catch(() => {})
    return () => { live = false }
  }, [account.status])
  // Stop Auto when battle ends and clear transient notice after 2 s.
  useEffect(() => { if (b.phase === 'over' && autoOn) setAutoOn(false) }, [b.phase, autoOn])
  useEffect(() => {
    if (!autoNotice) return
    const id = window.setTimeout(() => setAutoNotice(null), 2000)
    return () => window.clearTimeout(id)
  }, [autoNotice])
  // Auto learnset recovery: retry missing species reference data in the background without blocking turns.
  const autoRetried = useRef(new Set<number>())
  useEffect(() => {
    if (!autoOn || b.phase !== 'choose' || b.state.over) return
    for (const uid of b.state.sides[0]?.active ?? []) {
      const c = b.state.sides[0]?.team.find((m: any) => m.uid === uid)
      if (!c || autoRetried.current.has(c.species)) continue
      const rows = b.learnsets[c.species] ?? c.build?.battleLearnset ?? null
      if (rows !== null) continue
      const opts = emergencyOptions(b.state, c.uid, null)
      if (opts.eligible && b.learnsetState[c.species] !== 'loading') {
        autoRetried.current.add(c.species)
        void b.retryLearnset(c.species)
      }
    }
  }, [autoOn, b.phase, b.state, b.learnsets, b.learnsetState, b.retryLearnset])
  // Auto turn runner: computes tactical search off-thread in Worker after a speed-scaled pause; cancels on any state/manual change.
  useEffect(() => {
    if (!autoOn || autoModalOpen || popup || b.phase !== 'choose' || b.thinking || b.state.over) return
    let cancelled = false
    const delay = reduced ? 200 : speed === 4 ? 60 : speed === 2 ? 160 : 320
    const id = window.setTimeout(() => {
      void (async () => {
        if (cancelled) return
        const overrides = new Map(Object.entries(b.learnsets).map(([k, v]) => [Number(k), v]))
        for (const swap of planEmergencyAuto(b.session.state, overrides)) {
          try { b.replaceMove(swap.uid, swap.slot, swap.moveId) } catch { /* deferred/invalid */ }
        }
        if (cancelled) return
        const turnAtDispatch = b.session.turn
        const activeIdsAtDispatch = [...(b.session.state.sides[0]?.active ?? [])]
        const res = await b.chooseAuto(autoConfig, { lastSwitched: lastSwitchedRef.current })
        if (cancelled || !res?.commands || b.thinking) return
        setSkipping(false)
        void b.choose(res.commands)
        for (const cmd of res.commands) {
          if ('switch' in cmd && cmd.switch) {
            const activeSlot = activeIdsAtDispatch.indexOf(cmd.uid)
            // stepMut increments state.turn by 1 during this turn, so next turn sees state.turn === turnAtDispatch + 1
            if (activeSlot >= 0) lastSwitchedRef.current[activeSlot] = turnAtDispatch + 1
          }
        }
      })()
    }, delay)
    return () => {
      cancelled = true
      window.clearTimeout(id)
    }
  }, [autoOn, autoModalOpen, popup, b.phase, b.thinking, b.state, b.session, b.learnsets, b.replaceMove, b.chooseAuto, autoConfig, speed, reduced, b.choose])
  // Auto replacement runner: picks fainted replacements after a brief beat so the player sees the KO.
  useEffect(() => {
    if (!autoOn || autoModalOpen || b.phase !== 'replace' || !b.pending.length) return
    const delay = reduced ? 160 : Math.max(80, Math.round(350 / speed))
    const id = window.setTimeout(() => {
      const picks = decideAutoReplacement(b.state, b.pending, autoConfig)
      if (picks.length) b.replace(picks)
    }, delay)
    return () => window.clearTimeout(id)
  }, [autoOn, autoModalOpen, b.phase, b.pending, b.state, autoConfig, speed, reduced, b.replace])
  const saveAutoDefault = async (next: any) => {
    setAutoSaving(true); setAutoMsg(null); setAutoErr(null)
    try {
      const res = await rememberRef.current!.save(next)
      setAutoConfig(res.config)
      if (res.savedRemote) setAutoMsg('Đã lưu mặc định tài khoản.')
      else setAutoErr(res.savedLocal ? 'Đã lưu tạm trên máy (chưa đồng bộ tài khoản).' : 'Không lưu được lựa chọn. Thử lại.')
    } catch {
      setAutoErr('Không lưu được lựa chọn. Thử lại.')
    } finally {
      setAutoSaving(false)
    }
  }
  // tapping Auto or the speed also becomes the account default for every later battle (pausing for a manual move does not)
  const rememberRef = useRef<ReturnType<typeof createAutoRemember> | null>(null)
  if (!rememberRef.current) rememberRef.current = createAutoRemember({ getClient: getSupabase }, autoConfig)
  const remember = (prefs: { enabled?: boolean; speed?: number }) => {
    const label = prefs.speed !== undefined ? 'Tốc độ' : 'Bật/tắt Auto'
    void rememberRef.current!.set(prefs).then((res) => {
      setAutoNotice(res.savedRemote ? `${label}: đã nhớ cho các trận sau` : res.savedLocal ? `${label}: chỉ nhớ trên máy này` : `${label}: chưa lưu được, chỉ áp dụng trận này`)
    }).catch(() => setAutoNotice(`${label}: chưa lưu được, chỉ áp dụng trận này`))
  }
  const cycleSpeed = () => {
    userTouchedSpeed.current = true
    const next = AUTO_SPEEDS[(AUTO_SPEEDS.indexOf(speed) + 1) % AUTO_SPEEDS.length] as Speed
    setSpeed(next)
    remember({ speed: next })
  }
  const positions = useMemo(() => positionsOf(display), [display])
  const locate = useCallback((p: any) => {
    const root = rootRef.current
    const el = root?.querySelector(`.bt-cell[data-side="${p.side}"][data-lane="${p.lane}"][data-col="${p.col}"]`)
    if (!root || !el) return null
    const r = root.getBoundingClientRect()
    const c = el.getBoundingClientRect()
    return { x: (c.left + c.width / 2 - r.left) / r.width, y: (c.top + c.height * 0.55 - r.top) / r.height }
  }, [])
  // FX space: pixels inside .bt-field (the element FxStage covers), with the cell size for set-piece scaling
  const locateFx = useCallback((p: any) => {
    const field = rootRef.current?.querySelector('.bt-field') as HTMLElement | null
    if (!field || !p) return null
    const cell = field.querySelector(`.bt-cell[data-side="${p.side}"][data-lane="${p.lane}"][data-col="${p.col}"]`)
    if (!cell) return null
    const k = field.getBoundingClientRect().width / (field.offsetWidth || 1)
    const rb = field.getBoundingClientRect()
    const cb = cell.getBoundingClientRect()
    return { x: (cb.left - rb.left + cb.width / 2) / k, y: (cb.top - rb.top + cb.height / 2) / k, w: cb.width / k, h: cb.height / k }
  }, [])
  const ordered = Object.fromEntries(Object.entries(commands).map(([uid, c]) => [uid, Boolean(c.ok)]))
  const patch = (uid: string, change: Partial<Choice>) => setCommands((s) => ({ ...s, [uid]: { ...(s[uid] ?? { path: [], move: null, target: null }), ...change, ok: false } }))
  const openFor = (uid: string) => {
    if (b.phase !== 'choose') return
    if (autoOn) {
      userTouchedAuto.current = true
      setAutoOn(false)
      setAutoNotice('Đã tạm dừng Auto')
    }
    setSelectedUid(uid)
    const u = player.find((c: any) => c.uid === uid)
    setCommands((s) => (s[uid] ? s : { ...s, [uid]: { path: [], move: u?.moves.find((m: any) => m.energyCost <= u.energy)?.id ?? null, target: foe[0]?.uid ?? null } }))
    setPopup(true)
  }
  const confirm = () => {
    if (!selected) return
    const mine = { ...commands, [selected]: { ...choice, ok: true } }
    setCommands(mine)
    const next = nextToOrder(player, mine, selected)
    if (next) { openFor(next); return }
    setPopup(false)
    submit(mine)
  }
  const persistent = useMemo(() => ({ state: persistentState(display, view.field), trans: transitions(b.beats) }), [display, view.field, b.beats])
  const shown = { ...display, active: view.sides.map((s: any) => s.active) }
  const rosters = ([1, 0] as const).map((side) => (
    <Roster key={side} side={side} state={view} display={shown} anims={anims} initiative={first} nameOf={nameOf} selected={popup ? selected : null} targeted={popup ? choice.target : null} onPick={(uid, s) => { if (b.phase !== 'choose') return; if (s === 0) openFor(uid) }} />
  ))
  if (account.status !== 'signed-in') {
    return <BattleStyle><div className="bt-sticker bt-gate"><h2 className="bt-disp">Đăng nhập để đấu</h2><p>Đội hình mang theo cần có ít nhất 1 Pokémon để bắt đầu trận.</p><div className="bt-gate-row"><button className="bt-btn" onClick={() => navigate('/dang-nhap')}>Đăng nhập</button><button className="bt-btn" onClick={goBack}>Về bản đồ</button></div></div></BattleStyle>
  }

  return (
    <BattleStyle ref={rootRef} data-weather={display.weather ?? ''} data-terrain={display.terrain ?? ''} style={{ ['--sky1' as string]: arena.sky[0], ['--sky2' as string]: arena.sky[1], ['--tile-a' as string]: arena.tile[0], ['--tile-b' as string]: arena.tile[1], ['--tile-edge' as string]: arena.tile[2], ['--foe-a' as string]: arena.foeTile[0], ['--foe-b' as string]: arena.foeTile[1], ['--foe-edge' as string]: arena.foeTile[2] }}>
      <Field state={view} display={{ ...display, active: view.sides.map((s: any) => s.active) }} cells={cells} selected={popup ? selected : null} targeted={choice.target} ordered={ordered} stepMotion={stepMotion} anims={anims} surface={arena.surface} onCell={(cell) => {
        if (b.phase !== 'choose') return
        if (cell.side === 0 && cell.uid && unit && popup && cell.uid === unit.uid) choosePath([])
        else if (cell.side === 0 && cell.uid && unit && cell.uid !== unit.uid && !display.fainted?.[cell.uid]) openFor(cell.uid)
        else if (cell.side === 0 && cell.uid && !(popup && previews?.has(`${cell.lane}:${cell.col}`))) openFor(cell.uid)
        else if (cell.side === 0 && previews?.has(`${cell.lane}:${cell.col}`) && unit && popup) {
          const path = pathTo(view, unit.uid, cell)
          if (path) choosePath(path)
        }
      }} previews={previews} picked={pickedKey} stacked={stacked} fx={{ beats: b.beats, clock: b.clock, reduced, playing: b.phase === 'playing', arena, locate: locateFx, positions, persistent, timeScale: speed }} nameOf={nameOf} corner={<>
        <div className="bt-auto-bar" role="group" aria-label="Điều khiển tự đánh và tốc độ">
          <button type="button" className="bt-auto-btn" data-on={autoOn} aria-pressed={autoOn} onClick={() => { userTouchedAuto.current = true; const next = !autoOn; setAutoOn(next); setPopup(false); remember({ enabled: next }) }}>{autoOn ? '⏸ Auto' : '▶ Auto'}</button>
          <button type="button" className="bt-auto-btn" data-speed={speed > 1} aria-label={`Tốc độ phát ×${speed}`} onClick={cycleSpeed}>×{speed}</button>
          <button type="button" className="bt-auto-btn" aria-label="Cài đặt kịch bản Auto" onClick={() => { setAutoMsg(null); setAutoErr(null); setAutoModalOpen(true) }}>⚙</button>
        </div>
        {autoNotice && <div className="bt-auto-notice" role="status">{autoNotice}</div>}
        <button type="button" className="bt-close" aria-label="Đóng và về bản đồ" onClick={goBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        <button type="button" className="bt-log-fab" aria-label={`Nhật ký trận${unread ? `, ${unread} mới` : ''}`} onClick={() => { setLogOpen(true); setLogSeen(b.log.length) }}><span aria-hidden="true">📜</span>{unread > 0 && <b>{unread > 99 ? '99+' : unread}</b>}</button>
      </>}>
        {rosters}
        <MoveBanner banners={banners} playing={b.phase === 'playing'} turnKey={b.turnKey} />
      </Field>
      {autoModalOpen && (
        <AutoSetupModal
          config={{ ...autoConfig, enabled: autoOn, speed }}
          team={userTeam.map((c: any, idx: number) => ({ uid: c.uid, species: c.species, name: nameOf(c.species, c), slot: idx + 1, stats: c.stats, moves: c.moves ?? [] }))}
          inBattle
          saving={autoSaving}
          statusMsg={autoMsg}
          error={autoErr}
          onApplyBattle={(next) => { userTouchedAuto.current = true; userTouchedSpeed.current = true; setAutoConfig(next); setAutoOn(next.enabled); setSpeed(next.speed as Speed); setAutoModalOpen(false) }}
          onSaveDefault={saveAutoDefault}
          onClose={() => setAutoModalOpen(false)}
        />
      )}
      {b.phase === 'replace' && <><div className="bt-scrim" /><div className="bt-pop" role="dialog" aria-label="Chọn Pokémon tiếp theo"><header className="bt-pop-head"><b className="bt-disp">{b.pending.length > 1 ? `Chọn Pokémon tiếp theo (${Math.min(picked.length + 1, b.pending.length)}/${b.pending.length})` : 'Chọn Pokémon tiếp theo'}</b></header><div className="bt-replace">{pending?.options?.filter((uid: string) => !picked.includes(uid)).map((uid: string) => { const c = userTeam.find((x: any) => x.uid === uid); return <button key={uid} className="bt-btn" onClick={() => pickReplacement(uid)}>{nameOf(c.species, c)} · Cấp {c.level}</button> })}</div></div></>}
      {popup && b.phase === 'choose' && unit && <>
        <BattlePopup pad={<MovePad previews={previews} here={unit.pos} picked={pickedKey} stacked={stacked} onPick={(cell) => { const path = pathTo(view, unit.uid, cell); if (path) choosePath(path) }} />} detail={<CellDetail p={previews?.get(pickedKey ?? '') ?? null} nameOf={unitName} moveId={choice.move} stacked={stacked} />} state={view} unit={unit} playerBuild={unit.side === 0 ? unit.build : null} name={nameOf(unit.species, unit)} path={choice.path} move={choice.move} targetUid={choice.target ?? foe[0]?.uid ?? null} reserves={reserves} switchReason={bench.reason} switchTo={choice.switch ?? null} emergency={unit.side === 0 ? { revision: b.revision, options: emergencyOpts, record: emergencyRecord, loading: unitLearnStatus === 'loading', error: unitLearnStatus === 'error', onRetry: () => void b.retryLearnset(unit.species), onReplace: (slot, moveId) => { const change = b.replaceMove(unit.uid, slot, moveId); const liveMoves = b.session.state.sides[0]?.team.find((m: any) => m.uid === unit.uid)?.moves ?? unit.moves; patch(unit.uid, postSwapChoice({ moves: liveMoves, energy: unit.energy, newMove: change.to, currentTarget: choice.target, foes: foe })) } } : null} onSwitch={(uid) => patch(unit.uid, { switch: uid })} foes={foe.map((f: any) => ({ uid: f.uid, species: f.species, name: nameOf(f.species, f), hpPct: Math.max(0, (100 * (display.hp[f.uid] ?? f.hp)) / f.maxHp), fainted: Boolean(display.fainted[f.uid]) }))} selfMove={isSelfMove(legal.uses, choice.move ?? '')} legal={legal.moves} stacked={stacked} last={!nextToOrder(player, { ...commands, [unit.uid]: { ...choice, ok: true } }, unit.uid)} busy={!ready} onMove={(m) => patch(unit.uid, { move: m, switch: null })} onDir={chooseDir} onTarget={(uid) => patch(unit.uid, { target: uid })} onConfirm={confirm} onClose={() => setPopup(false)} />
      </>}
      {logOpen && <BattleLog entries={b.log} speciesOf={(uid: string) => view.sides.flatMap((x: any) => x.team).find((c: any) => c.uid === uid)?.species ?? 0} filter={logFilter} onFilter={setLogFilter} onClose={closeLog} />}
      {b.phase === 'over' && b.state.over && <ResultCard state={b.state} rewards={rewards} nameOf={(id: number) => speciesName(id)} onMap={goBack} onRetry={report} />}
      {floaters.map((f) => <div key={f.id} className="bt-float" data-heal={f.heal} style={{ left: f.x, top: f.y }} aria-hidden="true">{f.heal ? '+' : '−'}{f.amount}{f.crit && <small>CHÍ MẠNG!</small>}</div>)}
    </BattleStyle>
  )
}

function positionsOf(s: any) { return Object.fromEntries(Object.values(s.combatants).map((c: any) => [c.uid, { side: c.side, lane: c.pos.lane, col: c.pos.col }])) }
function weatherName(w: string) { return ({ sun: 'Nắng gắt', rain: 'Mưa', sand: 'Bão cát', snow: 'Tuyết' } as any)[w] ?? w }
