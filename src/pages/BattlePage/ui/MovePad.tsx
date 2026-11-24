import CellBars, { cellSummary } from './CellBars'

/**
 * The player's own 3×3 court inside the command panel, laid out as on screen (side by side: the net on the right;
 * stacked on a phone: the net on top). Each reachable cell shows its estimate bars; tapping one picks it as the destination.
 */
export default function MovePad({ previews, here, picked, stacked, onPick }: { previews: Map<string, any> | null; here: { lane: number; col: number }; picked: string | null; stacked: boolean; onPick: (cell: { lane: number; col: number }) => void }) {
  const cells = []
  for (let lane = 0; lane < 3; lane++) {
    for (let col = 0; col < 3; col++) {
      const k = `${lane}:${col}`
      const p = previews?.get(k) ?? null
      const self = here.lane === lane && here.col === col
      cells.push(
        <button
          key={k}
          type="button"
          className="bt-dest-cell"
          data-here={self}
          data-picked={picked === k}
          disabled={!p || (!p.affordable && !self)}
          aria-pressed={picked === k}
          aria-label={p ? `${self ? 'Đứng yên' : `Đi tới làn ${lane + 1}, cột ${col + 1}`}: ${cellSummary(p)}` : `Ô làn ${lane + 1}, cột ${col + 1}: không tới được`}
          onClick={() => onPick({ lane, col })}
          style={stacked ? { gridColumn: lane + 1, gridRow: col + 2 } : { gridColumn: 3 - col, gridRow: lane + 1 }}
        >
          {p && <CellBars p={p} stacked={stacked} />}
          {self && <span className="bt-dest-me" aria-hidden="true">●</span>}
        </button>
      )
    }
  }
  return (
    <div className="bt-dest" role="group" aria-label="Chọn ô đích">
      <h3 className="bt-disp">Chọn ô đích</h3>
      <div className="bt-dest-grid" data-stacked={stacked}>
        {cells}
        <i className="bt-dest-net" aria-hidden="true" />
      </div>
    </div>
  )
}
