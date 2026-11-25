import { memo } from 'react'
import { itemById, itemSprite, TIERS } from 'pages/QuizPage/items.mjs'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { badgeLabel, titleOf } from '../rewards.mjs'
import { avatarChain } from '../sprites.mjs'
import { resultView } from './resultView.mjs'

type GrowthMember = { id: string; species: number; nickname?: string | null; exp: number; tp: number; ev?: number; evStat?: number; levelBefore: number; levelAfter: number }
const EV_STAT = ['HP', 'Công', 'Thủ', 'Công ĐB', 'Thủ ĐB', 'Tốc độ']
type Rewards = {
  state: 'waiting' | 'ready' | 'failed'
  data?: {
    items?: Record<string, number>
    shards?: { pokemon: number; count: number } | null
    badge?: string | null
    titles?: string[]
    growth?: { exp: number; tp: number; team: GrowthMember[] } | null
  }
} | null

function Growth({ rewards, won, nameOf }: { rewards: Rewards; won: boolean; nameOf: (id: number) => string }) {
  const g = rewards?.state === 'ready' ? rewards.data?.growth : null
  if (!g?.team?.length) return null
  return (
    <section className="bt-growth" aria-label="Kinh nghiệm và điểm huấn luyện">
      <h3>
        Kinh nghiệm đội hình{' '}
        {!won && <small>Nhận 10% EXP kinh nghiệm chiến đấu</small>}
      </h3>
      <ul>
        {g.team.map((m) => (
          <li key={m.id}>
            <img src={avatarChain(m.species)[0]} alt="" width={28} height={28} loading="lazy" />
            <span className="bt-gr-name">{m.nickname || nameOf(m.species)}</span>
            <b className="bt-gr-exp">+{m.exp} EXP</b>
            {m.tp > 0 && <b className="bt-gr-tp">+{m.tp} TP</b>}
            {(m.ev ?? 0) > 0 && <b className="bt-gr-ev">+{m.ev} EV {EV_STAT[m.evStat ?? 0]}</b>}
            {m.levelAfter > m.levelBefore && (
              <em className="bt-gr-lv">Lv {m.levelBefore} → {m.levelAfter}</em>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** What a win paid out: the server's roll, item by item (best first), then shards, badge and new titles. */
function Loot({ rewards, nameOf }: { rewards: Rewards; nameOf: (id: number) => string }) {
  if (!rewards) return null
  if (rewards.state === 'waiting') return <p className="bt-loot-note">Đang nhận phần thưởng…</p>
  if (rewards.state === 'failed') return null
  const d = rewards.data ?? {}
  const items = Object.entries(d.items ?? {}).map(([id, n]) => ({ item: itemById(id), n })).filter((x) => x.item).sort((a, b) => b.item.tier - a.item.tier || b.n - a.n)
  const total = items.reduce((s, x) => s + x.n, 0)
  const gym = d.badge ? GYMS.find((g) => g.id === d.badge) : null
  return (
    <div className="bt-loot" aria-label="Phần thưởng">
      {gym && <p className="bt-loot-badge"><b>🏅 {badgeLabel(gym)}</b><span>{gym.kind === 'gym' || gym.kind === 'kahuna' ? 'Đã thêm vào hộp huy hiệu' : 'Đã ghi vào hộp huy hiệu'}</span></p>}
      {(d.titles ?? []).map((t) => <p key={t} className="bt-loot-title"><b>Danh hiệu mới: {titleOf(t).label}</b><span>{titleOf(t).hint}</span></p>)}
      {total > 0 && <h3>{total} vật phẩm vào túi đồ</h3>}
      <ul className="bt-loot-items">
        {items.map(({ item, n }) => (
          <li key={item.id} style={{ ['--tc' as string]: (TIERS as any)[item.tier]?.color }} title={`${item.name} · ${(TIERS as any)[item.tier]?.label}`}>
            <img src={itemSprite(item.id)} alt="" width={32} height={32} loading="lazy" />
            <span>{item.name}</span>
            {n > 1 && <b>×{n}</b>}
          </li>
        ))}
        {d.shards && (
          <li className="bt-loot-shard" title={`Mảnh hổ phách ${nameOf(d.shards.pokemon)}`}>
            <i aria-hidden="true">◆</i>
            <span>Mảnh hổ phách {nameOf(d.shards.pokemon)}</span>
            <b>×{d.shards.count}</b>
          </li>
        )}
      </ul>
    </div>
  )
}

/** End-of-battle overlay. The result is final: no rematch; a beaten opponent leaves the map and pays out. */
const ResultCard = memo(function ResultCard({ state, rewards = null, nameOf, onMap, onRetry }: { state: any; rewards?: Rewards; nameOf: (id: number) => string; onMap: () => void; onRetry?: () => void }) {
  const outcome = resultView(state.over, state.sides[1].name)
  const draw = state.over?.winner === 'draw'
  const won = state.over?.winner === 0
  return (
    <div className="bt-result" role="dialog" aria-modal="true" aria-labelledby="bt-result-title">
      <div className="bt-result-card" data-lose={!won && !draw}>
        <h2 id="bt-result-title">{outcome.title}</h2>
        <p className="bt-result-message">{outcome.message}</p>
        {won && <p className="bt-result-message">Đối thủ đã rời khỏi bản đồ.</p>}
        <Growth rewards={rewards} won={won} nameOf={nameOf} />
        {won && <Loot rewards={rewards} nameOf={nameOf} />}
        {rewards?.state === 'failed' && (
          <p className="bt-loot-note" role="alert">
            {won ? 'Chưa nhận được phần thưởng.' : 'Chưa ghi được kinh nghiệm trận này.'}{' '}
            {onRetry && <button type="button" className="bt-link" onClick={onRetry}>Thử lại</button>}
          </p>
        )}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="bt-btn" data-primary="true" onClick={onMap}>Về bản đồ</button>
        </div>
      </div>
    </div>
  )
})
export default ResultCard
