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

/** Opt-in mutation check for ONLY the documented seeded local account.
 * On /dang-nhap run action='equip', reload, then action='verify', then action='unequip'.
 * Requires one saved team member, initially unequipped, and a stocked Leftovers copy.
 * No item grant, ticket/result manipulation, or team edits are performed.
 */
export async function checkHeldEquipFlow(action) {
  if (!['equip', 'verify', 'unequip'].includes(action)) throw Error('Unknown test action')
  await checkHeldBrowser()
  const { getSupabase } = await import('/src/app/supabase/client.ts')
  const client = await getSupabase()
  const { data: { user } } = await client.auth.getUser()
  if (user?.email !== 'abc@gmail.com') throw Error('Seeded local test account required')
  const { loadPlayerTeam } = await import('/src/pages/BattlePage/loadTeam.mjs')
  const team = await loadPlayerTeam()
  const member = team[0]
  if (!member) throw Error('Save a test team before running')
  const { fetchHeldBag } = await import('/src/pages/BagPage/heldClient.mjs')
  const stock = await fetchHeldBag(client)
  if (action === 'verify') {
    if (member.item !== 'leftovers') throw Error('Equipped item did not survive reload')
    return { pass: true, action, item: member.item }
  }
  if (action === 'equip' && (member.item || !(stock.leftovers > 0))) throw Error('Need an unequipped first team member and stocked Leftovers')
  if (action === 'unequip' && member.item !== 'leftovers') throw Error('First team member must hold Leftovers')
  const until = async (predicate) => {
    const deadline = Date.now() + 8000
    while (!await predicate()) {
      if (Date.now() > deadline) throw Error('Timed out in held-item click flow')
      await new Promise(resolve => setTimeout(resolve, 50))
    }
  }
  if (!document.querySelector('[role="dialog"][aria-label="Đội hình"]')) {
    const manager = document.querySelector('button[aria-label="Quản lý đội hình"]')
    if (!manager) throw Error('Run on /dang-nhap')
    manager.click()
  }
  await until(() => document.querySelector('button[aria-label^="Item của"]'))
  document.querySelector('button[aria-label^="Item của"]').click()
  await until(() => document.querySelector('[role="dialog"][aria-label^="Item cho "]'))
  let button
  await until(() => {
    const dialog = document.querySelector('[role="dialog"][aria-label^="Item cho "]')
    button = [...(dialog?.querySelectorAll('button') ?? [])].find(b => !b.disabled &&
      (action === 'equip' ? b.querySelector('b')?.textContent === 'Leftovers' : b.textContent.startsWith('Tháo Leftovers')))
    return !!button
  })
  button.click()
  await until(async () => {
    const { data, error } = await client.from('pokemon_individuals').select('held_item').eq('id', member.uid).single()
    if (error) throw error
    return data.held_item === (action === 'equip' ? 'leftovers' : null)
  })
  await until(() => !document.querySelector('[role="dialog"][aria-label^="Item cho "]'))
  const after = await fetchHeldBag(client)
  const expected = (stock.leftovers ?? 0) + (action === 'equip' ? -1 : 1)
  if ((after.leftovers ?? 0) !== expected) throw Error('Stock conservation failed')
  return { pass: true, action, stockBefore: stock.leftovers ?? 0, stockAfter: after.leftovers ?? 0 }
}
