/** Read-only local UI check. Open the signed-in team manager first, then:
 * import('/scripts/pokemon-battle/acceptance-browser-check.mjs').then(m => m.checkLocalAcceptance())
 * No equip/copy, data grants, ticket issuance or result submission. A missing ranking stays pending.
 */
import { checkHeldDialog } from './held-browser-check.mjs'
import { checkTeamInsights } from './insights-browser-check.mjs'
import { checkRankingsBrowser } from './rankings-browser-check.mjs'
import { acceptanceResult } from './acceptance-result.mjs'

export async function checkLocalAcceptance() {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw Error('Local dev origin required')
  if (!document.querySelector('[role="dialog"][aria-label="Đội hình"]')) throw Error('Open the team manager first')
  const checks = {}
  for (const [name, run] of [['held', checkHeldDialog], ['insights', checkTeamInsights], ['rankings', checkRankingsBrowser]]) {
    try { checks[name] = await run() }
    catch (error) { checks[name] = { pass: false, error: error?.message ?? String(error) } }
  }
  return acceptanceResult(checks)
}
