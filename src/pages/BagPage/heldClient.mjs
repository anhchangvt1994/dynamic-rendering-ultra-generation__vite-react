/** Held items on the client: the trainer's stock (held_bag) and giving an item to a Pokémon (pokemon_hold_item). */

const MESSAGES = {
  no_item: 'Bạn không còn item này.',
  unknown_item: 'Item này không tồn tại.',
  not_owner: 'Pokémon này không thuộc tài khoản của bạn.',
  not_signed_in: 'Hãy đăng nhập để dùng item.',
  network: 'Không kết nối được. Thử lại sau.',
}

const fail = (message = '') => {
  const code = Object.keys(MESSAGES).find((c) => c !== 'network' && message.includes(c)) ?? 'network'
  return Object.assign(new Error(MESSAGES[code]), { code })
}

/**
 * Gives `individualId` the item `itemId` (null takes it off). The server takes the item from the stock, or moves it from
 * another of the trainer's Pokémon, and puts the item that was worn back in the stock.
 * Resolves to { item, returned, movedFrom }; rejects with an Error whose `code` is no_item | unknown_item | not_owner | not_signed_in | network.
 */
export async function holdItem(supabase, individualId, itemId, fromId = null) {
  if (!supabase) throw fail('not_signed_in')
  const args = { p_individual: individualId, p_item: itemId }
  if (fromId) args.p_from = fromId
  const { data, error } = await supabase.rpc('pokemon_hold_item', args)
  if (error) throw fail(error.message)
  return { item: data?.item ?? null, returned: data?.returned ?? null, movedFrom: data?.movedFrom ?? null }
}

/** The trainer's stock: { itemId: copies }. */
export async function fetchHeldBag(supabase) {
  const { data, error } = await supabase.from('held_bag').select('item_id, count')
  if (error) throw new Error(error.message)
  return Object.fromEntries((data ?? []).map((row) => [row.item_id, row.count]))
}
