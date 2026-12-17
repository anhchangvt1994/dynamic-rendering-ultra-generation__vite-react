# Item and Auto follow-up review log

Updated: 2026-12-16. This file tracks business-rule, QC and design reviews requested by the user. Findings are not considered fixed until their reproduction is re-tested. No deployment is implied by a commit or push.

## Release status

Held-item implementation and Auto defaults are implemented. Advisor scaffolding is experimental: the frozen linear model failed the independent calibration gate (9.26 percentage points vs maximum 8). No release probability model, prediction UI or background calibration is enabled. Do not lower the gate or silently label a qualitative score as a win probability.

## 2026-12-16 — Rankings: local integration run (migration applied to the local dev database)

Authorized by the user ("đồng ý"). Backup first: `C:\Users\admin\pokedex-local-backups\pre_rankings_20261216_223053.dump` (1186 KB, `pg_restore -l` lists 82 table-data entries), outside the repository. Applied `20261216000000_battle_rankings.sql` in one transaction to the local `postgres` database, recorded the version in `supabase_migrations.schema_migrations`, reloaded the REST schema. Before: 1 account, 6 Pokémon, 9 tickets, no ranking objects. ACL after: anon cannot run the ranking RPC, authenticated can, authenticated cannot read snapshots. Production untouched.

Audit script fix found while running it: it counted the 3 tickets claimed BEFORE the migration as failures. Now it takes `--since` (or the first stored snapshot) and was checked against a pass case, a "nothing played" fail and an "old tickets" fail.

Real engine-played battles through the app's own `issueTicket`/battle URL (test account, one Mewtwo Lv70, 4 moves, one attacking move):

| Scenario | Result |
|---|---|
| Snapshot captured at claim (Brock, auto) | PASS: ticket lost in 2 turns, snapshot of 1 Pokémon (species 150, Lv70, no item) |
| B: change the item after claim | PASS: claimed Brock ticket, then Leftovers equipped through the app RPC; the stored snapshot still says no item while the Pokémon wears Leftovers |
| C: a loss is not ranked | PASS: 3 lost/abandoned Gym tickets, `battle_rankings` lists none; audit PASS |
| H: panel against the migrated API | PASS: no load error, empty-state message, browser check PASS at 320 px |
| I: tickets claimed before the migration | PASS: no snapshot, none invented (audit separates them) |
| A, D, E, F, G (a won Gym, best-result replacement, replay, copy by a second account, saving the copy) | **NOT RUN: no Gym victory could be played.** |

Why no victory: the only account has one eligible Pokémon. The manual Brock battle showed Mewtwo dealing 13–16% per hit against an Iron Boulder Lv73 that deals up to 61%; Auto lost Brock in 2 turns and Hoenn Norman (a type-disadvantaged Gym open from the start) in 7. Building a larger team is blocked by the care/affection gate, and forging care data or marking a ticket won was ruled out. The Brock ticket opened manually stays `playing` (abandoned, never ranked).

### Follow-up run with labeled FIXTURE wins (user chose option 1)

Two synthetic players (`fixture-rank-a/b@example.invalid`, one with two Gym wins of 9 and 4 turns, one with a win of 6 turns) claimed Gym tickets through the real `battle_claim` as `authenticated`, so snapshots were captured by the real trigger; only the final status/turns of those tickets were set to won by SQL. This is NOT an engine victory. The real account viewed them through the real UI and RPC; afterwards the fixtures were deleted (users, tickets, snapshots, Pokémon, profiles: 0 left; users back to 1).

| Scenario | Result |
|---|---|
| D: best result per player | PASS: the player with 9 and 4 turns appears once, with 4; order 4 then 6 |
| F: preview from another player's entry | PASS: entry with a species the account lacks and one blocked by the level gate (Pika "Cần Lv 22"): "Ghép được 0/2", confirm disabled; entry with Mewtwo + Pikachu: "1/2", overflow reported because the account has 1 slot. Eligibility matched the real gate in the roster |
| G: copy then save | PASS for what is observable: confirm → the draft and saved team stay Mewtwo, held item and moves untouched, audit PASS. NOT demonstrated: a copy that CHANGES the team, because the only eligible Pokémon is already in it and a removed Pokémon above the gate cannot be re-added |
| E: replaying a finished ticket through the app | NOT RUN (SQL isolated test covers replay) |

Defects found by running it:
- Misleading copy (fixed): the notices said "đội nháp… Lưu; Hủy để bỏ thay đổi", but the team manager has no cancel and AUTOSAVES the edited teams when the sheet closes by any route (TeamManager.tsx:272 comment, `snap` unmount effect). Closing after removing the only Pokémon saved an EMPTY team. New wording says the change is kept on Lưu or close; button/notice use "đội đang chỉnh". Runbook scenario G and the browser-check comment corrected.
- My own test emptied the account's saved team (Mewtwo cannot be re-added in the UI: Lv70 is above the gate). Restored by SQL to the recorded value (`...abc005`), verified, and the Leftovers I equipped for scenario B were unequipped through the app (stock back to 1).
- Not changed, worth a product look: after removing a saved member above the level gate it cannot be re-added, and closing the sheet saves that removal with no confirmation.

Fresh: full source 2028/2028, tsc, diff check PASS; graph updated. New uncommitted: audit and browser-check scripts, wording fix, this log.

Because of this, the win → ranked → second account → copy → save path has only SQL coverage in the isolated database plus a browser run with a labeled intercepted response; it has NOT run end to end through the app.

## 2026-12-16 — Rankings and safe roster copy

- Added additive `20261216000000_battle_rankings.sql`: private server-side claim-time species/level/moves/item snapshot; authenticated bounded per-opponent read; only won gym-kind tickets; one best entry per owner by turns, no legacy backfill. Labels explicitly say client-reported, not server-verified; concurrent client startup means the reference roster is NOT guaranteed identical to the engine's actual load. Public response omits owner/individual IDs, emails and nicknames; generic trainer label.
- Added safe owned-roster matcher (6 tests RED missing module→GREEN), ranking client (2 RED→GREEN), and TeamManager ranking browser/preview/explicit draft replacement. Duplicate species use distinct eligible individuals; no automatic moves, roles or item changes; existing save remains explicit. No owned/eligible matches means disabled confirm.
- Actual browser at320px: real missing-RPC error and retry verified because new migration is intentionally NOT applied to source local DB. Then a browser-only intercepted/labeled sample response exercised real card/preview/1-of-2 match/overflow/copy-to-unsaved-draft/notice. Panel256px, no internal overflow, controls>=44px; screenshot viewed. Interceptor restored, navigated away without saving. This is NOT a real ranked win or production API test.
- Fresh independent Opus review found one important bug: item rollback removed the capture trigger's held_item column, blocking gym claims. New SQL regression reproduced column-missing RED; changed capture to optional row-JSON field GREEN. No reviewer minors. Reusable `node scripts/pokemon-battle/rankings-db-check.mjs` passed in `rank_verify_1797357426403`: snapshot/loss/replay/best dedup/ACL, item down, gym claim without items, item reapply, ranking and held SQL suites. Source DB and migration ledger unchanged.
- Fresh full source2028/2028 PASS; TypeScript PASS; graph updated (SQL-parser warning remains), diff check PASS. Design and plan are repository-local ignored docs; no external publication. Current ranking and async changes uncommitted/unpushed.
- Remaining external gates: production deployment approval and backup, actual migrated full-app ranking flow, physical phone/native zoom and naturally rolled held-drop UI. Probability model remains blocked by calibration and background calibration remains unimplemented; no new training or fake percentages. Rankings are not competitive verification.

## 2026-12-16 — Pending equip completion after team switch

- Committed/pushed the preceding move-advice and recovery-guide work as `22808a3` on the requested branch.
- Reproduced two async ownership defects using the real transpiled TeamInsights component handlers with a lightweight hook driver: a deferred equip success after A→B resurrected A's undo on B; deferred rejection displayed A's error on B. Both failed before the fix; same-team success control passed.
- Fixed with a scope/unmount action epoch: old apply/undo completions cannot publish old undo/error state. Server equip is not cancelled; stock/individual refresh still runs, and the busy lock stays until that operation settles. Added A→B→A coverage so comparing only the scope value would not suffice.
- Full `node --test src`: 2016/2016 PASS; TypeScript and diff checks PASS; graph updated (existing missing SQL parser warning). The hook driver is not a DOM or real React scheduling test, and does not replace phone/browser acceptance. Deferred learnset loading across species changes remains unverified at React/browser level.
- Extended the hook-driver suite to 8 cases: pending undo success/rejection after team switch; late old-species learnset resolving after the new species with the same individual UID (using real analyze/moveAdvice/copy); current-species advice positive control. All PASS against existing code (additional characterization, not new RED→GREEN fixes). Fresh full source suite 2020/2020 PASS; TypeScript, diff check and graph update PASS (same SQL parser warning). Real browser scheduling/DOM and physical-phone checks still pending.
- This follow-up fix is not yet committed/pushed. No production operation or dev-server restart.

## 2026-12-16 — Move-advice verification follow-up

- Tightened existing tests: require exactly two results for three eligible members; explicitly include tutor exclusion and a zero-power Ice move that would otherwise cover missing types. Previously those assertions did not fully exercise their test names.
- Added characterization tests for known move objects (`{id}`), a changed member UID with only the former member's cached learnset, higher-power tie-breaking and deterministic move-ID tie-breaking regardless of learnset order. No product-code change; tests passed against existing implementation (not RED→GREEN regression fixes).
- `node --test src/pages/BattlePage/insights/moves.test.mjs`: 8/8 PASS. Full `node --test src`: 2012/2012 PASS; `npx tsc --noEmit` and `git diff --check` PASS; `graphify update .` completed with the existing missing-SQL-parser warning.
- Still unverified: React-level deferred learnset completion while changing teams/species, and pending equip completion across a scope change. UID isolation in the pure function does not prove those lifecycle behaviors. No browser/server restart, production operation, commit or push performed.

## 2026-12-15 — Release preparation and destructive rollback verification

- Added `supabase/rollbacks/20261213_held_items_down.sql` outside automatic migrations and operator runbook `docs/release/held-items-release.md`. No production deployment or destructive rollback on the source local database was performed.
- Ran `node scripts/pokemon-battle/held-db-check.mjs`: SQL behavior/permissions/reward replay/distribution and concurrent one-copy conservation PASS in schema-only fixture DB `held_verify_1797352672672`.
- Inspected that isolated target (one synthetic user, two Pokémon, one worn Life Orb), applied the down SQL, asserted every held object absent, Pokémon count unchanged and exact previous `battle_finish` body restored. Reapplied both migrations, asserted current function restored/catalogue29/stock0/worn0, then reran the full SQL suite: PASS. Database retained. Source `postgres` and its migration ledger untouched.
- Static rollback test passes (characterization added after the script, not a RED→GREEN claim). Fresh full source suite: **2010/2010 PASS**, `npx tsc --noEmit` PASS, `git diff --check` PASS. `graphify update .` completed; tool warns SQL AST extraction is unavailable without `tree_sitter_sql` (SQL was verified separately with PostgreSQL).
- Ruling: destructive down SQL is emergency-only; default recovery is a compatible frontend rollback while preserving held data. Reapplication does not restore inventory; backup restore, post-backup reconciliation and migration-ledger repair were documented but NOT tested. The runbook is currently ignored by repository rules and has not been committed; include it explicitly in the next authorized commit.
- No dev server restart, commit, push, production migration or new probability training in this continuation. Earlier evidence below is historical and not the current full-suite total.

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
- Move suggestions (follow-up, advisory only): investigation showed `pokemon_set_move` flips `pokemon_growth.moves_custom` for good (migration 20261118000300), so an Áp dụng/Hoàn tác for moves could not restore the previous state. Built `insights/moves.mjs` (6 tests, RED→GREEN), `moveText` in copy (1 test), `loadLearnset` shared from `useLearnset.ts`, and a "Chiêu có thể học (tham khảo)" list: only level-up moves the Pokémon already has the level for (no TM item, no affection), damaging, not known, hitting an uncovered type; max 2, one per member; a warning about the custom moveset and a link that opens the Pokémon page in a new tab so the team draft survives. Checked on the local account with real server learnset data: Mewtwo lv70 → Ancient Power (Rock, opens at lv8, covers Flying and Bug), no Áp dụng button, link `/pokemon-cua-toi/<id>`; browser check passes and no console errors. Not verified: a second member's advice, the machine/egg/tutor exclusions against server data (covered by unit tests only).
- Not done: move suggestions with a reversible apply button (the current RPC cannot restore the automatic-moves state, see above); phone and native-zoom checks; click-through of an add/swap with a real second eligible Pokémon.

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
