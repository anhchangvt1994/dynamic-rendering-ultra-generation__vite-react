# Pokémon IV Training (A + B + D + Mini-game) & Battle EXP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add gradual IV training via Training Points (TP) and the 6 existing vitamins, room training tied to Kitchen care needs, TP rewards in Mini-games, and Battle EXP + TP rewards (10% EXP on loss/draw) with full server authority and UI feedback.

**Architecture:** Shared constants (`MyPokemonPage/build/training.mjs`) mirror a single PostgreSQL migration (`20261125000400_pokemon_iv_training_and_battle_exp.sql`) that adds `training_points` / daily room-train tracking on `pokemon_growth`, extends `pokemon_build`, `pokemon_use_item`, `battle_finish`, and `minigame_settle`, and adds `pokemon_train_iv` and `pokemon_room_train`. UI changes wire directly into existing `BuildPanel`, `Room`, `BattlePage/ResultCard`, and `MiniGameHost`.

**Tech Stack:** PostgreSQL/Supabase RPCs (local `colima-supabase`), ES modules (`.mjs`), TypeScript + React, `node:test`, Puppeteer QA.

**Spec:** `docs/superpowers/specs/2026-11-25-pokemon-iv-training-and-battle-exp-design.md`

## Global Constraints

- Server authority: all EXP/TP grants, vitamin IV raises, TP deductions, and daily limits are enforced inside `security definer set search_path = ''` PostgreSQL RPCs (never trusted from client).
- Exact numbers:
  - Vitamins (`hp-up: 0`, `protein: 1`, `iron: 2`, `calcium: 3`, `zinc: 4`, `carbos: 5`): `+2 IV` when `< 20`, `+1 IV` when `20..30`, clamped at `31`, never increments `item_uses`, idempotent via `pokemon_build_begin` keeping original `p_stat`.
  - TP cost for `+1 IV`: `100` (`0..19`), `200` (`20..25`), `350` (`26..30`).
  - Room train: max `3/day` (UTC), requires `hunger >= 40`, `clean >= 35`, `fun >= 35`, deducts `22/18/12` (clamped to floor `25`), grants `+40 TP` and `+15 EXP`.
  - Mini-game win with buddy Pokémon: `+25 / +45 / +75 TP` for difficulty `1 / 2 / 3`; loss: `0 TP`.
  - Battle win per carried team member: EXP (`pokemon: max(30, round((0.25 + 0.30*S)*L^2))`, `npc: max(50, round(0.50*L^2))`, `gym/kahuna: max(100, round(0.95*L^2))`, `elite4: max(160, round(1.50*L^2))`, `champion: max(240, round(2.20*L^2))`) and TP (`15 + round(25*S)` / `30` / `60` / `100` / `150`). Loss/draw: `max(1, round(0.10 * winExp))` EXP and `0 TP`.
- Do not modify `pokemon_care_act` (keep `pokemon_room_train` separate to preserve existing migration invariants).
- Layout: fit 320px without horizontal scroll; respect `prefers-reduced-motion`; never commit `server/dist`, `.agents/`, `skills-lock.json`, `tsconfig.tsbuildinfo`; never push; apply migration to local Supabase only.

## Review Focus

1. **Idempotency & double-grant prevention:** retrying `battle_finish` (win OR lose/draw), `pokemon_train_iv`, `pokemon_room_train`, or `pokemon_use_item` with the same ticket/operation ID must return the stored result without double-adding EXP/TP or double-charging bag/TP. → Tested in Task 2.
2. **Vitamin edge cases:** using a vitamin at IV `19` yields `21` (not `20`), at IV `30` yields `31` (not `32`), at IV `31` raises `iv_maxed` without consuming the bag item, and `item_uses` stays unchanged. → Tested in Task 1 and Task 2.
3. **Room train needs floor & daily reset:** training when `hunger/clean/fun` decays below threshold after elapsed time must reject with the specific error (`too_hungry`/`too_dirty`/`too_tired`); deduction never drops below `CARE.FLOOR = 25`; 4th session same UTC day rejects with `train_daily_limit`. → Tested in Task 1 and Task 2.
4. **Mini-game regression:** replacing `minigame_settle` must preserve all 6 existing games (`memory`, `candy`, `tile-safari`, `block-lab`, `silhouette-atelier`, `lucky-spin`) and trainer XP / quests / chests without breaking existing receipt fields. → Tested in Task 2.
5. **UI state sync & 320px fit:** room training updates BOTH `care` meters and `build.trainingPoints` / `trainedToday` immediately; `ResultCard` renders growth cleanly on both wins AND losses without breaking layout at 320px. → Tested in Task 4, Task 5, and Task 6.

---

### Task 1: Shared training rules & formulas (`training.mjs`)

**Files:**
- Create: `src/pages/MyPokemonPage/build/training.mjs`
- Test: `src/pages/MyPokemonPage/build/training.test.mjs`

**Interfaces:**
- Consumes: none.
- Produces:
  - `VITAMIN_IDS = ['hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos']`
  - `VITAMIN_STAT = { 'hp-up': 0, protein: 1, iron: 2, calcium: 3, zinc: 4, carbos: 5 }`
  - `vitaminGain(currentIv) → 0 | 1 | 2`
  - `ivTpCost(currentIv) → 100 | 200 | 350 | null` (`null` when `>= 31`)
  - `ROOM_TRAIN = { dailyLimit: 3, minNeeds: { hunger: 40, clean: 35, fun: 35 }, cost: { hunger: 22, clean: 18, fun: 12 }, gain: { tp: 40, exp: 15 } }`
  - `roomTrainBlocked(needs, trainedToday) → null | 'train_daily_limit' | 'too_hungry' | 'too_dirty' | 'too_tired'`
  - `MINIGAME_TP = [25, 45, 75]`
  - `BATTLE_LOSE_EXP_RATIO = 0.1`
  - `battleGrowthFor(kind, avgLevel, { won, strength? }) → { exp: number, tp: number }`

- [ ] **Step 1: Write the failing test**

Create `src/pages/MyPokemonPage/build/training.test.mjs` testing all boundary values (`vitaminGain` at 0, 19, 20, 30, 31; `ivTpCost` at 0, 19, 20, 25, 26, 30, 31; `roomTrainBlocked` priority and thresholds; `MINIGAME_TP`; `battleGrowthFor` across `pokemon/npc/gym/kahuna/elite4/champion`, win vs lose 10% EXP / 0 TP, and floor at Lv 1).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test src/pages/MyPokemonPage/build/training.test.mjs`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `src/pages/MyPokemonPage/build/training.mjs`**

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test src/pages/MyPokemonPage/build/training.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/pages/MyPokemonPage/build/training.mjs src/pages/MyPokemonPage/build/training.test.mjs
git commit -m "feat(pokemon): shared IV training, vitamin, room-train and battle EXP rules"
```

---

### Task 2: PostgreSQL migration & SQL integration verification

**Files:**
- Create: `supabase/migrations/20261125000400_pokemon_iv_training_and_battle_exp.sql`
- Create: `supabase/tests/database/iv_training_and_battle_exp.test.sql`

**Interfaces:**
- Consumes: `public.pokemon_growth`, `public.pokemon_build`, `public.pokemon_use_item`, `public.pokemon_build_begin`, `public.pokemon_care_now`, `public.battle_finish`, `public.battle_grant`, `public.minigame_settle`.
- Produces:
  - Columns on `pokemon_growth`: `training_points`, `trained_day`, `trained_today`.
  - Updated `pokemon_build(uuid)` adding `trainingPoints`, `trainedToday`, `trainDailyLimit`.
  - Updated `pokemon_use_item(uuid, uuid, text, smallint)` supporting the 6 vitamins without bumping `item_uses`.
  - New RPC `public.pokemon_train_iv(p_operation uuid, p_individual uuid, p_stat smallint) returns jsonb`.
  - New RPC `public.pokemon_room_train(p_operation uuid, p_individual uuid) returns jsonb`.
  - New helper `public.battle_grant_growth(p_user uuid, p_ticket public.battle_tickets, p_won boolean) returns jsonb` + updated `public.battle_finish` granting growth on win (100% EXP + TP) and loss/draw (10% EXP + 0 TP) with idempotent replay via `battle_rewards`.
  - Updated `public.minigame_settle` (preserving full `20261123000400_minigame_jigsaw.sql` body) adding `training_points` (`25/45/75` on win, `0` on loss) and `'tp'` in `v_receipt`.
  - Proper `revoke ... from public, anon; grant execute ... to authenticated;`.

- [ ] **Step 1: Write migration `20261125000400_pokemon_iv_training_and_battle_exp.sql` and SQL test script `supabase/tests/database/iv_training_and_battle_exp.test.sql`**

SQL test covers Review Focus #1–#4:
- Vitamin `+2` at IV 19 → 21, `+1` at IV 30 → 31, `iv_maxed` at 31 without losing item, `item_uses` stays 0, replay returns cached result.
- `pokemon_train_iv` charges 100/200/350 TP, rejects `not_enough_tp` and `iv_maxed`, idempotent replay.
- `pokemon_room_train` rejects `too_hungry` / `too_dirty` / `too_tired`, clamps needs at floor 25, grants +40 TP +15 EXP, blocks 4th session with `train_daily_limit`.
- `battle_finish` win grants EXP + TP to all carried team members + items; loss grants exact 10% EXP and 0 TP; repeating `battle_finish` on finished ticket returns stored rewards without double-granting.
- `minigame_settle` win grants 25/45/75 TP and emits `receipt->>'tp'`; loss grants 0 TP.

- [ ] **Step 2: Apply migration to local Supabase and run SQL test + existing battle `sqlParity.test.mjs`**

Run:
- `docker --context colima-supabase exec -i supabase_db_pokedex psql -U postgres -v ON_ERROR_STOP=1 < supabase/migrations/20261125000400_pokemon_iv_training_and_battle_exp.sql`
- `docker --context colima-supabase exec -i supabase_db_pokedex psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/database/iv_training_and_battle_exp.test.sql`
- `node --test src/pages/BattlePage/sqlParity.test.mjs`

Expected: migration succeeds, SQL test prints `IV_TRAINING_SQL_OK`, `sqlParity.test.mjs` PASS.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20261125000400_pokemon_iv_training_and_battle_exp.sql supabase/tests/database/iv_training_and_battle_exp.test.sql
git commit -m "feat(db): IV training points, 6 vitamins, room training, minigame TP and battle EXP/TP RPCs"
```

---

### Task 3: Build client, hooks (`useBuild`, `useCare`) and error messages

**Files:**
- Modify: `src/pages/MyPokemonPage/build/client.mjs`
- Modify: `src/pages/MyPokemonPage/build/client.test.mjs`
- Modify: `src/pages/MyPokemonPage/build/useBuild.ts`
- Modify: `src/pages/MyPokemonPage/care/useCare.ts`

**Interfaces:**
- Consumes: `training.mjs`, SQL RPCs `pokemon_train_iv` and `pokemon_room_train`.
- Produces:
  - `client.mjs`: `trainIv(deps, operationId, individualId, stat)`, `roomTrain(deps, operationId, individualId)`, updated `BUILD_ERRORS` (`not_enough_tp`, `train_daily_limit`, `too_hungry`, `too_dirty`, `too_tired`).
  - `useBuild.ts`: extended `Build` type (`trainingPoints`, `trainedToday`, `trainDailyLimit`), `trainIv(stat)` and `roomTrain()` actions returning receipt/build.
  - `useCare.ts`: `syncCare(nextCare)` helper so `Room.tsx` immediately reflects need deductions from `roomTrain()`.

- [ ] **Step 1: Add failing tests in `src/pages/MyPokemonPage/build/client.test.mjs`**

Assert `trainIv` calls `pokemon_train_iv` with `{ p_operation, p_individual, p_stat }`, `roomTrain` calls `pokemon_room_train` with `{ p_operation, p_individual }`, and `BUILD_ERRORS` translates all 5 new error codes to Vietnamese.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test src/pages/MyPokemonPage/build/client.test.mjs`
Expected: FAIL (`trainIv` / `roomTrain` not exported).

- [ ] **Step 3: Implement `client.mjs`, `useBuild.ts`, `useCare.ts`**

- [ ] **Step 4: Run tests & typecheck**

Run: `node --test src/pages/MyPokemonPage/build/*.test.mjs && npx tsc --noEmit -p . 2>&1 | grep -c MyPokemonPage`
Expected: PASS, `0` TS errors.

- [ ] **Step 5: Commit**

```bash
git add src/pages/MyPokemonPage/build/client.mjs src/pages/MyPokemonPage/build/client.test.mjs src/pages/MyPokemonPage/build/useBuild.ts src/pages/MyPokemonPage/care/useCare.ts
git commit -m "feat(pokemon): client RPCs and hooks for IV training and room training"
```

---

### Task 4: Room training button & BuildPanel IV training + 6 vitamins UI

**Files:**
- Modify: `src/pages/MyPokemonPage/build/BuildPanel.tsx`
- Modify: `src/pages/MyPokemonPage/build/styles.ts`
- Modify: `src/pages/MyPokemonPage/room/Room.tsx`
- Modify: `src/pages/MyPokemonPage/room/ActionDock.tsx` (or wherever Feed/Bathe/Pet buttons live — check before edit)
- Test: `src/pages/MyPokemonPage/build/training.test.mjs` (append UI contract checks)

**Interfaces:**
- Consumes: `training.mjs` (`VITAMIN_IDS`, `VITAMIN_STAT`, `vitaminGain`, `ivTpCost`, `roomTrainBlocked`, `ROOM_TRAIN`), `useBuild` (`trainIv`, `roomTrain`), `useCare` (`syncCare`).
- Produces:
  - `BuildPanel`: displays `trainingPoints` badge, per-stat `+1 IV (100/200/350 TP)` button next to each IV (`0..5`), and a dedicated 6-vitamin section (`HP Up`, `Protein`, `Iron`, `Calcium`, `Zinc`, `Carbos`) showing bag count and `+2 IV` / `+1 IV` action.
  - `Room`: adds `Tập luyện` button showing remaining daily sessions (`3/3`), disabled reason (`Đói quá`, `Cần tắm`, `Cần vui hơn`, `Hết lượt hôm nay`), calling `buildApi.roomTrain()`, syncing `care.syncCare(receipt.care)`, and showing `+40 TP · +15 EXP` feedback.

- [ ] **Step 1: Add UI contract assertions in `training.test.mjs` and confirm RED**
- [ ] **Step 2: Implement `BuildPanel.tsx`, `styles.ts`, and `Room.tsx` (+ action dock)**
- [ ] **Step 3: Run tests & typecheck**

Run: `node --test src/pages/MyPokemonPage/build/*.test.mjs && npx tsc --noEmit -p . 2>&1 | grep -c MyPokemonPage`
Expected: PASS, `0` TS errors.

- [ ] **Step 4: Commit**

```bash
git add src/pages/MyPokemonPage/
git commit -m "feat(pokemon): BuildPanel IV training + 6 vitamins and Room training action"
```

---

### Task 5: Battle `ResultCard` EXP/TP display (win + 10% loss) & Mini-game TP display

**Files:**
- Modify: `src/pages/BattlePage/ui/GameSheet.tsx`
- Modify: `src/pages/BattlePage/ui/ResultCard.tsx`
- Modify: `src/pages/BattlePage/styles.tsx`
- Modify: `src/pages/MiniGamePage/useMiniGame.ts`
- Modify: `src/pages/MiniGamePage/MiniGameHost.tsx`
- Test: `src/pages/BattlePage/ui/resultGrowth.test.mjs`

**Interfaces:**
- Consumes: `battle_finish` `rewards.growth`, `minigame_settle` `receipt.tp`.
- Produces:
  - `GameSheet.tsx`: fetches `onResult(over)` and passes `rewards` to `ResultCard` on win, loss, AND draw.
  - `ResultCard.tsx`: renders `Growth` list (each carried Pokémon's avatar, name, `+N EXP`, `+M TP` when won, `Lv X → Lv Y` badge on level-up, and "Nhận 10% EXP kinh nghiệm chiến đấu" note on loss/draw).
  - `MiniGameHost.tsx`: renders `+{outcome.tp} TP` beside `+{outcome.exp} exp` when `outcome.tp > 0`.

- [ ] **Step 1: Write failing test `src/pages/BattlePage/ui/resultGrowth.test.mjs`**

Verify `GameSheet.tsx` requests `rewards` regardless of `over.winner`, `ResultCard.tsx` renders `rewards.data.growth` on both win and loss with `10% EXP` note and level-up display, and `MiniGameHost.tsx` displays `outcome.tp`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test src/pages/BattlePage/ui/resultGrowth.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Implement updates in `GameSheet.tsx`, `ResultCard.tsx`, `styles.tsx`, `useMiniGame.ts`, `MiniGameHost.tsx`**

- [ ] **Step 4: Run tests & typecheck**

Run: `node --test $(find src/pages/BattlePage src/pages/MyPokemonPage -name "*.test.mjs") && npx tsc --noEmit -p . 2>&1 | grep -cE "BattlePage|MyPokemonPage|MiniGamePage"`
Expected: all PASS, `0` TS errors.

- [ ] **Step 5: Commit**

```bash
git add src/pages/BattlePage/ui/GameSheet.tsx src/pages/BattlePage/ui/ResultCard.tsx src/pages/BattlePage/styles.tsx src/pages/BattlePage/ui/resultGrowth.test.mjs src/pages/MiniGamePage/useMiniGame.ts src/pages/MiniGamePage/MiniGameHost.tsx
git commit -m "feat(battle,minigame): show battle EXP/TP growth (win + 10% loss) and minigame TP"
```

---

### Task 6: Browser QA & end-to-end verification

**Files:**
- Modify: `.superpowers/qa/battle-check.mjs` (verify `ResultCard` renders `.bt-growth` with `+EXP` and `+TP` after Auto battle)

- [ ] **Step 1: Extend `AUTOCHECK` to assert `.bt-growth` renders `+EXP` on `ResultCard` and visually inspect 320px & 1280px screenshots**
- [ ] **Step 2: Run browser QA on Room/BuildPanel (`320×640` and `1280×800`) exercising Room Train + Vitamin + `+1 IV (TP)` and confirm 0 console errors & 0 horizontal scroll**
- [ ] **Step 3: Run full unit suite + `tsc` + final whole-branch review**
- [ ] **Step 4: Commit QA updates**
