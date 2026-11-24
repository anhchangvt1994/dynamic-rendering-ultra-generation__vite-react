# Battle S2 — Ước tính theo ô, giải thích và nhật ký trận: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mỗi ô đi được hiện thanh gây/nhận và lý do, người chơi bấm ô đích (kể cả đi 2 ô), mọi trượt/kẹt/buff/hồi máu có giải thích, và có nhật ký trận dạng chat.

**Architecture:** Mọi số liệu do engine trả về (`previewMove`, `incoming`, `legalPaths`). Các hàm thuần mới:
- `ui/cellPreview.mjs`: gom số liệu cho từng ô.
- `ui/fieldView.mjs`: thêm `pathTo`.
- `ui/logModel.mjs`: dựng các bong bóng nhật ký từ sự kiện.

Mỗi hàm có test `node --test`. Component React (`Field`, `CellBars`, `CellDetail`, `BattleLog`) chỉ hiển thị kết quả của các hàm này. Lựa chọn của người chơi đổi từ `dir: string` sang `path: string[]`.

**Tech Stack:** React 19 + styled-components (`src/pages/BattlePage/styles.tsx`), `.mjs` thuần, `node --test`, script QA trình duyệt `.superpowers/qa/battle-check.mjs`.

**Spec:** `docs/superpowers/specs/2026-11-24-battle-s2-cell-preview-and-log-design.md` · S1: `docs/superpowers/specs/2026-11-24-battle-s1-turn-and-mobility-design.md`

## Global Constraints

- UI không tự tính số liệu. Mọi con số lấy từ `previewMove`, `incoming`, `legalPaths`, `GATE` và trường `source`/`reason` của sự kiện.
- Hiển thị tốt ở 320×640, 390×844, 768×1024, 1280×800 và 1440×900. Không cuộn ngang. Không CLS khi thanh hoặc dải chi tiết thay đổi. Tôn trọng `prefers-reduced-motion`.
- Chữ tiếng Việt. Tên chiêu và ability giữ tiếng Anh như hiện tại.
- Tên sự kiện và hằng số dùng chung phải là constant được export, không lặp chuỗi.
- Nhật ký trận:
  - Avatar luôn ở bên trái. Bong bóng phe ta màu xanh, đối thủ màu đỏ.
  - Mỗi lần ra tay là một bong bóng. Sự kiện cuối lượt gom thành bong bóng "Cuối lượt" theo từng Pokémon.
  - Bộ lọc: Tất cả / Phe ta / Đối thủ.
  - Tối đa 200 lượt.
  - Bong bóng chỉ hiện khi lần ra tay đó đã phát xong. Bấm "bỏ qua" thì đổ hết phần còn lại vào nhật ký.
- Ước tính tính lại chỉ khi đổi Pokémon hoặc đổi chiêu, mỗi lần dưới 16ms. Nếu vượt quá thì để `worst` của các ô đi 2 bước được tính lười.
- Chỉ commit khi người dùng cho phép. Không bao giờ commit `server/dist`. Không push.
- Lệnh kiểm thử toàn bộ (mốc hiện tại 467 pass): `cd src/pages/BattlePage && node --test data/*.test.mjs engine/*.test.mjs ai/*.test.mjs ui/*.test.mjs fx/*.test.mjs session/*.test.mjs *.test.mjs`. Thêm `npx tsc --noEmit -p .` ở thư mục gốc repo.

## Review Focus

1. **Pokémon bị kẹt 100% (ngủ, đóng băng):** không có ô nào chọn được, chỉ được đứng yên. Ô hiện "🔒 Ngủ" hoặc "🔒 Băng", không có thanh xanh. → Task 3.
2. **Mục tiêu đang chọn đã gục giữa lượt (2v2):** thanh xanh đổi sang đối thủ còn sống đầu tiên, không crash vì `target` là null. → Task 3.
3. **Bấm "bỏ qua" khi đang phát lượt:** nhật ký nhận đủ mọi lần ra tay, không trùng, không thiếu. → Task 6.
4. **Chữ dài trong dải chi tiết ở màn 320px** (ví dụ "Earthquake của Mega Gyarados" với tên dài nhất trong data): bị cắt bằng "…", chiều cao dải không đổi. → Task 5.
5. **Pokémon bậc Nhanh ở góc lưới:** chỉ hiện những ô 2 bước nằm trong lưới. Ô đồng đội đang đứng có nhãn cảnh báo. → Task 2.

---

### Task 1: Engine — `incoming` tính đồng đội che, `previewMove.effects`, `chance` khi trượt

**Files:**
- Modify: `src/pages/BattlePage/engine/preview.mjs`, `src/pages/BattlePage/engine/move.mjs` (hàm `miss` thêm `chance` khi `reason === 'accuracy'`), `src/pages/BattlePage/engine/turn.mjs` (`stepUses` theo đường đi)
- Test: `src/pages/BattlePage/engine/preview.test.mjs`, `src/pages/BattlePage/engine/turn.test.mjs`

**Interfaces:**
- Consumes:
  - `lineTarget(state, attacker, lane)`, `normalizePath` (`grid.mjs`).
  - `behindInLane`, `pierceFactor` (`pierce.mjs`).
  - `boostFactor` (`source.mjs`).
- Produces:
  - `incoming(state, uid, path).worst` có thêm `shield: uid | null`. Khi một đồng đội đứng trước trong làn, chiêu bắn thẳng chỉ gây `floor(calcDamage × pierceFactor(...))`.
  - `previewMove(...).effects: Array<{ kind: 'boost'|'status'|'volatile'|'field'|'weather'|'terrain'|'heal', stat?, stages?, factor?, status?, id?, self: boolean }>`. Lấy từ `MOVES[id].effect` (`boosts`, `selfBoosts`, `status`, `volatile`, `pseudoWeather`, `sideCondition`, `weather`, `terrain`) và `move.heal`.
  - `previewMove(...).others: Array<{ uid, min, max, pierce: boolean }>`: các đối thủ khác bị trúng (chiêu vùng, xuyên).
  - Sự kiện `miss` có `reason: 'accuracy'` mang thêm `chance` (0–100, đã làm tròn).
  - `legalCommands(...).stepUsesFor(path): Use[]`: các chiêu còn trả được năng lượng sau khi đi `path`.

- [ ] **Step 1: Viết test thất bại**

```js
test('incoming: an ally standing in front of this Pokémon in its lane takes the straight shot; this one only takes the pierce share', () => {
  // 2v2: a2 at (1,0), a at (1,1), b fires water-gun down lane 1; spa of b = 100, spd of a2 = 300
  // assert incoming(s,'a','stay').worst.shield === 'a2' and worst.max === 0 (pierce factor 0) for line moves
})
test('previewMove lists what a status move does: Swords Dance is atk +2 ×2 on itself', () => {
  // assert.deepEqual(previewMove(s,'a',{move:'swords-dance',target:null}).effects, [{ kind:'boost', stat:'atk', stages:2, factor:2, self:true }])
})
test('every status move the player could own reports at least one effect', () => {
  // mọi id trong MOVES có cls === 'status' và !unsupported: effects.length > 0, hoặc id ∈ HANDLED (đặc biệt) với effects = [{ kind:'volatile', id, self }]
})
test('a spread move lists the other foes it hits', () => { /* 2v2 earthquake: others có cả b2 */ })
test('a miss on accuracy carries the chance', () => { /* tìm seed có miss accuracy với 'focus-blast'; e.chance === 70 */ })
test('stepUsesFor charges every cell of the path', () => {
  // fast a, energy 40, flamethrower cost 15: stepUsesFor(['left','up']) gồm flamethrower; energy 30 → không gồm
})
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/engine/preview.test.mjs src/pages/BattlePage/engine/turn.test.mjs`
Expected: FAIL (`worst.shield` undefined, `effects` undefined, `stepUsesFor is not a function`)

- [ ] **Step 3: Cài đặt.** Chiêu có trong `HANDLED` mà không có `effect` thì trả về `[{ kind: 'volatile', id: move.id, self: isSelfTarget(move) }]`.

- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ, xác nhận pass**

- [ ] **Step 5: Commit**

---

### Task 2: `pathTo` (chọn ô đích)

**Files:**
- Modify: `src/pages/BattlePage/ui/fieldView.mjs` (`cellsOf` đánh dấu ô 2 bước, thêm `pathTo`, bỏ `targetCell`/`DIRS` riêng mà dùng `cellAfterPath`)
- Test: `src/pages/BattlePage/ui/fieldView.test.mjs`

**Interfaces:**
- Consumes: `legalPaths`, `cellAfterPath` (`engine/grid.mjs`), `threatLanes` (`engine/preview.mjs`).
- Produces:
  - `pathTo(state, uid, cell: {lane, col}): string[] | null`. Trả `[]` khi ô đích là ô đang đứng.
  - Khi nhiều đường cùng tới một ô, chọn theo thứ tự:
    1. Đường không đi qua làn nằm trong `threatLanes(state, side)`. Ô giữa của đường không thuộc làn đó, trừ khi chính ô đích thuộc làn đó.
    2. Đường đi ngang (`left`/`right`) trước.
    3. Thứ tự hướng `up, down, left, right` cho bước đầu.
  - `cellsOf(...)` trả thêm cho mỗi ô: `path: string[] | null`, `steps: 0|1|2`, `allyHere: boolean`.

- [ ] **Step 1: Viết test thất bại**

```js
test('pathTo: one step, two steps for a fast Pokémon, null when unreachable', () => {})
test('pathTo prefers a route that does not cross a threatened lane, then sideways first', () => {})
test('a fast Pokémon in a corner only gets two-step cells inside the grid; an ally cell is flagged', () => {})
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/ui/fieldView.test.mjs`
Expected: FAIL (`pathTo is not a function`)

- [ ] **Step 3: Cài đặt**

- [ ] **Step 4: Chạy test, xác nhận pass**

- [ ] **Step 5: Commit**

---

### Task 3: `cellPreview` (dữ liệu cho thanh và dải chi tiết)

**Files:**
- Create: `src/pages/BattlePage/ui/cellPreview.mjs`
- Test: `src/pages/BattlePage/ui/cellPreview.test.mjs`

**Interfaces:**
- Consumes: `previewMove`, `incoming` (Task 1), `pathTo`/`cellsOf` (Task 2), `GATE`.
- Produces:
  - `cellPreviews(state, uid, { move, target }): Map<"lane:col", CellPreview>`.
  - `CellPreview = { path, steps, energy, affordable, deal: { min, max, pct } | null, effects, others, take: { max, pct, move, foe, shield }, stuck: { chance, reason } | null, blockedAll: boolean, allyHere: boolean, reason: { code, text } }`
    - `pct` là phần trăm HP hiện tại, làm tròn, nằm trong [0, 100].
    - `deal` là null khi chiêu là chiêu trạng thái hoặc chưa chọn chiêu.
    - `reason.code` lấy một trong: `stuck`, `dodge`, `noDodge`, `shield`, `outOfReach`, `energy`, `none`. Ưu tiên theo thứ tự trong spec §4, kèm `energy` khi `!affordable`.
  - `REASON_TEXT`: export đối tượng chứa chữ mẫu tiếng Việt cho từng `code`, có chỗ điền tên chiêu và tên Pokémon. Ví dụ: `'Bạn nhanh hơn → rời làn kịp, né {move}'`, `'{foe} nhanh hơn → không kịp né'`, `'Được {ally} che, chỉ nhận phần xuyên'`, `'Ngoài tầm cận chiến từ đầu lượt'`, `'{status}: {chance}% mất cả lượt'`, `'⚡ Thiếu năng lượng cho {move}'`.
  - Mục tiêu đã gục hoặc là null: dùng đối thủ còn sống đầu tiên. Nếu không còn đối thủ nào thì `deal` là null.
  - Bị kẹt 100%: chỉ còn ô đứng yên, `blockedAll` là true.

- [ ] **Step 1: Viết test thất bại**

```js
test('each reachable cell carries deal and take as % of current HP from the engine numbers', () => {
  // so pct với previewMove/incoming tự gọi
})
test('a status move hides deal and lists its effects', () => {})
test('asleep: only the current cell, blockedAll, reason stuck with chance 100', () => {})
test('the targeted foe fainted: the bar measures the first living foe', () => {})
test('reason priority: stuck beats dodge beats shield; not enough energy marks the cell unaffordable', () => {})
test('nine cells for a fast Pokémon compute in under 16 ms', () => { /* performance.now(), trung bình 20 lần */ })
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/ui/cellPreview.test.mjs`
Expected: FAIL (`Cannot find module './cellPreview.mjs'`)

- [ ] **Step 3: Cài đặt**

- [ ] **Step 4: Chạy test, xác nhận pass**

- [ ] **Step 5: Commit**

---

### Task 4: Lựa chọn đổi sang đường đi + bấm ô đích

**Files:**
- Modify:
  - `src/pages/BattlePage/ui/GameSheet.tsx`: `Choice.dir` → `Choice.path: string[]`; `chooseDir` → `choosePath`; `onCell` gọi `pathTo`; `submit` truyền `move: path`.
  - `src/pages/BattlePage/ui/commands.mjs`: `commandsForPlayer` nhận `path`; kiểm tra năng lượng theo `stepCosts × path.length`; trùng ô xét theo ô cuối đường.
  - `src/pages/BattlePage/ui/CommandBar.tsx`: bấm lại cùng hướng khi bậc Nhanh thì thành 2 bước; nhãn `aria-label` lấy chi phí thật.
  - `src/pages/BattlePage/ui/BattlePopup.tsx`, `src/pages/BattlePage/ui/MoveDeck.tsx`: nhận `path` thay `dir`.
- Test: `src/pages/BattlePage/ui/commands.test.mjs`

**Interfaces:**
- Consumes: `pathTo` (Task 2), `legalCommands(...).stepUsesFor` (Task 1).
- Produces:
  - `commandsForPlayer(player, foes, orders, legalPaths?, legalSwitches?, stepCosts?)`, trong đó `orders[uid] = { path, move, target, switch? }`. Lệnh trả về có `move: path` (mảng, `[]` nghĩa là đứng yên).
  - `nextPath(current: string[], tapped: string, maxCells: 1|2): string[]`, export từ `commands.mjs`. Bấm hướng đang chọn khi `maxCells` là 1 thì về `[]`. Khi là 2: `[d]` → `[d, d]` → `[]`. Bấm hướng khác thì thành `[tapped]`.

- [ ] **Step 1: Viết test thất bại**

```js
test('commandsForPlayer keeps a two-cell path and charges both cells', () => {})
test('nextPath cycles one step, two steps, stay for a fast Pokémon', () => {
  assert.deepEqual(nextPath([], 'left', 2), ['left'])
  assert.deepEqual(nextPath(['left'], 'left', 2), ['left', 'left'])
  assert.deepEqual(nextPath(['left', 'left'], 'left', 2), [])
  assert.deepEqual(nextPath(['left'], 'left', 1), [])
  assert.deepEqual(nextPath(['left'], 'up', 2), ['up'])
})
```
Cập nhật các test cũ của `commandsForPlayer` từ `dir` sang `path`, giữ nguyên ý nghĩa.

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/ui/commands.test.mjs`
Expected: FAIL

- [ ] **Step 3: Cài đặt, rồi chạy `npx tsc --noEmit -p .`** (0 lỗi)

- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ**

- [ ] **Step 5: Commit**

---

### Task 5: Thanh mini trong ô và dải chi tiết

**Files:**
- Create: `src/pages/BattlePage/ui/CellBars.tsx`, `src/pages/BattlePage/ui/CellDetail.tsx`
- Modify:
  - `src/pages/BattlePage/ui/Field.tsx`: nhận `previews: Map`, `pickedCell`; render `CellBars` trong ô có preview.
  - `src/pages/BattlePage/ui/GameSheet.tsx`: `useMemo(cellPreviews)` theo `[selected, choice.move, choice.target, view.turn]`; đặt `CellDetail` giữa sân và hàng chiêu trên mobile, cạnh thẻ Pokémon trên desktop.
  - `src/pages/BattlePage/styles.tsx`: thêm style mới.
- Test: `.superpowers/qa/battle-check.mjs` (thêm kịch bản S2)

**Interfaces:**
- Consumes: `CellPreview`, `REASON_TEXT` (Task 3).
- Produces:
  - `<CellBars p={CellPreview} />` gồm:
    - mũi tên hướng (`⇇` cho 2 bước);
    - hai thanh có class `.bt-cb-deal` và `.bt-cb-take`, chiều rộng theo `--pct`, chiều cao cố định 4px, khoảng cách 2px;
    - huy hiệu `.bt-cb-lock` "🔒 25%";
    - nhãn `.bt-cb-fx` cho chiêu trạng thái (ví dụ "Công +2");
    - `data-off` khi `!affordable` hoặc `blockedAll`.
  - `<CellDetail p={CellPreview} names={…} />`: chiều cao cố định 3 dòng (`line-height` × 3), mỗi dòng `white-space: nowrap; overflow: hidden; text-overflow: ellipsis`, có `aria-live="polite"`.
  - Ô có thanh: thêm vào `aria-label` của ô câu tóm tắt, ví dụ "gây 52–61%, nhận tối đa 18%".

- [ ] **Step 1: Thêm vào `battle-check.mjs` các kiểm tra sẽ fail**
  - Ở 320×640 và 1280×800: mở popup chọn lệnh, chọn chiêu. Mỗi ô có `data-step=true` phải chứa `.bt-cb-take`.
  - Bấm một ô: `CellDetail` hiện đủ 3 dòng, `scrollWidth <= clientWidth` (không tràn ngang).
  - CLS trong lúc đổi ô nhỏ hơn 0.01.
  - Không có lỗi console.
  - Chụp ảnh màn hình ở 5 kích thước màn hình trong Global Constraints.

- [ ] **Step 2: Chạy `node .superpowers/qa/battle-check.mjs`, xác nhận fail** (chưa có `.bt-cb-take`)

- [ ] **Step 3: Cài đặt component và style.** Phong cách theo bộ hiện có (thẻ tối, viền sáng theo hệ). Chọn ô thì viền vàng `#f2c94c`. Tôn trọng reduced-motion, chỉ đổi `width` của thanh, không animate layout.

- [ ] **Step 4: Chạy lại `battle-check.mjs` cho pass, mở các ảnh chụp để soát chồng lấn/cắt chữ, rồi chạy lệnh kiểm thử toàn bộ và `tsc`**

- [ ] **Step 5: Commit**

---

### Task 6: Nhật ký trận (`logModel.mjs` + `BattleLog.tsx`)

**Files:**
- Create: `src/pages/BattlePage/ui/logModel.mjs`, `src/pages/BattlePage/ui/battleLog.test.mjs`, `src/pages/BattlePage/ui/BattleLog.tsx`
- Modify:
  - `src/pages/BattlePage/session/useBattle.ts`: lưu `log: Entry[]` và `seen: number`. Khi `advancePlayback` báo beat `cast` của lần ra tay kế tiếp, hoặc khi `finishPlayback`, đẩy các entry đã phát xong vào log.
  - `src/pages/BattlePage/fx/choreo.mjs`: mỗi beat mang `act: number`, chỉ số lần ra tay sinh ra nó.
  - `src/pages/BattlePage/ui/GameSheet.tsx`: `corner` chứa cả nút đóng và bong bóng 📜.
  - `src/pages/BattlePage/styles.tsx`.
- Test: `src/pages/BattlePage/ui/battleLog.test.mjs`, `src/pages/BattlePage/fx/choreo.test.mjs`, `.superpowers/qa/battle-check.mjs`

**Interfaces:**
- Consumes: sự kiện engine có `source`/`reason` (S1); `textFor`, `BLOCKED`, `MISS`, `SELF_HIT` từ `fx/choreo.mjs` (cần export nếu chưa); `boostFactor`.
- Produces:
  - `logEntries(events, { nameOf, sideOf, moveName, turnOffset }): Entry[]`.
  - `Entry = { act: number, turn, side: 0|1, uid, title, first: boolean, kind: 'action'|'endOfTurn', lines: Line[] }`.
  - `Line = { icon, text, value?: string, tone?: 'dmg'|'heal'|'up'|'down', source?: string }`.
  - `LOG_MAX_TURNS = 200`.
  - `filterEntries(entries, 'all'|'mine'|'foe'): Entry[]`.
  - Bắt đầu một entry mới khi gặp `move`, `blocked` với `what: 'turn'`, `selfHit`, `switchIn` tự nguyện hoặc `step` của Pokémon khác với Pokémon đang ra tay. Sự kiện sau beat `residual` (từ `endOfTurn`) gom vào entry `endOfTurn` theo từng uid.
  - Phần xuyên (`reason: 'pierce'`) là một dòng trong entry của kẻ bắn: "↳ Snorlax (xuyên) −8".
  - `first` là true khi Pokémon đó ra tay trước đối thủ trong lượt.
  - `<BattleLog entries open onClose filter onFilter />`:
    - mobile là sheet cao 78% màn hình; desktop (≥900px) là cột 340px bên phải sân;
    - có `role="dialog"`, khoá focus, đóng bằng Esc;
    - danh sách có `aria-live="polite"`;
    - avatar bên trái, `.bt-log-msg[data-side="0"]` tô xanh, `[data-side="1"]` tô đỏ.
  - Bong bóng `.bt-log-fab` có huy hiệu đếm `entries.length - seen`. Mở nhật ký thì `seen = entries.length`.

- [ ] **Step 1: Viết test thất bại**

```js
test('one entry per action, with step, damage, boost lines in order and the actor first flag', () => {})
test('end-of-turn burn, terrain heal and item heal become one "Cuối lượt" entry per Pokémon, with sources', () => {})
test('a blocked turn shows the reason; a self-hit names who was hit', () => {})
test('pierce damage is a line in the shooter entry', () => {})
test('filterEntries by side; history keeps at most 200 turns', () => {})
test('choreo tags every beat with the action index that produced it', () => {}) // trong fx/choreo.test.mjs
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/ui/battleLog.test.mjs src/pages/BattlePage/fx/choreo.test.mjs`
Expected: FAIL

- [ ] **Step 3: Cài đặt `logModel.mjs`, thêm `act` vào choreo, nối vào `useBattle`, viết `BattleLog.tsx` và style**

- [ ] **Step 4: Thêm vào `battle-check.mjs`**
  - Đánh 2 lượt. Mở nhật ký giữa lúc đang phát: không có bong bóng nào của lần ra tay chưa phát.
  - Bấm bỏ qua: đủ entry.
  - Ở 320 và 1280: không tràn ngang; dòng phe ta có màu xanh, đối thủ màu đỏ; Esc đóng được nhật ký.
  - Chụp ảnh và soát.

  Sau đó chạy lệnh kiểm thử toàn bộ và `tsc`.

- [ ] **Step 5: Commit**

---

### Task 7: Giải thích khi phát lại, chip chỉ số, dải hiệu ứng sân

**Files:**
- Modify:
  - `src/pages/BattlePage/fx/choreo.mjs`: `textFor` cho `miss` dùng `chance`; `boost` ghi "Công +1 · ×1.5 · Swords Dance"; `heal`/`damage` có `cause` ghi nguồn.
  - `src/pages/BattlePage/engine/preview.mjs` (`statusChips`) và `src/pages/BattlePage/ui/Chips.tsx`: chip chỉ số hiện `↑`/`↓` kèm hệ số; `title`/`aria-label` ghi nguồn gần nhất.
  - `src/pages/BattlePage/ui/Field.tsx`: dải `.bt-fieldfx` cạnh Pokéball (thời tiết, địa hình, Trick Room, màn chắn, Tailwind) kèm số lượt còn lại, có `aria-label`.
- Test: `src/pages/BattlePage/fx/choreo.test.mjs`, `src/pages/BattlePage/ui/chips.test.mjs`, `src/pages/BattlePage/ui/fieldLayout.test.mjs`

**Interfaces:**
- Consumes: `boost.factor`, `boost.source`, `heal.source`, `miss.chance` (S1 + Task 1); `SOURCE_LABEL` (mới, export từ `ui/logModel.mjs` để dùng chung, map `{kind,id}` sang tên hiển thị kèm icon).
- Produces:
  - `fieldEffects(state): Array<{ id, label, icon, turns, side? }>`, export từ `ui/fieldView.mjs`.
  - Chip chỉ số có dạng `{ label: 'Công +1', factor: '×1.5', source: 'Swords Dance' }`.

- [ ] **Step 1: Viết test thất bại**

```js
test('a missed shot on accuracy says the chance', () => { /* textFor({t:'miss',reason:'accuracy',chance:85}) khớp /85%/ */ })
test('a boost line shows the real multiplier and its source', () => {})
test('a terrain heal names the terrain', () => {})
test('stat chips carry the multiplier', () => {})
test('fieldEffects lists weather, terrain, trick room, screens and tailwind with turns left', () => {})
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `node --test src/pages/BattlePage/fx/choreo.test.mjs src/pages/BattlePage/ui/chips.test.mjs src/pages/BattlePage/ui/fieldLayout.test.mjs`
Expected: FAIL

- [ ] **Step 3: Cài đặt**

- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ, `tsc`, và `battle-check.mjs`.** Thêm kiểm tra: ở 320px, dải hiệu ứng sân không che Pokéball và không tràn.

- [ ] **Step 5: Commit**

---

### Task 8: QA tổng thể và chụp ảnh

**Files:**
- Modify: `.superpowers/qa/battle-check.mjs` (gộp các kịch bản)

- [ ] **Step 1: Chạy `yarn dev`.** Đầu tiên xoá cache theo memory "Clear all caches before tests". Sau đó chạy `node .superpowers/qa/battle-check.mjs` ở 5 kích thước màn hình.
- [ ] **Step 2: Mở từng ảnh chụp, soát theo checklist:**
  - không chồng lấn, không cắt chữ ngoài ý muốn;
  - không cuộn ngang;
  - CLS < 0.01;
  - không lỗi console;
  - reduced-motion vẫn phát hết lượt.
- [ ] **Step 3: Sửa lỗi tìm được**, mỗi lỗi đi kèm một kiểm tra trong script.
- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ + `tsc` + `battle-check.mjs`, tất cả xanh**
- [ ] **Step 5: Commit**
