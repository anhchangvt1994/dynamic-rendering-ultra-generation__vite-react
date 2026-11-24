import { Fragment, useEffect, useRef } from 'react'
import { filterEntries } from './logModel.mjs'
import { avatarChain } from '../sprites.mjs'

type Filter = 'all' | 'mine' | 'foe'
const FILTERS: [Filter, string][] = [['all', 'Tất cả'], ['mine', 'Phe ta'], ['foe', 'Đối thủ']]

/** Chat-style battle log: avatar on the left, our bubbles blue, the foe's red, grouped by turn. */
export default function BattleLog({ entries, speciesOf, filter, onFilter, onClose }: { entries: any[]; speciesOf: (uid: string) => number; filter: Filter; onFilter: (f: Filter) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const prev = document.activeElement as HTMLElement | null
    el.querySelector<HTMLElement>('.bt-log-x')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose()
      if (e.key !== 'Tab') return
      const f = [...el.querySelectorAll<HTMLElement>('button')]
      if (!f.length) return
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus() }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.() }
  }, [onClose])
  const shown = filterEntries(entries, filter)
  // follow new entries only while the reader is at the bottom; scrolling up to read stays put
  const atBottom = useRef(true)
  useEffect(() => { if (atBottom.current) list.current?.scrollTo({ top: list.current.scrollHeight }) }, [shown.length])
  let lastTurn = -1
  return (
    <>
      <div className="bt-log-scrim" onClick={onClose} />
      <section ref={box} className="bt-log" role="dialog" aria-modal="true" aria-label="Nhật ký trận">
        <header className="bt-log-head">
          <strong>📜 Nhật ký trận</strong>
          <button type="button" className="bt-log-x" aria-label="Đóng nhật ký" onClick={onClose}>×</button>
        </header>
        <div className="bt-log-filters" role="group" aria-label="Lọc">
          {FILTERS.map(([k, label]) => <button key={k} type="button" className="bt-log-chip" aria-pressed={filter === k} onClick={() => onFilter(k)}>{label}</button>)}
        </div>
        <div ref={list} className="bt-log-list" aria-live="polite" onScroll={(e) => { const el = e.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24 }}>
          {!shown.length && <p className="bt-log-empty">Chưa có diễn biến nào.</p>}
          {shown.map((x, i) => {
            const sep = x.turn !== lastTurn
            lastTurn = x.turn
            return (
              <Fragment key={`${x.turn}:${x.act}:${x.uid}:${i}`}>
                {sep && <div className="bt-log-turn">— LƯỢT {x.turn} —</div>}
                <article className="bt-log-msg" data-side={x.side}>
                  <img className="bt-log-av" src={avatarChain(speciesOf(x.uid))[0]} alt="" width={32} height={32} loading="lazy" />
                  <div className="bt-log-bub">
                    <div className="bt-log-hd"><span>{x.title}</span>{x.first && <small>đi trước</small>}</div>
                    <ul>
                      {x.lines.map((l: any, k: number) => (
                        <li key={k}>
                          <span aria-hidden="true">{l.icon}</span>
                          <span className="bt-log-txt">{l.text}{l.source && <em className="bt-log-src">{l.source}</em>}</span>
                          {l.value && <b data-tone={l.tone}>{l.value}</b>}
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              </Fragment>
            )
          })}
        </div>
      </section>
    </>
  )
}
