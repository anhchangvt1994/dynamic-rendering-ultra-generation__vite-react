import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import styled from 'styled-components'
import { MOVES } from '../data/battle-data.mjs'
import { avatarChain } from '../sprites.mjs'
import {
  ACTION_ROLES, AUTO_LIMITS, AUTO_PRESETS, AUTO_SPEEDS,
  CONDITION_KINDS, CONDITION_LABELS, ROLE_LABELS, STAT_KEYS, STATUS_KEYS,
  STEP_LABELS, STEP_OVERRIDES, TARGET_LABELS, TARGET_RULES, TURN_GATES, TURN_LABELS,
  presetScript, sanitizeAutoConfig,
} from '../auto/schema.mjs'

export type AutoTeamMember = {
  uid: string
  species: number
  name: string
  slot: number
  moves: { id: string }[]
}

const STAT_VN: Record<string, string> = { atk: 'Công', def: 'Thủ', spa: 'Công ĐB', spd: 'Thủ ĐB', spe: 'Tốc độ', acc: 'Chính xác', eva: 'Né tránh' }
const STATUS_VN: Record<string, string> = { any: 'Bất kỳ', brn: 'Bỏng', par: 'Tê liệt', psn: 'Độc', tox: 'Độc nặng', slp: 'Ngủ', frz: 'Đóng băng', confusion: 'Rối loạn' }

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
    width: min(100%, 560px);
    height: min(90vh, 660px);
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
  .am-head b { font-size: 15px; font-weight: 900; }
  .am-x {
    width: 30px; height: 30px; border-radius: 999px;
    border: 2px solid #2b1d45; background: #fff; color: #2b1d45;
    font-size: 18px; line-height: 1; font-weight: 900; cursor: pointer;
  }
  .am-body {
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .am-sec {
    background: #f6f2e7;
    border: 2px solid #d5cab6;
    border-radius: 12px;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .am-sec-title { font-size: 12px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.04em; color: #5b4978; }
  .am-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .am-chk { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 700; cursor: pointer; }
  .am-pill {
    padding: 5px 10px; border-radius: 999px; border: 2px solid #2b1d45;
    background: #fff; color: #2b1d45; font-size: 12px; font-weight: 800; cursor: pointer;
  }
  .am-pill[data-on='true'] { background: #3b82f6; color: #fff; }
  .am-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .am-tab {
    padding: 7px 8px; border-radius: 10px; border: 2px solid #2b1d45;
    background: #fff; color: #2b1d45; font-size: 12px; font-weight: 800; cursor: pointer;
  }
  .am-tab[data-on='true'] { background: #2b1d45; color: #ffe27a; }
  .am-picks { display: flex; flex-wrap: wrap; gap: 6px; }
  .am-mon {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 4px 8px; border-radius: 10px; border: 2px solid #cbbda6;
    background: #fff; color: #2b1d45; font-size: 12px; font-weight: 700; cursor: pointer;
    max-width: 100%;
  }
  .am-mon[data-on='true'] { border-color: #2b1d45; background: #fff0b8; }
  .am-mon img { width: 22px; height: 22px; object-fit: contain; }
  .am-rule {
    background: #fff;
    border: 2px solid #2b1d45;
    border-radius: 12px;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .am-rule[data-off='true'] { opacity: 0.58; }
  .am-rule-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .am-mini {
    padding: 2px 7px; border-radius: 8px; border: 1.5px solid #2b1d45;
    background: #f8f5ec; color: #2b1d45; font-size: 12px; font-weight: 800; cursor: pointer;
  }
  .am-mini:disabled { opacity: 0.4; cursor: default; }
  .am-sel, .am-num {
    min-width: 0; max-width: 100%;
    padding: 4px 6px; border-radius: 8px; border: 1.5px solid #9f92b3;
    background: #fff; color: #1f1730; font-size: 12px; font-weight: 600;
  }
  .am-num { width: 58px; }
  .am-cond {
    display: flex; flex-wrap: wrap; align-items: center; gap: 5px;
    padding: 5px 6px; border-radius: 8px; background: #f3effa;
  }
  .am-foot {
    display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 8px;
    padding: 10px 14px;
    background: #f6f2e7;
    border-top: 2px solid #d5cab6;
  }
  .am-btn {
    padding: 8px 14px; border-radius: 12px; border: 2.5px solid #2b1d45;
    background: #fff; color: #2b1d45; font-size: 13px; font-weight: 900; cursor: pointer;
    box-shadow: 0 3px 0 #2b1d45;
  }
  .am-btn-pri { background: #4ade80; }
  .am-btn:disabled { opacity: 0.55; cursor: default; }
  .am-msg { font-size: 12px; font-weight: 700; color: #166534; margin-right: auto; }
  .am-err { font-size: 12px; font-weight: 700; color: #b91c1c; margin-right: auto; }

  @media (max-width: 420px) {
    padding: 4px;
    .am-box { border-radius: 14px; height: 94vh; }
    .am-body { padding: 8px; gap: 8px; }
    .am-sel { flex: 1 1 120px; }
  }
  @media (prefers-reduced-motion: reduce) {
    * { transition: none !important; animation: none !important; }
  }
`

const newRule = (index: number, moveId?: string) => ({
  id: `r${Date.now().toString(36).slice(-4)}${index}`,
  enabled: true,
  turn: { kind: 'always' },
  when: [] as any[],
  action: moveId ? { kind: 'move', moveId, target: 'auto' } : { kind: 'role', role: 'strongest', target: 'auto' },
  step: 'default',
})

const newCondition = (kind = 'selfHpLt') => {
  if (kind === 'selfEnergyGe') return { kind, n: 20 }
  if (kind === 'selfStatus' || kind === 'foeStatus') return { kind, has: false }
  if (kind === 'selfBoostLt') return { kind, stat: 'atk', stages: 2 }
  if (kind === 'foeBoostGt') return { kind, stat: 'atk', stages: 0 }
  if (kind === 'range') return { kind, value: 'melee' }
  if (kind === 'foesAlive') return { kind, op: 'ge', n: 2 }
  return { kind, pct: 40 }
}

/** Shared Auto Battle rule editor (A: per-Pokémon, B: per-team-slot, defaults & 3 presets). */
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
  const [draft, setDraft] = useState<any>(() => sanitizeAutoConfig(config))
  const [tab, setTab] = useState<'pokemon' | 'slot'>(() => (config?.scope === 'slot' ? 'slot' : 'pokemon'))
  const [pickedUid, setPickedUid] = useState<string>(() => team[0]?.uid ?? '')
  const [pickedSlot, setPickedSlot] = useState<number>(1)
  const boxRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!pickedUid && team[0]?.uid) setPickedUid(team[0].uid)
  }, [team, pickedUid])

  useEffect(() => {
    const el = boxRef.current
    const prev = document.activeElement as HTMLElement | null
    el?.querySelector<HTMLElement>('.am-x')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onCloseRef.current()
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

  const activeMon = team.find((m) => m.uid === pickedUid) ?? team[0] ?? null
  const currentScript = tab === 'pokemon'
    ? (draft.byPokemon[activeMon?.uid ?? ''] ?? { moveMode: 'optimal', rules: [] })
    : (draft.bySlot[pickedSlot] ?? { active: false, moveMode: 'optimal', rules: [] })

  const writeScript = (nextScript: any) => {
    setDraft((d: any) => {
      if (tab === 'pokemon') {
        if (!activeMon) return d
        return { ...d, byPokemon: { ...d.byPokemon, [activeMon.uid]: { moveMode: nextScript.moveMode, rules: nextScript.rules } } }
      }
      return { ...d, bySlot: { ...d.bySlot, [pickedSlot]: { active: Boolean(nextScript.active), moveMode: nextScript.moveMode, rules: nextScript.rules } } }
    })
  }

  const updateRule = (idx: number, patch: any) => {
    const rules = currentScript.rules.map((r: any, i: number) => (i === idx ? { ...r, ...patch } : r))
    writeScript({ ...currentScript, rules })
  }
  const moveRule = (idx: number, delta: number) => {
    const j = idx + delta
    if (j < 0 || j >= currentScript.rules.length) return
    const rules = currentScript.rules.slice()
    ;[rules[idx], rules[j]] = [rules[j], rules[idx]]
    writeScript({ ...currentScript, rules })
  }
  const removeRule = (idx: number) => writeScript({ ...currentScript, rules: currentScript.rules.filter((_: any, i: number) => i !== idx) })
  const addRule = () => {
    if (currentScript.rules.length >= AUTO_LIMITS.maxRules) return
    const firstMove = tab === 'pokemon' ? activeMon?.moves?.[0]?.id : undefined
    writeScript({ ...currentScript, rules: [...currentScript.rules, newRule(currentScript.rules.length, firstMove)] })
  }

  const clean = () => sanitizeAutoConfig(draft)

  const content = (
    <ModalShell onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={boxRef} className="am-box" role="dialog" aria-modal="true" aria-label="Cài đặt chế độ tự đánh (Auto / APK)">
        <header className="am-head">
          <b>⚙ Kịch bản Tự đánh (Auto / APK)</b>
          <button type="button" className="am-x" aria-label="Đóng" onClick={onClose}>×</button>
        </header>

        <div className="am-body">
          <section className="am-sec">
            <span className="am-sec-title">Mặc định tài khoản</span>
            <label className="am-chk">
              <input type="checkbox" checked={draft.enabled} onChange={(e) => setDraft((d: any) => ({ ...d, enabled: e.target.checked }))} />
              Bật Auto mặc định khi vào trận
            </label>
            <div className="am-row">
              <span style={{ fontSize: 12, fontWeight: 800 }}>Tốc độ:</span>
              {AUTO_SPEEDS.map((sp) => (
                <button key={sp} type="button" className="am-pill" data-on={draft.speed === sp} onClick={() => setDraft((d: any) => ({ ...d, speed: sp }))}>×{sp}</button>
              ))}
            </div>
            <div className="am-row">
              <span style={{ fontSize: 12, fontWeight: 800 }}>Khi gục:</span>
              <button type="button" className="am-pill" data-on={draft.replace === 'best'} onClick={() => setDraft((d: any) => ({ ...d, replace: 'best' }))}>Lợi hệ nhất</button>
              <button type="button" className="am-pill" data-on={draft.replace === 'order'} onClick={() => setDraft((d: any) => ({ ...d, replace: 'order' }))}>Theo thứ tự đội</button>
            </div>
            <div className="am-row">
              <span style={{ fontSize: 12, fontWeight: 800 }}>Chế độ kịch bản:</span>
              <button type="button" className="am-pill" data-on={draft.scope === 'pokemon'} onClick={() => { setDraft((d: any) => ({ ...d, scope: 'pokemon' })); setTab('pokemon') }}>A · Theo Pokémon</button>
              <button type="button" className="am-pill" data-on={draft.scope === 'slot'} onClick={() => { setDraft((d: any) => ({ ...d, scope: 'slot' })); setTab('slot') }}>B · Theo vị trí đội</button>
            </div>
          </section>

          <section className="am-sec">
            <div className="am-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'pokemon'} className="am-tab" data-on={tab === 'pokemon'} onClick={() => setTab('pokemon')}>Theo Pokémon (A)</button>
              <button type="button" role="tab" aria-selected={tab === 'slot'} className="am-tab" data-on={tab === 'slot'} onClick={() => setTab('slot')}>Theo vị trí đội 1–6 (B)</button>
            </div>

            {tab === 'pokemon' ? (
              team.length ? (
                <div className="am-picks">
                  {team.map((m) => (
                    <button key={m.uid} type="button" className="am-mon" data-on={activeMon?.uid === m.uid} onClick={() => setPickedUid(m.uid)}>
                      <img src={avatarChain(m.species)[0]} alt="" />
                      <span>#{m.slot} {m.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <span style={{ fontSize: 12, color: '#5b4978' }}>Đang tải đội hình… Bạn có thể cài tab Vị trí đội (B) hoặc mặc định trước.</span>
              )
            ) : (
              <>
                <div className="am-picks">
                  {[1, 2, 3, 4, 5, 6].map((sl) => (
                    <button key={sl} type="button" className="am-pill" data-on={pickedSlot === sl} onClick={() => setPickedSlot(sl)}>Vị trí {sl}</button>
                  ))}
                </div>
                {draft.scope === 'pokemon' && (
                  <label className="am-chk">
                    <input type="checkbox" checked={Boolean(currentScript.active)} onChange={(e) => writeScript({ ...currentScript, active: e.target.checked })} />
                    Bật ghi đè riêng vị trí {pickedSlot} (kết hợp A+B)
                  </label>
                )}
              </>
            )}

            <div className="am-row">
              <span style={{ fontSize: 12, fontWeight: 800 }}>Di chuyển mặc định:</span>
              <button type="button" className="am-pill" data-on={currentScript.moveMode === 'optimal'} onClick={() => writeScript({ ...currentScript, moveMode: 'optimal' })}>Tự tối ưu ô</button>
              <button type="button" className="am-pill" data-on={currentScript.moveMode === 'stay'} onClick={() => writeScript({ ...currentScript, moveMode: 'stay' })}>Đứng yên</button>
            </div>

            <div className="am-row">
              <span style={{ fontSize: 12, fontWeight: 800 }}>Mẫu nhanh:</span>
              {AUTO_PRESETS.map((p) => (
                <button key={p.id} type="button" className="am-mini" title={p.desc} onClick={() => writeScript({ ...currentScript, ...presetScript(p.id) })}>{p.label}</button>
              ))}
            </div>

            {currentScript.rules.map((r: any, idx: number) => (
              <div key={r.id ?? idx} className="am-rule" data-off={!r.enabled}>
                <div className="am-rule-top">
                  <label className="am-chk">
                    <input type="checkbox" checked={r.enabled !== false} onChange={(e) => updateRule(idx, { enabled: e.target.checked })} />
                    <span>Dòng #{idx + 1}</span>
                  </label>
                  <div className="am-row">
                    <button type="button" className="am-mini" disabled={idx === 0} aria-label="Đưa lên" onClick={() => moveRule(idx, -1)}>↑</button>
                    <button type="button" className="am-mini" disabled={idx === currentScript.rules.length - 1} aria-label="Đưa xuống" onClick={() => moveRule(idx, 1)}>↓</button>
                    <button type="button" className="am-mini" aria-label="Xoá dòng" onClick={() => removeRule(idx)}>✕</button>
                  </div>
                </div>

                <div className="am-row">
                  <select className="am-sel" aria-label="Nhịp lượt" value={r.turn.kind} onChange={(e) => {
                    const k = e.target.value
                    updateRule(idx, { turn: k === 'at' || k === 'from' ? { kind: k, turn: 1 } : k === 'every' ? { kind: 'every', n: 2, offset: 1 } : { kind: 'always' } })
                  }}>
                    {TURN_GATES.map((g) => <option key={g} value={g}>{(TURN_LABELS as any)[g]}</option>)}
                  </select>
                  {(r.turn.kind === 'at' || r.turn.kind === 'from') && (
                    <input type="number" className="am-num" min={1} max={99} value={r.turn.turn ?? 1} onChange={(e) => updateRule(idx, { turn: { ...r.turn, turn: Math.max(1, Number(e.target.value) || 1) } })} />
                  )}
                  {r.turn.kind === 'every' && (
                    <input type="number" className="am-num" min={1} max={20} value={r.turn.n ?? 2} onChange={(e) => updateRule(idx, { turn: { ...r.turn, n: Math.max(1, Number(e.target.value) || 1) } })} />
                  )}
                  {(r.when?.length ?? 0) < AUTO_LIMITS.maxConditions && (
                    <button type="button" className="am-mini" onClick={() => updateRule(idx, { when: [...(r.when ?? []), newCondition()] })}>+ Điều kiện Nếu…</button>
                  )}
                </div>

                {(r.when ?? []).map((cond: any, ci: number) => (
                  <div key={ci} className="am-cond">
                    <span style={{ fontSize: 11, fontWeight: 800 }}>Nếu</span>
                    <select className="am-sel" value={cond.kind} onChange={(e) => {
                      const next = r.when.slice(); next[ci] = newCondition(e.target.value); updateRule(idx, { when: next })
                    }}>
                      {CONDITION_KINDS.map((ck) => <option key={ck} value={ck}>{(CONDITION_LABELS as any)[ck]}</option>)}
                    </select>
                    {(cond.kind === 'selfHpLt' || cond.kind === 'selfHpGt' || cond.kind === 'foeHpLt' || cond.kind === 'foeHpGt') && (
                      <input type="number" className="am-num" min={1} max={99} value={cond.pct ?? 50} onChange={(e) => { const next = r.when.slice(); next[ci] = { ...cond, pct: Number(e.target.value) || 50 }; updateRule(idx, { when: next }) }} />
                    )}
                    {cond.kind === 'selfEnergyGe' && (
                      <input type="number" className="am-num" min={0} max={100} value={cond.n ?? 20} onChange={(e) => { const next = r.when.slice(); next[ci] = { ...cond, n: Number(e.target.value) || 0 }; updateRule(idx, { when: next }) }} />
                    )}
                    {(cond.kind === 'selfStatus' || cond.kind === 'foeStatus') && (
                      <>
                        <select className="am-sel" value={cond.has ? '1' : '0'} onChange={(e) => { const next = r.when.slice(); next[ci] = { ...cond, has: e.target.value === '1' }; updateRule(idx, { when: next }) }}>
                          <option value="0">Chưa bị</option><option value="1">Đang bị</option>
                        </select>
                        <select className="am-sel" value={cond.status ?? 'any'} onChange={(e) => { const next = r.when.slice(); next[ci] = { ...cond, status: e.target.value === 'any' ? undefined : e.target.value }; updateRule(idx, { when: next }) }}>
                          {STATUS_KEYS.map((sk) => <option key={sk} value={sk}>{STATUS_VN[sk]}</option>)}
                        </select>
                      </>
                    )}
                    {(cond.kind === 'selfBoostLt' || cond.kind === 'foeBoostGt') && (
                      <>
                        <select className="am-sel" value={cond.stat ?? 'atk'} onChange={(e) => { const next = r.when.slice(); next[ci] = { ...cond, stat: e.target.value }; updateRule(idx, { when: next }) }}>
                          {STAT_KEYS.map((sk) => <option key={sk} value={sk}>{STAT_VN[sk]}</option>)}
                        </select>
                        <input type="number" className="am-num" min={-6} max={6} value={cond.stages ?? 1} onChange={(e) => { const next = r.when.slice(); next[ci] = { ...cond, stages: Number(e.target.value) || 0 }; updateRule(idx, { when: next }) }} />
                      </>
                    )}
                    {cond.kind === 'range' && (
                      <select className="am-sel" value={cond.value ?? 'melee'} onChange={(e) => { const next = r.when.slice(); next[ci] = { ...cond, value: e.target.value }; updateRule(idx, { when: next }) }}>
                        <option value="melee">Cận chiến (sát)</option><option value="far">Tầm xa</option>
                      </select>
                    )}
                    {cond.kind === 'foesAlive' && (
                      <select className="am-sel" value={String(cond.n ?? 2)} onChange={(e) => { const next = r.when.slice(); next[ci] = { ...cond, op: 'ge', n: Number(e.target.value) }; updateRule(idx, { when: next }) }}>
                        <option value="2">≥ 2 địch</option><option value="1">≥ 1 địch</option>
                      </select>
                    )}
                    <button type="button" className="am-mini" aria-label="Bỏ điều kiện" onClick={() => updateRule(idx, { when: r.when.filter((_: any, i: number) => i !== ci) })}>✕</button>
                  </div>
                ))}

                <div className="am-row">
                  <span style={{ fontSize: 11, fontWeight: 800 }}>Thì:</span>
                  <select className="am-sel" aria-label="Hành động" value={
                    r.action.kind === 'move' ? `m:${r.action.moveId}`
                      : r.action.kind === 'slotMove' ? `s:${r.action.index}`
                        : r.action.kind === 'switch' ? `w:${r.action.mode}`
                          : `r:${r.action.role}`
                  } onChange={(e) => {
                    const [prefix, val] = e.target.value.split(':')
                    const target = r.action.target ?? 'auto'
                    const action = prefix === 'm' ? { kind: 'move', moveId: val, target }
                      : prefix === 's' ? { kind: 'slotMove', index: Number(val), target }
                        : prefix === 'w' ? { kind: 'switch', mode: val }
                          : { kind: 'role', role: val, target }
                    updateRule(idx, { action })
                  }}>
                    {tab === 'pokemon' && activeMon?.moves?.length ? (
                      <optgroup label="Chiêu của Pokémon">
                        {activeMon.moves.map((m) => <option key={m.id} value={`m:${m.id}`}>{MOVES[m.id]?.name ?? m.id}</option>)}
                      </optgroup>
                    ) : null}
                    {tab === 'slot' && (
                      <optgroup label="Ô chiêu">
                        {[0, 1, 2, 3].map((i) => <option key={i} value={`s:${i}`}>Chiêu #{i + 1}</option>)}
                      </optgroup>
                    )}
                    <optgroup label="Theo vai trò">
                      {ACTION_ROLES.map((ro) => <option key={ro} value={`r:${ro}`}>{(ROLE_LABELS as any)[ro]}</option>)}
                    </optgroup>
                    <optgroup label="Đổi Pokémon">
                      <option value="w:best">Đổi con lợi hệ nhất</option>
                      <option value="w:next">Đổi con kế tiếp</option>
                    </optgroup>
                  </select>

                  {r.action.kind !== 'switch' && (
                    <>
                      <select className="am-sel" aria-label="Di chuyển" value={r.step ?? 'default'} onChange={(e) => updateRule(idx, { step: e.target.value })}>
                        {STEP_OVERRIDES.map((st) => <option key={st} value={st}>Đi: {(STEP_LABELS as any)[st]}</option>)}
                      </select>
                      <select className="am-sel" aria-label="Mục tiêu" value={r.action.target ?? 'auto'} onChange={(e) => updateRule(idx, { action: { ...r.action, target: e.target.value } })}>
                        {TARGET_RULES.map((tg) => <option key={tg} value={tg}>Đích: {(TARGET_LABELS as any)[tg]}</option>)}
                      </select>
                    </>
                  )}
                </div>
              </div>
            ))}

            <div className="am-row">
              <button type="button" className="am-pill" disabled={currentScript.rules.length >= AUTO_LIMITS.maxRules || (tab === 'pokemon' && !activeMon)} onClick={addRule}>
                + Thêm dòng ({currentScript.rules.length}/{AUTO_LIMITS.maxRules})
              </button>
            </div>
          </section>
        </div>

        <footer className="am-foot">
          {error && <span className="am-err" role="alert">{error}</span>}
          {!error && statusMsg && <span className="am-msg" role="status">{statusMsg}</span>}
          {inBattle && onApplyBattle && (
            <button type="button" className="am-btn" onClick={() => onApplyBattle(clean())}>Áp dụng trận này</button>
          )}
          <button type="button" className="am-btn am-btn-pri" disabled={saving} onClick={() => onSaveDefault(clean())}>
            {saving ? 'Đang lưu…' : 'Lưu mặc định tài khoản'}
          </button>
        </footer>
      </div>
    </ModalShell>
  )
  return typeof document !== 'undefined' ? createPortal(content, document.body) : content
}
