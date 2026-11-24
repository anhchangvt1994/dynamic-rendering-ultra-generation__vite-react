export const PHONE_LANDSCAPE_QUERY = '(orientation: landscape) and (max-height: 767px) and (min-width: 500px) and (max-width: 950px)'

export async function lockPortrait(win = window) {
  try {
    const lock = win.screen?.orientation?.lock
    if (typeof lock !== 'function') return false
    await lock.call(win.screen.orientation, 'portrait')
    return true
  } catch {
    return false
  }
}

export function unlockOrientation(win = window) {
  try {
    win.screen?.orientation?.unlock?.()
  } catch {
    // Native unlock is optional and must never interrupt route cleanup.
  }
}
