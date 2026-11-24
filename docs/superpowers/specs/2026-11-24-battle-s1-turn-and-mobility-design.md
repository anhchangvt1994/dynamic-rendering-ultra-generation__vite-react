# S1 — Thứ tự lượt, di chuyển và trạng thái kẹt

Ngày: 2026-11-24 · Trạng thái: chờ duyệt · Thuộc `2026-11-24-battle-overhaul-roadmap.md`

## Vì sao

Hiện engine giải quyết **mọi bước di chuyển trước, rồi mới tới chiêu** (`engine/turn.mjs`), nên Speed không giúp né, và di chuyển giống nhau cho mọi Pokémon. Người chơi muốn: Speed, hệ số và trạng thái của từng Pokémon quyết định khả năng di chuyển; bị trói/đóng băng/tê liệt thì có xác suất không di chuyển được và **luôn thấy nguyên nhân**.

## Mục tiêu / không làm

Mục tiêu: luật dễ giải thích bằng một câu ("nhanh hơn thì đi trước, né được"); engine vẫn tất định theo seed; mọi lần chặn hay trượt phát ra sự kiện có **mã lý do** để UI (S2) hiển thị.
Không làm: giao diện ước tính (S2), animation (S3), auto (S4), đổi công thức sát thương gốc. Anti-goal: thêm luật mới khiến người chơi phải học thêm.

## Phương án đã cân nhắc

1. **Giải quyết theo từng Pokémon: đi rồi ra chiêu ngay, xếp theo (ưu tiên chiêu, Speed). — Chọn.** Speed trở thành khả năng né một cách tự nhiên và dễ giải thích. Đổi lại phải sửa `turn.mjs`, AI và test.
2. Giữ "đi hết rồi mới ra chiêu", chỉ xếp thứ tự bước theo Speed. Không đổi được kết quả né (mọi bước vẫn xong trước chiêu) nên bỏ.
3. Né theo xác suất phụ thuộc tỉ lệ Speed. Ít sửa engine, nhưng kết quả ngẫu nhiên khó hiểu và không dự đoán được trên thanh ước tính nên bỏ.

## Luật

**Mỗi lượt:** người chơi chọn trước (như hiện tại) bước đi và chiêu cho mỗi Pokémon. Khi giải quyết, từng Pokémon lần lượt: kiểm tra kẹt → đi → ra chiêu. Thứ tự: ưu tiên chiêu giảm dần, rồi Speed hiệu dụng (đã gồm bậc, tê liệt, Tailwind, Choice Scarf, ability; Trick Room đảo ngược), hoà theo seed.

**Hệ quả né/trúng (chiêu line):** mục tiêu của chiêu bắn thẳng là **làn nó đứng lúc bắt đầu lượt**. Chiêu bay xuống làn đó tại thời điểm kẻ bắn hành động, trúng ai đứng đầu làn (có thể là đồng đội). Mục tiêu hành động trước và rời làn thì chiêu trượt; hành động sau thì không kịp né.

**Bậc tốc độ di chuyển** (so Speed hiệu dụng của Pokémon với trung bình Speed hiệu dụng các Pokémon đối thủ đang đấu — lựa chọn của tôi cho 2v2/2v1):

| Bậc | Điều kiện | Số ô tối đa/lượt | Năng lượng mỗi ô |
|---|---|---|---|
| Nhanh | ≥ 1,5× | 2 | 10 |
| Vừa | giữa | 1 | 20 |
| Chậm | ≤ 0,67× | 1 | 30 |

Hệ Bay hoặc ability Levitate: giảm một bậc chi phí (chậm→30→20, vừa→10; nhanh giữ 10). Bước đi 2 ô là hai bước liên tiếp, mỗi ô phải trống, không đi chéo. Tê liệt/trói không cộng thêm phạt chi phí vì đã có xác suất kẹt (quyết định của tôi, thay cho đề xuất trước đó).

**Kẹt (xác suất lấy từ PRNG seed của engine, một lần tung mỗi lượt cho mỗi Pokémon):**

| Trạng thái | Hiệu ứng |
|---|---|
| Đóng băng, Ngủ | 100% mất cả lượt (không đi, không ra chiêu) cho đến khi tan/tỉnh, theo luật status hiện có |
| Tê liệt | 25% mất cả lượt (một lần tung quyết định cả đi lẫn chiêu) |
| Trói (`partiallytrapped`) | 50% không đi được; vẫn ra chiêu |

**Sự kiện có lý do:** engine phát thêm hai loại sự kiện để UI luôn giải thích được:
- `blocked`: `{uid, what: 'step'|'turn', reason: 'frz'|'slp'|'par'|'trap', turn}`.
- `miss` (và `dodged`): thêm trường `reason`: `dodged` (mục tiêu rời làn trước khi chiêu bay tới), `accuracy` (kèm `chance` và bậc chính xác/né), `outOfReach` (melee quá tầm), `immune`.
- Sự kiện đổi bậc chỉ số kèm hệ số thực (ví dụ Công +1 → ×1,5).

## Trường hợp biên (quyết định của tôi, sau khi người xây đọc thử)

- **Thời điểm xét bậc tốc độ:** chốt đầu lượt, lúc chọn lệnh. Tailwind/Icy Wind/tê liệt dính giữa lượt chỉ có hiệu lực từ lượt sau, nên lệnh 2 ô đã chọn luôn hợp lệ và ước tính S2 khớp. Trick Room chỉ đảo thứ tự hành động, **không** đảo bậc di chuyển (tránh con chậm vừa đi trước vừa đi 2 ô).
- **Đóng băng/ngủ xét lúc giải quyết**, tại lượt hành động của chính Pokémon đó: tan băng/tỉnh ở lần kiểm tra này thì hành động bình thường cả đi lẫn chiêu. Sleep Talk và chiêu tự rã băng chỉ là chiêu, không cho bước. Bộ đếm ngủ trừ một lần mỗi lượt tại lần kiểm tra này, dù Pokémon chỉ định bước hay ra chiêu. Lúc chọn lệnh, Pokémon đang ngủ/đóng băng vẫn được chọn bước (vì có thể tỉnh/tan).
- **Ô đích bị chiếm lúc giải quyết** (đồng đội chưa đi hoặc bị kẹt): bước thất bại, hoàn năng lượng, sự kiện `blocked` với `reason: 'occupied'`. Bước 2 ô dừng ở ô cuối cùng đi được, chỉ trừ năng lượng cho ô đã đi.
- **Chiêu `long`** né như chiêu line (giống code hiện tại). **Melee (người chơi chốt):** tầm xét **đầu lượt**. Đầu lượt trong tầm thì trúng dù mục tiêu đi trước; ngoài tầm thì thất bại với `reason: 'outOfReach'`, không tốn năng lượng.
- **Xuyên thấu chiêu line (người chơi chốt, công thức chờ duyệt):** con đứng đầu làn nhận đủ sát thương; con đứng sau cùng làn nhận `calcDamage(đối với chính nó) × xuyên`, với `xuyên = min(0,5; max(0; (A/D − 1) × 0,5))`. A = Công/Công ĐB hiệu dụng của kẻ bắn (gồm bậc, ability, item); D = Thủ/Thủ ĐB hiệu dụng của con đứng trước. Chí mạng: bỏ buff thủ của con đứng trước (như luật crit gốc) và nhân `xuyên` ×1,5 (vẫn trần 0,5). Sự kiện `damage` của con sau có `reason: 'pierce'` và `shield: uid` con đứng trước.
- **Phạm vi S1:** engine + lớp dữ liệu `preview.mjs` (`previewMove`, `incoming` cập nhật theo thứ tự mới, chi phí bước theo bậc, bước 2 ô). Giao diện nhập lệnh 2 ô thuộc S2. S1 và S2 phát hành cùng nhau.
- **`clear-smog`, `spectral-thief`:** viết handler thật theo luật chính thức, không đánh dấu "chưa hỗ trợ" (người chơi yêu cầu thông số chính xác nhất).

## Choáng, rối loạn, nghỉ, tụ lực (người chơi chốt 2026-11-24)

Đây là luật tuỳ biến của dự án, không phải luật chính thức.

| Trạng thái | Luật |
|---|---|
| Choáng (flinch) | Kéo dài 2–5 lượt (PRNG seed), hết thì phát `cure`. Mỗi lượt: 25% tự đánh mình hoặc đồng đội; 10% không đi, không ra chiêu |
| Rối loạn (confusion) | 50% tự đánh mình hoặc đồng đội |
| Nghỉ (recharge) | Vẫn đi được, không ra chiêu |
| Tụ lực (charge) | Vẫn đi được |

Tự đánh: mục tiêu chọn ngẫu nhiên theo seed giữa bản thân và đồng đội đang ở sân; sát thương như rối loạn gốc (40 power, vật lý, không STAB, không khắc hệ). Mỗi kết quả phát sự kiện có `reason` (`flinch`, `confusion`, `recharge`) để UI hiển thị.

## Nguồn của mọi thay đổi

Mọi sự kiện đổi HP, chỉ số, trạng thái (`heal`, `damage` cuối lượt, `boost`, `status`, `cure`) phải có trường `source` (`{kind: 'move'|'ability'|'item'|'terrain'|'weather'|'side'|'status', id}`), để S3 luôn hiển thị nguyên nhân. Không có sự kiện đổi HP/chỉ số nào thiếu nguồn; có test quét.

## Bao phủ chiêu tác động chỉ số/sân

Cần test tự động quét toàn bộ `MOVES` (797 chiêu) có `effect` thuộc nhóm bậc chỉ số, sân (Trick/Wonder/Magic Room, Gravity, Tailwind, Ion Deluge, Mud/Water Sport), hoán/chép chỉ số (Power/Guard/Heart/Speed-Swap, Split, Power Trick, Psych Up, Topsy-Turvy, Haze, Belly Drum, Strength Sap), ability/item (Skill Swap, Role Play, Simple Beam, Worry Seed, Gastro Acid, Trick, Switcheroo, Entrainment), màn chắn, và xác nhận mỗi chiêu có handler hoặc được ghi rõ "chưa hỗ trợ". Kiểm tra riêng `clear-smog`, `spectral-thief` (chưa thấy handler riêng).

## Ràng buộc

Chỉ `.mjs` thuần trong `engine/`, không `Math.random`; kết quả tái lập theo `(seed, đội, chuỗi lệnh)`. Công thức sát thương gốc không đổi; hệ số ô giữ ở bước accuracy/other như hiện tại. Các test hiện có (172+) cập nhật khi thứ tự lượt đổi; thêm test cho từng luật ở trên.

## Để người xây quyết

Hình dạng lệnh cho bước 2 ô (ví dụ `move: ['left','up']`); cách AI (`ai/search.mjs`, `policy.mjs`) và `winrate` thích nghi với thứ tự mới; thước đo cân bằng sau khi đổi (dodge strategy hiện thắng AI 68%); tên mã lý do chính xác nếu cần thống nhất với S2.
