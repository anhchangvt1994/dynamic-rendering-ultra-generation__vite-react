# Battle Pokémon — Spec S4: Chế độ tự đánh (Auto / APK)

Ngày: 2026-11-25 · Trạng thái: chờ duyệt · Thuộc lộ trình `2026-11-24-battle-overhaul-roadmap.md` (S4, sau S1/S2/S3)

## 1. Mục tiêu và lý do

Người chơi muốn có chế độ **tự đánh (Auto / APK)** để vượt các trận lặp lại nhanh chóng mà vẫn giữ chiến thuật cá nhân:
- Soạn trước kịch bản ra chiêu theo **lượt** (lượt N, mỗi N lượt, liên tục), theo điều kiện **nếu… thì…**, hoặc **kết hợp cả hai**.
- Hỗ trợ cả hai phạm vi theo lựa chọn người chơi: **theo từng Pokémon (tuỳ chọn A)** và **theo vị trí đội hình 1..6 (tuỳ chọn B)**.
- Điều khiển di chuyển linh hoạt: mặc định **Tự chọn ô tối ưu** (theo bảng gây/nhận S2) hoặc **Đứng yên**, và từng quy tắc cho phép chỉ định hướng cụ thể (Tiến / Lùi / Lên / Xuống).
- Tốc độ phát **×1 / ×2 / ×4**.
- Lưu **cài đặt mặc định theo tài khoản** (`trainer_profiles`), đồng thời cho bật/tắt nhanh và đổi tốc độ trước mỗi trận (ngay trên thẻ Thách đấu) cũng như bật/tắt/sửa ngay trong trận.

**Không làm (anti-goal):**
- Không bỏ qua engine hoặc cắt bớt quy tắc trận đấu: chế độ Auto chỉ tạo ra `Command[]` hợp lệ rồi gửi vào đúng `session.submit(...)` như người chơi bấm tay.
- Không đọc trước lệnh của đối thủ (lượt vẫn đồng thời, công bằng 100%).
- Không làm kẹt trận: mọi trường hợp không khớp quy tắc, hết năng lượng, bị Taunt/Choice/kẹt ô đều rơi về nước đi hợp lệ.
- Không thêm popup chặn giữa nút "Thách đấu" và màn hình trận đấu khi người chơi chỉ muốn vào nhanh.

## 2. Phương án đã cân nhắc

- **Cách 1 (Đã chọn) — Bộ đánh giá quy tắc thuần `engine/auto.mjs` kết hợp `preview.mjs` và `policy.mjs`:**
  - Chạy đồng bộ < 2 ms mỗi lượt, tất định 100% (không tiêu thụ RNG của engine).
  - Khớp chính xác con số ước tính S2 (`cellPreviews` / `previewMove` / `incoming`).
  - Dễ kiểm thử đơn vị cho từng loại điều kiện, nhịp lượt, ghi đè A/B và trường hợp bất hợp lệ.
- **Cách 2 (Loại) — Dùng AI worker MCTS bị ràng buộc theo kịch bản:**
  - Phải chờ deadline tìm kiếm ở mỗi lượt, làm giật nhịp ×4; kết quả tìm kiếm đôi khi đi ngược ưu tiên người chơi đặt và khó giải thích trong nhật ký.

## 3. Mô hình dữ liệu (`AutoConfig`)

Một cấu hình tài khoản gọn, lưu dưới dạng JSON (giới hạn ≤ 16 KB, tối đa 60 kịch bản Pokémon, 6 kịch bản slot, tối đa 12 dòng quy tắc mỗi kịch bản):

```ts
type Speed = 1 | 2 | 4
type ScopeMode = 'pokemon' | 'slot'
type MoveMode = 'optimal' | 'stay'
// Ánh xạ sang hướng engine (engine/grid.mjs + ui/commands.mjs):
// 'forward' -> 'up' (col - 1, tiến sát lưới) | 'back' -> 'down' (col + 1, lùi xa lưới)
// 'laneUp'  -> 'left' (lane - 1)             | 'laneDown' -> 'right' (lane + 1)
type StepOverride = 'default' | 'optimal' | 'stay' | 'forward' | 'back' | 'laneUp' | 'laneDown'
type ReplaceMode = 'best' | 'order'
type TargetRule = 'auto' | 'lowestHp' | 'weakest' | 'maxDmg'

type AutoConfig = {
  v: 1
  enabled: boolean          // mặc định có bật Auto khi vào trận hay không (mặc định false)
  speed: Speed              // tốc độ mặc định: 1 | 2 | 4 (mặc định 1)
  replace: ReplaceMode      // 'best' (lợi hệ nhất, bestReplacement) | 'order' (theo thứ tự đội)
  scope: ScopeMode          // mặc định ưu tiên: 'pokemon' (A) | 'slot' (B)
  byPokemon: Record<string, AutoScript>   // key = individualId (trùng combatant.uid trong loadTeam.mjs)
  bySlot: Partial<Record<1 | 2 | 3 | 4 | 5 | 6, SlotScript>>
}

type AutoScript = {
  moveMode: MoveMode        // 'optimal' (mặc định) | 'stay'
  rules: AutoRule[]         // duyệt từ trên xuống; tối đa 12 dòng
}

type SlotScript = AutoScript & {
  active: boolean           // chỉ dùng khi config.scope === 'pokemon' để ghi đè riêng từng slot
}
```

### 3.1. Độ ưu tiên giữa A (theo Pokémon) và B (theo vị trí đội)

Với mỗi Pokémon đang ra sân của phe 0:
- `uid` chính là `individualId` (UUID, do `membersToCombatants` trong `loadTeam.mjs` gán `uid: id`).
- `slot` là vị trí `1..6` cố định trong `state.sides[0].team` (`teamIndex + 1`, theo thứ tự đội hình mang theo sau khi bỏ ô trống `null`; việc đổi người trong trận chỉ thay đổi `side.active`, **không** làm đổi `teamIndex`).

Quy tắc chọn kịch bản (không mâu thuẫn giữa A và B):
1. Nếu `config.scope === 'slot'`: dùng `config.bySlot[slot]` nếu tồn tại; nếu chưa cài cho slot đó → dùng kịch bản rỗng mặc định `{ moveMode: 'optimal', rules: [] }` (không tự rơi sang `byPokemon` để tránh bất ngờ).
2. Nếu `config.scope === 'pokemon'`:
   - Nếu `config.bySlot[slot]?.active === true` → dùng `config.bySlot[slot]` (ghi đè hỗn hợp A+B cho slot đó).
   - Ngược lại nếu `config.byPokemon[uid]` tồn tại → dùng `config.byPokemon[uid]`.
   - Ngược lại → dùng `{ moveMode: 'optimal', rules: [] }`.

*(Quyết định thiết kế — đề xuất của tôi để bạn kiểm tra khi duyệt.)*

### 3.2. Cấu trúc một dòng quy tắc (`AutoRule`)

```ts
type TurnGate =
  | { kind: 'always' }                    // liên tục mọi lượt
  | { kind: 'at'; turn: number }          // đúng lượt N (N >= 1)
  | { kind: 'every'; n: number; offset?: number } // mỗi N lượt (turn >= 1, (turn - (offset ?? 1)) % n === 0)
  | { kind: 'from'; turn: number }        // từ lượt N trở đi

type Condition =
  | { kind: 'selfHpLt'; pct: number }     // HP bản thân < pct% (1..99)
  | { kind: 'selfHpGt'; pct: number }     // HP bản thân > pct%
  | { kind: 'foeHpLt'; pct: number }      // HP mục tiêu địch < pct%
  | { kind: 'foeHpGt'; pct: number }      // HP mục tiêu địch > pct%
  | { kind: 'selfEnergyGe'; n: number }   // năng lượng >= n
  | { kind: 'selfStatus'; has: boolean; status?: string }  // bản thân có/chưa có trạng thái (bất kỳ hoặc cụ thể)
  | { kind: 'foeStatus'; has: boolean; status?: string }   // địch có/chưa có trạng thái
  | { kind: 'selfBoostLt'; stat: string; stages: number }  // bậc chỉ số bản thân < stages (-5..6)
  | { kind: 'foeBoostGt'; stat: string; stages: number }   // bậc chỉ số địch > stages (-6..5)
  | { kind: 'range'; value: 'melee' | 'far' }              // khoảng cách tới mục tiêu: sát (<=1) hay xa (>1)
  | { kind: 'foesAlive'; op: 'eq' | 'ge'; n: number }      // số địch còn sống (hữu ích 2v2 / chiêu diện rộng)

type ActionSpec =
  | { kind: 'move'; moveId: string; target?: TargetRule }  // dùng tên chiêu cụ thể (kiểu A)
  | { kind: 'slotMove'; index: 0 | 1 | 2 | 3; target?: TargetRule } // dùng ô chiêu #1..#4 (kiểu B)
  | { kind: 'role'; role: 'strongest' | 'buff' | 'heal' | 'status' | 'area'; target?: TargetRule } // theo vai trò (kiểu B & A)
  | { kind: 'switch'; mode: 'best' | 'next' }              // chủ động đổi Pokémon dự bị

type AutoRule = {
  id: string
  enabled: boolean
  turn: TurnGate            // mặc định { kind: 'always' }
  when: Condition[]         // 0..2 điều kiện (AND)
  action: ActionSpec
  step: StepOverride        // mặc định 'default'
}
```

### 3.3. Hằng số và nhãn hiển thị (tiếng Việt)

Mọi loại nhịp lượt, điều kiện, vai trò chiêu và hướng đi đều xuất dưới dạng hằng số trong `engine/autoSchema.mjs` để UI, validator và engine dùng chung một nguồn.

## 4. Thuật toán đánh giá (`engine/auto.mjs`)

Hàm thuần (không mutate `state`, không gọi `state.rng`):
- `decideAutoCommands(state, config, ctx?) → { commands: Command[], trace: AutoTrace[] }`
  - `Command` theo đúng chuẩn `engine/turn.mjs`: `{ uid, move: dir | dir[], use?: { move: moveId, target: uid | null }, switch?: reserveUid }`.
  - `ctx` tuỳ chọn: `{ lastSwitched?: Record<string, number> }` (lượt gần nhất từng vị trí đã chủ động đổi người, để chống lặp đổi liên tiếp).
- `decideAutoReplacement(state, pendingSlots, config) → string[]`

### 4.1. Thứ tự quyết định cho mỗi Pokémon đang ra sân (phe 0)

Ở 2v2, duyệt các Pokémon đang ra sân của phe 0 theo **thứ tự Speed giảm dần** (đồng nhất thứ tự hành động của S1; nếu hoà thì theo vị trí `teamIndex`) để con hành động trước giữ quyền chọn ô tối ưu trước.

Với mỗi Pokémon `c` (có `uid`, `slot = teamIndex + 1`):
1. Lấy tập lệnh hợp lệ `legal = legalCommands(state, uid)` gồm `{ moves, paths, uses, stepUses, stepUsesFor, switches, costOf, fixed? }` (đã tính đủ năng lượng, Taunt, Choice Lock, Disable, Torment, nạp lực/hồi sức, Assault Vest, cấm đổi khi bị trói).
2. **Trường hợp khoá chiêu (`legal.fixed === true`):** xuất `{ uid, move: pickStep(...), use: legal.uses[0] }` với bước di chuyển theo `script.moveMode` (`optimal` hoặc `stay`, tránh ô đồng đội đã đặt).
3. **Chọn mục tiêu địch (`pickTarget(rule.action.target ?? 'auto', moveId?)`):**
   - Trong danh sách địch còn sống `foes`:
     - `'lowestHp'`: địch có `% HP` thấp nhất.
     - `'weakest'`: địch chịu sát thương kỳ vọng cao nhất với chiêu đang xét (hoặc với chiêu mạnh nhất của `c` nếu xét điều kiện `when` trước khi có chiêu cụ thể).
     - `'maxDmg'`: địch gây sát thương dự kiến cao nhất lên `c` (ưu tiên diệt mối đe doạ lớn nhất).
     - `'auto'` (mặc định): ưu tiên địch có thể hạ gục trong 1 đòn (nếu có), sau đó theo `'weakest'`.
   - Khi kiểm tra điều kiện `when` phụ thuộc đối thủ (`foeHp*`, `foeStatus`, `foeBoostGt`, `range`):
     - Nếu `rule.action` chỉ định chiêu cụ thể (`move` / `slotMove`), truyền chiêu đó vào `pickTarget`; ngược lại dùng mục tiêu theo `rule.action.target ?? 'auto'` với chiêu gây sát thương cao nhất.
     - Điều kiện `range` đo khoảng cách **hiện tại trước khi bước** bằng `distance(c.pos, foe.pos)` (`melee`: `<= 1`, `far`: `> 1`).
4. Duyệt `script.rules` từ trên xuống (bỏ qua `enabled === false`):
   a. Kiểm tra `turnGate(rule.turn, nextTurn)` với `nextTurn = (state.turn ?? 0) + 1` (khớp nhãn "Lượt N" trên UI; lượt thay người sau khi gục không tăng `state.turn`). Với `every`: mặc định `offset = 1` → chạy ở lượt `1, 1+n, 1+2n…` (nếu `offset` đặt `0` → chạy ở `n, 2n, 3n…`).
   b. Kiểm tra toàn bộ `rule.when` (AND; 0 điều kiện = luôn đúng).
   c. Giải `rule.action` sang một `{ use }` hoặc `{ switch }` hợp lệ trong `legal`:
      - `move`: tìm phần tử `{ move: moveId, target }` trong `legal.uses` khớp `target` đã chọn (hoặc `target: null` với chiêu tự thân).
      - `slotMove`: lấy `moveId = c.moves[index]?.id`, giải như `move`.
      - `role`: lọc `legal.uses` theo vai trò:
        - `'strongest'`: chiêu có `previewMove(state, uid, u, 'stay').avg` cao nhất (nếu ở ô hiện tại bị out-of-range cận chiến thì chấm trên ô tốt nhất trong `legal.paths` còn đủ năng lượng).
        - `'heal'`: chiêu có `MOVES[id].heal` hoặc `MOVES[id].official?.category === 'heal'`.
        - `'buff'`: chiêu `cls === 'status'` tăng chỉ số bản thân hoặc đặt màn chắn/Tailwind/Trick Room/thời tiết/địa hình.
        - `'status'`: chiêu `cls === 'status'` gây trạng thái bất lợi (`brn/par/psn/tox/slp/confusion/taunt/leechseed…`) hoặc giảm chỉ số địch.
        - `'area'`: chiêu có `MOVES[id].spatial === 'area'` gây sát thương kỳ vọng cao nhất.
      - `switch`: nếu `legal.switches.length > 0` **và** chưa vừa chủ động đổi ở lượt trước (`ctx?.lastSwitched?.[slot] !== state.turn`), chọn `bestReplacement(state, 0, takenReserves)` (`mode === 'best'`) hoặc dự bị sống đầu tiên chưa được chọn (`mode === 'next'`). Xuất `{ uid, move: 'stay', switch: chosenUid }` (không tranh ô di chuyển; ô hiện tại của `c` vẫn giữ cho người vào thay). Nếu không đổi được → coi dòng không hợp lệ, xét tiếp dòng sau.
   d. Nếu hành động dùng chiêu hợp lệ: giải bước di chuyển `rule.step` (tránh các ô `claimedCells` mà đồng đội 2v2 đã đặt):
      - `'default'` → dùng `script.moveMode`.
      - `'stay'` → `'stay'`.
      - `'forward' | 'back' | 'laneUp' | 'laneDown'` → ánh xạ sang hướng engine `dir ∈ {'up', 'down', 'left', 'right'}`; dùng `[dir]` nếu `legal.moves.includes(dir)`, ô đích không nằm trong `claimedCells`, và `legal.stepUsesFor([dir])` vẫn chứa chiêu đã chọn; nếu không → rơi về `'stay'`.
      - `'optimal'` → chấm mọi đường đi hợp lệ `path` trong `legal.paths` mà ô đích không nằm trong `claimedCells` và `legal.stepUsesFor(path)` vẫn chứa chiêu đã chọn:
        - Chiêu gây sát thương: dùng `cellPreviews(state, uid, { move, target })` — ưu tiên ô đánh trúng được (`accuracy > 0`, `inRange`), tối đa hoá `dealAvg - 0.65 * takeMax` (nếu có ô giúp sống sót qua `takeMax < c.hp` và vẫn đánh trúng, ưu tiên hơn ô có `takeMax >= c.hp`).
        - Chiêu tự thân (buff/hồi máu/màn chắn): chọn ô có `takeMax` thấp nhất (hoà thì ưu tiên `'stay'` để tiết kiệm năng lượng).
   e. Đánh dấu ô đích vào `claimedCells`, ghi `trace.push({ uid, ruleId: rule.id, matched: true })`, dừng duyệt cho `c`.
5. **Dự phòng khi không khớp dòng nào:**
   - Nếu `script.moveMode === 'stay'`: chọn lệnh tốt nhất trong `rankCommands(state, uid)` có `move === 'stay'`; nếu không có thì dùng `{ uid, move: 'stay', use: legal.uses[0] }`.
   - Nếu `script.moveMode === 'optimal'`: chọn lệnh đầu tiên trong `rankCommands(state, uid)` mà ô đích không nằm trong `claimedCells`; nếu tất cả đều đụng ô thì rơi về `'stay'`.

### 4.2. Thay Pokémon khi gục (`decideAutoReplacement`)

Khi `useBattle` ở `phase === 'replace'` và Auto đang bật:
- Sau độ trễ ngắn (`350 ms / speed`, tối thiểu `80 ms`, tự huỷ nếu người chơi tắt Auto hoặc rời trang):
- Nếu `config.replace === 'best'`: chọn lần lượt bằng `bestReplacement(state, 0, taken)`.
- Nếu `config.replace === 'order'`: chọn các dự bị còn sống theo thứ tự trong `state.sides[0].team`.

### 4.3. Đồng bộ `phase` và `state.turn`

- `engine/session.mjs` dùng `session.phase === 'command' | 'replace' | 'over'`; `useBattle` ánh xạ sang UI `phase === 'choose' | 'playing' | 'replace' | 'over'`.
- Khi `useBattle` ở `phase === 'choose'`, `state.turn` đang là số lượt đã xong (`0` trước lượt 1). Auto truyền `commands` vào đúng `useBattle.choose(commands)` (bên trong `useBattle` tự truyền `session.turn` vào `session.submit(turn, playerCommands, aiCommands)`), còn `TurnGate` so với `nextTurn = state.turn + 1` để khớp nhãn "Lượt 1", "Lượt 2" hiển thị cho người chơi.

## 5. Tốc độ phát (`×1 / ×2 / ×4`) và nhịp Auto

- `fx/player.mjs`: đổi `rate` thành biến động và thêm phương thức `setTimeScale(nextRate)` trên object trả về của `createPlayer(input, { reduced, timeScale })`. Việc bỏ qua pha `cast` ở `timeScale >= 4` nằm ở `createPlayer` khi khởi tạo lượt mới (và `FxStage` nhận `timeScale` để `compile()` đồng bộ không sinh job cast ở ×4).
- `useBattle(setup, seed, speciesName, opts?: { timeScale?: Speed })`: thêm tham số tuỳ chọn thứ 4 (mặc định `{ timeScale: 1 }`), lưu `timeScaleRef` và gọi `player.current?.setTimeScale(timeScale)` ngay khi `timeScale` đổi giữa lượt đang phát.
- Nhịp chờ giữa hai lượt khi `phase === 'choose'` và Auto đang bật: `320 ms` (×1), `160 ms` (×2), `60 ms` (×4), hoặc `200 ms` khi `prefers-reduced-motion: reduce`. Effect quản lý timer phải **dọn timer cũ và lên lịch lại** khi `speed`, `autoOn`, `phase`, hoặc unmount thay đổi.
- **Can thiệp tay:**
  - Bấm vào ô Pokémon ta để mở bảng lệnh khi Auto đang bật sẽ **tắt Auto cho đến khi người chơi bấm bật lại** (`autoOn = false`, kèm thông báo ngắn "Đã tạm dừng Auto").
  - Đổi tốc độ `×1/×2/×4` hoạt động độc lập cả khi đánh tay lẫn khi bật Auto.

## 6. Lưu trữ theo tài khoản và đồng bộ

### 6.1. Cơ sở dữ liệu (Supabase)

Migration mới `supabase/migrations/20261125000300_battle_auto.sql` (kế tiếp `20261125000200_battle_unlock.sql`):
- Thêm cột `battle_auto jsonb not null default '{}'::jsonb` trên `public.trainer_profiles`.
- Hai RPC theo đúng chuẩn bảo mật của `20261124000200_trainer_teams.sql` (`security definer set search_path = ''`, kiểm tra `v_user := (select auth.uid())`, `revoke execute ... from public, anon; grant execute ... to authenticated;`):
  - `public.battle_auto_get() returns jsonb`: gọi `insert into public.trainer_profiles (user_id) values (v_user) on conflict do nothing` (mọi cột khác của `trainer_profiles` đã có default hợp lệ từ `20261121000000_trainer.sql`), trả `coalesce(battle_auto, '{}'::jsonb)`.
  - `public.battle_auto_set(p_config jsonb) returns jsonb`: kiểm tra `jsonb_typeof(p_config) = 'object'`, `(p_config->>'v') = '1'`, `octet_length(p_config::text) <= 16384`; cập nhật `trainer_profiles.battle_auto` và trả lại giá trị đã lưu.

### 6.2. Client (`src/pages/BattlePage/auto/store.mjs`) và URL trận

- `loadAutoConfig(deps)`: đọc từ `battle_auto_get()` khi đăng nhập, qua `sanitizeAutoConfig()`, đồng thời cache vào `localStorage` (`pokedex:battle-auto:v1`, bọc `try/catch`). Nếu lỗi mạng hoặc chưa có dữ liệu → dùng bản cache cục bộ hoặc mặc định (`enabled: false`, `speed: 1`, `replace: 'best'`, `scope: 'pokemon'`).
- `saveAutoConfig(deps, config)`: chuẩn hoá & xác thực bằng `sanitizeAutoConfig(config)` (giới hạn ≤ 60 kịch bản Pokémon, 6 slot, ≤ 12 quy tắc/kịch bản) trước khi ghi cache cục bộ và gọi `battle_auto_set(clean)`.
- Mở rộng `route.mjs`:
  - `battleUrl({ ticket, region, auto, speed })` thêm `&auto=0|1` và `&speed=1|2|4` khi được truyền.
  - Thêm `autoOverridesFromUrl(search) → { enabled?: boolean, speed?: Speed }` xác thực chặt (`auto` chỉ nhận `'0'|'1'`, `speed` chỉ nhận `'1'|'2'|'4'`; giá trị sai bị bỏ qua và rơi về mặc định tài khoản).

## 7. Giao diện và trải nghiệm người dùng (320px & Desktop)

### 7.1. Trước khi vào trận — trên thẻ `InfoCard` ở Bản đồ

Ngay cạnh / phía trên nút **Thách đấu ⚔** (chỉ hiện khi `canBattle && !lock`):
```
[ ● Auto ]  [ ×1 | ×2 | ×4 ]  [ ⚙ Kịch bản ]
[           Thách đấu ⚔                    ]
```
- Ban đầu tự điền theo mặc định tài khoản (`config.enabled`, `config.speed`).
- Bấm `Auto` hoặc `×1/×2/×4` chỉ áp dụng cho trận sắp vào (kèm 1 nút nhỏ trong trình soạn "Đặt làm mặc định" để lưu về tài khoản).
- Bấm `⚙ Kịch bản` mở popup **Trình soạn kịch bản Auto** (dùng chung component với màn hình trận đấu), có sẵn đội hình đang mang theo để cài ngay.

### 7.2. Trong trận — thanh điều khiển gọn ở `GameSheet`

Đặt trong cụm góc trên cùng với nút `📜` (Nhật ký) và `×` (Đóng), hoặc thành một viên thuốc gọn sát cạnh trên không đè lên thanh HP / lưới 3×3:
```
[ ▶ Auto ]  [ ×2 ]  [ ⚙ ]    ...    [ 📜 ] [ × ]
```
- Trên **320px**: thu gọn thành icon + nhãn ngắn (`Auto`, `×2`, `⚙`), chiều cao 30px, chạm tối thiểu 36×30px (hoặc vùng bấm đủ 40px), không cuộn ngang, CLS = 0.
- Khi Auto đang chạy: nút `Auto` sáng màu xanh/vàng rõ trạng thái (nhưng tôn trọng `prefers-reduced-motion`: không xoay/nhấp nháy liên tục, chỉ đổi nền + chấm tĩnh).
- Khi đang ở `phase === 'playing'`: người chơi vẫn đổi được `×1/×2/×4` và tắt/bật Auto ngay lập tức.

### 7.3. Popup Trình soạn kịch bản (`AutoSetupModal.tsx`)

Dùng chung ở cả Bản đồ (trước trận) và trong trận (mở bằng `⚙`):
- **Khối 1 — Mặc định chung:**
  - Công tắc: `Bật Auto mặc định khi vào trận`
  - Nút chọn tốc độ mặc định: `×1` · `×2` · `×4`
  - Khi Pokémon gục: `Lợi hệ nhất` · `Theo thứ tự đội`
- **Khối 2 — Chọn phạm vi (A hoặc B):**
  - Hai tab rõ ràng: **`Theo Pokémon (A)`** | **`Theo vị trí đội (B)`**
  - Ở tab A: dải chọn từng Pokémon trong đội (avatar + tên), chọn chiêu theo đúng 4 chiêu thật của Pokémon đó (hoặc theo vai trò).
  - Ở tab B: dải chọn `Vị trí 1 .. 6` + công tắc `Bật ghi đè vị trí này`, chọn chiêu theo `#1..#4` hoặc vai trò (*Chiêu mạnh nhất / Buff / Hồi máu / Gây trạng thái / Diện rộng*).
- **Khối 3 — Di chuyển mặc định của kịch bản:**
  - `Tự tối ưu ô (theo gây/nhận)` | `Đứng yên`
- **Khối 4 — Danh sách quy tắc (tối đa 12 dòng, duyệt từ trên xuống):**
  - Mỗi dòng là một thẻ gọn, xếp 1 cột trên 320px:
    - Hàng 1: số thứ tự `#1`, nút bật/tắt, nút `↑` / `↓` đổi ưu tiên, nút `✕` xoá.
    - Hàng 2: **Nhịp** (`Mọi lượt` / `Lượt N` / `Mỗi N lượt` / `Từ lượt N`) + nút `+ Điều kiện` (tối đa 2 điều kiện Nếu…).
    - Hàng 3: **Thì** (Chiêu / Đổi người) + **Đi** (`Mặc định` / `Tối ưu` / `Đứng yên` / `Tiến` / `Lùi` / `Lên` / `Xuống`) + **Đích** (chỉ hiện hoặc gọn cho 2v2).
  - Có **3 mẫu cài nhanh (Preset)** 1 chạm cho người mới:
    1. *Đánh nhanh* (mọi lượt: chiêu mạnh nhất + tự tối ưu ô)
    2. *Buff rồi đánh* (lượt 1: Buff; HP < 40%: Hồi máu; mọi lượt: chiêu mạnh nhất)
    3. *Giữ vị trí & bào trạng thái* (lượt 1 nếu địch chưa có trạng thái: Gây trạng thái; mọi lượt: chiêu mạnh nhất + đứng yên)
- **Chân popup:** nút `Lưu cho trận này` (khi mở trong trận) và `Lưu mặc định tài khoản`.
- Trợ năng: `role="dialog"`, `aria-modal="true"`, phím `Esc` đóng, không mất focus đột ngột.

## 8. Ràng buộc kỹ thuật và kiểm thử

- **Tất định & công bằng:** `engine/auto.mjs` không được mutate `state` và không gọi `state.rng`. Mọi lệnh xuất ra phải đi qua xác thực tương đương `legalCommands`.
- **Tương thích S1/S2/S3:**
  - Nhật ký trận (S2) vẫn ghi đầy đủ từng hành động do Auto thực hiện.
  - Ở tốc độ `×4`, `createPlayer` bỏ pha cast (S3 đã làm sẵn), số nổi và thanh HP vẫn cập nhật đúng, kết thúc trận vẫn nhận thưởng server qua `finishTicket` như đánh tay.
  - Khi người chơi thua/thắng trong lúc Auto bật, Auto tự dừng và hiện `ResultCard` bình thường.
- **Tối thiểu 320px & Desktop:** không cuộn ngang, không vỡ bố cục ở `320×640`, `390×844`, `768×1024`, `1280×800`, `1440×900`, cả thường lẫn `prefers-reduced-motion: reduce`.
- **Kiểm thử bắt buộc:**
  - Unit tests cho `autoSchema.mjs` (sanitize, giới hạn size/số quy tắc, fallback an toàn).
  - Unit tests cho `engine/auto.mjs` (nhịp lượt `at/every/from/always`, toàn bộ điều kiện `when`, ưu tiên A vs B, 4 hướng đi + đụng biên/thiếu năng lượng, chống va chạm 2v2, chống kẹt khi bị Taunt/Choice/hết năng lượng/bị trói, chống lặp đổi người, `decideAutoReplacement`).
  - Unit tests cho `createPlayer` với `setTimeScale` giữa chừng và `timeScale = 4`.
  - Unit tests cho `auto/store.mjs` (RPC + localStorage fallback khi storage lỗi).
  - E2E trình duyệt: bật Auto từ bản đồ ở `×4`, chạy hết trận không lỗi console, can thiệp tay tạm dừng Auto, lưu mặc định tài khoản, kiểm tra 320px + 1280px + reduced-motion.

## 9. Các điểm đã chốt sẵn để người thực hiện không phải đoán

- Quyền lưu DB: chỉ người dùng đã đăng nhập mới gọi `battle_auto_set`; nếu mất mạng vẫn dùng cấu hình đang có trong bộ nhớ + `localStorage` và báo lỗi lưu nhẹ nhàng trên modal (không chặn vào trận).
- Phạm vi migration: chạy local Supabase trước (không tự deploy VPS, không push).
- Khi mở trình soạn kịch bản từ Bản đồ (chưa vào trận), danh sách Pokémon của tab A đọc từ đội hình hiện tại (`loadPlayerTeam` hoặc danh sách cá thể + build nhẹ); nếu đang tải thì vẫn cho sửa tab B và cài đặt chung ngay.
