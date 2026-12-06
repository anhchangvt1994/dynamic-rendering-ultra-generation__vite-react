import { Group, Mesh, type BufferGeometry, type Material } from 'three'
import { Kit, ball, blob, box, cone, cyl, mat } from './kit'
import { trayAt as trayKanto } from './kantoTerrain.mjs'
import { reefSites } from './reef.mjs'
import { animateFish, animateTurtle, makeFish, makeTurtle } from './creatureRig'

type Env = { sites?: any[]; radius?: (a: number) => number; own: <X extends { dispose(): void }>(x: X) => X; lam: (o?: Record<string, unknown>) => Material; reduced: boolean }
const CORAL = ['#ff2e7e', '#ff8a00', '#9d4dff', '#ffe600', '#ff4d3a']
const FISH = [['#ff7a00', '#ffe600'], ['#00a8ff', '#c8f4ff']]

const kit = (env: Env, f: (k: Kit) => void) => { const k = new Kit(); f(k); const mesh = new Mesh(env.own<BufferGeometry>(k.geometry()), env.lam({ transparent: true, emissive: 0xffffff, emissiveIntensity: 0.12 })); mesh.renderOrder = 6; return mesh }
const part = (g: Group | Mesh, x = 0, y = 0, z = 0) => { g.position.set(x, y, z); return g }

const creature = (env: Env) => ({ own: env.own, mat: () => env.lam({ transparent: true, emissive: 0xffffff, emissiveIntensity: 0.12 }) })
function fish(env: Env, hue: number) {
  const [c, a] = FISH[hue % 2]
  return makeFish(creature(env), c, a)
}
function turtle(env: Env) {
  return makeTurtle(creature(env))
}
function crab(env: Env) {
  return kit(env, (k) => {
    k.add(blob(0, 0.05, 7), '#ff5a3c', mat({ s: [1.4, 0.7, 1.1] }), { top: '#ff9a7a' })
    for (const z of [-1, 1]) {
      k.add(blob(0, 0.05, 8), '#ff3d2e', mat({ p: [1.2, 0.2, z * 1.5], s: [0.75, 0.5, 0.6] }))
      for (let i = 0; i < 3; i++) k.add(box(), '#d6402c', mat({ p: [-0.5 + i * 0.5, -0.35, z * 1.3], s: [0.12, 0.12, 0.9], r: [z * 0.5, 0, 0] }))
      k.add(ball(5, 4), '#ffffff', mat({ p: [0.9, 0.7, z * 0.4], s: 0.18 }))
    }
  })
}
function shrimp(env: Env) {
  return kit(env, (k) => {
    for (let i = 0; i < 4; i++) k.add(blob(0, 0.05, 9 + i), '#ffa3b5', mat({ p: [i * -0.6, Math.sin(i * 0.9) * 0.35, 0], s: [0.55 - i * 0.05, 0.4, 0.35] }), { top: '#ffd0da' })
    k.add(cone(3), '#ff7a96', mat({ p: [-2.6, 0.3, 0], s: [0.4, 0.8, 0.12], r: [0, 0, Math.PI / 2] }))
    k.add(box(), '#ffd0da', mat({ p: [0.9, 0.6, 0], s: [1, 0.06, 0.06], r: [0, 0, 0.5] }))
  })
}
function star(env: Env, i: number) {
  return kit(env, (k) => {
    const c = i % 2 ? '#ff3d6e' : '#ffa31a'
    for (let b = 0; b < 5; b++) { const a = (b / 5) * Math.PI * 2; k.add(box(), c, mat({ p: [Math.cos(a) * 1.1, 0.2, Math.sin(a) * 1.1], s: [2.2, 0.35, 0.6], r: [0, -a, 0] }), { top: '#fff2c8' }) }
    k.add(ball(6, 5), c, mat({ p: [0, 0.25, 0], s: [0.8, 0.35, 0.8] }))
  })
}
function coral(env: Env, i: number) {
  return kit(env, (k) => {
    const c = CORAL[i % CORAL.length], c2 = CORAL[(i + 2) % CORAL.length]
    if (i % 2) {
      // branching antler coral: a thick stem, forked arms, glowing tips
      k.add(cyl(0.6, 0.9, 2, 6), c, mat({ p: [0, 1, 0] }))
      for (let b = 0; b < 6; b++) {
        const a = (b / 6) * Math.PI * 2 + i, tilt = 0.55 + (b % 2) * 0.2
        k.add(cyl(0.22, 0.45, 3.2, 5), c, mat({ p: [Math.cos(a) * 1.2, 3, Math.sin(a) * 1.2], r: [Math.sin(a) * tilt, 0, -Math.cos(a) * tilt] }), { top: c2, tint: 0.04 })
        k.add(ball(5, 4), c2, mat({ p: [Math.cos(a) * 2.2, 4.8, Math.sin(a) * 2.2], s: 0.55 }))
      }
    } else {
      // dome brain coral with a ridged cap and a fan beside it
      k.add(ball(9, 6), c, mat({ p: [0, 1.2, 0], s: [2.6, 1.8, 2.6] }), { top: c2, tint: 0.05 })
      for (let b = 0; b < 5; b++) k.add(box(), c2, mat({ p: [(b - 2) * 0.8, 2.7, 0], s: [0.25, 0.3, 3.4 - Math.abs(b - 2) * 0.7] }))
      for (let f = 0; f < 3; f++) k.add(cone(4), c2, mat({ p: [2.8 + f * 0.9, 1, 0], s: [0.5, 2 + f * 0.5, 0.5] }), { top: '#ffffff' })
    }
  })
}
function jelly(env: Env) {
  return kit(env, (k) => {
    k.add(ball(9, 6), '#ff7ad9', mat({ p: [0, 0.6, 0], s: [1.8, 1.1, 1.8] }), { top: '#ffd0f4', tint: 0.04 })
    for (let b = 0; b < 5; b++) { const a = (b / 5) * Math.PI * 2; k.add(cone(3), '#ffb0ec', mat({ p: [Math.cos(a) * 0.8, -1.4, Math.sin(a) * 0.8], s: [0.18, 3.2, 0.18], r: [Math.PI, 0, 0] })) }
  })
}
function weed(env: Env, i: number) {
  return kit(env, (k) => {
    for (let b = 0; b < 3; b++) k.add(cone(4), b % 2 ? '#25c46a' : '#17a85a', mat({ p: [(b - 1) * 0.7, 3.2 + b * 0.8, 0], s: [0.5, 6.4 + b * 1.6 + (i % 3), 0.2], r: [0, b, 0] }), { top: '#7dffa0' })
  })
}

/** The bay's inhabitants: placed on the reef sites and moved gently each frame. */
export function oceanLife(env: Env) {
  const root = new Group()
  const sites = env.sites ?? reefSites()
  const trayAt = env.radius ?? trayKanto
  const live: { m: Group | Mesh; s: any; ph: number }[] = []
  let lastT = 0
  const mobile = typeof window !== 'undefined' && window.innerWidth < 700
  sites.filter((_: any, i: number) => !mobile || i % 3 === 0).forEach((s: any, i: number) => {
    const m: Group | Mesh = s.kind === 'fish' ? fish(env, s.hue) : s.kind === 'turtle' ? turtle(env) : s.kind === 'crab' ? crab(env) : s.kind === 'shrimp' ? shrimp(env) : s.kind === 'jelly' ? jelly(env) : s.kind === 'coral' ? coral(env, i) : s.kind === 'starfish' ? star(env, i) : weed(env, i)
    const R = trayAt(s.a) * s.rf
    part(m, Math.cos(s.a) * R, s.y, Math.sin(s.a) * R)
    m.rotation.y = -s.a
    const sc = s.kind === 'fish' ? 3 : s.kind === 'turtle' ? 3.4 : s.kind === 'seaweed' ? 2.2 : s.kind === 'coral' ? 3.4 : s.kind === 'jelly' ? 3 : s.kind === 'starfish' ? 1.6 : 2.6
    m.scale.setScalar(sc)
    root.add(m)
    live.push({ m, s, ph: i * 1.7 })
  })
  return {
    root,
    update(t: number) {
      const T = env.reduced ? 0 : t, dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t
      for (const { m, s, ph } of live) {
        if (s.kind === 'jelly') { m.position.y = s.y + Math.sin(T * 0.9 + ph) * 3; m.scale.y = 1 + Math.sin(T * 2 + ph) * 0.12 } else if (s.kind === 'fish' || s.kind === 'turtle' || s.kind === 'crab') {
          const u = T * (s.speed ?? 0.5) + ph
          const a = s.a + Math.sin(u) * s.swing
          const R = trayAt(a) * s.rf
          // dive and rise gently along the swim, never in jerks
          m.position.set(Math.cos(a) * R, s.y + (s.kind === 'crab' ? 0 : Math.sin(u * 1.7) * (s.kind === 'turtle' ? 1.4 : 0.9)), Math.sin(a) * R)
          // heading follows the arc; the turn at each end is a smooth swing, not a flip
          const want = -a + (Math.cos(u) >= 0 ? Math.PI : 0) + (s.kind === 'crab' ? Math.PI / 2 : 0)
          const cur = (m.userData.yaw ??= want) as number
          const d = Math.atan2(Math.sin(want - cur), Math.cos(want - cur))
          m.userData.yaw = cur + d * Math.min(1, env.reduced ? 1 : dt * 2.2)
          m.rotation.y = m.userData.yaw
          if (s.kind === 'fish') { animateFish(m as Group, T, s.speed ?? 0.5, ph); m.rotation.z = Math.cos(u * 1.7) * 0.08 * (Math.cos(u) >= 0 ? -1 : 1) }
          if (s.kind === 'turtle') animateTurtle(m as Group, T, ph)
        } else if (s.kind === 'shrimp') m.position.y = s.y + Math.abs(Math.sin(T * 1.3 + ph)) * 1.4
        else if (s.kind === 'seaweed') m.rotation.z = Math.sin(T * 0.9 + ph) * 0.12
      }
    },
  }
}
