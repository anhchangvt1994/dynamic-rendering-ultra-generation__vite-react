import { BackSide, CircleGeometry, Color, DoubleSide, FrontSide, Group, type Material, Mesh, MeshBasicMaterial, type MeshLambertMaterial } from 'three'
import { oceanSlabGeometry } from './oceanSlab.mjs'
import { oceanLife } from './oceanLife'
import { reefSites } from './reef.mjs'
import { BAY_ANGLE } from './kantoTerrain.mjs'
import { Kit, blob, mat } from './kit'

type Owner = <X extends { dispose(): void }>(resource: X) => X
type Env = { coastAt: (a: number) => number; heightAt: (x: number, z: number) => number; water: string; rock: string; own: Owner; lam: (o?: Record<string, unknown>) => Material; reduced: boolean }
const TAU = Math.PI * 2, SEA = -0.2

/** Kanto's sea block around any coast: lit turquoise skin, clear walls, shelving seabed, two reef fronts, rocks in foam rings and drifting foam. */
export function createOceanSlab(env: Env) {
  const { own, lam, reduced } = env
  const root = new Group()
  const mobile = typeof window !== 'undefined' && window.innerWidth < 700
  const { surface, wall, floor, trayAt } = oceanSlabGeometry(env.coastAt, env.heightAt, mobile ? 64 : 128, mobile ? 16 : 40)
  own(surface); own(wall); own(floor)
  const hitSurface = new Mesh(surface, lam({ emissive: new Color(env.water), emissiveIntensity: 0.5 }))
  const surfaceMat = hitSurface.material as MeshLambertMaterial
  root.add(hitSurface, new Mesh(floor, lam({ emissiveIntensity: 0.2 })))
  for (const [side, opacity, order] of [[BackSide, 0.72, 2], [FrontSide, 0.34, 4]] as const) {
    const m = new Mesh(wall, own(new MeshBasicMaterial({ vertexColors: true, side, transparent: true, opacity, depthWrite: false })))
    m.renderOrder = order; root.add(m)
  }
  // the bay front faces the camera like Kanto's; a second reef on the far side for when the island is turned
  const reef = oceanLife({ sites: [...reefSites(BAY_ANGLE), ...reefSites(BAY_ANGLE + Math.PI)], radius: trayAt, own, lam, reduced })
  root.add(reef.root)

  const surfKit = new Kit(), foamMat = own(new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, side: DoubleSide, depthWrite: false }))
  const ringGeo = own(new CircleGeometry(1, 18)), patchGeo = own(new CircleGeometry(1, 7))
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.35, r = env.coastAt(a) * 1.07 + (i % 2) * 5
    const x = Math.cos(a) * r, z = Math.sin(a) * r, sz = 3.2 + (i % 3) * 1.5
    surfKit.add(blob(0, 0.32, i + 20), env.rock, mat({ p: [x, SEA + 0.4, z], s: [sz, sz * 0.75, sz * 0.9], r: [0.2, i, 0] }), { top: '#f7dec4' })
    const ring = new Mesh(ringGeo, foamMat)
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, SEA + 0.14, z); ring.scale.setScalar(sz * 1.55)
    root.add(ring)
  }
  root.add(new Mesh(own(surfKit.geometry()), lam({ emissiveIntensity: 0.1 })))
  const patches = Array.from({ length: 46 }, (_, i) => {
    const h = Math.sin(i * 12.9898) * 43758.5453, u = h - Math.floor(h)
    const a = (i / 46) * TAU + (u - 0.5) * 0.12, r = env.coastAt(a) * (1.03 + u * 0.2)
    const m = new Mesh(patchGeo, own(new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false })))
    m.rotation.set(-Math.PI / 2, 0, u * TAU); m.position.set(Math.cos(a) * r, SEA + 0.13, Math.sin(a) * r); m.scale.set(1.4 + u * 3.4, 0.5 + ((u * 7) % 1) * 1.1, 1)
    root.add(m)
    return { m, ph: u * 6.28 }
  })
  return {
    root,
    hitSurface,
    update(t: number) {
      reef.update(t)
      surfaceMat.emissiveIntensity = 0.5 + (reduced ? 0 : Math.sin(t * 0.6) * 0.06)
      for (const f of patches) (f.m.material as MeshBasicMaterial).opacity = reduced ? 0.75 : 0.55 + 0.4 * Math.sin(t * 0.8 + f.ph)
    },
  }
}
