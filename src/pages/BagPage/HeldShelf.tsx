import styled from 'styled-components'
import { HELD_TEXT, heldItemOf } from 'pages/BattlePage/heldItems.mjs'
import { useHeldStore } from './heldStore'

const Shelf = styled.section`
  display: grid;
  gap: 8px;
  margin: 14px 0 0;
  padding: 12px;
  border: 1.5px solid rgba(255, 212, 92, 0.3);
  border-radius: 16px;
  h2 {
    margin: 0;
    font-size: 15px;
  }
  ul {
    display: grid;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0 8px;
  }
  li small {
    grid-column: 1 / -1;
    opacity: 0.75;
    font-size: 11px;
  }
  p {
    margin: 0;
    font-size: 12px;
    opacity: 0.8;
  }
`

/** The stock of held (battle) items; nothing when the trainer has none or is not signed in. */
export default function HeldShelf() {
  const { held } = useHeldStore()
  const rows = Object.entries(held ?? {})
    .filter(([id, n]) => n > 0 && heldItemOf(id) && HELD_TEXT[id])
    .sort(
      ([a], [b]) =>
        (heldItemOf(b)?.tier ?? 0) - (heldItemOf(a)?.tier ?? 0) ||
        HELD_TEXT[a].name.localeCompare(HELD_TEXT[b].name)
    )
  if (!rows.length) return null
  return (
    <Shelf aria-label="Đồ mang theo">
      <h2>Đồ mang theo</h2>
      <ul>
        {rows.map(([id, n]) => (
          <li key={id}>
            <b>{HELD_TEXT[id].name}</b>
            <span>×{n}</span>
            <small>{HELD_TEXT[id].hint}</small>
          </li>
        ))}
      </ul>
      <p>Gán cho Pokémon ở màn hình đội hình (nút &quot;＋ Item&quot; dưới mỗi ô).</p>
    </Shelf>
  )
}
