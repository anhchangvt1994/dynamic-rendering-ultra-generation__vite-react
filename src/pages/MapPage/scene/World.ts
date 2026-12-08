import { PAPER_SKY } from './paperSky.mjs'
import { createPaperPass } from './paperPassGl'
import { AmbientLight, Color, DirectionalLight, Euler, Fog, HemisphereLight, PerspectiveCamera, Quaternion, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three'
import { FOV, REGION_SPACE, ease, flyPose, focusPose, overviewPose, regionPose, regionSpace } from '../camera.mjs'
import { SPACING, clampIndex, slotAt } from '../carousel.mjs'
import { integrateVelocity, projectCarouselIndex, springStep, velocityFromSamples } from './gestureMotion.mjs'
import { REGIONS } from '../data/regions.mjs'
import { REGION_R, TRAY, layoutRegion } from '../layout.mjs'
import { GYMS } from '../data/gyms.mjs'
import { getDefeated, rolledWithoutDefeated } from '../../BattlePage/progress.mjs'
import { challengeStates } from '../data/unlock.mjs'
import { NPC_COUNT, gymLeaderLook, generateNpcs } from '../npc.mjs'
import { rollRegion, slotOf } from '../spawn.mjs'
import { nextSlotDelay } from '../billboardState.mjs'
import { createBillboards } from './Billboards'
import type { Filters, Hit } from './Billboards'
import type { Island } from './Island'
import { createParticles } from './Particles'
import { createSky } from './Sky'
import { viewH } from './Weather'
import { retainHover } from './hoverState.mjs'
import { createAdaptiveDpr } from './adaptiveDpr.mjs'
import { angleBetween, createWheelClassifier, panOnGround, turnDelta, turnedAway, wheelTurn } from './orbit.mjs'

export type { Filters, Hit }
export type HoverInfo = { hit: Hit; x: number; y: number; touch: boolean }
export type WorldOptions = {
  canvas: HTMLCanvasElement
  reduced: boolean
  dprMax: number
  samples?: number
  onPick: (hit: Hit) => void
  onHover: (info: HoverInfo | null) => void
  onLost: () => void
  onMoved: (away: boolean) => void
  onActive: (id: string) => void
}
export type World = {
  /** slide the carousel to an island (and fly in when `enter`) */
  setActive(id: string): void
  setRegion(id: string | null): Promise<void>
  setFilters(f: Filters): void
  setChallengeState(beatenKeys: string[]): void
  setOwned(owned: Set<number>): void
  /** the beaten opponents changed (see BattlePage/progress.mjs): redraw the island without them */
  refreshDefeated(): void
  focus(kind: string, id: string, regionId?: string): void
  /** mark the character whose card is open (null clears it) */
  select(hit: Hit | null): void
  /** a Pokémon's picture as the map decoded it (data URL), null if not loaded */
  artOf(pokemonId: number): string | null
  resetView(): void
  /** turn the island (inside a region) by an angle in radians; positive turns it clockwise */
  rotateBy(rad: number): void
  /** keep turning while held: -1, 0 or 1 */
  spin(dir: -1 | 0 | 1): void
  resize(): void
  dispose(): void
}

type IslandApi = typeof import('./Island')
export function webglOk() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

type Pose = ReturnType<typeof overviewPose>
const FLIGHT_S = 1.5
const T = REGION_R * TRAY
const UNIT = T * 0.85
const v3 = (a: number[]) => new Vector3(a[0], a[1], a[2])
/** A point of the active island, local → world, once it has grown to its region size. */
const scaled = (p: number[]) => p.map((v) => v * REGION_SPACE) as [number, number, number]

export function createWorld(opts: WorldOptions): World {
  const { canvas, reduced } = opts
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.dprMax))
  // Phones render sharp (up to 2x) but step down if they cannot hold the frame rate.
  const adaptive = window.innerWidth < 700 ? createAdaptiveDpr({ max: renderer.getPixelRatio() }) : null
  const paper = createPaperPass(renderer, [900, 2600], opts.samples)
  const scene = new Scene()
  scene.background = new Color(PAPER_SKY.background)
  scene.fog = new Fog(PAPER_SKY.fog, 2400, 6000)
  const camera = new PerspectiveCamera(FOV, 1, 4, 9000)
  scene.add(new HemisphereLight('#f6f1d8', '#e8cfa0', 0.8))
  scene.add(new AmbientLight('#fff4ff', 0.12))
  const sun = new DirectionalLight('#fff0d2', 1.0)
  sun.position.set(-300, 600, 400)
  scene.add(sun)

  const sky = createSky(scene, { reduced })
  const particles = createParticles(scene)
  // Nothing but the sky is built before the first frame. Islands are built in
  // steps (see createIslandSteps) between frames, nearest to the carousel first,
  // and grow in once complete, so the page paints and answers input meanwhile.
  const N = REGIONS.length
  const islands: (Island | undefined)[] = Array.from({ length: N }, () => undefined)
  const islandBy = new Map<string, Island>()
  const layouts = new Map<string, ReturnType<typeof layoutRegion>>()
  const born = new Map<string, number>()
  let time = 0
  // The island builders (and their layout data) are a separate chunk, fetched after the first frame.
  let api: IslandApi | undefined
  const prepare = async (id: string) => {
    api ??= await import('./Island')
    await api.prepareIsland(id)
  }
  let building: { i: number; steps: ReturnType<IslandApi['createIslandSteps']>; layout: ReturnType<typeof layoutRegion> } | null = null
  const settle = (i: number, layout: ReturnType<typeof layoutRegion>, island: Island) => {
    const r = REGIONS[i]
    layouts.set(r.id, island.layout ?? layout)
    islands[i] = island
    islandBy.set(r.id, island)
    born.set(r.id, time)
    // Invisible islands must not recursively update thousands of transforms.
    const updateMatrices = island.root.updateMatrixWorld.bind(island.root)
    island.root.updateMatrixWorld = (force?: boolean) => {
      if (island.root.visible) updateMatrices(force)
    }
    scene.add(island.root)
  }
  const startBuilding = (i: number) => {
    const layout = layoutRegion(REGIONS[i])
    return { i, layout, steps: api!.createIslandSteps(REGIONS[i], layout, { reduced }) }
  }
  /** Finish an island now (something needs it this instant). */
  const ensureIsland = (i: number): Island => {
    const have = islands[i]
    if (have) return have
    const job = building?.i === i ? building : startBuilding(i)
    if (building === job) building = null
    for (;;) {
      const step = job.steps.next()
      if (step.done) {
        settle(i, job.layout, step.value)
        return step.value
      }
    }
  }
  const boards = createBillboards(islandBy, particles, { reduced })
  const burstCount = reduced ? 0 : window.innerWidth < 700 ? 16 : 48
  const burstSpeed = reduced ? 0 : window.innerWidth < 700 ? 3 : 5
  let owned = new Set<number>()
  let filters: Filters = { pokemon: true, npc: true, gym: true }
  let region: string | null = null
  let pendingPopulate: string | null = null
  let aspect = 1.6
  let vw = 1
  let vh = 1
  let disposed = false
  let raf = 0
  let last = performance.now()
  const vanish = new Map<string, number>(REGIONS.map((r: any) => [r.id, 0]))
  // how far each island has grown to its region size (0 = carousel, 1 = inside the region)
  const space = new Map<string, number>(REGIONS.map((r: any) => [r.id, 0]))

  // the carousel: `pos` slides (fractional while a finger drags), `index` is where it settles
  let pos = 0
  let index = 0
  let dragging = false
  let carouselVelocity = 0
  let panVelocity = { x: 0, y: 0 }
  let pointerSamples: { x: number; y: number; t: number }[] = []
  let suppressTap = false
  const stopMomentum = () => { carouselVelocity = 0; panVelocity = { x: 0, y: 0 } }

  // the camera orbits the island's centre: a target, a fixed tilt, a distance and a heading (`yaw`)
  let home: Pose = overviewPose(aspect)
  const target = v3(home.target)
  let pitch = home.pitch
  let dist = home.dist
  let yaw = 0
  let yawGoal = 0
  let spinDir: -1 | 0 | 1 = 0
  let flight: { t0: number; dur: number; from: Pose; to: Pose } | null = null
  let away = false
  const q = new Quaternion()
  const euler = new Euler(0, 0, 0, 'YXZ')

  const poseFor = (id: string | null): Pose => (id ? regionPose(aspect) : overviewPose(aspect))
  const idAt = (i: number) => REGIONS[clampIndex(i, N)].id
  const indexOf = (id: string) => Math.max(0, REGIONS.findIndex((r: any) => r.id === id))

  const fit = () => {
    const w = canvas.clientWidth || 1
    const h = canvas.clientHeight || 1
    renderer.setSize(w, h, false)
    paper.setSize(w, h, renderer.getPixelRatio())
    vw = w
    vh = h
    aspect = w / h
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    viewH.value = h * renderer.getPixelRatio()
    if (!flight) {
      const p = poseFor(region)
      home = p
      if (!away) {
        target.copy(v3(p.target))
        dist = p.dist
        pitch = p.pitch
        yaw = yawGoal = p.yaw
      }
    }
  }

  const current = (): Pose => ({ target: target.toArray(), yaw, pitch, dist })
  const flyTo = (to: Pose, dur = FLIGHT_S) => {
    stopMomentum()
    if (reduced) {
      target.copy(v3(to.target))
      pitch = to.pitch
      dist = to.dist
      yaw = yawGoal = to.yaw
      flight = null
      return
    }
    flight = { t0: time, dur, from: current(), to }
  }
  const fly = (p: Pose) => {
    flyTo(p)
    away = false
    opts.onMoved(false)
  }

  const apply = () => {
    euler.set(pitch, yaw, 0)
    q.setFromEuler(euler)
    camera.quaternion.copy(q)
    camera.position.set(0, 0, dist).applyQuaternion(q).add(target)
    camera.updateMatrixWorld()
  }

  const populate = (id: string) => {
    const r = REGIONS.find((x) => x.id === id)!
    if (!islands[indexOf(id)]) {
      if (!api?.islandPrepared(id)) {
        // the island's code or data is still on its way: draw its characters as soon as it lands
        void prepare(id).then(() => { if (!disposed && region === id) populate(id) }).catch(opts.onLost)
        return
      }
      ensureIsland(indexOf(id))
    }
    const layout = layouts.get(id)!
    const slot = slotOf(Date.now())
    const beaten = getDefeated()
    // Only beaten wild Pokémon in this slot disappear; all trainers & leaders remain on the map with earned emblems.
    const rolled = rolledWithoutDefeated(rollRegion({ regionId: id, zones: layout.zones, slot, owned }), id, slot, beaten)
    const npcs = generateNpcs({ regionId: id, zones: layout.zones, towns: layout.towns, seed: 1, count: NPC_COUNT })
    const gyms = GYMS.filter((g: any) => g.region === id).map((g: any) => ({ ...g, look: gymLeaderLook(g) }))
    boards.setChallengeState(challengeStates([...beaten]), beaten)
    boards.populate(r.id, rolled, npcs, gyms)
    boards.setFilters(filters)
  }
  let slotTimer: ReturnType<typeof setTimeout> | undefined
  const rearm = () => {
    clearTimeout(slotTimer)
    slotTimer = setTimeout(() => {
      if (disposed) return
      if (region) populate(region)
      rearm()
    }, nextSlotDelay(Date.now()) + 50)
  }
  rearm()

  // One step per slice. The first island runs back to back between frames; the
  // rest wait for idle time so a swipe or a flight is never starved.
  let stageTimer: ReturnType<typeof setTimeout> | number | undefined
  let stageIdle = false
  const later = (run: () => void) => {
    const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => number)
    stageIdle = !!ric && islands.some(Boolean)
    stageTimer = stageIdle ? ric!(run, { timeout: 400 }) : setTimeout(run, 0)
  }
  const stageIslands = () => {
    if (disposed) return
    if (!building) {
      let next = -1
      for (let i = 0; i < N; i++) if (!islands[i] && (next < 0 || Math.abs(i - index) < Math.abs(next - index))) next = i
      if (next < 0) {
        // every island exists: compile the material variants they added
        void paper.compile(scene, camera).catch(() => {})
        return
      }
      const id = REGIONS[next].id
      if (!api?.islandPrepared(id)) {
        void prepare(id).then(() => later(stageIslands)).catch(opts.onLost)
        return
      }
      building = startBuilding(next)
    }
    const step = building.steps.next()
    if (step.done) {
      settle(building.i, building.layout, step.value)
      building = null
      wake()
    }
    later(stageIslands)
  }

  let lastActive = ''
  const announce = () => {
    const id = idAt(index)
    if (id !== lastActive) {
      lastActive = id
      sky.tint(REGIONS.find((r: any) => r.id === id)!.palette.sky)
      opts.onActive(id)
    }
  }

  const frame = (now: number) => {
    raf = 0
    if (disposed || document.hidden) return
    const frameMs = now - last
    const dt = Math.min(0.05, frameMs / 1000)
    last = now
    if (adaptive && !building && islands.every(Boolean)) {
      const next = adaptive.sample(frameMs)
      if (next) {
        renderer.setPixelRatio(next)
        fit()
      }
    }
    time += dt
    if (!dragging) {
      const next = springStep(pos, carouselVelocity, index, dt)
      pos = reduced ? index : clampIndex(next.position, N)
      carouselVelocity = reduced || pos !== next.position ? 0 : next.velocity
    }
    if (region && !ptrs.size && !flight && !reduced && (panVelocity.x !== 0 || panVelocity.y !== 0)) {
      const x = integrateVelocity(0, panVelocity.x, dt, 5)
      const y = integrateVelocity(0, panVelocity.y, dt, 5)
      pan(x.position, y.position)
      panVelocity = { x: Math.abs(x.velocity) < 2 ? 0 : x.velocity, y: Math.abs(y.velocity) < 2 ? 0 : y.velocity }
    }
    if (flight) {
      const u = Math.min(1, (time - flight.t0) / flight.dur)
      const p = flyPose(flight.from, flight.to, ease(u), 0.22)
      target.copy(v3(p.target))
      dist = p.dist
      pitch = p.pitch
      yaw = yawGoal = p.yaw
      if (u >= 1) {
        yaw = yawGoal = flight.to.yaw
        flight = null
        if (pendingPopulate) {
          const id = pendingPopulate
          pendingPopulate = null
          // Paint the final camera pose before scheduling character creation.
          setTimeout(() => { if (!disposed && region === id) populate(id) }, 0)
        }
      }
    }
    for (let i = 0; i < N; i++) {
      const island = islands[i]
      if (!island) continue
      const id = island.regionId
      const s = slotAt(i - pos)
      const gone = vanish.get(id)! + (((region && id !== region ? 1 : 0) - vanish.get(id)!) * Math.min(1, dt * 4))
      vanish.set(id, gone)
      const grow = reduced ? 1 : ease(Math.min(1, (time - born.get(id)!) / 0.45))
      const wideTo = region === id ? 1 : 0
      const wide = reduced ? wideTo : space.get(id)! + (wideTo - space.get(id)!) * Math.min(1, dt * 2.5)
      space.set(id, wide)
      const sc = s.scale * (1 - ease(Math.min(1, gone))) * grow * regionSpace(ease(Math.min(1, wide)))
      island.root.position.set(s.x * UNIT, s.y * T, s.z * T)
      island.root.rotation.y = s.yaw
      island.root.scale.setScalar(Math.max(0.0001, sc))
      // A mobile flight should not keep submitting neighbouring islands while
      // their scale-out animation runs alongside the selected island's zoom.
      island.root.visible = s.visible && sc > 0.01 && (window.innerWidth >= 700 || !region || id === region)
      island.label.visible = false
      if (island.root.visible) island.update(dt, time, region ? (id === region ? 1 : 0) : Math.max(0, 1 - Math.abs(i - pos) * 1.6), yaw)
    }
    if (!flight) {
      if (spinDir && region) yawGoal += spinDir * 1.4 * dt
      yaw += (yawGoal - yaw) * Math.min(1, dt * 16)
      if (Math.abs(yawGoal - yaw) < 1e-4) yaw = yawGoal
    }
    sky.update(dt, time, camera)
    boards.update(dt, time, camera, vw, vh)
    particles.update(dt, camera, vh)
    apply()
    if (region) {
      const base = poseFor(region)
      const far = !flight && (Math.abs(dist - base.dist) > base.dist * 0.08 || target.distanceTo(v3(base.target)) > 4 || turnedAway(yawGoal))
      if (far !== away) {
        away = far
        opts.onMoved(far)
      }
    }
    paper.render(scene, camera)
    raf = requestAnimationFrame(frame)
  }
  const wake = () => {
    if (!raf && !disposed) {
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
  }

  const go = (i: number) => {
    const next = clampIndex(i, N)
    if (next !== index) index = next
    announce()
  }

  // ---- picking
  const ray = new Raycaster()
  const ndc = new Vector2()
  const hitIsland = (x: number, y: number): Island | null => {
    if (region) return null
    ndc.set((x / vw) * 2 - 1, -(y / vh) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const live = islands.filter((i): i is Island => !!i && i.root.visible)
    const hits = ray.intersectObjects(live.flatMap((i) => i.hit), false)
    return hits.length ? (islandBy.get(hits[0].object.userData.id) ?? null) : null
  }
  const what = (x: number, y: number, minRadius: number): Hit | null => {
    const c = boards.pick(x, y, minRadius)
    if (c) return c
    const i = hitIsland(x, y)
    return i ? { kind: 'island', id: i.regionId } : null
  }
  let hoverKey = ''
  let hoverHit: Hit | null = null
  const setHover = (h: Hit | null, x = 0, y = 0, touch = false) => {
    hoverHit = h
    const key = h ? `${h.kind}:${h.id}` : ''
    for (const i of islands) i?.setHover(h?.kind === 'island' && h.id === i.regionId)
    if (key !== hoverKey) {
      hoverKey = key
      boards.hover(h && h.kind !== 'island' ? h : null)
      if (h?.kind === 'island' && !reduced && !touch) {
        const i = islandBy.get(h.id)!
        particles.burst(i.root.localToWorld(new Vector3(0, 70, 0)), null, 'star', 12, 2)
      }
    }
    opts.onHover(h && h.kind !== 'town' ? { hit: h, x, y, touch } : null)
  }

  // ---- pointers: swipe the carousel, or pan the region
  const ptrs = new Map<number, { x: number; y: number }>()
  let downAt = { x: 0, y: 0, t: 0 }
  let travelled = 0
  const sample = (p: { x: number; y: number }, t: number) => {
    pointerSamples.push({ ...p, t })
    pointerSamples = pointerSamples.filter(s => t - s.t <= 120).slice(-24)
  }
  const rect = () => canvas.getBoundingClientRect()
  const local = (e: PointerEvent) => {
    const r = rect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const pan = (dx: number, dy: number) => {
    const k = (2 * dist * Math.tan((camera.fov * Math.PI) / 360)) / vh
    const [mx, mz] = panOnGround(dx, dy, yaw, k, Math.max(0.35, Math.sin(Math.abs(pitch))))
    target.x += mx
    target.z += mz
    const lim = region ? REGION_R * 0.92 * REGION_SPACE : T * 0.75
    const d = Math.hypot(target.x, target.z)
    if (d > lim) {
      target.x *= lim / d
      target.z *= lim / d
    }
  }
  const down = (e: PointerEvent) => {
    canvas.setPointerCapture?.(e.pointerId)
    ptrs.set(e.pointerId, local(e))
    if (ptrs.size === 1) {
      downAt = { ...local(e), t: e.timeStamp }
      travelled = 0
      suppressTap = Math.abs(carouselVelocity) > 0.05 || Math.hypot(panVelocity.x, panVelocity.y) > 2 || Math.abs(pos - index) > 0.015
      stopMomentum()
      pointerSamples = []
      sample(local(e), e.timeStamp)
      dragging = !region
    }
    flight = region ? null : flight
    if (region && pendingPopulate) {
      const id = pendingPopulate
      pendingPopulate = null
      setTimeout(() => { if (!disposed && region === id) populate(id) }, 0)
    }
    wake()
  }
  const move = (e: PointerEvent) => {
    const p = ptrs.get(e.pointerId)
    const now = local(e)
    if (!p) {
      if (e.pointerType === 'mouse') {
        const h = retainHover(hoverHit, what(now.x, now.y, 18), !!hoverHit && hoverHit.kind !== 'island' && boards.near(hoverHit, now.x, now.y))
        setHover(h, now.x, now.y)
        canvas.style.cursor = h ? 'pointer' : 'grab'
      }
      return
    }
    const dx = now.x - p.x
    const dy = now.y - p.y
    if (ptrs.size === 1) {
      travelled += Math.hypot(dx, dy)
      sample(now, e.timeStamp)
      if (!region) {
        if (travelled > 4) {
          const per = Math.min(vw * 0.46, 380)
          pos = Math.min(N - 1, Math.max(0, pos - dx / per))
          setHover(null)
        }
      } else if (travelled > 4) pan(dx, dy)
      p.x = now.x
      p.y = now.y
    } else if (ptrs.size === 2 && region) {
      // two fingers: the middle drags the land, a twist turns the island
      const [a, b] = [...ptrs.values()]
      const before = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const twistBefore = angleBetween(a, b)
      p.x = now.x
      p.y = now.y
      const after = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      pan(after.x - before.x, after.y - before.y)
      const twist = turnDelta(twistBefore, angleBetween(a, b))
      yawGoal += twist
      yaw += twist
      flight = null
      travelled += 10
    }
  }
  const up = (e: PointerEvent) => {
    const had = ptrs.has(e.pointerId)
    const single = ptrs.size === 1
    ptrs.delete(e.pointerId)
    if (e.type === 'pointercancel') {
      if (!had) return
      pointerSamples = []
      suppressTap = false
      if (ptrs.size === 0) {
        stopMomentum()
        dragging = false
        if (!region) index = clampIndex(Math.round(pos), N)
        announce()
      }
      return
    }
    if (!had) return
    if (!single) { pointerSamples = []; return }
    const velocity = velocityFromSamples(pointerSamples, e.timeStamp)
    const now = local(e)
    const tap = !suppressTap && travelled <= 8 && e.timeStamp - downAt.t <= 450
    if (dragging) {
      dragging = false
      if (!tap) {
        carouselVelocity = reduced ? 0 : Math.max(-12, Math.min(12, -velocity.x / Math.min(vw * 0.46, 380)))
        index = projectCarouselIndex(pos, carouselVelocity, N, reduced)
        announce()
        suppressTap = false
        return
      }
      index = clampIndex(Math.round(pos), N)
    }
    if (!tap) {
      suppressTap = false
      if (region && travelled > 4 && !reduced) panVelocity = {
        x: Math.max(-2400, Math.min(2400, velocity.x)),
        y: Math.max(-2400, Math.min(2400, velocity.y)),
      }
      return
    }
    suppressTap = false
    const touch = e.pointerType !== 'mouse'
    const h = what(now.x, now.y, touch ? 28 : 18)
    if (!h) {
      setHover(null)
      return
    }
    if (h.kind === 'island') {
      if (idAt(index) === h.id) opts.onPick({ kind: 'island', id: h.id })
      else go(indexOf(h.id))
      return
    }
    if (h.kind === 'town') {
      const t = boards.positionOf('town', h.id, region ?? undefined)
      if (t) fly(focusPose(scaled(t.local), poseFor(region), 0.42))
      return
    }
    if (touch) setHover(h, now.x, now.y, true)
    opts.onPick(h)
  }
  const leave = () => {
    if (!ptrs.size) setHover(null)
  }
  const wheelKind = createWheelClassifier()
  let wheelAcc = 0
  let wheelAt = 0
  const wheel = (e: WheelEvent) => {
    e.preventDefault()
    if (region) {
      stopMomentum()
      flight = null
      // a mouse wheel turns the island; a touchpad's two-finger scroll still drags the land
      if (wheelKind(e, e.timeStamp) === 'mouse') yawGoal += wheelTurn(e)
      else pan(-e.deltaX, -e.deltaY)
      if (pendingPopulate) { const id = pendingPopulate; pendingPopulate = null; setTimeout(() => { if (!disposed && region === id) populate(id) }, 0) }
    } else {
      wheelAcc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      if (Math.abs(wheelAcc) > 50 && performance.now() - wheelAt > 260) {
        go(index + Math.sign(wheelAcc))
        wheelAcc = 0
        wheelAt = performance.now()
      }
    }
    wake()
  }
  const key = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest?.('input, textarea')) return
    const k = e.key
    if (!region) {
      if (k === 'ArrowLeft') go(index - 1)
      else if (k === 'ArrowRight') go(index + 1)
      else if (k === 'Enter') opts.onPick({ kind: 'island', id: idAt(index) })
      else return
    } else {
      const step = 40
      if (e.shiftKey && (k === 'ArrowLeft' || k === 'ArrowRight')) yawGoal += k === 'ArrowLeft' ? -Math.PI / 12 : Math.PI / 12
      else if (k === 'ArrowLeft') pan(step, 0)
      else if (k === 'ArrowRight') pan(-step, 0)
      else if (k === 'ArrowUp') pan(0, step)
      else if (k === 'ArrowDown') pan(0, -step)
      else if (k === '0') fly(poseFor(region))
      else return
      flight = null
      if (pendingPopulate) { const id = pendingPopulate; pendingPopulate = null; setTimeout(() => { if (!disposed && region === id) populate(id) }, 0) }
    }
  }
  const ctx = (e: Event) => e.preventDefault()
  const lost = (e: Event) => {
    e.preventDefault()
    opts.onLost()
  }
  const visible = () => {
    if (!document.hidden) wake()
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('pointerleave', leave)
  canvas.addEventListener('wheel', wheel, { passive: false })
  canvas.addEventListener('contextmenu', ctx)
  // Safari's touchpad twist (the same turn as two fingers on a touchscreen)
  let gestureStart = 0
  const gestureBegin = (e: Event) => { e.preventDefault(); gestureStart = yawGoal }
  const gestureTurn = (e: Event) => {
    e.preventDefault()
    if (!region) return
    flight = null
    yawGoal = gestureStart + ((e as any).rotation * Math.PI) / 180
    wake()
  }
  canvas.addEventListener('gesturestart', gestureBegin)
  canvas.addEventListener('gesturechange', gestureTurn)
  canvas.addEventListener('webglcontextlost', lost)
  window.addEventListener('keydown', key)
  document.addEventListener('visibilitychange', visible)
  const observer = new ResizeObserver(() => fit())
  observer.observe(canvas)
  fit()
  home = overviewPose(aspect)
  target.copy(v3(home.target))
  dist = home.dist
  pitch = home.pitch
  announce()
  // Material variants are compiled once every island exists (see stageIslands),
  // in parallel where supported, instead of stalling the first zoom.
  // The first frame is painted before the first island starts to build.
  wake()
  requestAnimationFrame(() => later(stageIslands))

  return {
    setActive(id) {
      go(indexOf(id))
      wake()
    },
    async setRegion(id) {
      region = id
      pendingPopulate = null
      setHover(null)
      boards.setActive(id)
      if (id) {
        index = indexOf(id)
        pos = index
        announce()
        if (reduced) populate(id)
        else pendingPopulate = id
        if (!reduced && window.innerWidth >= 700) {
          const c = v3([0, 40, 0])
          for (let k = 0; k < 4; k++) particles.burst(c.clone().add(new Vector3(0, k * 14, 0)), ['#ffffff', '#e4f3ff', '#ffd9ec'], 'dot', burstCount / 4, window.innerWidth < 700 ? burstSpeed : 5 + k)
        }
      }
      home = poseFor(id)
      fly(home)
      wake()
    },
    setFilters(f) {
      filters = f
      boards.setFilters(f)
    },
    setChallengeState(keys) {
      boards.setChallengeState(challengeStates(keys), keys)
    },
    setOwned(next) {
      const same = next.size === owned.size && [...next].every((i) => owned.has(i))
      owned = next
      boards.setOwned(next)
      if (!same && region) populate(region)
    },
    refreshDefeated() {
      if (region) populate(region)
    },
    focus(kind, id, regionId) {
      const at = boards.positionOf(kind, id, regionId)
      if (!at) return
      fly(focusPose(scaled(at.local), poseFor(at.island), 0.4))
    },
    select: (hit) => boards.select(hit),
    artOf: (pokemonId) => boards.artOf(pokemonId),
    resetView() {
      fly(poseFor(region))
    },
    rotateBy(rad) {
      if (!region) return
      flight = null
      yawGoal += rad
      wake()
    },
    spin(dir) {
      spinDir = region ? dir : 0
      if (dir) flight = null
      wake()
    },
    resize: fit,
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      clearTimeout(slotTimer)
      if (stageIdle) (window as any).cancelIdleCallback(stageTimer)
      else clearTimeout(stageTimer as any)
      observer.disconnect()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
      canvas.removeEventListener('pointerleave', leave)
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('contextmenu', ctx)
      canvas.removeEventListener('gesturestart', gestureBegin)
      canvas.removeEventListener('gesturechange', gestureTurn)
      canvas.removeEventListener('webglcontextlost', lost)
      window.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visible)
      boards.dispose()
      particles.dispose()
      for (const island of islands) island?.dispose()
      sky.dispose()
      paper.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
void SPACING
