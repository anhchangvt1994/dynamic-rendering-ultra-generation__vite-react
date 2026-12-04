import {
  BackSide, CircleGeometry, Color, DoubleSide, BufferGeometry, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, RingGeometry, Scene, ShaderMaterial,
  SphereGeometry, CylinderGeometry, PerspectiveCamera, Vector3,
} from 'three'
import { makeRng } from '../rng.mjs'
import { PAPER_SKY as P, cloudBlocksIsland, skyBalloonSlots, skyCloudSlots } from './paperSky.mjs'
import { paperBalloon } from './diorama/creatures.mjs'
import { paperCloud } from './diorama/paper.mjs'

export type Sky = { update(dt: number, t: number, camera: PerspectiveCamera): void; tint(hex: string | null): void; dispose(): void }

const V = `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`
const F = `varying vec3 vP; uniform vec3 uTop, uMid, uLow;
void main(){
  float h = vP.y;
  vec3 c = mix(uLow, uMid, smoothstep(-.25, .12, h));
  c = mix(c, uTop, smoothstep(.1, .75, h));
  // flat poster bands instead of a smooth blend
  float band = floor(h * 7.) / 7.;
  c = mix(c, mix(uLow, uTop, clamp(band + .5, 0., 1.)), .35);
  gl_FragColor = vec4(c, 1.);
}`

/** A flat, sunny sky: banded gradient, a round sun, puffy clouds, two balloons. */
export function createSky(scene: Scene, { reduced }: { reduced: boolean }): Sky {
  const group = new Group()
  scene.add(group)
  const uni = { uTop: { value: new Color(P.top) }, uMid: { value: new Color(P.mid) }, uLow: { value: new Color(P.low) } }
  const wantTop = new Color(P.top)
  const wantMid = new Color(P.mid)
  const wantLow = new Color(P.low)
  const dome = new Mesh(new SphereGeometry(2600, 24, 12), new ShaderMaterial({ side: BackSide, depthWrite: false, fog: false, vertexShader: V, fragmentShader: F, uniforms: uni }))
  group.add(dome)

  const sun = new Group()
  sun.add(new Mesh(new CircleGeometry(60, 40), new MeshBasicMaterial({ color: P.sun, fog: false })))
  const rays = new Mesh(new RingGeometry(78, 98, 12, 1), new MeshBasicMaterial({ color: P.sun, transparent: true, opacity: 0.55, fog: false, side: DoubleSide }))
  sun.add(rays)
  sun.position.set(-900, 900, -1700)
  group.add(sun)

  const rng = makeRng(31)
  const white = new MeshBasicMaterial({ color: P.cloud, fog: false, side: DoubleSide })
  const shade = new MeshBasicMaterial({ color: P.cloudShade, fog: false, side: DoubleSide })
  const card = paperCloud()
  const edges = new EdgesGeometry(card, 28)
  const edgeMat = new LineBasicMaterial({ color: '#d5c5a6', transparent: true, opacity: 0.52, fog: false })
  const clouds: { g: Group; v: number }[] = []
  for (const slot of skyCloudSlots(30)) {
    // three stacked die-cut sheets with parallax, as in dao-giay
    const g = new Group()
    const front = new Mesh(card, white)
    front.add(new LineSegments(edges, edgeMat))
    const mid = new Mesh(card, shade)
    mid.position.set(0.24, -0.08, -0.22); mid.scale.set(0.94, 0.9, 0.9)
    const back = new Mesh(card, white)
    back.position.set(-0.26, -0.14, -0.44); back.scale.set(0.84, 0.82, 0.85)
    g.add(front, mid, back)
    g.position.set(slot.x, slot.y, slot.z)
    g.scale.setScalar(slot.scale)
    clouds.push({ g, v: slot.v })
    group.add(g)
  }

  const balloons: { g: Group; slot: ReturnType<typeof skyBalloonSlots>[number]; x: number }[] = []
  const palette = [['#ff7aa8', '#ffe27a'], ['#5fe3b4', '#fff6e0'], ['#7ab8ff', '#fff0b8'], ['#ff9a5a', '#fff6e0'], ['#c79bff', '#ffe27a']]
  skyBalloonSlots(5).forEach((slot, i) => {
    const [a, b] = palette[i % palette.length], g = new Group()
    const envelope = new Mesh(paperBalloon(a, b), new MeshBasicMaterial({ vertexColors: true, fog: false, side: DoubleSide }))
    const basket = new Mesh(new CylinderGeometry(3.4, 2.8, 4, 6), new MeshBasicMaterial({ color: '#b98557', fog: false }))
    basket.position.y = -26
    const ropes = new LineSegments(new BufferGeometry().setFromPoints([[-8, -7, 0], [-2.8, -24, 0], [8, -7, 0], [2.8, -24, 0], [0, -7, 8], [0, -24, 2.8], [0, -7, -8], [0, -24, -2.8]].map(([x, y, z]) => new Vector3(x, y, z))), new LineBasicMaterial({ color: '#8a6a44', fog: false }))
    g.add(envelope, basket, ropes)
    g.position.set(slot.x, slot.y, slot.z)
    g.scale.setScalar(slot.scale)
    balloons.push({ g, slot, x: slot.x })
    group.add(g)
  })

  return {
    tint(hex) {
      if (!hex) {
        wantTop.set(P.top)
        wantMid.set(P.mid)
        wantLow.set(P.low)
        return
      }
      const c = new Color(hex)
      wantTop.set(P.top).lerp(c, 0.12)
      wantMid.set(P.mid).lerp(c, 0.18)
      wantLow.set(P.low).lerp(c, 0.18)
    },
    update(dt, t, camera) {
      const k = Math.min(1, dt * 2.5)
      uni.uTop.value.lerp(wantTop, k)
      uni.uMid.value.lerp(wantMid, k)
      uni.uLow.value.lerp(wantLow, k)
      dome.position.copy(camera.position)
      sun.position.copy(camera.position).add({ x: -900, y: 900, z: -1700 } as any)
      sun.lookAt(camera.position)
      if (reduced) return
      rays.rotation.z = t * 0.05
      for (const c of clouds) {
        c.g.position.x += c.v * dt
        if (c.g.position.x > 1250) c.g.position.x = -1250
        c.g.visible = !cloudBlocksIsland(c.g.position.x, c.g.position.y, c.g.position.z)
      }
      for (const b of balloons) {
        // a slow drift with a gentle sway; the burner makes it bob, and it hides rather than cross in front of the island
        b.x += b.slot.drift * dt
        if (b.x > 1000) b.x = -1000
        b.g.position.set(b.x, b.slot.y + Math.sin(t * 0.45 + b.slot.phase) * 7, b.slot.z)
        b.g.rotation.set(Math.sin(t * 0.3 + b.slot.phase) * 0.035, t * 0.05 + b.slot.phase, Math.sin(t * 0.37 + b.slot.phase) * 0.04)
        b.g.visible = !cloudBlocksIsland(b.g.position.x, b.g.position.y, b.g.position.z)
      }
    },
    dispose() {
      scene.remove(group)
      group.traverse((o) => {
        const m = o as Mesh
        m.geometry?.dispose?.()
        const mat = m.material as any
        if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => x.dispose?.())
      })
    },
  }
}
