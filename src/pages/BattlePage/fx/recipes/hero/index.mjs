import flamethrower from './flamethrower.mjs'
import thunderbolt from './thunderbolt.mjs'
import surf from './surf.mjs'
import earthquake from './earthquake.mjs'
import psychic from './psychic.mjs'
import shadowBall from './shadow-ball.mjs'
import closeCombat from './close-combat.mjs'
import iceBeam from './ice-beam.mjs'

export const GATE_HEROES = [flamethrower, thunderbolt, surf, earthquake, psychic, shadowBall, closeCombat, iceBeam]
export const GATE_HERO_IDS = GATE_HEROES.map((r) => r.id)
