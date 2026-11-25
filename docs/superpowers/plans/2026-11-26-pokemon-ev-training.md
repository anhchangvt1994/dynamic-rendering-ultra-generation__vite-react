# Pokémon EV Training Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Switch the training system from IV to EV (vitamins +10 EV, TP +4 EV/20 TP, room training +8 EV on a chosen stat, battle EV yield), keep IV only for bottle caps.

**Architecture:** One new migration `20261126000000_pokemon_ev_training.sql` adds `pokemon_growth.ev_bonus`, a shared `pokemon_ev_grant` helper and a new `pokemon_build_ev` that never shrinks trained EV; it redefines `pokemon_use_item`, `pokemon_room_train(op, ind, stat)`, `battle_grant_growth`, adds `pokemon_train_ev`, drops `pokemon_train_iv`. `training.mjs` mirrors the numbers; UI updates `BuildPanel`, `Room`/`CareBar`, `ResultCard`.

**Spec:** `docs/superpowers/specs/2026-11-26-pokemon-ev-training-design.md`

## Global Constraints

- EV per stat `≤ 252`, total `≤ 510`; trained EV (`ev_bonus`) is never reduced; only care-derived EV is scaled into `510 − Σbonus`.
- Vitamin `+10 EV`, TP `+4 EV / 20 TP`, room train `+8 EV +20 TP +5 EXP` (3/day UTC, needs 40/35/35, cost 22/18/12, floor 25), battle EV `pokemon 2+round(2S)`, `npc 3`, `gym/kahuna 6`, `elite4 10`, `champion 15`, loss/draw `0`.
- `ev_maxed` / `not_enough_tp` never consume bag items or TP; all RPCs idempotent via `pokemon_build_begin`; `security definer set search_path = ''`; revoke public/anon, grant authenticated.
- Never commit `server/dist`, `.agents/`, `skills-lock.json`, `tsconfig.tsbuildinfo`; never push; migration on local Supabase only.

## Review Focus

1. Feeding after training (care EV growth) must never lower trained EV nor push any stat above 252 / total above 510. → Task 2 SQL test.
2. Granting EV when total is 509 grants exactly 1; at 510 vitamins/TP raise `ev_maxed` without consuming. → Task 2.
3. Room training with all EV full still grants TP + EXP and counts toward the daily limit. → Task 2.
4. Old callers of `pokemon_train_iv` / 2-arg `pokemon_room_train` are gone from the client. → Task 3 + `tsc`.
5. Stat picker for room training fits 320px and is keyboard accessible. → Task 4 browser QA.

---

### Task 1: `training.mjs` EV rules

**Files:** Modify `src/pages/MyPokemonPage/build/training.mjs`, `training.test.mjs`

**Produces:** `VITAMIN_IDS`, `VITAMIN_STAT` (unchanged), `VITAMIN_EV = 10`, `EV_TP = { ev: 4, tp: 20 }`, `EV_MAX_STAT = 252`, `EV_MAX_TOTAL = 510`, `evGrantAllowed(evs: number[], stat, amount) → number`, `ROOM_TRAIN.gain = { ev: 8, tp: 20, exp: 5 }`, `battleEvFor(kind, { won, strength }) → number`, `battleGrowthFor` (unchanged); removes `vitaminGain`, `ivTpCost`.

- [ ] RED: tests for `evGrantAllowed([252,0,0,0,0,0],0,10)=0`, `([0..] sum 509, stat, 10)=1`, `([100,...],0,10)=10`; `battleEvFor` table incl. loss 0; `ROOM_TRAIN.gain`.
- [ ] GREEN: implement; `node --test src/pages/MyPokemonPage/build/training.test.mjs` PASS.
- [ ] Commit `feat(pokemon): EV training rules`.

### Task 2: Migration `20261126000000_pokemon_ev_training.sql` + SQL test

**Files:** Create migration; modify `supabase/tests/database/iv_training_and_battle_exp.test.sql` (rename content to EV, keep EXP/TP/too_fast/team-snapshot/lucky-spin checks).

**Produces:** `ev_bonus` column; `pokemon_build_ev(uuid)`; `pokemon_ev_grant(p_individual uuid, p_stat smallint, p_amount integer) returns integer` (internal, revoked from authenticated); `pokemon_use_item` (vitamins → EV); `pokemon_train_ev(p_operation uuid, p_individual uuid, p_stat smallint) returns jsonb`; `pokemon_room_train(p_operation uuid, p_individual uuid, p_stat smallint) returns jsonb` (drop 2-arg); `battle_grant_growth` adding per-member `ev` + `evStat`; `drop function pokemon_train_iv`.

- [ ] RED: update SQL test to the spec §5 cases; run → fails (`pokemon_train_ev` missing).
- [ ] GREEN: write migration, apply locally, SQL test prints `EV_TRAINING_SQL_OK`; `node --test src/pages/BattlePage/sqlParity.test.mjs` PASS.
- [ ] Commit `feat(db): EV training (vitamins, TP, room, battle) replaces IV training`.

### Task 3: Client + hooks

**Files:** `build/client.mjs` (+test), `build/useBuild.ts`

**Produces:** `trainEv(deps, op, ind, stat)`, `roomTrain(deps, op, ind, stat)`; `BUILD_ERRORS` adds `ev_maxed: 'EV đã tối đa (252 mỗi chỉ số, 510 tổng)'`; `useBuild` exposes `trainEv(stat)`, `roomTrain(stat)`; remove `trainIv`.

- [ ] RED → GREEN → `node --test src/pages/MyPokemonPage/build/*.test.mjs` + `tsc` 0 → commit.

### Task 4: UI (BuildPanel, Room/CareBar, ResultCard) + browser QA

**Files:** `build/BuildPanel.tsx`, `build/styles.ts`, `room/CareBar.tsx`, `room/Room.tsx`, `room/styles.tsx`, `BattlePage/ui/ResultCard.tsx`, `training.test.mjs` (UI contract), `BattlePage/ui/resultGrowth.test.mjs`

- [ ] RED: contract tests (`trainEv(`, `EV_TP`, no `trainIv`, stat picker `role="radiogroup"` in Room, `+N EV` in ResultCard).
- [ ] GREEN: implement per spec §4; full BattlePage + MyPokemonPage suites + `tsc`.
- [ ] Browser QA 320×640 & 1280×800: vitamin +10 EV, `+4 (20 TP)`, room stat picker → `+8 EV`, ResultCard EV, 0 horizontal scroll, 0 console errors; inspect screenshots.
- [ ] Commit; final whole-branch review; fix Critical/Important.
