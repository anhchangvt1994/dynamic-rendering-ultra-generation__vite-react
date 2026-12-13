import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import styled from 'styled-components'
import { avatarChain } from '../sprites.mjs'
import { AUTO_SPEEDS, sanitizeAutoConfig } from '../auto/schema.mjs'
import { ROLE_META, rolesForMember } from '../auto/roles.mjs'
import { selectOpeningFormation } from '../auto/formation.mjs'

export type AutoTeamMember = {
  uid: string
  species: number
  name: string
  slot: number
  stats?: number[] | Record<string, number>
  moves: { id: string }[]
}

const ModalShell = styled.div`
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: grid;
  place-items: center;
  padding: 10px;
  background: rgba(18, 12, 30, 0.62);
  font-family: system-ui, -apple-system, sans-serif;
  color: #1f1730;
  *, *::before, *::after { box-sizing: border-box; }

  .am-box {
    width: min(100%, 480px);
    max-height: min(90dvh, 620px);
    display: flex;
    flex-direction: column;
    background: #fffdf5;
    border: 3px solid #2b1d45;
    border-radius: 18px;
    box-shadow: 0 8px 0 #2b1d45;
    overflow: hidden;
  }
  .am-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 14px;
    background: linear-gradient(90deg, #ffe27a, #ffb85c);
    border-bottom: 2.5px solid #2b1d45;
  }
  .am-head h2 { margin: 0; font-size: 16px; font-weight: 900; }
  .am-x {
    width: 34px; height: 34px;
    border: 2px solid #2b1d45; border-radius: 50%;
    background: #fff; font-weight: 900; font-size: 16px; cursor: pointer;
    display: grid; place-items: center; color: #1f1730;
  }
  .am-body { flex: 1; overflow-y: auto; padding: 12px 14px; display: grid; gap: 12px; align-content: start; }
  .am-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
  .am-label { font-size: 13px; font-weight: 800; }
  .am-seg { display: inline-flex; flex-wrap: wrap; gap: 6px; }
  .am-seg button {
    padding: 6px 12px; border: 2px solid #2b1d45; border-radius: 10px;
    background: #fff; color: #1f1730; font-weight: 800; font-size: 12px; cursor: pointer;
  }
  .am-seg button[aria-pressed='true'] { background: #ffe27a; }
  .am-card {
    background: #fff8e6; border: 2px solid #2b1d45; border-radius: 14px; padding: 10px;
    display: grid; gap: 8px;
  }
  .am-note { margin: 0; font-size: 12px; line-height: 1.45; color: #4e3b6d; }
  .am-pitch {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px;
    padding: 8px; border-radius: 12px; background: #e8f5ea; border: 1.5px solid #2b1d45;
  }
  .am-colh { text-align: center; font-size: 10px; font-weight: 800; color: #2b5d3f; }
  .am-cell {
    min-height: 44px; padding: 4px; border-radius: 8px;
    border: 1px dashed rgba(43, 29, 69, 0.25); background: rgba(255, 255, 255, 0.65);
    display: grid; place-items: center; text-align: center; gap: 1px;
  }
  .am-cell[data-occ='true'] { border-style: solid; border-color: #2b1d45; background: #fff0b8; }
  .am-cell b { font-size: 10px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .am-cell small { font-size: 9px; font-weight: 800; color: #7b4200; }
  .am-squad { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
  .am-mon {
    display: flex; align-items: center; gap: 8px; padding: 6px 8px;
    border-radius: 10px; background: #fff; border: 1.5px solid rgba(43, 29, 69, 0.2);
  }
  .am-mon img { width: 28px; height: 28px; object-fit: contain; flex: none; }
  .am-mon > div { min-width: 0; flex: 1; }
  .am-mon b { font-size: 12px; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .am-mon small { display: block; font-size: 11px; color: #5b4a78; font-weight: 700; }
  .am-btn {
    padding: 8px 12px; border: 2px solid #2b1d45; border-radius: 10px;
    background: #fff; color: #1f1730; font-weight: 800; font-size: 12px; cursor: pointer;
  }
  .am-btn[data-primary='true'] { background: #5fe3b4; box-shadow: 0 3px 0 #2b1d45; }
  .am-foot {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px;
    padding: 10px 14px; border-top: 2px solid #2b1d45; background: #fff6dc;
  }
  .am-status { font-size: 12px; font-weight: 700; margin-right: auto; }
  .am-status[data-err='true'] { color: #b91c1c; }
  @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
`

/** Lightweight Auto Battle settings modal: enable, speed, current tactical roles & 3×3 formation, link to /dang-nhap. */
export default function AutoSetupModal({
  config,
  team,
  inBattle = false,
  saving = false,
  statusMsg = null,
  error = null,
  onApplyBattle,
  onSaveDefault,
  onClose,
}: {
  config: any
  team: AutoTeamMember[]
  inBattle?: boolean
  saving?: boolean
  statusMsg?: string | null
  error?: string | null
  onApplyBattle?: (cfg: any) => void
  onSaveDefault: (cfg: any) => void
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState<any>(() => sanitizeAutoConfig(config))
  const boxRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const el = boxRef.current
    const prev = document.activeElement as HTMLElement | null
    el?.querySelector<HTMLElement>('.am-x')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        return onCloseRef.current()
      }
      if (e.key === 'Tab' && el) {
        const focusables = [...el.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)')]
        if (!focusables.length) return
        if (e.shiftKey && document.activeElement === focusables[0]) { e.preventDefault(); focusables[focusables.length - 1].focus() }
        else if (!e.shiftKey && document.activeElement === focusables[focusables.length - 1]) { e.preventDefault(); focusables[0].focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.() }
  }, [])

  const formation = selectOpeningFormation(
    team.map((m) => ({ uid: m.uid, species: m.species, stats: m.stats, moves: m.moves })),
    [],
    team.length >= 2 ? '2v2' : '1v1',
    draft
  )
  const byCell = new Map<string, { name: string; role: string }>()
  for (const uid of formation.activeUids) {
    const p = formation.positions[uid]
    const m = team.find((x) => x.uid === uid)
    if (!p || !m) continue
    const r = rolesForMember(draft, uid, m)
    byCell.set(`${p.lane}:${p.col}`, { name: m.name, role: (ROLE_META as any)[r.primary]?.label ?? r.primary })
  }

  return createPortal(
    <ModalShell onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="am-box" ref={boxRef} role="dialog" aria-modal="true" aria-labelledby="am-title">
        <header className="am-head">
          <h2 id="am-title">Auto Battle (Chiến thuật vai trò)</h2>
          <button type="button" className="am-x" aria-label="Đóng" onClick={onClose}>✕</button>
        </header>
        <div className="am-body">
          <div className="am-row">
            <span className="am-label">Tự động vào trận</span>
            <div className="am-seg">
              <button type="button" aria-pressed={!draft.enabled} onClick={() => setDraft((d: any) => ({ ...d, enabled: false }))}>Tắt</button>
              <button type="button" aria-pressed={draft.enabled} onClick={() => setDraft((d: any) => ({ ...d, enabled: true }))}>Bật</button>
            </div>
          </div>
          <div className="am-row">
            <span className="am-label">Tốc độ mặc định</span>
            <div className="am-seg">
              {AUTO_SPEEDS.map((s) => (
                <button key={s} type="button" aria-pressed={draft.speed === s} onClick={() => setDraft((d: any) => ({ ...d, speed: s }))}>×{s}</button>
              ))}
            </div>
          </div>

          <section className="am-card" aria-label="Đội hình vai trò hiện tại">
            <div className="am-row">
              <span className="am-label">Vai trò &amp; sơ đồ mở màn 3×3</span>
              <button
                type="button"
                className="am-btn"
                onClick={() => {
                  onClose()
                  navigate('/dang-nhap')
                }}
              >
                Chỉnh vai trò ở /dang-nhap
              </button>
            </div>
            <p className="am-note">
              Vai trò được gán tại phần Quản lý đội hình trong <b>/dang-nhap</b>. Hệ thống tự chọn cặp mở màn, xếp vị trí và xoay cả 4 chiêu theo vai trò.
            </p>
            {team.length > 0 ? (
              <>
                <div className="am-pitch" aria-label="Sơ đồ mở màn 3x3">
                  {['Cuối sân', 'Giữa sân', 'Sát lưới'].map((t) => <span key={t} className="am-colh">{t}</span>)}
                  {[0, 1, 2].flatMap((lane) =>
                    [2, 1, 0].map((col) => {
                      const occ = byCell.get(`${lane}:${col}`)
                      return (
                        <div key={`${lane}:${col}`} className="am-cell" data-occ={Boolean(occ)}>
                          {occ ? <><b>{occ.name}</b><small>{occ.role}</small></> : <small style={{ opacity: 0.35 }}>·</small>}
                        </div>
                      )
                    })
                  )}
                </div>
                <ul className="am-squad">
                  {team.map((m) => {
                    const r = rolesForMember(draft, m.uid, m)
                    const pLabel = (ROLE_META as any)[r.primary]?.label ?? r.primary
                    const sLabel = r.secondary ? (ROLE_META as any)[r.secondary]?.label : null
                    return (
                      <li key={m.uid} className="am-mon">
                        <img src={avatarChain(m.species)[0]} alt="" />
                        <div>
                          <b>{m.name}</b>
                          <small>{pLabel}{sLabel ? ` · Phụ: ${sLabel}` : ''}{r.autoSuggested ? ' (gợi ý)' : ''}</small>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </>
            ) : (
              <p className="am-note">Đang tải thông tin đội hình…</p>
            )}
          </section>
        </div>
        <footer className="am-foot">
          {(error || statusMsg) && <span className="am-status" data-err={Boolean(error)} role={error ? 'alert' : 'status'}>{error ?? statusMsg}</span>}
          {inBattle && onApplyBattle && (
            <button type="button" className="am-btn" onClick={() => onApplyBattle(sanitizeAutoConfig(draft))}>Áp dụng trận này</button>
          )}
          <button type="button" className="am-btn" data-primary="true" disabled={saving} onClick={() => onSaveDefault(sanitizeAutoConfig(draft))}>
            {saving ? 'Đang lưu…' : 'Lưu mặc định'}
          </button>
        </footer>
      </div>
    </ModalShell>,
    document.body
  )
}
