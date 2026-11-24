import { useId, type ReactElement } from 'react'

const pts = (n: number, r1: number, r2: number, rot = -90, cx = 32, cy = 32) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = ((rot + (i * 180) / n) * Math.PI) / 180
    const r = i % 2 ? r2 : r1
    return `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`
  })
const burst = (n: number, r1: number, r2: number, rot = -90, cx = 32, cy = 32) => `M${pts(n, r1, r2, rot, cx, cy).join('L')}Z`
const ngon = (n: number, r: number, rot = -90, cx = 32, cy = 32) => `M${pts(n, r, r, rot, cx, cy).filter((_, i) => i % 2 === 0).join('L')}Z`

/** One frame per region: the badge's silhouette. */
const FRAMES: Record<string, string> = {
  kanto: 'M32 3a29 29 0 1 0 .01 0z',
  johto: ngon(6, 31, 0),
  hoenn: ngon(8, 31, -67.5),
  sinnoh: 'M32 3 56 9v21c0 15-10 25-24 31C18 55 8 45 8 30V9z',
  unova: ngon(4, 32),
  kalos: burst(10, 31, 25),
  alola: burst(4, 32, 17),
  galar: ngon(5, 31),
  paldea: burst(12, 31, 27),
}

/** One emblem per type, drawn in a 24-box. c = body colour, k = detail colour. */
const EMBLEMS: Record<string, (c: string, k: string) => ReactElement> = {
  normal: (c, k) => <><circle cx="12" cy="12" r="9" fill="none" stroke={c} strokeWidth="2.6" /><circle cx="12" cy="12" r="3.6" fill={c} /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" stroke={k} strokeWidth="1.4" /></>,
  fire: (c, k) => <><path d="M12 1.5c1 4.5 6 6.5 6 12a6 6 0 0 1-12 0c0-2.4 1.2-3.8 2.4-5 .2 2 1 3 2 3.2C9.5 8 10.5 4.5 12 1.5z" fill={c} /><path d="M12 22a3 3 0 0 1-3-3c0-2 1.8-2.8 3-5 1.2 2.2 3 3 3 5a3 3 0 0 1-3 3z" fill={k} opacity=".55" /></>,
  water: (c, k) => <><path d="M12 1.5C8 7.5 5 10.8 5 15a7 7 0 0 0 14 0c0-4.2-3-7.5-7-13.5z" fill={c} /><path d="M8.5 15a3.5 3.5 0 0 0 3 3.4" fill="none" stroke={k} strokeWidth="1.6" strokeLinecap="round" opacity=".6" /></>,
  electric: (c, k) => <><path d="M14 1 4.5 13.5h6L9 23l10.5-13.5h-6.6z" fill={c} /><path d="M14 1 9 8" stroke={k} strokeWidth="1.2" opacity=".5" /></>,
  grass: (c, k) => <><path d="M4 20C3 9.5 9.5 3.5 21 3.5 21 15 15 21 4 20z" fill={c} /><path d="M4 20 15 9" stroke={k} strokeWidth="1.5" strokeLinecap="round" opacity=".6" /></>,
  ice: (c, k) => <><g stroke={c} strokeWidth="2.2" strokeLinecap="round" fill="none"><path d="M12 2v20M3.3 7 20.7 17M3.3 17 20.7 7" /><path d="m9 3.5 3 2.5 3-2.5M9 20.5 12 18l3 2.5" strokeWidth="1.6" /></g><circle cx="12" cy="12" r="2.2" fill={k} /></>,
  fighting: (c, k) => <><path d={burst(8, 11.5, 6.2, -90, 12, 12)} fill={c} /><circle cx="12" cy="12" r="3.2" fill={k} opacity=".55" /></>,
  poison: (c, k) => <><circle cx="9" cy="14.5" r="5.5" fill={c} /><circle cx="17" cy="8.5" r="4" fill={c} /><circle cx="16.5" cy="17.5" r="2.8" fill={c} /><circle cx="7.5" cy="13" r="1.4" fill={k} opacity=".5" /></>,
  ground: (c, k) => <><path d="M1.5 20.5 9 6.5l4.2 7.3 2.8-4 6.5 10.7z" fill={c} /><path d="M9 6.5 11 11l-2.5 1.5L7 10zM16 9.8l1.5 2.7-1.5-.5z" fill={k} opacity=".45" /></>,
  flying: (c, k) => <><path d="M2 17.5C8 17.5 12.5 13.5 13.5 5c3.2 3 4.5 7.5 3.5 11 2-1 4-3.2 5-6 .8 6.5-3.5 12-10 12-3.5 0-6-1-8-2.5z" fill={c} /><path d="M6 18c4-1 7-4 8-8" stroke={k} strokeWidth="1.3" fill="none" opacity=".5" /></>,
  psychic: (c, k) => <><path d="M1 12C5 5.5 19 5.5 23 12 19 18.5 5 18.5 1 12z" fill={c} /><circle cx="12" cy="12" r="4.2" fill={k} /><circle cx="13.2" cy="10.8" r="1.3" fill={c} /></>,
  bug: (c, k) => <><ellipse cx="12" cy="14.5" rx="5.5" ry="7" fill={c} /><circle cx="12" cy="6" r="3.2" fill={c} /><path d="M10.5 3.5 8 1M13.5 3.5 16 1M6.5 12 2 10M17.5 12 22 10M6.8 17 2.5 19M17.2 17l4.3 2" stroke={c} strokeWidth="1.5" strokeLinecap="round" fill="none" /><path d="M12 9v11" stroke={k} strokeWidth="1.3" opacity=".5" /></>,
  rock: (c, k) => <><path d="M7 3h10l5.5 7.5L12 22 1.5 10.5z" fill={c} /><path d="M1.5 10.5h21M7 3l5 7.5L17 3M12 10.5V22" stroke={k} strokeWidth="1.1" fill="none" opacity=".5" /></>,
  ghost: (c, k) => <><path d="M4.5 22V10a7.5 7.5 0 0 1 15 0v12l-3.8-2.6L12 22l-3.7-2.6z" fill={c} /><circle cx="9.2" cy="10.5" r="1.7" fill={k} /><circle cx="14.8" cy="10.5" r="1.7" fill={k} /></>,
  dragon: (c, k) => <><path d="M12 1.5 21.5 8v8.5L12 22.5 2.5 16.5V8z" fill={c} /><path d="m7 11 5 4 5-4M7 7.5l5 4 5-4" stroke={k} strokeWidth="1.8" strokeLinecap="round" fill="none" opacity=".6" /></>,
  dark: (c, k) => <><path d="M16 2a10 10 0 1 0 5.5 16.5A8.5 8.5 0 0 1 16 2z" fill={c} /><circle cx="17.5" cy="6.5" r="1.1" fill={c} /></>,
  steel: (c, k) => <><path d={burst(8, 11.5, 8.8, -90, 12, 12)} fill={c} /><circle cx="12" cy="12" r="3.8" fill={k} /></>,
  fairy: (c, k) => <><path d="M12 .8c1 6 4.5 10 11 11.2-6.5 1.2-10 5.2-11 11.2-1-6-4.5-10-11-11.2C7.5 10.8 11 6.8 12 .8z" fill={c} /><circle cx="12" cy="12" r="2" fill={k} opacity=".5" /></>,
}

/** A gym badge: the region sets its shape, the type its emblem and colour; `idx` (0-7) sets the tick ring. Not won = a black silhouette. */
export function BadgeArt({ region, type, color, idx, won, size = 50 }: { region: string; type: string; color: string; idx: number; won: boolean; size?: number }) {
  const id = useId().replace(/:/g, '')
  const frame = FRAMES[region] ?? FRAMES.kanto
  const Emblem = EMBLEMS[type] ?? EMBLEMS.normal
  const n = idx + 4
  const lit = (a: number) => `color-mix(in srgb, ${color} ${a}%, #fff)`
  const dark = (a: number) => `color-mix(in srgb, ${color} ${a}%, #000)`
  const emblem = (c: string, k: string) => <g transform="translate(32 32) scale(1.08) translate(-12 -12)">{Emblem(c, k)}</g>
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" data-won={won || undefined} className="bc-art">
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lit(55)} />
          <stop offset=".5" stopColor={color} />
          <stop offset="1" stopColor={dark(62)} />
        </linearGradient>
        <linearGradient id={`m${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff8e0" />
          <stop offset="1" stopColor="#d9a93c" />
        </linearGradient>
        <clipPath id={`c${id}`}><path d={frame} /></clipPath>
      </defs>
      {won ? (
        <>
          <path d={frame} fill={`url(#m${id})`} stroke="#3b2a52" strokeWidth="2.5" strokeLinejoin="round" />
          <g transform="translate(32 32) scale(.86) translate(-32 -32)">
            <path d={frame} fill={`url(#g${id})`} stroke={dark(45)} strokeWidth="1.5" strokeLinejoin="round" />
            <circle cx="32" cy="32" r="22.5" pathLength="100" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.4" strokeDasharray={`${50 / n} ${50 / n}`} />
          </g>
          {emblem('#fff', dark(50))}
          <g clipPath={`url(#c${id})`}><ellipse cx="22" cy="14" rx="22" ry="9" transform="rotate(-28 22 14)" fill="#fff" opacity=".28" /></g>
        </>
      ) : (
        <>
          <path d={frame} fill="#15111d" stroke="#000" strokeWidth="2.5" strokeLinejoin="round" />
          <g transform="translate(32 32) scale(.86) translate(-32 -32)"><path d={frame} fill="none" stroke="#fff" strokeOpacity=".1" strokeWidth="1.5" strokeLinejoin="round" /></g>
          {emblem('#2b2438', '#15111d')}
        </>
      )}
    </svg>
  )
}

/** A title's crest: rosette for badge milestones, octagon for gyms, star for the Elite Four, crowned shield for champions, prism for the legend. */
export function Crest({ id, owned, size = 52 }: { id: string; owned: boolean; size?: number }) {
  const uid = useId().replace(/:/g, '')
  const kind = id === 'legend' ? 'legend' : id.endsWith('_gyms') ? 'gyms' : id.endsWith('_elite4') ? 'elite4' : id.endsWith('_champion') ? 'champion' : 'count'
  const num = ({ challenger: '1', badges_8: '8', badges_24: '24', badges_all: '68' } as Record<string, string>)[id]
  const frame = kind === 'gyms' ? ngon(8, 27, -67.5, 28, 28) : kind === 'elite4' ? burst(4, 28, 15, -90, 28, 28) : kind === 'legend' ? ngon(4, 28, -90, 28, 28) : kind === 'champion' ? 'M28 2 50 8v18c0 13-9 22-22 28C15 48 6 39 6 26V8z' : burst(14, 27, 23, -90, 28, 28)
  return (
    <svg viewBox="0 0 56 56" width={size} height={size} aria-hidden="true" className="bc-crest" data-kind={kind} data-won={owned || undefined}>
      <defs>
        <linearGradient id={`t${uid}`} x1="0" y1="0" x2="1" y2="1">
          {kind === 'legend' ? (
            ['#ff6b8a', '#ffcf5a', '#5fe3b4', '#7aa8ff', '#c58bff'].map((c, i) => <stop key={c} offset={i / 4} stopColor={c} />)
          ) : (
            <><stop offset="0" stopColor="var(--tl)" /><stop offset="1" stopColor="var(--td)" /></>
          )}
        </linearGradient>
      </defs>
      <path d={frame} fill={owned ? `url(#t${uid})` : '#15111d'} stroke={owned ? '#3b2a52' : '#000'} strokeWidth="2" strokeLinejoin="round" />
      <g fill={owned ? '#fff' : '#2b2438'} stroke={owned ? '#3b2a52' : 'none'} strokeWidth=".8" strokeLinejoin="round">
        {kind === 'count' && <><circle cx="28" cy="28" r="15" fill="none" stroke={owned ? '#fff' : '#2b2438'} strokeWidth="1.6" /><text x="28" y="34" textAnchor="middle" fontSize={num && num.length > 1 ? 15 : 19} fontWeight="900" stroke="none">{num}</text></>}
        {kind === 'gyms' && <>{Array.from({ length: 8 }, (_, i) => <circle key={i} cx={28 + 15 * Math.cos((i * Math.PI) / 4)} cy={28 + 15 * Math.sin((i * Math.PI) / 4)} r="3" />)}<circle cx="28" cy="28" r="7" /></>}
        {kind === 'elite4' && <>{[0, 1, 2, 3].map((i) => <path key={i} d="M0-5 3 0 0 5-3 0z" transform={`translate(${28 + 8 * Math.cos((i * Math.PI) / 2 + Math.PI / 4)} ${28 + 8 * Math.sin((i * Math.PI) / 2 + Math.PI / 4)})`} />)}</>}
        {kind === 'champion' && <path d="M14 38 16 19l7.5 9L28 16l4.5 12L40 19l2 19z" />}
        {kind === 'legend' && <path d="M28 12 40 28 28 44 16 28zM16 28h24M28 12v32" fill="none" stroke={owned ? '#fff' : '#2b2438'} strokeWidth="2" />}
      </g>
    </svg>
  )
}
