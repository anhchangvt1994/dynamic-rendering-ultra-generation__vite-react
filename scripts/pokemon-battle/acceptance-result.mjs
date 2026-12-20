/** Local UI acceptance only; never implies physical-device or research acceptance. */
export function acceptanceResult(checks) {
  const pending = []
  for (const name of ['held', 'insights', 'rankings']) {
    if (checks?.[name]?.pass !== true) pending.push(`${name}:failed`)
  }
  const rankings = checks?.rankings
  if (rankings?.loadError) pending.push('rankings:load-error')
  if (!(Number.isInteger(rankings?.entries) && rankings.entries > 0 && typeof rankings.preview === 'string' && rankings.preview.trim())) {
    pending.push('rankings:populated-preview')
  }
  return { pass: pending.length === 0, checks, pending }
}
