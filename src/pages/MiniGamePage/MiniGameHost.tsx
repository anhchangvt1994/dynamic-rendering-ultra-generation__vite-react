import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useIndividualList } from 'pages/BagPage/individuals/individualStore'
import IndividualArt from 'pages/BagPage/individuals/IndividualArt'
import type { Individual } from 'pages/BagPage/individuals/client'
import { itemById, itemSprite } from 'pages/QuizPage/items.mjs'
import RoomSprite from 'pages/MyPokemonPage/room/RoomSprite'
import { initialCare, needsNow } from 'pages/MyPokemonPage/care/care.mjs'
import { MY_POKEMON_PATH } from 'pages/MyPokemonPage/paths.mjs'
import GameSheet from './GameSheet'
import { GAMES } from './games/index.mjs'
import { useSpeciesNames } from './useSpeciesNames'
import CandyBoard from './games/candy/Board'
import MemoryBoard from './games/memory/Board'
import { memoryArtworkCandidates, preloadMemoryArtwork } from './games/memory/preload.mjs'
import TileSafariBoard from './games/tile-safari/Board'
import BlockLabBoard from './games/block-lab/Board'
import SilhouetteBoard from './games/silhouette-atelier/Board'
import LuckySpinBoard from './games/lucky-spin/Board'
import { getPokemonImage } from 'pages/PokemonPage/navigation.mjs'
import { createBoard as createTileBoard, removePair as removePracticePair, isComplete as isTileDone } from './games/tile-safari/rules.mjs'
import Burst from './Burst'
import ComboMeter from './ComboMeter'
import GiftChest from './GiftChest'
import HeldRewardList from 'pages/BagPage/HeldRewardList'
import { refreshHeld } from 'pages/BagPage/heldStore'
import Confetti from './hub/ConfettiFall'
import { nextRun, tierOf } from './combo.mjs'
import { boardComplete, remainingMs, ringProgress } from './countdown.mjs'
import {
  MINIGAME,
  bondOf,
  canPlay,
  careCost,
  winExp,
  xpFor,
} from './minigame.mjs'
import { toneOf } from './tone.mjs'
import type { MoveEvent } from './games/candy/Board'
import {
  type CandyView,
  type FlipResult,
  type MemoryView,
  type Receipt,
  type RoundView,
  type TileSafariView,
  useMiniGame,
} from './useMiniGame'

type Phase = 'pick' | 'level' | 'count' | 'play' | 'result'
type Care = { hunger: number; needsAt: string; affection: number }
type Round = {
  id: string | null
  deadline: string | number
  view: RoundView
  difficulty: 1 | 2 | 3
  practice: { flip?: (i: number) => Promise<FlipResult>; outcome?: string } | null
}
type Outcome =
  | Receipt
  | { practice: true; status: 'won' | 'lost'; flips: number; score: number; moves: number; guesses: number; reward: string }

const LOW_MS = 60_000
const NIGHT_TONE = { hue: 255, accent: 'hsl(46 100% 66%)', deep: 'hsl(252 48% 12%)', glow: 'hsl(278 100% 68% / .42)' }
const LABELS = ['Dễ', 'Thường', 'Khó']
const NEEDS_NAME: Record<string, string> = { hunger: 'No', clean: 'Sạch', fun: 'Vui' }

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
const until = (iso: string | null, now: number) => {
  if (!iso) return ''
  const m = Math.max(1, Math.ceil((new Date(iso).getTime() - now) / 60_000))
  return m >= 60 ? `${Math.floor(m / 60)} giờ ${m % 60} phút` : `${m} phút`
}
const pct = (xp: number, level: number) => {
  const from = xpFor(level)
  const to = level >= MINIGAME.LEVEL_MAX ? from + 1 : xpFor(level + 1)
  return level >= MINIGAME.LEVEL_MAX ? 100 : Math.round(((xp - from) / (to - from)) * 100)
}

const SPIN_TEXT: Record<string, string> = { common: 'một phần quà nhỏ', uncommon: 'một phần quà bất ngờ', rare: 'phần quà quý hiếm' }

export default function MiniGameHost({
  game,
  individualId,
  onClose,
}: {
  game: string
  individualId?: string
  onClose: () => void
}) {
  const def = GAMES.find((g) => g.id === game)
  const mg = useMiniGame()
  const nameOf = useSpeciesNames()
  const listed = mg.mode === 'server' || mg.mode === 'local'
  const {
    items,
    loading: listLoading,
    error: listError,
    retry: reloadList,
  } = useIndividualList(listed, null)
  const [cares, setCares] = useState<Record<string, Care>>({})
  const [picked, setPicked] = useState<string | null>(individualId ?? null)
  const [phase, setPhase] = useState<Phase>(individualId ? 'level' : 'pick')
  const [difficulty, setDifficulty] = useState<1 | 2 | 3>(2)
  const [preloadingMemoryArt, setPreloadingMemoryArt] = useState(false)
  const [count, setCount] = useState(3)
  const [round, setRound] = useState<Round | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const resultSeed = useMemo(() => Math.floor(Math.random() * 1e9), [outcome])
  const [before, setBefore] = useState<{ xp: number; level: number } | null>(null)
  const [barPct, setBarPct] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [mood, setMood] = useState<'cheer' | 'miss' | 'doze' | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [run, setRun] = useState(0)
  const [burst, setBurst] = useState({ seq: 0, x: 0, y: 0, count: 10 as 10 | 16 })
  const [fade, setFade] = useState(false)
  const [chip, setChip] = useState(0)
  const stage = useRef<HTMLDivElement>(null)
  const [retry, setRetry] = useState(false)
  const settling = useRef(false)
  const flips = useRef(0)
  const movesRef = useRef<number[][]>([])
  const scoreRef = useRef(0)
  const guessesRef = useRef(0)
  const resumed = useRef(false)

  const individual: Individual | null =
    items?.find((item: Individual) => item.id === picked) ?? null
  const [preview, setPreview] = useState<string | null>(null)
  const previewed: Individual | null = items?.find((item: Individual) => item.id === preview) ?? null
  // choosing a partner: a night stage that takes on the colours of the Pokémon you point at
  const tone = useMemo(
    () => (individual ? toneOf(individual) : phase === 'pick' ? (previewed ? toneOf(previewed) : NIGHT_TONE) : toneOf(null)),
    [individual, previewed, phase],
  )
  const server = mg.mode === 'server'
  const listPending = server && !listError && (listLoading || items === null)
  const gameStatus = mg.status?.games?.[game]

  useEffect(() => {
    if (server)
      mg.cares().then(setCares, () => {})
    // load once per account
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server])

  // a round already open on the account is the one to play
  useEffect(() => {
    const open = mg.status?.opens?.[game] ?? mg.status?.open
    if (resumed.current || !open || open.game !== game) return
    resumed.current = true
    setPicked(open.individualId)
    setDifficulty(open.difficulty as 1 | 2 | 3)
    setRound({
      id: open.round,
      deadline: open.deadline,
      view: open.view,
      difficulty: open.difficulty as 1 | 2 | 3,
      practice: null,
    })
    setPhase('play')
  }, [mg.status, game])

  useEffect(() => {
    if (phase !== 'play') return
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [phase])

  useEffect(() => {
    if (phase !== 'count') return
    if (count <= 0) return
    const timer = window.setTimeout(() => setCount((n) => n - 1), 800)
    return () => window.clearTimeout(timer)
  }, [phase, count])

  const careOf = useCallback(
    (item: Individual): Care => {
      const row = cares[item.id]
      if (row) return row
      const fresh = initialCare(item.createdAt)
      return { hunger: fresh.needs.hunger, needsAt: fresh.needsAt, affection: 0 }
    },
    [cares]
  )
  const hungerOf = (item: Individual) => {
    const care = careOf(item)
    return needsNow(
      { needs: { hunger: care.hunger, clean: 0, fun: 0 }, needsAt: care.needsAt },
      new Date()
    ).hunger
  }

  const left = gameStatus ? gameStatus.left : MINIGAME.TURNS
  const noTurns = server && left <= 0

  const begin = useCallback(async () => {
    setError(null)
    try {
      if (server) {
        if (!picked) return
        const started = await mg.start({ game, individualId: picked, difficulty })
        setBefore(mg.status ? { xp: mg.status.trainer.xp, level: mg.status.trainer.level } : null)
        setRound({
          id: started.round,
          deadline: started.deadline,
          view: started.view,
          difficulty,
          practice: null,
        })
        mg.refresh()
      } else {
        const practice = mg.practice(game, difficulty)
        setRound({
          id: null,
          deadline: practice.deadline,
          view: practice.view as RoundView,
          difficulty,
          practice,
        })
      }
      settling.current = false
      flips.current = 0
      movesRef.current = []
      scoreRef.current = 0
      setRun(0)
      setChip(0)
      setFade(false)
      setMood(null)
      setRetry(false)
      setNow(Date.now())
      setPhase('play')
    } catch (e: any) {
      setError(e?.message ?? mg.errors.network)
      setPhase('level')
    }
  }, [server, picked, mg, game, difficulty])

  useEffect(() => {
    if (phase === 'count' && count <= 0) begin()
    // begin changes with mg; the countdown ending is the only trigger
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, count])

  const settle = useCallback(
    async (won: boolean) => {
      if (!round || settling.current) return
      settling.current = true
      setRetry(false)
      if (!round.id) {
        setOutcome({
          practice: true,
          status: won ? 'won' : 'lost',
          flips: flips.current,
          score: scoreRef.current,
          moves: movesRef.current.length,
          guesses: guessesRef.current,
          reward: SPIN_TEXT[round.practice?.outcome ?? ''] ?? round.practice?.outcome ?? 'quà luyện tập',
        })
        setPhase('result')
        return
      }
      for (let attempt = 0; attempt < 10; attempt += 1) {
        try {
          const receipt = await mg.finish(
            game === 'candy' || game === 'block-lab' || game === 'silhouette-atelier' ? { round: round.id, moves: movesRef.current } : { round: round.id }
          )
          setOutcome(receipt)
          if (Object.keys(receipt.held ?? {}).length) refreshHeld()
          setBarPct(before ? pct(before.xp, before.level) : 0)
          setPhase('result')
          return
        } catch (e: any) {
          // the server allows a little after the deadline: wait it out
          if (e?.code === 'not_finished' && !won) {
            await sleep(1000)
            continue
          }
          setError(e?.message ?? mg.errors.network)
          settling.current = false
          setRetry(true)
          return
        }
      }
      settling.current = false
      setRetry(true)
    },
    [round, mg, before, game]
  )

  const remaining = round
    ? remainingMs({
        deadline: round.deadline,
        now,
        offsetMs: round.id ? mg.serverOffsetMs : 0,
      })
    : 0
  useEffect(() => {
    if (phase === 'play' && round && remaining <= 0) settle(false)
  }, [phase, round, remaining, settle])
  // a board resumed with every card matched (the last reply was lost): claim it
  useEffect(() => {
    if (phase === 'play' && round?.id && remaining > 0 && game === 'memory' && boardComplete(round.view as MemoryView)) settle(true)
  }, [phase, round, remaining, settle])
  useEffect(() => {
    if (phase === 'play' && remaining > 0 && remaining < LOW_MS) setMood('doze')
  }, [phase, remaining])

  useEffect(() => {
    if (phase !== 'result' || !mg.status || !outcome || 'practice' in outcome) return
    const timer = window.setTimeout(
      () => setBarPct(pct(mg.status!.trainer.xp, mg.status!.trainer.level)),
      80
    )
    return () => window.clearTimeout(timer)
  }, [phase, mg.status, outcome])

  const requestClose = () => {
    if (phase === 'play' || phase === 'count') setConfirming(true)
    else onClose()
  }

  const again = () => {
    setOutcome(null)
    setRound(null)
    setError(null)
    setPhase(individualId ? 'level' : 'pick')
    resumed.current = true
  }

  const react = (match: boolean | null, after: number, index: number) => {
    const before = run
    if (match === true) {
      setMood('cheer')
      setFade(false)
      setChip(after)
      const box = stage.current?.getBoundingClientRect()
      const card = stage.current
        ?.querySelector<HTMLElement>(`[data-i="${index}"]`)
        ?.getBoundingClientRect()
      const tier = tierOf(after)
      if (box && card)
        setBurst((b) => ({
          seq: b.seq + 1,
          x: card.left - box.left + card.width / 2,
          y: card.top - box.top + card.height / 2,
          count: tier >= 3 ? 16 : 10,
        }))
      navigator.vibrate?.(tier >= 2 && tierOf(before) < 2 ? [10, 40, 10] : 10)
    } else if (match === false) {
      setMood('miss')
      if (before >= 2) {
        setFade(true)
        window.setTimeout(() => {
          setChip(0)
          setFade(false)
        }, 450)
      }
      navigator.vibrate?.(30)
    }
    setRun(after)
  }
  const onBoardError = (e: Error & { code?: string }) => {
    if (e.code === 'round_closed' || e.code === 'bad_move') settle(false)
    else setError(e.message)
  }

  if (!def) return null
  const picks = items ?? []
  const outOfMoves =
    game === 'candy' &&
    !!outcome &&
    outcome.status !== 'won' &&
    (outcome.moves ?? 0) >= MINIGAME.CANDY.MOVES[(round?.difficulty ?? difficulty) - 1]
  const trainer = mg.status?.trainer
  const bond = individual ? bondOf(careOf(individual).affection) : 1

  return (
    <GameSheet open onClose={requestClose} title={def.title} tone={tone} overlay={confirming && (
        <div className="mg-confirm" role="alertdialog" aria-label="Thoát ván">
          <b>Thoát giữa ván?</b>
          <span className="mg-sub">Ván vẫn tính giờ. Hết giờ chưa xong thì thua và không hoàn lượt.</span>
          <button type="button" className="mg-cta" onClick={() => setConfirming(false)}>
            Chơi tiếp
          </button>
          <button
            type="button"
            className="mg-cta"
            data-quiet
            onClick={() => {
              setConfirming(false)
              onClose()
            }}
          >
            Thoát
          </button>
        </div>
      )}>
      {!server && mg.mode !== 'checking' && (
        <p className="mg-sub">
          Chơi thử: không mất lượt, không nhận thưởng. Đăng nhập để tính điểm và nhận quà.
        </p>
      )}
      {phase === 'pick' && server && !listError && (mg.loading || listPending) && (
        <ul
          className="mg-list mg-pick-skeletons"
          aria-label="Đang tải Pokémon"
          aria-busy="true"
        >
          {Array.from({ length: 3 }, (_, index) => (
            <li className="mg-pick-skeleton" key={index} aria-hidden="true">
              <span className="mg-skeleton-art" />
              <span className="mg-skeleton-copy">
                <i />
                <i />
                <i />
              </span>
            </li>
          ))}
        </ul>
      )}
      {mg.loading && !server && <p className="mg-sub">Đang tải…</p>}

      {phase === 'pick' && !mg.loading && !listPending && (
        <>
          <p className="mg-sub">
            {server ? 'Chọn Pokémon cùng chơi.' : 'Chơi thử không cần Pokémon.'}
            {server && ` Còn ${left}/${MINIGAME.TURNS} lượt.`}
          </p>
          {noTurns && (
            <p className="mg-why" role="status">
              Hết lượt. Lượt mới sau {until(gameStatus?.resetAt ?? null, now)}.
            </p>
          )}
          {server && listError ? (
            <p className="mg-error" role="alert">
              Không tải được danh sách Pokémon.{' '}
              <button type="button" className="mg-cta" onClick={reloadList}>
                Thử lại
              </button>
            </p>
          ) : picks.length === 0 && server ? (
            <p className="mg-sub">
              Bạn chưa có Pokémon nào. Hãy đổi thẻ trong Túi đồ để có Pokémon của riêng mình.
            </p>
          ) : server && (
            <ul className="mg-list">
              {picks.map((item: Individual) => {
                const hunger = hungerOf(item)
                const ok = canPlay(hunger)
                const hue = toneOf(item).hue
                const body = (
                  <>
                    <span className="mg-pick-stage">
                      <IndividualArt speciesId={item.speciesId} name={nameOf(item.speciesId)} size={72} />
                    </span>
                    <span className="mg-pick-info">
                      <b>{item.nickname ?? nameOf(item.speciesId)}</b>
                      <span className="mg-meta">
                        <span>Thân thiết Lv {bondOf(careOf(item).affection)}</span>
                        <span>No {Math.round(hunger)}%</span>
                      </span>
                      <span className="mg-hunger" aria-hidden="true" data-low={!ok || undefined}>
                        <i style={{ width: `${Math.round(hunger)}%` }} />
                      </span>
                      {!ok && (
                        <span className="mg-why" style={{ display: 'block' }}>
                          Đang đói, cần từ {MINIGAME.MIN_HUNGER}% mới chơi được.
                        </span>
                      )}
                    </span>
                  </>
                )
                return (
                  <li key={item.id} style={{ ['--h' as string]: hue }} onMouseEnter={() => setPreview(item.id)} onMouseLeave={() => setPreview(null)} onFocus={() => setPreview(item.id)} onBlur={() => setPreview(null)}>
                    {ok ? (
                      <button
                        type="button"
                        className="mg-pick mg-roster"
                        disabled={noTurns}
                        onClick={() => {
                          setPicked(item.id)
                          setPhase('level')
                        }}
                      >
                        {body}
                      </button>
                    ) : (
                      <div className="mg-pick mg-roster" data-blocked>
                        {body}
                        <LinkCustom className="mg-care" to={`${MY_POKEMON_PATH}/${encodeURIComponent(item.id)}`}>
                          Chăm sóc trong phòng
                        </LinkCustom>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {!server && (
            <button type="button" className="mg-cta" onClick={() => setPhase('level')}>
              Chơi thử
            </button>
          )}
        </>
      )}

      {phase === 'level' && (
        <>
          <p className="mg-sub">
            {individual
              ? `${individual.nickname ?? nameOf(individual.speciesId)} · Thân thiết Lv ${bond}`
              : 'Chọn độ khó'}
          </p>
          <p className="mg-sub">
            {game === 'lucky-spin'
              ? 'Tài khoản: hoàn tất cả 3 lượt quay có 20% cơ hội nhận thêm 1 đồ mang theo.'
              : 'Tài khoản: thắng có cơ hội nhận thêm 1 đồ mang theo — Dễ 20% · Vừa 25% · Khó 30%.'}
            {' '}Chơi thử không nhận vật phẩm.
          </p>
          {preloadingMemoryArt && <p className="mg-sub" role="status">Đang chuẩn bị hình Pokémon…</p>}
          <ul className="mg-list mg-tiers">
            {([1, 2, 3] as const).map((d) => {
              const low = winExp({ d, bond, remainingS: 0 })
              const high = winExp({ d, bond, remainingS: MINIGAME.DURATION_S })
              const cost = careCost(false, d)
              return (
                <li key={d}>
                  <button
                    type="button"
                    className="mg-pick"
                    style={{ gridTemplateColumns: '1fr' }}
                    disabled={noTurns || preloadingMemoryArt}
                    onClick={async () => {
                      setDifficulty(d)
                      setError(null)
                      if (game === 'memory') {
                        setPreloadingMemoryArt(true)
                        try {
                          await preloadMemoryArtwork({ getSrc: getPokemonImage, candidates: memoryArtworkCandidates() })
                        } catch {
                          // Preloading is best-effort; never block the game on image hosts.
                        } finally {
                          setPreloadingMemoryArt(false)
                        }
                      }
                      setCount(3)
                      setPhase('count')
                    }}
                  >
                    <span>
                      <b>
                        {LABELS[d - 1]} · {def.levelInfo(d)}
                      </b>
                      <span className="mg-meta">
                        <span>Exp {low}–{high}</span>
                        <span>Quà {MINIGAME.CHEST[d - 1].size} món</span>
                        <span>
                          Thua: −{cost.hunger} no · −{cost.clean} sạch · −{cost.fun} vui
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          {error && <p className="mg-error" role="alert">{error}</p>}
          {!individualId && (
            <button type="button" className="mg-cta" data-quiet onClick={() => setPhase('pick')}>
              Đổi Pokémon
            </button>
          )}
        </>
      )}

      {phase === 'count' && (
        <div className="mg-count" role="status" aria-live="assertive">
          <span>{count > 0 ? count : '…'}</span>
        </div>
      )}

      {phase === 'play' && round && (
        <div>
          <div className="mg-time" data-low={remaining < LOW_MS || undefined}>
            <span>{LABELS[round.difficulty - 1]}</span>
            <strong aria-label="Thời gian còn lại">{clock(remaining)}</strong>
          </div>
          <div className="mg-stage" ref={stage} data-tier={tierOf(run) || undefined}>
            {individual && (
              <span
                className="mg-backdrop-art"
                style={{ backgroundImage: `url(${getPokemonImage(individual.speciesId)})` }}
                aria-hidden="true"
              />
            )}
            <ComboMeter run={chip} fade={fade} />
            <Burst at={{ x: burst.x, y: burst.y }} count={burst.count} seq={burst.seq} />
            <svg className="mg-ring" data-low={remaining < LOW_MS || undefined} aria-hidden="true">
              <rect x="2" y="2" rx="22" data-track style={{ width: 'calc(100% - 4px)', height: 'calc(100% - 4px)' }} />
              <rect
                x="2"
                y="2"
                rx="22"
                pathLength={1}
                strokeDasharray={`${ringProgress(remaining, MINIGAME.DURATION_S * 1000)} 1`}
                style={{ width: 'calc(100% - 4px)', height: 'calc(100% - 4px)' }}
              />
            </svg>
            {round.view.kind === 'tile-safari' ? (
              <TileSafariBoard key={round.id ?? 'practice'} view={round.view} disabled={remaining <= 0 || settling.current}
                remove={async (a,b) => {
                  const view = round.view as TileSafariView
                  if (!round.id) {
                    const next = removePracticePair(createTileBoard({ rows: view.rows, cols: view.cols, tiles: view.tiles, removed: view.removed }),a,b)
                    movesRef.current=[...movesRef.current,[a,b]]
                    setRound({...round,view:{...view,removed:next.removed}})
                    return { removed: next.removed, moves: movesRef.current.length, done: isTileDone(next) }
                  }
                  const result=await mg.removePair({round:round.id,a,b}); movesRef.current=[...movesRef.current,[a,b]]; return result
                }}
                shuffle={async (tiles,removed) => {
                  const view = round.view as TileSafariView
                  if (!round.id) { const result=(round.practice as any).shuffle({ rows: view.rows, cols: view.cols, tiles, removed }); setRound({...round,view:{...view,tiles:result.tiles,shuffles:result.shuffles}}); return result }
                  return mg.shuffle({round:round.id})
                }}
                onDone={(moves)=>{movesRef.current=Array.from({length:moves},()=>[0,0]);settle(true)}} onError={onBoardError}/>
            ) : round.view.kind === 'block-lab' ? (
              <BlockLabBoard key={round.id ?? 'practice'} view={round.view} roundId={round.id} disabled={remaining <= 0 || settling.current}
                onLog={(log)=>{movesRef.current=log}}
                onEnd={({won,score,log})=>{movesRef.current=log;scoreRef.current=score;settle(won)}} onError={onBoardError}/>
            ) : round.view.kind === 'silhouette-atelier' ? (
              <SilhouetteBoard key={round.id ?? 'practice'} view={round.view} roundId={round.id} name={nameOf(round.view.artSpeciesId)} disabled={remaining <= 0 || settling.current}
                onLog={(log)=>{movesRef.current=log}}
                onEnd={(moves,log)=>{movesRef.current=log;guessesRef.current=moves;settle(true)}} onError={onBoardError}/>
            ) : round.view.kind === 'lucky-spin' ? (
              <LuckySpinBoard key={round.id ?? 'practice'} view={round.view} disabled={remaining <= 0 || settling.current}
                spin={() => (round.id ? mg.spin({ round: round.id }) : (round.practice as any).spin())}
                practice={!round.id}
                onDone={(result) => {
                  if (!round.id) {
                    if (round.practice) round.practice.outcome = result.outcome ?? undefined
                    void settle(true)
                    return
                  }
                  settling.current = true
                  setOutcome({ ...result.receipt, status: 'won', spinOutcome: result.outcome, spinRewards: result.rewards } as Receipt)
                  if (Object.keys(result.receipt?.held ?? {}).length) refreshHeld()
                  void mg.refresh()
                  setPhase('result')
                }}
                onError={onBoardError}/>
            ) : round.view.kind === 'candy' ? (
              <CandyBoard
                key={round.id ?? 'practice'}
                difficulty={round.difficulty}
                view={round.view as CandyView}
                roundId={round.id}
                tone={tone}
                disabled={remaining <= 0 || settling.current}
                onMove={(ev: MoveEvent) => {
                  movesRef.current = ev.moves
                  scoreRef.current = ev.score
                  if (ev.at >= 0) react(ev.match, ev.depth, ev.at)
                  if (ev.done) settle(ev.won)
                }}
                onError={onBoardError}
              />
            ) : (
              <MemoryBoard
                key={round.id ?? 'practice'}
                difficulty={round.difficulty}
                view={round.view as MemoryView}
                tone={tone}
                disabled={remaining <= 0 || settling.current}
                flip={(index: number) =>
                  round.practice
                    ? round.practice.flip(index)
                    : mg.flip({ round: round.id as string, index })
                }
                onResult={(result: FlipResult, index: number) => {
                  flips.current = result.flips
                  react(result.match, nextRun(run, result.match), index)
                  if (result.done) settle(true)
                }}
                onError={onBoardError}
              />
            )}
            {individual && (
              <span className="mg-mate" data-mood={mood ?? undefined} aria-hidden="true">
                <RoomSprite
                  speciesId={individual.speciesId}
                  name={nameOf(individual.speciesId)}
                  box={80}
                  appearance={individual.appearance}
                />
                {mood === 'doze' && <span className="mg-mate-bubble">💤</span>}
              </span>
            )}
          </div>
          {remaining <= 0 && !retry && (
            <p className="mg-sub" role="status">Hết giờ, đang chốt kết quả…</p>
          )}
          {error && <p className="mg-error" role="alert">{error}</p>}
          {retry && (
            <button type="button" className="mg-cta" onClick={() => settle(remaining <= 0 ? false : true)}>
              Thử gửi kết quả lại
            </button>
          )}
        </div>
      )}

      {phase === 'result' && outcome && (
        <div className="mg-result" role="status" data-won={outcome.status === 'won' || undefined}>
          {outcome.status === 'won' && <Confetti seed={resultSeed} />}
          {outcome.status === 'won' && <span className="mg-stamp" aria-hidden="true">Thắng</span>}
          <h3>{outcome.status === 'won' ? 'Chiến thắng!' : outOfMoves ? 'Hết nước đi rồi' : 'Hết giờ rồi'}</h3>
          {'practice' in outcome ? (
            <>
              <p className="mg-sub">
                {outcome.status === 'won'
                  ? `${def.winText(outcome)} Đăng nhập để nhận thưởng thật.`
                  : 'Chơi thử không mất gì. Thử lại nhé!'}
              </p>
            </>
          ) : (
            <>
              <p className="mg-sub">
                +{outcome.exp} exp
                {outcome.tp ? ` · +${outcome.tp} TP` : ''} cho{' '}
                {individual?.nickname ?? (individual ? nameOf(individual.speciesId) : 'Pokémon')}
                {' · '}+{outcome.xp} điểm huấn luyện viên
              </p>
              {game === 'candy' && outcome.score != null && (
                <p className="mg-sub">
                  {outcome.score}/{MINIGAME.CANDY.TARGET[outcome.difficulty - 1]} điểm · {outcome.moves} nước
                </p>
              )}
              <div className="mg-level" style={{ width: '100%' }}>
                <b>Cấp huấn luyện viên {outcome.level}</b>
                <span className="mg-bar" aria-hidden="true">
                  <i style={{ width: `${barPct}%` }} />
                </span>
              </div>
              {outcome.status === 'won' && outcome.comboLen >= 2 && (
                <p className="mg-sub">
                  Chuỗi dài nhất ×{outcome.comboLen} · +{Math.round(outcome.combo * 100)}% exp
                </p>
              )}
              {outcome.gifts.length > 0 && <GiftChest items={outcome.gifts} />}
              <HeldRewardList held={outcome.held} />
              {outcome.levelUp && <span className="mg-levelup">Lên cấp {outcome.level}!</span>}
              {outcome.needs && (
                <p className="mg-sub">
                  Pokémon mệt hơn:{' '}
                  {(['hunger', 'clean', 'fun'] as const)
                    .map((k) => `${NEEDS_NAME[k]} −${Math.round(outcome.cost[k])}`)
                    .join(' · ')}
                </p>
              )}
            </>
          )}
          {server && (
            <p className="mg-sub">
              {left > 0
                ? `Còn ${left}/${MINIGAME.TURNS} lượt.`
                : `Hết lượt. Lượt mới sau ${until(gameStatus?.resetAt ?? null, now)}.`}
            </p>
          )}
          {trainer && server && null}
          {left > 0 || !server ? (
            <button type="button" className="mg-cta" onClick={again}>
              Chơi tiếp
            </button>
          ) : null}
          <button type="button" className="mg-cta" data-quiet onClick={onClose}>
            Xong
          </button>
        </div>
      )}


    </GameSheet>
  )
}
