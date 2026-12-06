// Avoid multisampled half-float/depth resolves on mobile tiled GPUs.
export function renderQuality(width, deviceDpr = 1) {
  const mobile = width < 700
  return { dpr: Math.min(Math.max(1, deviceDpr), mobile ? 1.25 : 2), samples: mobile ? 0 : 4 }
}
