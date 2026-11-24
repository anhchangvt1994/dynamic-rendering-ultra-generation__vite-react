# Battle Pokémon — thiết kế

Ngày: 2026-11-15 · Trạng thái: chờ duyệt · Nguồn luật: `docs/superpowers/research/2026-11-14-battle-mechanics.md` (Showdown commit `7e74376`, Gen 9)

## 1. Mục tiêu

Trận battle Pokémon theo luật chính thức Gen 9, thêm một lớp **ô sân 3×5 mỗi bên**, đấu với NPC/Pokémon trên `/ban-do` (AI độ khó cao), giao diện và hiệu ứng pixel nổi bật. Thiết kế sẵn đường cho PvP trực tuyến sau này (không làm ở giai đoạn này).

**Điều kiện vào trận:** trainer có đội đang dùng (`trainer_profiles.team`) với ít nhất 1 Pokémon. Không đủ thì nút "Thách đấu" bị khoá, kèm lý do và lối tới trình quản lý đội.

## 2. Phạm vi

Có: engine, dữ liệu tĩnh, lớp ô sân, AI, UI trận, VFX, địa hình/thời tiết, tích hợp bản đồ (NPC, gym canon, Pokémon hoang).
Chưa có (để sau): PvP, item mang theo cho người chơi (cột `held_item`), phần thưởng chi tiết, Z/Mega/Tera, ability/item ngoài danh sách ưu tiên.

Chế độ trận: **1v1, 2v2, 2v1**. 2v1 chỉ hợp lệ khi bên 1 con là legendary / mythical / ultra beast (cờ lấy từ species). Mỗi bên có thể mang cả đội (≤6), mỗi lúc chỉ các con đang ra sân; con gục thì chọn con kế; không đổi con tự nguyện ở giai đoạn 1 (đổi con = bước sau).

## 3. Kiến trúc: 3 lớp

```
src/pages/BattlePage/
  engine/      thuần .mjs, không React/DOM, không Math.random — chỉ seed
  data/        file JSON tĩnh sinh bởi script (moves, species types, flags)
  ai/          chọn hành động bằng cách mô phỏng chính engine
  ui/ + fx/    React + canvas; chỉ phát lại danh sách sự kiện
```

Cổng duy nhất: `step(state, commands) → { state, events }`. Lệnh và sự kiện là JSON thuần có số thứ tự lượt `turn`. UI, AI, server sau này đều chỉ đi qua cổng này. PRNG có seed (`mulberry32`/dùng `rng.mjs` sẵn có của bản đồ); trận = `(seed, đội hình hai bên, chuỗi lệnh)` → kết quả tái lập được.

### 3.1 Engine (luật chính thức)

Theo đúng nghiên cứu, mỗi mục có test với giá trị tham chiếu:
- Chỉ số cuối: lấy từ `pokemon_build()` (đã có, công thức chính thức).
- Sát thương: `floor(floor(floor(2L/5+2)·P·A/D)/50)+2`, thứ tự modifier: spread → weather → crit → random 85–100 → STAB → type → burn → other → min 1; helper `mod4096`/`chain`.
- Thứ tự lượt: (lệnh di chuyển) → priority → Speed hiệu dụng (stage, liệt, Tailwind, Trick Room, Choice Scarf, ability tốc độ) → hoà bằng shuffle theo seed.
- Độ chính xác/né (stage ±6), crit (1/24, 1/8, 1/2, 1), stage chỉ số.
- Trạng thái: bỏng, liệt, độc, độc nặng, ngủ, đóng băng, rối loạn, flinch, leech seed, trói; protect.
- Thời tiết: nắng, mưa, bão cát, tuyết. Địa hình: điện, cỏ, sương, tâm linh. 5 lượt (8 nếu có vật phẩm).
- Chiêu: đa đòn, recoil, drain, sát thương cố định, OHKO, charge/recharge, Struggle.
- Item (~30 ưu tiên giai đoạn 1) và ability (~40) cài như hook theo sự kiện, danh sách theo §7 nghiên cứu. Ngoài danh sách: bỏ qua, ghi log "chưa hỗ trợ".
- **Năng lượng** thay PP: mỗi bên có thanh năng lượng; chiêu tốn năng lượng theo `ceil(100/PP gốc)` hạn chế 5–40, hồi +20/lượt; không đủ năng lượng → Struggle. (Quyết định của tôi, đổi được.)

### 3.2 Lớp ô sân 3×5

Mỗi bên 3 làn × 3 cột, cột 0 sát lưới giữa. **Đã thay bởi `2026-11-24-battle-s1-turn-and-mobility-design.md`** (bậc tốc độ, đường đi 1–2 ô, một hành động mỗi Pokémon, kẹt, xuyên thấu). Khoảng cách giữa hai Pokémon cùng làn = `colA + colB + 1`, cộng `|laneA − laneB|` theo chiều ngang.

~~Mỗi lượt có **hai pha lệnh**: (1) di chuyển một ô (lên/lùi/trái/phải) hoặc đứng yên, (2) chọn chiêu. Pha di chuyển của cả hai bên luôn được giải quyết trước pha chiêu (lớp "switch" trong thứ tự lượt); hoà theo seed.~~ (S1: mỗi Pokémon kiểm tra kẹt → đi → ra chiêu ngay, theo ưu tiên rồi Speed.)

Phân loại chiêu theo dữ liệu chính thức (`target` + `flags`):

| Loại | Quy tắc | Né ngang | Hệ số khoảng cách |
|---|---|---|---|
| line (211) | bay theo làn tới ô đầu tiên có người | **trượt 100%** nếu mục tiêu rời làn trong lượt này (trúng con khác trong làn nếu có) | acc ×0.95, dmg ×0.96 mỗi ô quá tầm; sàn acc ×0.75, dmg ×0.85 |
| melee (240) | phải trong tầm 1–2 ô, nếu không thì chiêu thất bại, không tốn năng lượng | không né được | không phạt trong tầm |
| homing (17) | luôn trúng | không né được | dmg ×0.97 mỗi ô; sàn ×0.85 |
| area (62) | phủ cả hàng cột/vùng quanh ô ngắm | chỉ thoát bằng cách rời vùng | −5%/ô từ tâm, sàn ×0.75; spread ×0.75 khi trúng ≥2 mục tiêu |
| long range (`any`/`distance`) | thuộc line nhưng không phạt khoảng cách | như line | không |
| non-spatial (status, self, field) | không dùng ô | — | — |

- Lùi một ô = xa hơn → sát thương và độ chính xác (chiêu không 100%) giảm theo bảng trên, có trần. Tiến một ô = ngược lại, có trần cộng (sát thương tối đa ×1.15, acc tối đa ×1.1 — đặt thành hằng số, chỉnh sau khi cân bằng).
- Hệ số ô là các modifier cố định (4096) đặt ở bước accuracy và bước "other"; **công thức gốc không bị sửa**. Tổng hệ số khoảng cách không vượt ×0.64 dmg / ×0.75 acc.
- Ở 2v2/2v1, ô bị chiếm không cho di chuyển vào; chiêu line trúng con đầu tiên trên làn.

### 3.3 Thanh thắng (đỏ–xanh)

Mô phỏng nhanh 150 ván từ trạng thái hiện tại bằng engine + AI (seed riêng, không ảnh hưởng seed trận), chạy trong Web Worker, cập nhật mỗi lượt. Hiển thị tỉ lệ thắng mỗi bên; thanh lấn theo độ lệch. Giá trị là ước lượng, ghi rõ trên UI.

### 3.4 AI độ khó cao

Mỗi lượt: liệt kê hành động hợp lệ (ô × chiêu), mô phỏng 1–2 lượt bằng chính engine với nhiều mẫu seed, chọn hành động có kỳ vọng tốt nhất; mô hình hoá phản ứng của người chơi bằng "đối thủ chọn nước tốt nhất" (minimax nông) pha ngẫu nhiên nhỏ để không bị đoán. Giới hạn ngân sách thời gian 150 ms/lượt (Worker). Gym leader: độ sâu tối đa + đội canon cố định. NPC/hoang: đội sinh theo cấp người chơi (loài hiện có của NPC/hoang, cấp ±3, nature/IV/4 chiêu chọn thông minh theo STAB + phủ hệ).

## 4. Dữ liệu

Script `scripts/pokemon-battle/build-battle-data.mjs` đọc cache PokéAPI (`.superpowers/pokeapi-build/move/*.json`) và snapshot Showdown `moves.ts`, ghi file ESM tĩnh `data/battle-data.mjs`: mỗi chiêu `{id, type, class, power, accuracy, priority, target, flags, secondary, crit, multihit, recoil, drain, heal, minTurns, spatial}`; mỗi loài `{types, weight, legendary}`; bảng khắc hệ 18×18. Máy chủ và client import cùng file. **Không** thêm cột Postgres cho dữ liệu tham chiếu. Gen filter: bỏ 138 chiêu "Past"; ánh xạ id lệch (`vice-grip`↔`visegrip`). Thiếu `meta` (77 chiêu) lấy từ Showdown.

Chiêu đặc biệt viết tay (~100–150 chiêu quan trọng); chiêu chưa hỗ trợ không xuất hiện trong bộ chiêu NPC và hiện mờ cho người chơi.

## 5. Giao diện trận

Một trang `/doi-khang` (`BattlePage`) lazy, vừa 320px, tôn trọng reduced-motion, không layout shift.

**Phần trên (sân khấu thông tin):** hai khung avatar webp động (cỡ vừa, ~160–220px), đặt đối diện, nghiêng ngược nhau kiểu tem vật lý. Giữa là **thanh đỏ–xanh** lấn nhau theo tỉ lệ thắng. Mỗi bên có bảng: huy hiệu "ra đòn trước" (ưu tiên + Speed), HP (số + thanh), năng lượng, chip buff (tăng chỉ số nào, mấy bậc), chip bất lợi (bỏng, liệt…), con còn lại trong đội. Avatar có animation: tụ lực, lao ra khi ra chiêu, rung/nháy trắng khi trúng, gục. Chuyển cảnh webp theo sự kiện của engine.

**Phần dưới (sân đấu):** hai sân 3×5 nghiêng phối cảnh, mỗi ô là một viên gạch. Sprite pixel (gif động) đứng trên ô, bóng đổ theo địa hình. Lệnh di chuyển: bấm ô kề hoặc 4 nút hướng; ô hợp lệ sáng lên. Chọn chiêu: 4 thẻ chiêu hiện hệ, sức mạnh, độ chính xác **đã tính theo vị trí hiện tại** (xem trước hệ số khoảng cách, khắc hệ "gấp đôi/yếu").

Phong cách và bố cục phá cách, bắt mắt nhưng thống nhất với hệ sticker/viền mực của `/ban-do` (màu hệ, viền dày, hiệu ứng nảy). Chi tiết thị giác chốt khi vào plan (có mockup duyệt trước khi code UI).

## 6. Hiệu ứng (VFX)

- Dùng **pixelfx** (MIT, không phụ thuộc thư viện) làm nguồn: `moves`, `fire`, `water`, `ice`, `lightning`, `impacts`, `status`, `nature`, `shadow`, `holy`, `weather`. Một canvas độ phân giải thấp phủ lên sân, phóng `image-rendering: pixelated`. Hiệu ứng nhận `palette` → đổi màu theo hệ và hoà theo bảng màu địa hình.
- **Chưa kiểm chứng:** chạy trong Vite, kích thước bundle, import từng hiệu ứng (`pixelfx/fx/...`). Task đầu của plan là spike kiểm tra; nếu không đạt, tự dựng lớp hạt pixel theo cùng hợp đồng (`createFx/draw/update`).
- Mỗi chiêu = bảng ánh xạ `(hệ, loại chiêu) → hiệu ứng pixelfx` + 3 pha: tụ lực → bay/va chạm → dư chấn (hit-stop 0.1–0.15s, rung màn hình, flash). Line bay theo làn; area phủ vùng; melee lao tới ô mục tiêu.
- Hiệu ứng trạng thái trên Pokémon dùng nhóm `status` (bỏng, liệt, ngủ…).
- Tất cả được điều khiển bằng danh sách sự kiện của engine (không tự tính logic).

## 7. Địa hình và thời tiết

8 địa hình sân: cỏ, nước, sa mạc, tuyết, núi lửa, hang, thành phố, sân gym. Mỗi loại có: bảng màu gạch, vật trang trí, hiệu ứng nền, và (tuỳ chọn) địa hình/thời tiết mặc định của trận (tuyết → snowscape, núi lửa → nắng, nước → mưa…). Chọn theo vùng/zone bản đồ nơi NPC/Pokémon đứng. Thời tiết đổi giữa trận (bằng ability/chiêu) có hiệu ứng toàn sân. Mọi hệ số thời tiết/địa hình đi qua engine.

## 8. Tích hợp

- Thẻ thông tin NPC/gym/Pokémon trên `/ban-do` thêm nút "Thách đấu" (hiện thông báo vì sao không đủ điều kiện nếu không có đội).
- Dữ liệu đội của người chơi lấy từ `trainer_teams` (đội active) + `pokemon_build()`.
- Phần thưởng: giai đoạn đầu chỉ XP/điểm nhỏ, chốt ở plan. Kết quả trận NPC chạy ở client nên không tin cậy → thưởng nhỏ; sau này server mô phỏng lại từ `(seed, lệnh)` để xác nhận.

## 9. Đường tới PvP

Engine không dùng `Math.random`/thời gian thực; lệnh/sự kiện là JSON; trạng thái nối tiếp được. Cùng module chạy trên server là có trận PvP (server giữ seed, nhận lệnh từ hai bên, phát sự kiện). Giai đoạn này không làm ghép trận/đồng bộ; chỉ giữ ranh giới đúng.

## 10. Kiểm thử

`node --test` cho engine: công thức sát thương với vector tham chiếu từ Showdown, thứ tự lượt, accuracy/crit, từng trạng thái/thời tiết/địa hình, lớp ô (né ngang, trần hệ số), tính tái lập theo seed, AI không chọn hành động bất hợp lệ. QA trình duyệt (puppeteer) cho UI/VFX ở 320/768/1280px.

## 11. Giai đoạn thực hiện (cho plan)

1. Spike pixelfx (Vite, bundle, palette) · 2. Build dữ liệu tĩnh · 3. Engine lõi + test · 4. Lớp ô sân · 5. Item/ability ưu tiên · 6. AI + tỉ lệ thắng (Worker) · 7. UI trận (mockup duyệt trước) · 8. VFX + địa hình/thời tiết · 9. Tích hợp bản đồ + điều kiện đội · 10. Rà soát cuối.

## 12. Rủ, câu hỏi mở và bổ sung trình diễn

- Showdown là MIT, dữ liệu chiêu/loài suy ra từ đó; cần ghi NOTICE.
- Cân bằng hệ số ô (trần tiến/lùi) cần chỉnh bằng mô phỏng.
- AI độ khó cao tốn CPU trên máy yếu: giới hạn ngân sách, giảm độ sâu khi chậm.
- Phần thưởng và đổi con tự nguyện: chốt ở plan hoặc giai đoạn sau.

### 12.1 VFX, di chuyển, trạng thái và chiến thuật đổi Pokémon (duyệt 2026-11-15)

**Mục tiêu:** nâng cấp phần trình diễn hiện tại mà không đổi luật hoặc kết quả engine. UI tiếp tục phát lại beat từ sự kiện engine; animation không được tự quyết định vị trí, mục tiêu hay sát thương.

- **Hạ gục:** Pokémon chỉ chuyển grayscale và fade-out, không rotate, nghiêng, lăn hay dịch chuyển khỏi vị trí trong lúc gục. Khi hoàn tất beat, sprite biến mất khỏi sân. Tôn trọng `prefers-reduced-motion`.
- **Đòn đánh:** mỗi chiêu có animation riêng, sáng tạo và giàu chất tạo hình; không dừng ở palette/shape thay màu theo hệ. Mỗi move ID có visual choreography riêng (silhouette, đường chuyển động, nhịp cast/travel/impact, hình va chạm và hạt đặc trưng), có thể gom thành authoring modules/data rõ ràng để quản lý số lượng lớn nhưng mỗi ID phải ánh xạ tới một thiết kế có chủ đích, không chỉ fallback ngẫu nhiên. Three.js/WebGL là renderer GPU chính; CSS fallback có cùng dấu hiệu nhận biết cơ bản, cùng timing/target, không làm gián đoạn battle khi thiếu hoặc mất WebGL. Phối màu theo type và arena nhưng phải giữ bản sắc riêng của move. Có banner báo đòn đỏ/xanh trượt từ phía Pokémon ra chiêu, gồm ảnh Pokémon, tên Pokémon và tên chiêu; banner không che mục tiêu/sân và có accessible text. Các trạng thái/buff/debuff dài dòng trên HUD đổi thành icon nhỏ, có tooltip/aria-label tiếng Việt và vẫn phân biệt được nhiều trạng thái cùng lúc. Không thay đổi event/engine rules. Đánh giá và gỡ pixelfx/vendor nếu sau thay đổi không còn caller cần thiết; giữ lại phần cần cho thời tiết nếu chưa được thay thế.
- **Di chuyển:** sprite nội suy mượt từ tâm ô nguồn tới tâm ô đích theo beat `step`, không nhảy tức thời và không đọc sai vị trí canonical của engine. Khi hoàn tất beat, hiển thị tại ô đích; khi reduced-motion bật, chuyển tức thời an toàn.
- **Màn kết quả:** chỉ giữ thông tin thắng/thua/hoà, một dòng ngắn và hai hành động chính (đấu lại, về bản đồ); bỏ lượt đấu, thống kê HP/đội và ghi chú thử nghiệm. Bảng đặt giữa viewport, không cần cuộn ở chiều cao phổ biến desktop/mobile; trên viewport thấp có thể cuộn bên trong overlay mà không bị cắt.
- **HUD, sàn đấu và chiều cao:** không còn hàng HUD riêng (`bt-hud`, `bt-top`, `.bt-hud-side`, nút back/close). Mỗi Pokémon đang đấu có thẻ thông tin (ảnh, tên, tốc độ, thanh HP có số, thanh PP, icon trạng thái/chỉ số overlay sát mép dưới thẻ) đặt trong vùng trống của sân đấu và vẫn là nút chọn/nhắm. Desktop (≥900px): thẻ xếp dọc ở hai lề trái/phải của sân (bạn trái, đối thủ phải). Mobile: một dải thẻ ngang sát mép trên (đối thủ) và mép dưới (bạn); tên cắt bằng `…` ở 320px. Sàn lấp đầy chiều cao khả dụng, không lộ nền xám. Địa hình/thời tiết có nền và hiệu ứng nhận diện riêng (dung nham, nước, sa mạc, đá, cỏ gió, tuyết), có reduced-motion.
- **Trạng thái bất lợi:** Pokémon có thể đồng thời giữ nhiều trạng thái bất lợi độc lập (`brn`, `psn`, `frz`, `par`, `slp`, `confusion`/choáng váng), thay vì bị giới hạn một trạng thái chính cho cả nhóm. Mỗi trạng thái có luật tác động đúng loại: độc/bỏng gây sát thương cuối lượt theo tỷ lệ HP tối đa; đóng băng chặn di chuyển và dùng chiêu; tê liệt có xác suất không hành động; ngủ chặn hành động; confusion có thể tự gây sát thương/mất lượt. Trạng thái có thời lượng dùng PRNG seed của engine, chọn trong 2–7 lượt, rồi tự hết bằng event `cure`. Các trạng thái vốn là volatile (ví dụ confusion) giữ ở nhóm volatile; không gộp nhầm vào status chính. Miễn nhiễm theo hệ/ability và hiệu ứng chữa trạng thái vẫn được tôn trọng. Không cho phép status trùng cùng loại.
- **Lưu ý luật:** đây là quy tắc tuỳ biến cho battle của dự án, không khẳng định là luật Pokémon chính thức; cần điều chỉnh engine validation, status resolution, event replay, UI chips và AI legality cùng lúc.
- **Đổi Pokémon chủ động:** trong pha lệnh, mỗi Pokémon đang đấu có thể chọn đổi với một Pokémon dự bị còn sống ở cùng bên. Đổi tiêu tốn hành động của Pokémon đó trong lượt; Pokémon vào sân chiếm đúng ô của Pokémon rút lui và kích hoạt các hiệu ứng switch-in/hazard hiện có. Cả người chơi và AI đều có thể đổi; quyết định AI phải dựa vào chiến thuật/trạng thái trận, bao gồm Gym Leader và Tứ Đại Thiên Vương. Lựa chọn thay Pokémon sau khi bị hạ gục vẫn là pha replacement riêng và không tiêu tốn lượt. Engine xác thực dự bị hợp lệ, cấm trùng/đổi sang Pokémon đang active hoặc đã gục, và giữ kết quả deterministic theo seed.

**Tiêu chí nghiệm thu:** không có rotate trong KO; movement không nhảy; mỗi move ID có choreography riêng và được kiểm tra ánh xạ đầy đủ; banner báo đòn đúng bên/ảnh/tên chiêu; icon trạng thái không rớt hàng ở mobile 320px và vẫn có aria-label; renderer GPU có CSS fallback khi WebGL không có; trạng thái chính độc/bỏng/đóng băng/tê liệt/ngủ và confusion có thể đồng thời khi hợp lệ; sát thương và khóa hành động đúng thời điểm; thời lượng status deterministic theo seed và random 2–7 lượt; event `cure` đồng bộ UI; đổi chủ động tiêu tốn đúng lượt, chiếm đúng ô, chạy switch-in effects, AI chọn đổi hợp lệ và có tính chiến thuật; không có console/unhandled errors; reduced-motion vẫn hoàn tất; result card nhìn trọn và HUD không có tên/nhãn/số/ring HP-PP; avatar vuông thể hiện HP/PP thành hai nửa viền, chỉ số và condition overlay không tăng kích thước; nút đóng tròn nằm góc trên phải sàn đấu; sàn lấp đầy chiều cao không lộ nền xám; các arena/weather có hiệu ứng nhận diện, dễ nhìn, giảm chuyển động được; kiểm tra ở 320×640, 390×844, 768×1024, 1280×800 và 1440×900; trang battle không có khoảng dư hoặc cuộn dọc ngoài chủ ý.

**Rủi ro còn cần xác nhận trong plan:** ba.js đã có trong dependencies; cần chọn ranh giới renderer nhẹ, tránh tạo renderer/WebGL context nhiều lần, quản lý dispose/context-loss; CSS-only fallback; phương án CSS transition hay Web Animations cho chuyển động ô. Gỡ pixelfx chỉ sau khi tìm và thay toàn bộ import/caller trong BattlePage.
