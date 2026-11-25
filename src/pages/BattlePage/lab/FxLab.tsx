import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ARENAS } from '../arena/arenas.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { beatsFromEvents, totalDuration } from '../fx/choreo.mjs'
import { persistentJobs, persistentState, transitions } from '../fx/persistent.mjs'
import { createPlayer } from '../fx/player.mjs'
import { applyBeatToSnapshot, displayModelOf, snapshotOf } from '../session/playback.mjs'
import { BattleStyle } from '../styles'
import Field from '../ui/Field'
import { cellsOf } from '../ui/fieldView.mjs'
import { GATE_MOVES, scenario } from './scenarios.mjs'

const OUTCOMES = ['hit', 'crit', 'super', 'miss', 'dodge', 'pierce', 'protect', 'immune']
const STATUSES = ['brn', 'frz', 'par', 'psn', 'slp']
const FIELDS = ['rain', 'grassy', 'sun', 'sand', 'snow', 'electric', 'trickroom', 'reflect']

const positionsOf = (snap: any) =>
  Object.fromEntries((snap?.active ?? [[], []]).flatMap((list: string[], side: number) => list.map((uid) => [uid, { side, ...(snap.pos?.[uid] ?? { lane: 1, col: 0 }) }])))

/** Dev-only FX Lab (/doi-khang/fx-lab): inspect, scrub, slow-mo and capture every move, stat, status and field effect. */
export default function FxLab() {
  const [params, setParams] = useSearchParams()
  const kind = (params.get('kind') || 'move') as 'move' | 'status' | 'stat' | 'heal' | 'field'
  const id = params.get('id') || 'flamethrower'
  const outcome = params.get('outcome') || 'hit'
  const side = Number(params.get('side') || 0) as 0 | 1
  const quality = (params.get('quality') || 'high') as 'high' | 'medium' | 'low'
  const speed = Number(params.get('speed') || 1)
  const reduced = params.get('reduced') === '1'
  const pinnedT = params.get('t') != null ? Number(params.get('t')) : null
  const hideUi = params.get('clean') === '1'

  const rootRef = useRef<HTMLDivElement>(null)
  const [time, setTime] = useState(pinnedT ?? 0)
  const timeRef = useRef(time)
  timeRef.current = time
  const [playing, setPlaying] = useState(pinnedT == null)

  const run = useMemo(() => scenario(kind, id, { outcome, side }), [kind, id, outcome, side])
  const arena = ARENAS.grass
  const beforeSnap = useMemo(() => snapshotOf(run.before), [run])
  const beforePos = useMemo(() => positionsOf(displayModelOf(beforeSnap)), [beforeSnap])
  const beats = useMemo(() => {
    const maxHp = Object.fromEntries(run.before.sides.flatMap((s: any) => s.team).map((c: any) => [c.uid, c.maxHp]))
    return beatsFromEvents(run.events, { positions: beforePos, maxHp, nameOf: (uid: string) => (uid.startsWith('a') ? 'Charizard' : 'Blastoise') })
  }, [run, beforePos])
  const duration = useMemo(() => Math.max(0.8, totalDuration(beats)), [beats])

  const display = useMemo(() => {
    let snap = beforeSnap
    for (const b of beats) if (b.at <= time) snap = applyBeatToSnapshot(snap, b)
    return displayModelOf(snap)
  }, [beforeSnap, beats, time])

  const positions = useMemo(() => positionsOf(display), [display])
  const locate = useCallback((p: any) => {
    const root = rootRef.current?.querySelector('.bt-field')
    if (!root || !p) return null
    const cell = root.querySelector(`.bt-cell[data-side="${p.side}"][data-lane="${p.lane}"][data-col="${p.col}"]`)
    if (!cell) return null
    const rb = root.getBoundingClientRect()
    const cb = cell.getBoundingClientRect()
    return { x: cb.left - rb.left + cb.width / 2, y: cb.top - rb.top + cb.height / 2, w: cb.width, h: cb.height }
  }, [])

  useEffect(() => {
    if (pinnedT != null) { setTime(pinnedT); setPlaying(false); return }
    if (!playing) return
    const player = createPlayer(beats, { reduced, timeScale: speed })
    let last = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      player.update(dt)
      if (player.done()) {
        setTime(0)
        // loop continuously in interactive mode
        return setPlaying(true)
      }
      setTime(player.time())
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [beats, playing, pinnedT, reduced, speed])

  useEffect(() => {
    ;(window as any).__fxLab = {
      duration,
      setTime(t: number) { setPlaying(false); setTime(t) },
      beats: beats.length,
    }
    return () => { delete (window as any).__fxLab }
  }, [duration, beats.length])

  const clock = useCallback(() => timeRef.current, [])
  const [ready, setReady] = useState(0)
  const [stats, setStats] = useState<any>(null)
  const browse = params.get('browse') === '1'
  useEffect(() => { const id = requestAnimationFrame(() => setReady((n) => n + 1)); return () => cancelAnimationFrame(id) }, [])
  const persistJobs = useMemo(
    () => persistentJobs(persistentState(display, run.state.field), transitions(beats), { quality, reduced, locate, positions, arena }),
    [display, run.state.field, beats, quality, reduced, locate, positions, ready]
  )
  const cells = useMemo(() => cellsOf(run.before, 0, { selected: null }), [run.before])
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) next.set(k, v)
    next.delete('t')
    setParams(next)
  }

  return (
    <BattleStyle ref={rootRef} data-weather={display.weather ?? ''} data-terrain={display.terrain ?? ''} style={{ ['--sky1' as string]: arena.sky[0], ['--sky2' as string]: arena.sky[1], ['--tile-a' as string]: arena.tile[0], ['--tile-b' as string]: arena.tile[1], ['--tile-edge' as string]: arena.tile[2], ['--foe-a' as string]: arena.foeTile[0], ['--foe-b' as string]: arena.foeTile[1], ['--foe-edge' as string]: arena.foeTile[2] }}>
      <Field
        state={run.state}
        display={display}
        cells={cells}
        selected={null}
        targeted={null}
        ordered={{}}
        surface={arena.surface}
        onCell={() => {}}
        nameOf={(sp) => (sp === 6 ? 'Charizard' : sp === 9 ? 'Blastoise' : sp === 131 ? 'Lapras' : `#${sp}`)}
        fx={{ beats, clock, reduced, playing: true, arena, locate, positions, persistentJobs: persistJobs, quality, timeScale: speed, onStats: setStats }}
      />
      {!hideUi && (
        <div style={{ position: 'fixed', left: 8, right: 8, bottom: 8, zIndex: 50, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: 8, borderRadius: 12, background: 'rgba(15,23,42,.88)', color: '#f8fafc', font: '600 12px/1.2 system-ui,sans-serif' }}>
          <select value={kind} onChange={(e) => set({ kind: e.target.value, id: e.target.value === 'move' ? 'flamethrower' : e.target.value === 'status' ? 'brn' : e.target.value === 'field' ? 'rain' : e.target.value === 'heal' ? 'grassy' : 'all' })}>
            <option value="move">Move</option><option value="stat">Stat</option><option value="heal">Heal</option><option value="status">Status</option><option value="field">Field</option>
          </select>
          {kind === 'move' && (
            <select value={id} onChange={(e) => set({ id: e.target.value })}>
              <optgroup label="Gate S-tier">{GATE_MOVES.map((m) => <option key={m} value={m}>{MOVES[m]?.name ?? m}</option>)}</optgroup>
              <optgroup label="All moves">{Object.keys(MOVES).filter((m) => !browse || MOVES[m]?.type === MOVES[id]?.type).slice(0, browse ? 200 : 80).map((m) => <option key={m} value={m}>{MOVES[m]?.name ?? m}</option>)}</optgroup>
            </select>
          )}
          {kind === 'status' && <select value={id} onChange={(e) => set({ id: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select>}
          {kind === 'field' && <select value={id} onChange={(e) => set({ id: e.target.value })}>{FIELDS.map((f) => <option key={f} value={f}>{f}</option>)}</select>}
          {kind === 'move' && <select value={outcome} onChange={(e) => set({ outcome: e.target.value })}>{OUTCOMES.map((o) => <option key={o} value={o}>{o}</option>)}</select>}
          <button type="button" onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
          <input type="range" min={0} max={duration} step={0.016} value={time} onChange={(e) => { setPlaying(false); setTime(Number(e.target.value)) }} style={{ flex: 1, minWidth: 90 }} />
          <span>{time.toFixed(2)}s / {duration.toFixed(2)}s</span>
          <select value={side} onChange={(e) => set({ side: e.target.value })} title="Phía tung chiêu"><option value="0">phe ta</option><option value="1">đối thủ</option></select>
          <label><input type="checkbox" checked={browse} onChange={(e) => set({ browse: e.target.checked ? '1' : '' })} /> duyệt theo hệ</label>
          {stats && <span title="Hiệu năng">{stats.ms.toFixed(1)}ms · {stats.level} · {stats.calls} calls · {stats.geometries}g/{stats.textures}t</span>}
          <select value={quality} onChange={(e) => set({ quality: e.target.value })}><option value="high">high</option><option value="medium">medium</option><option value="low">low</option></select>
        </div>
      )}
    </BattleStyle>
  )
}
