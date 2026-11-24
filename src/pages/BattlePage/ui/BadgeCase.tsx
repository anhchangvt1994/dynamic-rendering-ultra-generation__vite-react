import { useEffect, useState } from 'react'
import styled from 'styled-components'
import { getSupabase } from 'app/supabase/client'
import { TYPE_DATA } from 'components/pokemon-page/type-data.mjs'
import { fetchBattleProfile, setTitle } from '../progress.mjs'
import { TITLES, badgeLabel, regionProgress, titleOf } from '../rewards.mjs'
import { BadgeArt, Crest } from './BadgeArt'

type Profile = { badges: { gym: string; at: string }[]; titles: string[]; title: string | null; beaten: string[] }

/** The badge case and title shelf: every region's gym badges, Elite Four and champion, and the titles to wear. */
export default function BadgeCase({ onTitle }: { onTitle?: (title: string | null) => void }) {
  const [p, setP] = useState<Profile | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    getSupabase().then(fetchBattleProfile).then((x: any) => live && setP(x), (e: any) => live && setErr(e?.message ?? 'Không tải được hộp huy hiệu.'))
    return () => { live = false }
  }, [])
  if (err) return <p role="alert">{err}</p>
  if (!p) return <CaseStyle aria-busy="true"><p className="bc-note">Đang mở hộp huy hiệu…</p></CaseStyle>
  const regions = regionProgress(new Set(p.beaten), new Set(p.badges.map((b) => b.gym)))
  const total = regions.reduce((n, r) => n + r.leaders.length, 0)
  const owned = new Set(p.titles)
  const wear = async (t: string | null) => {
    if (busy) return
    setBusy(true)
    try {
      await setTitle(await getSupabase(), t)
      setP({ ...p, title: t })
      onTitle?.(t)
    } catch (e: any) {
      setErr(e?.message ?? 'Không đổi được danh hiệu.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <CaseStyle>
      <p className="bc-sum"><b>{p.badges.length}</b>/{total} huy hiệu · <b>{p.titles.length}</b>/{TITLES.length} danh hiệu</p>
      <h3>Huy hiệu</h3>
      {regions.map((r) => (
        <section key={r.id} className="bc-region" data-region={r.id}>
          <h4>{r.name} <small>{r.leaders.filter((g) => g.won).length}/{r.leaders.length}</small></h4>
          <ol className="bc-badges">
            {r.leaders.map((g, i) => (
              <li key={g.id} data-won={g.won || undefined} title={`${badgeLabel(g)} · ${g.leader}${g.won ? '' : ' (chưa có)'}`} aria-label={`${badgeLabel(g)}${g.won ? '' : ', chưa có'}`}>
                <BadgeArt region={r.id} type={g.type} color={(TYPE_DATA as any)[g.type]?.color ?? '#ffd24a'} idx={i} won={g.won} />
                <span>{g.leader}</span>
              </li>
            ))}
          </ol>
          <p className="bc-league">
            {r.elite.map((g) => <span key={g.id} data-won={g.won || undefined}>{g.leader}</span>)}
            {r.champion.map((g) => <span key={g.id} data-won={g.won || undefined} data-champ="">★ {g.leader}</span>)}
          </p>
        </section>
      ))}
      <h3>Danh hiệu</h3>
      <ul className="bc-titles">
        {TITLES.map((id) => {
          const t = titleOf(id)
          const has = owned.has(id)
          const on = p.title === id
          const kind = id === 'legend' ? 'legend' : id.endsWith('_gyms') ? 'gyms' : id.endsWith('_elite4') ? 'elite4' : id.endsWith('_champion') ? 'champion' : 'count'
          return (
            <li key={id} data-kind={kind}>
              <button type="button" disabled={!has || busy} data-on={on || undefined} aria-pressed={on} onClick={() => wear(on ? null : id)} title={t.hint}>
                <Crest id={id} owned={has} />
                <span className="bc-tt">
                  <b>{has ? t.label : '???'}</b>
                  <small>{has ? (on ? 'Đang đeo · bấm để bỏ' : 'Bấm để đeo') : t.hint}</small>
                </span>
                {on && <i className="bc-worn" aria-hidden="true">Đang đeo</i>}
              </button>
            </li>
          )
        })}
      </ul>
    </CaseStyle>
  )
}

const CaseStyle = styled.div`
  --ink: #3b2a52;
  display: grid;
  gap: 10px;
  /* the sheet is dark: headings read light, the cards carry their own ink */
  color: #fff;
  h3 {
    margin: 8px 0 0;
    font-size: 16px;
    font-weight: 900;
  }
  h4 {
    margin: 0 0 6px;
    font-size: 14px;
    font-weight: 900;
    small {
      opacity: 0.6;
    }
  }
  .bc-note,
  .bc-sum {
    margin: 0;
    font-weight: 700;
  }
  .bc-titles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
    li {
      --tl: #ffe48a;
      --td: #e8962b;
    }
    li[data-kind='gyms'] { --tl: #8ff0c4; --td: #1f9d76; }
    li[data-kind='elite4'] { --tl: #c9a8ff; --td: #6b3fd1; }
    li[data-kind='champion'] { --tl: #ff9db2; --td: #d93a5f; }
    li[data-kind='legend'] {
      grid-column: 1 / -1;
      order: 99;
    }
    button {
      position: relative;
      width: 100%;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 12px 8px 8px;
      text-align: left;
      font: inherit;
      color: #fff;
      border: 0;
      border-radius: 16px;
      background: linear-gradient(135deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.05));
      box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--tl) 70%, transparent);
      overflow: hidden;
      cursor: pointer;
      transition: transform 140ms, box-shadow 140ms;
      &::after {
        content: '';
        position: absolute;
        inset: 0;
        pointer-events: none;
        background: linear-gradient(105deg, transparent 38%, rgba(255, 255, 255, 0.28) 50%, transparent 62%) -140% 0 / 70% 100% no-repeat;
      }
      &:hover:not(:disabled)::after {
        background-position: 240% 0;
        transition: background-position 700ms;
      }
      &:active:not(:disabled) {
        transform: scale(0.98);
      }
      &:focus-visible {
        outline: 2px solid #fff;
        outline-offset: 2px;
      }
      &:disabled {
        cursor: default;
        color: rgba(255, 255, 255, 0.6);
        background: rgba(0, 0, 0, 0.28);
        box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.12);
      }
      &[data-on] {
        box-shadow: inset 0 0 0 2px var(--tl), 0 0 18px color-mix(in srgb, var(--tl) 55%, transparent);
        background: linear-gradient(135deg, color-mix(in srgb, var(--td) 70%, #1b1030), rgba(255, 255, 255, 0.08));
      }
    }
    .bc-crest {
      flex: none;
      filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.45));
    }
    .bc-tt {
      display: grid;
      gap: 2px;
      min-width: 0;
      b {
        font-size: 14px;
        line-height: 18px;
        font-weight: 900;
      }
      small {
        font-size: 11px;
        line-height: 14px;
        font-weight: 700;
        opacity: 0.8;
      }
    }
    .bc-worn {
      position: absolute;
      top: 0;
      right: 0;
      padding: 1px 8px 2px 10px;
      border-radius: 0 0 0 10px;
      font-size: 10px;
      line-height: 14px;
      font-style: normal;
      font-weight: 900;
      color: #3b2a52;
      background: var(--tl);
    }
    li[data-kind='legend'] button:not(:disabled) {
      background: linear-gradient(120deg, rgba(255, 107, 138, 0.35), rgba(255, 207, 90, 0.3), rgba(95, 227, 180, 0.3), rgba(122, 168, 255, 0.35));
      box-shadow: inset 0 0 0 2px #ffe48a;
    }
  }
  /* each region's badges sit on a velvet tray */
  .bc-region {
    padding: 10px 10px 12px;
    border-radius: 16px;
    background:
      radial-gradient(120% 90% at 50% 0, rgba(255, 255, 255, 0.14), transparent 60%),
      linear-gradient(180deg, #4a3568, #2a1d42);
    box-shadow: inset 0 0 0 2px #ffcf5a66, inset 0 6px 14px rgba(0, 0, 0, 0.35), 0 3px 0 rgba(0, 0, 0, 0.3);
  }
  .bc-badges {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(56px, 1fr));
    gap: 8px 4px;
    margin: 0;
    padding: 0;
    list-style: none;
    li {
      display: grid;
      justify-items: center;
      gap: 2px;
      min-width: 0;
    }
    .bc-art {
      filter: drop-shadow(0 3px 2px rgba(0, 0, 0, 0.45));
    }
    .bc-art[data-won] {
      animation: bc-shine 3.6s ease-in-out infinite;
    }
    li:nth-child(2n) .bc-art[data-won] { animation-delay: 0.6s; }
    li:nth-child(3n) .bc-art[data-won] { animation-delay: 1.3s; }
    li span {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 10px;
      font-weight: 800;
      opacity: 0.45;
    }
    li[data-won] span {
      opacity: 1;
    }
  }
  @keyframes bc-shine {
    0%, 70%, 100% { filter: drop-shadow(0 3px 2px rgba(0, 0, 0, 0.45)); }
    85% { filter: drop-shadow(0 3px 2px rgba(0, 0, 0, 0.45)) brightness(1.25) saturate(1.2); }
  }
  @media (prefers-reduced-motion: reduce) {
    .bc-badges .bc-art[data-won] { animation: none; }
    .bc-titles button::after { display: none; }
  }
  .bc-league {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 10px 0 0;
    span {
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      color: rgba(255, 255, 255, 0.5);
      background: rgba(0, 0, 0, 0.3);
    }
    span[data-won] {
      color: #3b2a52;
      background: #d9c4ff;
    }
    span[data-champ][data-won] {
      background: #ffe48a;
    }
  }
`
