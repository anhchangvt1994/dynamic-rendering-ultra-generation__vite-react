/** Shared DOM-side effects used by both the WebGL stage and the CSS fallback. */
const bell = (u: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, u)))

/** Drive per-sprite hit tint, anticipation squash, dodge afterimage and buff lift on the DOM sprites (no React renders). */
export function applySprites(root: HTMLElement | null, fx: any[], beat: number, reduced: boolean) {
  if (!root) return
  const els = root.querySelectorAll<HTMLElement>('.bt-mon[data-uid] > *')
  els.forEach((el) => {
    const uid = (el.parentElement as HTMLElement).dataset.uid
    const active = fx.filter((f) => f.uid === uid && beat >= f.t0 && beat <= f.t1)
    let tx = 0, ty = 0, sx = 1, sy = 1
    const filters: string[] = []
    for (const f of active) {
      const u = (beat - f.t0) / Math.max(0.05, f.t1 - f.t0)
      const k = bell(u)
      if (f.scale && !reduced) { sx *= 1 + (f.scale[0] - 1) * k; sy *= 1 + (f.scale[1] - 1) * k }
      if (f.offset && !reduced) { tx += f.offset[0] * k; ty += f.offset[1] * k }
      if (f.lift && !reduced) ty += f.lift * Math.min(1, u * 4) * (1 - Math.max(0, u - 0.8) * 5)
      if (f.shake && !reduced) tx += Math.sin(beat * 90) * f.shake * (1 - u)
      if (f.tint) filters.push(`brightness(${(1 + 0.9 * (1 - u)).toFixed(2)})`, `drop-shadow(0 0 ${Math.round(10 * (1 - u))}px ${f.tint})`)
      if (f.glow) filters.push(`drop-shadow(0 0 ${Math.round(4 + 8 * k)}px ${f.glow})`)
      if (f.dim) filters.push(`brightness(${(1 - 0.35 * k).toFixed(2)}) saturate(${(1 - 0.5 * k).toFixed(2)})`)
      if (f.afterimage && !reduced) {
        const dir = el.closest('.bt-mon')?.getAttribute('data-side') === '0' ? -1 : 1
        filters.push(`drop-shadow(${dir * 14}px 0 0 rgba(255,255,255,${(0.55 * k).toFixed(2)}))`, `drop-shadow(${dir * 28}px 0 0 rgba(147,197,253,${(0.35 * k).toFixed(2)}))`)
        tx += -dir * 10 * k
      }
    }
    const translate = tx || ty ? `${tx.toFixed(1)}px ${ty.toFixed(1)}px` : ''
    const scale = sx !== 1 || sy !== 1 ? `${sx.toFixed(3)} ${sy.toFixed(3)}` : ''
    const filter = filters.join(' ')
    if (el.style.translate !== translate) el.style.translate = translate
    if (el.style.scale !== scale) el.style.scale = scale
    if (el.style.filter !== filter) el.style.filter = filter
  })
}


/** Camera shake / zoom / super-effective border on the field element, without React renders. */
export function applyCamera(fieldEl: HTMLElement | null, camera: any[], beat: number, playing: boolean, reduced: boolean) {
  if (!fieldEl) return
  const activeCam = playing && !reduced ? camera.filter((c: any) => beat >= c.t0 && beat <= c.t1) : []
  if (activeCam.length) {
    const maxShake = Math.max(0, ...activeCam.map((c: any) => c.shake ?? 0))
    const zoom = Math.max(0, ...activeCam.map((c: any) => c.zoom ?? 0))
    const sx = maxShake ? Math.sin(beat * 95) * maxShake : 0
    const sy = maxShake ? Math.cos(beat * 112) * maxShake * 0.7 : 0
    fieldEl.style.transform = sx || sy || zoom ? `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) scale(${(1 + zoom).toFixed(4)})` : ''
    const border = (activeCam.find((c: any) => c.border) as any)?.border
    fieldEl.style.boxShadow = border ? `0 5px 0 var(--ink), inset 0 0 0 4px ${border}, 0 0 24px ${border}` : ''
  } else {
    fieldEl.style.transform = ''
    fieldEl.style.boxShadow = ''
  }
}
