export const TIMING = {
  anticipation: [0.15, 0.25], heroAnticipation: 0.45, release: 0.1, travel: [0.2, 0.5], impact: [0.25, 0.5], after: [0.3, 0.8],
  critStop: 0.14, superStop: 0.1, critSlowmo: 0.12, maxShakePx: 6, maxZoom: 0.04, zoomMinWidth: 481, flashPerSecond: 3,
}
export const numberSize = (pct) => pct < 10 ? 'sm' : pct <= 40 ? 'md' : 'lg'
export const shakeFor = (pctLost) => Math.min(TIMING.maxShakePx, (Math.max(0, pctLost) / 50) * TIMING.maxShakePx)
