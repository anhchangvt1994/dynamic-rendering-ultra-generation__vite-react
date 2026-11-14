import { useEffect, useState } from 'react'
import { preload } from './sprites.mjs'

/** The first image of `chain` that loads. `src` stays null while loading and `failed` is true once every url failed. */
export function useImageChain(chain: string[]): { src: string | null; failed: boolean } {
  const key = chain.join('|')
  const [state, setState] = useState<{ key: string; src: string | null; failed: boolean }>({ key, src: null, failed: false })
  useEffect(() => {
    let live = true
    preload(chain).then((src) => live && setState({ key, src, failed: src === null }))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key ? { src: state.src, failed: state.failed } : { src: null, failed: false }
}
