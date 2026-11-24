# S3: Hiệu ứng chiêu thức, chỉ số, trạng thái và sân đấu

Ngày: 2026-11-24 · Trạng thái: chờ duyệt · Thuộc `2026-11-24-battle-overhaul-roadmap.md` · Dựa trên S1 (`404f536`), S2 (`b34cf2f`, `9b6e43f`)
Thay thế yêu cầu "mỗi move ID một choreography riêng" ở §12.1 của `2026-11-14-pokemon-battle-design.md` (xem §5.3).

## 1. Vì sao

Người chơi thấy chiêu thức "chưa đẹp, cả style lẫn animation". Hồi máu, tăng giáp, sân theo hệ và thời tiết hiện gần như không có hình ảnh, nên trông như bug hoặc cheat. Họ muốn mức hoàn thiện cao nhất, lấy cảm hứng từ hai game:

- **Pokémon Legends: Arceus:** hiệu ứng phát sáng cộng màu, có vệt và hạt, nhịp "gồng → bung → va chạm" rất rõ, va chạm có trọng lượng (khựng hình, rung).
- **Linh Thú Online (Monster Forest):** màu bão hoà, vòng phép và ký tự phát sáng dưới chân, số sát thương bật to, buff và debuff nhìn là biết.

Cộng thêm **phá cách cho game này:** hiệu ứng sống trên lưới 3×3. Ô sân bị cháy, đóng băng, nứt, đọng nước. Đường bay theo làn. Chiêu vùng tô ô trước khi nổ. Chiêu xuyên thấu đâm qua con đứng chắn.

**Thành công nghĩa là:**
1. Nhìn một chiêu là đoán được hệ và kiểu đòn trước khi đọc tên.
2. Nhìn một Pokémon là biết nó đang được buff hay debuff gì, mạnh tới đâu, và do đâu.
3. Mọi hồi máu, sát thương cuối lượt, thay đổi sân đều có hình ảnh và nguồn rõ ràng.
4. Chạy mượt 60 khung hình/giây trên điện thoại tầm trung.
5. Người chơi muốn xem lại.

## 2. Mục tiêu, không làm, phải tránh

**Mục tiêu:**
- Hệ thống hiệu ứng GPU thống nhất cho 797 chiêu.
- Hiệu ứng cho cả 4 nhóm sau, mỗi thứ có 3 pha **bắt đầu → duy trì → kết thúc**:
  - mọi thay đổi chỉ số;
  - hồi máu và sát thương gián tiếp;
  - mọi trạng thái chính và trạng thái tạm (volatile);
  - mọi hiệu ứng sân (thời tiết, địa hình, phòng, màn chắn, Tailwind, bẫy).
- Số sát thương và hồi máu nổi lên kèm nguồn.
- Camera và hiệu ứng màn hình (rung, khựng hình, loé sáng) theo độ nặng của đòn.
- Trang "FX Lab" để xem, duyệt và kiểm thử từng hiệu ứng.

**Không làm:**
- Âm thanh (để một phần riêng sau; quyết định của tôi, vì nhạc và tiếng cần nguồn tài sản có bản quyền).
- Mô hình 3D của Pokémon (đã thử và loại, xem memory `3d-spike-rejected`); sprite giữ nguyên.
- Đổi luật hoặc kết quả engine.
- Chế độ auto (S4).
- Hiệu ứng Z-Move, Mega, Tera.

**Phải tránh:**
- Hiệu ứng che mất Pokémon, thanh máu hoặc số liệu quá 300ms.
- Hiệu ứng giật khung, nóng máy.
- Hai chiêu khác hệ trông giống nhau.
- Buff hoặc debuff chỉ đổi màu chung chung mà không đọc được chỉ số nào.
- Hiệu ứng tự quyết định mục tiêu hoặc vị trí. Engine vẫn là nguồn sự thật, UI chỉ phát lại beat.
- Màn hình nhấp nháy mạnh (an toàn cho người nhạy sáng: loé toàn màn hình không quá 3 lần mỗi giây, độ sáng loé giới hạn).
- Dùng tài sản có bản quyền của Game Freak hoặc Nintendo (texture, hiệu ứng trích từ game).

## 3. Hiện trạng (đọc code 2026-11-24)

- **`ui/AttackFx.tsx`:** một canvas Three.js. Vẽ hạt (GPU points với 13 hình SDF) và "volume" (quad shader: mây, vệt chém, gai, gợn, cột) cho beat `cast`/`travel`/`impact`/`status`/`heal`/`boost`/`aura`.
- **`fx/moveVisuals.mjs`:** catalog sinh tự động. Mỗi chiêu là bộ ba `cast × path × impact` (7 × 14 × 14) chọn theo từ khoá tên, theo hệ, hoặc theo `SIGNATURE` viết tay, kèm tham số (màu theo hệ, số tia, xoắn…). Có test đảm bảo 797 chiêu có chữ ký khác nhau.
- **`fx/motifs.mjs`:** toán hạt cho từng pha. **`fx/volumes.mjs`:** shader volume.
- **`ui/FxCanvas.tsx` và `fx/vendor/pixelfx`:** canvas pixel 320×180 cho không khí arena và thời tiết. Status, heal, boost cũng gọi effect pixelfx (`STATUS_FX`, `HEAL_FX`, `BOOST_FX`).
- **`fx/choreo.mjs`:** từ sự kiện engine dựng beat có `at`, `dur`, `act`, `shake`, `hitStop`, `flash`. `fx/player.mjs` phát theo đồng hồ, có reduced-motion (bỏ `cast`/`travel`, nhanh ×2).
- **HUD:** chip trạng thái và chỉ số trên thẻ (`ui/Chips.tsx`, `conditionIcons.mjs`). Dải hiệu ứng sân cạnh Pokéball (S2). Banner chiêu (`MoveBanner`). Nhật ký trận (S2).
- **Điểm yếu:**
  - Mọi thứ dựng từ chấm tròn phát sáng, chưa có chất liệu (lửa, nước, đá, điện trông cùng một loại).
  - Không có vệt (trail/ribbon), không có tia sét thật, không có decal trên ô.
  - Không có trạng thái bám liên tục, không có hiệu ứng sân bám.
  - Buff và debuff dùng chung một hiệu ứng.
  - Có hai renderer song song (Three.js và pixelfx).

## 4. Phương án đã cân nhắc

| Phương án | Cách làm | Được | Mất |
|---|---|---|---|
| **A. Mở rộng renderer Three.js hiện có thành "bộ khối dựng" + công thức dữ liệu (chọn)** | Thêm các primitive (ribbon, beam, bolt, decal, mesh mảnh vỡ, glyph, flipbook từ texture sinh thủ tục) và hậu kỳ (bloom, sóng xung kích, loé). Mỗi chiêu là một **công thức dữ liệu** ghép primitive theo pha. | Một renderer, một WebGL context. Chất lượng cao, kiểm soát nhịp chính xác. Không phụ thuộc tài sản ngoài. Tái dùng catalog và test hiện có. | Khối lượng viết shader lớn. Cần một vòng duyệt mỹ thuật sớm. |
| B. Sprite sheet / flipbook vẽ tay hoặc mua | Mỗi hiệu ứng là chuỗi ảnh | Đẹp ngay nếu có hoạ sĩ | Không có nguồn tài sản hợp lệ đủ cho 797 chiêu. Nặng tải. Khó phối màu theo hệ và arena. |
| C. Giữ pixelfx, vẽ thêm bằng CSS | Ít việc | Rẻ | Không đạt "hoàn mỹ": pixel 320×180 nhoè trên màn lớn. CSS không làm được bloom hay méo không gian. |

Chọn **A**. Texture hạt khói, lửa, nước được **sinh thủ tục lúc build** (noise, gradient) thành atlas nhỏ, nên không cần tài sản ngoài. pixelfx được gỡ sau khi thay xong thời tiết và không khí arena (§8.6).

## 5. Thiết kế

### 5.1 Ngôn ngữ hình ảnh

**Nhịp một chiêu (theo nhịp "gồng → bung → va chạm" của Arceus):**

| Pha | Thời lượng (đòn thường / đòn "hero") | Nội dung |
|---|---|---|
| Gồng (anticipation) | 0,15–0,25s / tối đa 0,45s | Kẻ ra đòn co lại nhẹ (squash 4%), vòng phép theo hệ hiện dưới chân, hạt hút vào |
| Bung (cast/release) | 0,1s | Loé nhỏ ở kẻ ra đòn, sprite bật ra trước 6–10px |
| Bay (travel) | 0,2–0,5s | Vật thể bay có vệt, theo đúng kiểu không gian (§5.5) |
| Va chạm (impact) | 0,25–0,5s | Khựng hình, bùng nổ chất liệu, sóng xung kích, decal trên ô, số sát thương |
| Dư âm (aftermath) | 0,3–0,8s, **không chặn nhịp** | Khói tan, tàn lửa rơi, decal mờ dần |

**Chất liệu theo hệ (material).** Mỗi hệ có một bộ: màu chính, màu nhấn, kiểu hạt, kiểu vệt, decal trên ô, và động tác đặc trưng. Hai hệ không được trùng quá một thuộc tính.

| Hệ | Hạt / vệt | Decal ô | Động tác đặc trưng |
|---|---|---|---|
| Lửa | Lưỡi lửa cuộn (flipbook) + tàn lửa bay lên, méo nhiệt | Vết cháy đen viền cam, khói mỏng | Bùng từ dưới lên |
| Nước | Dải nước bán trong có bọt, giọt văng theo quỹ đạo | Vũng nước gợn sóng | Xoáy, sóng vỗ |
| Điện | Tia sét phân nhánh thủ tục, ảnh lưu 2 khung | Vết cháy sém hình tia | Giật, nhảy cóc theo đường lưới |
| Cỏ | Lá xoay, cánh hoa, dây leo mọc | Cỏ mọc lún phún | Xoắn ốc, nở |
| Băng | Mảnh tinh thể sắc cạnh (mesh instanced), sương lạnh | Lớp băng nứt | Đóng băng lan ra |
| Giác đấu | Vệt lực trắng-cam, vòng sóng chấn động | Nứt ô | Lao thẳng, đấm dồn |
| Độc | Bong bóng tím, nhỏ giọt, khói độc | Vũng độc sủi bọt | Phun, lan |
| Đất | Đá văng, bụi, ô trồi lên | Ô nứt, lún | Rung từ đất |
| Bay | Vệt gió trắng mảnh, lông vũ | Không có (gió quét) | Chém cong, bổ nhào |
| Siêu linh | Vòng ký tự, gợn méo không gian | Hoa văn rune mờ | Không gian gợn |
| Bọ | Đàn hạt nhỏ, tơ | Mạng tơ | Bầy đàn |
| Đá | Khối đá góc cạnh (mesh), bụi | Đá vụn | Rơi, nổ vỡ |
| Ma | Khói đen tím, mắt/mặt ma mờ, hạt bay ngược | Vết bóng tối | Xuyên qua, hiện ra từ bóng |
| Rồng | Vệt năng lượng hai màu xoắn, vảy sáng | Vết xước phát sáng | Gầm, xoắn ốc lớn |
| Bóng tối | Vệt cắt đen viền đỏ, mảnh tối | Vết chém tối | Chém nhanh, tàng hình |
| Thép | Tia lửa kim loại, mảnh kim loại phản quang | Vết xước kim loại | Đánh mạnh, bóng loáng |
| Tiên | Sao, lấp lánh, ruy băng hồng | Hoa sao | Xoay, lấp lánh |
| Thường | Vệt lực trắng, sao va chạm | Bụi | Đơn giản, dứt khoát |

**Phối màu theo arena:** cùng chất liệu, nhưng độ sáng và độ bão hoà điều chỉnh theo arena (đêm, hang, nước) để luôn đủ tương phản với nền.

### 5.2 Bộ khối dựng (primitive) của renderer

Tất cả chạy trong **một** canvas Three.js (`ui/AttackFx.tsx` tách thành module `fx/gpu/`). Mỗi primitive là một batch instanced (1 draw call cho mỗi loại).

| Primitive | Dùng cho |
|---|---|
| `particles` (đã có, mở rộng) | Thêm hạt có texture atlas, xoay, kéo dãn theo vận tốc, trọng lực, ma sát |
| `ribbon` | Vệt mềm có UV trôi (nước, gió, ruy băng, quỹ đạo đòn) |
| `beam` | Tia liên tục có lõi và vỏ nhiễu (Hyper Beam, Solar Beam, Ice Beam) |
| `bolt` | Tia sét phân nhánh thủ tục, nhấp nháy theo seed |
| `shards` | Mảnh mesh instanced có vật lý đơn giản (băng, đá, kim loại, kính) |
| `flipbook` | Khói, lửa, nổ, nước bắn, từ atlas sinh thủ tục |
| `glyph` | Vòng phép, rune, ký hiệu chỉ số (SDF atlas) |
| `decal` | Vẽ lên mặt ô (cháy, băng, nứt, vũng), có tuổi thọ và mờ dần |
| `shockwave` | Vòng méo không gian (hậu kỳ) |
| `screen` | Loé màu, viền màu hệ, vignette, khựng hình, rung, slow-mo |
| `afterimage` | Bóng mờ sprite (lao nhanh, né) |
| `number` | Số sát thương hoặc hồi máu nổi lên (DOM overlay để chữ sắc nét, đồng bộ đồng hồ beat) |

**Hậu kỳ:** bloom có ngưỡng (`UnrealBloomPass` có sẵn trong gói `three`, không thêm phụ thuộc) và pass méo cho shockwave và méo nhiệt. Tắt hậu kỳ ở mức chất lượng thấp.

**Sprite Pokémon** vẫn là DOM `<img>`. Để hiệu ứng có thể tác động lên sprite (tô màu, rung, co giãn, bóng mờ), renderer phát lệnh cho lớp sprite qua CSS variables (`--fx-tint`, `--fx-scale`, `--fx-shake`), không vẽ lại sprite trong WebGL.

### 5.3 Công thức chiêu (recipe) và phân hạng

**Một công thức** là dữ liệu thuần (`.mjs`), ví dụ:

```
{ id, tier, archetype, material, timing: { anticipation, travel, impact },
  tracks: [ { phase: 'cast'|'travel'|'impact'|'after', primitive, at, dur, params } ],
  camera: { zoom?, shake?, slowmo? }, decal? , tileFx? }
```

Renderer chỉ đọc công thức. Không có logic riêng cho từng chiêu trong code vẽ.

**~24 kiểu đòn (archetype)** dựng sẵn, tham số hoá theo chất liệu:
- **Tầm xa:** đạn, tia, tia sét, mưa đạn, đạn vòng cung, đạn đuổi.
- **Cận chiến:** lao, chém, cắn, đấm, quật.
- **Vùng:** nổ quanh, rung đất, sóng quét, mưa từ trên, bão xoáy.
- **Hút và đổi:** hút máu, đổi chỉ số.
- **Tự thân:** gồng, nhảy múa, tạo khiên, hồi máu, tạo sân, gọi thời tiết.

**Phân hạng:**

| Hạng | Phạm vi | Mức đầu tư |
|---|---|---|
| **S, hero (~100 chiêu)** | Mọi chiêu trong đội gym leader và Tứ Đại Thiên Vương canon (51 chiêu theo `data/gymTeams.mjs` và `data/leaderTeams.mjs`). Mỗi hệ thêm 1–2 chiêu "cờ hiệu" (Flamethrower, Thunderbolt, Surf, Earthquake, Psychic, Shadow Ball, Dragon Claw…). Thêm các chiêu phổ biến nhất trong bộ chiêu dựng sẵn của người chơi. Danh sách chốt bằng script đếm tần suất. | Công thức viết tay đầy đủ, có camera, decal, chuyển động riêng |
| **A (các chiêu gây sát thương còn lại)** | Kiểu đòn và chất liệu, cộng tham số tinh chỉnh theo tên chiêu. Tái dùng luật từ khoá của `moveVisuals.mjs` để chọn kiểu đòn. | Sinh tự động, sau đó soát bằng FX Lab theo từng hệ |
| **B (chiêu trạng thái)** | Dùng hiệu ứng chỉ số, hồi máu, khiên, sân, trạng thái ở §5.4–5.7 | Theo loại hiệu ứng thật mà chiêu tạo ra (engine `effects`) |

Mỗi id phải ánh xạ tới đúng một công thức (test phủ 797 chiêu). Hai chiêu khác nhau phải khác ít nhất một trong các thứ: kiểu đòn, chất liệu, hoặc chữ ký tham số (giữ test "chữ ký duy nhất" hiện có).

### 5.4 Chỉ số: tăng, giảm, đang có

Mỗi chỉ số có **màu + biểu tượng riêng**, dùng chung cho hiệu ứng, chip HUD, nhật ký và dải chi tiết:

| Chỉ số | Màu | Biểu tượng |
|---|---|---|
| Công | đỏ cam | kiếm |
| Thủ | xanh lam | khiên |
| Công ĐB | tím | ngôi sao năng lượng |
| Thủ ĐB | xanh ngọc | khiên hoa văn |
| Tốc độ | vàng | tia gió / giày cánh |
| Chính xác | trắng | tâm ngắm |
| Né tránh | xám bạc | bóng mờ |

- **Tăng:**
  1. Cột mũi tên chevron bay lên quanh thân, số chevron bằng số bậc (1, 2 hoặc 3).
  2. Biểu tượng chỉ số "đóng dấu" phía trên đầu, phóng to rồi thu lại.
  3. Sprite loé màu chỉ số 1 lần.
  4. Số nổi lên: "Công +2 · ×2".
  5. Chip hiện kèm nguồn khi khác chiêu tự dùng (ví dụ "✦ Intimidate", "🎒 Weakness Policy").
- **Giảm:** chevron gãy rơi xuống, sprite bị khử màu ngắn, biểu tượng nứt. Số nổi lên: "Thủ −1 · ×0.67".
- **Đang có (duy trì):** vòng biểu tượng nhỏ xoay chậm dưới chân, một biểu tượng cho mỗi chỉ số đang lệch.
  - Độ sáng tăng theo bậc. Ở ±6 có viền "vương miện" hoặc "xiềng xích".
  - Giới hạn 3 biểu tượng hiển thị, phần còn lại gộp "+n". Chi tiết đầy đủ xem ở chip và tooltip.
  - Không che mặt sprite.
- **Đổi chỉ số giữa hai Pokémon** (Power Swap, Heart Swap, Spectral Thief, Psych Up, Haze, Topsy-Turvy, Clear Smog): biểu tượng chỉ số bay từ con này sang con kia (đổi) hoặc tan thành khói (xoá).
- **Chỉ số tạm từ ability hoặc item** (Choice Scarf, Guts…): không vẽ duy trì, chỉ hiện ở chip, để tránh rối.

### 5.5 Đòn đánh trên lưới (phá cách)

- **Đường bay theo làn:** chiêu bắn thẳng chạy dọc làn, các ô trên đường loé nhẹ.
  - Né thành công: đạn bay qua ô trống, kèm bóng mờ tại chỗ cũ.
  - Xuyên thấu: đạn đâm qua con đứng chắn, nhỏ lại theo tỉ lệ xuyên, rồi trúng con sau.
- **Chiêu vùng:** các ô bị ảnh hưởng tô viền màu hệ 0,15s trước khi nổ (telegraph), sau đó nổ đồng thời.
- **Cận chiến:** kẻ đánh lướt dọc lưới tới sát mục tiêu (ảnh lưu), đánh, rồi lùi về ô của mình. Ngoài tầm thì lao nửa đường, khựng lại và lắc đầu.
- **Decal trên ô:** tồn tại đến hết lượt kế tiếp rồi mờ dần (cháy, băng, nứt, vũng, mạng tơ). Tối đa 1 decal mỗi ô, decal mới thay decal cũ. Decal chỉ để nhìn, không ảnh hưởng luật.
- **Trượt do độ chính xác:** đạn lệch nhẹ khỏi mục tiêu và tan. Chữ nổi "Trượt · 85%".
- **Protect / Detect:** vòm lục giác bật lên, đạn vỡ trên vòm. Spiky Shield và King's Shield có hoạ tiết riêng.
- **Substitute:** con búp bê thế thân, trúng đòn thì rách dần, hết thì nổ bông.
- **Đa đòn:** mỗi đòn một va chạm nhỏ, đòn cuối to. Số đếm "×3" tăng dần.
- **Chí mạng:** slow-mo 120ms, khung va chạm trắng-đen 1 khung (impact frame), chữ "CHÍ MẠNG" kiểu đóng dấu.
- **Hiệu quả:** "Siêu hiệu quả" có viền màn hình màu hệ 0,2s. "Không hiệu quả lắm" làm hiệu ứng nhỏ và xám đi. "Miễn nhiễm" để đạn tan trước mục tiêu, chữ "Vô hiệu".
- **Hạ gục:** Pokémon khử màu và mờ dần (giữ đúng luật §12.1: không xoay, không lăn). Có thêm vòng sóng nhỏ và khói chất liệu của đòn kết liễu.
- **Ra chiêu khi bị kẹt (S1):** hiệu ứng "kẹt" (§5.6) phát thay cho gồng. Bước đi bị chặn thì sprite nhích nửa ô rồi giật ngược lại.

### 5.6 Trạng thái: bắt đầu, duy trì, kết thúc

| Trạng thái | Bắt đầu | Duy trì (luôn hiển thị, nhẹ) | Kích hoạt mỗi lượt | Kết thúc |
|---|---|---|---|---|
| Bỏng | Bùng lửa quanh thân | Tàn lửa bay lên, méo nhiệt nhẹ, tô cam mép sprite | Lửa bùng + số "−12 · Bỏng" | Khói phụt tắt |
| Độc / Độc nặng | Bong bóng tím trào | Bong bóng nhỏ nổi, tô tím. Độc nặng có đếm tăng dần trên biểu tượng | Bong bóng vỡ + số | Bong bóng tan |
| Tê liệt | Tia điện chằng chịt | Tia điện chớp ngẫu nhiên mỗi 1–2s, sprite giật 1px | Khi kẹt: điện giật mạnh + "Tê liệt 25%" | Tia tắt |
| Ngủ | Mắt nhắm, Zzz bay lên | Zzz đều, sprite thở nhẹ (scale 1–2%) | — | Giật mình tỉnh, "!" bật |
| Đóng băng | Băng mọc phủ kín (mesh trong suốt) | Vỏ băng phủ, hơi lạnh | — | Băng nứt rồi vỡ vụn (shards) |
| Rối loạn | Chim hoặc sao xoay quanh đầu | Sao xoay quanh đầu | Khi tự đánh: chập choạng + "Tự đánh mình" | Sao tan |
| Choáng | Vòng sao nhỏ + lắc | Sao lắc lư | Khi kẹt: lắc mạnh | Rũ đầu tỉnh |
| Trói (Wrap, Bind, Fire Spin, Whirlpool…) | Theo chiêu: dây quấn, vòng lửa, xoáy nước, cát lún | Vật trói bám quanh thân | Siết + số | Vật trói đứt hoặc tan |
| Leech Seed | Hạt cắm xuống, dây mọc | Dây leo quấn chân | Quả cầu xanh bay từ nạn nhân về kẻ gieo | Dây khô rụng |
| Curse (ma), Nightmare, Perish Song | Đinh hoặc bóng đen / mắt đỏ / nốt nhạc | Biểu tượng tương ứng, Perish có số đếm | Tương ứng | Tan |
| Taunt, Encore, Disable, Torment, Heal Block, Embargo | Biểu tượng bật lên | Biểu tượng nhỏ trên chip | — | Biểu tượng vỡ |
| Substitute, Protect | Xem §5.5 | | | |
| Aqua Ring, Ingrain | Vòng nước / rễ mọc | Vòng nước xoay / rễ | Hồi máu (§5.7) | Tan |

- Duy trì chạy theo đồng hồ của trận cả khi không phát lượt. Mỗi Pokémon hiển thị tối đa 2 hiệu ứng duy trì cùng lúc, theo thứ tự ưu tiên: đóng băng > ngủ > tê liệt > bỏng > độc > rối loạn > khác. Phần còn lại chỉ ở chip.
- Khi reduced-motion bật: duy trì chuyển sang tô màu tĩnh cộng biểu tượng. Không chuyển động.

### 5.7 Hồi máu, sát thương gián tiếp, nguồn

- **Hồi máu** (Recover, Roost, Synthesis, Drain, Leftovers, Grassy Terrain, Aqua Ring, Wish, berry):
  - Hạt và vệt theo nguồn: lá xanh cho Grassy, giọt nước cho Aqua Ring, ngôi sao cho Wish, mẩu thức ăn cho Leftovers, quả cho berry, quả cầu năng lượng bay về cho Drain.
  - Thanh HP đầy lên mượt (300ms).
  - Số xanh "+12 HP" kèm nhãn nguồn có icon.
- **Sát thương gián tiếp** (bỏng, độc, Leech Seed, thời tiết, bẫy, recoil, Life Orb, Rocky Helmet):
  - Hiệu ứng nhỏ theo nguồn: đá cho Stealth Rock, cát quất cho bão cát, giật ngược cho recoil.
  - Số đỏ nhỏ hơn số sát thương chiêu, kèm nhãn nguồn.
- **Số nổi:**
  - Cỡ chữ theo % HP mất: dưới 10% là nhỏ, 10–40% vừa, trên 40% to.
  - Màu theo hiệu quả.
  - Chồng nhiều số trên cùng Pokémon thì xếp tầng, không đè nhau.
  - Tồn tại 0,9s.
- **Nguồn:** nhãn dùng `fx/sourceLabel.mjs` (S2), không viết lại.

### 5.8 Hiệu ứng sân

| Hiệu ứng | Bắt đầu | Duy trì (trên sân, nhẹ) | Kết thúc |
|---|---|---|---|
| Mưa | Mây kéo tới, tối dần | Mưa xiên, gợn nước trên các ô, ô hơi bóng | Mưa tạnh, nắng hửng |
| Nắng | Tia nắng chiếu xuống | Ánh vàng, hạt bụi lơ lửng, méo nhiệt | Nắng nhạt |
| Bão cát | Gió cuốn cát | Hạt cát quét ngang, nền ngả vàng | Gió lặng |
| Tuyết / Mưa đá | Tuyết rơi dày | Bông tuyết, viền băng trên ô | Tan |
| Grassy Terrain | Cỏ mọc lan khắp ô | Cỏ đung đưa, hạt phấn | Cỏ rút |
| Electric Terrain | Tia điện chạy theo đường lưới | Điện chớp dọc viền ô | Tắt |
| Misty Terrain | Sương hồng phủ | Lớp sương trôi sát mặt ô | Tan |
| Psychic Terrain | Rune tím hiện trên ô | Rune xoay chậm | Tắt |
| Trick Room | Khung lập phương trong suốt sập xuống bao sân | Viền khung lấp lánh, sân hơi đảo màu | Khung vỡ |
| Gravity, Magic Room, Wonder Room | Tương ứng: sân lún, hộp ảo thuật, xoáy | Lớp phủ nhẹ | Tan |
| Reflect / Light Screen / Aurora Veil | Bức tường mờ dựng ở mép lưới phía phe đó (vàng lục giác / xanh lam / cầu vồng) | Tường mờ có gợn khi đòn đi qua | Tường vỡ |
| Tailwind | Gió thổi về phía đối thủ | Vệt gió trên các ô phe đó | Gió lặng |
| Stealth Rock, Spikes, Toxic Spikes, Sticky Web | Ném hoặc rắc xuống sân đối thủ | Đá lơ lửng, gai, gai độc, mạng tơ nằm trên ô | Khi bị dọn: tan |

- **Số lượt còn lại:** dải icon cạnh Pokéball (S2) đổi sang icon đồ hoạ (cùng bộ icon §5.4), có vòng đếm lượt và nhấp nháy ở lượt cuối.
- Thời tiết cố định của arena dùng cùng hiệu ứng duy trì với cường độ thấp hơn.

### 5.9 Camera và màn hình

- **Rung:** biên độ theo % HP mất (tối đa 6px), theo hướng đòn.
- **Khựng hình:** đã có `hitStop`; mở rộng: chí mạng 140ms, siêu hiệu quả 100ms.
- **Zoom nhẹ:** chỉ cho chiêu hạng S, tối đa 4%, hướng về kẻ ra đòn khi gồng, trả về khi va chạm. Không zoom trên màn ≤ 480px rộng nếu che mất HUD.
- **Loé:** giới hạn an toàn (§2), không loé trắng toàn màn hình, chỉ loé vùng quanh va chạm.
- **Slow-mo:** chỉ chí mạng và đòn hạ gục cuối trận.
- **Tốc độ phát:** có tham số `timeScale` (×1, ×2, ×4) cho S4. Hiệu ứng vẫn đọc được ở ×2. Ở ×4 rút về dạng "nhanh": bỏ gồng, chỉ giữ va chạm và số.

### 5.10 Chế độ giảm chuyển động và chất lượng

- **`prefers-reduced-motion`:** không rung, không zoom, không slow-mo, không loé. Vẫn giữ:
  - va chạm dạng tĩnh 200ms;
  - số nổi (không bay, chỉ hiện);
  - decal;
  - màu và biểu tượng trạng thái tĩnh.
- **Chất lượng tự điều chỉnh, 3 mức:**

  | Mức | Hậu kỳ | Hạt | Decal | Duy trì |
  |---|---|---|---|---|
  | Cao | Có | 100% | Có | Có |
  | Vừa | Không bloom | 60% | Có | Có |
  | Thấp | Không | 30% | Không | Chỉ biểu tượng |

  Đổi mức khi khung hình trung bình 2s vượt 20ms. Lên lại khi dưới 12ms trong 10s. Người chơi có thể ép mức trong cài đặt (lưu `localStorage`, đây là tiện ích theo máy).
- **Không có WebGL hoặc mất context:** fallback CSS. Vẫn có cùng nhịp, cùng màu hệ, cùng số nổi, chip và biểu tượng duy trì. Không có hạt hay vệt. Trận không bị gián đoạn.

## 6. Ràng buộc kỹ thuật

- Engine không đổi luật. Hiệu ứng đọc beat từ `fx/choreo.mjs`; dữ liệu cần thêm (ví dụ `hits`, `pct` HP mất) được bổ sung vào beat từ sự kiện sẵn có.
- **Một WebGL context duy nhất** cho cả trận. Dispose đầy đủ khi rời trang. Xử lý `webglcontextlost` và restored.
- **Hiệu năng (mục tiêu trên điện thoại tầm trung, ví dụ iPhone 12 / Pixel 6):**
  - 60fps khi phát lượt;
  - JS mỗi khung ≤ 4ms;
  - ≤ 12 draw call;
  - ≤ 4000 hạt sống;
  - DPR tối đa 2;
  - texture tổng ≤ 48MB.
- **Tải:**
  - Công thức hạng S nạp lười theo các chiêu có trong hai đội, nạp ở màn "Đang chuẩn bị trận đấu…".
  - Atlas texture ≤ 1,5MB (webp hoặc ktx2).
  - Bundle JS thêm của trang battle ≤ 120KB gzip.
- **Bố cục:** hiệu ứng không làm nhảy bố cục (CLS 0). Lớp hiệu ứng không bắt sự kiện chuột hay chạm.
- **Đồng bộ:** mọi thứ theo đồng hồ `fx/player.mjs` (đóng băng khi khựng hình, nhảy khi bỏ qua). Bỏ qua lượt thì hiệu ứng dở dang biến mất ngay, decal và hiệu ứng duy trì nhảy tới trạng thái cuối.
- **Kích thước màn hình kiểm tra:** 320×640, 390×844, 768×1024, 1280×800, 1440×900. Không cuộn ngang. Chữ nổi không tràn khung sân.
- Hằng số và tên sự kiện dùng chung phải là constant được export.

## 7. Công cụ: FX Lab

Trang chỉ có ở môi trường dev (`/doi-khang/fx-lab`, bị chặn khi build production), dùng để duyệt và chỉnh hiệu ứng:

- **Chọn để xem:** chiêu (tìm theo tên hoặc hệ), trạng thái, chỉ số, hiệu ứng sân.
- **Bố trí:** chọn hai Pokémon, vị trí trên lưới, chế độ 1v1/2v2. Chọn kết quả: trúng, trượt, né, chí mạng, siêu hiệu quả, xuyên thấu, bị Protect.
- **Điều khiển phát:** thanh trượt thời gian, phát chậm ×0.25, lặp, chuyển giữa phía ta và phía đối thủ, kích thước màn hình (320 / desktop), mức chất lượng, reduced-motion.
- **Đồng hồ hiệu năng:** thời gian khung, số hạt, số draw call.
- **Chụp:** chụp ảnh từng pha và quay GIF/MP4 ngắn (dùng script puppeteer sẵn có).
- **Duyệt:** chế độ "duyệt theo hệ" phát lần lượt mọi chiêu của một hệ để soát nhanh.

## 8. Giai đoạn và cổng duyệt

1. **Nền tảng:** tách renderer thành `fx/gpu/`, viết các primitive, hậu kỳ, chất lượng tự điều chỉnh, fallback CSS, FX Lab tối thiểu.
2. **Cổng mỹ thuật (bắt buộc, người chơi duyệt trước khi làm hàng loạt):**
   - 8 chiêu hạng S: Flamethrower, Thunderbolt, Surf, Earthquake, Psychic, Shadow Ball, Close Combat, Ice Beam;
   - toàn bộ hiệu ứng chỉ số (tăng, giảm, duy trì);
   - hồi máu;
   - 3 trạng thái (bỏng, đóng băng, tê liệt);
   - 2 hiệu ứng sân (mưa, Grassy Terrain).

   Bàn giao bằng video từ FX Lab ở 320px và desktop. Người chơi chỉnh hướng (độ sáng, độ dày, nhịp…) rồi mới đi tiếp.
3. **Chất liệu 18 hệ và 24 kiểu đòn** → toàn bộ chiêu hạng A và B.
4. **Hạng S còn lại** (khoảng 92 chiêu).
5. **Trạng thái, hiệu ứng sân, bẫy đầy đủ.** Gỡ pixelfx. Thay thời tiết và không khí arena bằng renderer mới.
6. **QA tổng:** hiệu năng, 5 kích thước màn hình, reduced-motion, mất WebGL, cả 797 chiêu chạy không lỗi.

Mỗi giai đoạn có plan riêng hoặc là một nhóm task trong plan S3. Người lập plan quyết định, nhưng cổng 2 phải đứng riêng.

## 9. Tiêu chí nghiệm thu

1. **Phủ đủ:**
   - 797/797 chiêu có công thức;
   - mọi trạng thái chính, volatile có trong engine, và hiệu ứng sân đều có đủ bắt đầu, duy trì, kết thúc;
   - mọi `boost` có hiệu ứng theo đúng chỉ số;
   - mọi `heal` và sát thương gián tiếp có nhãn nguồn.

   Kiểm bằng test quét tự động.
2. **Phân biệt được:** test chữ ký duy nhất cho 797 chiêu. Thêm test "hai hệ khác nhau không trùng bộ chất liệu".
3. **Đúng engine:** hiệu ứng nhắm đúng mục tiêu, đúng ô, đúng thứ tự beat. Né, xuyên, trượt, Protect, miễn nhiễm hiển thị đúng như sự kiện.
4. **Hiệu năng:**
   - Script headless phát 20 lượt 2v2 với chiêu hạng S, ghi thời gian khung. Trung vị ≤ 16,7ms, p95 ≤ 25ms ở mức Cao trên máy dev; mức Thấp đạt trên CPU giả lập chậm ×4.
   - Không rò rỉ bộ nhớ sau 50 lượt: heap và số geometry/texture ổn định.
5. **Bố cục:** ở 5 kích thước, số nổi và hiệu ứng duy trì không che thanh HP hoặc thẻ quá 300ms. Không cuộn ngang. CLS 0.
6. **Tiếp cận:**
   - reduced-motion phát hết lượt, không rung, không loé;
   - giới hạn loé an toàn được kiểm bằng test trên beat (số lần loé mỗi giây);
   - mọi trạng thái duy trì có chip kèm `aria-label`.
7. **Fallback:** tắt WebGL thì trận vẫn chơi trọn vẹn với fallback CSS, không lỗi console.
8. **Cổng mỹ thuật** (§8 giai đoạn 2) được người chơi duyệt.
9. Không có lỗi console. Các test S1 và S2 vẫn xanh. Script `S2CHECK` vẫn pass.

## 10. Quyết định sau khi người xây đọc thử (quyết định của tôi)

1. **Lớp dưới và lớp trên sprite, vẫn một WebGL context:**
   - Renderer vẽ hai pass mỗi khung. Pass "dưới" gồm decal, vòng phép, vòng chỉ số dưới chân, tường màn chắn, phủ sân. Pass "trên" gồm va chạm, tia, đạn, Zzz, vỏ băng, số.
   - Mỗi pass được sao chép (`drawImage`) sang một canvas 2D riêng: một canvas nằm dưới lớp sprite DOM, một canvas nằm trên.
   - Chi phí: 2 lần copy mỗi khung, nhỏ ở kích thước sân. Ở mức chất lượng Thấp gộp còn một canvas trên, và bỏ decal.
2. **Được thêm sự kiện chỉ báo cáo vào engine, không đổi luật.** Thuộc phạm vi S3, kèm test:
   - `volatileEnd {uid, name, source}` khi mọi volatile hết hoặc bị gỡ (Taunt, Encore, rối loạn, trói, Leech Seed, Substitute…);
   - sự kiện `boost` cho từng chỉ số khi Power/Guard/Heart/Speed Swap, Power/Guard Split, Topsy-Turvy, Haze đổi bậc;
   - `fieldEnd` thống nhất cho thời tiết, địa hình, phòng, màn chắn, Tailwind, bẫy.

   UI không tự so sánh trạng thái để đoán.
3. **Giới hạn 12 draw call chỉ tính cảnh.** Hậu kỳ có ngân sách riêng, tối đa 8 pass ở mức Cao. Bloom dùng bản tự viết, nhẹ: 4 mip, gộp với pass méo và composite. Mức Vừa không có bloom, mức Thấp không có hậu kỳ.
4. **Nguồn chung chung không được tính là có nguồn.** Test nghiệm thu từ chối `{kind:'move', id:'boost'}` và mọi nguồn không trỏ tới chiêu, ability, item, trạng thái, sân hoặc thời tiết cụ thể. S3 sửa các chỗ còn rơi về nguồn chung, ví dụ `applyBoosts` gọi trực tiếp và `move.mjs` Psych Up.
5. **Cổng mỹ thuật đến sớm.** Giai đoạn 1 chỉ cần đủ để quay video: các primitive, bloom, khung công thức, FX Lab bản tối thiểu (chọn chiêu/hiệu ứng, phát, tua, chụp). Fallback CSS, chất lượng tự điều chỉnh và FX Lab đầy đủ làm sau cổng, ở giai đoạn 3.
6. **Hai nguồn thời gian:**
   - Hiệu ứng chiêu và số theo đồng hồ `player.mjs` (khựng khi hit-stop, nhảy khi bỏ qua).
   - Hiệu ứng duy trì (trạng thái, sân, thời tiết, vòng chỉ số) chạy theo thời gian thực của trang, không khựng.
   - Trạng thái bắt đầu, kết thúc của hiệu ứng duy trì vẫn đổi đúng lúc beat tương ứng được phát.

## 11. Để người xây quyết (ghi là quyết định của tôi khi đã quyết)

- Cấu trúc thư mục bên trong `fx/gpu/`, tên primitive cụ thể, định dạng atlas (webp hay ktx2).
- Thuật toán sinh texture thủ tục.
- Script chọn danh sách hạng S. Tiêu chí: chiêu của đội canon, cộng chiêu cờ hiệu theo hệ, cộng 30 chiêu xuất hiện nhiều nhất trong bộ chiêu dựng sẵn của loài tiến hoá cuối.
- Cách đồng bộ CSS variables lên sprite (React state hay ghi thẳng style trong vòng rAF; ưu tiên cách không làm React render lại mỗi khung).
- Chia plan theo giai đoạn ở §8.
