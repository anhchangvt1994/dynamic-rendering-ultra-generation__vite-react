import { useEffect, useRef, useState } from 'react'
import { PHONE_LANDSCAPE_QUERY, lockPortrait, unlockOrientation } from 'pages/MapPage/orientation.mjs'
import { GuardStyle } from './PortraitGuard.styles'

export default function PortraitGuard() {
  const [blocked, setBlocked] = useState(false)
  const lockHeld = useRef(false)

  useEffect(() => {
    const query = window.matchMedia(PHONE_LANDSCAPE_QUERY)
    let alive = true
    const requestLock = () => {
      if (!query.matches || lockHeld.current) return
      void lockPortrait(window).then((locked) => {
        if (!locked) return
        if (alive && query.matches) lockHeld.current = true
        else unlockOrientation(window)
      })
    }
    const update = () => {
      setBlocked(query.matches)
      if (query.matches) requestLock()
      else if (lockHeld.current) {
        unlockOrientation(window)
        lockHeld.current = false
      }
    }
    update()
    if (query.addEventListener) query.addEventListener('change', update)
    else query.addListener(update)
    document.addEventListener('visibilitychange', requestLock)

    return () => {
      alive = false
      if (query.removeEventListener) query.removeEventListener('change', update)
      else query.removeListener(update)
      document.removeEventListener('visibilitychange', requestLock)
      if (lockHeld.current) unlockOrientation(window)
    }
  }, [])

  if (!blocked) return null
  return (
    <GuardStyle role="alertdialog" aria-modal="true" aria-labelledby="portrait-guard-title">
      <span className="device" aria-hidden="true">▯</span>
      <strong id="portrait-guard-title">Hãy xoay dọc màn hình để tiếp tục.</strong>
    </GuardStyle>
  )
}
