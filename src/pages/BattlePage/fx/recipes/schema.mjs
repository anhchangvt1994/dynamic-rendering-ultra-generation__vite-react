/** Recipe validation, deterministic salting and unique signature helper. */
export const PHASES = ['cast', 'travel', 'impact', 'after']

/** Stable deterministic hash of a move id + salt. */
export function moveHash(id, salt = 0) {
  let h = 2166136261 ^ salt
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Unique visual signature string for a compiled recipe (used by the 797-move uniqueness test). */
export function recipeSignature(r) {
  const tracks = r.tracks.map((t) => `${t.phase}:${t.primitive}:${t.params?.path ?? t.params?.frame ?? t.params?.kind ?? ''}:${t.params?.count ?? t.params?.width ?? t.params?.radius ?? ''}`).join('|')
  return `${r.archetype}/${r.material?.particle ?? ''}/${r.material?.trail ?? ''}/${r.variant ?? 0}/${tracks}`
}
