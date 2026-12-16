import { useEffect, useId, useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import { getSupabase } from 'app/supabase/client'
import { refreshIndividuals } from 'pages/BagPage/individuals/individualStore'
import { holdItem } from 'pages/BagPage/heldClient.mjs'
import { refreshHeld, useHeldStore } from 'pages/BagPage/heldStore'
import { HELD_TEXT } from 'pages/BattlePage/heldItems.mjs'
import { TYPES, analyze } from 'pages/BattlePage/insights/analyze.mjs'
import { suggest } from 'pages/BattlePage/insights/suggest.mjs'
import { moveAdvice } from 'pages/BattlePage/insights/moves.mjs'
import { loadLearnset, type Learnset } from 'pages/MyPokemonPage/build/useLearnset'
import { myPokemonPath } from 'pages/MyPokemonPage/paths.mjs'
import { DISCLAIMER, cellLabel, cellSymbol, findingText, moveText, suggestionText, typeLabel } from 'pages/BattlePage/insights/copy.mjs'
import type { RoleMap } from './TeamRolesEditor'

export type InsightMember = { uid: string; species: number; level?: number; stats?: number[]; moves?: string[]; item?: string | null }

type Action =
  | { type: 'equip'; uid: string; itemId: string | null }
  | { type: 'role'; uid: string; next: { primary: string; secondary: string | null } | null }
  | { type: 'team'; members: string[] }

type Finding = { id: string; level: string; params: object }
type Analysis = {
  size: number
  offence: Record<string, string>
  defence: Record<string, { score: number; level: string }>
  findings: Finding[]
}
type Suggestion = { id: string; kind: string; params: object; apply: Action; undo: Action }
type MoveAdvice = { id: string; kind: 'move'; gain: number; params: { uid: string; move: string; type: string; level: number; covers: string[] } }

const Style = styled.section`
  display: grid;
  gap: 10px;
  padding: 12px;
  border: 1.5px solid rgba(95, 227, 180, 0.28);
  border-radius: 16px;
  background: rgba(18, 12, 34, 0.55);
  color: #fff;

  .ti-toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    min-height: 44px;
    padding: 6px 10px;
    border: 1.5px solid rgba(95, 227, 180, 0.4);
    border-radius: 12px;
    background: rgba(95, 227, 180, 0.1);
    color: #9ff0d3;
    font: inherit;
    font-size: 14px;
    font-weight: 900;
    cursor: pointer;
  }
  .ti-note {
    margin: 0;
    font-size: 11px;
    line-height: 1.4;
    color: rgba(255, 255, 255, 0.72);
  }
  h4 {
    margin: 4px 0 0;
    font-size: 12px;
    font-weight: 800;
    color: #ffe27a;
  }
  .ti-strip {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(52px, 1fr));
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ti-cell {
    display: grid;
    justify-items: center;
    gap: 1px;
    padding: 4px 2px;
    border: 1.5px solid rgba(255, 255, 255, 0.18);
    border-radius: 8px;
    font-size: 10px;
    font-weight: 700;
    line-height: 1.2;
    text-align: center;
    overflow-wrap: anywhere;
  }
  .ti-cell b {
    font-size: 13px;
  }
  .ti-cell[data-level='strong'],
  .ti-cell[data-level='solid'] {
    border-color: #5fe3b4;
    background: rgba(95, 227, 180, 0.16);
  }
  .ti-cell[data-level='weak'],
  .ti-cell[data-level='exposed'] {
    border-color: #ff8f7a;
    background: rgba(255, 120, 100, 0.16);
  }
  .ti-legend {
    margin: 0;
    font-size: 11px;
    color: rgba(255, 255, 255, 0.72);
  }
  .ti-findings,
  .ti-suggestions {
    display: grid;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ti-finding {
    padding: 7px 9px;
    border-left: 4px solid rgba(255, 255, 255, 0.3);
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.05);
    font-size: 12px;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
  .ti-finding[data-level='problem'] {
    border-left-color: #ff8f7a;
  }
  .ti-finding[data-level='watch'] {
    border-left-color: #ffd45c;
  }
  .ti-finding[data-level='good'] {
    border-left-color: #5fe3b4;
  }
  .ti-card {
    display: grid;
    gap: 6px;
    padding: 9px 10px;
    border: 1.5px solid rgba(255, 255, 255, 0.18);
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.06);
    overflow-wrap: anywhere;
  }
  .ti-card strong {
    font-size: 13px;
  }
  .ti-card p {
    margin: 0;
    font-size: 12px;
    line-height: 1.4;
    opacity: 0.88;
  }
  .ti-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .ti-btn {
    min-height: 44px;
    padding: 6px 12px;
    border: 1.5px solid rgba(255, 226, 122, 0.45);
    border-radius: 999px;
    background: rgba(255, 226, 122, 0.12);
    color: #ffe27a;
    font: inherit;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
  }
  .ti-btn:disabled {
    opacity: 0.55;
    cursor: default;
  }
  .ti-btn[data-primary] {
    background: #ffe27a;
    color: #2a1e00;
  }
  a.ti-btn {
    display: inline-flex;
    align-items: center;
    text-decoration: none;
  }
  .ti-error {
    margin: 0;
    font-size: 12px;
    font-weight: 700;
    color: #ffb4a8;
  }
`

const STRIP = {
  offence: { title: 'Đội đánh hiệu quả hệ nào', legend: '▲ đánh hiệu quả · • bình thường · ▼ chiêu bị kháng hoặc miễn nhiễm' },
  defence: { title: 'Hệ nào gây khó cho đội', legend: '! bị khắc nặng · • bình thường · ✓ chống chịu tốt' },
} as const

function Strip({ kind, levels }: { kind: 'offence' | 'defence'; levels: Record<string, string> }) {
  return (
    <>
      <h4>{STRIP[kind].title}</h4>
      <ul className="ti-strip" aria-label={STRIP[kind].title}>
        {TYPES.map((type: string) => (
          <li key={type} className="ti-cell" data-level={levels[type]} aria-label={cellLabel(kind, type, levels[type])}>
            <b aria-hidden="true">{cellSymbol(kind, levels[type])}</b>
            <span aria-hidden="true">{typeLabel(type)}</span>
          </li>
        ))}
      </ul>
      <p className="ti-legend">{STRIP[kind].legend}</p>
    </>
  )
}

/** The qualitative team read: a 18-type diagram, findings and a few suggestions that can be applied and undone. */
export default function TeamInsights({
  members,
  candidates,
  slots,
  roles,
  scope,
  nameOfUid,
  onTeam,
  onRoles,
}: {
  members: InsightMember[]
  candidates: InsightMember[]
  slots: number
  roles: RoleMap
  /** which team is being analysed: switching it drops the pending undo, which belongs to the previous team */
  scope: string | number
  nameOfUid: (uid: string) => string
  onTeam: (ids: string[], undo?: boolean) => void
  onRoles: (next: RoleMap) => void
}) {
  const { held } = useHeldStore()
  const [open, setOpen] = useState(false)
  const [previewing, setPreviewing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [last, setLast] = useState<{ title: string; undo: Action } | null>(null)
  const bodyId = useId()
  const actionEpoch = useRef(0)
  useEffect(() => {
    // Invalidate pending UI completions on a team switch or unmount, even A → B → A.
    actionEpoch.current += 1
    return () => { actionEpoch.current += 1 }
  }, [scope])
  useEffect(() => {
    setLast(null)
    setPreviewing(null)
    setError(null)
  }, [scope])

  const [learnsets, setLearnsets] = useState<Record<string, Learnset | null>>({})
  const config = useMemo(() => ({ rolesByPokemon: roles }), [roles])
  // learnsets are public reference data, read only while the panel is open (one request per species, cached)
  const memberKey = members.map((m) => `${m.uid}:${m.species}`).join(',')
  useEffect(() => {
    if (!open) return
    let live = true
    Promise.all(members.map((m) => loadLearnset(m.species).then((d) => [m.uid, d] as const, () => [m.uid, null] as const))).then((pairs) => {
      if (live) setLearnsets(Object.fromEntries(pairs))
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, memberKey])
  // nothing is computed while the panel is collapsed
  const analysis = useMemo(() => (open ? (analyze(members, config) as Analysis) : null), [open, members, config])
  const suggestions = useMemo(
    () => (open ? (suggest(members, { config, stock: held ?? {}, candidates, slots }) as unknown as Suggestion[]) : []),
    [open, members, config, held, candidates, slots]
  )
  const advice = useMemo(
    () => (open && analysis ? (moveAdvice(members, analysis, learnsets) as MoveAdvice[]) : []),
    [open, analysis, members, learnsets]
  )
  const itemName = (id: string) => (HELD_TEXT as Record<string, { name: string }>)[id]?.name ?? id

  const perform = async (action: Action) => {
    if (action.type === 'equip') {
      await holdItem(await getSupabase(), action.uid, action.itemId)
      refreshHeld()
      refreshIndividuals()
    } else if (action.type === 'role') {
      const next = { ...roles }
      if (action.next) next[action.uid] = action.next
      else delete next[action.uid]
      onRoles(next)
    } else {
      onTeam(action.members, false)
    }
  }
  const run = async (title: string, apply: Action, undo: Action) => {
    const epoch = actionEpoch.current
    setBusy(true)
    setError(null)
    try {
      await perform(apply)
      if (epoch !== actionEpoch.current) return
      setLast({ title, undo })
      setPreviewing(null)
    } catch (e) {
      if (epoch === actionEpoch.current) setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const undoLast = async () => {
    if (!last) return
    const epoch = actionEpoch.current
    setBusy(true)
    setError(null)
    try {
      if (last.undo.type === 'team') onTeam(last.undo.members, true)
      else await perform(last.undo)
      if (epoch === actionEpoch.current) setLast(null)
    } catch (e) {
      if (epoch === actionEpoch.current) setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Style aria-label="Phân tích đội hình">
      <button type="button" className="ti-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
        <span>Phân tích đội</span>
        <span aria-hidden="true">{open ? '▲' : '▼'}</span>
      </button>
      {open && analysis && (
        <div id={bodyId} style={{ display: 'grid', gap: 10 }}>
          <p className="ti-note">{DISCLAIMER}</p>
          {analysis.size > 0 && (
            <>
              <Strip kind="offence" levels={analysis.offence} />
              <Strip kind="defence" levels={Object.fromEntries(TYPES.map((t: string) => [t, analysis.defence[t].level]))} />
            </>
          )}
          <h4>Nhận xét</h4>
          <ul className="ti-findings">
            {analysis.findings.map((f) => (
              <li key={f.id} className="ti-finding" data-level={f.level}>
                {findingText(f, nameOfUid)}
              </li>
            ))}
          </ul>
          <h4>Gợi ý thay đổi</h4>
          {suggestions.length === 0 ? (
            <p className="ti-note">Chưa có gợi ý an toàn nào cho đội hiện tại.</p>
          ) : (
            <ul className="ti-suggestions">
              {suggestions.map((s) => {
                const text = suggestionText(s, nameOfUid, itemName)
                return (
                  <li key={s.id} className="ti-card">
                    <strong>{text.title}</strong>
                    <p>{text.reason}</p>
                    {previewing === s.id && <p role="status">{text.preview}</p>}
                    <div className="ti-actions">
                      <button type="button" className="ti-btn" aria-expanded={previewing === s.id} onClick={() => setPreviewing(previewing === s.id ? null : s.id)}>
                        Xem trước
                      </button>
                      <button type="button" className="ti-btn" data-primary disabled={busy} onClick={() => run(text.title, s.apply, s.undo)}>
                        Áp dụng
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          {advice.length > 0 && (
            <>
              <h4>Chiêu có thể học (tham khảo)</h4>
              <ul className="ti-suggestions">
                {advice.map((a) => {
                  const text = moveText(a, nameOfUid)
                  return (
                    <li key={a.id} className="ti-card">
                      <strong>{text.title}</strong>
                      <p>{text.reason}</p>
                      <p>{text.warning}</p>
                      <div className="ti-actions">
                        <a className="ti-btn" href={myPokemonPath(a.params.uid)} target="_blank" rel="noopener noreferrer">
                          Mở trang Pokémon (tab mới)
                        </a>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
          {last && (
            <div className="ti-actions" role="status">
              <span className="ti-note">Đã áp dụng: {last.title}</span>
              <button type="button" className="ti-btn" disabled={busy} onClick={undoLast}>
                Hoàn tác
              </button>
            </div>
          )}
          {error && (
            <p className="ti-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </Style>
  )
}
