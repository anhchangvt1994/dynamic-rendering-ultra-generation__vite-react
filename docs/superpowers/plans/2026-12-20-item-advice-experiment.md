# Item advice pilot implementation plan

> Native execution as delegated by user; no new approval round or per-task agents.

**Goal:** Run the bounded protocol, report actual gates, do not release UI.
**Architecture:** Pure experiment core (legal teams, proposal, paired case evaluation, clustered summary) and a separate bounded worker-thread runner.
**Tech:** Node node:test, worker_threads, PowerShell process limits.
**Spec:** docs/superpowers/specs/2026-12-20-item-advice-experiment.md

## Global constraints

24 teams 1960001..1960024; 4 specified Gyms; 2 decision and 8 evaluation seeds; <=1920 battles/45min; <=12 workers; affinity 0xFFFF0000L/BelowNormal; no reused TEST/production/UI.

## Tasks and interfaces

1. Create scripts/pokemon-battle/item-pilot.mjs + item-pilot.test.mjs. Exports legalTeam(spec,learnsets), experimentSeed(team,gym,split,index), evaluateCase(input,play), summarize(rows). TDD: illegal moves excluded; one legal stock item; immutable team; decision/evaluation independence; selection cannot read evaluation; team-cluster averaging; reject incomplete/error output.
2. Create scripts/pokemon-battle/item-pilot-run.mjs. Preflight all teams/Gyms; worker pool case jobs; parent wall deadline; unique output directory; source/SQL/protocol hashes; JSONL + completed report. No resumption. Run 1 tiny smoke case using test fixture first, then frozen full run once.
3. Verify tests/types, graph update, execute constrained runner, wait notification, inspect final manifest/counts/gates. Durable result in spec, raw files in scratch. No commit/push unless asked.

## Review focus

- Evaluations never drive accept policy; identical rosterSeed across split.
- No unavailable TM/egg/tutor initial moves, duplicate move IDs or unsupported moves.
- No error silently scored as loss; timeout explicit draw score.
- Missing teams/cases or source drift invalidates full report.
- No post-outcome budget, candidate or gate tuning.

## Ledger

- Base c79ded2; native in-place on big-update, no worktree (delegated workflow maintained). Design and budget frozen before outcomes.
- Core tests: five behavioral RED failures against stub, GREEN after implementation; seed legality, immutable intervention, held-out independence, tie abstention and clustered summary covered. Full suite 2125/2125 PASS; TypeScript PASS.
- Preflight: four fixed Gym IDs exist; all 24 legal move rosters build; synthetic draw smoke exercises 20-battle case without consuming real outcomes.
- Frozen full run complete: 96 unique cases, 1920 battles, 0 timeout, approximately 429 seconds; source/SQL hashes stable; no resume/restart.
- Gates FAIL: gain +1.3672pts (<3), versus qualitative −0.3906pts with interval crossing zero, acceptance coverage 5.2083% (<25%). Latency p95 18.074s PASS. No release and no additional trial; durable results in spec.
- Limit: this tests equipping initially empty slots from one-each type-item stock, not arbitrary held-item replacement or natural player population. Full-strength AI, no Worker fallback measurement. No commit/push requested for this research yet.
