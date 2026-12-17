/** Limits for a single simulation pool. Run TRAIN and TEST sequentially, not as independent simultaneous pools. */
export function workerCount(value) {
  if (value === undefined) return 12
  const n = Number(value)
  if (!Number.isFinite(n) || n < 1) throw new Error('--workers must be a positive finite number')
  return Math.min(14, Math.floor(n))
}

export function nativeThreadEnv(env) {
  return { ...env, OMP_NUM_THREADS: '1', MKL_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', NUMEXPR_NUM_THREADS: '1' }
}
