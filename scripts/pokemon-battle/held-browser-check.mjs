/** Browser-console smoke check for an already signed-in LOCAL dev account.
 * Run from browser evaluate: import('/scripts/pokemon-battle/held-browser-check.mjs').then(m => m.checkHeldBrowser())
 * Does not equip, seed stock, issue tickets, or submit battle results.
 */
export async function checkHeldBrowser() {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw Error('Local dev origin required')
  const { getSupabase } = await import('/src/app/supabase/client.ts')
  const client = await getSupabase()
  const endpoint = new URL(client.supabaseUrl)
  if (!['localhost', '127.0.0.1'].includes(endpoint.hostname)) throw Error('Local Supabase required')
  const { data: { user }, error } = await client.auth.getUser()
  if (error || !user) throw Error('Sign into a local test account first')
  const { fetchHeldBag } = await import('/src/pages/BagPage/heldClient.mjs')
  const { loadPlayerTeam } = await import('/src/pages/BattlePage/loadTeam.mjs')
  const bag = await fetchHeldBag(client)
  const { data: rows, error: readError } = await client.from('pokemon_individuals').select('id,held_item')
  if (readError) throw readError
  const worn = new Map(rows.map(row => [row.id, row.held_item]))
  const team = await loadPlayerTeam()
  for (const member of team) {
    if ((member.item ?? null) !== (worn.get(member.uid) ?? null)) throw Error('Combatant item differs from persisted individual')
  }
  const chips = [...document.querySelectorAll('button[aria-label^="Item của"]')]
  for (const chip of chips) if (chip.getBoundingClientRect().height < 44) throw Error('Item chip touch target under44px')
  const dialog = [...document.querySelectorAll('[role="dialog"]')].find(el => el.getAttribute('aria-label')?.startsWith('Item cho '))
  if (dialog && dialog.scrollWidth > dialog.clientWidth) throw Error('Item picker horizontal overflow')
  return { pass: true, stockKinds: Object.keys(bag).length, teamMembers: team.length, visibleChips: chips.length, pickerChecked: !!dialog }
}

/** Read-only UI interaction regression: opens/closes a picker; never clicks equip. */
export async function checkHeldDialog() {
  await checkHeldBrowser()
  const trigger = document.querySelector('button[aria-label^="Item của"]')
  if (!trigger) throw Error('Open the local account team manager first')
  if (document.querySelector('[role="dialog"][aria-label^="Item cho "]')) throw Error('Close the item picker before starting')
  trigger.click()
  const until = async (predicate) => {
    const deadline = Date.now() + 5000
    while (!predicate()) {
      if (Date.now() > deadline) throw Error('Timed out waiting for item dialog')
      await new Promise(resolve => setTimeout(resolve, 30))
    }
  }
  await until(() => document.querySelector('[role="dialog"][aria-label^="Item cho "]'))
  const openCheck = await checkHeldBrowser()
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await until(() => !document.querySelector('[role="dialog"][aria-label^="Item cho "]'))
  if (!document.querySelector('[role="dialog"][aria-label="Đội hình"]')) throw Error('Escape incorrectly closed the parent team manager')
  if (document.activeElement !== trigger) throw Error('Focus did not return to the item trigger')
  return { ...openCheck, nestedEscape: true, focusReturned: true }
}
