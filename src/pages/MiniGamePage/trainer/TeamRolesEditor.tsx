import styled from 'styled-components'
import IndividualArt from 'pages/BagPage/individuals/IndividualArt'
import { ROLE_META, TACTICAL_ROLES, rolesForMember, suggestRolesFor } from 'pages/BattlePage/auto/roles.mjs'
import { selectOpeningFormation } from 'pages/BattlePage/auto/formation.mjs'

export type RoleAssignment = { primary: string; secondary: string | null }
export type RoleMap = Record<string, RoleAssignment>

const RolesStyle = styled.section`
  display: grid;
  gap: 10px;
  padding: 12px;
  border: 1.5px solid rgba(255, 212, 92, 0.25);
  border-radius: 16px;
  background: rgba(18, 12, 34, 0.55);

  .tr-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .tr-head h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 900;
    color: #ffe27a;
  }
  .tr-auto-btn {
    min-height: 32px;
    padding: 4px 10px;
    border: 1.5px solid rgba(255, 226, 122, 0.45);
    border-radius: 999px;
    background: rgba(255, 226, 122, 0.14);
    color: #ffe27a;
    font: inherit;
    font-size: 11px;
    font-weight: 800;
    cursor: pointer;
  }
  .tr-sub {
    margin: 0;
    font-size: 11px;
    line-height: 1.4;
    color: rgba(255, 255, 255, 0.72);
  }
  .tr-pitch {
    display: grid;
    gap: 6px;
    padding: 9px;
    border-radius: 12px;
    background: linear-gradient(135deg, rgba(42, 118, 72, 0.42), rgba(24, 72, 56, 0.48));
    border: 1px solid rgba(95, 227, 180, 0.32);
  }
  .tr-pitch-cols {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 5px;
    text-align: center;
    font-size: 10px;
    font-weight: 800;
    color: rgba(255, 255, 255, 0.78);
  }
  .tr-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 5px;
  }
  .tr-cell {
    min-height: 46px;
    padding: 4px;
    border-radius: 8px;
    border: 1px dashed rgba(255, 255, 255, 0.22);
    background: rgba(12, 10, 24, 0.35);
    display: grid;
    place-items: center;
    text-align: center;
    gap: 2px;
  }
  .tr-cell[data-occ='true'] {
    border-style: solid;
    border-color: #ffcf5a;
    background: rgba(255, 207, 90, 0.18);
  }
  .tr-cell b {
    font-size: 10px;
    line-height: 1.15;
    color: #fff;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
    white-space: nowrap;
  }
  .tr-cell small {
    font-size: 9px;
    font-weight: 800;
    color: #ffcf5a;
  }
  .tr-list {
    display: grid;
    gap: 7px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .tr-row {
    display: grid;
    gap: 6px;
    padding: 8px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
  }
  .tr-mon {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .tr-mon > div {
    min-width: 0;
    flex: 1;
  }
  .tr-mon b {
    display: block;
    font-size: 13px;
    color: #fff;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tr-mon small {
    display: block;
    font-size: 11px;
    color: rgba(255, 255, 255, 0.68);
  }
  .tr-selects {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }
  .tr-selects label {
    display: grid;
    gap: 3px;
    font-size: 10px;
    font-weight: 800;
    color: rgba(255, 255, 255, 0.78);
  }
  .tr-selects select {
    width: 100%;
    min-height: 34px;
    padding: 4px 6px;
    border-radius: 8px;
    border: 1.5px solid rgba(255, 255, 255, 0.25);
    background: #1a1230;
    color: #fff;
    font: inherit;
    font-size: 12px;
    font-weight: 700;
  }
  @media (max-width: 359px) {
    .tr-selects {
      grid-template-columns: 1fr;
    }
  }
`

const COL_LABELS = ['Cuối sân (Xa)', 'Giữa sân', 'Sát lưới (Đầu)']

export default function TeamRolesEditor({
  members,
  roles,
  onChange,
}: {
  members: { uid: string; speciesId: number; name: string; stats?: number[] | Record<string, number>; moves?: string[] }[]
  roles: RoleMap
  onChange: (next: RoleMap) => void
}) {
  if (!members.length) return null

  const cfg = { v: 1, enabled: true, speed: 1, rolesByPokemon: roles }
  const formation = selectOpeningFormation(
    members.map((m) => ({ uid: m.uid, species: m.speciesId, stats: m.stats, moves: m.moves })),
    [],
    members.length >= 2 ? '2v2' : '1v1',
    cfg
  )
  const byCell = new Map<string, { name: string; speciesId: number; role: string }>()
  for (const uid of formation.activeUids) {
    const p = formation.positions[uid]
    const m = members.find((x) => x.uid === uid)
    if (!p || !m) continue
    const r = rolesForMember(cfg, uid, { species: m.speciesId, stats: m.stats, moves: m.moves })
    byCell.set(`${p.lane}:${p.col}`, {
      name: m.name,
      speciesId: m.speciesId,
      role: (ROLE_META as any)[r.primary]?.label ?? r.primary,
    })
  }

  const updateMember = (uid: string, patch: Partial<RoleAssignment>, fallback: RoleAssignment) => {
    const cur = roles[uid] ?? fallback
    const nextPrimary = patch.primary ?? cur.primary
    let nextSecondary = patch.secondary !== undefined ? patch.secondary : cur.secondary
    if (nextSecondary === nextPrimary) nextSecondary = null
    onChange({ ...roles, [uid]: { primary: nextPrimary, secondary: nextSecondary } })
  }

  const resetSuggested = () => {
    const next = { ...roles }
    for (const m of members) {
      next[m.uid] = suggestRolesFor({ species: m.speciesId, stats: m.stats, moves: m.moves })
    }
    onChange(next)
  }

  return (
    <RolesStyle aria-label="Vai trò chiến thuật Auto Battle">
      <div className="tr-head">
        <h3>Vai trò chiến thuật (Auto Battle)</h3>
        <button type="button" className="tr-auto-btn" onClick={resetSuggested}>
          Gợi ý tự động
        </button>
      </div>
      <p className="tr-sub">
        Gán 1 vai trò chính + 1 phụ cho từng Pokémon. Vào trận Auto tự chọn cặp mở màn, xếp ô 3×3 và xoay cả 4 chiêu theo vai trò.
      </p>
      <div className="tr-pitch" aria-label="Sơ đồ mở màn 3x3 dự kiến">
        <div className="tr-pitch-cols">
          {COL_LABELS.map((t) => <span key={t}>{t}</span>)}
        </div>
        <div className="tr-grid">
          {[0, 1, 2].flatMap((lane) =>
            [2, 1, 0].map((col) => {
              const occ = byCell.get(`${lane}:${col}`)
              return (
                <div key={`${lane}:${col}`} className="tr-cell" data-occ={Boolean(occ)}>
                  {occ ? (
                    <>
                      <IndividualArt speciesId={occ.speciesId} name={occ.name} size={26} />
                      <b>{occ.name}</b>
                      <small>{occ.role}</small>
                    </>
                  ) : (
                    <small style={{ opacity: 0.35 }}>·</small>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>
      <ul className="tr-list">
        {members.map((m) => {
          const resolved = rolesForMember(cfg, m.uid, { species: m.speciesId, stats: m.stats, moves: m.moves })
          const meta = (ROLE_META as any)[resolved.primary]
          return (
            <li key={m.uid} className="tr-row">
              <div className="tr-mon">
                <IndividualArt speciesId={m.speciesId} name={m.name} size={36} />
                <div>
                  <b>{m.name}</b>
                  <small>{meta?.soccer}: {meta?.summary}</small>
                </div>
              </div>
              <div className="tr-selects">
                <label>
                  Vai trò chính
                  <select
                    aria-label={`Vai trò chính của ${m.name}`}
                    value={resolved.primary}
                    onChange={(e) => updateMember(m.uid, { primary: e.target.value }, resolved)}
                  >
                    {TACTICAL_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {(ROLE_META as any)[r].label} ({(ROLE_META as any)[r].soccer})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Vai trò phụ
                  <select
                    aria-label={`Vai trò phụ của ${m.name}`}
                    value={resolved.secondary ?? ''}
                    onChange={(e) => updateMember(m.uid, { secondary: e.target.value || null }, resolved)}
                  >
                    <option value="">Không chọn</option>
                    {TACTICAL_ROLES.filter((r) => r !== resolved.primary).map((r) => (
                      <option key={r} value={r}>
                        {(ROLE_META as any)[r].label} ({(ROLE_META as any)[r].soccer})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </li>
          )
        })}
      </ul>
    </RolesStyle>
  )
}
