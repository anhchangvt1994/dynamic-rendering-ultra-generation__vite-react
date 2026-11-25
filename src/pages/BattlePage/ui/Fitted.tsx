import { lazy, memo, Suspense, useEffect, useState } from 'react'
import type { Appearance } from 'pages/BagPage/individuals/client'
import type { CanvasState } from 'pages/MyPokemonPage/room/canvas/RoomCanvas'
import { useImageChain } from '../useSprite'
import { isAnimatedSize } from './battleLook.mjs'
import { boxFromAlpha, fitFor } from './visibleBox.mjs'

type Box = { x0: number; x1: number; y0: number; y1: number } | null
type Natural = { width: number; height: number }
type Measured = { box: Box; natural: Natural | null }
const cache = new Map<string, Measured>()
const N = 96

/** Reads the drawn (non-transparent) box of an image once, on a small canvas that mimics `object-fit: contain` in a square frame. */
function measure(src: string): Promise<Measured> {
  const known = cache.get(src)
  if (known) return Promise.resolve(known)
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      let box: Box = null
      const natural = { width: img.naturalWidth, height: img.naturalHeight }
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
      const out = { box, natural }
      cache.set(src, out)
      resolve(out)
    }
    img.onerror = () => {
      const out = { box: null, natural: null }
      cache.set(src, out)
      resolve(out)
    }
    img.src = src
  })
}

const loadCanvas = () => import('pages/MyPokemonPage/room/canvas/RoomCanvas')
const RoomCanvas = lazy(loadCanvas)

/** An individual's own palette and marks over its species' sprite, drawn by the room's shader. */
export type Look = { appearance: Appearance; speciesId: number }

/** A picture centred (or planted on the ground line) by the pixels it really draws, not by its image box, so tails and wings do not push it off. */
const Fitted = memo(function Fitted({ chain, alt, fill = 0.88, anchor = 'center', flip = false, fallback, look }: { chain: string[]; alt: string; fill?: number; anchor?: 'center' | 'feet'; flip?: boolean; fallback?: string; look?: Look | null }) {
  const { src } = useImageChain(chain)
  const [seen, setSeen] = useState<{ src: string; m: Measured } | null>(null)
  useEffect(() => {
    let live = true
    if (src) void measure(src).then((m) => live && setSeen({ src, m }))
    return () => {
      live = false
    }
  }, [src])
  const wantsLook = !!look
  useEffect(() => {
    if (wantsLook) void loadCanvas()
  }, [wantsLook])
  const m = seen && seen.src === src ? seen.m : null
  const box = m?.box ?? null
  // the canvas draws the individual once it has a frame; the picture stays (hidden) as its box, and comes back if WebGL gives up
  const lookKey = look ? `${look.speciesId}:${JSON.stringify(look.appearance)}:${src}` : ''
  const [canvas, setCanvas] = useState<{ key: string; state: CanvasState } | null>(null)
  if (!src) return <div className="bt-fit-fb" aria-label={alt}>{(fallback ?? alt).slice(0, 1)}</div>
  const b = box && flip ? { ...box, x0: 1 - box.x1, x1: 1 - box.x0 } : box
  const f = fitFor(b, { fill, anchor })
  const transform = `translate(${f.dx * 100}%, ${f.dy * 100}%) scale(${f.s})${flip ? ' scaleX(-1)' : ''}`
  const tryCanvas = !!look && !!m && !(canvas?.key === lookKey && canvas.state === 'off')
  if (!tryCanvas || !look) return <img className="bt-fit-img" src={src} alt={alt} draggable={false} data-ready={Boolean(box)} style={{ transform }} />
  const painted = canvas?.key === lookKey && canvas.state === 'on'
  return (
    <span className="bt-fit-body" role="img" aria-label={alt} data-ready={Boolean(box)} data-canvas={painted || undefined} style={{ transform }}>
      <img className="bt-fit-img" src={src} alt="" draggable={false} />
      <Suspense fallback={null}>
        <RoomCanvas
          key={lookKey}
          shared
          className="bt-fit-canvas"
          speciesId={look.speciesId}
          appearance={look.appearance}
          back={false}
          animated={isAnimatedSize(m?.natural ?? null)}
          onReady={(state) => setCanvas({ key: lookKey, state })}
        />
      </Suspense>
    </span>
  )
})
export default Fitted
