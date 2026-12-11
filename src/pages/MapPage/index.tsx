import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { regionFromMapUrl } from './regionRoute.mjs'
import { getCaught, subscribeCaught } from 'utils/caught.mjs'
import { useSpeciesNames } from 'pages/MiniGamePage/useSpeciesNames'
import { GYMS } from './data/gyms.mjs'
import { REGIONS } from './data/regions.mjs'
import { slotOf } from './spawn.mjs'
import { mapData } from './mapData.mjs'
import { clearDefeated, clearRematchCounts, fetchRematchCounts, getDefeated, refreshDefeated, subscribeDefeated } from '../BattlePage/progress.mjs'
import { useAccount } from 'app/supabase/account'
import { getSupabase } from 'app/supabase/client'
import { MapStyle } from './styles'
import { renderQuality } from './scene/renderQuality.mjs'
import FallbackList from './ui/FallbackList'
import InfoCard, { describe } from './ui/InfoCard'
import type { Picked } from './ui/InfoCard'
import Overlay from './ui/Overlay'
import type { Filters, HoverInfo, World } from './scene/World'

const gymCount = (id: string) => GYMS.filter((g: any) => g.region === id && (g.kind === 'gym' || g.kind === 'kahuna')).length

function Tip({ tip, owned, nameOf, npcs, pokemon }: { tip: HoverInfo; owned: Set<number>; nameOf: (id: number) => string; npcs: any[]; pokemon: { regionId: string }[] }) {
  let title = ''
  let sub = ''
  let colour = '#ffd24a'
  if (tip.hit.kind === 'island') {
    const r = REGIONS.find((x: any) => x.id === tip.hit.id)
    if (!r) return null
    title = r.name
    sub = `${gymCount(r.id)} gym · ${pokemon.filter((p) => p.regionId === r.id).length} Pokémon`
    colour = r.palette.glow
  } else {
    const d = describe(tip.hit as any, owned, nameOf, npcs)
    title = d.title
    sub = d.sub
    colour = d.colour
  }
  const w = typeof window === 'undefined' ? 360 : window.innerWidth
  const x = Math.min(Math.max(tip.x, 110), w - 110)
  return (
    <div className="mp-tip" style={{ left: x, top: Math.max(tip.y - 64, 70), ['--c' as string]: colour }}>
      <strong>{title}</strong>
      <span>{sub}</span>
    </div>
  )
}

// The 3D scene (three.js, ~2.5 MB) is the page. Its download starts when this
// module runs, in parallel with the first render, not after it.
let worldModule: Promise<typeof import('./scene/World')> | undefined
const loadWorld = () => (worldModule ??= import('./scene/World'))
if (typeof window !== 'undefined') loadWorld().catch(() => {})

/** The floating islands: public, but drawn on the device, so never indexed. */
export default function MapPage() {
  const location = useLocation()
  const initialRegion = regionFromMapUrl(location.search)
  setSeoTag({
    title: 'Bản đồ Pokémon | Pokédex',
    description: 'Khám phá 9 vùng Pokémon trên những hòn đảo nổi.',
    robots: 'noindex, nofollow',
  })
  const canvas = useRef<HTMLCanvasElement>(null)
  const world = useRef<World | null>(null)
  const nameOf = useSpeciesNames()
  const [owned, setOwned] = useState<Set<number>>(() => getCaught())
  const [region, setRegion] = useState<string | null>(initialRegion)
  const [active, setActive] = useState(initialRegion ?? 'kanto')
  const [filters, setFilters] = useState<Filters>({ pokemon: true, npc: true, gym: true })
  const [picked, setPicked] = useState<Picked | null>(null)
  const [ready, setReady] = useState(false)
  const [flat, setFlat] = useState(false)
  const [away, setAway] = useState(false)
  // a mouse (or touchpad) is in use: show the turn buttons. Touchscreens turn with a two-finger twist instead.
  const [mouse, setMouse] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(any-hover: hover) and (any-pointer: fine)')
    let seen = false
    const sync = () => setMouse(query.matches || seen)
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && !seen) { seen = true; sync() }
    }
    const onTouch = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && seen) { seen = false; sync() }
    }
    sync()
    query.addEventListener('change', sync)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onTouch, { passive: true })
    return () => {
      query.removeEventListener('change', sync)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onTouch)
    }
  }, [])
  const [tip, setTip] = useState<HoverInfo | null>(null)
  const [now, setNow] = useState(0)
  const regionRef = useRef(region)
  regionRef.current = region
  const activeRef = useRef(active)
  activeRef.current = active

  useEffect(() => subscribeCaught(() => setOwned(getCaught())), [])
  const [beaten, setBeaten] = useState(() => getDefeated())
  useEffect(() => subscribeDefeated(() => setBeaten(getDefeated())), [])
  // the beaten list lives on the server, per account
  const account = useAccount()
  useEffect(() => {
    if (account.status !== 'signed-in') {
      if (account.status !== 'checking') { clearDefeated(); clearRematchCounts() }
      return
    }
    void getSupabase().then((sb) => {
      void refreshDefeated(sb).catch(() => {})
      void fetchRematchCounts(sb).catch(() => {})
    }).catch(() => {})
  }, [account.status, account.user?.id, account.sessionRevision])
  useEffect(() => {
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const slot = slotOf(now || Date.now())
  const data = useMemo(() => mapData(slot, owned, beaten), [slot, owned, beaten])

  const ctx = useMemo(() => ({ regions: REGIONS, gyms: data.gyms, npcs: data.npcs, pokemon: data.pokemon, speciesName: nameOf }), [data, nameOf])
  const closeCard = useCallback(() => setPicked(null), [])

  const goRegion = useCallback((id: string | null) => {
    setRegion(id)
    setPicked(null)
    if (id) setActive(id)
    world.current?.setRegion(id)
  }, [])
  // the dock slides to an island; a second tap on the one in the middle flies in
  const dock = useCallback(
    (id: string) => {
      if (regionRef.current || activeRef.current === id) return goRegion(id)
      world.current?.setActive(id)
    },
    [goRegion]
  )

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    let alive = true
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    loadWorld()
      .then(({ createWorld, webglOk }) => {
        if (!alive) return
        if (!webglOk()) return setFlat(true)
        try {
          const quality = renderQuality(window.innerWidth, window.devicePixelRatio)
          const w = createWorld({
            canvas: el,
            reduced,
            dprMax: quality.dpr,
            samples: quality.samples,
            onPick: (hit) => {
              if (hit.kind === 'island') {
                if (!regionRef.current) goRegion(hit.id)
                return
              }
              if (hit.kind === 'town') return
              setPicked({ kind: hit.kind, id: hit.id })
            },
            onHover: setTip,
            onMoved: setAway,
            onActive: setActive,
            onLost: () => {
              world.current?.dispose()
              world.current = null
              if (alive) setFlat(true)
            },
          })
          world.current = w
          w.setOwned(getCaught())
          if (initialRegion) void w.setRegion(initialRegion)
          setReady(true)
        } catch {
          setFlat(true)
        }
      })
      .catch(() => alive && setFlat(true))
    return () => {
      alive = false
      world.current?.dispose()
      world.current = null
    }
  }, [goRegion, initialRegion])

  // the character whose card is open stays marked on the map
  useEffect(() => world.current?.select(picked ? ({ kind: picked.kind, id: picked.id } as any) : null), [picked, ready])
  useEffect(() => world.current?.setOwned(owned), [owned, ready])
  useEffect(() => world.current?.setFilters(filters), [filters, ready])
  const beatenKey = [...beaten].sort().join('|')
  useEffect(() => world.current?.setChallengeState([...beaten]), [beatenKey, ready])
  // Only redraw wild spawns when pokemon keys in beaten change (trainers/gyms stay and update markers in place!)
  const pokemonBeatenKey = [...beaten].filter((k) => k.startsWith('pokemon:')).sort().join('|')
  const drawnBeaten = useRef(pokemonBeatenKey)
  useEffect(() => {
    if (!ready || drawnBeaten.current === pokemonBeatenKey) return
    drawnBeaten.current = pokemonBeatenKey
    world.current?.refreshDefeated()
  }, [pokemonBeatenKey, ready])

  const focus = (hit: { kind: string; id: string; regionId: string }) => {
    if (hit.kind === 'region') return goRegion(hit.id)
    if (regionRef.current !== hit.regionId) goRegion(hit.regionId)
    world.current?.focus(hit.kind, hit.id, hit.regionId)
    setPicked({ kind: hit.kind as Picked['kind'], id: hit.id })
  }

  return (
    <MapStyle>
      {!flat && <canvas ref={canvas} className="mp-canvas" aria-label="Các hòn đảo Pokémon" />}
      {flat && <FallbackList gyms={data.gyms} beaten={[...beaten]} pokemon={data.pokemon} nameOf={nameOf} onPick={(kind, id) => setPicked({ kind: kind as Picked['kind'], id })} />}
      <Overlay
        region={region}
        active={active}
        onDock={dock}
        filters={filters}
        setFilters={setFilters}
        onRegion={goRegion}
        onFocus={focus}
        onReset={() => world.current?.resetView()}
        onSpin={(dir) => world.current?.spin(dir)}
        onTurn={(rad) => world.current?.rotateBy(rad)}
        showTurn={mouse}
        away={away}
        now={now}
        ctx={ctx}
      />
      {tip && !(picked && picked.kind === tip.hit.kind && picked.id === tip.hit.id) && <Tip tip={tip} owned={owned} nameOf={nameOf} npcs={data.npcs} pokemon={data.pokemon} />}
      {picked && <InfoCard picked={picked} owned={owned} nameOf={nameOf} npcs={data.npcs} artOf={(id) => world.current?.artOf(id) ?? null} regionId={regionRef.current ?? activeRef.current} onClose={closeCard} />}
      {!flat && (
        <div className="mp-veil" data-gone={ready || undefined}>
          <div />
        </div>
      )}
    </MapStyle>
  )
}
