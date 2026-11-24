const share = (now, max) => (max > 0 ? Math.max(0, Math.min(1, now / max)) : 0)
const dash = (ratio) => `${Number((ratio * 100).toFixed(2))} 100`
const tone = (ratio) => (ratio > 0.5 ? '#55d887' : ratio > 0.2 ? '#ffc83d' : '#ff4d5e')

/** HP (left half) and PP (right half) of one avatar frame: ratio, stroke dash on a pathLength-100 path, HP tone and a screen-reader label. */
export function frameMeters({ hp, maxHp, energy, maxEnergy = 100 }) {
  const h = share(hp, maxHp)
  const p = share(energy, maxEnergy)
  return {
    hp: { ratio: h, dash: dash(h), tone: tone(h) },
    pp: { ratio: p, dash: dash(p), tone: '#51a4ff' },
    label: `HP ${Math.max(0, Math.round(hp))}/${maxHp}, PP ${Math.max(0, Math.round(energy))}/${maxEnergy}`,
  }
}
