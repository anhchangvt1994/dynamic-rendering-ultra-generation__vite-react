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
| ITEM-E2E-01 | QC | Local authenticated full-app flow: reward/stock → equip → reload → battle load → unequip | Partial pass | Actual seeded local account: bag Leftovers×1 → equip via TeamManager → save team → reload → chip persists → loadPlayerTeam combatant item=leftovers → unequip UI → bag×1. Stock was seeded, not earned via a played battle. Two actual Auto battles (Brock, wild Caterpie) completed as losses and showed loss EXP; Brock ticket persisted lost/1turn/+1EXP. No manufactured win or forced item drop. Actual ResultCard with labeled synthetic held rewards rendered Life Orb×1/Leftovers×2 at320px without overflow. Naturally earned held drop and full winning UI reward chain remain pending. Additional rollback SQL integration now submits distinct synthetic winning NPC tickets through actual battle_finish until a seeded natural RNG held payout occurs (max300); verifies bag total increases exactly1, returned held quantity1, replay identical and no further bag change. Passed in isolated DB. This is a server fixture, not an engine-played victory. |
| ITEM-DEVICE-01 | Design/QC | Actual phone touch, scroll and dialog usability (browser viewport alone is insufficient) | Pending | — |
| ITEM-HARNESS-01 | QC | Preserve repeatable concurrency/browser checks in repository | Partial pass | held-db-check.mjs runs isolated SQL/concurrency checks; held-browser-check.mjs runs read-only local authenticated stock/team parity, visible touch-target and picker-overflow checks. Browser smoke passed with1 team member/1 stock kind. Added checkHeldDialog(): opens picker, verifies layout/stock-team parity, dispatches Escape, asserts parent team manager remains and focus returns; passed on actual local account. Added opt-in checkHeldEquipFlow('equip'/'verify'/'unequip'), limited to localhost Supabase and documented seeded test account. Ran actual UI equip (stock1→0), full navigation reload then persisted combatant verification, actual UI unequip (stock0→1): all pass. No grants/team edits/result manipulation in this helper. |
| SUITE-01 | QC | Resolve four named full-source failures without masking regressions | Fixed | Two Windows file URLs now use fileURLToPath; removed Unix grep dependency with equivalent Node recursive scan; fallback-lock test explicitly simulates absent navigator.locks and verifies serialization. Full src 1971/1971 PASS. |

## Background reviews

- BA logic review: complete; confirmed QC-02 and added BA-01/BA-02 below.
- QC behavior/regression review: complete; fixes/retest evidence recorded per finding below.
- Designer usability/accessibility/aesthetics review: complete; fixes/retest evidence recorded per finding below.

## 2026-12-14 — Team insights ("Phân tích đội"), qualitative panel

Spec `docs/superpowers/specs/2026-12-14-team-insights-design.md`, plan `docs/superpowers/plans/2026-12-14-team-insights.md` (approved by the user). No win percentage anywhere; the panel states it is a type/role analysis, not a prediction.

Built (TDD, tests written first and seen failing): `insights/analyze.mjs` (11 tests), `insights/suggest.mjs` (11), `insights/copy.mjs` (4), `setRoster` in `trainer/teams.mjs` (3 new), panel `trainer/TeamInsights.tsx`, wired into `TeamManager.tsx`, browser check `scripts/pokemon-battle/insights-browser-check.mjs`.

Verified: full `src` 2000/2000, `tsc --noEmit` clean, no console errors. On the local account at 320 and 390 px: collapsed by default, 44 px targets, 18+18 diagram cells with symbol and name, no overflow inside the panel; role suggestion apply → the roles editor select changed tank→ranged, undo → tank. Item suggestion (a seeded Magnet, removed afterwards) applied through the real RPC (Pikachu held `magnet`, bag Magnet 1→0) and undone (bag back to 1, held null), using the real individuals of the test account inside a labelled in-page sample team because the account has no other eligible Pokémon. Add-to-team apply/undo was verified at the panel boundary (correct `team` actions emitted); the TeamManager roster change itself is covered by the `setRoster` tests, not by a click-through with a second eligible Pokémon.

Findings and rulings while building:
- `uncovered` counts only types whose best hit is resisted/immune (otherwise every team reads as a problem). Exposure score gives a 4× weakness 2 points and an immunity −2.
- Bug found by test: `suggest` read `member.types` directly while `analyze` derived types from the species; real team members carry no `types`. Fixed with one shared `typesOf`.
- Product choice found in the UI: a one-member team was told to take a front-line role "because it is the sturdiest"; missing-front/carry role suggestions now need at least two members (regression test).
- Pre-existing layout bug found: at 320 px the team manager's single grid column grew to 314 px (the roles editor alone, even without the new panel), pushing content past the screen. Fixed with `grid-template-columns: minmax(0, 1fr)` on `.tm` (MiniGamePage/styles.tsx). A smaller 4 px spill from the team-deck row (`.tm-deck`) remains and was not changed.
- Ruling: diagram cells are list items with accessible names, not 36 tab stops. Cost if wrong: screen-reader users read them by list navigation, keyboard users cannot focus individual cells.
- Independent review (fresh reviewer, read-only) found: (important) Hoàn tác after switching to another team applied the first team's roster to the second team — reproduced with the real `suggest`/`setRoster`, then in the real component (undo still shown after the team changed: RED). Fixed with a `scope` prop (the team slot) that drops the pending undo when the team changes; component check GREEN (undo present before, gone after). (nit) the "exposed" sentence claimed several members share the weakness although one 4× weakness qualifies: reworded, regression test RED→GREEN. (test gap) one stock copy offered to one wearer only: test added (it already passed). Still not covered by an automated test: the TeamManager `insightUndo` handler itself (it needs a React test harness this repo does not have); its restore-only-if-unchanged guard was reasoned and exercised only through the add/undo action path.
- Not done: move suggestions (v1 non-goal), phone and native-zoom checks, click-through of an add/swap with a real second eligible Pokémon.

2026-12-14 local verification after the dev server was stopped by memory pressure and restarted on request (free memory12.8/32GB): the local test Mewtwo was given200000 bonus_exp directly in the LOCAL database only (test fixture; level70) with Leftovers equipped via the UI. Actual engine-played Auto results: wild Caterpie = natural WIN; result card showed EXP/TP/EV growth, two bag items and an amber shard; server stored status won with held reward {} (the5% held roll did not hit; held stock unchanged). Brock and Falkner gym tickets = LOSSES (Brock in2 turns); one solo Mewtwo is fragile against scaled gym teams. This is a balance/test-roster observation, not an item defect. The natural-win UI path is therefore verified; a naturally rolled held drop on the UI is still NOT observed and will not be forced. Leftovers was unequipped afterwards (stock back to1).

Roster attempt: to try a gym win with a six-member team, five temporary LOCAL growth rows (200000 bonus_exp) were inserted for the other test Pokémon. The team manager then reported "Cần thân thiết" (affection/care gate, separate from level) for all five, so a six-member roster cannot be built without fabricating care data. That route was abandoned and the five rows were deleted (only the solo level-70 Mewtwo fixture remains). A natural gym win with a held drop on the UI therefore stays unverified; the server-side win→held-drop→replay path is covered by the SQL integration test.

Earlier manual verification: native browser zoom shortcut Control++ produced no change in innerWidth/devicePixelRatio/CSS zoom in the automation-controlled browser, so native zoom remains unverified (CSS zoom2 evidence is separate). A third engine-played local battle used three manually selected Swift attacks against wild Caterpie; it ended in a loss and awarded1EXP (Mewtwo level3→4). No forced victory or drop. Stop repeating low-level battles merely to chase a random held drop: the remaining natural-win UI check needs an appropriate normal-play test roster. No product change justified by these outcomes alone.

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
