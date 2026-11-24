import { moveTags } from './commands.mjs'

/** "Di chuyển": four tags (lên, xuống, trái, phải); a tag the engine does not allow is disabled, tapping the lit one again stays put. */
/** Tapping the lit tag again walks a second cell when the Pokémon may (fast tier); a third tap stays. */
export default function CommandBar({ path, legal, onDir, stacked = false }: { path: string[]; legal: string[]; onDir: (d: string) => void; stacked?: boolean }) {
  return (
    <div className="bt-move" role="group" aria-label="Di chuyển">
      <h3 className="bt-disp">Di chuyển</h3>
      <div className="bt-tags">
        {moveTags(legal, stacked).map((t) => (
          <button key={t.dir} type="button" className="bt-tag" data-dir={t.dir} aria-pressed={path[0] === t.dir} disabled={t.disabled} onClick={() => onDir(t.dir)}>
            {t.label}{path[0] === t.dir && path.length === 2 ? ' ×2' : ''}
          </button>
        ))}
      </div>
    </div>
  )
}
