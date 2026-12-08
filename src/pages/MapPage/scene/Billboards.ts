import {
  AdditiveBlending, CanvasTexture, Color, DoubleSide, Group, RingGeometry, SRGBColorSpace, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Sprite,
  SpriteMaterial, Texture, TextureLoader, Vector3,
} from 'three'
import { getPokemonImage, getPokemonSprite } from 'pages/PokemonPage/navigation.mjs'
import { TYPE_DATA } from '../../../components/pokemon-page/type-data.mjs'
import { typesOf } from '../../../components/pokemon-page/type-index.mjs'
import { auraOf, textureBudget, visibleKinds } from '../billboardState.mjs'
import { challengeCueGeometry, challengeMarker, challengeVisual, markerGlyph } from './challengeMarker.mjs'
import { declutterLimits, declutterOnScreen, pickNearest, spriteLimits, spriteScale } from '../framing.mjs'
import { scheduleSpread } from './spreadScheduler.mjs'
import { portraitSvg } from '../portrait.mjs'
import { characterSticker } from '../characterStickers.mjs'
import { hashSeed, makeRng } from '../rng.mjs'
import { tierOf } from '../tiers.mjs'
import { INK, biasDepth, outlineMaterial, pillTexture } from './flat'
import type { Island } from './Island'
import type { Particles } from './Particles'

export type Filters = { pokemon: boolean; npc: boolean; gym: boolean }
type Kind = 'pokemon' | 'npc' | 'gym' | 'town'
export type Hit = { kind: Kind | 'island'; id: string }
type Item = {
  kind: Kind
  id: string
  island: Island
  group: Group
  sprite: Sprite
  line: Sprite
  shadow: Mesh
  bias: { value: number }
  aura?: Sprite
  challengeRing?: Mesh
  challengeIcon?: Sprite
  challenge?: 'open' | 'locked' | 'won' | null
  gymKind?: string
  accentColour?: string
  pos: [number, number, number]
  size: number
  ratio: number
  priority: number
  phase: number
  fade: number
  want: number
  hover: number
  age: number
  pokemonId?: number
  colours: string[]
  px: number
  sx: number
  sy: number
  depth: number
}

const AURA: Record<string, string> = { pseudo: '#b58cff', legendary: '#ffd24a', mythical: '#ff7aa8' }
const RANK: Record<string, number> = { mythical: 40, legendary: 34, pseudo: 28, veryRare: 18, rare: 8, uncommon: 4, common: 0 }
const MAX_TEXTURES = 260
const ART_PX = 256

export type Billboards = ReturnType<typeof createBillboards>

export function createBillboards(islands: Map<string, Island>, particles: Particles, opts: { reduced: boolean }) {
  const loader = new TextureLoader()
  loader.setCrossOrigin('anonymous')
  const cache = new Map<string, Texture>()
  const busy = new Map<string, Promise<Texture | null>>()
  const items = new Map<string, Item>()
  const byRegion = new Map<string, Item[]>()
  const generations = new Map<string, number>()
  const spawns = new Map<string, { rolled: Record<string, number[]>; npcs: any[]; gyms: any[] }>()
  let owned = new Set<number>()
  let shown = visibleKinds({ pokemon: true, npc: true, gym: true })
  let alive = true
  let active: string | null = null
  let frame = 0
  let hovered: Item | null = null
  let selected: Item | null = null
  let challengeStates = new Map<string, { need: string } | null>()
  let defeatedSet = new Set<string>()
  const challengeRingGeo = new RingGeometry(0.78, 1, 40)
  const shadowGeo = new PlaneGeometry(1, 1)
  const glowTex = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, 'rgba(255,255,255,1)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 64, 64)
    return new CanvasTexture(c)
  })()
  const placeholder = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 96
    const g = c.getContext('2d')!
    g.fillStyle = '#ffffff'
    g.strokeStyle = INK
    g.lineWidth = 6
    g.beginPath()
    g.arc(48, 48, 38, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    g.fillStyle = INK
    g.font = '800 52px system-ui'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('?', 48, 52)
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    return t
  })()

  const remember = (key: string, tex: Texture) => {
    cache.set(key, tex)
    if (cache.size > MAX_TEXTURES) {
      const oldest = cache.keys().next().value as string
      cache.get(oldest)?.dispose()
      cache.delete(oldest)
    }
  }
  const textureJobs: (() => void)[] = []
  let textureFrame = 0
  const drainTextures = () => {
    textureFrame = 0
    if (!alive) { textureJobs.splice(0).forEach(run => run()); return }
    textureJobs.shift()?.()
    if (textureJobs.length) textureFrame = requestAnimationFrame(drainTextures)
  }
  const textureTurn = () => new Promise<void>(resolve => {
    textureJobs.push(resolve)
    if (!textureFrame) textureFrame = requestAnimationFrame(drainTextures)
  })
  const load = (key: string, urls: string[]) => {
    const hit = cache.get(key)
    if (hit) return Promise.resolve(hit)
    const run = busy.get(key)
    if (run) return run
    const task = (async () => {
      for (const url of urls) {
        try {
          const tex = await loader.loadAsync(url)
          await textureTurn()
          if (!alive) {
            tex.dispose()
            return null
          }
          const src = tex.image as HTMLImageElement
          const k = Math.min(1, ART_PX / Math.max(src.width, src.height))
          const c = document.createElement('canvas')
          c.width = Math.max(1, Math.round(src.width * k))
          c.height = Math.max(1, Math.round(src.height * k))
          c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height)
          tex.dispose()
          const small = new CanvasTexture(c)
          small.anisotropy = 4
          small.colorSpace = SRGBColorSpace
          remember(key, small)
          if (key.startsWith('p:')) {
            const id = Number(key.slice(2))
            // Reuse the already-loaded source for cards. Encoding every decoded
            // portrait to PNG competes with the camera flight on mobile.
            artUrls.set(id, src.currentSrc || src.src)
            if (artUrls.size > 80) {
              const oldest = artUrls.keys().next().value as number
              artUrls.delete(oldest)
            }
          }
          return small
        } catch {
          // next source
        }
      }
      return null
    })()
    busy.set(key, task)
    task.finally(() => busy.delete(key))
    return task
  }
  const portrait = (look: any): Promise<Texture | null> => {
    const key = `look:${JSON.stringify(look)}`
    const hit = cache.get(key)
    if (hit) return Promise.resolve(hit)
    return new Promise((resolve) => {
      const img = new Image()
      const url = URL.createObjectURL(new Blob([portraitSvg(look, 192)], { type: 'image/svg+xml' }))
      img.onload = () => {
        URL.revokeObjectURL(url)
        if (!alive) return resolve(null)
        const c = document.createElement('canvas')
        c.width = 192
        c.height = 234
        c.getContext('2d')!.drawImage(img, 0, 0, 192, 234)
        const tex = new CanvasTexture(c)
        tex.colorSpace = SRGBColorSpace
        remember(key, tex)
        resolve(tex)
      }
      img.onerror = () => {
        URL.revokeObjectURL(url)
        resolve(null)
      }
      img.src = url
    })
  }

  const skin = (it: Item, tex: Texture | null) => {
    if (!alive) return
    const t = tex ?? placeholder
    ;(it.sprite.material as SpriteMaterial).map = t
    ;(it.line.material as SpriteMaterial).map = t
    ;(it.sprite.material as SpriteMaterial).needsUpdate = true
    ;(it.line.material as SpriteMaterial).needsUpdate = true
    const img = t.image as { width: number; height: number }
    it.ratio = img.width / img.height
    it.want = 1
  }

  const enamelPinTexture = (glyph: string, accent: string) => {
    const iconKey = `enamel:${glyph}:${accent}`
    let iconTex = cache.get(iconKey)
    if (iconTex) return iconTex
    const c = document.createElement('canvas')
    c.width = c.height = 96
    const ctx = c.getContext('2d')!
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const drawStar = (cx: number, cy: number, r: number, pts: number, fill: string) => {
      ctx.fillStyle = fill
      ctx.beginPath()
      for (let i = 0; i < pts * 2; i++) {
        const rad = i % 2 === 0 ? r : r * 0.48
        const a = (i * Math.PI) / pts - Math.PI / 2
        if (i === 0) ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
        else ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
      }
      ctx.closePath()
      ctx.fill()
    }
    if (glyph === 'medal') {
      // Earned NPC victory ribbon medal (never a fake title)
      ctx.fillStyle = '#2fa872'
      ctx.strokeStyle = '#3b2a52'
      ctx.lineWidth = 5
      ctx.beginPath(); ctx.moveTo(30, 56); ctx.lineTo(24, 84); ctx.lineTo(42, 74); ctx.lineTo(48, 56); ctx.closePath(); ctx.fill(); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(66, 56); ctx.lineTo(72, 84); ctx.lineTo(54, 74); ctx.lineTo(48, 56); ctx.closePath(); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#ffd24a'
      ctx.beginPath(); ctx.arc(48, 42, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#fff8dc'
      ctx.beginPath(); ctx.arc(48, 42, 16, 0, Math.PI * 2); ctx.fill()
      drawStar(48, 42, 11, 5, '#f29f24')
    } else if (glyph === 'badge' || glyph === 'stamp') {
      // Earned Gym badge or Elite4/Champion gold seal
      const fill = glyph === 'stamp' ? '#e8505b' : accent
      ctx.fillStyle = '#ffd24a'
      ctx.strokeStyle = '#3b2a52'
      ctx.lineWidth = 5
      ctx.beginPath()
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? 32 : 27
        const a = (i * Math.PI) / 4 - Math.PI / 8
        if (i === 0) ctx.moveTo(48 + Math.cos(a) * r, 48 + Math.sin(a) * r)
        else ctx.lineTo(48 + Math.cos(a) * r, 48 + Math.sin(a) * r)
      }
      ctx.closePath(); ctx.fill(); ctx.stroke()
      ctx.fillStyle = fill
      ctx.beginPath(); ctx.arc(48, 48, 19, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = '#fff8e6'; ctx.lineWidth = 3; ctx.stroke()
      drawStar(48, 48, glyph === 'stamp' ? 12 : 10, glyph === 'stamp' ? 6 : 4, '#fff9db')
    } else if (glyph === 'subdued') {
      // Subdued muted enamel pin for locked leaders (no lock icon)
      ctx.fillStyle = '#8b8399'
      ctx.strokeStyle = '#474054'
      ctx.lineWidth = 5
      ctx.beginPath(); ctx.arc(48, 48, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#d2ccd8'
      ctx.beginPath(); ctx.roundRect(36, 45, 24, 6, 3); ctx.fill()
    } else {
      // Open challenge: warm gold-rimmed enamel emblem with profession/type color core
      ctx.fillStyle = accent
      ctx.strokeStyle = '#fff8dc'
      ctx.lineWidth = 6
      ctx.beginPath(); ctx.arc(48, 48, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.strokeStyle = '#3b2a52'
      ctx.lineWidth = 3.5
      ctx.stroke()
      drawStar(48, 48, glyph === 'type' ? 12 : 10, 4, '#ffffff')
    }
    iconTex = new CanvasTexture(c)
    iconTex.colorSpace = SRGBColorSpace
    remember(iconKey, iconTex)
    return iconTex
  }

  const make = (kind: Kind, id: string, island: Island, pos: [number, number, number], size: number, extra: { pokemonId?: number; priority: number; ring?: boolean; aura?: string; colours: string[]; gymKind?: string }) => {
    const group = new Group()
    group.position.set(pos[0], pos[1], pos[2])
    const sprite = new Sprite(new SpriteMaterial({ map: placeholder, transparent: true, depthWrite: false, alphaTest: 0.02, opacity: 0 }))
    const line = new Sprite(outlineMaterial(placeholder as any))
    const bias = { value: 0 }
    biasDepth(sprite.material as SpriteMaterial, bias)
    biasDepth(line.material as SpriteMaterial, bias, true)
    ;(line.material as SpriteMaterial).opacity = 0
    sprite.renderOrder = 6
    line.renderOrder = 5
    sprite.userData = line.userData = { kind, id }
    const shadow = new Mesh(shadowGeo, new MeshBasicMaterial({ map: glowTex, color: '#3b2a52', transparent: true, opacity: 0.28, depthWrite: false }))
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.2
    group.add(line, sprite, shadow)
    const challenge = challengeMarker(kind, id, challengeStates, defeatedSet)
    const accentColour = extra.colours?.[0] ?? '#ffd24a'
    const it: Item = {
      kind, id, island, group, sprite, line, shadow, bias, pos, size, ratio: 1, priority: extra.priority, phase: makeRng(hashSeed(id))() * 6.28,
      fade: 0, want: 0, hover: 0, age: 9, pokemonId: extra.pokemonId, colours: extra.colours, px: 40, sx: 0, sy: 0, depth: 0, challenge,
      gymKind: extra.gymKind, accentColour,
    }
    if (challenge) {
      const glyph = markerGlyph(challenge, kind, extra.gymKind)!
      const iconTex = enamelPinTexture(glyph, accentColour)
      const ringColor = challenge === 'locked' ? '#625b69' : challenge === 'won' ? '#58c98a' : '#ffd24a'
      const ring = new Mesh(challengeRingGeo, new MeshBasicMaterial({ color: ringColor, transparent: true, opacity: challenge === 'locked' ? 0.18 : 0.48, depthWrite: false, side: DoubleSide }))
      ring.rotation.x = -Math.PI / 2
      ring.position.y = 0.28
      ring.scale.setScalar(size * 1.04)
      ring.renderOrder = 4
      const marker = new Sprite(new SpriteMaterial({ map: iconTex, transparent: true, depthWrite: false, depthTest: false, alphaTest: 0.02, opacity: 0.94 }))
      marker.userData.challengeMark = challenge
      marker.position.set(size * 0.34, size * 0.92, 0)
      marker.scale.setScalar(size * 0.48)
      marker.renderOrder = 8
      group.add(ring, marker)
      it.challengeRing = ring
      it.challengeIcon = marker
    }
    if (extra.aura && auraOf(extra.aura) !== 'none') {
      const aura = new Sprite(new SpriteMaterial({ map: glowTex, color: AURA[extra.aura], transparent: true, depthWrite: false, opacity: 0.55, blending: AdditiveBlending }))
      aura.position.y = size * 0.5
      aura.userData.aura = extra.aura
      group.add(aura)
      it.aura = aura
    }
    island.inner.add(group)
    items.set(`${kind}:${id}`, it)
    return it
  }
  const clear = (regionId: string) => {
    for (const it of byRegion.get(regionId) ?? []) {
      // a newer build may already own this key: drop only our own entry
      if (items.get(`${it.kind}:${it.id}`) === it) items.delete(`${it.kind}:${it.id}`)
      if (hovered === it) hovered = null
      if (selected === it) selected = null
      it.group.removeFromParent()
      ;(it.sprite.material as SpriteMaterial).dispose()
      ;(it.line.material as SpriteMaterial).dispose()
      ;(it.shadow.material as MeshBasicMaterial).dispose()
      if (it.challengeRing) (it.challengeRing.material as MeshBasicMaterial).dispose()
      if (it.challengeIcon) (it.challengeIcon.material as SpriteMaterial).dispose()
      ;(it.aura?.material as SpriteMaterial | undefined)?.dispose()
    }
    byRegion.delete(regionId)
  }

  // characters stand around their habitat's edge, well apart from each other
  const spot = (island: Island, zone: { x: number; y: number; z: number; r: number; kind: string }, i: number, n: number): [number, number, number] => {
    const rng = makeRng(hashSeed(island.regionId, zone.x, i))
    const water = zone.kind === 'sea' || zone.kind === 'lake'
    const a = (i / Math.max(1, n)) * Math.PI * 2 + rng() * 0.5 + zone.x
    const d = zone.r * (water ? 0.45 : 1.05) + zone.r * (water ? 0.35 : 0.55) * rng()
    const x = zone.x + Math.cos(a) * d
    const z = zone.z + Math.sin(a) * d
    return [x, water ? zone.y + 0.5 : island.groundAt(x, z), z]
  }

  const build = async (regionId: string) => {
    const island = islands.get(regionId)
    const sp = spawns.get(regionId)
    if (!island || !sp) return
    const buildGeneration = (generations.get(regionId) ?? 0) + 1
    generations.set(regionId, buildGeneration)
    clear(regionId)
    const made: Item[] = []
    const all = Object.entries(sp.rolled).flatMap(([zone, ids]) => ids.map((id) => ({ id, zone })))
    const keep = new Set(textureBudget(all.map((x) => x.id), 400, owned))
    const yieldFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    // Register the in-progress batch so switching regions can clear it too.
    byRegion.set(regionId, made)
    for (const [k, { id, zone }] of all.entries()) {
      if (k % 2 === 0) {
        await yieldFrame()
        if (!alive || generations.get(regionId) !== buildGeneration || active !== regionId) return
      }
      const z = island.zones[zone]
      if (!z) continue
      const sibs = sp.rolled[zone]
      const tier = tierOf(id)
      const types = typesOf(id) as string[]
      const colours = types.map((t) => (TYPE_DATA as any)[t]?.color).filter(Boolean)
      const it = make('pokemon', `${id}@${zone}`, island, spot(island, z, sibs.indexOf(id), sibs.length), tier === 'legendary' || tier === 'mythical' ? 30 : 23, {
        pokemonId: id, priority: 20 + RANK[tier] + (owned.has(id) ? 40 : 0), aura: tier, colours: colours.length ? colours : ['#ffd24a'],
      })
      it.group.userData.water = /^(lake|sea)/.test(zone)
      it.group.visible = shown.has('pokemon')
      if (keep.has(k)) load(`p:${id}`, [getPokemonImage(id), getPokemonSprite(id)]).then((t) => skin(it, t))
      else skin(it, null)
      made.push(it)
    }
    for (const [i, n] of sp.npcs.entries()) {
      if (i % 2 === 0) {
        await yieldFrame()
        if (!alive || generations.get(regionId) !== buildGeneration || active !== regionId) return
      }
      const it = make('npc', n.id, island, [n.x, island.groundAt(n.x, n.z), n.z], 24, { priority: 10, colours: ['#ff7aa8', '#ffd24a', '#5fe3b4', '#7ac8ff'] })
      it.group.visible = shown.has('npc')
      const url = characterSticker('npc', n.cls ?? n.look?.cls)
      if (url) load(`character:npc:${n.cls ?? n.look?.cls}`, [url]).then(async t => skin(it, t ?? await portrait(n.look)))
      else portrait(n.look).then((t) => skin(it, t))
      made.push(it)
    }
    for (const [i, g] of sp.gyms.entries()) {
      await yieldFrame()
      if (!alive || generations.get(regionId) !== buildGeneration || active !== regionId) return
      const town = island.towns.find((t) => t.id === g.town)
      if (!town) continue
      const side = g.kind === 'champion' || g.kind === 'elite4' ? i : 0
      const x = town.x + 34 + side * 8
      const z = town.z + 8 + side * 4
      const c = (TYPE_DATA as any)[g.type]?.color ?? '#ffd24a'
      const it = make('gym', g.id, island, [x, island.groundAt(x, z), z], 27, { priority: 100 - (g.kind === 'gym' || g.kind === 'kahuna' ? 0 : 30), colours: [c, '#ffffff'], gymKind: g.kind })
      it.group.visible = shown.has('gym')
      const url = characterSticker('gym', g.id)
      if (url) load(`character:gym:${g.id}`, [url]).then(async t => skin(it, t ?? await portrait(g.look)))
      else portrait(g.look).then((t) => skin(it, t))
      made.push(it)
    }
    // town name pills
    island.towns.forEach((town) => {
      const { tex, ratio } = pillTexture(town.name, { size: 30, accent: town.gym ? '#ff7aa8' : '#5fe3b4' })
      const it = make('town', town.id, island, [town.x, town.y + 0.5, town.z], 12, { priority: 12, colours: ['#ffd24a'] })
      ;(it.sprite.material as SpriteMaterial).map = tex
      ;(it.sprite.material as SpriteMaterial).needsUpdate = true
      it.group.remove(it.line, it.shadow)
      it.ratio = ratio
      // Town tags are not drawn: the item only gives the camera a point to fly to (positionOf).
      it.group.visible = false
      it.want = 0
      made.push(it)
    })
    // nobody stands on anybody: push the movers apart, towns and landmark stay put
    const movers = made.filter((it) => it.kind !== 'town')
    const fixed = island.towns.map((t) => ({ x: t.x, z: t.z, r: 20, fixed: true }))
    const pts = await scheduleSpread(
      [...fixed, ...movers.map((it) => ({ x: it.pos[0], z: it.pos[2], r: it.size * 0.62, clamp: (p: { x: number; z: number }) => island.keepOnLand(p.x, p.z, it.kind === 'pokemon' && it.group.userData.water) }))],
      { iterations: 160, yieldEvery: 1, schedule: work => requestAnimationFrame(work) },
    )
    if (!alive || generations.get(regionId) !== buildGeneration || active !== regionId) {
      for (const it of made) {
        // a newer build owns these keys now: never delete its entries (that left nothing clickable)
        if (items.get(`${it.kind}:${it.id}`) === it) items.delete(`${it.kind}:${it.id}`)
        it.group.removeFromParent()
        ;(it.sprite.material as SpriteMaterial).dispose()
        ;(it.line.material as SpriteMaterial).dispose()
        ;(it.shadow.material as MeshBasicMaterial).dispose()
        if (it.challengeRing) (it.challengeRing.material as MeshBasicMaterial).dispose()
        if (it.challengeIcon) (it.challengeIcon.material as SpriteMaterial).dispose()
        ;(it.aura?.material as SpriteMaterial | undefined)?.dispose()
      }
      return
    }
    movers.forEach((it, i) => {
      const p = pts[fixed.length + i]
      it.pos = [p.x, it.group.userData.water ? it.pos[1] : island.groundAt(p.x, p.z), p.z]
      it.group.position.set(it.pos[0], it.pos[1], it.pos[2])
    })
    byRegion.set(regionId, made)
  }

  const artUrls = new Map<number, string>()
  const tmp = new Vector3()
  const colourOf = (it: Item) => it.colours[Math.floor(Math.random() * it.colours.length)]

  return {
    setActive(region: string | null) {
      active = region
      for (const key of [...byRegion.keys()]) if (key !== region) clear(key)
    },
    setFilters(f: Filters) {
      shown = visibleKinds(f)
      for (const it of items.values()) if (it.kind !== 'town') it.group.visible = shown.has(it.kind)
    },
    setChallengeState(next: Map<string, { need: string } | null>, defeatedKeys?: Iterable<string>) {
      challengeStates = next
      if (defeatedKeys) defeatedSet = new Set(defeatedKeys)
      for (const it of items.values()) {
        if (it.kind !== 'gym' && it.kind !== 'npc') continue
        it.challenge = challengeMarker(it.kind, it.id, challengeStates, defeatedSet)
        if (it.challengeRing) {
          const mat = it.challengeRing.material as MeshBasicMaterial
          mat.color.set(it.challenge === 'locked' ? '#625b69' : it.challenge === 'won' ? '#58c98a' : '#ffd24a')
          mat.opacity = it.challenge === 'locked' ? 0.18 : 0.48
        }
        if (it.challengeIcon) {
          const glyph = markerGlyph(it.challenge, it.kind, it.gymKind)!
          const tex = enamelPinTexture(glyph, it.accentColour ?? '#ffd24a')
          const mat = it.challengeIcon.material as SpriteMaterial
          if (tex && mat.map !== tex) { mat.map = tex; mat.needsUpdate = true }
          mat.opacity = it.challenge === 'locked' ? 0.62 : 0.98
          it.challengeIcon.userData.challengeMark = it.challenge
        }
      }
    },
    setOwned(next: Set<number>) {
      owned = next
    },
    populate(regionId: string, rolled: Record<string, number[]>, npcs: any[], gyms: any[]) {
      spawns.set(regionId, { rolled, npcs, gyms })
      build(regionId)
    },
    positionOf(kind: string, id: string, regionId?: string) {
      const pool = regionId ? (byRegion.get(regionId) ?? []) : [...items.values()]
      const it = pool.find((x) => x.kind === kind && x.id.split('@')[0] === id)
      if (!it) return null
      const w = it.group.getWorldPosition(new Vector3())
      return { island: it.island.regionId, local: it.pos, world: [w.x, w.y, w.z] as [number, number, number] }
    },
    /** Marks the clicked character (null clears it): it keeps a gold outline, a ring underfoot and a gentle bounce. */
    select(h: Hit | null) {
      const it = h && h.kind !== 'town' ? ([...items.values()].find((v) => v.kind === h.kind && (h.kind === 'pokemon' ? v.id.split('@')[0] === h.id : v.id === h.id) && v.island.regionId === active) ?? null) : null
      selected = it
    },
    /** True while a screen point is still within reach of a hit's sprite, jump and bob included. */
    near(h: Hit, x: number, y: number): boolean {
      const it = [...items.values()].find((v) => v.kind === h.kind && (h.kind === 'pokemon' ? v.id.split('@')[0] === h.id : v.id === h.id) && v.island.regionId === active)
      return !!it && it.group.visible && Math.hypot(it.sx - x, it.sy - y) <= it.px * 0.8
    },
    /** Reuse the loaded portrait source without encoding it again during camera motion. */
    artOf(pokemonId: number): string | null {
      return artUrls.get(pokemonId) ?? null
    },
    /** The character under a screen point (a fingertip gets a generous radius). */
    pick(x: number, y: number, minRadius: number): Hit | null {
      const live = [...items.values()].filter((it) => it.island.regionId === active && it.group.visible && it.fade > 0.45 && it.want > 0)
      const i = pickNearest(live.map((it) => ({ x: it.sx, y: it.sy, r: it.px / 2, depth: it.depth })), { x, y }, minRadius)
      return i < 0 ? null : { kind: live[i].kind, id: live[i].kind === 'pokemon' ? live[i].id.split('@')[0] : live[i].id }
    },
    hover(h: Hit | null) {
      const key = h ? `${h.kind}:${h.kind === 'pokemon' ? '' : h.id}` : ''
      const it = h ? ([...items.values()].find((x) => x.kind === h.kind && (h.kind === 'pokemon' ? x.id.split('@')[0] === h.id : x.id === h.id) && x.island.regionId === active) ?? null) : null
      void key
      if (it === hovered) return
      if (hovered) hovered.hover = 0
      hovered = it
      if (it && it.kind !== 'town') {
        it.hover = 1
        it.age = 0
        if (!opts.reduced) {
          const at = it.group.getWorldPosition(tmp).clone()
          at.y += it.size * it.island.root.scale.x * 0.7
          particles.burst(at, it.kind === 'pokemon' ? it.colours : null, it.pokemonId != null && owned.has(it.pokemonId) ? 'heart' : 'star', 9, 0.9)
        }
        if (it.island.zones) {
          const z = it.id.split('@')[1]
          if (z) it.island.shake(z)
        }
      }
    },
    update(dt: number, t: number, camera: PerspectiveCamera, vw: number, vh: number) {
      frame++
      const limits = spriteLimits(vw)
      const live = active ? (byRegion.get(active) ?? []) : []
      for (const it of live) {
        it.island.root.updateWorldMatrix(true, false)
        const rs = it.island.root.scale.x
        it.group.getWorldPosition(tmp)
        const dist = camera.position.distanceTo(tmp)
        const base = it.kind === 'town' ? 12 : it.size
        const lim = it.kind === 'town' ? { minPx: 24, maxPx: 38 } : limits
        const w = spriteScale({ base: base * rs, dist, fovDeg: camera.fov, viewportH: vh, ...lim }) / rs
        const sel = it === selected ? 1 : 0
        const hv = it.hover
        const age = it.age
        it.age += dt
        const jump = opts.reduced || it.kind === 'town' ? 0 : hv ? Math.abs(Math.sin(age * 9)) * Math.exp(-age * 1.1) * w * 0.55 + w * 0.08 : 0
        const idle = opts.reduced || it.kind === 'town' ? 0 : Math.sin(t * 2 + it.phase) * w * 0.025
        const squash = hv && !opts.reduced ? 1 - Math.sin(age * 18) * Math.exp(-age * 4) * 0.12 : 1 + Math.sin(t * 2 + it.phase) * 0.012
        const flipX = it.kind === 'npc' && hv && !opts.reduced ? Math.cos(Math.min(age, 0.9) * 7) : 1
        const lift = sel && !opts.reduced ? Math.abs(Math.sin(t * 4)) * w * 0.12 : 0
        const h = w * squash * (1 + Math.max(hv, sel * 0.6) * 0.08)
        const wd = w * it.ratio * (it.kind === 'town' ? 1 : 1) / squash * (1 + Math.max(hv, sel * 0.6) * 0.08)
        it.bias.value = h * rs * 0.55
        it.sprite.center.set(0.5, 0)
        it.line.center.set(0.5, 0.02)
        it.sprite.scale.set(wd * flipX, h, 1)
        const grow = 1.1 + Math.max(hv, sel) * 0.1 + sel * 0.06
        it.line.scale.set(wd * flipX * grow, h * grow, 1)
        it.sprite.position.y = it.line.position.y = jump + lift + idle + (it.kind === 'town' ? w * 1.4 : 0)
        const lm = it.line.material as SpriteMaterial
        ;(lm.userData.uOutline.value as Color).set(sel ? '#ffb800' : hv ? '#ffe27a' : '#ffffff')
        const pulse = sel ? 1 + (opts.reduced ? 0 : Math.sin(t * 5) * 0.08) : 1
        it.shadow.scale.set(wd * (sel ? 1.15 : 0.8) * pulse, wd * (sel ? 0.6 : 0.42) * pulse, 1)
        const shm = it.shadow.material as MeshBasicMaterial
        shm.color.set(sel ? '#ffb800' : '#3b2a52')
        shm.opacity = sel ? 0.55 : 0.28 * (1 - Math.min(1, jump / (w * 0.7)) * 0.5)
        it.sprite.rotation.z = hv && !opts.reduced ? Math.sin(age * 14) * 0.14 * Math.exp(-age * 2) : opts.reduced ? 0 : it.kind === 'npc' ? Math.sin(t * 1.4 + it.phase) * 0.025 : 0
        if (it.challengeRing && it.challengeIcon) {
          const visual = challengeVisual(it.challenge!, opts.reduced, t * 2.5 + it.phase)
          const cue = challengeCueGeometry(w, h, it.challenge!)
          it.challengeRing.scale.setScalar(cue.ringScale)
          it.challengeRing.position.y = 0.28 + (it.challenge === 'open' && !opts.reduced ? Math.sin(t * 2.5 + it.phase) * 0.08 : 0)
          ;(it.challengeRing.material as MeshBasicMaterial).opacity = visual.ringOpacity * it.fade
          it.challengeIcon.position.set(cue.iconX, cue.iconY, 0)
          it.challengeIcon.scale.setScalar(cue.iconScale)
          ;(it.challengeIcon.material as SpriteMaterial).opacity = visual.iconOpacity * it.fade
        }
        if (it.aura) {
          const k = opts.reduced ? 1 : 0.7 + 0.3 * Math.sin(t * 2.4 + it.phase)
          ;(it.aura.material as SpriteMaterial).opacity = (0.3 + 0.3 * k) * it.fade
          it.aura.scale.setScalar(wd * (it.aura.userData.aura === 'pseudo' ? 1.5 : 2))
          it.aura.position.y = h * 0.5
          if (it.aura.userData.aura === 'mythical' && !opts.reduced) (it.aura.material as SpriteMaterial).color.setHSL((t * 0.2 + it.phase) % 1, 0.8, 0.7)
        }
        // screen position, for crowding and picking
        tmp.y += (h * rs) / 2 + jump * rs
        const p = tmp.clone().project(camera)
        it.sx = ((p.x + 1) / 2) * vw
        it.sy = ((1 - p.y) / 2) * vh
        it.depth = p.z
        it.px = (h * rs * vh) / (2 * dist * Math.tan((camera.fov * Math.PI) / 360))
        it.fade += (it.want - it.fade) * Math.min(1, dt * 7)
        ;(it.sprite.material as SpriteMaterial).opacity = it.fade
        lm.opacity = it.fade
        // Opacity zero does not remove a WebGL draw call. Keep the item in the
        // picking/declutter model, but stop submitting its hidden visual parts.
        const drawn = it.fade > 0.01 && it.group.visible
        it.sprite.visible = drawn
        it.line.visible = drawn
        it.shadow.visible = drawn
        if (it.aura) it.aura.visible = drawn
        if (it.challengeRing) it.challengeRing.visible = drawn
        if (it.challengeIcon) it.challengeIcon.visible = drawn
      }
      // Thin out whatever lands on top of something more important. Only what is on screen competes for the
      // budget: otherwise the top-priority characters elsewhere on the island used it all up and panning
      // showed few or no Pokémon.
      if (frame % 4 === 0 && live.length) {
        const pts = live.map((it) => ({ x: it.sx, y: it.sy, size: it.px, depth: it.depth, hidden: !it.group.visible, priority: it.priority + (it === hovered ? 1000 : 0) }))
        const { gap, max } = declutterLimits(vw)
        const keep = declutterOnScreen(pts, { w: vw, h: vh, margin: 40 }, gap, max)
        live.forEach((it, i) => {
          it.want = keep.has(i) ? 1 : 0
          if (!it.group.visible) it.fade = 0
        })
      }
    },
    dispose() {
      alive = false
      cancelAnimationFrame(textureFrame)
      textureJobs.splice(0).forEach(run => run())
      challengeRingGeo.dispose()
      for (const id of [...byRegion.keys()]) clear(id)
      artUrls.clear()
      for (const t of cache.values()) t.dispose()
      cache.clear()
      placeholder.dispose()
      glowTex.dispose()
      shadowGeo.dispose()
    },
    colourOf,
  }
}
