import { Group, Mesh, type BufferGeometry, type Material } from 'three'
import { birdBody, birdPose, birdWing, fishBody, fishFin, fishSwim, fishTail, turtleFlipper, turtleHead, turtleShell, turtleStroke } from './creatures.mjs'

type Env = { own: <X extends { dispose(): void }>(x: X) => X; mat: () => Material }
const part = (env: Env, g: BufferGeometry, parent: Group, x = 0, y = 0, z = 0) => { const m = new Mesh(env.own(g), env.mat()); m.position.set(x, y, z); parent.add(m); return m }
const pivot = (parent: Group, x = 0, y = 0, z = 0) => { const g = new Group(); g.position.set(x, y, z); parent.add(g); return g }

/** A gull: body, two two-joint wings (right = +z, left mirrored), tail. Face +x. */
export function makeBird(env: Env) {
  const root = new Group(), bank = pivot(root)
  part(env, birdBody(), bank)
  const arm = birdWing(false), hand = birdWing(true), wings: { a: Group; h: Group; s: number }[] = []
  for (const s of [1, -1]) {
    const a = pivot(bank, 0.12, 0.05, 0)
    a.scale.z = s
    part(env, arm, a)
    const h = pivot(a, 0, 0, 0.5)
    part(env, hand, h)
    wings.push({ a, h, s })
  }
  root.userData = { bank, wings }
  return root
}
export function animateBird(root: Group, t: number, phase: number) {
  const p = birdPose(t, phase), { bank, wings } = root.userData as { bank: Group; wings: { a: Group; h: Group; s: number }[] }
  for (const w of wings) { w.a.rotation.x = w.s * -p.arm; w.h.rotation.x = w.s * -p.hand }
  bank.position.y = p.bob
  bank.rotation.z = p.pitch
  return p
}

export function makeFish(env: Env, main: string, accent: string) {
  const root = new Group(), body = pivot(root)
  part(env, fishBody(main, accent), body)
  const tail = pivot(body, -1.5, 0, 0)
  part(env, fishTail(accent), tail)
  part(env, fishFin(accent, 0.9), body, 0.1, 0.5, 0).rotation.z = 0.15
  const fins = [1, -1].map((s) => { const f = pivot(body, 0.55, -0.2, s * 0.32); const m = part(env, fishFin(accent, 0.45), f); m.rotation.set(0, s * 0.5, -0.5); return f })
  root.userData = { body, tail, fins }
  return root
}
export function animateFish(root: Group, t: number, speed: number, phase: number) {
  const s = fishSwim(t, speed, phase), { body, tail, fins } = root.userData as { body: Group; tail: Group; fins: Group[] }
  tail.rotation.y = s.tail
  body.rotation.y = s.sway
  fins.forEach((f, i) => { f.rotation.x = (i ? -1 : 1) * s.pect })
}

export function makeTurtle(env: Env) {
  const root = new Group(), body = pivot(root)
  part(env, turtleShell(), body)
  const neck = pivot(body, 1.25, 0.25, 0)
  part(env, turtleHead(), neck)
  const flip = (x: number, len: number, w: number, s: number, sweep: number) => {
    const p = pivot(body, x, 0.12, s * 0.7), a = pivot(p)
    a.rotation.y = s * (-Math.PI / 2) - s * sweep
    const m = part(env, turtleFlipper(len, w), a)
    return { p, m, s }
  }
  const flippers = { front: [flip(0.7, 1.7, 0.5, 1, 0.55), flip(0.7, 1.7, 0.5, -1, 0.55)], rear: [flip(-0.9, 0.8, 0.28, 1, -0.5), flip(-0.9, 0.8, 0.28, -1, -0.5)] }
  root.userData = { body, neck, flippers }
  return root
}
export function animateTurtle(root: Group, t: number, phase: number) {
  const s = turtleStroke(t, phase), { body, neck, flippers } = root.userData as { body: Group; neck: Group; flippers: { front: { p: Group; m: Mesh; s: number }[]; rear: { p: Group; m: Mesh; s: number }[] } }
  for (const f of flippers.front) { f.p.rotation.x = f.s * -s.front; f.m.rotation.x = f.s * s.twist }
  for (const f of flippers.rear) f.p.rotation.x = f.s * -s.rear
  neck.rotation.z = s.head
  body.rotation.z = s.pitch
  body.position.y = s.bob
}
