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

- BA logic review: complete; confirmed QC-02 and added BA-01/BA-02 below.
- QC behavior/regression review: complete; two findings below, not yet fixed.
- Designer usability/accessibility/aesthetics review: complete; five findings below, not yet fixed.

| ID | Priority / source | Finding and reproduction | Status / retest |
| --- | --- | --- | --- |
| QC-01 | P2 QC | Auto/speed local persistence waits for hydration/client/previous remote save (`auto/remember.mjs:39–44`). Close page during unresolved work may lose explicit taps. | Open; hold hydration/RPC pending, reload, check latest local choices |
| QC-02 | P2 QC/BA | Transfer confirmation names one donor but SQL chooses an unordered holder. | Fixed in follow-up migration/client: confirmed donor ID passed and checked atomically. Client regression RED→GREEN 7/7; SQL regression missing three-argument RPC RED→GREEN; two equipped copies preserve unconfirmed donor, stale donor fails. Older clients retain legacy no-donor behavior. |
| BA-01 | P2 BA | Quick Auto/speed controls do not update dialog-base autoConfig (`InfoCard.tsx:96–103`, `GameSheet.tsx:365–369`). Saving roles can restore old defaults. | Open; quick controls → roles → save on both surfaces |
| BA-02 | P2 BA | Offline fitter checks metrics but not independent team identities/minimum population (`advisor-fit.mjs:116–149`). Overlapping or inadequate test data could be accepted. | Open safeguard; reject overlap and insufficient teams/opponent coverage before model output. Model release remains blocked. |
| UX-01 | P1 Design | Nested Auto settings Escape can also close parent opponent card (`InfoCard.tsx:174–178`, `AutoSetupModal.tsx:141–149`). | Open; one Escape closes only topmost dialog, restores focus |
| UX-02 | P2 Design | White selected-control text on #22c55e is 2.28:1 contrast (`MapPage/styles.tsx:373–375`, `BattlePage/styles.tsx:5808–5810`). | Open; selected text must meet 4.5:1 |
| UX-03 | P2 Design | Held-item chip ~21px tall, too small near team slot (`HeldItemPicker.tsx:11–26`). | Open; measure and tap at 320/390px, aim44px touch target |
| UX-04 | P2 Design | Map speed buttons expose no pressed state or named speed subgroup (`InfoCard.tsx:213–216`). | Open; accessible name and exactly one pressed speed |
| UX-05 | P2 Design | Long donor nickname can overflow item row's 1fr auto columns (`HeldItemPicker.tsx:73–89,198–207`). Source-identified, not yet browser reproduced. | Open; 320px/unbroken nickname/200% zoom |

2026-12-13 follow-up: added repeatable `node scripts/pokemon-battle/held-db-check.mjs`. Fresh run passed rollback SQL checks and two-session equip conservation in a new schema-only isolated local database. Source database is unchanged. ITEM-HARNESS-01 is partially addressed (database harness only; browser harness pending).

## Retest policy

After feature implementation, revisit every open finding, reproduce it, add an appropriate regression test, fix it, and record the verification result here. Important correctness/security findings take precedence over shipping. Do not mark pending reviews or unexecuted tests as passed. No production data mutation without authorization.
