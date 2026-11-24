import { memo, useEffect, useState } from 'react'
import { useImageChain } from '../useSprite'
import { boxFromAlpha, fitFor } from './visibleBox.mjs'

type Box = { x0: number; x1: number; y0: number; y1: number } | null
const cache = new Map<string, Box>()
const N = 96

/** Reads the drawn (non-transparent) box of an image once, on a small canvas that mimics `object-fit: contain` in a square frame. */
function measure(src: string): Promise<Box> {
  if (cache.has(src)) return Promise.resolve(cache.get(src) ?? null)
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      let box: Box = null
      try {
        const c = document.createElement('canvas')
        c.width = N
        c.height = N
        const x = c.getContext('2d', { willReadFrequently: true })
        if (x) {
          const k = Math.min(N / img.naturalWidth, N / img.naturalHeight)
          const w = img.naturalWidth * k
          const h = img.naturalHeight * k
          x.drawImage(img, (N - w) / 2, (N - h) / 2, w, h)
          box = boxFromAlpha(x.getImageData(0, 0, N, N).data, N, N)
        }
      } catch {
        box = null // a host that refuses pixel reads: the plain centred layout stays
      }
      cache.set(src, box)
      resolve(box)
    }
    img.onerror = () => {
      cache.set(src, null)
      resolve(null)
    }
    img.src = src
  })
}

/** A picture centred (or planted on the ground line) by the pixels it really draws, not by its image box, so tails and wings do not push it off. */
const Fitted = memo(function Fitted({ chain, alt, fill = 0.88, anchor = 'center', flip = false, fallback }: { chain: string[]; alt: string; fill?: number; anchor?: 'center' | 'feet'; flip?: boolean; fallback?: string }) {
  const { src } = useImageChain(chain)
  const [box, setBox] = useState<Box>(null)
  useEffect(() => {
    let live = true
    setBox(null)
    if (src) void measure(src).then((b) => live && setBox(b))
    return () => {
      live = false
    }
  }, [src])
  if (!src) return <div className="bt-fit-fb" aria-label={alt}>{(fallback ?? alt).slice(0, 1)}</div>
  const b = box && flip ? { ...box, x0: 1 - box.x1, x1: 1 - box.x0 } : box
  const f = fitFor(b, { fill, anchor })
  return <img className="bt-fit-img" src={src} alt={alt} draggable={false} data-ready={Boolean(box)} style={{ transform: `translate(${f.dx * 100}%, ${f.dy * 100}%) scale(${f.s})${flip ? ' scaleX(-1)' : ''}` }} />
})
export default Fitted
