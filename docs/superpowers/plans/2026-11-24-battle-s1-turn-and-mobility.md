# Battle S1 — Thứ tự lượt, di chuyển và trạng thái kẹt: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mỗi Pokémon tự giải quyết "kiểm tra kẹt → đi → ra chiêu" theo thứ tự ưu tiên/Speed. Di chuyển phụ thuộc bậc tốc độ. Trạng thái kẹt có xác suất theo seed. Chiêu line xuyên thấu theo chỉ số. Mọi thay đổi HP/chỉ số/trạng thái có nguồn và lý do để S2/S3 hiển thị.

**Architecture:** Giữ cổng `stepMut(state, commands)`. Thay hai pha "đi hết → chiêu" trong `turn.mjs` bằng một hành động mỗi Pokémon. Luật mới tách ra các file nhỏ:
- `mobility.mjs`: bậc tốc độ, chi phí, đường đi.
- `gate.mjs`: kiểm tra kẹt.
- `pierce.mjs`: xuyên thấu.
- `source.mjs`: nguồn sự kiện.

`move.mjs` chỉ gọi vào các file này. Công thức sát thương gốc không đổi.

**Tech Stack:** `.mjs` thuần, `node --test`, PRNG trong `state.rng` (`engine/rng.mjs`: `nextInt`, `chance`, `shuffle`).

**Spec:** `docs/superpowers/specs/2026-11-24-battle-s1-turn-and-mobility-design.md` · Lộ trình: `docs/superpowers/specs/2026-11-24-battle-overhaul-roadmap.md`

## Global Constraints

- Engine không dùng `Math.random`, `Date`, DOM. Kết quả tái lập theo `(seed, đội, chuỗi lệnh)`. State/lệnh/sự kiện là JSON thuần.
- Công thức sát thương gốc (`computeDamage`, `calcDamage`) không đổi. Hệ số ô vẫn ở bước accuracy/other.
- Bậc tốc độ:
  - Nhanh khi Speed ≥ 1,5× trung bình Speed hiệu dụng của các đối thủ đang đấu: tối đa 2 ô, mỗi ô 10 năng lượng.
  - Chậm khi ≤ 0,67×: 1 ô, mỗi ô 30.
  - Còn lại là Vừa: 1 ô, mỗi ô 20.
  - Hệ Bay hoặc Levitate rẻ hơn một bậc (30→20, 20→10, giữ 10).
  - Bậc chốt đầu lượt. Trick Room không đảo bậc.
- Kẹt:
  - Đóng băng/Ngủ: 100% mất cả lượt.
  - Tê liệt: 25% mất cả lượt (một lần tung).
  - Trói (`volatile.trap`): 50% không đi, vẫn ra chiêu.
  - Choáng: kéo dài 2–5 lượt. Mỗi lượt 10% mất cả lượt, 25% tự đánh mình/đồng đội.
  - Rối loạn: 50% tự đánh mình/đồng đội.
  - Nghỉ (recharge): đi được, không ra chiêu.
  - Tụ lực (charging): đi được.
- Tự đánh: mục tiêu ngẫu nhiên theo seed giữa bản thân và đồng đội đang ở sân. Power 40, vật lý, không STAB, không khắc hệ.
- Melee: tầm xét theo vị trí đầu lượt (`state.aims`).
- Line/long: nhắm làn mục tiêu đứng đầu lượt, trúng con đứng đầu làn lúc kẻ bắn hành động.
- Xuyên thấu (con đứng sau cùng làn):
  - `xuyên = min(0,5; max(0; (A/D − 1) × 0,5))`. A là Công/Công ĐB hiệu dụng của kẻ bắn. D là Thủ/Thủ ĐB hiệu dụng của con đứng trước.
  - Chí mạng: bỏ buff thủ dương của con đứng trước và xuyên ×1,5 (trần 0,5).
  - Sự kiện `damage` của con sau có `reason: 'pierce'`, `shield: uid`.
- Ô đích bị chiếm lúc giải quyết: dừng ở ô cuối đi được, hoàn năng lượng phần chưa đi, phát `blocked` với `reason: 'occupied'`.
- Chỉ commit khi người dùng cho phép. Không bao giờ commit `server/dist`. Không push. Các bước "Commit" là điểm dừng cần xác nhận.
- Lệnh kiểm thử toàn bộ (mốc hiện tại 237 pass): `node --test src/pages/BattlePage/data/*.test.mjs src/pages/BattlePage/engine/*.test.mjs src/pages/BattlePage/ai/*.test.mjs src/pages/BattlePage/ui/*.test.mjs src/pages/BattlePage/fx/*.test.mjs src/pages/BattlePage/*.test.mjs`

## Quyết định của người lập plan (spec để mở)

- **Hình dạng lệnh:** `move` là `'stay'|'up'|'down'|'left'|'right'` hoặc mảng hai hướng `['left','up']` (chỉ bậc Nhanh). `legalCommands` vẫn trả `moves` (bước đơn, UI hiện tại dùng được). Thêm `paths` cho bước 2 ô và `useCost(path)` thay cho `stepUses`. `stepUses` giữ lại, tính theo chi phí 1 ô thật, để UI cũ không vỡ cho tới S2.
- **Sự kiện chặn:** `cant` được thay hoàn toàn bằng `blocked {uid, what: 'turn'|'step'|'move', reason}`. Bảng `reason`: `frz`, `slp`, `par`, `trap`, `flinch`, `confusion`, `recharge`, `occupied`. `fx/choreo.mjs` cập nhật theo.
- **Tự đánh:** xảy ra ở cổng kiểm tra, trước khi đi. Pokémon vẫn được đi, chỉ mất chiêu. Sự kiện `selfHit {uid, target, amount, reason}` thay `confusedHit`.
- **Thứ tự tung xác suất:** ngủ/băng → tê liệt → choáng → rối loạn. Tung trúng một cái là dừng, nên mỗi lượt chỉ có một lời giải thích.
- **Ngủ/băng:** giữ cơ chế đếm lượt ở `residual.mjs`, vốn đã trừ một lần mỗi lượt bất kể Pokémon làm gì. Nếu bị chữa giữa lượt (ví dụ Heal Bell của đồng đội đi trước) thì hành động bình thường.
- **Chiêu khoá (`locked`: Outrage…):** cũng được đi như recharge/charging.

## Review Focus

1. **2v2, hai đồng đội đổi chỗ cho nhau:** A bước vào ô của B, B bước sang ô khác. Nếu A đi trước thì A bị `occupied` và được hoàn năng lượng; nếu B đi trước thì cả hai đi được. Phải tất định theo seed và luôn có lý do. → Task 3.
2. **Làn nhắm đã trống khi kẻ bắn hành động** (mục tiêu đi trước, không còn ai trong làn): chiêu `miss` với `reason: 'dodged'`, không có xuyên, vẫn trừ năng lượng. → Task 5.
3. **Con đứng trước gục vì chính đòn đó:** `xuyên` tính bằng D của nó trước khi trừ HP; con sau vẫn nhận phần xuyên. → Task 5.
4. **Pokémon vừa tê liệt, vừa choáng, vừa rối loạn:** mỗi lượt có đúng một sự kiện `blocked` hoặc `selfHit`, không bao giờ hai. → Task 4.
5. **Mọi đối thủ đã gục lúc đầu lượt** (chờ thay con, 2v2): bậc tốc độ mặc định là Vừa, không chia cho 0. → Task 1.

---

### Task 1: Bậc tốc độ và chi phí bước (`mobility.mjs`)

**Files:**
- Create: `src/pages/BattlePage/engine/mobility.mjs`
- Modify: `src/pages/BattlePage/engine/constants.mjs` (thay `STEP_COST` bằng `MOBILITY`)
- Test: `src/pages/BattlePage/engine/mobility.test.mjs`

**Interfaces:**
- Consumes: `effectiveSpeed(state, c)` (`order.mjs`), `activeOf` (`state.mjs`).
- Produces:
  - `MOBILITY = { fast: { ratio: 1.5, cells: 2, cost: 10 }, slow: { ratio: 0.67, cells: 1, cost: 30 }, mid: { cells: 1, cost: 20 } }`.
  - `speedTier(state, c): 'fast'|'mid'|'slow'`: đọc `state.tiers?.[c.uid]` nếu có, nếu không thì tính.
  - `freezeTiers(state): void`: ghi `state.tiers` cho mọi Pokémon đang đấu.
  - `stepCost(state, c): number`.
  - `maxCells(state, c): 1|2`.
  - `pathCost(state, c, path: string[]): number`.
  - Giữ `export const STEP_COST = MOBILITY.mid.cost` để caller cũ chưa sửa vẫn chạy.

- [ ] **Step 1: Viết test thất bại**

```js
test('speed tier compares with the mean effective speed of the active foes', () => {
  const s = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  assert.equal(speedTier(s, A(s)), 'fast')
  assert.equal(speedTier(s, B(s)), 'slow') // 100 / 150 = 0.667 ≤ 0.67
})
test('costs per cell: fast 10, mid 20, slow 30; flying or levitate is one step cheaper', () => {
  const s = duel({ a: { stats: { spe: 100 }, types: ['flying'] }, b: { stats: { spe: 100 } } })
  assert.equal(stepCost(s, A(s)), 10)
  assert.equal(stepCost(s, B(s)), 20)
  const slow = duel({ a: { stats: { spe: 50 }, ability: 'levitate' }, b: { stats: { spe: 100 } } })
  assert.equal(stepCost(slow, A(slow)), 20)
})
test('the tier is frozen at the start of the turn and Trick Room does not flip it', () => {
  const s = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  freezeTiers(s)
  A(s).boosts.spe = -6
  s.field.trickRoom = 5
  assert.equal(speedTier(s, A(s)), 'fast')
  assert.equal(maxCells(s, A(s)), 2)
})
test('no active foe leaves every tier at mid', () => {
  const s = duel()
  B(s).fainted = true
  assert.equal(speedTier(s, A(s)), 'mid')
})
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/engine/mobility.test.mjs`
Expected: FAIL (`Cannot find module './mobility.mjs'`)

- [ ] **Step 3: Cài đặt `mobility.mjs` và `MOBILITY` trong `constants.mjs`**

Tỉ lệ được tính một lần bằng `effectiveSpeed`, bỏ qua Trick Room. Tie-break ở biên dùng `≥` / `≤`.

- [ ] **Step 4: Chạy test, xác nhận pass**, rồi chạy lệnh kiểm thử toàn bộ (vẫn 237+ pass).

- [ ] **Step 5: Commit** (chờ người dùng cho phép)

---

### Task 2: Đường đi 1–2 ô và lệnh hợp lệ

**Files:**
- Modify: `src/pages/BattlePage/engine/grid.mjs`
- Modify: `src/pages/BattlePage/engine/turn.mjs` (`legalCommands`, `validate`)
- Test: `src/pages/BattlePage/engine/grid.test.mjs`, `src/pages/BattlePage/engine/turn.test.mjs`

**Interfaces:**
- Consumes: `maxCells`, `pathCost`, `stepCost` (Task 1).
- Produces:
  - `legalPaths(state, c): string[][]`: mọi đường 1 ô (`[dir]`) và, với bậc Nhanh, 2 ô (`[d1, d2]`). Đường 2 ô phải nằm trong lưới, không quay về ô xuất phát, không đi qua ô đồng đội đang đứng đầu lượt, và đủ năng lượng.
  - `legalMoves(state, c)` vẫn trả bước đơn + `'stay'`.
  - `normalizePath(move): string[]` (`'stay'` → `[]`, chuỗi → `[dir]`).
  - `legalCommands` trả thêm `paths` và `costOf(path)`. `stepUses` tính theo `stepCost` thật.
  - Đóng băng/ngủ **không** còn chặn chọn bước (sẽ xét lúc giải quyết).
  - Recharge/charging/locked trả `moves` đầy đủ thay vì chỉ `['stay']`.

- [ ] **Step 1: Viết test thất bại**

```js
test('a fast Pokémon may choose a two-cell path; a mid one may not', () => {
  const s = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  assert.ok(legalPaths(s, A(s)).some((p) => p.length === 2))
  assert.ok(legalPaths(s, B(s)).every((p) => p.length <= 1))
})
test('a two-cell step is accepted as a command and costs both cells', () => {
  const s = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  const e0 = A(s).energy
  const path = legalPaths(s, A(s)).find((p) => p.length === 2)
  stepMut(s, [{ uid: 'a', move: path }, { uid: 'b' }])
  assert.equal(A(s).energy, Math.min(100, e0 - 20 + 20)) // −2×10, then +20 regen
})
test('a frozen or sleeping Pokémon can still choose a step; a recharging one can step', () => {
  const s = duel()
  A(s).statuses.frz = 3
  B(s).volatile.recharge = 1
  assert.ok(legalCommands(s, 'a').moves.includes('left'))
  assert.ok(legalCommands(s, 'b').moves.includes('left'))
})
test('a path through an ally\'s start cell is illegal', () => { /* 2v2, ally ở ô giữa đường; assert path không có trong legalPaths */ })
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/engine/grid.test.mjs src/pages/BattlePage/engine/turn.test.mjs`
Expected: FAIL (`legalPaths is not a function`)

- [ ] **Step 3: Cài đặt**

`validate` dùng `normalizePath`. Ô cuối của đường được dùng để kiểm tra trùng ô (`finalCells`). Năng lượng phải đủ cho `costOf(path) + energyCost chiêu`.

- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ, sửa test cũ chỉ khi nó khẳng định luật đã đổi**

Ví dụ test "frozen cannot step" đổi thành "frozen chooses a step, loses the turn" (Task 4). Ghi rõ mỗi test bị sửa trong commit message.

- [ ] **Step 5: Commit**

---

### Task 3: Một hành động mỗi Pokémon (kẹt → đi → chiêu)

**Files:**
- Modify: `src/pages/BattlePage/engine/turn.mjs` (`stepMut`), `src/pages/BattlePage/engine/order.mjs` (`orderActions`), `src/pages/BattlePage/engine/grid.mjs` (`applyPath`)
- Test: `src/pages/BattlePage/engine/order.test.mjs`, `src/pages/BattlePage/engine/turn.test.mjs`

**Interfaces:**
- Consumes: `freezeTiers`, `pathCost` (Task 1), `normalizePath` (Task 2), `gate` (Task 4: trong task này viết stub luôn trả `{ step: true, move: true, events: [] }`).
- Produces:
  - Action `{ uid, phase: -1|0, priority, switch?, path, use? }`. Phase -1 là đổi con, 0 là hành động. Priority lấy từ chiêu đã chọn, 0 nếu không có chiêu.
  - `orderActions` sắp xếp: phase → priority → speed (Trick Room đảo) → shuffle theo seed.
  - `applyPath(state, c, path, events): { moved: number }`: đi từng ô. Ô bị chiếm thì dừng, hoàn năng lượng phần chưa đi, phát `blocked {uid, what: 'step', reason: 'occupied'}`. Mỗi ô đã đi phát một `step`.
  - `stepMut` gọi `freezeTiers` ngay sau `state.aims`.

- [ ] **Step 1: Viết test thất bại**

```js
test('the faster Pokémon steps out of the lane before the slower one shoots: the shot misses as dodged', () => {
  const s = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  const ev = stepMut(s, [{ uid: 'a', move: 'left' }, { uid: 'b', use: { move: 'water-gun', target: 'a' } }])
  assert.ok(has(ev, 'miss', { uid: 'b', reason: 'dodged' }))
})
test('the slower Pokémon cannot outrun a faster shooter', () => {
  const s = duel({ a: { stats: { spe: 100 } }, b: { stats: { spe: 150 } } })
  const ev = stepMut(s, [{ uid: 'a', move: 'left' }, { uid: 'b', use: { move: 'water-gun', target: 'a' } }])
  assert.ok(dealt(ev, 'a') > 0)
})
test('each Pokémon steps then uses its move before the next one acts', () => {
  // event order: step(a) → move(a) → step(b) → move(b) when a is faster
})
test('swapping allies: the outcome depends only on the seed and a failed step refunds and explains', () => {
  // 2v2; a bước vào ô của a2, a2 bước ra; chạy seed 1..20 hai lần, so sánh JSON event giống nhau;
  // khi có blocked occupied thì năng lượng a không bị trừ phần bước
})
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/engine/turn.test.mjs src/pages/BattlePage/engine/order.test.mjs`
Expected: FAIL (lượt cũ giải quyết hết bước trước, nên con chậm vẫn né được)

- [ ] **Step 3: Cài đặt**

Vòng lặp hành động: gọi `gate` → nếu `step` thì `applyPath` → nếu `move` và có `use` thì `useMove`. Giữ `state.plans`, `state.acted`, `state.swapped`, `state.streak` (dùng ô ngang đầu tiên của path).

- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ.** Sửa các test giả định "đi hết trước chiêu", ghi tên từng test vào commit message.

- [ ] **Step 5: Commit**

---

### Task 4: Cổng kiểm tra kẹt (`gate.mjs`)

**Files:**
- Create: `src/pages/BattlePage/engine/gate.mjs`
- Modify:
  - `src/pages/BattlePage/engine/move.mjs`: bỏ phần sleep/frz/flinch/confusion/par khỏi `canAct`, giữ lại `sleep-talk`/`defrost`; recharge phát `blocked`.
  - `src/pages/BattlePage/engine/move.mjs:189`: flinch đặt thời lượng.
  - `src/pages/BattlePage/engine/residual.mjs`: đếm lùi flinch, phát `cure` khi hết.
  - `src/pages/BattlePage/engine/turn.mjs`: bỏ `delete c.volatile.flinch`.
  - `src/pages/BattlePage/fx/choreo.mjs`: xử lý `blocked`, `selfHit`.
- Test: `src/pages/BattlePage/engine/gate.test.mjs`

**Interfaces:**
- Consumes: `hasStatus` (`statuses.mjs`), `chance`/`nextInt`/`shuffle` (`rng.mjs`), `computeDamage`, `damageTo`.
- Produces:
  - `gate(state, c, events): { step: boolean, move: boolean }`.
  - `GATE = { par: 25, trapStep: 50, flinchLose: 10, flinchSelf: 25, confusionSelf: 50, flinchTurns: [2, 5] }`.
  - Sự kiện `blocked {uid, what, reason}`.
  - Sự kiện `selfHit {uid, target, amount, reason: 'flinch'|'confusion'}`.
  - Sự kiện `cure {uid, status: 'flinch'}`.

Luật (thứ tự, dừng ở cái đầu tiên trúng):

| Điều kiện | Kết quả |
|---|---|
| `slp`, trừ khi chiêu là `sleep-talk` | `{false, false}`, `blocked turn slp` |
| `frz`, trừ khi chiêu có cờ `defrost` | `{false, false}`, `blocked turn frz`. Defrost: chữa băng rồi đi tiếp |
| `par` + tung 25% | `blocked turn par` |
| `flinch`: tung `r = nextInt(100)` | `r < 10`: `blocked turn flinch`. `r < 35`: `selfHit`, `{step: true, move: false}` |
| `confusion` + tung 50% | `selfHit`, `{step: true, move: false}` |
| `trap > 0` + tung 50% | `blocked step trap`, vẫn ra chiêu |

Recharge: `{step: true, move: false}`, `blocked move recharge`.

- [ ] **Step 1: Viết test thất bại**

```js
const rateOf = (setup, pred, n = 400) => rate(n, (seed) => { const s = duel({ seed }); setup(s); return pred(stepMut(s, [{ uid: 'a', move: 'left', use: { move: 'tackle', target: 'b' } }, { uid: 'b' }])) })
test('frozen or asleep: the whole turn is lost, every time, with the reason', () => {
  assert.equal(rateOf((s) => (A(s).statuses.frz = 3), (ev) => has(ev, 'blocked', { uid: 'a', what: 'turn', reason: 'frz' }) && !has(ev, 'step', { uid: 'a' })), 1)
})
test('paralysis loses the whole turn about 25% of the time', () => {
  const r = rateOf((s) => (A(s).statuses.par = 7), (ev) => has(ev, 'blocked', { uid: 'a', what: 'turn', reason: 'par' }))
  assert.ok(r > 0.18 && r < 0.32, r)
})
test('a trapped Pokémon fails its step about half the time but still attacks', () => {
  const r = rateOf((s) => (A(s).volatile.trap = 5), (ev) => has(ev, 'blocked', { what: 'step', reason: 'trap' }) && dealt(ev, 'b') > 0)
  assert.ok(r > 0.42 && r < 0.58, r)
})
test('confusion hits itself or an ally about half the time; the step still happens', () => { /* ~0.5, có step(a) */ })
test('flinch lasts 2–5 turns and ends with a cure event', () => { /* duyệt seed 1..50: số lượt có flinch ∈ [2,5], có cure flinch */ })
test('flinch: ~10% lose the turn, ~25% self-hit', () => { /* hai tỉ lệ */ })
test('a recharging Pokémon steps but does not attack', () => { /* blocked move recharge + step(a) */ })
test('paralysed, flinched and confused at once: at most one blocked or selfHit per turn', () => {
  // seed 1..200: số sự kiện blocked(what turn)+selfHit của 'a' trong một lượt ≤ 1
})
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/engine/gate.test.mjs`
Expected: FAIL (`Cannot find module './gate.mjs'`)

- [ ] **Step 3: Cài đặt `gate.mjs`, thay stub Task 3, xoá luật cũ trong `canAct`**

Mục tiêu tự đánh: `shuffle(state.rng, [c, ...đồng đội sống ở sân])[0]`. Sát thương: `computeDamage` với power 40, `atk` = Công hiệu dụng của c, `def` = Thủ hiệu dụng của mục tiêu.

- [ ] **Step 4: Cập nhật `choreo.mjs` (`textFor`, beat) cho `blocked`/`selfHit`. Chạy lệnh kiểm thử toàn bộ.**

- [ ] **Step 5: Commit**

---

### Task 5: Melee theo vị trí đầu lượt và xuyên thấu line (`pierce.mjs`)

**Files:**
- Create: `src/pages/BattlePage/engine/pierce.mjs`
- Modify:
  - `src/pages/BattlePage/engine/grid.mjs`: `spatialFactors` cho melee dùng vị trí đầu lượt qua `ctx.from` và `ctx.aim`.
  - `src/pages/BattlePage/engine/move.mjs`: `pickTargets` trả thêm `behind` cho line/long; `damagingHit` gọi xuyên.
- Test: `src/pages/BattlePage/engine/pierce.test.mjs`

**Interfaces:**
- Consumes: `calcDamage`, `modifyStat`, `applyStage`, `damageTo`.
- Produces:
  - `pierceFactor(state, user, move, front, crit): number` trong [0, 0.5].
  - `behindInLane(state, user, lane, front): Combatant[]`: các con cùng phe với `front`, cùng làn, cột lớn hơn.
  - Sự kiện `damage {uid, amount, by, reason: 'pierce', shield: front.uid}`.

- [ ] **Step 1: Viết test thất bại**

```js
test('pierce factor follows (A/D − 1) × 0.5, capped at 0.5', () => {
  const s = duel({ mode: '2v2', a: { stats: { atk: 300 } }, b: { stats: { def: 300 } }, extraA: [{}], extraB: [{}] })
  assert.equal(pierceFactor(s, A(s), MOVES['tackle'], B(s), false), 0)
  A(s).stats.atk = 450
  assert.equal(pierceFactor(s, A(s), MOVES['tackle'], B(s), false), 0.25)
  A(s).stats.atk = 600; B(s).stats.def = 200
  assert.equal(pierceFactor(s, A(s), MOVES['tackle'], B(s), false), 0.5)
})
test('a crit ignores the front\'s defensive boosts and multiplies the factor by 1.5', () => {
  // atk 450, def 300, def +2 → không crit: 0 ; crit: 0.375
})
test('the Pokémon behind in the lane takes a pierce share; the front takes the full hit', () => {
  // 2v2, b2 đứng sau b cùng làn; water-gun vào b; có damage reason pierce cho b2 với shield 'b'
})
test('when the front faints from the hit the back still takes the share computed from the front\'s defence', () => { /* b hp 1 */ })
test('melee reach uses the start-of-turn cells: a faster target that steps away is still hit', () => {
  // a tốc độ 150 đứng trong tầm, lùi 2 ô; b dùng tackle → trúng
})
test('melee out of reach at the start of the turn fails without spending energy', () => { /* miss outOfReach, energy b không đổi trước regen */ })
test('an emptied aimed lane misses as dodged and nobody takes pierce damage', () => { /* Review Focus 2 */ })
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/engine/pierce.test.mjs`
Expected: FAIL (`Cannot find module './pierce.mjs'`)

- [ ] **Step 3: Cài đặt**

Phần xuyên cho mỗi con sau = `Math.floor(calcDamage(state, user, move, back, spBack, {crit, rand}) * factor)`, dùng chung `crit`/`rand` với đòn chính. Bỏ qua nếu bằng 0 hoặc khắc hệ bằng 0. Áp dụng cho chiêu `line`/`long` gây sát thương, kể cả đa đòn (mỗi đòn).

- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ**

- [ ] **Step 5: Commit**

---

### Task 6: Nguồn và lý do cho mọi sự kiện thay đổi (`source.mjs`)

**Files:**
- Create: `src/pages/BattlePage/engine/source.mjs`
- Modify: `effects.mjs` (`damageTo`, `chip`, `healTo`, `inflictStatus`, `cureStatus`, `applyBoosts`), và mọi caller thiếu nguồn trong `move.mjs`, `residual.mjs`, `items.mjs`, `abilities.mjs`, `field.mjs`, `special*.mjs`, `entry.mjs`, `lingering.mjs`
- Test: `src/pages/BattlePage/engine/source.test.mjs`

**Interfaces:**
- Produces:
  - `src(kind, id): { kind, id }`, với `kind ∈ 'move'|'ability'|'item'|'terrain'|'weather'|'side'|'status'|'volatile'|'field'`.
  - `sourceOfCause(state, c, cause: string): Source`: ánh xạ các `cause` hiện có (`brn`, `psn`, `tox`, `sandstorm`, `hail`, `trap`, `leechseed`, `recoil`, `confusion`, `spiky`…) sang `Source`.
  - Mọi sự kiện `heal`, `damage` (có `cause` hoặc `by`), `boost`, `status`, `cure` mang trường `source`.
  - `boost` thêm `factor`, là hệ số thực sau đổi bậc. Chỉ số thường: `(2+n)/2` hoặc `2/(2−n)`. Chính xác/né: `(3+n)/3` hoặc `3/(3−n)`. Ví dụ Công +1 → `1.5`.

- [ ] **Step 1: Viết test thất bại**

```js
test('every heal, damage, boost, status and cure event across every move names its source', () => {
  // dùng lại khung của allMoves.test.mjs: mọi id trong MOVES, 1v1 và 2v2, 3 lượt;
  // gom sự kiện t ∈ {heal, damage, boost, status, cure}; assert e.source?.kind && e.source?.id, kèm id chiêu trong thông báo lỗi
})
test('Grassy Terrain healing is sourced to the terrain', () => { /* heal.source = {kind:'terrain', id:'grassy'} */ })
test('a +1 attack boost reports factor 1.5; −1 evasion reports 0.75', () => {})
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/engine/source.test.mjs`
Expected: FAIL, liệt kê các sự kiện thiếu `source`

- [ ] **Step 3: Cài đặt.** Thêm tham số `source` vào các helper trong `effects.mjs`, rồi sửa caller cho tới khi test quét không còn lỗi.

- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ**

- [ ] **Step 5: Commit**

---

### Task 7: `clear-smog`, `spectral-thief` và quét chiêu tác động chỉ số

**Files:**
- Modify: `src/pages/BattlePage/engine/special-damage.mjs`
- Test: `src/pages/BattlePage/engine/statMoves.test.mjs`

**Interfaces:**
- Consumes: `SPECIAL` hook `after: (ctx) => void` (như `u-turn`); `ctx.hit` là số đòn đã trúng, `ctx.target`.
- Produces:
  - `clear-smog`: nếu trúng và mục tiêu còn sống, đặt mọi bậc của mục tiêu về 0. Phát `volatile {name: 'clearsmog'}` và `boost` với `source = {kind: 'move', id: 'clear-smog'}`.
  - `spectral-thief`: trước khi tính sát thương, chuyển mọi bậc dương của mục tiêu sang người dùng (cộng dồn, trần +6). Mục tiêu về 0. Phát `boost` cho cả hai.

- [ ] **Step 1: Viết test thất bại**

```js
test('Clear Smog resets every stage of the target it hits', () => {})
test('Spectral Thief steals positive stages before dealing damage (the stolen attack boost counts)', () => {})
test('every move whose data changes stats, the field, abilities or items is handled', () => {
  // nhóm: effect.boosts|selfBoosts|copyBoosts|pseudoWeather|sideCondition|weather|terrain, secondary có boosts,
  // và danh sách tên: power-swap guard-swap heart-swap speed-swap power-split guard-split power-trick psych-up topsy-turvy haze
  // belly-drum strength-sap skill-swap role-play simple-beam worry-seed gastro-acid trick switcheroo entrainment clear-smog spectral-thief
  // assert: mỗi chiêu dùng trong một lượt thật tạo ít nhất một sự kiện boost|field|weather|terrain|volatile|status|ability|item, hoặc nằm trong HANDLED
})
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/engine/statMoves.test.mjs`
Expected: FAIL ở 2 test chiêu (bậc không đổi)

- [ ] **Step 3: Cài đặt hai handler.** Nếu test quét lộ thêm chiêu không có sự kiện, viết handler cho chiêu đó theo luật chính thức (`docs/superpowers/research/2026-11-14-battle-mechanics.md`, Showdown `7e74376`).

- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ**

- [ ] **Step 5: Commit**

---

### Task 8: Lớp dữ liệu ước tính (`preview.mjs`)

**Files:**
- Modify: `src/pages/BattlePage/engine/preview.mjs`
- Test: `src/pages/BattlePage/engine/preview.test.mjs`

**Interfaces:**
- Consumes: `stepCost`, `pathCost`, `speedTier` (Task 1), `legalPaths` (Task 2), `pierceFactor` (Task 5), `initiative` (sẵn có).
- Produces:
  - `previewMove(state, uid, use, path: string|string[] = 'stay')`: chi phí bước theo `pathCost`, ô sau khi đi hết path.
  - `incoming(state, uid, path)` trả `{ threats, dodged, actsFirst, worst }`:
    - `dodged` chỉ đúng khi Pokémon hành động trước kẻ bắn (theo `initiative`) **và** rời làn.
    - `worst = { foe, move, max }`: sát thương tối đa (`rand` 0, không crit) mà một đối thủ có thể gây vào ô đích bằng mọi chiêu hợp lệ. Tính cả xuyên nếu có đồng đội đứng trước.
    - `stuck = { chance, reason }` từ bảng `GATE`. Ngủ/băng là 100.
  - `speedTier` re-export cho UI.

- [ ] **Step 1: Viết test thất bại**

```js
test('incoming: stepping out of the lane dodges only when this Pokémon acts first', () => {})
test('incoming.worst is the max over every legal foe move into the destination cell', () => {
  // so với max calcDamage(rand 0) tự tính cho từng chiêu của b
})
test('the preview\'s expected range matches what the engine deals over the 16 rolls', () => {
  // seed 1..40: sát thương thực tế (không crit) ∈ [expected.min, expected.max]
})
test('preview reports a 25% stuck chance for paralysis and 100 for sleep', () => {})
test('a two-cell path costs 20 energy for a fast Pokémon in the preview', () => {})
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/engine/preview.test.mjs`
Expected: FAIL

- [ ] **Step 3: Cài đặt**

- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ**

- [ ] **Step 5: Commit**

---

### Task 9: AI, UI tối thiểu và cân bằng

**Files:**
- Modify:
  - `src/pages/BattlePage/ai/policy.mjs` (`STEP_COST` → `stepCost`, thêm đường 2 ô)
  - `src/pages/BattlePage/ai/search.mjs` (`mixUp` dùng `legalPaths`)
  - `src/pages/BattlePage/ui/commands.mjs`, `src/pages/BattlePage/ui/GameSheet.tsx` (chỉ đổi chi phí bước thành `stepCost`; nhập lệnh 2 ô thuộc S2)
- Modify spec cũ: `docs/superpowers/specs/2026-11-14-pokemon-battle-design.md`:
  - §3.2: 3×5 → 3×3, hai pha → một hành động/Pokémon, trỏ tới spec S1.
  - §12.1: dòng confusion/flinch trỏ tới S1.
- Test: `src/pages/BattlePage/ai/search.test.mjs`, `src/pages/BattlePage/ai/levels.test.mjs`

**Interfaces:**
- Consumes: mọi thứ ở Task 1–8.
- Produces: AI chọn được path 2 ô khi Nhanh. Thước đo cân bằng được in ra.

- [ ] **Step 1: Viết test thất bại**

```js
test('a fast AI Pokémon sometimes chooses a two-cell path', () => {})
test('the AI never issues an illegal command under the new order (500 seeded turns, 1v1 and 2v2)', () => {})
test('balance: the always-dodge strategy wins under 60% against the hard AI over 200 games', () => {
  // trước đó 68%; nếu vẫn ≥ 60%, chỉnh AI_DODGE_RATE / MOBILITY trong constants và ghi số đo vào commit message
})
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/ai/*.test.mjs`
Expected: FAIL (AI chưa sinh path 2 ô)

- [ ] **Step 3: Cài đặt AI và sửa UI tối thiểu**, cập nhật spec cũ.

- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ, rồi `npx tsc --noEmit -p .`**, rồi mở `/battle` bằng `yarn dev` và đánh 3 lượt: không có lỗi console, sự kiện `blocked` hiện chữ.

- [ ] **Step 5: Commit**
