import { useEffect, useMemo, useRef, useState } from 'react'
import type { Build } from 'pages/BagPage/individuals/client'
import { mergeLearnset, METHOD_VI } from './format.mjs'
import type { Learnset } from './useLearnset'
import { filterPickerRows, pickerContextKey, pickerSelection } from './movePickerModel.mjs'
import MoveComparison from './MoveComparison'
import MoveOptionCard from './MoveOptionCard'
import MoveFilterModal from './MoveFilterModal'
import MoveDetailModal, { type DetailTarget } from './MoveDetailModal'
import { MovePickerLayout } from './movePickerStyles'

const METHODS = [['all', 'Tất cả'], ...Object.entries(METHOD_VI)]
type Props = {
  open: boolean
  slot: number
  data: Learnset | null
  build: Build
  bag: Record<string, number>
  affection: number
  busy: boolean
  error: string | null
  onClose: () => void
  onPick: (move: string | null) => Promise<boolean>
}

export default function MovePicker({ open, slot, data, build, bag, affection, busy, error, onClose, onPick }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const saving = useRef(false)
  const [query, setQuery] = useState('')
  const [method, setMethod] = useState('all')
  const [damageClass, setDamageClass] = useState('all')
  const [effects, setEffects] = useState<string[]>([])
  const [filterOpen, setFilterOpen] = useState(false)
  const [detailTarget, setDetailTarget] = useState<DetailTarget>(null)
  const [candidate, setCandidate] = useState<string | null>(null)
  const [clear, setClear] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [catalogue, setCatalogue] = useState<any>(null)
  const [catalogueError, setCatalogueError] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  const context = pickerContextKey((build as any).individualId ?? build.species, slot)
  const locked = busy || submitting
  const loadCatalogue = () => {
    setCatalogueError(false)
    return import('./move-presentations.json').then((m) => setCatalogue(m.default), () => setCatalogueError(true))
  }

  useEffect(() => {
    if (open && !catalogue) void loadCatalogue()
  }, [open, catalogue])

  useEffect(() => {
    if (open) {
      setCandidate(null)
      setClear(false)
      setLocalError(null)
      setQuery('')
      setMethod('all')
      setDamageClass('all')
      setEffects([])
      setFilterOpen(false)
      setDetailTarget(null)
    }
  }, [open, context])

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const rows = useMemo(
    () => (data ? mergeLearnset(data.learnset, data.moves, build, bag, affection) : []),
    [data, build, bag, affection]
  )
  const shown = filterPickerRows(rows, { query, method, damageClass, effects }, catalogue ?? {})
  const current = build.moves[slot] ?? null
  const selection = pickerSelection({ slot, candidate, mode: clear ? 'clear' : 'replace', rows, build, busy: locked })
  const taken = new Set(build.moves.filter((m, i) => m && i !== slot))

  const close = () => {
    if (!saving.current && !busy) onClose()
  }
  const confirm = async () => {
    if (saving.current || !selection.canConfirm) return
    saving.current = true
    setSubmitting(true)
    setLocalError(null)
    try {
      const ok = await onPick(clear ? null : candidate)
      if (ok) onClose()
    } catch (e: any) {
      setLocalError(e?.message ?? 'Không lưu được chiêu. Hãy thử lại.')
    } finally {
      saving.current = false
      setSubmitting(false)
    }
  }
  const count = effects.length + (damageClass !== 'all' ? 1 : 0)

  return (
    <dialog
      ref={ref}
      className="rm-feed rm-picker"
      aria-labelledby="bp-pick-title"
      onCancel={(e) => {
        e.preventDefault()
        if (detailTarget) return setDetailTarget(null)
        if (filterOpen) return setFilterOpen(false)
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <MovePickerLayout>
        <header>
          <h2 id="bp-pick-title">Đổi chiêu ô {slot + 1}</h2>
          <button type="button" className="rm-close" aria-label="Đóng" disabled={locked} onClick={close}>✕</button>
        </header>
        <MoveComparison
          current={current}
          candidate={candidate}
          clear={clear}
          info={data?.moves}
          catalogue={catalogue ?? {}}
          onDetail={(move) => setDetailTarget({ move, info: data?.moves?.[move] })}
        />
        <div className="mp-controls">
          <div className="mp-searchline">
            <input
              type="search"
              aria-label="Tìm chiêu"
              placeholder="Tìm chiêu…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              type="button"
              className="mp-filter-toggle"
              data-active={count > 0 || undefined}
              aria-haspopup="dialog"
              onClick={() => setFilterOpen(true)}
            >
              Lọc{count ? ` (${count})` : ''}
            </button>
          </div>
          <div className="mp-chips" role="group" aria-label="Cách học">
            {METHODS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={method === id} onClick={() => setMethod(id)}>
                {label}
              </button>
            ))}
          </div>
          {catalogueError && (
            <p className="mp-meta" role="status">
              Chưa tải được mô tả. <button type="button" onClick={() => void loadCatalogue()}>Thử lại</button>
            </p>
          )}
        </div>
        <ul className="mp-results" aria-label="Danh sách chiêu">
          {current && (
            <li>
              <button
                type="button"
                className="mp-filter-toggle"
                aria-pressed={clear}
                disabled={locked}
                onClick={() => {
                  setClear(true)
                  setCandidate(null)
                }}
              >
                Bỏ chiêu ở ô này
              </button>
            </li>
          )}
          {!data ? (
            <li role="status">Đang tải chiêu…</li>
          ) : (
            shown.map((row) => {
              const reason = taken.has(row.move) ? 'Đang ở ô khác' : row.reason
              return (
                <MoveOptionCard
                  key={row.move}
                  row={row}
                  catalogue={catalogue ?? {}}
                  current={row.move === current}
                  selected={candidate === row.move && !clear}
                  reason={reason}
                  busy={locked}
                  onSelect={() => {
                    setCandidate(row.move)
                    setClear(false)
                    setLocalError(null)
                  }}
                  onDetail={() =>
                    setDetailTarget({
                      move: row.move,
                      info: row,
                      method: row.method,
                      level: row.level,
                      reason,
                      canSelect: candidate !== row.move && !locked,
                    })
                  }
                />
              )
            })
          )}
          {data && !shown.length && <li role="status">Không có chiêu phù hợp. Hãy đổi hoặc xóa bộ lọc.</li>}
        </ul>
        <footer className="mp-footer">
          <p className="mp-feedback" role={error || localError ? 'alert' : 'status'}>
            {open ? (localError ?? error ?? selection.reason ?? 'Sẵn sàng thay chiêu.') : ''}
          </p>
          <div className="mp-footer-actions">
            <button type="button" disabled={locked} onClick={close}>Huỷ</button>
            <button type="button" data-confirm disabled={!selection.canConfirm} onClick={() => void confirm()}>
              {submitting ? 'Đang lưu…' : clear ? 'Xác nhận bỏ chiêu' : 'Xác nhận thay'}
            </button>
          </div>
        </footer>
        <MoveFilterModal
          open={filterOpen}
          damageClass={damageClass}
          effects={effects}
          hasCatalogue={Boolean(catalogue)}
          matchedCount={shown.length}
          onDamageClass={setDamageClass}
          onToggleEffect={(id) => setEffects((old) => (old.includes(id) ? old.filter((e) => e !== id) : [...old, id]))}
          onReset={() => {
            setQuery('')
            setMethod('all')
            setDamageClass('all')
            setEffects([])
          }}
          onClose={() => setFilterOpen(false)}
        />
        <MoveDetailModal
          target={detailTarget}
          catalogue={catalogue ?? {}}
          onSelect={(move) => {
            setCandidate(move)
            setClear(false)
            setLocalError(null)
          }}
          onClose={() => setDetailTarget(null)}
        />
      </MovePickerLayout>
    </dialog>
  )
}
