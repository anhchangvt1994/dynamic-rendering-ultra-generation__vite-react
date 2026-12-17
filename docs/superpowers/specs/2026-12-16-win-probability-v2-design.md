# Win-probability v2: new design, compared with the current approach

Status: written 2026-12-16 BEFORE any new data was generated or any candidate was scored. The user approved starting a new design and choosing the best approach ("duyệt, hãy bắt đầu một thiết kế dự đoán tỷ lệ thắng mới và so sánh với cách hiện tại, chọn cách tốt nhất"). That is the revised authorization the earlier promise ("no more tuning without it") was waiting for. It does not authorize relaxing the release gate.

## What is predicted

The probability that Auto, playing a given team, beats a given Gym/E4/Champion encounter, over the random seeds the server hands out (spec 2026-12-13 §9.3: "Ước tính cho chế độ Auto"). It is not a prediction of manual play.

## Facts measured before designing (probe seeds 910001-910003, not reused for any evaluation)

- Outcomes depend strongly on the seed: of 12 (team, Gym) pairs played with 12 seeds each, 9 had both wins and losses (rates between 0/12 and 8/12). The true probabilities are genuinely intermediate, so a percentage is meaningful, and the current single-seed label (seed 11) is a very noisy sample of it.
- A battle costs about 3.1 s of one CPU core on the development machine (about 10 turns of search by both sides). A client cannot simulate its way to an answer for 52 opponents; even one opponent at 32 simulations is about 100 s here and several times that on a phone.
- With the old evaluation sizes the calibration gate is noisy: a PERFECT predictor fails the 8-point maximum-bin gap in 1-18% of runs at 3,328 battles and in 29-66% at the minimum 24 x 52 = 1,248 (uniform / U-shaped prediction spreads; `advisor-stats.mjs`). The old failure (9.26 points at 3,328 battles) is above the 90th percentile of that noise for uniform predictions (6.2) and about equal to it for U-shaped ones (8.8): probably real, not proven.

## Candidates (all use the same simulated data; defined here, before scoring)

| ID | Approach | Offline cost | Client cost |
|---|---|---|---|
| A | CURRENT: ridge logistic regression on the 8 `matchupFeatures`, linear basis, trained on ONE seed per (team, opponent) | one simulation per pair | microseconds |
| B | A trained on the win RATE of several seeds per pair (fractional labels, same model) | several per pair | same |
| C | B with the existing quadratic basis; ridge strength chosen by team-grouped cross-validation | same as B | same |
| D | B or C followed by recalibration (isotonic and Platt, each fit on out-of-fold predictions grouped by team) | no new simulation | same |
| E | C plus a per-opponent effect (target encoding of the opponent's mean residual). Legitimate because production opponents are the same fixed encounters; only the TEAMS are new | no new simulation | same |
| F | Pure Monte Carlo on the client: empirical rate of n real battles (n = 4, 8) | none | n x 3 s |
| G | Hybrid: posterior mean `(prior * k + wins) / (k + n)` with the best of B-E as the prior and n = 4, 8 real battles; k chosen by cross-validation on the training pairs | none beyond B-E | n x 3 s, in a background worker, optional |

F and G are evaluated to answer one question: does spending client time buy accuracy over a pure offline formula? Candidates only enter the final comparison if they are listed here.

## Data and splits (fixed now)

| Set | Teams (random roster seeds) | Opponents | Seeds per pair | Use |
|---|---|---|---|---|
| TRAIN | 920000-920063 (64 teams) | all 104 encounters | 3 | fit every candidate; cross-validation grouped by team |
| TEST (final) | 930000-930031 (32 teams) | the 52 even-position encounters | 12 | scored ONCE, after the candidate code is frozen |

Teams never overlap between sets. Opponents overlap by design (see E). Battle seeds are `k * 7919 + 11` for k = 1..3 (TRAIN) or 1..12 (TEST), an arbitrary fixed list; on TEST, seeds 1-8 are the "prediction" simulations used only by F and G (their first n), seeds 9-12 are the held-out REAL OUTCOMES every candidate is scored on (4 per pair: 32 x 52 x 4 = 6,656 outcomes). A and B-E never see TEST outcomes of any seed.

**Amendment 2026-12-17 (compute cost; written before any TEST outcome exists and before any candidate was scored).** The first TRAIN team finished after 34 minutes with 14 parallel workers: about 6.6 s per battle, twice the probe's 3.1 s (full gym rosters and champions are slower). At that speed the table above would take about 6 hours. Reduced, with no outcome seen:

| Set | Teams | Opponents | Seeds per pair |
|---|---|---|---|
| TRAIN | 920000-920041 (42 teams, the first 42 started; files of later teams are deleted) | all 104 | 3 |
| TEST (final) | 930000-930023 (24 teams, the old gate's minimum) | the 52 even-position encounters | 8 |

On TEST, seeds 1-4 are the prediction simulations of F and G (n = 4 only; n = 8 is dropped), seeds 5-8 are the held-out outcomes: 24 x 52 x 4 = 4,992 outcomes. The old minimum of 24 teams x 52 opponents is met exactly, so the calibration gap carries the noise quantified above (a perfect predictor fails the 8-point gap in 29-66% of runs at 1,248 predictions; the outcomes here are 4 per prediction, which lowers the noise of the observed rates but not the number of distinct predictions). The bootstrap interval and the noise floor are therefore reported next to every gap; the gate itself is unchanged.

The old frozen set (`adv-data/final`, teams 600-631) is burned: it was scored and failed. It is not used for any claim. It may be used once, after the choice, as a continuity check against the 9.26-point result.

## Metrics

Computed exactly as in `advisor-fit.mjs` on the 6,656 outcomes: AUC, Brier gain over the base rate, maximum 10%-bin calibration gap (bins of at least 30). Added, never replacing them: team-clustered bootstrap 95% intervals for all three, and the noise floor (`noiseFloor`) of the calibration gap for that candidate's own prediction spread.

## Decision rule (fixed now)

1. Release gate, unchanged: AUC >= 0.75 AND calibration gap <= 0.08 AND Brier gain >= 0.15, on the TEST point estimates. A candidate that fails it cannot be released as a percentage, whatever else it does.
2. Among candidates that pass: lowest Brier on TEST. A client-time candidate (F, G) must beat the best offline candidate's Brier by more than the bootstrap half-width of the difference to justify its cost; otherwise the offline candidate wins.
3. If none passes: no percentage ships. The qualitative panel stays, and the report says which candidate came closest and by how much. The gate is not changed, and it is not re-run on TEST with different settings.
4. Any later change to this document or to a candidate after TEST has been scored makes TEST burned for that change.

## What the UI would show, if a candidate passes

A 5%-rounded interval, "Ước tính cho chế độ Auto", and "Chưa đủ tin cậy" outside the trained region (spec 2026-12-13 §9.1). No decimals and no claim for manual play.

## Out of scope for this step

The UI, the background worker and any server change. This step ends with a chosen approach and evidence. Implementation is a separate plan if a candidate passes.
