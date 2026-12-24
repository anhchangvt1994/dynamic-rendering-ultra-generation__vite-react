/**
 * Hoeffding bound for the mean of independent Bernoulli outcomes of ONE fixed case.
 * Not a calibration-bin/AUC/Brier guarantee. Callers allocate alpha themselves for
 * simultaneous guarantees. idealSeconds ignores scheduling/startup/variance and is
 * only ideal linear-scaling arithmetic, not a measured completion-time forecast.
 */
export function samplingBudget({ epsilon, alpha, cases, secondsPerBattle, workers }) {
  for (const n of [epsilon, alpha]) if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || n >= 1) throw new RangeError('epsilon/alpha must be in (0,1)')
  for (const n of [cases, workers]) if (!Number.isSafeInteger(n) || n <= 0) throw new RangeError('cases/workers must be positive safe integers')
  if (typeof secondsPerBattle !== 'number' || !Number.isFinite(secondsPerBattle) || secondsPerBattle <= 0) throw new RangeError('secondsPerBattle must be positive and finite')
  const perCase = Math.ceil(Math.log(2 / alpha) / (2 * epsilon ** 2))
  const battles = cases * perCase
  const idealSeconds = battles * secondsPerBattle / workers
  if (!Number.isSafeInteger(perCase) || !Number.isSafeInteger(battles) || !Number.isFinite(idealSeconds)) throw new RangeError('budget exceeds safe numeric range')
  return { perCase, battles, idealSeconds }
}
