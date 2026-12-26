import { heldRewardEntries } from './heldRewardEntries.mjs'

/** Held rewards are inventory, not clickable Pokémon gifts. */
export default function HeldRewardList({ held }: { held?: Record<string, number> }) {
  const rows = heldRewardEntries(held)
  if (!rows.length) return null
  return (
    <section aria-label="Vật phẩm đính kèm nhận được" style={{ margin: '12px 0' }}>
      <b>Đồ mang theo đã vào túi</b>
      <ul style={{ listStyle: 'none', margin: '8px 0', padding: 0, display: 'grid', gap: 6 }}>
        {rows.map(({ id, name, count }) => (
          <li key={id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span aria-hidden="true">🎁</span>
            <span>{name} ×{count}</span>
          </li>
        ))}
      </ul>
      <small>Gán cho Pokémon bằng nút ＋ Item ở màn hình đội hình.</small>
    </section>
  )
}
