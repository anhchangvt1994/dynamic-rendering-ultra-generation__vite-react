import { TYPE_DATA } from 'components/pokemon-page/type-data.mjs'
import { titleCase } from './format.mjs'
import { CLASS_LABELS, presentationFor } from './movePresentation.mjs'

export default function MoveComparison({
  current,
  candidate,
  clear,
  info,
  catalogue,
  onDetail,
}: {
  current: string | null
  candidate: string | null
  clear: boolean
  info: any
  catalogue: any
  onDetail: (move: string) => void
}) {
  return (
    <section className="mp-comparison" aria-label="So sánh chiêu thức">
      {[{ label: 'Đang dùng', id: current }, { label: 'Đang cân nhắc', id: candidate }].map((x, i) => {
        const p = x.id ? presentationFor(x.id, info?.[x.id] ?? {}, catalogue) : null
        return (
          <div className="mp-pin" data-candidate={i === 1} key={x.label}>
            <div>
              <span className="mp-pin-label">{x.label}</span>
              <b>{x.id ? titleCase(x.id) : i === 1 && clear ? 'Bỏ chiêu' : 'Chưa chọn'}</b>
              {p ? (
                <p className="mp-meta">
                  {(TYPE_DATA as any)[p.type]?.label ?? '—'} · {(CLASS_LABELS as any)[p.class] ?? '—'}
                  <br />
                  {p.power ?? '—'} sức · {p.accuracy == null ? '—' : `${p.accuracy}%`} · PP {p.pp ?? '—'}
                </p>
              ) : (
                <p className="mp-meta">
                  {i === 1 && clear ? 'Ô này sẽ để trống' : i === 0 ? 'Ô chiêu đang trống' : 'Chạm vào chiêu bên dưới'}
                </p>
              )}
            </div>
            {x.id && (
              <button
                type="button"
                className="mp-pin-btn"
                aria-label={`Chi tiết ${titleCase(x.id)}`}
                onClick={() => onDetail(x.id!)}
              >
                Chi tiết
              </button>
            )}
          </div>
        )
      })}
    </section>
  )
}
