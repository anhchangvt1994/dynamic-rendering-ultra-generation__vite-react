import { useEffect, useId, useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import { TYPE_DATA } from 'components/pokemon-page/type-data.mjs'
import { MOVES } from '../data/battle-data.mjs'
import {
  canConfirmEmergency,
  defaultEmergencySlot,
  emergencyBadgeFor,
  filterCandidates,
  pickerKey,
} from './emergencyPickerModel.mjs'

export type EmergencyRecord = { uid: string; slot: number; from: string; to: string }
export type EmergencyOptions = { eligible: boolean; reason: string | null; candidates: string[] }

export const EmergencyPickerStyle = styled.section`
  border: 2px solid var(--ink);
  border-radius: 14px;
  background: #fff4d6;
  padding: 10px 12px;
  display: grid;
  gap: 8px;
  color: var(--ink);
  font-size: 13px;
  .bt-em-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .bt-em-note {
    margin: 0;
    font-size: 12px;
    font-weight: 700;
    opacity: 0.85;
  }
  .bt-em-trigger {
    min-height: 38px;
    padding: 6px 12px;
    border: 2px solid var(--ink);
    border-radius: 10px;
    background: #ffd24a;
    color: var(--ink);
    font: inherit;
    font-weight: 900;
    cursor: pointer;
  }
  .bt-em-slots,
  .bt-em-list {
    display: grid;
    gap: 6px;
  }
  .bt-em-slots {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .bt-em-list {
    max-height: 190px;
    overflow: auto;
    padding-right: 2px;
  }
  .bt-em-item {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-height: 40px;
    padding: 7px 10px;
    border: 2px solid var(--ink);
    border-radius: 10px;
    background: #fff;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
    &[aria-pressed='true'] {
      background: #dff3ff;
      box-shadow: inset 0 0 0 2px #2f6dff;
    }
    small {
      font-size: 11px;
      font-weight: 800;
      opacity: 0.8;
    }
  }
  .bt-em-type {
    padding: 2px 6px;
    border-radius: 999px;
    color: #fff;
    font-size: 11px;
    font-weight: 900;
  }
  .bt-em-search {
    width: 100%;
    min-height: 36px;
    padding: 6px 10px;
    border: 2px solid var(--ink);
    border-radius: 10px;
    background: #fff;
    color: var(--ink);
    font: inherit;
  }
  .bt-em-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: flex-end;
  }
  .bt-em-spent {
    margin: 0;
    font-size: 12px;
    font-weight: 800;
  }
  @media (max-width: 420px) {
    .bt-em-slots {
      grid-template-columns: 1fr;
    }
  }
`

export default function EmergencyMovePicker({
  uid,
  species,
  revision,
  options,
  record,
  moves,
  busy,
  loading,
  error,
  onRetry,
  onReplace,
  onOpenChange,
}: {
  uid: string
  species: number
  revision: number
  options: EmergencyOptions
  record: EmergencyRecord | null
  moves: { id: string }[]
  busy: boolean
  loading: boolean
  error: boolean
  onRetry: () => void
  onReplace: (slot: number, moveId: string) => void
  onOpenChange?: (open: boolean) => void
}) {
  const key = pickerKey({ uid, species, revision })
  const [open, setOpen] = useState(false)
  const setOpenBoth = (next: boolean) => {
    setOpen(next)
    onOpenChange?.(next)
  }
  const [slot, setSlot] = useState(() => defaultEmergencySlot(moves))
  const [query, setQuery] = useState('')
  const [candidate, setCandidate] = useState<string | null>(null)
  const [submittedKey, setSubmittedKey] = useState<string | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const searchId = useId()

  useEffect(() => {
    setOpenBoth(false)
    setSlot(defaultEmergencySlot(moves))
    setQuery('')
    setCandidate(null)
    setSubmittedKey(null)
    setLocalError(null)
    // reset pending UI state whenever unit, species or session revision changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const filtered = useMemo(() => filterCandidates(options.candidates, query), [options.candidates, query])
  const selectedCandidate = filtered.some((c) => c.id === candidate) ? candidate : filtered[0]?.id ?? null

  if (record) {
    const fromName = (MOVES as any)[record.from]?.name ?? record.from
    const toName = (MOVES as any)[record.to]?.name ?? record.to
    return (
      <EmergencyPickerStyle aria-label="Đổi chiêu tạm thời">
        <p className="bt-em-spent" role="status">
          Đã dùng đổi chiêu tạm thời trong trận này: <b>{fromName}</b> → <b>{toName}</b>
        </p>
      </EmergencyPickerStyle>
    )
  }

  if (!options.eligible) return null

  const canConfirm = canConfirmEmergency({
    eligible: options.eligible,
    candidates: options.candidates,
    slot,
    moveId: selectedCandidate,
    busy,
    loading,
    error,
    key,
    activeKey: key,
    submittedKey,
  })

  const cancel = () => {
    setOpenBoth(false)
    setQuery('')
    setCandidate(null)
    setLocalError(null)
    queueMicrotask(() => triggerRef.current?.focus())
  }

  const confirm = () => {
    if (!canConfirm || !selectedCandidate) return
    setSubmittedKey(key)
    setLocalError(null)
    try {
      onReplace(slot, selectedCandidate)
      setOpenBoth(false)
    } catch (e: any) {
      setSubmittedKey(null)
      setLocalError(e?.message ?? 'Không thể đổi chiêu tạm thời.')
    }
  }

  return (
    <EmergencyPickerStyle aria-label="Đổi chiêu tạm thời">
      <div className="bt-em-head">
        <div>
          <strong>Đổi 1 chiêu theo chiến thuật của bạn</strong>
          <p className="bt-em-note">1 lần/Pokémon/trận · Không tốn lượt · Không đổi bộ chiêu đã lưu</p>
        </div>
        {!open && (
          <button
            ref={triggerRef}
            type="button"
            className="bt-em-trigger"
            disabled={busy}
            onClick={() => setOpenBoth(true)}
          >
            Đổi 1 chiêu tạm thời
          </button>
        )}
      </div>
      {open && (
        <>
          <div className="bt-em-slots" role="group" aria-label="Chọn ô chiêu cần thay">
            {moves.slice(0, 4).map((m, i) => {
              const d = (MOVES as any)[m.id]
              const badge = emergencyBadgeFor(record, i)
              return (
                <button
                  key={`${m.id}-${i}`}
                  type="button"
                  className="bt-em-item"
                  aria-pressed={slot === i}
                  onClick={() => setSlot(i)}
                >
                  <span>{i + 1}. {d?.name ?? m.id}</span>
                  <small>{badge ? badge.label : (TYPE_DATA as any)[d?.type]?.label ?? d?.type ?? ''}</small>
                </button>
              )
            })}
          </div>
          {loading ? (
            <p className="bt-em-note" role="status">Đang tải danh sách chiêu có thể học…</p>
          ) : error ? (
            <div className="bt-em-head" role="alert">
              <span>Không tải được danh sách chiêu của Pokémon này.</span>
              <button type="button" className="bt-em-trigger" onClick={onRetry}>Thử lại</button>
            </div>
          ) : !options.candidates.length ? (
            <p className="bt-em-note" role="status">{options.reason ?? 'Không có chiêu thay thế phù hợp.'}</p>
          ) : (
            <>
              <label className="sr-only" htmlFor={searchId}>Tìm chiêu thay thế</label>
              <input
                id={searchId}
                type="search"
                className="bt-em-search"
                placeholder="Tìm chiêu theo tên hoặc hệ…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {!filtered.length ? (
                <p className="bt-em-note">Không tìm thấy chiêu phù hợp từ khoá.</p>
              ) : (
                <div className="bt-em-list" role="group" aria-label="Chọn chiêu mới">
                  {filtered.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="bt-em-item"
                      aria-pressed={selectedCandidate === c.id}
                      onClick={() => setCandidate(c.id)}
                    >
                      <span><b>{c.name}</b> <span className="bt-em-type" style={{ background: c.typeColor }}>{c.typeLabel}</span></span>
                      <small>⚔ {c.power ?? '—'} · ◎ {c.accuracy === true ? '∞' : `${c.accuracy}%`} · PP −{c.energyCost}</small>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {localError && <p className="bt-em-note" role="alert">{localError}</p>}
          <div className="bt-em-actions">
            <button type="button" className="bt-btn" onClick={cancel}>Huỷ</button>
            <button type="button" className="bt-btn" data-primary="true" disabled={!canConfirm} onClick={confirm}>Xác nhận đổi chiêu</button>
          </div>
        </>
      )}
    </EmergencyPickerStyle>
  )
}
