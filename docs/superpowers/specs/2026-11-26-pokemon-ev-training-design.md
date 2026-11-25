# Huấn luyện EV (thay cho IV) — Spec thiết kế

Ngày: 2026-11-26 · Trạng thái: chờ duyệt · Sửa lại `2026-11-25-pokemon-iv-training-and-battle-exp-design.md` (người chơi muốn huấn luyện **EV**, không phải IV).

## 1. Mục tiêu

- EV (`0..252` mỗi chỉ số, tổng `≤ 510`) có nhiều đường tăng ngoài cho ăn: **thuốc bổ, TP, tập luyện phòng nuôi, thắng đối kháng**.
- IV chỉ còn tăng bằng `Bottle Cap` / `Gold Bottle Cap` (đúng game gốc).
- Giữ nguyên: EXP đối kháng (đã chia đúng thang), TP từ đối kháng/mini-game/tập luyện, chống farm `too_fast`, chốt đội lúc `battle_claim`.

**Không làm:** không kéo EV chỉ số khác xuống khi huấn luyện; không cho client gửi số EV; không đụng `pokemon_care_act`.

## 2. Lưu trữ & công thức EV

- Thêm `pokemon_growth.ev_bonus smallint[6] default '{0,0,0,0,0,0}'` (EV từ huấn luyện, thứ tự HP/Công/Thủ/Công ĐB/Thủ ĐB/Tốc độ).
- `pokemon_build_ev(id)` mới:
  1. `care_i = min(252, 252 × chỉ_số_chăm_sóc_i / trần)` như cũ.
  2. `bonus_i = ev_bonus[i]` (đã đảm bảo `≤ 252` và tổng `≤ 510` khi cộng).
  3. Ngân sách còn lại cho phần chăm sóc: `room = 510 − Σbonus`. Nếu `Σcare > room` thì **chỉ phần chăm sóc** bị co theo tỉ lệ vào `room` (phần huấn luyện không bao giờ bị giảm).
  4. `ev_i = min(252, care_i' + bonus_i)`.
- Cộng EV (mọi nguồn) dùng chung helper `pokemon_ev_grant(ind, stat, amount) → số EV thực cộng`: `allowed = min(amount, 252 − ev_i, 510 − Σev)` (tính trên EV cuối hiện tại), cộng `allowed` vào `ev_bonus[stat]`.

## 3. Các nguồn EV

| Nguồn | Lượng | Ghi chú |
|---|---|---|
| Thuốc bổ (`hp-up`→HP, `protein`→Công, `iron`→Thủ, `calcium`→Công ĐB, `zinc`→Thủ ĐB, `carbos`→Tốc độ) | **+10 EV** | trừ 1 viên; nếu cộng được 0 → lỗi `ev_maxed`, không mất viên; không tăng `item_uses` |
| TP (`pokemon_train_ev(op, ind, stat)`) | **+4 EV / 20 TP** | thiếu TP → `not_enough_tp`; cộng được 0 → `ev_maxed`, không trừ TP |
| Tập luyện phòng nuôi (`pokemon_room_train(op, ind, stat)`) | **+8 EV** chỉ số chọn, **+20 TP**, **+5 EXP** | 3 buổi/ngày UTC, cần no ≥ 40, sạch ≥ 35, vui ≥ 35; trừ 22/18/12 (sàn 25); EV đầy vẫn tập được (chỉ nhận TP + EXP) |
| Thắng đối kháng (mỗi con trong đội đã chốt) | Hoang dã `2 + round(2S)` (2..4), Trainer `3`, Gym/Kahuna `6`, Tứ Thiên Vương `10`, Nhà vô địch `15` | Hoang dã: EV vào chỉ số gốc cao nhất của loài bị đánh bại. Trainer trở lên: EV vào chỉ số gốc cao nhất của **chính Pokémon đó** (máy chủ không biết đội đối thủ). Thua/hoà: 0 EV |
| Mini-game | không đổi (chỉ TP) | |

**Gỡ bỏ:** `pokemon_train_iv` (revoke + drop), tác dụng tăng IV của thuốc bổ, nút `+1 IV (TP)`. `Bottle Cap` / `Gold Bottle Cap` giữ nguyên.

## 4. Giao diện

- **BuildPanel:** bỏ nút `+1` trên thanh IV; thêm nút `+4 (20 TP)` cạnh thanh **EV** mỗi chỉ số (hiện `MAX` khi chỉ số đạt 252, khoá kèm lý do "Tổng EV đã đạt 510" khi đầy tổng); dòng tổng `EV: X/510` cạnh số TP; mục thuốc bổ đổi nhãn "Thuốc bổ (tăng EV) · +10 EV".
- **Phòng nuôi:** bấm **🏋 Tập (n/3)** mở hàng chọn 6 chỉ số (HP, Công, Thủ, Công ĐB, Thủ ĐB, Tốc độ) gọn trên 320px; chọn xong mới tập; báo `+8 EV Công · +20 TP · +5 EXP` (hoặc `EV đã đầy · +20 TP · +5 EXP`).
- **ResultCard đối kháng:** mỗi dòng thêm nhãn `+N EV <chỉ số>` khi thắng.
- `aria-label` đầy đủ, không cuộn ngang ở 320px.

## 5. Kiểm thử

- `training.mjs`: `evGrantAllowed`, `VITAMIN_EV = 10`, `EV_TP = { ev: 4, tp: 20 }`, `ROOM_TRAIN.gain = { ev: 8, tp: 20, exp: 5 }`, `battleEvFor(kind, S)`; bỏ `ivTpCost`, `vitaminGain`.
- SQL test: thuốc bổ +10 EV / `ev_maxed` không mất viên; TP +4 EV / 20 TP, `not_enough_tp`, `ev_maxed`; tổng 510 không vượt và không kéo chỉ số khác; room train chọn chỉ số + EV đầy vẫn nhận TP; thắng đối kháng cộng EV đúng chỉ số; `pokemon_train_iv` không còn tồn tại; idempotent mọi RPC.
- Trình duyệt 320px & 1280px: thuốc bổ, `+4 EV (20 TP)`, chọn chỉ số tập luyện, ResultCard.
