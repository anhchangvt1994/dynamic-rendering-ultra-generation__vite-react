import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { TYPE_DATA } from 'components/pokemon-page/type-data.mjs'
import { typesOf } from 'components/pokemon-page/type-index.mjs'
import { GYMS } from '../data/gyms.mjs'
import { REGIONS } from '../data/regions.mjs'
import { CLASSES } from '../npc.mjs'
import { tierOf } from '../tiers.mjs'
import { getPokemonSprite } from 'pages/PokemonPage/navigation.mjs'
import { useNavigate } from 'react-router'
import { battleUrl, safeZone } from 'pages/BattlePage/route.mjs'
import { badgeLabel } from 'pages/BattlePage/rewards.mjs'
import { getDefeated, getRematchCounts, issueTicket, subscribeDefeated, subscribeRematchCounts } from 'pages/BattlePage/progress.mjs'
import { AUTO_SPEEDS } from 'pages/BattlePage/auto/schema.mjs'
import { loadAutoConfig, readCachedAutoConfig } from 'pages/BattlePage/auto/store.mjs'
import { createAutoRemember } from 'pages/BattlePage/auto/remember.mjs'
import type { AutoTeamMember } from 'pages/BattlePage/ui/AutoSetupModal'
import { FREE, lockOf } from '../data/unlock.mjs'
import { getSupabase } from 'app/supabase/client'
import WinChance from './WinChance'

// Battle data (every move and species, ~700 kB) loads only when the auto-battle
// setup opens, not with the map.
const AutoSetupModal = lazy(() => import('pages/BattlePage/ui/AutoSetupModal'))
const loadTeam = () => import('pages/BattlePage/loadTeam.mjs').then((m) => m.loadPlayerTeam())

export type Picked = { kind: 'pokemon' | 'npc' | 'gym'; id: string }
const TIER: Record<string, string> = { common: 'Phổ biến', uncommon: 'Ít gặp', rare: 'Hiếm', veryRare: 'Rất hiếm', pseudo: 'Bán thần', legendary: 'Huyền thoại', mythical: 'Thần thoại' }
const KIND: Record<string, string> = { gym: 'Thủ lĩnh gym', kahuna: 'Kahuna', elite4: 'Tứ Thiên Vương', champion: 'Nhà vô địch' }
const type = (t: string) => (TYPE_DATA as any)[t]

/** Name, kind and colour of anything on the map (the card and the hover bubble share it). */
export function describe(picked: Picked, owned: Set<number>, nameOf: (id: number) => string, npcs: { id: string; name: string; cls: string; regionId: string; habitat?: string[] }[]) {
  let title = ''
  let sub = ''
  let colour = '#ffd24a'
  let art: string | null = null
  const tags: string[] = []
  if (picked.kind === 'pokemon') {
    const id = Number(picked.id)
    const types = typesOf(id) as string[]
    title = nameOf(id)
    sub = `#${String(id).padStart(4, '0')} · ${TIER[tierOf(id)]}`
    colour = type(types[0])?.color ?? colour
    art = getPokemonSprite(id)
    tags.push(...types.map((t) => type(t)?.label ?? t), owned.has(id) ? 'Đã có' : 'Chưa có')
  } else if (picked.kind === 'gym') {
    const g = GYMS.find((x: any) => x.id === picked.id)
    if (g) {
      title = g.leader
      sub = `${KIND[g.kind]} · ${REGIONS.find((r: any) => r.id === g.region)?.name}`
      colour = type(g.type)?.color ?? colour
      tags.push(`Hệ ${type(g.type)?.label ?? g.type}`)
      if (g.badge) tags.push(`Huy hiệu ${g.badge}`)
    }
  } else {
    const n = npcs.find((x) => x.id === picked.id)
    if (n) {
      title = n.name
      sub = `${CLASSES.find((c: any) => c.id === n.cls)?.name ?? 'Trainer'} · ${REGIONS.find((r: any) => r.id === n.regionId)?.name}`
      colour = '#7ac8ff'
    }
  }
  return { title, sub, colour, art, tags }
}

/** A bottom sheet: a tap on a character opens it; swipe it down, press Esc or tap × to close. */
export default function InfoCard({ picked, owned, nameOf, npcs, artOf, onClose, regionId }: {
  picked: Picked
  owned: Set<number>
  nameOf: (id: number) => string
  npcs: { id: string; name: string; cls: string; regionId: string; habitat?: string[] }[]
  /** the picture the map already decoded for a Pokémon: no download, so the card opens with it */
  artOf?: (id: number) => string | null
  regionId: string
  onClose: () => void
}) {
  const d = describe(picked, owned, nameOf, npcs)
  const canBattle = picked.kind !== 'pokemon' || !(['legendary', 'mythical'] as string[]).includes(tierOf(Number(picked.id)) as string)
  const drawn = picked.kind === 'pokemon' ? (artOf?.(Number(picked.id)) ?? null) : null
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => setErr(null), [picked.kind, picked.id])
  // pre-battle Auto / speed initialized synchronously from local cache (0 CLS), then synced with account defaults
  const [autoConfig, setAutoConfig] = useState(() => readCachedAutoConfig())
  const [autoOn, setAutoOn] = useState<boolean>(() => readCachedAutoConfig().enabled)
  const [speed, setSpeed] = useState<1 | 2 | 4>(() => readCachedAutoConfig().speed as 1 | 2 | 4)
  const [autoOpen, setAutoOpen] = useState(false)
  const [autoTeam, setAutoTeam] = useState<AutoTeamMember[]>([])
  const [autoSaving, setAutoSaving] = useState(false)
  const [autoMsg, setAutoMsg] = useState<string | null>(null)
  const [autoErr, setAutoErr] = useState<string | null>(null)
  const userTouchedAuto = useRef(false)
  // tapping Auto or a speed is the player's default from then on: no dialog to find, nothing to save by hand
  const rememberRef = useRef<ReturnType<typeof createAutoRemember> | null>(null)
  if (!rememberRef.current) rememberRef.current = createAutoRemember({ getClient: getSupabase }, readCachedAutoConfig())
  const remember = (prefs: { enabled?: boolean; speed?: number }) => {
    userTouchedAuto.current = true
    setAutoMsg(null); setAutoErr(null)
    const label = prefs.speed !== undefined ? 'Tốc độ' : 'Bật/tắt Auto'
    void rememberRef.current!.set(prefs).then((res) => {
      if (res.savedRemote) setAutoMsg(`${label}: đã nhớ cho các trận sau.`)
      else setAutoErr(res.savedLocal ? `${label}: chỉ nhớ trên máy này.` : `${label}: chưa lưu được. Thử lại.`)
    }).catch(() => setAutoErr(`${label}: chưa lưu được. Thử lại.`))
  }
  useEffect(() => {
    let live = true
    const loaded = getSupabase().then((supabase) => loadAutoConfig({ supabase }))
    void rememberRef.current!.hydrate(loaded).then((cfg) => {
      if (!live) return
      setAutoConfig(cfg)
      if (!userTouchedAuto.current) { setAutoOn(cfg.enabled); setSpeed(cfg.speed as 1 | 2 | 4) }
    }).catch(() => {})
    return () => { live = false }
  }, [])
  useEffect(() => {
    if (!autoOpen || autoTeam.length) return
    let live = true
    void loadTeam().then((team: any[]) => {
      if (!live) return
      setAutoTeam(team.map((c: any, idx: number) => ({ uid: c.uid, species: c.species, name: c.name ?? nameOf(c.species), slot: idx + 1, stats: c.stats, moves: c.moves ?? [] })))
    }).catch(() => {})
    return () => { live = false }
  }, [autoOpen, autoTeam.length, nameOf])
  const saveAutoDefault = async (next: any) => {
    setAutoSaving(true); setAutoMsg(null); setAutoErr(null)
    try {
      const res = await rememberRef.current!.save(next)
      setAutoConfig(res.config)
      setAutoOn(res.config.enabled)
      setSpeed(res.config.speed as 1 | 2 | 4)
      if (res.savedRemote) setAutoMsg('Đã lưu mặc định tài khoản.')
      else setAutoErr(res.savedLocal ? 'Đã lưu tạm trên máy (chưa đồng bộ tài khoản).' : 'Không lưu được lựa chọn. Thử lại.')
    } catch {
      setAutoErr('Không lưu được lựa chọn. Thử lại.')
    } finally {
      setAutoSaving(false)
    }
  }
  // the ladder: a leader opens when the one before is beaten (the server checks the same rule)
  const [beaten, setBeaten] = useState(() => getDefeated())
  const [rematches, setRematches] = useState(() => getRematchCounts())
  useEffect(() => subscribeDefeated(() => setBeaten(getDefeated())), [])
  useEffect(() => subscribeRematchCounts(() => setRematches(getRematchCounts())), [])
  const opponentKey = picked.kind === 'gym' || picked.kind === 'npc' ? `${picked.kind}:${picked.id}` : null
  const isBeaten = Boolean(opponentKey && beaten.has(opponentKey))
  const todayRematches = opponentKey ? (rematches.get(opponentKey) ?? 0) : 0
  const rematchesLeft = Math.max(0, 3 - todayRematches)
  const gymEntry = picked.kind === 'gym' ? GYMS.find((g: any) => g.id === picked.id) : null
  const lock = picked.kind === 'gym' ? lockOf(picked.id, new Set([...beaten].filter((k: string) => k.startsWith('gym:')).map((k: string) => k.slice(4)))) : null
  const need = lock ? GYMS.find((g: any) => g.id === lock.need) : null
  const free = picked.kind === 'gym' && FREE.includes(picked.id)
  // every press asks the server for a fresh one-use ticket: a reload, a pasted copy or the back button finds it spent
  const challenge = async () => {
    if (busy) return
    const region = picked.kind === 'gym' ? GYMS.find((g) => g.id === picked.id)?.region : picked.kind === 'npc' ? npcs.find((n) => n.id === picked.id)?.regionId : regionId
    const zone = picked.kind === 'npc' ? safeZone(npcs.find((n) => n.id === picked.id)?.habitat?.[0]) : undefined
    setBusy(true)
    setErr(null)
    try {
      const ticket = await issueTicket(await getSupabase(), { kind: picked.kind, id: picked.id, region, zone })
      navigate(battleUrl({ ticket, region, auto: autoOn, speed }))
    } catch (e: any) {
      if (e?.code === 'not_signed_in') navigate('/dang-nhap')
      else setErr(e?.message ?? 'Mất kết nối, thử lại nhé.')
    } finally {
      setBusy(false)
    }
  }
  const ref = useRef<HTMLElement>(null)
  const y0 = useRef<number | null>(null)
  const close = useRef(onClose)
  close.current = onClose
  // focus once per card, without scrolling the clipped stage (that was the jolt)
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [picked.kind, picked.id])
  return (
    <aside
      ref={ref}
      tabIndex={-1}
      className="mp-card"
      style={{ ['--c' as string]: d.colour }}
      role="dialog"
      aria-label={d.title}
      onPointerDown={(e) => (y0.current = e.clientY)}
      onPointerUp={(e) => {
        if (y0.current != null && e.clientY - y0.current > 60) onClose()
        y0.current = null
      }}
    >
      <span className="mp-grip" aria-hidden />
      {(drawn ?? d.art) && <img src={drawn ?? d.art!} alt="" width={72} height={72} draggable={false} decoding="async" data-smooth={drawn ? '' : undefined} />}
      <div className="mp-card-text">
        <strong>{d.title}</strong>
        <span>{d.sub}</span>
        <p>{d.tags.map((t) => <i key={t}>{t}</i>)}</p>
        {isBeaten && (
          <em className="mp-earned">
            {gymEntry ? `🏅 ${badgeLabel(gymEntry)}` : '🎖 Đã đánh bại'}
            {' · '}
            {rematchesLeft > 0 ? `Tái đấu còn ${rematchesLeft}/3 lượt thưởng 25% hôm nay` : 'Hết lượt thưởng hôm nay (luyện tập 0 thưởng)'}
          </em>
        )}
        {!isBeaten && free && !lock && <i className="mp-free">Mở sẵn</i>}
        {canBattle && !lock && (
          <div className="mp-auto-row" role="group" aria-label="Cài đặt nhanh chế độ tự đánh">
            <button type="button" className="mp-auto-pill" data-on={autoOn} aria-pressed={autoOn} onClick={() => { const next = !autoOn; setAutoOn(next); remember({ enabled: next }) }}>
              {autoOn ? '● Auto' : '○ Auto'}
            </button>
            <div className="mp-auto-spd" role="group" aria-label="Tốc độ phát">
              {AUTO_SPEEDS.map((sp) => (
                <button key={sp} type="button" className="mp-auto-pill" data-on={speed === sp} aria-pressed={speed === sp} aria-label={`Tốc độ phát ×${sp}`} onClick={() => { setSpeed(sp as 1 | 2 | 4); remember({ speed: sp }) }}>×{sp}</button>
              ))}
            </div>
            <button type="button" className="mp-auto-pill" onClick={() => { setAutoMsg(null); setAutoErr(null); setAutoOpen(true) }}>⚙ Vai trò</button>
            <small className="mp-auto-note" role={autoErr ? 'alert' : 'status'} data-err={Boolean(autoErr)}>{autoErr ?? autoMsg ?? 'Lựa chọn Auto & tốc độ được nhớ cho mọi trận sau.'}</small>
          </div>
        )}
        {picked.kind === 'gym' && canBattle && !lock && <WinChance gymId={picked.id} />}
        {canBattle && (
          <button type="button" className="mp-battle" onClick={challenge} disabled={busy || !!lock} aria-busy={busy} aria-label={lock ? `${d.title} chưa mở khoá` : `${isBeaten ? 'Tái đấu' : 'Thách đấu'} với ${d.title}`}>
            {lock ? 'Chưa mở khoá' : busy ? 'Đang chuẩn bị…' : !isBeaten ? 'Thách đấu' : rematchesLeft > 0 ? 'Tái đấu (25% thưởng)' : 'Luyện tập'}
          </button>
        )}
        {lock && need && <em>Cần đánh bại {need.leader} trước.</em>}
        {err && <em role="alert">{err}</em>}
      </div>
      <button type="button" className="mp-x" aria-label="Đóng" onClick={onClose}>×</button>
      {autoOpen && (
        <Suspense fallback={null}>
          <AutoSetupModal
            config={{ ...autoConfig, enabled: autoOn, speed }}
            team={autoTeam}
            saving={autoSaving}
            statusMsg={autoMsg}
            error={autoErr}
            onSaveDefault={saveAutoDefault}
            onClose={() => setAutoOpen(false)}
          />
        </Suspense>
      )}
    </aside>
  )
}
