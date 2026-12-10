import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAccount } from 'app/supabase/account'
import { loadPlayerTeam, averageLevel } from './loadTeam.mjs'
import { buildEncounter } from './encounter.mjs'
import { GYMS } from '../MapPage/data/gyms.mjs'
import { REGIONS } from '../MapPage/data/regions.mjs'
import { mapData } from '../MapPage/mapData.mjs'
import { getCaught } from 'utils/caught.mjs'
import { useSpeciesNames } from 'pages/MiniGamePage/useSpeciesNames'
import { autoOverridesFromUrl, mapReturnUrl, safeZone, ticketFromUrl } from './route.mjs'
import { loadAutoConfig, readCachedAutoConfig } from './auto/store.mjs'
import { selectOpeningFormation } from './auto/formation.mjs'
import { claimTicket, finishTicket, releaseTicket } from './progress.mjs'
import { refreshBag } from 'pages/BagPage/bagStore'
import { refreshShards } from 'pages/BagPage/shardStore'
import { getSupabase } from 'app/supabase/client'
import { slotOf } from '../MapPage/spawn.mjs'
import { warmArt } from './sprites.mjs'
import GameSheet from './ui/GameSheet'
import { BattleStyle } from './styles'

const MOUNTED = new Map<string, number>()
/** /doi-khang?ticket=… — one encounter per ticket issued by a map card; no rematch, a reload finds it spent. */
export default function BattlePage() {
  const location = useLocation()
  const navigate = useNavigate()
  const account = useAccount()
  const nameOf = useSpeciesNames()
  const ticket = ticketFromUrl(`${location.pathname}${location.search}`)
  const [loaded, setLoaded] = useState<any>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setLoaded(null)
    setProblem(null)
    if (account.status !== 'signed-in') return () => { live = false }
    if (!ticket) {
      setProblem('Đường dẫn trận đấu không hợp lệ. Hãy chọn đối thủ trên bản đồ và bấm Thách đấu.')
      return () => { live = false }
    }
    const urlAuto = autoOverridesFromUrl(location.search)
    // the server spends the ticket and hands out the opponent and the seed: a reload finds it used
    void getSupabase().then(async (supabase) => {
      const [pick, autoCfg] = await Promise.all([
        claimTicket(supabase, ticket),
        loadAutoConfig({ supabase }).catch(() => readCachedAutoConfig()),
      ])
      return { pick, autoCfg }
    }).then(async ({ pick, autoCfg }: any) => {
      const team = await loadPlayerTeam()
      const seed = Number(pick.seed) >>> 0
      if (!live) return
      if (!team.length) {
        setProblem('Đội hình đang trống. Hãy mang theo ít nhất một Pokémon trong trang quản lý đội hình rồi quay lại thách đấu.')
        return
      }
      const level = averageLevel(team)
      const map = mapData(pick.slot ?? slotOf(Date.now()), getCaught())
      const pickedNpc = map.npcs.find((n) => n.id === pick.id)
      const pickedPokemon = pick.kind === 'pokemon' ? Number(pick.id) : null
      const pickedGym = pick.kind === 'gym' ? GYMS.find((g) => g.id === pick.id) : null
      const regionId = pickedNpc?.regionId ?? pickedGym?.region ?? pick.region ?? 'kanto'
      const zoneKind = pick.kind === 'pokemon' ? map.pokemon.find((p) => p.id === pickedPokemon && p.regionId === regionId)?.zone ?? 'grass' : safeZone(pick.zone)
      const built = buildEncounter({
        pick,
        playerTeam: team,
        playerLevel: level,
        seed,
        mapContext: { gyms: GYMS, npcs: map.npcs, zoneKind, regionId, playerSpecies: team.map((c) => c.species) },
      })
      if ('blocked' in built) setProblem(built.blocked)
      else {
        const autoStart = urlAuto.enabled ?? autoCfg?.enabled
        const form0 = autoStart
          ? selectOpeningFormation(built.sides[0].team, built.sides[1].team, built.mode, autoCfg, { startCol: 1 })
          : null
        const open0 = form0?.activeUids?.length ? { active: form0.activeUids, positions: form0.positions } : null
        const form1 = built.ai !== 'wild'
          ? selectOpeningFormation(built.sides[1].team, built.sides[0].team, built.mode, { rolesByPokemon: built.enemyRoles }, { startCol: 1 })
          : null
        const open1 = form1?.activeUids?.length ? { active: form1.activeUids, positions: form1.positions } : null
        const opening = open0 || open1 ? [open0, open1] : null
        // fetch both teams' pictures on the loading screen (at most 3 s) so the board opens with them
        await warmArt(built.sides.flatMap((side: any) => side.team.map((c: any) => c.species)))
        if (!live) return
        setLoaded({ ...built, ...(opening ? { opening } : {}), autoConfig: autoCfg, pick, seed })
      }
    }).catch((e) => {
      if (live) setProblem(e?.message || 'Không tải được đội hình. Hãy đăng nhập lại rồi thử tiếp.')
    })
    return () => { live = false }
    // location.search only supplies initial Auto override at ticket claim
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.status, ticket])
  // leaving the page spends the ticket for this page load too; React's immediate remount keeps it
  useEffect(() => {
    if (!ticket) return
    MOUNTED.set(ticket, (MOUNTED.get(ticket) ?? 0) + 1)
    return () => {
      MOUNTED.set(ticket, (MOUNTED.get(ticket) ?? 1) - 1)
      window.setTimeout(() => { if (!((MOUNTED.get(ticket) ?? 0) > 0)) releaseTicket(ticket) }, 0)
    }
  }, [ticket])

  if (account.status !== 'signed-in') return <BattleStyle><div className="bt-sticker bt-gate"><h2 className="bt-disp">Đăng nhập để đấu</h2><p>Chỉ số và đội hình của bạn được lấy từ tài khoản. Đăng nhập rồi quay lại từ bản đồ.</p><div className="bt-gate-row"><button className="bt-btn" onClick={() => navigate('/dang-nhap')}>Đăng nhập</button><button className="bt-btn" onClick={() => navigate(mapReturnUrl(`${location.pathname}${location.search}`))}>Về bản đồ</button></div></div></BattleStyle>
  if (problem) return <BattleStyle><div className="bt-sticker bt-gate"><h2 className="bt-disp">Chưa thể bắt đầu trận</h2><p>{problem}</p><div className="bt-gate-row"><button className="bt-btn" onClick={() => navigate(mapReturnUrl(`${location.pathname}${location.search}`))}>Về bản đồ</button></div></div></BattleStyle>
  if (!loaded) return <BattleStyle><div className="bt-veil"><div><div className="bt-ball" /><p>Đang tập hợp đội hình…</p></div></div></BattleStyle>
  const initialAuto = autoOverridesFromUrl(location.search)
  // the server rolls the rewards of a win: the result card shows them once they arrive
  return <GameSheet encounter={loaded} seed={loaded.seed} initialAuto={initialAuto} onResult={(over) => getSupabase().then((supabase) => finishTicket(supabase, ticket, over.winner, over.turns)).then((r: any) => { if (r?.rewards) { refreshBag(); refreshShards() } return r?.rewards ?? null })} />
}
