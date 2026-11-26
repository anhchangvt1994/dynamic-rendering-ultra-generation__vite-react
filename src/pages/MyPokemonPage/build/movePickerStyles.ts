import styled from 'styled-components'

// Two ink-outlined move tickets are the comparison anchor; filter and move detail open in popups so the list and footer stay unobstructed.
export const MovePickerLayout = styled.div`
  --mp-ink: #352744;
  --mp-paper: #fff9e9;
  --mp-gold: #ffda83;
  --mp-blue: #d8efff;
  --mp-accent: #a33c08;
  color: var(--mp-ink);
  width: 100%;
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--mp-gold);
  > header { display:flex; align-items:center; justify-content:space-between; padding:10px 14px 6px; flex:none; gap:8px; }
  > header h2 { margin:0; font-size:18px; font-weight:900; color:var(--mp-ink); }
  .mp-controls { padding: 0 14px 8px; flex:none; display:grid; gap:7px; }
  .mp-searchline { display:flex; gap:6px; }
  .mp-searchline input { min-width:0; width:100%; border:1.5px solid #a33c0850; border-radius:10px; padding:8px 10px; background:var(--mp-paper); font:inherit; color:var(--mp-ink); }
  button { font:inherit; color:inherit; cursor:pointer; }
  button:disabled { opacity:.5; cursor:not-allowed; }
  button:focus-visible, input:focus-visible { outline:3px solid #2675b9; outline-offset:2px; }
  .mp-filter-toggle { border:1.5px solid #a33c0850; border-radius:10px; background:var(--mp-paper); padding:6px 10px; font-weight:800; white-space:nowrap; }
  .mp-filter-toggle[data-active='true'] { background:var(--mp-accent); color:#fff; border-color:var(--mp-accent); }
  .mp-chips { display:flex; gap:5px; overflow-x:auto; padding:2px; scrollbar-width:thin; }
  .mp-chips button { flex:none; padding:5px 10px; border:1px solid #a33c0850; border-radius:20px; background:transparent; font-size:12px; font-weight:800; }
  .mp-chips button[aria-pressed='true'] { background:var(--mp-accent); color:#fff; }
  .mp-results { flex:1 1 0; min-height:0; overflow-y:auto; overscroll-behavior:contain; margin:0; padding:8px 14px; list-style:none; display:flex; flex-direction:column; gap:7px; background:#f4bd5540; }
  .mp-card { display:flex; align-items:stretch; border:1.5px solid #67475c45; border-left:5px solid var(--tc,#9fa19f); border-radius:11px; background:var(--mp-paper); overflow:clip; flex:none; }
  .mp-card[data-selected='true'] { border-color:#2675b9; box-shadow:inset 0 0 0 1px #2675b9; background:var(--mp-blue); }
  .mp-option { flex:1 1 auto; min-width:0; display:block; text-align:left; border:0; padding:8px 10px; background:transparent; }
  .mp-option b { display:block; font-size:14px; font-weight:900; }
  .mp-meta { font-size:11px; line-height:1.45; margin:3px 0 0; }
  .mp-tags { display:flex; gap:4px; flex-wrap:wrap; margin-top:4px; font-size:10px; font-weight:800; }
  .mp-tags span { border:1px solid #67475c30; border-radius:6px; padding:1px 5px; }
  .mp-detail-btn { flex:none; align-self:center; margin-right:8px; padding:5px 9px; border:1px solid #67475c45; border-radius:8px; background:#fff; font-size:11px; font-weight:800; white-space:nowrap; }
  .mp-lock { color:#8c330c; font-size:11px; font-weight:700; margin:4px 0 0; }
  .mp-comparison { padding:0 14px 8px; display:grid; grid-template-columns:1fr 1fr; gap:7px; flex:none; }
  .mp-pin { min-width:0; padding:7px 8px; border:2px solid var(--mp-ink); border-radius:11px; background:var(--mp-paper); display:flex; flex-direction:column; justify-content:space-between; gap:3px; }
  .mp-pin[data-candidate='true'] { background:var(--mp-blue); }
  .mp-pin-label { font-size:10px; font-weight:800; opacity:0.75; display:block; }
  .mp-pin b { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:13px; }
  .mp-pin-btn { align-self:flex-start; margin-top:2px; padding:3px 8px; border:1px solid #67475c45; border-radius:7px; background:#fff; font-size:11px; font-weight:800; }
  .mp-footer { flex:none; padding:8px 14px calc(10px + env(safe-area-inset-bottom)); border-top:2px solid #a33c0840; background:var(--mp-paper); }
  .mp-footer-actions { display:flex; gap:8px; }
  .mp-footer button { border:2px solid var(--mp-ink); border-radius:11px; padding:9px 12px; font-weight:900; background:transparent; }
  .mp-footer button[data-confirm] { flex:1; background:#ffd34b; box-shadow:0 3px 0 var(--mp-ink); }
  .mp-feedback { font-size:11px; margin:0 0 6px; min-height:15px; }
`

export const MoveSubModal = styled.dialog`
  --mp-ink: #352744;
  --mp-paper: #fff9e9;
  --mp-gold: #ffda83;
  --mp-accent: #a33c08;
  width: min(420px, calc(100vw - 24px));
  max-width: calc(100vw - 24px);
  max-height: min(560px, calc(100dvh - 32px));
  margin: auto;
  padding: 0;
  border: 2px solid var(--mp-ink);
  border-radius: 18px;
  background: var(--mp-paper);
  color: var(--mp-ink);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.35);
  overflow: hidden;
  &[open] { display: flex; flex-direction: column; }
  &::backdrop { background: rgba(24, 16, 36, 0.55); }
  > header { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:12px 14px; background:var(--mp-gold); border-bottom:1.5px solid #a33c0835; flex:none; }
  > header h3 { margin:0; font-size:16px; font-weight:900; }
  > header button { min-width:34px; min-height:34px; border:1.5px solid var(--mp-ink); border-radius:50%; background:var(--mp-paper); font-weight:900; cursor:pointer; }
  .mp-modal-body { padding:12px 14px; overflow-y:auto; flex:1 1 auto; display:grid; gap:10px; align-content:start; }
  .mp-filter-label { font-size:12px; font-weight:900; margin:0; }
  .mp-modal-chips { display:flex; flex-wrap:wrap; gap:6px; }
  .mp-modal-chips button { padding:6px 11px; border:1.5px solid #a33c0850; border-radius:20px; background:#fff; font:inherit; font-size:12px; font-weight:800; color:var(--mp-ink); cursor:pointer; }
  .mp-modal-chips button[aria-pressed='true'] { background:var(--mp-accent); border-color:var(--mp-accent); color:#fff; }
  .mp-modal-chips button:disabled { opacity:0.45; cursor:not-allowed; }
  .mp-detail-badges { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
  .mp-detail-type { padding:3px 9px; border-radius:999px; color:#fff; font-size:11px; font-weight:900; }
  .mp-detail-chip { padding:3px 9px; border-radius:999px; border:1px solid #67475c40; background:#fff; font-size:11px; font-weight:800; }
  .mp-detail-stats { font-size:13px; font-weight:800; margin:0; }
  .mp-detail-desc { margin:0; padding:10px 12px; border-radius:11px; background:#ffefc4; border:1px solid #a33c0835; font-size:14px; line-height:1.5; }
  .mp-detail-note { margin:0; font-size:12px; font-weight:700; color:#8c330c; }
  .mp-modal-foot { display:flex; gap:8px; padding:10px 14px calc(10px + env(safe-area-inset-bottom)); border-top:1.5px solid #a33c0830; background:#fff; flex:none; }
  .mp-modal-foot button { border:2px solid var(--mp-ink); border-radius:11px; padding:8px 12px; font:inherit; font-weight:900; background:transparent; color:var(--mp-ink); cursor:pointer; }
  .mp-modal-foot button[data-primary] { flex:1; background:#ffd34b; box-shadow:0 3px 0 var(--mp-ink); }
`
