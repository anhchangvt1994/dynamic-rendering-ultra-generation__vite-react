# Win probability — single final feasibility experiment

Version 3, registered 2026-12-22 before any win/loss outcome of this version exists. Owner explicitly authorized continuing after the earlier aborts. This is Gate A, not product release approval.

## Attempt history (no quality result was ever scored)

- v1 (`probability-final-2163001-v1`): aborted on a baseline battle that reached the 150-turn cap. 1853 baseline cases persisted, 0 TEST, no report.
- v2 (`probability-final-2263001-v2`): invalidated by the operating system. Windows Kernel-Power shows sleep at 2026-12-21T17:37:12Z (~3.5 min after start) and resume at 2026-12-22T15:47:10Z; the wall timer then reported "8 hour compute ceiling exceeded". 451 baseline cases, 0 TEST. Only per-case durations were read (normal, median 5.1s per two-battle case). Its single-worker latency probe is also invalid (the "22 hours" is the sleep).
- A change to the shared opponent heuristic (`ai/policy.mjs`, pursuit under nonzero threat) was tried to avoid the v1 stall. It made the AI stop sidestepping entirely (`search.test.mjs` dodge test, 0/120), altering the game for all players, so it was reverted. The stall remains a real, rare property of the game's AI (a melee-only opponent that cannot catch a ranged attacker) and is not corrected by this experiment. The v1 stall case is recorded as seed/team `2162036 / johto-falkner`, battle seed 3757759672; it resolves in 123 turns only under the reverted heuristic.

## Target and event definition (changed from v1/v2, registered now)

The predicted event is **"the player wins within 150 completed engine turns"** (the existing, parity-tested simulator cap). Draws and battles unresolved at the cap are non-wins, and they are counted. If unresolved battles exceed **0.5% of all battles**, the run is **inconclusive and cannot pass**, whatever its other metrics. This is a definition of the event, not a relaxation of the three quality thresholds. Sensitivity of the headline figure to timeouts is bounded by the reported timeout count and rate. The 150-turn cap and the policy version (2) are unchanged from the game.

## Evidence for compute budget

Pilot: 192 battles in 50.083s, mean 3.019s per battle, p95 5.910s, max 9.911s, aggregate 3.834 battles/s with 12 workers. Peak memory was not measured. Not a browser benchmark.

## Frozen candidate and population

Only candidate: the mean of 32 independent whole-session Auto simulations per player-team/gym pair. No fitted model, recalibrator, prior or candidate selection. Invalid or blocked results and exceptions abort the run as incomplete.

Player population: existing `randomSpec`/`buildRealTeam` with the shared `legalTeam` level-up move projection, IV 31 / attack+speed EVs, 4–6 members, level 30–44 with jitter, no held items. This synthetic population is narrower than real users. A pass does not authorize percentages for unsupported rosters, arbitrary builds, held items or manual play.

Gym set: current GYMS sorted by id, even indices, exactly 52 of 104. No NPC/wild claim.

Baseline teams 2362001..2362040, 2 draws per gym → 4160 battles; the constant base rate is the mean of their binary outcomes. TEST teams 2363001..2363024, disjoint; per pair 32 prediction draws and 16 independent outcome draws → 59904 battles. Total 64064. Seed domain `probability-final-v3` with separate roster and battle domains. No earlier rows, pilot or old TRAIN/TEST outcomes are used.

Compute: 12 workers (max 14), BelowNormal, affinity 0xFFFF0000L, one native thread per worker, 512 MB V8 heap per worker. Ideal ~4.6h, ceiling 8h wall. The runner aborts on any gap over 30s between its 1s ticks (OS suspend or stall), and the launcher holds a process-scoped system-awake request (lid close or manual sleep can still suspend the machine). Source, seed and protocol hashes are recorded before dispatch and re-verified after. New output directory, no resume.

## Evaluation

Predictions are frozen before outcome draws are used. Each TEST pair's one prediction is scored against each of its 16 binary outcomes (historical outcome-level definitions). Baseline constant comes from the baseline split only. Report AUC, Brier gain, maximum 10%-bin calibration gap (bins with ≥30 outcome rows), all bin counts, distinct pair counts, timeouts and rate, and team-cluster bootstrap 95% intervals (1000 replicates, seed 2162026).

Joint gate, unchanged: AUC ≥ 0.75, calibration gap ≤ 0.08, Brier gain ≥ 0.15; plus timeout rate ≤ 0.5%. Require 1248 pairs, 24 teams and both outcome classes. No test-based tuning, replacement candidate or fresh TEST after a failure. A failed, degenerate, inconclusive or incomplete run means no release.

## Runtime/product gate

Direct simulation of 32 draws is a desktop-Node figure, not browser latency. A 30s explicit-request budget must be measured with the production worker topology before integration. A scientific pass alone is insufficient. The existing in-battle 150-game win-rate bar is a different legacy feature and is not validated by this experiment.
