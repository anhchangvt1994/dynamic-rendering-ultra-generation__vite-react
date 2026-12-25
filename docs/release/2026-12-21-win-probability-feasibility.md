# Win probability feasibility — preparation evidence

Status: Gate A PASSED on the owner-requested rerun of protocol v3 (2026-12-23), and the runtime gate passed. A win-chance estimate is integrated on the Gym map card (committed, not deployed).

## Gate A result (v3 rerun, `probability-final-2363001-v3b`)

- Run: 2026-12-23T15:43:46Z → 19:32:24Z (3h49m). 3328/3328 cases. Source, seed and protocol hashes identical to v3 and re-verified by the runner at completion. Machine sleep was disabled (AC standby 0).
- Results, with 95% team-cluster bootstrap intervals (1000 replicates):

  | Metric | Value | 95% CI | Threshold | Result |
  | --- | --- | --- | --- | --- |
  | AUC | 0.897 | 0.878–0.912 | ≥ 0.75 | pass |
  | Calibration gap | 0.047 | 0.032–0.097 | ≤ 0.08 | pass |
  | Brier gain | 0.381 | 0.354–0.410 | ≥ 0.15 | pass |

- Timeouts: 26 out of 64064 battles (0.041%), under the 0.5% limit, so the run is conclusive. Base rate 0.179, Brier 0.093.
- Recomputed independently from cases.jsonl in a fresh process with `evaluateFinal`: identical values.
- Caveat: the gate is judged on point estimates as registered. The calibration-gap interval's upper end (0.097) exceeds 0.08. The validated population is synthetic teams without held items, the default Auto config, and the even-indexed half of the Gym catalogue.

## Runtime gate

- Node, single thread, 32 draws on 4 Gyms with a diagnostic-only team: 21.4–27.6 s.
- Chromium, Vite dev server, production topology (2 module Workers), same team and Gyms: 15.1–21.6 s per estimate. Within the 30 s explicit-request budget on this desktop.
- The client enforces the budget: at 30 s it terminates the Workers and shows no number. Slower devices will see "Mô phỏng quá 30 giây…" rather than a partial estimate.

## Integration

- `src/pages/BattlePage/advisor/winChance.mjs`: the registered estimator. It runs 32 draws with the 150-turn cap and the default Auto config, using deterministic per (team, Gym, draw) roster and battle seeds. Draws and timeouts count as non-wins. The module also holds the eligibility check (4-6 Pokémon, every level 27-46, no held items) and the Worker client (2 Workers, 30 s deadline, abort, no partial result).
- `winChance.worker.ts`: the Worker entry. `src/pages/MapPage/ui/WinChance.tsx` and `winChanceText.mjs`: an on-request button on unlocked Gym cards, which shows "Auto thắng khoảng N% (trong 150 lượt)" and the basis of the estimate.
- Scope decisions:
  - Only teams within the evaluated size (4-6), levels (27-46) and no held items get a number; others get a message saying why. An independent QC review on 2026-12-24 found that the first version checked held items only, which the protocol does not allow.
  - The evaluated teams also had IV 31, full attack and speed EVs and level-up moves. Real teams differ, so the card says accuracy is not verified for the player's own IV/EV and moves.
  - The 30-second limit covers the whole press, team loading included. Before the same review a stalled load left the button stuck.
  - All Gyms are shown, not only the evaluated half. The evaluated half was a systematic every-other sample of the catalogue.
  - The estimate is shown before the ticket, so it matches the validated quantity, which is averaged over opponent rosters.
- Removed the unused `probabilityBounds` helper. It treated timeouts as unknown, which conflicts with the registered event.
- Verification:
  - `node --test src scripts/pokemon-battle scripts/deploy`: 2187/2187 pass (including the worker-leak fix found in self-review). A later rerun before commit had 2186/2187: the `cellPreview.test.mjs` 16 ms timing test measured 17.2 ms under load, then passed 11/11 three times when run alone. This scope is not every test in the repository.
  - `tsc --noEmit` exit 0.
  - eslint on the changed files: clean.
  - `vite build` exit 0, worker chunk emitted, 0 chunk cycles.
  - Browser check of the Brock card: idle → running → result shown.
  - `npm run build` exit 0, after fixing a pre-existing lint error in `src/pages/BagPage/HeldShelf.tsx:63` (unescaped `"`, last changed in commit 4dfb6ed), unrelated to this work.

## Earlier attempts

## Later attempts (v2, v3)

- v1 (above): stopped by the 150-turn timeout rule. The cause was later reproduced: a ranged attacker stalled against a melee-only opponent that was out of reach. An AI policy change was tried and reverted because it broke sidestepping (`search.test.mjs` "still dodges sometimes: 0/120"). Protocol v3 instead registers the event "player wins within 150 engine turns", counts timeouts as non-wins, and marks the run inconclusive if timeouts exceed 0.5%.
- v2: invalid. Windows slept from 2026-12-21T17:37Z to 2026-12-22T15:47Z, and the run hit its 8-hour ceiling. 451 baseline cases were saved.
- v2b: stopped deliberately because the policy revert changed the source hash.
- v3: started 2026-12-22T15:56:24Z. The launcher requested system-awake (ES_SYSTEM_REQUIRED), but Windows still entered sleep at 2026-12-22T17:51:41Z (Kernel-Power 42, reason "Application API") and resumed at 2026-12-23T15:22:59Z. On resume the runner aborted as registered: `System suspend or stall detected (77462s gap)`. Saved: 2631 of 3328 cases (baseline 2080/2080 complete, TEST 551/1248), with 11 timeouts so far. There is no report.json, and no metrics are computed from partial data. Claude Code then also stopped the shell for low system memory.
- "Application API" means software asked Windows to sleep. The event does not say which program or action did so. The system-awake request did not prevent it. Any rerun needs the owner's decision, with machine sleep disabled for the run's duration (for example `powercfg /change standby-timeout-ac 0`) and nobody putting the machine to sleep manually.

## Final experiment termination

Run started 2026-12-21T16:27:07.643Z and finished 16:40:35.382Z (about13m28s). Manifest status=incomplete; worker reported `Invalid/timeout result: timeout`. This is the simulator's 150-completed-turn cap, not the8-hour wall deadline or a measured memory failure. Exact failing job/seed was not included in the error payload, so its identity and tactical cause are not established; do not invent them.

1853of3328cases were completely persisted, all baseline cases;3706recorded completed battles. Additional in-flight or partly completed cases are not counted. Zero TEST cases were persisted; no report.json was generated. Do not infer quality metrics or success from this partial dataset. Workers were terminated by the runner on error.

Registered protocol requires abort on timeout, without labelling it a loss/draw, dropping the affected case or extending the turn cap after observation. Therefore this is an inconclusive feasibility result, NOT a calibration-gate failure and NOT proof prediction is impossible. The approved automatic experiment path ends here; any modified timeout semantics/reproduction campaign/restart needs a new explicit decision. No UI integration or production deployment performed.

## Source audit

- Historical calibration uses ten equal-width probability bins; only bins with >=30 outcome rows count, and it returns the maximum absolute mean-prediction minus mean-outcome difference (`scripts/pokemon-battle/advisor-fit.mjs:37`). Empty qualifying bins return zero: a new evaluator must explicitly reject uninformative/missing coverage rather than mistake zero for proven calibration.
- AUC uses tied ranks and returns .5 if there is only one outcome class (`advisor-fit.mjs:20`). Such degenerate evaluations cannot establish useful discrimination.
- Brier gain uses a supplied constant baseline (`advisor-fit.mjs:49`); historical scoring fixes this baseline across bootstrap samples (`advisor-v2-compare.mjs:145`). Final protocol must freeze the baseline source before TEST.
- `buildEncounter` uses pick.rosterSeed if supplied, otherwise battle seed (`src/pages/BattlePage/encounter.mjs:21`); gyms and NPCs use rosterSeed, wild opponents use battle seed (`:46`, `:64`, `:78`). Freezing pick.rosterSeed throughout pre-ticket evaluation would change the target.
- `playSessionEncounter` clones player input, uses the real session/Auto/full opponent protocol and stops at 150 completed engine turns (`src/pages/BattlePage/advisor/sessionSimulate.mjs:25`). Timeout is explicit, not a loss (`:77`). Manual behavior and Worker deadline fallbacks are not modelled (`:15`).

## Decisions before pilot

Target remains the pre-ticket random-encounter probability under Auto. Each simulation independently derives roster and battle seeds; no fixed daily roster substituted. Scope of current pilot is gym throughput, not coverage proof for all game encounters.

Technical proposed product budget: at most 30 seconds for an explicit background prebattle request on the reference machine, never blocking commands/rendering. This is an initial feasibility constraint, not an owner-supplied SLA or a proven mobile capability. A desktop parallel batch cannot establish browser latency; that requires separate measurement before integration.

Draw is a non-win for a binary win-probability target; timeout/blocked/error abort a quality run rather than becoming a label. Throughput pilot records all outcomes explicitly; their values must not be used to select a predictor or claim quality.

A single-case Hoeffding bound at epsilon=.08, alpha=.05 requires 289 independent Bernoulli draws. Across 1248 cases this is 360672 prediction battles, excluding independent evaluation battles. This is a conservative sufficient bound, NOT a required sample size, NOT an impossibility result for smaller samples, and NOT a guarantee on calibration/AUC/Brier. Simultaneous bounds require separate alpha allocation.

## Registered throughput-only pilot

Before execution: 12 fresh teams 2161001–2161012, eight gyms (first eight sorted by ID from the current catalogue), two independent seed draws per team/gym =192 battles. Same legal level-up fixture projection as item pilot; all held items empty. This is synthetic coverage, not representative owned-user data. It deliberately spans more than the four easy gyms of the item experiment. Team IDs are disjoint from previously registered historical and item-pilot IDs; outputs must be unique, no resume.

12 workers, BelowNormal, affinity 16–31, native thread pools1. Max wall time20 minutes, per-worker V8 heap ceiling512MB; record peak process working set via launcher when feasible. Worker count/memory settings are not guarantees of whole-process RAM or CPU usage. Record per-battle ms, total runtime, policy/source/seed hashes, and visible outcome/error counts. Abort on worker error, budget breach or source change. No quality gate evaluated, no ranking/account writes, no UI changes.

After pilot: use measured timings to price candidate sampling counts and freeze one final independent evaluation protocol only if the remaining budget and runtime contract are credible. Otherwise report inconclusive/infeasible; do not silently weaken gate or start an extra research cycle.

## Update 2026-12-25: card improvements and release rehearsal

- The estimate is deterministic per (team, Gym), so "Ước tính lại" returned the same number; the button now stays disabled after a result and is available again after a failure or a Gym change.
- The card shows the 95% Wilson sampling range of the 32 draws (for example 6%, range 2%-20%). It describes sampling noise only, not calibration error; the calibration caveat above still stands.
- Workers: 2 to 4, one core left for the page. Same draws, same answer for 1-4 workers (tested). Measured in Chromium on this 32-core machine: 15.5s to 9.3s and 22.3s to 13.1s. Phones were not measured; the 30s guard still applies.
- Local recovery rehearsal (development database only, no production): full custom-format dump, restore into a new database with all 80 tables and public function ACLs matching by row-hash, 37 SQL behavior files passed on the copy, held-items rollback and reapply plus held/ranking tests passed on a disposable copy, a second clean restore matched again. One pgTAP failure in minigame_candy.test.sql during the first attempt did not reproduce in two later runs; cause not established. Roles were dumped but not recreated; production was not touched, so staging/production backup, secrets and deploy window remain unverified.
- Linux (Debian trixie, Node 22): install, build, 35/35 deploy tests, and real uWS server with Lightpanda rendering, ?url= blocking and secret key checks passed. Chromium on Linux was unstable for rendering in a container with old and new code alike (cause not investigated). uWebSockets.js 20.72 needs glibc 2.38 or newer.
