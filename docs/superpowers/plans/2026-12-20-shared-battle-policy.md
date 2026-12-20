# Dùng chung chính sách trận giữa simulator và game thật — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Simulator chạy một trận bằng đúng session, giao thức AI và các hàm điều khiển Auto mà game thật dùng, để mọi hành vi ở bảng khác biệt của spec chỉ còn một nơi định nghĩa.

**Architecture:** Tạo một mô-đun thuần `session/livePolicy.mjs` chứa ba hàm tách ra khỏi React (`buildOpening`, `enemyChooseOpts`, `applyPlayerEmergency` + `switchMarks`) và hằng `BATTLE_POLICY_VERSION`. `index.tsx`, `useBattle.ts`, `GameSheet.tsx` gọi lại các hàm này. Simulator mới `advisor/sessionSimulate.mjs` dựng setup như `index.tsx`, chạy `createSession` thật và `aiProtocol.handle` thật. `playEncounter` cũ giữ nguyên cho công cụ hiện có.

**Tech Stack:** Node 26 `node:test` (`.mjs`), React 19 + TypeScript (`.tsx`/`.ts`), không thêm phụ thuộc.

**Spec:** `docs/superpowers/specs/2026-12-20-shared-battle-policy-design.md` (đã duyệt, phương án A)

## Global Constraints

- Hành vi game thật **không đổi**: văn bản giao diện, thời gian chờ, thứ tự gọi, kết quả trận phải giống trước. Chỉ chuyển mã vào hàm dùng chung.
- **Không** làm: sửa lỗi lượt đầu (`bad_command` do hiệu ứng mở trận) trong game thật; chuyển `advisor-v2-dataset.mjs` sang simulator mới; đổi cổng chất lượng; chạy chiến dịch mô phỏng. Hai việc đầu cần duyệt riêng.
- `playEncounter` và `simulate.mjs` giữ hành vi hiện tại (các test hiện có phải vẫn đạt); chỉ thêm chú thích "chính sách cũ" và, nếu cần, tách hàm thống kê dùng chung.
- Lệnh kiểm thử toàn bộ: `node --test "src/**/*.test.mjs" "scripts/pokemon-battle/*.test.mjs"` (hiện 2075/2075 đạt). TypeScript: `node node_modules/typescript/bin/tsc --noEmit`.
- Tài nguyên khi chạy mô phỏng đo hiệu năng: tối đa 14 worker (mặc định 12), ưu tiên BelowNormal, affinity logical CPU 16-31, mỗi worker một luồng native (`OMP/MKL/OPENBLAS/NUMEXPR_NUM_THREADS=1`). Việc đo ở Task 5 chạy tuần tự, một tiến trình.
- **Không commit, không push, không triển khai** nếu người dùng chưa yêu cầu mới. Vì vậy kế hoạch không có bước commit riêng cho từng task; commit chỉ làm khi được yêu cầu (spec nằm trong `docs/` bị `.gitignore`: dùng `git add -f`). Ledger ghi kết quả kiểm thử thay cho khoảng commit.
- Sau khi sửa mã, chạy `graphify update .`.
- Dùng Read/Edit và `ctx_execute` để lọc đầu ra dài (>20 dòng); không dùng `cat/grep/head/tail` trong Bash.

## Review Focus

Các tình huống spec ngầm đòi hỏi nhưng dễ bị bỏ sót; mỗi dòng có test trong task ghi ở cuối dòng.

1. Trận **wild** (`ai: 'wild'`): đối thủ không có đội hình mở trận, không đổi chiêu khẩn cấp, nhưng vẫn chọn lệnh bằng Auto chiến thuật (Task 1, Task 4).
2. Auto **tắt** ở người chơi (`autoStart` sai): `buildOpening` không tạo đội hình cho người chơi nhưng vẫn tạo cho đối thủ không phải wild (Task 1).
3. Đấu trường có **thời tiết mặc định** (nước/sa mạc/tuyết/núi lửa): trận bắt đầu với thời tiết đó như game thật (Task 4).
4. Đội truyền vào **không bị sửa** và đội **rỗng** trả `{ blocked }`, không ném lỗi (Task 4).
5. Trận **2v2 gục đồng thời**, và trận **chạm giới hạn 150 lượt** vẫn kết thúc đúng, trả `winner` hợp lệ, không treo (Task 5).

---

### Task 1: `buildOpening` dùng chung cho `index.tsx` và simulator

**Files:**
- Create: `src/pages/BattlePage/session/livePolicy.mjs`
- Create: `src/pages/BattlePage/session/livePolicy.test.mjs`
- Modify: `src/pages/BattlePage/index.tsx:74-84`

**Interfaces:**
- Consumes: `selectOpeningFormation(team, foes, mode, config, { startCol })` từ `../auto/formation.mjs`; `buildEncounter` từ `../encounter.mjs` (trong test).
- Produces:
  - `export const BATTLE_POLICY_VERSION = 1`
  - `export function buildOpening({ built, autoCfg, autoStart }): [Opening | null, Opening | null] | null`, với `Opening = { active: string[], positions }`. Trả `null` khi cả hai bên đều không có đội hình. Logic giữ nguyên `index.tsx:74-83`: bên người chơi chỉ khi `autoStart` đúng; bên đối thủ chỉ khi `built.ai !== 'wild'`, với config `{ rolesByPokemon: built.enemyRoles }`; `startCol: 1`.

- [ ] **Step 1: Viết test thất bại** trong `livePolicy.test.mjs`. Dựng `built` bằng `buildEncounter` cho một gym (cùng fixture như `advisor/simulate.test.mjs:8-18`) và cho một Pokémon wild. Các khẳng định: (a) gym, `autoStart: true` → mảng hai phần tử, cả hai khác `null`, và `[0]` bằng `{ active, positions }` của `selectOpeningFormation(built.sides[0].team, built.sides[1].team, built.mode, autoCfg, { startCol: 1 })` gọi trực tiếp (kỳ vọng tính độc lập); (b) gym, `autoStart: false` → `[0]` là `null`, `[1]` khác `null`; (c) wild, `autoStart: false` → trả `null`; (d) wild, `autoStart: true` → `[1]` là `null`.
- [ ] **Step 2: Chạy test, xác nhận thất bại**
  Run: `node --test src/pages/BattlePage/session/livePolicy.test.mjs`
  Expected: FAIL (không import được `livePolicy.mjs`).
- [ ] **Step 3: Cài `buildOpening` và `BATTLE_POLICY_VERSION`** trong `livePolicy.mjs`, chuyển nguyên logic từ `index.tsx:74-83`.
- [ ] **Step 4: Chạy lại test**
  Run: `node --test src/pages/BattlePage/session/livePolicy.test.mjs`
  Expected: PASS.
- [ ] **Step 5: Đổi `index.tsx` dùng `buildOpening`** thay cho các dòng 75-83; giữ nguyên `setLoaded({ ...built, ...(opening ? { opening } : {}), autoConfig: autoCfg, pick, seed })`. Xóa import `selectOpeningFormation` nếu không còn dùng trong tệp.
- [ ] **Step 6: Kiểm tra** `node node_modules/typescript/bin/tsc --noEmit` (không lỗi) và `node --test src/pages/BattlePage/session/session.test.mjs src/pages/BattlePage/ui/autoUi.test.mjs` (đạt).

### Task 2: `enemyChooseOpts` dùng chung cho `useBattle` và simulator

**Files:**
- Modify: `src/pages/BattlePage/session/livePolicy.mjs`, `src/pages/BattlePage/session/livePolicy.test.mjs`
- Modify: `src/pages/BattlePage/session/useBattle.ts:120-136`

**Interfaces:**
- Consumes: `handle` từ `./aiProtocol.mjs`, `decideAutoCommands` từ `../engine/auto.mjs` (trong test).
- Produces: `export function enemyChooseOpts({ level, lastSwitched, tacticalRoles, seed, turn }): object` trả `{ ...level, tactical: true, lastSwitched, config: { rolesByPokemon: tacticalRoles }, seed: seed + turn }`, đúng như `useBattle.ts:126-132`. `level` đã được `scaleLevel` ở phía gọi.

- [ ] **Step 1: Viết test thất bại**: (a) `enemyChooseOpts` trả các trường nêu trên với giá trị truyền vào; (b) dựng session cho một gym bằng `createSession` rồi chứng minh `handle({ id: 1, type: 'choose', state, side: 1, opts: enemyChooseOpts(...) }).commands` bằng `decideAutoCommands(state, { rolesByPokemon: state.tacticalRoles }, { side: 1, lastSwitched, maxJoints: 10, maxReplies: 3 }).commands` (kỳ vọng tính độc lập, so sánh `deepEqual`).
- [ ] **Step 2: Chạy test, xác nhận thất bại** (`enemyChooseOpts` chưa tồn tại).
- [ ] **Step 3: Cài `enemyChooseOpts`.**
- [ ] **Step 4: Chạy lại test**, kỳ vọng PASS.
- [ ] **Step 5: Đổi `useBattle.aiFor`** gọi `enemyChooseOpts({ level: scaleLevel(level, timeScaleRef.current), lastSwitched: session.enemyLastSwitched(), tacticalRoles: session.state.tacticalRoles, seed, turn })`; khóa bộ nhớ đệm `key` giữ nguyên.
- [ ] **Step 6: Kiểm tra** `tsc --noEmit` không lỗi; `node --test src/pages/BattlePage/session/session.test.mjs src/pages/BattlePage/ui/autoUi.test.mjs` đạt.

### Task 3: `applyPlayerEmergency` và `switchMarks` dùng chung cho `GameSheet` và simulator

**Files:**
- Modify: `src/pages/BattlePage/session/livePolicy.mjs`, `src/pages/BattlePage/session/livePolicy.test.mjs`
- Modify: `src/pages/BattlePage/ui/GameSheet.tsx:307-338`

**Interfaces:**
- Consumes: `planEmergencyAuto(state, learnsetOverrides, { side })` từ `./emergencyAuto.mjs`.
- Produces:
  - `export function applyPlayerEmergency(state, learnsetOverrides, replaceMove): number` — gọi `planEmergencyAuto(state, learnsetOverrides)` rồi `replaceMove(swap.uid, swap.slot, swap.moveId)` cho từng đổi chiêu, bỏ qua lỗi từng cái như `GameSheet.tsx:315-317`; trả số đổi chiêu áp dụng thành công.
  - `export function switchMarks(commands, activeIdsAtDispatch, turnAtDispatch): Record<number, number>` — với mỗi lệnh có `switch` truthy và `activeIdsAtDispatch.indexOf(cmd.uid) >= 0`, ánh xạ ô đó → `turnAtDispatch + 1`, như `GameSheet.tsx:325-331`.

- [ ] **Step 1: Viết test thất bại**: (a) `switchMarks` với lệnh gồm một `switch` ở ô 1, một lệnh thường và một `switch` của uid không nằm trong `activeIdsAtDispatch` → chỉ `{ 1: turn + 1 }`; (b) `applyPlayerEmergency` với `replaceMove` giả ghi lại lời gọi: dùng fixture của `session/emergencyAuto.test.mjs` (Pokémon đang bị miễn nhiễm tất cả chiêu, có `build.battleLearnset`) → `replaceMove` được gọi đúng số lần `planEmergencyAuto` lập kế hoạch; (c) một `replaceMove` ném lỗi ở lời gọi đầu không ngăn lời gọi sau và không ném ra ngoài.
- [ ] **Step 2: Chạy test, xác nhận thất bại.**
- [ ] **Step 3: Cài hai hàm.**
- [ ] **Step 4: Chạy lại test**, kỳ vọng PASS.
- [ ] **Step 5: Đổi `GameSheet.tsx`**: thay vòng `for (const swap of planEmergencyAuto(...))` bằng `applyPlayerEmergency(b.session.state, overrides, b.replaceMove)`; thay vòng ghi `lastSwitchedRef` bằng `Object.assign(lastSwitchedRef.current, switchMarks(res.commands, activeIdsAtDispatch, turnAtDispatch))`. Giữ nguyên thứ tự: đổi chiêu → `chooseAuto` → `b.choose` → ghi `lastSwitched`; giữ mọi `cancelled`, `setSkipping`, `clearTimeout`. Xóa import không còn dùng.
- [ ] **Step 6: Kiểm tra** `tsc --noEmit`; `node --test src/pages/BattlePage/ui/autoUi.test.mjs src/pages/BattlePage/session/session.test.mjs src/pages/BattlePage/session/emergencyAuto.test.mjs` đạt (test `autoUi` hiện tìm `decideAutoReplacement` trong `GameSheet.tsx`: giữ nguyên chỗ đó).

### Task 4: Simulator trên session thật

**Files:**
- Create: `src/pages/BattlePage/advisor/sessionSimulate.mjs`
- Create: `src/pages/BattlePage/advisor/sessionSimulate.test.mjs`
- Modify: `src/pages/BattlePage/advisor/simulate.mjs` (chỉ chú thích đầu hàm `playEncounter` là chính sách cũ, không phải chính sách game thật; nếu tách `note`/`stat` ra hàm dùng chung thì các test hiện có phải đạt nguyên vẹn)

**Interfaces:**
- Consumes: `createSession` (`../session/session.mjs`), `handle` (`../session/aiProtocol.mjs`), `buildOpening`, `enemyChooseOpts`, `applyPlayerEmergency`, `switchMarks`, `BATTLE_POLICY_VERSION` (`../session/livePolicy.mjs`), `buildEncounter`, `aiLevel`, `decideAutoCommands`, `decideAutoReplacement`, `defaultAutoConfig`.
- Produces: `export function playSessionEncounter({ pick, playerTeam, playerLevel, seed, mapContext, cfg = defaultAutoConfig(), observe = null }): { blocked } | { mode, foes, winner, edge, turns, stat, policyVersion }` — cùng dạng kết quả với `playEncounter` cộng `policyVersion: BATTLE_POLICY_VERSION`. `observe(session)` (tùy chọn) được gọi ngay sau `createSession`, dùng cho test.

Trình tự mỗi lượt (đúng `useBattle` + `GameSheet`), `playerTeam` luôn được `structuredClone`:
1. `buildEncounter` → nếu `blocked` trả luôn. `opening = buildOpening({ built, autoCfg: cfg, autoStart: true })`. `session = createSession({ ...built, ...(opening ? { opening } : {}), autoConfig: cfg, pick }, seed)`.
2. Lặp tối đa 150 lượt, dừng khi `session.state.over`:
   - Pha `replace`: `picks = decideAutoReplacement(state, session.pending(), cfg)`; `session.submitReplacement(session.turn, picks)`.
   - Pha `command`: `applyPlayerEmergency(session.state, null, (uid, slot, moveId) => session.replaceMove(uid, slot, moveId))`; lệnh người chơi = `decideAutoCommands(structuredClone(state), cfg, { lastSwitched })`; lệnh đối thủ = `handle({ id: 0, type: 'choose', state: structuredClone(state), side: 1, opts: enemyChooseOpts({ level: aiLevel(built.ai), lastSwitched: session.enemyLastSwitched(), tacticalRoles: state.tacticalRoles, seed, turn }) }).commands` (ném `Error` rõ nghĩa nếu phản hồi không phải `commands`); `session.submit(turn, playerCmds, enemyCmds)`; ghi `lastSwitched` bằng `switchMarks`.
3. `winner = session.state.over?.winner ?? 'timeout'`; `edge` tính như `simulate.mjs:99-104`.

- [ ] **Step 1: Viết test thất bại** (`sessionSimulate.test.mjs`, fixture đội như `simulate.test.mjs:8-18`):
  (a) hai lần gọi cùng đầu vào cho cùng `[winner, turns, edge]`, `winner` thuộc `[0, 1, 'draw', 'timeout']`, `turns` nguyên trong `[0, 150)`;
  (b) đội truyền vào không đổi (`JSON.stringify` trước/sau); đội rỗng trả `{ blocked }`;
  (c) với `observe`, trận gym có `state.tacticalRoles` cho cả hai bên và `opening` của đối thủ khác `null` (bám dòng "vai trò" và "đội hình mở trận" của bảng khác biệt);
  (d) với một đấu trường có thời tiết mặc định (chọn gym/NPC có `arena` thuộc `water`, `desert`, `snow` hoặc `volcano`; nếu không có sẵn trong `GYMS`, dựng `pick` Pokémon wild ở vùng thích hợp qua `mapContext.zoneKind`), `observe` thấy `state.field.weather` khác `null` lúc bắt đầu; nếu không dựng được trường hợp thật, ghi vào ledger và kiểm tra thay bằng `buildEncounter(...).field` truyền xuống `createSession`;
  (e) trận wild: `observe` thấy `state.opening`/đội hình đối thủ là `null` nhưng trận vẫn chạy hết (Review Focus 1);
  (f) `result.policyVersion === BATTLE_POLICY_VERSION`.
- [ ] **Step 2: Chạy test, xác nhận thất bại**
  Run: `node --test src/pages/BattlePage/advisor/sessionSimulate.test.mjs`
  Expected: FAIL (không import được `sessionSimulate.mjs`).
- [ ] **Step 3: Cài `playSessionEncounter`** theo trình tự trên; thêm chú thích đầu `playEncounter` trong `simulate.mjs`.
- [ ] **Step 4: Chạy lại test**, kỳ vọng PASS; chạy `node --test src/pages/BattlePage/advisor/simulate.test.mjs scripts/pokemon-battle/advisor-v2-dataset.test.mjs` để chắc `playEncounter` cũ không đổi.
- [ ] **Step 5: Chạy toàn bộ bộ test** (lệnh ở Global Constraints), kỳ vọng 0 lỗi; `tsc --noEmit` không lỗi.

### Task 5: Đối chiếu từng lượt, kiểm tra nguồn, hiệu năng, trình duyệt cục bộ

**Files:**
- Create: `src/pages/BattlePage/advisor/policyParity.test.mjs`
- Modify: `src/pages/BattlePage/ui/autoUi.test.mjs` (thêm test kiểm tra nguồn)
- Modify: `docs/superpowers/specs/2026-12-20-shared-battle-policy-design.md` (ghi kết quả đo và các khác biệt còn lại)

**Interfaces:**
- Consumes: `playSessionEncounter` (Task 4) với `observe`; để ghi lại sự kiện, `observe(session)` bọc `session.submit`/`submitReplacement` trong test để thu `events` từng lượt.
- Produces: không có API mới.

- [ ] **Step 1: Viết test đối chiếu (`policyParity.test.mjs`).** Một **bộ điều khiển tham chiếu độc lập** viết tay trong chính test: dùng trực tiếp `createSession`, `handle`, `decideAutoCommands`, `decideAutoReplacement`, `planEmergencyAuto`, `selectOpeningFormation`; **không** import `livePolicy.mjs` hay `sessionSimulate.mjs`. Bộ cố định gồm ít nhất: 1v1 gym, 2v2 gym, tứ thiên vương (`elite4`), NPC, wild, một đấu trường có thời tiết, một trận có người chơi gục đồng thời (2v2). Với mỗi trường hợp so sánh `JSON.stringify` của chuỗi sự kiện theo lượt giữa bộ tham chiếu và `playSessionEncounter`, cùng `winner`/`turns`. Khẳng định thêm: mọi trận kết thúc với `winner` hợp lệ và `turns < 150`, không treo (Review Focus 5).
- [ ] **Step 2: Chạy test.**
  Run: `node --test src/pages/BattlePage/advisor/policyParity.test.mjs`
  Expected: PASS. Nếu lệch, **không** sửa test hay nới so sánh: điều tra lệch (systematic-debugging) và ghi nguyên nhân vào ledger. Lệch có thể là lỗi của bộ tham chiếu hoặc của hàm dùng chung; xác định rõ rồi sửa đúng chỗ.
- [ ] **Step 3: Thêm test kiểm tra nguồn vào `autoUi.test.mjs`** theo kiểu sẵn có (đọc tệp, `assert.match`): `index.tsx` import `buildOpening` từ `./session/livePolicy.mjs`; `useBattle.ts` import `enemyChooseOpts`; `GameSheet.tsx` import `applyPlayerEmergency` và `switchMarks`; `sessionSimulate.mjs` import cả bốn hàm cùng `handle` từ `aiProtocol.mjs` và `createSession`. Chạy `node --test src/pages/BattlePage/ui/autoUi.test.mjs`, kỳ vọng PASS.
- [ ] **Step 4: Đo hiệu năng.** Chạy tuần tự trong một tiến trình (BelowNormal, affinity CPU 16-31, `OMP_NUM_THREADS=1`...) ba trường hợp cố định: mỗi trường hợp 5 trận bằng `playEncounter` rồi 5 trận bằng `playSessionEncounter`; ghi thời gian trung bình mỗi trận. Ngưỡng đề xuất: simulator mới không chậm quá 25% so với cũ. Nếu vượt, ghi số đo và dừng để báo chủ dự án, không tự nới ngưỡng. Dùng `ctx_execute` để in kết quả gọn.
- [ ] **Step 5: Kiểm tra trình duyệt cục bộ** (chỉ môi trường dev cục bộ, tài khoản fixture cục bộ đã được cho phép; không in mật khẩu hay token): chạy server dev, bắt đầu một trận với Auto bật, xác nhận các lượt tiến triển, thay Pokémon và đổi chiêu khẩn cấp không báo lỗi trong console, giao diện không đổi so với trước. Ghi kết quả; nếu không chạy được, ghi rõ lý do và **không** khẳng định đã kiểm tra.
- [ ] **Step 6: Toàn bộ kiểm thử cuối**: lệnh test đầy đủ (0 lỗi), `tsc --noEmit` (không lỗi), `git diff --check` (sạch), `graphify update .`.
- [ ] **Step 7: Cập nhật spec**: ghi kết quả đo, các khác biệt đã khép (bảng mục 2) và còn lại (lỗi lượt đầu, đường quá hạn của Worker, nguồn dữ liệu chiêu học của người chơi).

### Final review

Một lượt rà soát độc lập toàn bộ thay đổi bằng reviewer mạnh nhất (theo `executing-plans`), tập trung: hành vi game thật không đổi ở `index.tsx`, `useBattle.ts`, `GameSheet.tsx`; bộ tham chiếu của Task 5 thật sự độc lập; không rò rỉ vào `playEncounter` cũ. Chỉ sửa lỗi Critical/Important trong một lượt, mỗi lỗi có test thất bại trước.
