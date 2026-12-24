# Win probability feasibility implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Native execution selected by the owner.

**Goal:** Produce a defensible bounded feasibility decision before any probability UI release.

**Architecture:** Audit the existing evaluator and shared session sampler, quantify direct Monte Carlo sampling cost, then run a throughput-only pilot. A final experiment protocol is a required output of preparation, not an undocumented choice during evaluation.

**Tech Stack:** Node ESM, node:test, worker_threads, existing session simulator, Windows PowerShell.

**Spec:** docs/superpowers/specs/2026-12-21-win-probability-feasibility-design.md

## Global Constraints

- Gate A at most 32 elapsed working hours; no guaranteed successful predictor.
- AUC >= 0.75, maximum calibration-bin gap <= 0.08, Brier gain >= 0.15 unchanged.
- No historical TEST reuse for selection; no production deploy or probability UI integration in Gate A.
- Native execution in current feature branch, no new worktree; owner delegated technical decisions.
- 12 workers default, maximum 14, BelowNormal, affinity 0xFFFF0000L, native pools one thread per worker.
- No automatic new experiment following fail/inconclusive.

## Review Focus

- Pre-ticket roster sampling must not accidentally freeze all future opponents to one roster.
- Timeout/draw/error must not silently become a binary win/loss label.
- Monte Carlo error bounds do not establish historical calibration-bin gate success.
- Protocol/source mismatch and partial output must prevent success claims.
- Worker scheduling and affinity must not be presented as guaranteed CPU-percentage control.

## Task 1: Audit target, metrics and runtime contract

**Files:**
- Create: docs/release/2026-12-21-win-probability-feasibility.md
- Read: scripts/pokemon-battle/advisor-fit.mjs, advisor-stats.mjs, src/pages/BattlePage/encounter.mjs, advisor/sessionSimulate.mjs and their graph-located dependencies.

**Interfaces:** Consumes historical metric implementation and current session API. Produces a source-cited decision on sampling/outcomes and a declared UI latency budget for this experiment.

- [ ] Locate evaluator and encounter dependencies with graphify.
- [ ] Trace rosterSeed versus battle seed, draw/timeout semantics, and metric binning/base-rate definitions.
- [ ] Record what is established versus hypothetical; identify and resolve protocol blockers without changing the product target or quality gate.

Verification: every behavioral claim has a source location; no quality results inferred from old populations.

## Task 2: Tested sampling-budget calculator

**Files:**
- Create: scripts/pokemon-battle/probability-budget.mjs
- Create: scripts/pokemon-battle/probability-budget.test.mjs

**Interfaces:** `samplingBudget({ epsilon, alpha, cases, secondsPerBattle, workers })` returns `{ perCase, battles, idealSeconds }`. Inputs epsilon/alpha in (0,1), positive integer cases/workers, positive finite secondsPerBattle. `perCase = ceil(log(2/alpha)/(2*epsilon^2))` (Hoeffding, independent Bernoulli draws for one fixed case); `battles = cases*perCase`; idealSeconds is a lower-bound planning approximation, not a measured deadline. Family-wise bounds require explicit alpha allocation by the caller.

- [ ] Write tests: epsilon=.08, alpha=.05 -> perCase=289; cases=1248 -> battles=360672; workers=12 and secondsPerBattle=1 -> idealSeconds=30056. Reject zero, NaN, fractional worker/case counts. Smaller epsilon must increase perCase.
- [ ] Run test with a deliberately wrong implementation and observe behavioral assertion failure.
- [ ] Implement the formula and validation; attach explicit limitations in documentation.
- [ ] Run focused tests and repository tests; log results.

## Task 3: Throughput pilot and final protocol decision

**Files:**
- Create: scripts/pokemon-battle/probability-throughput.mjs and probability-throughput.test.mjs (after Task 1 pins the correct sampler).
- Update: docs/release/2026-12-21-win-probability-feasibility.md
- Create if feasible: docs/superpowers/specs/2026-12-21-win-probability-final-protocol.md

**Interfaces:** Pilot consumes legal player fixtures and current session simulator; emits measured total wall time, per-battle distribution, memory, policy/source provenance and invalid-outcome counts. Pilot outcomes are excluded from quality claims and final selection. Final protocol must list exact fresh IDs, seed domains, population, candidate/sample count, compute limit, scoring and stop rules before any final outcomes exist.

- [ ] Register pilot population and resource ceiling after source audit, before running it.
- [ ] TDD sampler invariants: roster and outcome seed domains separate; no input mutation; blocked/timeout/error are visible; no fixed-roster substitution for pre-ticket target.
- [ ] Run bounded throughput pilot, respecting CPU/RAM constraints.
- [ ] Re-estimate computation using measured throughput; record variance and limits of extrapolation.
- [ ] If remaining budget/runtime cannot support a credible final experiment, report infeasible/inconclusive and stop. Otherwise freeze final protocol before final run.

Task 3's final experiment is deliberately a gated follow-on: do not invent a precise final-run sample count before measurement. The plan must be amended with exact test/run steps before implementing that run; no silent scope expansion.

## Task 4: Frozen final experiment

**Files:** Create scripts/pokemon-battle/probability-final.mjs, probability-final.test.mjs, probability-final-run.mjs. Registered spec: docs/superpowers/specs/2026-12-21-win-probability-final-protocol.md.

**Interfaces:** finalJobs() enumerates3328baseline/test cases; finalArgs(job,team,part,index) derives independent roster/battle seed domains. evaluateFinal(rows,{bootstrapReps=1000}) validates complete populations/binary arrays before scoring and returns historical metrics,bins,team-cluster intervals and joint pass.

- [ ] Tests first:64064battle budget,disjoint seeds,duplicate/incomplete rejection,perfect/inverted synthetic evaluator outcomes,timeout rejection.
- [ ] Implement fixed32prediction/16outcome candidate and40baseline/24test teams across52gyms.
- [ ] Verify focused suite; node --check runner; full regression suite before completion claim.
- [ ] Freeze source/protocol hashes before dispatch. Launch max8h,12workers BelowNormal affinity16–31; unique output directory.
- [ ] On notification inspect manifest/report; fail/inconclusive stops research, pass still requires runtime/product validation. No tuning on results.

## Self-review

This is the approved preparation portion of Gate A, not a claim that all research steps are already known. Runtime acceptance and final statistical design are unresolved until Task 1–3 measurements; integration is excluded. Review Focus items belong to audit, sampling tests and pilot provenance respectively. Commit/push only when explicitly authorized for the new changes.
