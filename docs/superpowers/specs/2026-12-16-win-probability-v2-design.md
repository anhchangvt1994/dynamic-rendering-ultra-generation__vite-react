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

## Result of the single TEST scoring (2026-12-18)

Frozen before scoring: tool/code hashes and a hash of all data files were recorded outside git. TRAIN 42 teams (4368 pairs, base rate 36.4%), TEST 24 disjoint teams (1248 pairs, 4992 held-out outcomes). Gate unchanged.

| Candidate | AUC | Gap (pts) | Brier gain | Brier | Gate | Gap noise p90 | Gap 95% CI | Brier 95% CI |
|---|---|---|---|---|---|---|---|---|
| A | 0.754 | 22.1 | 9.4% | 0.1927 | fail | 4.8 | 18.0-36.0 | 0.1766-0.2121 |
| B | 0.769 | 16.8 | 17.1% | 0.1763 | fail | 5.5 | 12.6-25.9 | 0.1628-0.1904 |
| C | 0.771 | 15.8 | 17.4% | 0.1756 | fail | 6.0 | 9.9-23.8 | 0.1622-0.1892 |
| D-iso(B) | 0.769 | 19.8 | 17.4% | 0.1755 | fail | 8.9 | 9.2-36.1 | 0.1624-0.1895 |
| D-platt(B) | 0.769 | 16.6 | 17.4% | 0.1755 | fail | 6.0 | 11.9-26.8 | 0.1624-0.1890 |
| D-iso(C) | 0.771 | 16.6 | 17.7% | 0.1749 | fail | 5.2 | 9.4-22.8 | 0.1620-0.1885 |
| D-platt(C) | 0.771 | 16.8 | 17.8% | 0.1747 | fail | 6.9 | 12.3-21.9 | 0.1617-0.1879 |
| E | 0.813 | 13.1 | 25.1% | 0.1593 | fail | 5.7 | 9.6-25.0 | 0.1476-0.1704 |
| F(n=4) | 0.794 | 20.8 | 21.4% | 0.1670 | fail | 3.6 | 16.3-29.2 | 0.1538-0.1808 |
| G(n=4,E) | 0.830 | 13.3 | 29.7% | 0.1496 | fail | 5.7 | 7.6-22.6 | 0.1394-0.1607 |
decision: NO WINNER - no candidate passes the quality gate: release no win probability

**Outcome: no candidate passes. No win probability is released.** AUC and Brier gain pass for E, G (opponent effect) but the calibration gap is 13 to 22 points against the 8-point gate and a noise floor near 6 points, so the miscalibration is real, not sampling noise. Do not relax the gate.

This TEST is now spent for selection. Any new candidate needs fresh teams. Unverified hypothesis for the gap (not tested): features come from the first seed encounter while the target is the win rate over seeds whose opponent rosters can differ, so the stated target and the features do not describe the same battle. Known TRAIN-side limitations from review: second-stage calibration is cross-fitted but not nested; generator output files carry no config stamp.

## Schema 3: new design, registered before any new TEST is scored (2026-12-19)

The schema-2 TEST above is spent. This section fixes the next attempt on fresh teams, written before the new TEST outcomes were looked at.

### What was learned from TRAIN schema 2 (descriptive, no new TEST involved)

- The opponent roster and therefore the 8 features depend on the battle seed (624/624 sampled pairs changed roster or features across 8 encounter seeds). Schema 2 took the features of seed 1 only, while the target averaged outcomes over seeds 1-3.
- Win rate by seed index on TRAIN schema 2 was 42.1 / 35.4 / 31.8% on the same pairs. Seeds there were the arithmetic list `k*7919+11`. A pilot with well-mixed seeds (6 teams, 3 seeds) gave 30.6 / 30.0 / 31.9% (about 1.9 points of independent sampling error, correlation not counted): no visible drift, which does not prove the bias is gone.
- A plausible cause (early random draws of consecutive small seeds are correlated) was NOT traced in the RNG code and is not claimed. Training on matched rows (a seed's own features with that seed's own outcome) did NOT fix schema 2 by itself: matched-row-only fits were worse than mismatched ones in a TRAIN diagnostic. So the earlier "features and target describe different battles" story is at most part of the picture.

### Ruling: the target is the random-encounter win probability

A fixed-roster experiment (re-play the same roster many times) was proposed and NOT run. The product asks for a win percentage before a ticket (and therefore the exact roster) exists, so the target is the probability of winning the encounter as it will be drawn, averaged over its roster variation. Every candidate returns ONE number per (team, opponent) pair. It is not the probability against the roster currently shown. Cost if wrong: a roster-conditional number would need a different experiment.

### Data

- Seeds are `mixedSeed(teamSeed, gymId, k)` (hash), so no arithmetic list. Every seed has its OWN encounter and features (`featuresBySeed[k]`).
- TRAIN: teams 950000-950041, all 104 opponents, 3 seeds (4368 pairs, 13104 battles). TEST: teams 960000-960023, even 52 opponents, 8 seeds (1248 pairs, 9984 battles). Pilot teams 940000-940005 were only a code check.
- Structure checked before any scoring: counts, exact opponent sets per team, binary outcomes, finite features, 100% of pairs with different features across seeds.
- A rare first-turn defect was found while generating TEST: opening effects (weather, abilities) land inside the first step, after the commands are chosen, and can make a chosen 2-cell path illegal (`bad_command`). The simulator now replans that turn on the opened state; no other battle changes (a regenerated TRAIN team is byte-identical). The same defect exists in the game session and is NOT fixed here.

### Candidates (same letters, same gate)

A: the old model (linear, ridge 1, features of ONE encounter per pair). B/C: linear / quadratic fitted on matched rows (encounter features, that encounter's outcome). The pair prediction of B-E is the MEAN of the per-encounter predictions over TEST feature seeds 0-3. D: isotonic / Platt on B or C. E: C plus a per-opponent effect. F: raw rate of 4 client simulations (outcome seeds 0-3). G: posterior mean `(prior * k + wins) / (k + n)` with those 4 outcomes, as defined for G above: the prior is the best of B-E by TRAIN cross-validated (nested for D and E) Brier, chosen on TRAIN before TEST and named in the result as `G(n=4,<id>)`; k is chosen on TRAIN. Held-out outcomes are seeds 4-7. All ridge, stage and k choices use TRAIN only.

### Fixes made before the new TEST (found in review of schema 2)

Isotonic ties pooled before PAV; opponent-effect fit by damped Newton; second stages are now NESTED (stage fitted on inner out-of-fold scores of the other folds only; test: a team's labels never change its own out-of-fold prediction); k is chosen with the prior built only from the encounters whose outcomes are shown. Known remaining limits: the choice among B/C/D/E uses a TRAIN cross-validated Brier (ridge selection is not nested); outputs carry no config stamp; the target is a random-encounter average; rankings and wins are client-reported.

### Decision rule (implemented in `decide`, binding)

Gate unchanged (AUC >= 0.75, calibration gap <= 8 points, Brier gain >= 15%). Lowest TEST Brier among gate passers. A client candidate replaces the best offline one only if the lower end of the 95% team-bootstrap interval of the paired Brier difference is above zero (stricter than the half-width wording in the rule above). If none passes, no percentage ships and the gate is not changed. TEST schema 3 is scored once; afterwards it is spent.

### Result of the single schema-3 TEST scoring (2026-12-19)

Frozen before scoring (hashes recorded outside git): the code listed above, this document, and the data (TRAIN 42 teams / 4368 pairs / 13104 battles, base rate 31.6%; TEST 24 disjoint teams / 1248 pairs / 4992 held-out outcomes). Gate unchanged.

| Candidate | AUC | Gap (pts) | Brier gain | Brier | Gate | Gap noise p90 | Gap 95% CI | Brier 95% CI |
|---|---|---|---|---|---|---|---|---|
| A | 0.814 | 9.5 | 26.7% | 0.1632 | fail | 7.1 | 5.2-17.0 | 0.1502-0.1742 |
| B | 0.824 | 11.7 | 28.4% | 0.1593 | fail | 7.5 | 6.4-17.8 | 0.1471-0.1693 |
| C | 0.794 | 14.1 | 22.8% | 0.1719 | fail | 10.4 | 10.6-21.8 | 0.1550-0.1883 |
| D-iso(B) | 0.824 | 21.3 | 27.5% | 0.1613 | fail | 6.4 | 17.9-24.3 | 0.1494-0.1717 |
| D-platt(B) | 0.824 | 16.8 | 27.9% | 0.1604 | fail | 5.6 | 11.7-20.3 | 0.1478-0.1706 |
| D-iso(C) | 0.794 | 10.3 | 22.4% | 0.1728 | fail | 4.8 | 6.1-20.4 | 0.1556-0.1894 |
| D-platt(C) | 0.794 | 11.0 | 22.6% | 0.1723 | fail | 7.3 | 6.6-20.6 | 0.1551-0.1890 |
| E | 0.850 | 14.6 | 31.8% | 0.1519 | fail | 8.2 | 8.9-25.7 | 0.1328-0.1718 |
| F(n=4) | 0.857 | 13.0 | 37.8% | 0.1384 | fail | 3.6 | 9.2-18.7 | 0.1252-0.1497 |
| G(n=4,E) | 0.883 | 13.4 | 41.8% | 0.1296 | fail | 5.7 | 8.4-20.1 | 0.1180-0.1399 |
decision: NO WINNER - no candidate passes the quality gate: release no win probability

**Outcome: no candidate passes. No win probability is released and the gate is not changed.** Every candidate clears the AUC and Brier-gain thresholds; every one fails the calibration gap (9.5 to 21.3 points against 8).

What the data supports (descriptive; TEST is now spent for selection):
- Discrimination and Brier improved a lot against schema 2 for the same kind of model (the old approach A went from AUC 0.754 / gap 22.1 to AUC 0.814 / gap 9.5). That is consistent with the seed and per-encounter-feature changes helping, but this is two different TRAIN/TEST populations, not a controlled comparison.
- The ranking by Brier is G(n=4,E) < F(n=4) < E < B < A. Four client simulations (F) beat every offline model on Brier, and shrinking E toward them (G) is better still, paired with the caveat that G also fails the gate.
- The gap metric is the largest deviation of any 10% bin, so a noisy predictor is penalised by construction: even F, the raw rate of 4 simulations, has a 13.0-point gap against a 3.6-point noise floor for a perfectly calibrated one. The cause of the gap for the offline models is not established (candidates: pair-level heterogeneity, the random-encounter target, a TRAIN/TEST base-rate shift). None of these was tested here.
- The selection among B/C/D/E used a TRAIN-only cross-validated Brier; E was chosen as the prior. B (linear) beat C (quadratic) on TEST while C won on TRAIN, a sign that the TRAIN selection is optimistic.

Consequence for the product: the qualitative team panel stays; no percentage is shown. A further attempt would need fresh teams and a pre-registered change (for example judging the gap on the pair level or with a calibration-aware gate), decided by the owner of the gate, not tuned on this TEST.
