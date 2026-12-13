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
| ITEM-E2E-01 | QC | Local authenticated full-app flow: reward/stock → equip → reload → battle load → unequip | Partial pass | Actual seeded local account: bag Leftovers×1 → equip via TeamManager → save team → reload → chip persists → loadPlayerTeam combatant item=leftovers → unequip UI → bag×1. Stock was seeded, not earned via a played battle. Two actual Auto battles (Brock, wild Caterpie) completed as losses and showed loss EXP; Brock ticket persisted lost/1turn/+1EXP. No manufactured win or forced item drop. Actual ResultCard with labeled synthetic held rewards rendered Life Orb×1/Leftovers×2 at320px without overflow. Naturally earned held drop and full winning reward chain remain pending. |
| ITEM-DEVICE-01 | Design/QC | Actual phone touch, scroll and dialog usability (browser viewport alone is insufficient) | Pending | — |
| ITEM-HARNESS-01 | QC | Preserve repeatable concurrency/browser checks in repository | Partial pass | held-db-check.mjs runs isolated SQL/concurrency checks; held-browser-check.mjs runs read-only local authenticated stock/team parity, visible touch-target and picker-overflow checks. Browser smoke passed with1 team member/1 stock kind. Added checkHeldDialog(): opens picker, verifies layout/stock-team parity, dispatches Escape, asserts parent team manager remains and focus returns; passed on actual local account. Equip/reload click-flow automation still pending. |
| SUITE-01 | QC | Resolve four named full-source failures without masking regressions | Fixed | Two Windows file URLs now use fileURLToPath; removed Unix grep dependency with equivalent Node recursive scan; fallback-lock test explicitly simulates absent navigator.locks and verifies serialization. Full src 1971/1971 PASS. |

## Background reviews

- BA logic review: complete; confirmed QC-02 and added BA-01/BA-02 below.
- QC behavior/regression review: complete; two findings below, not yet fixed.
- Designer usability/accessibility/aesthetics review: complete; five findings below, not yet fixed.

| ID | Priority / source | Finding and reproduction | Status / retest |
| --- | --- | --- | --- |
| QC-01 | P2 QC | Auto/speed local persistence waits for hydration/client/previous remote save. | Fixed: synchronous cache writes on explicit taps; serialized remote saves cannot overwrite newest cache. Deferred hydration/RPC regression RED→GREEN, 13/13 remember tests pass. |
| QC-02 | P2 QC/BA | Transfer confirmation names one donor but SQL chooses an unordered holder. | Fixed in follow-up migration/client: confirmed donor ID passed and checked atomically. Client regression RED→GREEN 7/7; SQL regression missing three-argument RPC RED→GREEN; two equipped copies preserve unconfirmed donor, stale donor fails. Older clients retain legacy no-donor behavior. |
| BA-01 | P2 BA | Quick Auto/speed controls do not update map dialog-base autoConfig. | Fixed map modal uses displayed enabled/speed, matching existing GameSheet behavior. Actual map component RED: displayed off, modal on; GREEN: modal off/×4 matches controls. GameSheet already overlays these values, so original review claim for that surface was not confirmed. |
| BA-02 | P2 BA | Offline fitter accepts overlapping or inadequate test populations. | Fixed guard: reject train/test team overlap, missing identities, duplicate team/opponent observations, malformed features/outcomes, fewer than24 heldout teams or52 opponents/team. Regression RED→GREEN, fitter8/8 pass. This does not prove independence of manually relabeled rosters; model release remains blocked. |
| UX-01 | P1 Design | Nested Auto settings Escape can also close parent opponent card. | Fixed modal consumes Escape. Actual map/modal component RED: parent close callback fired; GREEN: modal closes, parent callback does not fire. |
| QC-04 | P1 runtime | Escape in the item picker closes its parent TeamManager too (only discovered in actual nested account UI). | Browser RED: both dialogs closed. Fixed capture-phase document Escape consumption; GREEN actual parent stays open/focus returns and reusable checkHeldDialog passes. |
| QC-03 | P1 runtime | Opening Auto roles while team is empty/loading crashes selectOpeningFormation in 1v1 mode. | Fixed count bounded by living roster length. Empty/fainted roster regression RED→GREEN; browser role modal now opens with empty team. |
| UX-02 | P2 Design | White selected-control text on #22c55e is 2.28:1 contrast. | Fixed dark #14251b selected text, calculated contrast7.03:1 on both surfaces. |
| UX-03 | P2 Design | Held-item chip too small near team slot. | Browser RED height22.6px; fixed min-height44px, GREEN measured44px; actual team-manager item tap succeeded at320px. Actual phone pending. |
| UX-04 | P2 Design | Map speeds lack accessible selected state/group name. | Fixed named group and labels/aria-pressed. Actual component after clicking×2 exposes exactly one pressed speed×2. |
| UX-05 | P2 Design | Long donor nickname overflows item rows. | Browser RED clientWidth358/scrollWidth1363; fixed bounded grid tracks and anywhere wrapping, GREEN358/358 at390px and278/278 at320px with120 unbroken characters. CSS zoom2 at320px inspected via screenshots (not native browser zoom): initial equal columns broke Leftovers across three lines. Switched to stacked item/owner columns; screenshot now shows full Leftovers on one line, dialog bounds32..288 inside320px and no horizontal overflow. Native browser zoom and real-device testing remain pending. |

2026-12-13 follow-up: added repeatable `node scripts/pokemon-battle/held-db-check.mjs`. Fresh run passed rollback SQL checks and two-session equip conservation in a new schema-only isolated local database. Source database is unchanged. ITEM-HARNESS-01 is partially addressed (database harness only; browser harness pending).

## Retest policy

After feature implementation, revisit every open finding, reproduce it, add an appropriate regression test, fix it, and record the verification result here. Important correctness/security findings take precedence over shipping. Do not mark pending reviews or unexecuted tests as passed. No production data mutation without authorization.
