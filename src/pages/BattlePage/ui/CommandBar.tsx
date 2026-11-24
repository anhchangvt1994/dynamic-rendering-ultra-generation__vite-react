import { moveTags } from './commands.mjs'

/** "Di chuyển": four tags (lên, xuống, trái, phải); a tag the engine does not allow is disabled, tapping the lit one again stays put. */
export default function CommandBar({ dir, legal, onDir, stacked = false }: { dir: string; legal: string[]; onDir: (d: string) => void; stacked?: boolean }) {
  return (
    <div className="bt-move" role="group" aria-label="Di chuyển (mỗi bước tốn 20 PP)">
      <h3 className="bt-disp">Di chuyển</h3>
      <div className="bt-tags">
        {moveTags(legal, stacked).map((t) => (
          <button key={t.dir} type="button" className="bt-tag" data-dir={t.dir} aria-pressed={dir === t.dir} disabled={t.disabled} onClick={() => onDir(dir === t.dir ? 'stay' : t.dir)}>
            {t.label}
          </button>
        ))}
      </div>
    </div>
  )
}
