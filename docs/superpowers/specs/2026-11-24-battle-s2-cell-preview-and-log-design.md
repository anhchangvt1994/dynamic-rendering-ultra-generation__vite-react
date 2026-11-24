# S2: ước tính theo ô, giải thích và nhật ký trận

Ngày: 2026-11-24 · Trạng thái: chờ duyệt · Thuộc `2026-11-24-battle-overhaul-roadmap.md` · Dựa trên S1 (commit `404f536`)

## Vì sao

Người chơi không hiểu khi nào nên tiến, lùi hay đi ngang, vì sao bị trượt, và buff có tác dụng không. S1 đã tính đủ số liệu trong engine (`incoming`, `previewMove`, `legalPaths`, `source`/`reason` trên mọi sự kiện). S2 đưa các số đó lên màn hình. Người chơi so số để quyết định, không cần học luật.

## Mục tiêu, không làm, phải tránh

- **Mục tiêu:**
  - Mỗi ô đi được hiện hai thanh mini: gây ra (xanh) và nhận tối đa (đỏ).
  - Bấm vào ô thì hiện dải chi tiết.
  - Pokémon bậc Nhanh đi được 2 ô.
  - Mọi lần trượt, kẹt, buff, hồi máu đều có lý do.
  - Có nhật ký trận để xem lại.
- **Không làm:**
  - Animation chiêu và hiệu ứng trạng thái bám liên tục (S3).
  - Chế độ auto (S4).
  - Chỉnh AI.
- **Phải tránh:**
  - Số trên màn hình lệch với số engine thật sự gây ra.
  - Chữ chồng lấn hoặc vỡ khung ở màn 320px.
  - Bố cục giật khi số thay đổi (CLS).
  - Người chơi phải đọc luật mới hiểu được.

## Phương án đã cân nhắc (người chơi chọn)

- **Hiển thị ước tính:**
  - A: số in thẳng trong ô.
  - B: bảng so sánh bên dưới sân.
  - **C: thanh mini trong ô, bấm ô để mở dải chi tiết. Đã chọn C.** Gọn nhất ở 320px và giải thích được lý do.
- **Nhập đường đi 2 ô:**
  - **A: bấm thẳng ô đích. Đã chọn A.**
  - B: bấm từng bước.
  - C: 4 nút hướng kèm nút ×2.
- **Nhật ký trận:**
  - A: mỗi sự kiện một dòng.
  - **B: gom theo lần ra tay. Đã chọn B.**

## Thiết kế

### 1. Sân và ranh giới

- Lưới 3×3 mỗi bên. Hai bên tách rõ bằng vạch giữa, giữ quả Pokéball ở giữa như hiện tại (`.bt-net` và `Ball`).
- Cạnh Pokéball có dải icon hiệu ứng sân đang có tác dụng, kèm số lượt còn lại: thời tiết, địa hình, Trick Room, màn chắn, Tailwind. Phần icon động thuộc S3. S2 làm dải tĩnh có `aria-label`.

### 2. Thanh mini trong ô

Khi một Pokémon phe ta đang chọn lệnh và đã có chiêu, mỗi ô đi được (`legalPaths`, gồm cả ô đứng yên) hiện:

- **Mũi tên hướng:** với ô cách 2 bước thì hiện mũi tên đôi.
- **Thanh xanh "gây ra":** độ dài là `previewMove(...).expected.max` chia cho HP hiện tại của mục tiêu, tối đa 100%.
- **Thanh đỏ "nhận tối đa":** độ dài là `incoming(..., path).worst.max` chia cho HP hiện tại của chính nó.
- **Huy hiệu khoá "🔒 25%"** khi `incoming(...).stuck` khác null. Kẹt 100% (ngủ, đóng băng) thì ô mờ đi, ghi "🔒 Ngủ" hoặc "🔒 Băng".
- **Chiêu trạng thái:** thanh xanh ẩn đi, thay bằng nhãn ngắn của hiệu ứng (ví dụ "Công +2").
- **Chưa chọn chiêu:** chỉ hiện thanh đỏ.
- **Ô có đồng đội đang đứng:** vẫn chọn được, có nhãn "⚠ cần đồng đội đi trước".

Ô được bấm hoặc đang chọn có viền vàng. Thanh có kích thước cố định, chỉ đổi độ dài, nên không làm nhảy bố cục.

### 3. Chọn ô đích (phương án A)

- Bấm vào ô thì chọn ô đó làm đích.
- Nếu có nhiều đường 2 ô cùng tới ô đó, engine chọn theo thứ tự:
  1. Đường không cần đi qua làn đang bị đối thủ nhắm thẳng.
  2. Nếu vẫn hoà, đường nào đi ngang trước.
  3. Nếu vẫn hoà, theo thứ tự hướng cố định `up, down, left, right`.
- Thêm hàm thuần `pathTo(state, uid, cell) → string[] | null` trong `ui/fieldView.mjs`, kèm test.
- `CommandBar` (4 nút hướng) vẫn giữ để người chơi dùng bàn phím và hỗ trợ tiếp cận. Hai bước liên tiếp cùng hướng tạo thành đường 2 ô.

### 4. Dải chi tiết của ô đang chọn

- **Vị trí:** trên mobile nằm giữa sân và hàng chiêu. Trên desktop (≥900px) nằm cạnh thẻ Pokémon. Chiều cao cố định 3 dòng, chữ dài thì cắt bằng "…".
- **Nội dung:**
  - Tiêu đề: hướng đi kèm số năng lượng, ví dụ "← ↑ Đi 2 ô · −20 năng lượng".
  - Dòng gây ra: "⚔ Thunderbolt gây 52–61% HP". Nếu có thì thêm hệ số, ví dụ "Gấp 2", "×0.96 vì xa".
  - Dòng nhận: "🛡 Nhận tối đa 18% HP (Earthquake của Gyarados)".
  - Dòng lý do, chọn **một** câu theo ưu tiên:
    1. Kẹt: "Tê liệt: 25% mất cả lượt".
    2. Né: "Bạn nhanh hơn → rời làn kịp, né Hydro Pump".
    3. Không kịp né: "Gyarados nhanh hơn → không kịp né".
    4. Được che: "Được Snorlax che, chỉ nhận phần xuyên".
    5. Ngoài tầm: "Ngoài tầm cận chiến từ đầu lượt".

### 5. Giải thích trượt, kẹt và đổi chỉ số (lúc phát lại lượt)

- Banner và chữ nổi dùng `reason` và `source` của sự kiện. Bảng chữ nằm chung một chỗ (`fx/choreo.mjs`, đã có `BLOCKED`, `MISS`, `SELF_HIT`):
  - Trượt do né: "né sang làn khác".
  - Trượt do độ chính xác: "trượt (độ chính xác 85%)", lấy từ `chance` nếu engine phát ra. Nếu engine chưa phát `chance` thì S2 bổ sung trường này.
- Đổi chỉ số hiện hệ số thật, ví dụ "Công +1 · ×1.5 · Swords Dance".
- Hồi máu hoặc nhận sát thương cuối lượt hiện nguồn, ví dụ "+12 HP · 🌿 Grassy Terrain".
- Chip chỉ số trên thẻ Pokémon hiện mũi tên và hệ số, tooltip ghi nguồn.

### 6. Nhật ký trận (phương án B)

- **Mở nhật ký:**
  - Một bong bóng 📜 nổi ở góc trên phải sân (dùng chỗ `corner` sẵn có của `Field`).
  - Có huy hiệu đỏ đếm số lần ra tay mới chưa xem.
  - Bấm vào thì mở nhật ký. Mobile mở dạng sheet trượt từ dưới lên, cao 78% màn hình. Desktop mở thành cột bên phải sân, rộng khoảng 340px, không che sân.
- **Hình thức tin nhắn:**
  - Avatar luôn ở **bên trái**, như dòng tin nhắn chat.
  - Bong bóng phe ta tô **xanh**, của đối thủ tô **đỏ**.
  - Có dải phân cách "— LƯỢT n —".
- **Cách gom dòng:** mỗi lần một Pokémon ra tay là một bong bóng.
  - Tiêu đề: tên kèm chiêu, và "đi trước" nếu nó hành động sớm hơn đối thủ.
  - Bên trong liệt kê theo thứ tự các hệ quả: bước đi, sát thương hoặc hồi máu kèm số, đổi chỉ số kèm hệ số, trạng thái, mất lượt kèm lý do, phần xuyên thấu sang con đứng sau.
  - Các sự kiện cuối lượt (bỏng, độc, địa hình, item) gom thành bong bóng "Cuối lượt" theo từng Pokémon.
- **Bộ lọc:** Tất cả / Phe ta / Đối thủ.
- **Dữ liệu:**
  - Hàm thuần `logEntries(events, ctx) → Entry[]` trong `ui/battleLog.mjs`, có test.
  - Gom các sự kiện của tất cả lượt đã phát. Lưu trong state của phiên trận (`useBattle`), mất khi tải lại trang.
  - Tối đa 200 lượt.
- **Tiếp cận:** sheet có `role="dialog"`, khoá focus bên trong, đóng bằng Esc, danh sách có `aria-live="polite"`.

## Ràng buộc

- Mọi số liệu lấy từ engine (`previewMove`, `incoming`, `legalPaths`, `GATE`). UI không tự tính lại.
- Hiển thị tốt ở 320×640, 390×844, 768×1024, 1280×800 và 1440×900. Không có cuộn ngang. Không có CLS khi thanh hoặc dải chi tiết thay đổi. Tôn trọng `prefers-reduced-motion`.
- Chữ tiếng Việt. Tên chiêu và ability giữ tên tiếng Anh như hiện tại.
- Tên sự kiện và hằng số dùng chung phải là constant được export, không lặp lại chuỗi.

## Quyết định sau khi người xây đọc thử (quyết định của tôi)

1. **2v2: thanh xanh đo mục tiêu đang chọn** (mặc định đối thủ đầu tiên). Chiêu vùng hoặc chiêu xuyên vẫn chỉ có một thanh xanh trong ô. Dải chi tiết liệt kê thêm từng đối thủ khác bị trúng, mỗi đối thủ một dòng, ví dụ "+ Snorlax 8–10% (xuyên)".
2. **S2 sửa `incoming` để tính đồng đội che chắn.** Chiêu bắn thẳng dừng ở con đứng đầu làn (`lineTarget`). Con đứng sau chỉ nhận `pierceFactor` × sát thương, nhờ đó thanh đỏ khớp engine. Phần này có test trong `preview.test.mjs`.
3. **Nhật ký nhận dòng theo nhịp phát lại**, không nhận cả lượt ngay từ đầu. Mỗi bong bóng chỉ hiện sau khi lần ra tay tương ứng đã được phát xong, để không lộ trước kết quả. Huy hiệu chỉ đếm những lần ra tay đã phát. Bấm "bỏ qua" thì đổ hết phần còn lại vào nhật ký.
4. **Ô có đường đi mà không đủ năng lượng cho chiêu đang chọn:** vẫn giữ chiêu, ô mờ đi và ghi "⚡ thiếu năng lượng". Ô này không chọn được. Không tự đổi sang chiêu khác. Sửa luôn `stepUses` để tính chi phí theo đường đi. `Choice.dir` đổi thành `path: string[]`.
5. **Nhãn của chiêu trạng thái** do engine trả về: `previewMove` thêm trường `effects` (danh sách `{ kind, stat?, stages?, factor?, status?, field? }`, lấy từ `MOVES[id].effect` và `secondary`). Có test quét mọi chiêu trạng thái để trường này luôn có giá trị. UI chỉ hiển thị, không tự tính.

## Để người xây quyết (ghi nhận là quyết định của tôi)

- Thời điểm tính ước tính: chỉ tính khi đổi Pokémon đang chọn hoặc đổi chiêu, dùng `useMemo`. Tối đa 9 ô × 1 chiêu. Đo thời gian tính, giữ dưới 16ms. Nếu vượt thì bỏ tính `worst` cho các ô đi 2 bước cho tới khi người chơi bấm vào ô đó.
- Icon dùng emoji hoặc icon sẵn có trong `components/common/Icon`. Style chi tiết theo bộ hiện tại (`styles.tsx`).
- Phần nhật ký có lưu khi tải lại trang hay không: không làm ở S2.
