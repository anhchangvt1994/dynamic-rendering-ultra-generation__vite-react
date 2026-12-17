import { useEffect, useState } from 'react'
import styled from 'styled-components'
import { getSupabase } from 'app/supabase/client'
import { GYMS } from 'pages/MapPage/data/gyms.mjs'
import { readRankings } from 'pages/BattlePage/rankings/client.mjs'
import { matchRoster } from 'pages/BattlePage/rankings/copy.mjs'

type Member = { species: number; level?: number; moves?: (string | null)[]; item?: string | null }
type Entry = { id: string; turns: number; finishedAt: string; rosterDay: string; rosterVersion: number; roster: Member[] }
type Owned = { uid: string; species: number; level?: number; eligible: boolean }
const Style = styled.section`
  display: grid; gap: 10px; min-width: 0; padding: 12px;
  border: 1px solid #75629b; border-radius: 14px; background: #20162f; color: #fff;
  button, select { min-height: 44px; max-width: 100%; padding: 8px 12px; border: 1px solid #a996c7; border-radius: 10px; background: #312443; color: #fff; font: inherit; }
  button { cursor: pointer; } button:disabled { opacity: .5; cursor: default; }
  p, h4 { margin: 0; } p, li { font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
  ol, ul { padding-left: 20px; margin: 0; } article { display: grid; gap: 8px; padding: 10px; border: 1px solid #75629b; border-radius: 10px; }
  .br-list { display: grid; gap: 10px; list-style: none; padding: 0; }
  .br-warning { color: #ffe299; } .br-error { color: #ffb4a8; }
`

/** Ranking copy affects only the current draft. Moves/items are shown, never applied. */
export default function BattleRankings({ owned, slots, nameOfSpecies, onCopy }: {
  owned: Owned[]; slots: number; nameOfSpecies: (species: number) => string; onCopy: (ids: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState(GYMS[0]?.id ?? '')
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!open) return
    let live = true
    setLoading(true); setError(null); setEntries([]); setPreview(null); setNotice(null)
    getSupabase().then((api) => readRankings(api, target)).then(
      (data) => { if (live) { setEntries(data); setLoading(false) } },
      () => { if (live) { setError('Không tải được bảng. Máy chủ có thể chưa được cập nhật.'); setLoading(false) } }
    )
    return () => { live = false }
  }, [open, target, retry])
  return <Style aria-label="Bảng phong thần">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Bảng phong thần · tham khảo đội thắng</button>
    {open && <>
      <p className="br-warning">Kết quả do client báo cáo, chưa xác thực bằng mô phỏng server. Đội tham khảo được chụp từ dữ liệu server lúc nhận trận, chưa bảo đảm trùng tuyệt đối với đội client đã chạy. Xếp theo ít lượt nhất; độ khó có thể khác giữa các đội/ngày. Mỗi người chỉ giữ một thành tích tốt nhất cho đối thủ.</p>
      <label>Đối thủ <select value={target} onChange={(e) => { setTarget(e.target.value); setPreview(null); setNotice(null) }}>
        {GYMS.map((g) => <option key={g.id} value={g.id}>{g.region} · {g.kind === 'champion' ? 'Champion' : g.kind === 'elite4' ? 'E4' : 'Gym'} · {g.leader}</option>)}
      </select></label>
      {loading && <p role="status">Đang tải…</p>}
      {error && <><p role="alert" className="br-error">{error}</p><button type="button" onClick={() => setRetry(retry + 1)}>Thử lại</button></>}
      {!loading && !error && entries.length === 0 && <p>Chưa có thành tích kèm đội hình được ghi nhận từ khi tính năng này được bật.</p>}
      <ol className="br-list">{entries.map((entry, index) => {
        const match = matchRoster(entry.roster, owned, slots)
        return <li key={entry.id}><article>
          <h4>#{index + 1} · Huấn luyện viên · {entry.turns} lượt</h4>
          <p>{new Date(entry.finishedAt).toLocaleDateString('vi-VN')} · Đội đối thủ ngày {entry.rosterDay ?? 'không rõ'} · phiên bản {entry.rosterVersion ?? 1}</p>
          <ul>{entry.roster.map((m, i) => <li key={i}>{nameOfSpecies(m.species)} · Lv.{m.level ?? '?'} · Item: {m.item ?? 'không'} · Chiêu: {(m.moves ?? []).filter(Boolean).join(', ') || 'không rõ'}</li>)}</ul>
          <button type="button" aria-expanded={preview === entry.id} onClick={() => setPreview(preview === entry.id ? null : entry.id)}>Xem trước bản sao tương thích</button>
          {preview === entry.id && <>
            <p>Ghép được {match.ids.length}/{entry.roster.length} Pokémon đang sở hữu và đủ điều kiện. Chỉ thay đội đang chỉnh. Thay đổi được giữ khi bạn bấm Lưu hoặc đóng bảng đội hình; muốn quay lại, tự chỉnh đội trước khi đóng.</p>
            {match.missing.length > 0 && <p className="br-warning">Thiếu hoặc chưa đủ điều kiện: {match.missing.map((m) => nameOfSpecies(m.species)).join(', ')}.</p>}
            {match.overflow.length > 0 && <p className="br-warning">Vượt số ô đã mở: {match.overflow.map((m) => nameOfSpecies(m.species)).join(', ')}.</p>}
            <p className="br-warning">Không tự đổi chiêu, vai trò hay chuyển item. Đây không phải bản sao sức mạnh hoặc bảo đảm thắng.</p>
            <button type="button" disabled={!match.ids.length} onClick={() => { onCopy(match.ids); setPreview(null); setNotice('Đã thay đội đang chỉnh. Đóng bảng đội hình hoặc bấm Lưu đều giữ thay đổi này.') }}>Xác nhận thay đội đang chỉnh ({match.ids.length} Pokémon)</button>
          </>}
        </article></li>
      })}</ol>
      {notice && <p role="status">{notice}</p>}
    </>}
  </Style>
}
