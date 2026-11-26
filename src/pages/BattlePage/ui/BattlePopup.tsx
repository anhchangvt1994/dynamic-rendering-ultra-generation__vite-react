import { useState, type ReactNode } from 'react'
import { staticChain } from '../sprites.mjs'
import CommandBar from './CommandBar'
import Fitted from './Fitted'
import MoveDeck from './MoveDeck'
import { NATURE_VI, natureEffect, statLabel, titleCase } from 'pages/MyPokemonPage/build/format.mjs'
import { MOVES } from '../data/battle-data.mjs'
import EmergencyMovePicker, { type EmergencyOptions, type EmergencyRecord } from './EmergencyMovePicker'

export type Reserve = {
  uid: string
  species: number
  name: string
  level: number
  hpPct: number
  reason?: string | null
}
export type Foe = {
  uid: string
  species: number
  name: string
  hpPct: number
  fainted: boolean
}

/** Step by step for one Pokémon: 1 pick a move, 2 pick a step, 3 lock the foe to hit, then confirm. */
export default function BattlePopup({
  state,
  unit,
  playerBuild,
  name,
  path,
  detail = null,
  pad = null,
  move,
  targetUid,
  foes,
  selfMove,
  legal,
  stacked,
  last,
  busy,
  reserves,
  switchReason = null,
  switchTo,
  emergency = null,
  onSwitch,
  onMove,
  onDir,
  onTarget,
  onConfirm,
  onClose,
}: {
  state: any
  unit: any
  playerBuild: any | null
  name: string
  path: string[]
  /** the picked cell's estimate (CellDetail) */
  detail?: ReactNode
  /** the destination picker (MovePad); replaces the four direction tags */
  pad?: ReactNode
  move: string | null
  targetUid: string | null
  foes: Foe[]
  selfMove: boolean
  legal: string[]
  stacked: boolean
  last: boolean
  busy: boolean
  reserves: Reserve[]
  switchReason?: string | null
  switchTo: string | null
  emergency?: {
    revision: number
    options: EmergencyOptions
    record: EmergencyRecord | null
    loading: boolean
    error: boolean
    onRetry: () => void
    onReplace: (slot: number, moveId: string) => void
  } | null
  onSwitch: (uid: string | null) => void
  onMove: (m: string) => void
  onDir: (d: string) => void
  onTarget: (uid: string) => void
  onConfirm: () => void
  onClose: () => void
}) {
  const [pickingEmergency, setPickingEmergency] = useState(false)
  return (
    <div className="bt-pop" role="dialog" aria-label={`Lệnh cho ${name}`}>
      <header className="bt-pop-head">
        <b className="bt-disp">{name}</b>
        <span className="bt-chip">PP {unit.energy}/100</span>
        <button
          type="button"
          className="bt-pop-x"
          aria-label="Đóng bảng lệnh"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      {playerBuild && (
        <section className="bt-build-details" data-player-build aria-label="Thông tin bản dựng">
          <strong>Chỉ số · Cấp {playerBuild.level}</strong>
          <div className="bt-build-stats">
            {['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'].map((label, i) => (
              <span key={label}>
                {label} <b>{unit.stats[['hp', 'atk', 'def', 'spa', 'spd', 'spe'][i]]}</b>
                <small>IV {playerBuild.iv[i]} · EV {playerBuild.ev[i]}</small>
              </span>
            ))}
          </div>
          <p>
            Tính cách: {NATURE_VI[playerBuild.nature] ?? '—'}
            {natureEffect(playerBuild.nature) ? ` (↑ ${statLabel(natureEffect(playerBuild.nature).up)} · ↓ ${statLabel(natureEffect(playerBuild.nature).down)})` : ''} · Ability {playerBuild.ability?.name ?? '—'}
            {playerBuild.ability?.hidden ? ' · Ability ẩn' : ''}
          </p>
          <p>Chiêu đã thiết lập: {(playerBuild.moves ?? []).map((id: string, i: number) => `${i + 1}. ${id ? ((MOVES as any)[id]?.name ?? titleCase(id)) : '—'}`).join('　')}</p>
          {playerBuild.unsupportedMoves?.length > 0 && <p>Chưa dùng được trong đối kháng: {playerBuild.unsupportedMoves.map((id: string) => (MOVES as any)[id]?.name ?? titleCase(id)).join(', ')}</p>}
        </section>
      )}
      {detail}
      {emergency && (
        <EmergencyMovePicker
          uid={unit.uid}
          species={unit.species}
          revision={emergency.revision}
          options={emergency.options}
          record={emergency.record}
          moves={unit.moves}
          busy={busy}
          loading={emergency.loading}
          error={emergency.error}
          onRetry={emergency.onRetry}
          onReplace={emergency.onReplace}
          onOpenChange={setPickingEmergency}
        />
      )}
      {!pickingEmergency && <div className="bt-deckwrap" data-off={Boolean(switchTo)}>
        <MoveDeck
          state={state}
          unit={{ ...unit, name }}
          path={path}
          use={move}
          targetUid={targetUid}
          emergencyRecord={emergency?.record ?? null}
          onPick={(m) => {
            onSwitch(null)
            onMove(m)
          }}
        />
        {pad ?? (
        <CommandBar
            path={path}
            legal={legal}
            onDir={(d) => {
              onSwitch(null)
              onDir(d)
            }}
            stacked={stacked}
          />
        )}
      </div>}
      {!pickingEmergency && <div className="bt-picks">
        {(
          <div
            className="bt-bench"
            role="group"
            aria-label="Đổi Pokémon, tốn cả lượt"
          >
            <h3 className="bt-disp">
              Đổi Pokémon <small>(tốn cả lượt)</small>
            </h3>
            {switchReason && <p role="status">{switchReason}</p>}
            <div className="bt-aim-list">
              {reserves.map((r) => (
                <button
                  key={r.uid}
                  type="button"
                  className="bt-aim-card bt-bench-card"
                  aria-pressed={switchTo === r.uid}
                  disabled={Boolean(r.reason)}
                  onClick={() => onSwitch(switchTo === r.uid ? null : r.uid)}
                  title={`${r.name} · Cấp ${r.level}`}
                >
                  <span className="bt-aim-pic">
                    <Fitted
                      chain={staticChain(r.species)}
                      alt={r.name}
                      fill={0.92}
                    />
                  </span>
                  <b>{r.name}</b>
                  {r.reason && <small>{r.reason}</small>}
                  <span className="bt-aim-hp">
                    <i style={{ width: `${r.hpPct}%` }} />
                  </span>
                  {switchTo === r.uid && (
                    <em className="bt-aim-lock" aria-hidden="true">
                      ⇄
                    </em>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
        <div
          className="bt-aim"
          role="group"
          aria-label="Khoá mục tiêu"
          data-off={selfMove}
        >
          <h3 className="bt-disp">Mục tiêu</h3>
          <div className="bt-aim-list">
            {foes.map((f) => (
              <button
                key={f.uid}
                type="button"
                className="bt-aim-card"
                aria-pressed={!selfMove && targetUid === f.uid}
                disabled={selfMove || f.fainted}
                onClick={() => onTarget(f.uid)}
                title={f.name}
              >
                <span className="bt-aim-pic">
                  <Fitted
                    chain={staticChain(f.species)}
                    alt={f.name}
                    fill={0.92}
                  />
                </span>
                <b>{f.name}</b>
                <span className="bt-aim-hp">
                  <i style={{ width: `${f.hpPct}%` }} />
                </span>
                {!selfMove && targetUid === f.uid && (
                  <em className="bt-aim-lock" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="8.5" />
                      <circle cx="12" cy="12" r="3.25" />
                      <path d="M12 1v4m0 14v4M1 12h4m14 0h4" />
                    </svg>
                  </em>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>}
      {!pickingEmergency && <footer className="bt-pop-foot">
        <button
          type="button"
          className="bt-btn"
          data-primary="true"
          disabled={busy || (!move && !switchTo)}
          onClick={onConfirm}
        >
          {busy
            ? 'AI đang nghĩ…'
            : switchTo
              ? last
                ? 'Đổi Pokemon ▶'
                : 'Đổi →'
              : last
                ? 'Ra đòn ▶'
                : 'Xác nhận →'}
        </button>
      </footer>}
    </div>
  )
}
