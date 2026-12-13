# Item and Auto follow-up review log

Updated: 2026-12-13. This file tracks business-rule, QC and design reviews requested by the user. Findings are not considered fixed until their reproduction is re-tested. No deployment is implied by a commit or push.

## Release status

Held-item implementation and Auto defaults are implemented. Advisor scaffolding is experimental: the frozen linear model failed the independent calibration gate (9.26 percentage points vs maximum 8). No release probability model, prediction UI or background calibration is enabled. Do not lower the gate or silently label a qualitative score as a win probability.

## Verification evidence

- Held-item unit/static tests: 36/36 pass.
- TypeScript noEmit: pass.
- Local migration plus SQL tests inside one rollback transaction: pass. Covers equip, move, unequip, replace, errors, tier distribution, quarter-scale drops, authenticated RPC access, foreign stock isolation, denied direct grants and reward replay.
- Two overlapping authenticated equip transactions in a schema-only isolated local database preserve exactly one copy. This check currently lives in session scratch, not a reusable repository harness.
- Actual item component with explicitly labeled sample data at 390x844: viewed; Tab/Shift+Tab focus wrap and Escape focus return reproduced as failures, fixed, then re-tested successfully.
- Full source suite: 1964/1968 pass. Open failures: `the engine never reads randomness or the clock directly`; `every event type the engine emits is either handled or deliberately ignored`; `nothing imports pixelfx any more` (Unix command under Windows); `webLock: without navigator.locks (insecure context) it still serializes in this tab` (Node26 LockManager assumption).

## Open verification work

| ID | Area | Issue / next check | Status | Closure evidence |
| --- | --- | --- | --- | --- |
| ITEM-E2E-01 | QC | Local authenticated full-app flow: reward/stock → equip → reload → battle load → unequip | Pending | — |
| ITEM-DEVICE-01 | Design/QC | Actual phone touch, scroll and dialog usability (browser viewport alone is insufficient) | Pending | — |
| ITEM-HARNESS-01 | QC | Preserve repeatable concurrency/browser checks in repository | Pending | — |
| SUITE-01 | QC | Resolve or explicitly isolate the four named full-source failures without masking regressions | Open | — |

## Background reviews

- BA logic review: running; findings pending.
- QC behavior/regression review: running; findings pending.
- Designer usability/accessibility/aesthetics review: running; findings pending.

## Retest policy

After feature implementation, revisit every open finding, reproduce it, add an appropriate regression test, fix it, and record the verification result here. Important correctness/security findings take precedence over shipping. Do not mark pending reviews or unexecuted tests as passed. No production data mutation without authorization.
