# Battle advisor: independent direction brief

## Status and authorization

Approved scope: prepare an independent design handoff, not another prediction-model iteration. No new simulations, implementation agents, API calls, release, gate change, deployment, commit or push are authorized by this brief.

Requested advisor: GPT 6.3 (the user's requested name; previously called GPT Astra 6.3), subject to verification of its exact provider/model identifier and availability. Naming GPT 6.3 in a prompt does not select or switch the executing model. Do not silently substitute another model or claim this brief has been delivered. External delivery requires confirmation of the destination and permission to send the selected project material. No credentials, personal information, production records or full conversation transcript belong in the handoff.

## Mission

Find the most feasible way to help a player decide whether and how to change their team or tactics before battle. Challenge the existing formulation. A calibrated absolute win percentage is one possible solution, not the required destination.

Recommend one direction, a cheap falsifiable feasibility experiment, and a precise implementation handoff only if that experiment succeeds. Recommending no further predictive feature is acceptable.

## Read this without anchoring on the previous recommendation

First formulate the player's decision, information available at decision time, and viable solution families. Only then compare them with the historical experiments below. Do not treat the current author's preference for comparative tactical advice as a requirement or as an established winner.

In this repository: when graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, use `graphify section "<heading>"`.

## Product context

- React/Vite Pokemon battle application with a deterministic battle engine conditional on its inputs and seed, Auto commands, and a qualitative team-advice panel.
- The previous target was a team's probability of winning a randomly drawn encounter before a ticket fixes the opposing roster. This is not a probability conditional on an already-known exact roster.
- Simulated Auto outcomes do not establish a human player's win probability. Any proposed output must name its policy assumptions.
- Advice should be actionable and explainable. Existing qualitative advice may remain the final product if predictive additions cannot justify their cost.
- Do not require a runtime LLM by default. Consider deterministic analysis and local simulation first; justify any runtime service separately.

## Historical evidence: useful, not a design mandate

Source: `docs/superpowers/specs/2026-12-16-win-probability-v2-design.md`, especially lines 100-149 at commit `2e49457`.

Schema-3 TRAIN: 42 teams, 104 opponents, 3 encounter seeds per pair. TEST: 24 disjoint teams, 52 opponents, 8 seeds per pair. Candidate predictions used the first four TEST encounters; held-out outcomes used the last four.

| Candidate | AUC | Maximum calibration-bin gap, percentage points | Brier |
|---|---:|---:|---:|
| A: old linear approach | 0.814 | 9.5 | 0.1632 |
| B: encounter-matched linear | 0.824 | 11.7 | 0.1593 |
| E: quadratic plus opponent effect | 0.850 | 14.6 | 0.1519 |
| F: raw rate of four simulations | 0.857 | 13.0 | 0.1384 |
| G: E prior plus four simulations | 0.883 | 13.4 | 0.1296 |

All candidates failed the registered joint gate: AUC >= 0.75, maximum calibration gap <= 8 percentage points, Brier gain >= 15%. No percentage was released. Both historical TEST sets are spent for model selection; do not retune on them and call the result held out.

These results do not prove that prediction is impossible, that more data will fix it, or that a particular cause of miscalibration is established. Cross-schema comparisons used different populations and are not controlled comparisons.

## Evidence gaps and implementation risks to inspect

Separate observed defects, plausible explanations and untested hypotheses:

- TRAIN model selection used encounter-level scores while product outputs averaged encounters. Some hyperparameter selection was not fully nested.
- Prior-strength selection used two simulation outcomes per TRAIN rotation versus four on TEST.
- The simulator retries first-turn commands after opening effects can invalidate movement. The equivalent game-session defect remains unfixed. Check whether simulator/product differences invalidate any proposed experiment before generating data.
- Existing cached dataset files lack a configuration stamp. Resume-by-file-existence is not sufficient provenance for a new experiment.
- Exact causes of the calibration failures remain unestablished. Do not inherit causal claims about random seeds or bin noise without checking them.
- Existing statistics do not establish that tactical recommendations improve outcomes. Comparative advice needs its own validation, not just a renamed probability metric.

## Alternatives that must be considered

Consider at least these families, and add or reject alternatives with reasons:

1. Exact-opponent, explicitly Auto-conditional prediction after the opponent is known; identify whether product timing allows it without revealing hidden information.
2. Comparative tactical advice: evaluate a permitted team/item/tactic change against an unchanged baseline on matched encounter conditions. Shared seeds may reduce variance, but do not guarantee it or prove benefit. Account for selection bias from searching many changes.
3. Qualitative or coarse readiness assessment with explicit abstention when evidence is insufficient. Labels such as "favorable" still require validation if they imply outcome strength.
4. Keep existing qualitative advice and stop probability research.

Do not relabel a win percentage as a readiness score to bypass its quality requirements. Any new target needs distinct, justified acceptance criteria agreed before measurement; it does not retroactively pass the old gate.

## Required output: one bounded decision memo

Return a concise memo, with repository citations for inspected facts, containing:

1. The player decision being served and what information is genuinely available then.
2. Observed problems versus hypotheses; list missing evidence that could reverse the recommendation.
3. A comparison of viable directions: user value, correctness risks, compute/latency, data requirements and maintenance cost.
4. One recommendation and why the alternatives lose. State uncertainty; do not promise it is globally optimal.
5. One smallest falsifiable feasibility experiment: baseline, target population/policy, inputs, independent evaluation units, outcomes, uncertainty treatment, proposed numeric pass/fail thresholds and resource estimate. If a credible threshold or budget cannot yet be justified, identify the blocker rather than inventing precision.
6. A pre-experiment approval checkpoint for that budget and criteria. There is no approval to execute it yet.
7. A stopping rule: after one bounded experiment, pass -> implementation proposal; fail/inconclusive -> report and stop. No automatic tuning, extra sample generation or fresh-TEST loop.
8. If feasible, an implementation-ready contract: inputs/outputs, limitations and UI wording, owning files/components, regression tests and acceptance checks. Do not write implementation code at this stage.

## Resource and safety boundaries

- Windows system: 16 cores / 32 logical processors; preserve responsiveness while the player games.
- Future simulation proposals must retain default 12 workers, maximum 14, BelowNormal priority, affinity to logical processors 16-31, and native thread pools limited to one per worker. Affinity is not a guarantee of a fixed total CPU percentage.
- Propose a measured latency/compute budget; do not assume a large offline campaign or unlimited client simulation is acceptable.
- No production database changes, fabricated wins, irreversible team changes, hidden model substitution, reused TEST claims or automatic relaxation of quality gates.

## Delegation only after evidence

If the feasibility experiment is separately approved and passes, split implementation into narrowly scoped contracts: core computation, product integration/UI, and independent verification. Each receives the same approved target and acceptance criteria. Parallelize only independent work. Use one final integration review rather than repeated whole-repository reviews.

Current delivery state: brief prepared locally; no independent advisor has received or evaluated it yet.
