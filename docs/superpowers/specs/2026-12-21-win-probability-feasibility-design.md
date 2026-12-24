# Win probability feasibility — bounded restart

Approved by the owner on 2026-12-21 after the BA/developer estimate: Gate A budget at most 32 elapsed working hours; approximately 43 hours total planning budget including conditional integration, not a guarantee of successful research. Native execution on jupiter/241026_big-update. No production deployment is authorized. This supersedes the earlier decision to stop predictor research, not production release safeguards.

## Product contract

Estimate pre-ticket win probability for the current roster against the game's random encounter distribution, with player Auto and the full opponent AI policy. Do not describe this as a manual player's probability or a probability against one already-fixed opponent roster. Name the policy version and input configuration. The current shared session simulator is the behavioral authority; historical simulator datasets are not automatically interchangeable.

Gate unchanged: AUC >= 0.75, maximum calibration-bin gap <= 0.08, Brier gain >= 0.15, jointly on a fresh frozen evaluation set. Preserve the historical metric definitions and report team-clustered uncertainty. A timed-out battle is not silently labelled a loss or half-win. Invalid simulations invalidate the affected experiment unless a handling rule was registered before outcomes.

## Approaches

1. Retune previous logistic/recalibration candidates: rejected as the default. Historical TESTs are spent, and the causal explanation for calibration failures remains unresolved.
2. Direct Monte Carlo using the shared session policy: investigate first as a transparent baseline, not an assumed releasable solution. More repetitions reduce Monte Carlo error but increase latency; neither calibration nor product feasibility follows from repetition count alone.
3. A surrogate/offline predictor: defer unless the diagnostic stage establishes a falsifiable reason to choose it. No automatic second candidate or model search after failure.

Technical choice: inspect metric/sampling adequacy and benchmark the current policy before fixing the one candidate's sampling budget. This is protocol preparation, not permission to choose a candidate after looking at final outcomes.

## Stage A0: measurement before experiment

- Reconcile existing metric definitions, sampling units, outcome handling and pre-ticket roster distribution with current engine code.
- Compute a conservative bound on direct Monte Carlo sampling error at proposed sample counts. This is not a guarantee on the historical calibration-bin metric or a replacement for its gate.
- Benchmark a predeclared, disjoint throughput-only pilot; record runtime and memory without using its outcomes to claim quality.
- Register the final candidate, team/encounter population, prediction/evaluation seed domains, evaluation repetitions, compute ceiling and product latency requirement before generating final outcomes.
- If those constraints cannot fit the remaining budget, record infeasibility and stop; do not launch an oversized run just because a runner exists.

## Execution and provenance

12 workers by default, maximum 14; Windows BelowNormal priority and affinity logical processors 16–31 (0xFFFF0000L); native library pools one thread per worker. No claim that affinity guarantees a CPU percentage. Stop on critical memory termination; do not restart without owner approval.

Separate immutable manifests for protocol, relevant source, policy version, seed snapshot and team specification. No resume by filename existence. No reused historical TEST for model selection or success claims. No dependency on a runtime LLM or remote service. No owner/account details sent externally.

## Stop and integration

Gate A ends with pass, fail or inconclusive. A failure does not authorize a new tuning/data-generation cycle. An incomplete run is not a quality pass. Product integration is conditional on scientific gates AND a feasible runtime/input contract; scientific pass alone is insufficient. No percentages are wired into the UI during Gate A.

The earlier 43-hour estimate is a planning allowance, not an observed duration or statistical confidence interval. Log active work and compute time separately; do not count gaps between user sessions as active work.
