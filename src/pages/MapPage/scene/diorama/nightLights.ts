import { AdditiveBlending, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Sprite, SpriteMaterial, SRGBColorSpace } from 'three'
import { Kit, ball, box, cyl, mat } from './kit'
import { lampSites } from './lamps.mjs'

type Env = { own: <X extends { dispose(): void }>(x: X) => X; lam: (o?: Record<string, unknown>) => any; L: any; reduced: boolean }
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/** Warm window glows, street lamps and a sweeping lighthouse beam. `set(dark, t)`: 0 = day (lights off), 1 = dusk. */
export function nightLights(env: Env) {
  const sites = lampSites(env.L)
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g; x.fillRect(0, 0, 64, 64)
  const tex = env.own(new CanvasTexture(c))
  tex.colorSpace = SRGBColorSpace
  const root = new Group()
  const k = new Kit()
  for (const p of sites.posts) {
    k.add(cyl(0.3, 0.4, 7, 6), '#44485c', mat({ p: [p.x, p.y + 3.5, p.z] }))
    k.add(ball(6, 5), '#fff3b0', mat({ p: [p.x, p.y + 7.4, p.z], s: 0.9 }))
    k.add(box(), '#44485c', mat({ p: [p.x, p.y + 0.3, p.z], s: [1.2, 0.6, 1.2] }))
  }
  root.add(new Mesh(env.own(k.geometry()), env.lam({ emissiveIntensity: 0.12 })))
  const glows: { s: Sprite; k: number }[] = []
  const glow = (px: number, py: number, pz: number, size: number, colour: string, kk: number) => {
    const s = new Sprite(env.own(new SpriteMaterial({ map: tex, color: colour, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0 })))
    s.position.set(px, py, pz); s.scale.setScalar(size)
    root.add(s); glows.push({ s, k: kk })
  }
  for (const p of sites.posts) glow(p.x, p.y + 7.4, p.z, 12, '#ffd36a', 1)
  for (const w of sites.windows) glow(w.x, w.y, w.z, 6.5 * w.s, '#ffb14a', 0.8)
  glow(sites.beam.x, sites.beam.y, sites.beam.z, 16, '#fff1a6', 1)
  // the lantern's beam: two crossed planes that turn
  const beam = new Group()
  const bm = env.own(new MeshBasicMaterial({ map: tex, color: '#fff1a6', transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0, side: 2 }))
  const bg = env.own(new PlaneGeometry(90, 7))
  for (let i = 0; i < 2; i++) { const m = new Mesh(bg, bm); m.rotation.x = -Math.PI / 2; m.position.x = 45; m.rotation.z = i * Math.PI; beam.add(m) }
  beam.position.set(sites.beam.x, sites.beam.y, sites.beam.z)
  root.add(beam)
  return {
    root,
    set(dark: number, t: number) {
      const on = env.reduced ? 0 : clamp01((dark - 0.12) / 0.2)
      for (const { s, k: kk } of glows) (s.material as SpriteMaterial).opacity = on * kk * (0.82 + (env.reduced ? 0 : Math.sin(t * 3 + s.position.x) * 0.1))
      bm.opacity = env.reduced ? 0.12 : 0.1 + on * 0.5
      beam.rotation.y = env.reduced ? 0.6 : t * 0.7
    },
  }
}
