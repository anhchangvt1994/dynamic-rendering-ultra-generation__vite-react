/** Shared by offline fitting and live prediction; no leader IDs or account-specific features. */
export const expandFeatures = (raw, basis = 'linear') => basis === 'quadratic'
  ? [...raw, ...raw.map((v) => v * v), raw[0] * raw[1], raw[0] * raw[4]]
  : [...raw]

export const expandedNames = (names, basis = 'linear') => basis === 'quadratic'
  ? [...names, ...names.map((name) => `${name}²`), `${names[0]}*${names[1]}`, `${names[0]}*${names[4]}`]
  : [...names]
