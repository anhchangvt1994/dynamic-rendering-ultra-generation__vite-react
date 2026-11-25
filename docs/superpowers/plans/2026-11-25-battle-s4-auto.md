# Battle S4 — Auto Battle (APK) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a deterministic, rule-driven Auto Battle (APK) system supporting both per-Pokémon (A) and per-team-slot (B) scripts, turn-based and if-then rules, `×1/×2/×4` playback speed, account-saved defaults, pre-battle toggles on the map card, and in-battle controls.

**Architecture:** A pure schema/sanitizer (`auto/schema.mjs`) and pure deterministic evaluator (`engine/auto.mjs`) reuse S1/S2's `legalCommands`, `previewMove`, `cellPreviews`, `rankCommands`, and `bestReplacement` to produce standard engine `Command[]` fed into `useBattle.choose()`. Account defaults persist in `trainer_profiles.battle_auto` (JSONB via two `security definer` RPCs) with a `try/catch`-guarded `localStorage` cache, while a shared `AutoSetupModal` serves both `MapPage/ui/InfoCard.tsx` and `BattlePage/ui/GameSheet.tsx`.

**Tech Stack:** ES modules (`.mjs`), TypeScript + React (`styled-components`), `node:test`, PostgreSQL/Supabase migration (local `colima-supabase`), Puppeteer QA.

**Spec:** `docs/superpowers/specs/2026-11-25-battle-s4-auto-design.md`

## Global Constraints

- Engine purity: `engine/auto.mjs` must never mutate `state` and must never touch `state.rng`; every command it emits must be legal under `legalCommands(state, uid)`.
- Size & cap limits: `battle_auto` JSON ≤ 16384 bytes; ≤ 60 Pokémon scripts (`byPokemon`); slots `1..6` (`bySlot`); ≤ 12 rules per script; ≤ 2 conditions per rule; speeds strictly `1 | 2 | 4`.
- Direction mapping: `'forward' → 'up'`, `'back' → 'down'`, `'laneUp' → 'left'`, `'laneDown' → 'right'` (matches `engine/grid.mjs` and `ui/commands.mjs`).
- Turn numbering: `nextTurn = (state.turn ?? 0) + 1` matches UI/log "Lượt N"; `useBattle.choose()` submits `session.turn` unchanged.
- Browser storage: every `localStorage` access wrapped in `try/catch`; missing/broken storage falls back cleanly without throwing.
- Layout & a11y: zero horizontal scroll and CLS = 0 across `320×640`, `390×844`, `768×1024`, `1280×800`, `1440×900`; modal uses `role="dialog"`, `aria-modal="true"`, `Esc` closes; `prefers-reduced-motion: reduce` disables continuous pulse/spin.
- Git & deploy discipline: never commit `server/dist`, `.agents/`, `skills-lock.json`, `tsconfig.tsbuildinfo`; never push; keep `server/src` generic; run migration on local Supabase only.

## Review Focus

1. **Mid-turn speed change & timer races:** changing `×1/×2/×4`, toggling Auto off, clicking an ally cell manually, or unmounting during the inter-turn delay must cancel pending timers immediately and never submit stale commands. → Tested in Task 3 and Task 6.
2. **2v2 ally collision & simultaneous switch:** two allies under Auto must never pick the same target cell, and a switch command must keep the switching Pokémon's cell reserved without blocking its ally. → Tested in Task 2.
3. **Hostile/corrupt saved config:** malformed JSON, oversized `byPokemon` (>60 entries or >16 KB), unknown move/stat/condition IDs, or broken `localStorage` must sanitize cleanly without throwing. → Tested in Task 1 and Task 4.
4. **Locked/disabled/out-of-energy states:** Taunt, Choice Lock, Disable, Torment, recharge/charge (`legal.fixed`), 0 energy (Struggle), and trap (cannot switch) must never stall Auto or emit illegal commands. → Tested in Task 2.
5. **Pre-battle URL tampering & signed-out/network failure:** invalid `?auto=xyz&speed=99` query params are ignored cleanly; failed `battle_auto_set` still updates in-memory state and local cache without blocking battle entry. → Tested in Task 3 and Task 4.

---

### Task 1: Schema, constants, presets and sanitizer

**Files:**
- Create: `src/pages/BattlePage/auto/schema.mjs`
- Test: `src/pages/BattlePage/auto/schema.test.mjs`

**Interfaces:**
- Consumes: none (pure data/validation module).
- Produces:
  - Constants: `AUTO_VERSION = 1`, `AUTO_SPEEDS = [1, 2, 4]`, `AUTO_SCOPES = ['pokemon', 'slot']`, `MOVE_MODES = ['optimal', 'stay']`, `STEP_OVERRIDES = ['default', 'optimal', 'stay', 'forward', 'back', 'laneUp', 'laneDown']`, `STEP_TO_DIR`, `TURN_GATES`, `CONDITION_KINDS`, `ACTION_ROLES`, `TARGET_RULES`, `REPLACE_MODES`, `AUTO_LIMITS = { maxPokemon: 60, maxSlots: 6, maxRules: 12, maxConditions: 2, maxBytes: 16384 }`, `AUTO_PRESETS` (3 presets: `fast`, `buffAttack`, `holdStatus`).
  - `defaultAutoConfig() → AutoConfig`
  - `sanitizeAutoConfig(input) → AutoConfig`
  - `resolveScript(config, uid, slot) → AutoScript`
  - `presetScript(presetId) → AutoScript`

- [ ] **Step 1: Write the failing test**

Create `src/pages/BattlePage/auto/schema.test.mjs` covering:
- `defaultAutoConfig()` returns `{ v: 1, enabled: false, speed: 1, replace: 'best', scope: 'pokemon', byPokemon: {}, bySlot: {} }`.
- `STEP_TO_DIR` maps `forward→up`, `back→down`, `laneUp→left`, `laneDown→right`.
- `sanitizeAutoConfig()` clamps/drops invalid speeds (`99 → 1`), truncates `byPokemon` to 60 entries, `rules` to 12, `when` to 2, strips invalid condition kinds and out-of-range slots (`0`, `7`), guarantees `JSON.stringify(out).length <= 16384` even on a 50 KB hostile payload.
- `resolveScript(config, uid, slot)`:
  - In `scope: 'pokemon'`, uses `bySlot[slot]` when `bySlot[slot].active === true`, else `byPokemon[uid]`, else `{ moveMode: 'optimal', rules: [] }`.
  - In `scope: 'slot'`, uses `bySlot[slot]` if present (even if `active` is false), else `{ moveMode: 'optimal', rules: [] }` (does NOT fall through to `byPokemon[uid]`).
- All 3 `AUTO_PRESETS` produce valid sanitized scripts via `presetScript(id)`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test src/pages/BattlePage/auto/schema.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `./schema.mjs`.

- [ ] **Step 3: Implement `src/pages/BattlePage/auto/schema.mjs`**

Export every constant, Vietnamese labels for UI reuse, `defaultAutoConfig`, `sanitizeAutoConfig` (enforcing exact limits and byte ceiling by trimming oldest `byPokemon` entries if serialized UTF-8 length exceeds `16384`), `resolveScript`, and `presetScript`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test src/pages/BattlePage/auto/schema.test.mjs`
Expected: PASS (0 fail).

- [ ] **Step 5: Commit**

```bash
git add src/pages/BattlePage/auto/schema.mjs src/pages/BattlePage/auto/schema.test.mjs
git commit -m "feat(battle): S4 auto config schema, presets, sanitizer and A/B script resolver"
```

---

### Task 2: Pure deterministic Auto evaluator (`engine/auto.mjs`)

**Files:**
- Create: `src/pages/BattlePage/engine/auto.mjs`
- Test: `src/pages/BattlePage/engine/auto.test.mjs`

**Interfaces:**
- Consumes:
  - `auto/schema.mjs`: `resolveScript`, `STEP_TO_DIR`
  - `engine/turn.mjs`: `legalCommands`, `isSelfTarget`
  - `engine/preview.mjs`: `previewMove`, `distance`, `MOVES`
  - `ui/cellPreview.mjs`: `cellPreviews`
  - `ai/policy.mjs`: `rankCommands`, `bestReplacement`, `finalCell`
  - `engine/state.mjs`: `activeOf`, `findCombatant`
- Produces:
  - `turnGateMatches(gate, nextTurn) → boolean`
  - `decideAutoCommands(state, config, ctx?) → { commands: Command[], trace: { uid: string, ruleId: string | null, matched: boolean, fallback?: string }[] }`
  - `decideAutoReplacement(state, pendingSlots, config) → string[]`

- [ ] **Step 1: Write the failing test**

Create `src/pages/BattlePage/engine/auto.test.mjs` testing:
1. Purity & determinism: calling `decideAutoCommands` twice on the same state produces identical JSON and leaves `state` and `state.rng` untouched.
2. Turn gates: `always`, `at: 1` (matches when `state.turn === 0`, i.e. `nextTurn === 1`), `every: { n: 2, offset: 1 }` (turns 1, 3, 5) and `offset: 0` (turns 2, 4), `from: 3` (turns ≥ 3).
3. All 11 conditions (`selfHpLt`, `selfHpGt`, `foeHpLt`, `foeHpGt`, `selfEnergyGe`, `selfStatus`, `foeStatus`, `selfBoostLt`, `foeBoostGt`, `range` melee/far, `foesAlive`).
4. Action types: `move` (by moveId), `slotMove` (index 0..3), `role` (`strongest`, `heal`, `buff`, `status`, `area`), `switch` (`best`, `next`) + anti-loop (`ctx.lastSwitched[slot] === state.turn` skips switch rule).
5. Step overrides: `forward/back/laneUp/laneDown` maps through `STEP_TO_DIR`, falls back to `'stay'` when blocked by board edge or insufficient energy; `optimal` advances into melee range and prefers survival (`takeMax < hp`) + high `dealAvg - 0.65 * takeMax`; self-moves minimize `takeMax` and prefer `'stay'` on ties.
6. 2v2 Speed-ordered ally collision avoidance: two allies never claim the same cell; a switching ally reserves its own cell without colliding.
7. Locked/restricted edge cases (Review Focus #4): Taunt skips status rule and falls through; Choice Lock / `legal.fixed` (recharge/charge) / 0 energy (Struggle) / trapped (cannot switch) all return legal commands accepted by `stepMut`.
8. `decideAutoReplacement`: `'best'` picks type-advantaged reserve; `'order'` picks first living reserve in `sides[0].team`; handles 2 simultaneous fainted slots without duplicates.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test src/pages/BattlePage/engine/auto.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement `src/pages/BattlePage/engine/auto.mjs`**

Implement `turnGateMatches`, target resolution (`auto` = 1-hit KO else weakest, `lowestHp`, `weakest`, `maxDmg`), role classifier (`strongest`, `heal`, `buff`, `status`, `area`), optimal path scorer using `cellPreviews`, 2v2 `claimedCells` set ordered by descending Speed, anti-switch-loop check, fallback via `rankCommands`, and `decideAutoReplacement`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test src/pages/BattlePage/engine/auto.test.mjs`
Expected: PASS (0 fail).

- [ ] **Step 5: Commit**

```bash
git add src/pages/BattlePage/engine/auto.mjs src/pages/BattlePage/engine/auto.test.mjs
git commit -m "feat(battle): S4 deterministic auto command and replacement evaluator"
```

---

### Task 3: Dynamic playback speed & pre-battle URL overrides

**Files:**
- Modify: `src/pages/BattlePage/fx/player.mjs`
- Modify: `src/pages/BattlePage/session/useBattle.ts`
- Modify: `src/pages/BattlePage/route.mjs`
- Test: `src/pages/BattlePage/fx/player.test.mjs`, `src/pages/BattlePage/route.test.mjs`

**Interfaces:**
- Consumes: `auto/schema.mjs` (`AUTO_SPEEDS`).
- Produces:
  - `createPlayer(input, { reduced, timeScale })` gains `setTimeScale(nextRate: number): void`.
  - `useBattle(setup, seed, speciesName?, opts?: { timeScale?: 1 | 2 | 4 })` uses `opts.timeScale` when starting turns and calls `player.current?.setTimeScale(timeScale)` when changed mid-turn.
  - `battleUrl({ ticket, region?, auto?, speed? })` appends `&auto=0|1` and `&speed=1|2|4` when provided.
  - `autoOverridesFromUrl(search) → { enabled?: boolean, speed?: 1 | 2 | 4 }` (invalid values ignored).

- [ ] **Step 1: Write the failing tests**

- In `fx/player.test.mjs`: add test asserting `setTimeScale(4)` called mid-playback makes subsequent `update(0.1)` advance the clock by `0.4` s (and clamps negative/0 rates to `0.25`).
- In `route.test.mjs` (create if missing): test `battleUrl({ ticket: 't1', region: 'kanto', auto: true, speed: 4 })` → `/doi-khang?ticket=t1&region=kanto&auto=1&speed=4`, and `autoOverridesFromUrl` parsing valid `'0'/'1'` and `'1'/'2'/'4'` while ignoring `'yes'`, `'99'`, `''` (Review Focus #5).

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test src/pages/BattlePage/fx/player.test.mjs src/pages/BattlePage/route.test.mjs`
Expected: FAIL (`setTimeScale is not a function`, `autoOverridesFromUrl` missing).

- [ ] **Step 3: Implement changes in `fx/player.mjs`, `route.mjs`, `session/useBattle.ts`**

- `fx/player.mjs`: change `const rate` to `let rate = Math.max(0.25, timeScale)` and expose `setTimeScale(next) { rate = Math.max(0.25, Number(next) || 1) }`.
- `route.mjs`: add optional `auto`, `speed` to `battleUrl` and export `autoOverridesFromUrl(search)`.
- `session/useBattle.ts`: accept 4th parameter `opts: { timeScale?: 1 | 2 | 4 } = {}`, keep `timeScaleRef`, pass `timeScale: timeScaleRef.current` into `createPlayer`, and add `useEffect(() => { timeScaleRef.current = opts.timeScale ?? 1; player.current?.setTimeScale(timeScaleRef.current) }, [opts.timeScale])`.

- [ ] **Step 4: Run tests & typecheck**

Run: `node --test src/pages/BattlePage/fx/player.test.mjs src/pages/BattlePage/route.test.mjs && npx tsc --noEmit -p . 2>&1 | grep -c BattlePage`
Expected: tests PASS, `0` TS errors in BattlePage.

- [ ] **Step 5: Commit**

```bash
git add src/pages/BattlePage/fx/player.mjs src/pages/BattlePage/fx/player.test.mjs src/pages/BattlePage/route.mjs src/pages/BattlePage/route.test.mjs src/pages/BattlePage/session/useBattle.ts
git commit -m "feat(battle): S4 live setTimeScale in player/useBattle and auto URL overrides"
```

---

### Task 4: Account persistence — Supabase migration & client store

**Files:**
- Create: `supabase/migrations/20261125000300_battle_auto.sql`
- Create: `src/pages/BattlePage/auto/store.mjs`
- Test: `src/pages/BattlePage/auto/store.test.mjs`

**Interfaces:**
- Consumes: `auto/schema.mjs` (`defaultAutoConfig`, `sanitizeAutoConfig`).
- Produces:
  - SQL RPCs: `public.battle_auto_get() returns jsonb`, `public.battle_auto_set(p_config jsonb) returns jsonb`.
  - `AUTO_STORAGE_KEY = 'pokedex:battle-auto:v1'`
  - `readCachedAutoConfig(storage?) → AutoConfig`
  - `loadAutoConfig({ supabase?, storage? }) → Promise<AutoConfig>`
  - `saveAutoConfig({ supabase?, storage? }, config) → Promise<{ config: AutoConfig, savedRemote: boolean, error?: string }>`

- [ ] **Step 1: Write the failing test**

Create `src/pages/BattlePage/auto/store.test.mjs` testing:
- `loadAutoConfig` calls `supabase.rpc('battle_auto_get')`, sanitizes response, and writes cache to `storage`.
- When `supabase` fails or is null, falls back to cached `storage` or `defaultAutoConfig()`.
- When `storage` throws on `getItem`/`setItem`, neither `loadAutoConfig` nor `saveAutoConfig` throws (Review Focus #3).
- `saveAutoConfig` sanitizes first, writes local cache immediately, calls `battle_auto_set({ p_config })`, and on remote error still returns `{ config, savedRemote: false, error }` (Review Focus #5).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test src/pages/BattlePage/auto/store.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement migration and `src/pages/BattlePage/auto/store.mjs`**

- Write `supabase/migrations/20261125000300_battle_auto.sql`:
  - `alter table public.trainer_profiles add column if not exists battle_auto jsonb not null default '{}'::jsonb;`
  - `battle_auto_get()` and `battle_auto_set(p_config jsonb)` using `security definer set search_path = ''`, checking `auth.uid() is not null`, `jsonb_typeof(p_config) = 'object'`, `(p_config->>'v') = '1'`, `octet_length(p_config::text) <= 16384`, plus `revoke execute ... from public, anon; grant execute ... to authenticated;`.
- Apply migration to local Supabase container (`docker --context colima-supabase exec -i supabase_db_pokedex psql -U postgres -v ON_ERROR_STOP=1 < supabase/migrations/20261125000300_battle_auto.sql`) and smoke-test `battle_auto_get`/`battle_auto_set` + oversized rejection via psql.
- Implement `src/pages/BattlePage/auto/store.mjs`.

- [ ] **Step 4: Run tests & SQL smoke check**

Run: `node --test src/pages/BattlePage/auto/store.test.mjs`
Expected: PASS (0 fail) and psql smoke test confirms column, valid save/read, and oversized rejection.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261125000300_battle_auto.sql src/pages/BattlePage/auto/store.mjs src/pages/BattlePage/auto/store.test.mjs
git commit -m "feat(battle): S4 trainer_profiles.battle_auto migration, RPCs and client store"
```

---

### Task 5: Shared `AutoSetupModal` component

**Files:**
- Create: `src/pages/BattlePage/ui/AutoSetupModal.tsx`
- Modify: `src/pages/BattlePage/styles.tsx` (add `.bt-auto-*` styles, responsive for 320px + desktop, reduced-motion safe)
- Test: `src/pages/BattlePage/ui/autoUi.test.mjs`

**Interfaces:**
- Consumes: `auto/schema.mjs` (all constants, presets, `sanitizeAutoConfig`), `data/battle-data.mjs` (`MOVES`).
- Produces:
  - `<AutoSetupModal config team nameOf inBattle saving error onApplyBattle? onSaveDefault onClose />`
  - `team`: `{ uid: string, species: number, name: string, slot: 1..6, moves: { id: string }[] }[]`

- [ ] **Step 1: Write the failing test**

Create `src/pages/BattlePage/ui/autoUi.test.mjs` checking:
- `AutoSetupModal.tsx` renders `role="dialog"`, `aria-modal="true"`, handles `Escape`, exposes both A (`Theo Pokémon`) and B (`Theo vị trí đội`) scope tabs, all 3 presets, rule add/remove/reorder, and save-default action.
- `styles.tsx` defines `.bt-auto-bar`, `.bt-auto-modal`, responsive 320px single-column rule card layout, and respects `prefers-reduced-motion`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test src/pages/BattlePage/ui/autoUi.test.mjs`
Expected: FAIL (`ENOENT` on `AutoSetupModal.tsx`).

- [ ] **Step 3: Implement `AutoSetupModal.tsx` and styles**

Build a clean, compact modal using the BattlePage sticker/card aesthetic:
- Defaults row: Auto-on default toggle, `×1 / ×2 / ×4` speed buttons, replacement mode (`Lợi hệ nhất` / `Theo thứ tự đội`).
- Scope tabs: `Theo Pokémon (A)` (avatar + name picker, 4 real moves + roles) and `Theo vị trí đội (B)` (slots `1..6`, per-slot active override checkbox when in A scope, `#1..#4` + roles).
- Script move mode (`Tự tối ưu ô` / `Đứng yên`) + 3 preset buttons (`Đánh nhanh`, `Buff rồi đánh`, `Giữ vị trí & bào trạng thái`).
- Rule cards (max 12, 1 column on 320px): index, enabled checkbox, `↑`/`↓`/`✕`, turn gate selector + number input, up to 2 conditions with `+ Điều kiện`, action selector, step override selector, target selector.
- Footer: `Lưu cho trận này` (when `inBattle`) and `Lưu mặc định tài khoản` (shows inline status/error without blocking).

- [ ] **Step 4: Run test & typecheck**

Run: `node --test src/pages/BattlePage/ui/autoUi.test.mjs && npx tsc --noEmit -p . 2>&1 | grep -c BattlePage`
Expected: PASS, `0` TS errors.

- [ ] **Step 5: Commit**

```bash
git add src/pages/BattlePage/ui/AutoSetupModal.tsx src/pages/BattlePage/styles.tsx src/pages/BattlePage/ui/autoUi.test.mjs
git commit -m "feat(battle): S4 shared AutoSetupModal for A/B rule authoring and defaults"
```

---

### Task 6: Wire Map pre-battle controls & In-battle Auto controller

**Files:**
- Modify: `src/pages/MapPage/ui/InfoCard.tsx` (and `src/pages/MapPage/styles.tsx` if needed for compact `.mp-auto-row`)
- Modify: `src/pages/BattlePage/index.tsx`
- Modify: `src/pages/BattlePage/ui/GameSheet.tsx`
- Test: `src/pages/BattlePage/ui/autoUi.test.mjs` (extend with wiring checks)

**Interfaces:**
- Consumes: `auto/store.mjs`, `auto/schema.mjs`, `engine/auto.mjs`, `ui/AutoSetupModal.tsx`, `route.mjs` (`battleUrl`, `autoOverridesFromUrl`), `session/useBattle.ts`.
- Produces:
  - Map `InfoCard`: compact `[Auto] [×1|×2|×4] [⚙ Kịch bản]` strip above/beside `Thách đấu ⚔`, passing `auto` and `speed` via `battleUrl()`, plus modal launch (lazy-loading player team via `loadPlayerTeam` while allowing slot B/defaults edits immediately).
  - `GameSheet`: loads account config + applies URL overrides; renders top-corner Auto bar `[Auto] [×1|×2|×4] [⚙]`; drives auto turns (`decideAutoCommands`) and replacements (`decideAutoReplacement`) with speed-scaled timer that cleans up on speed/toggle/phase/unmount (Review Focus #1); clicking any ally cell pauses Auto with a toast; passes `timeScale` into `useBattle` and `FxStage`; tracks `lastSwitched` per slot across turns.

- [ ] **Step 1: Write the failing test**

Extend `src/pages/BattlePage/ui/autoUi.test.mjs` to assert:
- `InfoCard.tsx` passes `auto` and `speed` into `battleUrl` and renders `AutoSetupModal`.
- `GameSheet.tsx` imports `decideAutoCommands` and `decideAutoReplacement`, passes `timeScale` to both `useBattle` and `FxStage`, clears timers on effect cleanup, and turns Auto off when opening manual popup (`openFor`).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test src/pages/BattlePage/ui/autoUi.test.mjs`
Expected: FAIL on the new assertions.

- [ ] **Step 3: Implement wiring in `InfoCard.tsx`, `MapPage/styles.tsx`, `BattlePage/index.tsx`, `BattlePage/ui/GameSheet.tsx`**

- `InfoCard.tsx`: initialize `autoOn` & `speed` from `readCachedAutoConfig()` immediately (no layout shift), hydrate asynchronously from `loadAutoConfig({ supabase })`; pass `{ ticket, region, auto: autoOn, speed }` to `battleUrl`; render `AutoSetupModal` when `⚙` clicked.
- `BattlePage/index.tsx`: parse `autoOverridesFromUrl(location.search)` and pass `initialAuto` into `GameSheet`.
- `GameSheet.tsx`: manage `autoConfig`, `autoOn`, `speed`, `autoModalOpen`, `autoNotice`, `lastSwitchedRef`; pass `{ timeScale: speed }` to `useBattle` and `timeScale: speed` to `Field` `fx`; run Auto timer effects for `phase === 'choose'` (`320 / 160 / 60 ms`, `200 ms` if reduced) and `phase === 'replace'` (`Math.max(80, 350 / speed)` ms) with full cleanup; inside `openFor`, if `autoOn` is true, set `autoOn = false` and show brief notice `"Đã tạm dừng Auto"`; stop Auto when `phase === 'over'`.

- [ ] **Step 4: Run full unit test suite & typecheck**

Run: `node --test $(find src/pages/BattlePage -name "*.test.mjs") && npx tsc --noEmit -p . 2>&1 | grep -cE "BattlePage|MapPage"`
Expected: all unit tests PASS, `0` TS errors.

- [ ] **Step 5: Commit**

```bash
git add src/pages/MapPage/ui/InfoCard.tsx src/pages/MapPage/styles.tsx src/pages/BattlePage/index.tsx src/pages/BattlePage/ui/GameSheet.tsx src/pages/BattlePage/ui/autoUi.test.mjs
git commit -m "feat(battle): S4 pre-battle map controls and in-battle auto loop"
```

---

### Task 7: Browser QA & end-to-end verification

**Files:**
- Modify: `.superpowers/qa/battle-check.mjs` (add `AUTOCHECK=1` scenario)

**Interfaces:**
- Consumes: running local dev server (`http://localhost:5173`) + local Supabase (`colima-supabase`).
- Produces: verified E2E pass across desktop, 320px mobile, and reduced-motion.

- [ ] **Step 1: Add `AUTOCHECK` scenario to `.superpowers/qa/battle-check.mjs`**

Scenario verifies:
1. Open `/doi-khang?ticket=...&auto=1&speed=4`: Auto bar is visible, Auto is active, speed shows `×4`, zero horizontal scroll, CLS < 0.01.
2. Battle progresses automatically across multiple turns without manual clicks, log populates, and finishes cleanly at `.bt-result` (or after clicking an ally cell mid-battle, Auto pauses cleanly and manual popup opens).
3. Open `⚙` modal, switch between A (`Theo Pokémon`) and B (`Theo vị trí đội`), apply a preset, save default, reload page and confirm `battle_auto_get` persisted it.
4. Check `320×640`, `390×844`, `768×1024`, `1280×800`, `1440×900` + `REDUCED=1` with 0 console/page errors.

- [ ] **Step 2: Run `AUTOCHECK=1` and regression `S2CHECK=1` + full unit suite + `tsc`**

Run:
- `AUTOCHECK=1 node .superpowers/qa/battle-check.mjs auto`
- `REDUCED=1 W=320 H=640 AUTOCHECK=1 node .superpowers/qa/battle-check.mjs auto-r`
- `W=320 H=640 S2CHECK=1 node .superpowers/qa/battle-check.mjs s2-320`
- `node --test $(find src/pages/BattlePage -name "*.test.mjs")`
- `npx tsc --noEmit -p .`

Expected: 0 FAIL across all QA checks, 0 unit test failures, 0 TS errors.

- [ ] **Step 3: Inspect screenshots at 320px and 1280px (in-battle Auto bar + AutoSetupModal + Map InfoCard)**

Visually confirm no overlapping HP bars, no clipped buttons, no broken text wrapping on 320px.

- [ ] **Step 4: Commit QA script**

```bash
git add -f .superpowers/qa/battle-check.mjs
git commit -m "test(battle): S4 AUTOCHECK browser E2E verification"
```
