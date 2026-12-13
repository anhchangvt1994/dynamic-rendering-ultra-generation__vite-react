import { useEffect, useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import { getSupabase } from 'app/supabase/client'
import type { Individual } from 'pages/BagPage/individuals/client'
import { refreshIndividuals } from 'pages/BagPage/individuals/individualStore'
import { holdItem } from 'pages/BagPage/heldClient.mjs'
import { refreshHeld, useHeldStore } from 'pages/BagPage/heldStore'
import { HELD_TEXT } from 'pages/BattlePage/heldItems.mjs'
import { pickerOptions } from './heldPicker.mjs'

const Chip = styled.button`
  display: block;
  width: 100%;
  margin-top: 4px;
  min-height: 44px;
  padding: 8px 4px;
  border: 1px dashed rgba(255, 212, 92, 0.55);
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  &[data-has] {
    border-style: solid;
    background: rgba(255, 212, 92, 0.16);
  }
`
const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(8, 10, 24, 0.62);
`
const Sheet = styled.div`
  display: grid;
  gap: 10px;
  width: min(420px, 100%);
  max-height: 80vh;
  overflow: auto;
  padding: 14px;
  border-radius: 18px;
  background: #1b1f3a;
  color: #fff;
  min-width: 0;
  overflow-wrap: anywhere;
  h2 {
    margin: 0;
    font-size: 16px;
  }
  p {
    margin: 0;
    font-size: 13px;
    opacity: 0.85;
  }
  p[role='alert'] {
    color: #ffb4a8;
    opacity: 1;
    font-weight: 700;
  }
  ul {
    display: grid;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  button {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 2px 8px;
    width: 100%;
    padding: 9px 11px;
    border: 1.5px solid rgba(255, 255, 255, 0.18);
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.06);
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  button small {
    grid-column: 1 / -1;
    font-size: 11px;
    opacity: 0.8;
  }
  button:disabled {
    opacity: 0.55;
    cursor: default;
  }
  button[data-confirm] {
    border-color: #ffd45c;
  }
  .close {
    justify-self: end;
    width: auto;
    grid-template-columns: auto;
  }
`

function HeldItemPicker({
  individual,
  individuals,
  labelOf,
  onClose,
}: {
  individual: Individual
  individuals: Individual[]
  labelOf: (p: Individual) => string
  onClose: () => void
}) {
  const { held } = useHeldStore()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // a move from another Pokémon needs a second tap
  const [confirming, setConfirming] = useState<string | null>(null)
  const options = useMemo(
    () => pickerOptions({ held, individuals, currentId: individual.id, labelOf }),
    [held, individuals, individual.id, labelOf]
  )

  const sheet = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        close.current()
      }
      if (e.key !== 'Tab') return
      const buttons = Array.from(sheet.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
      const first = buttons[0]
      const last = buttons[buttons.length - 1]
      if (!first) return
      if (e.shiftKey && (document.activeElement === first || !sheet.current?.contains(document.activeElement))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !sheet.current?.contains(document.activeElement))) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
    }
  }, [])

  const give = async (itemId: string | null, fromId: string | null = null) => {
    setBusy(true)
    setError(null)
    try {
      await holdItem(await getSupabase(), individual.id, itemId, fromId)
      refreshHeld()
      refreshIndividuals()
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const name = labelOf(individual)
  const wearing = individual.heldItem ? HELD_TEXT[individual.heldItem] : null
  return (
    <Backdrop onClick={onClose}>
      <Sheet ref={sheet} role="dialog" aria-modal="true" aria-label={`Item cho ${name}`} onClick={(e) => e.stopPropagation()}>
        <h2>Item cho {name}</h2>
        {wearing && (
          <button type="button" disabled={busy} onClick={() => give(null)}>
            <span>Tháo {wearing.name}</span>
            <small>Trả lại túi đồ.</small>
          </button>
        )}
        {held === null ? (
          <p>Đang tải túi đồ…</p>
        ) : options.length === 0 ? (
          <p>Bạn chưa có item nào. Thắng gym, Tứ Đại Thiên Vương hoặc Nhà Vô Địch để nhận item.</p>
        ) : (
          <ul>
            {options.map((o: any) => (
              <li key={o.id}>
                <button
                  type="button"
                  disabled={busy || o.mine}
                  data-confirm={confirming === o.id || undefined}
                  onClick={() => {
                    if (o.usedBy && confirming !== o.id) return setConfirming(o.id)
                    give(o.id, o.usedBy?.id ?? null)
                  }}
                >
                  <b>{o.name}</b>
                  <span>
                    {o.mine ? 'Đang mang' : o.usedBy ? `Đang ở ${o.usedBy.label}` : `×${o.left}`}
                  </span>
                  <small>
                    {o.usedBy
                      ? confirming === o.id
                        ? `Chạm lần nữa để chuyển từ ${o.usedBy.label} sang ${name}.`
                        : `${o.hint} Chạm để chuyển từ ${o.usedBy.label}.`
                      : o.hint}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && <p role="alert">{error}</p>}
        <button type="button" className="close" onClick={onClose} autoFocus>
          Đóng
        </button>
      </Sheet>
    </Backdrop>
  )
}

/** The small item button under a team slot: shows the item worn and opens the picker. */
export function HeldItemChip({
  individual,
  individuals,
  labelOf,
}: {
  individual: Individual | undefined
  individuals: Individual[]
  labelOf: (p: Individual) => string
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const closePicker = () => {
    setOpen(false)
    trigger.current?.focus()
  }
  if (!individual) return null
  const wearing = individual.heldItem ? HELD_TEXT[individual.heldItem] : null
  return (
    <>
      <Chip
        ref={trigger}
        type="button"
        data-has={wearing ? '' : undefined}
        aria-label={`Item của ${labelOf(individual)}: ${wearing?.name ?? 'chưa có'}. Chạm để đổi`}
        onClick={() => setOpen(true)}
      >
        {wearing ? `🎒 ${wearing.name}` : '＋ Item'}
      </Chip>
      {open && (
        <HeldItemPicker individual={individual} individuals={individuals} labelOf={labelOf} onClose={closePicker} />
      )}
    </>
  )
}
