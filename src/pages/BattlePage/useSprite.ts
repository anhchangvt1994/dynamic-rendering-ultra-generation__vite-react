import { useEffect, useState } from 'react'
import { preload } from './sprites.mjs'

/** The first image of `chain` that loads. `src` stays null while loading and `failed` is true once every url failed. */
export function useImageChain(chain: string[]): { src: string | null; failed: boolean } {
  const key = chain.join('|')
  const [state, setState] = useState<{ key: string; src: string | null; failed: boolean }>({ key, src: null, failed: false })
  useEffect(() => {
    let live = true
    preload(chain, {
      onPreview: (src: string) => { if (live) setState({ key, src, failed: false }) },
    }).then((src) => {
      if (live) setState((current) => ({ key, src: src ?? (current.key === key ? current.src : null), failed: src === null && !(current.key === key && current.src) }))
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key ? { src: state.src, failed: state.failed } : { src: null, failed: false }
}
