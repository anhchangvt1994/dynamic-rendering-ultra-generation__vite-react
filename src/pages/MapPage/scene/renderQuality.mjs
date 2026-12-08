// Phones are 2-3x dense: a 1.25x cap upscaled the whole scene by ~2.4x and blurred the islands, characters and
// Pokémon. 2x keeps them sharp; multisampled half-float/depth resolves stay off on mobile tiled GPUs.
export function renderQuality(width, deviceDpr = 1) {
  const mobile = width < 700
  return { dpr: Math.min(Math.max(1, deviceDpr), 2), samples: mobile ? 0 : 4 }
}
