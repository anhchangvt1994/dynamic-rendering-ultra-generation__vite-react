import { Group } from 'three'
import type { Ctx } from './builders'
import { bar } from './builders'
import { ball, blob, box, cone, cyl, mat, within } from './kit'

const LOG = ['#d98a4a', '#c8743a']
const rope = (c: Ctx, m: any, x: number, y: number, z: number, w: number) => c.kit.add(cyl(0.18, 0.18, w, 5), '#f4e2b8', within(m, { p: [x, y, z], r: [0, 0, Math.PI / 2] }))

/** Log raft with rope lashings, a mast and a cream sail (ref 47). Floats at y. */
export function raft(c: Ctx, x: number, y: number, z: number, turn: number) {
  const m = mat({ p: [x, y, z], r: [0, turn, 0] })
  for (let i = 0; i < 7; i++) c.kit.add(cyl(0.8, 0.8, 11, 7), LOG[i % 2], within(m, { p: [(i - 3) * 1.55, 0.6, 0], r: [Math.PI / 2, 0, 0] }), { top: '#f0b074', tint: 0.04 })
  for (const rz of [-3, 3]) rope(c, m, 0, 1.5, rz, 11)
  bar(c.kit, [x, y + 1, z], [x, y + 9, z], 0.35, 0.3, '#8a4a2c')
  c.kit.add(box(), '#fff4de', within(m, { p: [0, 6, 0.2], s: [0.15, 5, 4.6] }), { top: '#ffffff' })
  c.kit.add(box(), '#ff5a4a', within(m, { p: [0, 3.9, 0.22], s: [0.18, 0.7, 4.6] }))
}

/** Beached rowboat, bow up on the sand, oars alongside (refs 44, 47). */
export function beachedBoat(c: Ctx, x: number, y: number, z: number, turn: number) {
  const m = mat({ p: [x, y, z], r: [0, turn, 0] })
  c.kit.add(blob(0, 0.08, 3), '#ff6a3d', within(m, { p: [0, 1.1, 0], s: [2.2, 1.4, 5.6] }), { top: '#ffa070', tint: 0.04 })
  c.kit.add(blob(0, 0.05, 4), '#8a4a2c', within(m, { p: [0, 1.9, 0], s: [1.7, 0.4, 5] }))
  for (const bz of [-1.6, 1.6]) c.kit.add(box(), '#d98a4a', within(m, { p: [0, 1.9, bz], s: [3.6, 0.35, 0.6] }))
  c.kit.add(box(), '#fff4de', within(m, { p: [0, 1.5, 0], s: [2.2, 0.25, 5.6] }))
  for (const ox of [-2.6, 2.6]) c.kit.add(box(), '#d9a35a', within(m, { p: [ox, 0.5, 0.8], s: [0.25, 0.25, 5], r: [0, 0.18 * Math.sign(ox), 0] }))
}

/** Fishing net hung on two poles to dry, with floats (ref 47's net / ref 45's gallows). */
export function fishingNet(c: Ctx, x: number, y: number, z: number, turn: number) {
  const m = mat({ p: [x, y, z], r: [0, turn, 0], s: 1.7 })
  for (const px of [-4, 4]) c.kit.add(cyl(0.35, 0.45, 8, 6), '#8a4a2c', within(m, { p: [px, 4, 0] }))
  c.kit.add(cyl(0.22, 0.22, 8.6, 5), '#8a4a2c', within(m, { p: [0, 7.6, 0], r: [0, 0, Math.PI / 2] }))
  for (let i = 0; i < 9; i++) c.kit.add(box(), '#fff0c8', within(m, { p: [-3.4 + i * 0.85, 4.6, 0.05], s: [0.1, 4.6, 0.1] }))
  for (let j = 0; j < 4; j++) c.kit.add(box(), '#fff0c8', within(m, { p: [0, 2.8 + j * 1.2, 0.05], s: [7.4, 0.1, 0.1] }))
  for (const fx of [-3, -1, 1, 3]) c.kit.add(ball(5, 4), '#ff5a4a', within(m, { p: [fx, 2.2, 0.2], s: 0.45 }))
  c.kit.add(blob(0, 0.05, 5), '#3fb6e8', within(m, { p: [5.6, 0.5, 1.5], s: [0.9, 0.9, 0.9] }))
}

/** Campfire: stone ring, crossed logs, a flame and a tripod pot (ref 44, ref 47). */
export function campfire(c: Ctx, x: number, y: number, z: number) {
  const m = mat({ p: [x, y, z], s: 1.9 })
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; c.kit.add(blob(0, 0.2, i), '#b9b2a8', within(m, { p: [Math.cos(a) * 2.3, 0.45, Math.sin(a) * 2.3], s: [0.8, 0.55, 0.8] }), { top: '#e7e1d8' }) }
  for (let i = 0; i < 3; i++) c.kit.add(cyl(0.3, 0.3, 3.2, 5), '#8a4a2c', within(m, { p: [0, 0.9, 0], r: [0.9, (i * Math.PI) / 3, 0] }))
  c.kit.add(cone(5), '#ff7a1a', within(m, { p: [0, 2.1, 0], s: [1.5, 3.2, 1.5] }), { top: '#ffd23f', tint: 0.05 })
  c.kit.add(cone(4), '#ffe36a', within(m, { p: [0, 2, 0], s: [0.8, 2, 0.8] }))
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; bar(c.kit, [x + Math.cos(a) * 5, y, z + Math.sin(a) * 5], [x, y + 10, z], 0.35, 0.25, '#8a4a2c') }
}

/** Wooden ladder against the cliff at the stairs (ref 31). */
export function ladder(c: Ctx, x: number, y: number, z: number, turn: number) {
  const m = mat({ p: [x, y, z], r: [0, turn, 0], s: 2.2 })
  for (const lx of [-0.9, 0.9]) c.kit.add(box(), '#8a4a2c', within(m, { p: [lx, 3.4, -0.5], s: [0.35, 7.4, 0.35], r: [-0.16, 0, 0] }))
  for (let i = 0; i < 7; i++) c.kit.add(box(), '#c8743a', within(m, { p: [0, 0.8 + i * 0.95, -0.2 - i * 0.14], s: [2, 0.25, 0.3] }))
}

export function beachProps(c: Ctx, B: any) {
  raft(c, B.raft.x, B.raft.y, B.raft.z, B.raft.turn)
  beachedBoat(c, B.boat.x, B.boat.y, B.boat.z, B.boat.turn)
  fishingNet(c, B.net.x, B.net.y, B.net.z, B.net.turn)
  campfire(c, B.fire.x, B.fire.y, B.fire.z)
  ladder(c, B.ladder.x, B.ladder.y, B.ladder.z, B.ladder.turn)
}
void Group
