# Huấn luyện IV (A + B + D + Mini-game) & EXP Đối kháng — Spec thiết kế

Ngày: 2026-11-25 · Trạng thái: chờ duyệt · Mở rộng cho `pokemon_growth` (`20261118000100_pokemon_build_math.sql`), `pokemon_use_item`, `minigame_settle`, `pokemon_care_act`, `battle_finish`.

## 1. Mục tiêu và lý do

Hiện tại trong game, chỉ số cá thể (**IV**, từ `0..31`) chỉ có thể tăng bằng `Bottle Cap` / `Gold Bottle Cap` (đồ hiếm bậc 4, nhảy thẳng lên 31), còn 6 loại thuốc bổ bậc 3 (`HP Up`, `Protein`, `Iron`, `Calcium`, `Zinc`, `Carbos`) đã có trong túi nhưng chưa có tác dụng, và thắng/thua Đối kháng chưa cộng kinh nghiệm (**EXP**) cho Pokémon.

Mục tiêu:
- Tạo vòng lặp huấn luyện **IV tăng dần** gắn kết 4 hoạt động đã có: **Thuốc bổ (A)**, **Đối kháng (B)**, **Phòng nuôi & Bếp (D)** và **Mini-game cùng Pokémon**.
- Cộng **EXP cho đội Pokémon khi đấu Đối kháng** (thắng nhận đủ, thua/hoà nhận đúng **10% EXP**).
- Dùng **một điểm chung duy nhất** — **Điểm huấn luyện (TP — Training Points)** lưu trên từng cá thể Pokémon (`pokemon_growth.training_points`) — để người chơi tự do đầu tư vào đúng chỉ số IV mình muốn, không bị ép chơi cố định một mini-game hay đánh một hệ duy nhất.

**Không làm (anti-goal):**
- Không phá vỡ vai trò của `Bottle Cap` (nhảy thẳng 1 chỉ số → 31) và `Gold Bottle Cap` (cả 6 chỉ số → 31).
- Không cho phép client tự gửi số EXP hay TP (mọi phép tính và cộng/trừ nằm 100% ở PostgreSQL RPC `security definer`).
- Không vượt trần `IV = 31` hay trần cấp `cap = min(100, 50 + 10 * stars)` của hệ build hiện tại.

## 2. Phương án đã cân nhắc

- **Cách 1 (Đã chọn) — Hệ thống TP chung + 6 thuốc bổ trực tiếp + EXP đối kháng:**
  - Đối kháng, Mini-game và Tập luyện phòng nuôi đều thưởng **TP** vào `pokemon_growth.training_points` của từng cá thể.
  - Người chơi đổi TP → **+1 IV** cho chỉ số tự chọn trong `BuildPanel`, hoặc dùng 6 thuốc bổ để cộng IV trực tiếp không tốn TP.
  - Gọn dữ liệu (chỉ thêm 1 cột `training_points` + 1 cột theo dõi lượt tập ngày trên `pokemon_growth`), khớp hoàn toàn mô hình hiện có.
- **Cách 2 (Loại) — Gắn cứng từng mini-game / hệ đối thủ vào từng chỉ số IV:**
  - Bắt người chơi cày đúng trò họ không thích để nâng chỉ số mong muốn và làm rối luật.

## 3. Thiết kế chi tiết từng nguồn

### 3.1. Lưu trữ dữ liệu (PostgreSQL)

Migration mới `supabase/migrations/20261125000400_pokemon_iv_training_and_battle_exp.sql`:
- Mở rộng bảng `public.pokemon_growth`:
  - `training_points integer not null default 0 check (training_points >= 0)`
  - `trained_day date` (ngày UTC gần nhất đã tập ở Phòng nuôi)
  - `trained_today smallint not null default 0 check (trained_today >= 0)` (số buổi tập trong ngày UTC đó)
- Cập nhật `public.pokemon_build(p_individual)` trả thêm 3 trường trong JSON:
  - `'trainingPoints': coalesce(g.training_points, 0)`
  - `'trainedToday': case when g.trained_day = (now() at time zone 'utc')::date then coalesce(g.trained_today, 0) else 0 end`
  - `'trainDailyLimit': 3`

### 3.2. Hướng A — Dùng 6 thuốc bổ có sẵn nâng IV trực tiếp

Mở rộng RPC `public.pokemon_use_item(p_operation, p_individual, p_item, p_stat)` (tất cả thuốc bổ không tăng `item_uses`, idempotent theo `p_operation`):

| Item ID (có sẵn trong `items.mjs` & `quiz_items`) | Tên | Chỉ số (`idx 0..5`) | Mức tăng IV |
|---|---|---|---|
| `hp-up` | HP Up | `0` (HP) | `+2` nếu IV `< 20`, `+1` nếu IV `20..30` (chặn tại `31`) |
| `protein` | Protein | `1` (Công) | `+2` nếu IV `< 20`, `+1` nếu IV `20..30` |
| `iron` | Iron | `2` (Thủ) | `+2` nếu IV `< 20`, `+1` nếu IV `20..30` |
| `calcium` | Calcium | `3` (Công ĐB) | `+2` nếu IV `< 20`, `+1` nếu IV `20..30` |
| `zinc` | Zinc | `4` (Thủ ĐB) | `+2` nếu IV `< 20`, `+1` nếu IV `20..30` |
| `carbos` | Carbos | `5` (Tốc độ) | `+2` nếu IV `< 20`, `+1` nếu IV `20..30` |

- Trong `pokemon_use_item`: truyền nguyên `p_stat` vào `pokemon_build_begin` (để giữ tính idempotent chuẩn), sau đó ánh xạ cục bộ `v_stat` từ `p_item` (bỏ qua `p_stat` với 6 thuốc bổ); đồng thời cập nhật biểu thức `item_uses` để **không** tăng `item_uses` cho `gold-bottle-cap` và 6 thuốc bổ (`hp-up`, `protein`, `iron`, `calcium`, `zinc`, `carbos`).
- Nếu IV của chỉ số đó đã `>= 31` → ném lỗi `iv_maxed` (không trừ túi đồ).
- `Bottle Cap` (chọn 1 chỉ số → 31) và `Gold Bottle Cap` (6 chỉ số → 31) giữ nguyên.

### 3.3. Đổi TP → +1 IV (`pokemon_train_iv`)

RPC mới: `public.pokemon_train_iv(p_operation uuid, p_individual uuid, p_stat smallint) returns jsonb`:
- Dùng chung `pokemon_build_begin(p_operation, p_individual, 'train_iv', null, p_stat)` để đảm bảo idempotent và khoá bản ghi.
- Kiểm tra `p_stat between 0 and 5` và `g.iv[p_stat + 1] < 31` (nếu đã 31 → `iv_maxed`).
- Bảng chi phí TP theo mức IV **hiện tại** (trước khi nâng):

| IV hiện tại | Chi phí nâng +1 IV |
|---|---|
| `0 .. 19` | **100 TP** |
| `20 .. 25` | **200 TP** |
| `26 .. 30` | **350 TP** |

- Nếu `g.training_points < v_cost` → ném lỗi `not_enough_tp`.
- Trừ `training_points`, tăng `g.iv[p_stat + 1] := g.iv[p_stat + 1] + 1`, ghi `pokemon_build_ops`, trả về `pokemon_build(p_individual)`.

*(Một Pokémon có IV khởi điểm ~15 cần ~2.950 TP để kéo 1 chỉ số lên 31 hoàn toàn bằng TP, hoặc giảm mạnh khi kết hợp 6 thuốc bổ.)*

### 3.4. Hướng B + EXP Đối kháng (`battle_finish` & `battle_grant_growth`)

Thêm helper nội bộ `public.battle_grant_growth(p_user uuid, p_ticket public.battle_tickets, p_won boolean) returns jsonb` được gọi trong `public.battle_finish(p_ticket, p_winner, p_turns)`:
- Xác định bậc đối thủ `v_kind` giống hệt `battle_grant`:
  - Nếu `p_ticket.kind = 'gym'`: tra `battle_gyms()` theo `g->>'id' = p_ticket.target` để lấy `v_kind = g->>'kind'` (`'gym' | 'kahuna' | 'elite4' | 'champion'`).
  - Nếu `p_ticket.kind = 'pokemon'`: tính độ mạnh `S ∈ [0..1]` từ `pokemon_shard_catalog` giống hệt công thức trong `battle_grant` (`captureRate`, `mythical`/`legendary`, `powerLevel`).
  - Nếu `p_ticket.kind = 'npc'`: `v_kind = 'npc'`.
- Xác định đội Pokémon của người chơi trên server từ `trainer_profiles.team` (hoặc slot `active_team` trong `trainer_teams` nếu `trainer_profiles.team` rỗng), chỉ lấy các cá thể còn thuộc `p_user` (tối đa 6 con).
- Tính cấp trung bình `L = greatest(1, round(avg(level)))` của đội (tính từng con qua `pokemon_level_from_exp`) để EXP tăng theo giai đoạn chơi (khớp đường cong `n^3` của `pokemon_level_exp`).
- Bảng thưởng **EXP** và **TP** cho **mỗi Pokémon trong đội** khi **Thắng** (`p_won = true`):

| Bậc đối thủ (`v_kind`) | EXP cơ bản mỗi con | TP mỗi con |
|---|---|---|
| `pokemon` (hoang dã, độ mạnh `S ∈ [0..1]`) | `greatest(30, round((0.25 + 0.30 * S) * L * L))` | `15 + round(25 * S)` (`15..40 TP`) |
| `npc` (Trainer) | `greatest(50, round(0.50 * L * L))` | `30 TP` |
| `gym` / `kahuna` | `greatest(100, round(0.95 * L * L))` | `60 TP` |
| `elite4` | `greatest(160, round(1.50 * L * L))` | `100 TP` |
| `champion` | `greatest(240, round(2.20 * L * L))` | `150 TP` |

- Khi **Thua** (`'foe'`) hoặc **Hoà** (`'draw'`, tức `p_won = false`):
  - **EXP = `greatest(1, round(0.10 * winExp))`** (**đúng 10% EXP** như người chơi yêu cầu).
  - **TP = `0`**, vật phẩm/mảnh/huy hiệu = không trao.
- **Ghi vào DB:** với từng cá thể trong đội, cộng `bonus_exp += exp` và `training_points += tp` (tạo dòng `pokemon_growth` bằng `pokemon_birth_iv(potential)` nếu chưa có); tính `levelBefore` và `levelAfter` bằng `pokemon_level_from_exp`.
- **Gộp vào `battle_finish` và tính idempotent:**
  - Nếu `v_t.status in ('won', 'lost', 'draw')` (vé đã kết thúc trước đó): đọc lại dòng đã lưu trong `battle_rewards` và trả `jsonb_build_object('status', v_t.status, 'rewards', v_saved)` (không ném lỗi `used` khi retry cùng vé đã kết thúc; chỉ ném `used` nếu `v_t.status = 'issued'` chưa được claim).
  - Khi `v_t.status = 'playing'`:
    - Nếu thắng: `v_rewards := public.battle_grant(v_user, v_t) || jsonb_build_object('growth', public.battle_grant_growth(v_user, v_t, true))`.
    - Nếu thua/hoà: `v_rewards := jsonb_build_object('growth', public.battle_grant_growth(v_user, v_t, false))` (không chèn vào `battle_defeated`).
    - Lưu `v_rewards` vào `public.battle_rewards` cho cả thắng, thua lẫn hoà để retry an toàn.

### 3.5. Mini-game cùng Pokémon (`minigame_settle`)

Mở rộng phiên bản mới nhất của `public.minigame_settle` (dựa trên `20261123000400_minigame_jigsaw.sql`, dòng 193–231, giữ nguyên toàn bộ logic 6 game hiện có):
- Khi round có Pokémon đi cùng (`v_round.pokemon_id is not null`) **và** người chơi **thắng** (`v_win`):
  - Cộng thêm **TP** cho Pokémon đi cùng theo độ khó `v_d ∈ {1, 2, 3}`:
    - Dễ (`1`): **+25 TP**
    - Thường (`2`): **+45 TP**
    - Khó (`3`): **+75 TP**
  - Thua: **+0 TP** (vẫn giữ nguyên phần EXP thua hiện tại của mini-game).
- Cập nhật câu `insert into public.pokemon_growth(individual_id, user_id, iv, bonus_exp, training_points) ... on conflict (individual_id) do update set bonus_exp = ..., training_points = public.pokemon_growth.training_points + excluded.training_points`.
- Thêm `'tp', v_tp` vào `v_receipt` (cạnh `'exp', v_exp`). Cập nhật kiểu `outcome` trong `src/pages/MiniGamePage/useMiniGame.ts` và hiển thị `+N TP` cạnh `+N EXP` tại `src/pages/MiniGamePage/MiniGameHost.tsx` (chỗ render `outcome.exp`).

### 3.6. Hướng D — Tập luyện trong Phòng nuôi (gắn với Bếp)

Thêm hành động **Tập luyện (`train`)** vào Phòng nuôi (`pokemon_room_train` RPC):
- RPC mới: `public.pokemon_room_train(p_operation uuid, p_individual uuid) returns jsonb`:
  - Idempotent theo `p_operation` qua `pokemon_build_begin(p_operation, p_individual, 'room_train', null, null)`.
  - Kiểm tra giới hạn ngày: tối đa **3 buổi/ngày** mỗi Pokémon (reset `00:00 UTC`). Nếu `trained_today >= 3` → lỗi `train_daily_limit`.
  - Kiểm tra thể lực hiện tại sau phân rã thời gian (`pokemon_care_now`): yêu cầu `hunger >= 40` và `clean >= 35` và `fun >= 35`. Nếu thiếu → lỗi cụ thể (`too_hungry` / `too_dirty` / `too_tired`), gợi ý người chơi nấu ăn ở Bếp / tắm / vuốt ve.
  - Tiêu hao khi tập: `hunger - 22`, `clean - 18`, `fun - 12` (không xuống thấp hơn `CARE.FLOOR = 25`), cập nhật `pokemon_care`.
  - Phần thưởng: cộng **+40 TP** + **+15 EXP** (`bonus_exp`) cho Pokémon đó, tăng `trained_today += 1` (và set `trained_day = current_utc_date`).
  - Ghi `pokemon_build_ops` và trả về `{ care, build, gain: { tp: 40, exp: 15 } }`.
- Kết nối trong `Room.tsx` (nơi đã có sẵn cả `care = useCare(individual)` và `buildApi = useBuild(individual.id, affection)`):
  - `useBuild` thêm `trainIv(stat)` (gọi `pokemon_train_iv`) và `roomTrain()` (gọi `pokemon_room_train`, cập nhật trực tiếp state `build` từ `receipt.build`).
  - `useCare` thêm `sync(nextCare)` (hoặc `Room.tsx` gọi hàm đồng bộ từ `receipt.care`) để thanh no/sạch/vui cập nhật ngay lập tức không cần tải lại trang.

*(Ghi chú: tách thành RPC riêng `pokemon_room_train` thay vì sửa `pokemon_care_act` để tránh vỡ các migration patch chuỗi trên `pokemon_care_act` như trong `20261118000200`.)*

## 4. Giao diện người dùng (320px & Desktop)

### 4.1. Phòng Pokémon — `BuildPanel.tsx`, `Room.tsx`, `useBuild.ts`

- **Phòng nuôi (`Room.tsx`):** thêm nút **🏋 Tập luyện** bên cạnh *Cho ăn / Tắm / Vuốt ve*:
  - Hiện số buổi còn lại trong ngày (`3/3`) lấy từ `buildApi.build.trainedToday / trainDailyLimit` và lý do khoá rõ ràng nếu đói/bẩn/mệt hoặc hết lượt.
  - Khi tập xong: chạy hiệu ứng vui trên sprite + bong bóng nổi `+40 TP · +15 EXP`, cập nhật đồng thời thanh thể lực (`care`) và `buildApi.build`.
- **Bảng chỉ số (`BuildPanel.tsx`):**
  - Mở rộng kiểu `Build` (`trainingPoints`, `trainedToday`, `trainDailyLimit`) và thêm mã lỗi mới vào `BUILD_ERRORS` (`not_enough_tp`, `train_daily_limit`, `too_hungry`, `too_dirty`, `too_tired`).
  - Hiện huy hiệu **Điểm huấn luyện: `X TP`** ngay đầu mục chỉ số IV.
  - Cạnh mỗi trong 6 dòng chỉ số (HP, Công, Thủ, Công ĐB, Thủ ĐB, Tốc độ), khi `IV < 31`: thêm nút gọn **`+1 IV (100 TP)`** (gọi `buildApi.trainIv(i)`, tự hiển thị đúng giá 100/200/350 TP; khoá kèm lý do nếu chưa đủ TP; hiện `MAX` khi đạt 31).
  - Mục **Thuốc bổ (tăng IV):** thêm 6 loại thuốc bổ (`VITAMINS = ['hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos']`) tách riêng với `USABLE` (`bottle-cap`, `gold-bottle-cap`, `rare-candy`), hiện số lượng trong túi + nút `+2 IV` / `+1 IV` (gọi `applyItem(id)`), khoá khi hết túi hoặc IV chỉ số đó đã `31`.
  - Đảm bảo gọn gàng, không tràn ngang ở `320px`.

### 4.2. Màn hình kết quả Đối kháng (`BattlePage/ui/ResultCard.tsx` & `GameSheet.tsx`)

- `GameSheet.tsx`: gọi `onResult(over)` và nhận `rewards` cho **cả thắng, thua lẫn hoà** (bỏ điều kiện chặn `if (over.winner !== 0) return`).
- `ResultCard.tsx`: hiển thị khối **Kinh nghiệm & Huấn luyện** (cho cả thắng lẫn thua/hoà):
  - Liệt kê từng Pokémon trong đội (avatar nhỏ, tên, `+N EXP`, `+M TP` nếu thắng, và huy hiệu **`Lv X → Lv Y`** nổi bật khi lên cấp).
  - Khi thua/hoà, ghi chú ngắn: *"Nhận 10% EXP kinh nghiệm chiến đấu"*.

### 4.3. Màn hình kết quả Mini-game (`MiniGamePage/MiniGameHost.tsx` & `useMiniGame.ts`)

- Khi ván thắng có Pokémon đi cùng và `outcome.tp > 0`: hiện thêm nhãn **`+{outcome.tp} TP`** ngay cạnh **`+{outcome.exp} EXP`** trên thẻ kết quả ván.

## 5. Hằng số chung & Kiểm thử song song JS/SQL

Tạo file hằng số dùng chung `src/pages/MyPokemonPage/build/training.mjs` (được cả UI, unit test và `sqlParity` đối chiếu):
- `VITAMIN_STAT = { 'hp-up': 0, protein: 1, iron: 2, calcium: 3, zinc: 4, carbos: 5 }`
- `vitaminGain(currentIv) → currentIv >= 31 ? 0 : currentIv < 20 ? 2 : 1`
- `ivTpCost(currentIv) → currentIv < 20 ? 100 : currentIv <= 25 ? 200 : 350`
- `ROOM_TRAIN = { dailyLimit: 3, minNeeds: { hunger: 40, clean: 35, fun: 35 }, cost: { hunger: 22, clean: 18, fun: 12 }, gain: { tp: 40, exp: 15 } }`
- `MINIGAME_TP = [25, 45, 75]` (theo độ khó 1/2/3 khi thắng)
- `BATTLE_GROWTH` (công thức EXP & TP theo loại đối thủ, `LOSE_EXP_RATIO = 0.10`)

**Kiểm thử bắt buộc:**
- Unit tests cho `training.mjs` (chi phí TP theo ngưỡng 19/20/25/26/30/31, mức tăng thuốc bổ 19→21 và 20→21 và 30→31, EXP thắng/thua 10%, TP mini-game, điều kiện tập phòng nuôi).
- Unit tests cho `MyPokemonPage/build/client.mjs` (`trainIv`, `roomTrain`, `useItem` với 6 thuốc bổ, `BUILD_ERRORS` mới).
- SQL integration tests chạy trực tiếp trên local Supabase (`colima-supabase`) kiểm tra từng RPC:
  1. `pokemon_use_item` với cả 6 thuốc bổ (+2 khi <20, +1 khi ≥20, chặn tại 31 không trừ túi, idempotent).
  2. `pokemon_train_iv` trừ đúng 100/200/350 TP, từ chối khi thiếu TP (`not_enough_tp`) hoặc đã 31 (`iv_maxed`), idempotent.
  3. `pokemon_room_train` kiểm tra ngưỡng thể lực (`too_hungry`/`too_dirty`/`too_tired`), trừ thể lực về sàn 25, cộng 40 TP + 15 EXP, chặn lần thứ 4 trong ngày (`train_daily_limit`).
  4. `battle_finish` thắng cộng EXP + TP cho cả đội, thua/hoà cộng đúng 10% EXP và 0 TP, gọi lặp lại không cộng trùng.
  5. `minigame_settle` thắng cộng đúng 25/45/75 TP cho Pokémon đi cùng, thua cộng 0 TP.
- Kiểm thử trình duyệt (320px & 1280px): vào Phòng nuôi bấm Tập luyện, dùng thuốc bổ / +1 IV bằng TP trong `BuildPanel`, và kiểm tra `ResultCard` sau trận Đối kháng hiện đúng EXP/TP.
