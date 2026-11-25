import { createParticles } from './particles.mjs'
import { createRibbon } from './ribbon.mjs'
import { createBeam } from './beam.mjs'
import { createBolt } from './bolt.mjs'
import { createShards } from './shards.mjs'
import { createFlipbook } from './flipbook.mjs'
import { createGlyph } from './glyph.mjs'
import { createDecal } from './decal.mjs'
import { createPost } from './post.mjs'
import { createVfx } from './vfx.mjs'
import { createBody } from './body.mjs'

export const PRIMITIVE_FACTORIES = {
  particles: createParticles,
  ribbon: createRibbon,
  beam: createBeam,
  bolt: createBolt,
  shards: createShards,
  flipbook: createFlipbook,
  glyph: createGlyph,
  decal: createDecal,
  vfx: createVfx,
  body: createBody,
}
export const PRIMITIVE_NAMES = Object.keys(PRIMITIVE_FACTORIES)

/** Register every GPU primitive and the dual-filter post-processing chain onto `stage`. */
export function registerDefaultPrimitives(stage, THREE) {
  for (const [name, factory] of Object.entries(PRIMITIVE_FACTORIES)) stage.registerPrimitive(name, factory)
  if (THREE.WebGLRenderTarget && THREE.PlaneGeometry) stage.setPost(createPost(THREE, stage))
}
