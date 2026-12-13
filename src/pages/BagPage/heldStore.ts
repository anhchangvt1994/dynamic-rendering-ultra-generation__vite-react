import { useEffect, useState } from 'react'
import { useAccount } from 'app/supabase/account'
import { getSupabase } from 'app/supabase/client'
import { fetchHeldBag } from './heldClient.mjs'
import { createHeldLoad } from './heldLoad.mjs'

type Held = Record<string, number>

// an item was given, taken off or dropped: every reader fetches the stock again
const listeners = new Set<() => void>()
export const refreshHeld = () => listeners.forEach((listener) => listener())

/** The trainer's stock of held items (account only; empty for guests and local play). null while it loads. */
export function useHeldStore(): { held: Held | null } {
  const account = useAccount()
  const signedIn = account.status === 'signed-in'
  const ownerKey = `${account.user?.id ?? ''}:${account.sessionRevision}`
  const [state, setState] = useState<{ owner: string; held: Held | null }>({
    owner: '', held: null,
  })

  useEffect(() => {
    if (!signedIn) return
    setState({ owner: ownerKey, held: null })
    const loader = createHeldLoad(
      () => getSupabase().then(fetchHeldBag),
      (held: Held) => setState({ owner: ownerKey, held })
    )
    loader.load()
    listeners.add(loader.load)
    return () => {
      loader.dispose()
      listeners.delete(loader.load)
    }
  }, [signedIn, ownerKey])

  // Hide the previous account synchronously, before effect cleanup runs.
  return { held: !signedIn ? {} : state.owner === ownerKey ? state.held : null }
}
