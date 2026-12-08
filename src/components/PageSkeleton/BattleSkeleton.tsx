import styled from 'styled-components'

// The battle stylesheet is ~130 KB; this shell only needs its root, veil and spinning ball, so the
// skeleton must not drag the whole sheet into the app's entry bundle.
const BattleShell = styled.div.attrs({ className: 'bt-root' })`
  --ink: #3b2a52;
  --sky1: #9fdcff;
  --sky2: #eaffd0;
  position: relative;
  isolation: isolate;
  overflow: hidden;
  --site-h: 77px;
  display: grid;
  grid-template-rows: auto auto auto minmax(0, 1fr) auto;
  gap: 10px;
  height: 100%;
  min-height: 0;
  padding: 10px 14px 12px;
  color: var(--ink);
  background: linear-gradient(var(--sky1), var(--sky2));
  font-family: inherit;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  box-sizing: border-box;
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }
  .bt-veil {
    position: absolute;
    inset: 0;
    z-index: 30;
    display: grid;
    place-items: center;
    background: linear-gradient(#7fd0ff, #ffeaf4);
    text-align: center;
    padding: 20px;
  }
  .bt-ball {
    width: 60px;
    height: 60px;
    margin: 0 auto 14px;
    border-radius: 50%;
    border: 4px solid var(--ink);
    background: linear-gradient(#ff5a6e 50%, #fff 50%);
    animation: bt-spin 0.9s cubic-bezier(0.5, 0, 0.5, 1) infinite;
  }
  @keyframes bt-spin {
    to {
      transform: rotate(360deg);
    }
  }
`

/** Stable loading shell while the battle route's engine and sprite code load. */
export default function BattleSkeleton() {
  return <BattleShell data-page-skeleton role="status" aria-busy="true" aria-label="Đang chuẩn bị trận đấu…"><div className="bt-veil"><div><div className="bt-ball" /><p>Đang chuẩn bị trận đấu…</p></div></div></BattleShell>
}
