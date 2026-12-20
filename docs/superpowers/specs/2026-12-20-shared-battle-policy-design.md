# Dùng chung chính sách trận giữa simulator và game thật

Trạng thái: **bản thiết kế chờ duyệt**. Chưa sửa mã, chưa chạy mô phỏng, chưa commit.
Ngày: 2026-12-20. Người quyết định: chủ dự án (đã chọn hướng "dùng chung chính sách trận cho simulator và game thật").

## 1. Vì sao làm

Các thử nghiệm dự đoán tỷ lệ thắng và thử nghiệm "đổi item có lợi không" đều chạy trên simulator (`advisor/simulate.mjs`). Nếu simulator điều khiển trận khác game thật thì kết quả của nó không nói được gì về người chơi. Đối chiếu mã cho thấy hai luồng khác nhau ở nhiều chỗ, trong đó có chỗ ảnh hưởng đến toàn bộ dữ liệu cũ (mục 2, dòng đầu tiên).

Mục đích của thay đổi này: **làm cho simulator chạy cùng chính sách điều khiển trận với game thật, bằng cách dùng chung mã chứ không chép lại**, để sự lệch không tái xuất hiện khi một bên được sửa.

## 2. Khác biệt đã xác minh bằng cách đọc mã

| Hành vi | Game thật | Simulator |
|---|---|---|
| **Cách đối thủ chọn lệnh** | Luôn `tactical: true`, Worker chạy `decideAutoCommands` với vai trò của đối thủ (`session/useBattle.ts:126-132`, `session/aiProtocol.mjs:15-17`) | `chooseCommands` (tìm kiếm theo cấp AI), không có Auto chiến thuật (`advisor/simulate.mjs:78`) |
| Vai trò chiến thuật hai bên | Dựng khi tạo session và cập nhật khi đổi cấu hình (`session/session.mjs:30-31, 80-82`) | Không có |
| Ghi nhớ lượt đổi người của đối thủ (`lastSwitched`) | Có (`useBattle.ts:129`, `session.mjs:96-98`) | Không truyền cho đối thủ |
| Đổi chiêu khẩn cấp của đối thủ | Áp dụng khi mở pha lệnh, trừ trận wild (`session.mjs:34-44, 99, 135`) | Không có |
| Đổi chiêu khẩn cấp của người chơi (Auto) | `planEmergencyAuto` rồi `replaceMove` trước mỗi lượt (`ui/GameSheet.tsx:314-317`) | Không có |
| Thay Pokémon khi gục | Đối thủ: `decideAutoReplacement` theo vai trò, dự phòng `bestReplacement` (`session.mjs:47-59, 108-134`). Người chơi: `decideAutoReplacement` (`GameSheet.tsx:344`) | Người chơi: `decideAutoReplacement`. Đối thủ: `replacementCommands` (`simulate.mjs:64-71`) |
| Đội hình mở trận của đối thủ | Chọn bằng `selectOpeningFormation` với vai trò đối thủ (`BattlePage/index.tsx:79-83`) | `null` (`simulate.mjs:40`) |
| Seed của AI đối thủ | `seed + turn` | `seed * 977 + turn` |

Đây là khác biệt **về cách mã vận hành**. Tác động lên tỷ lệ thắng chưa được đo.

Điểm nghi vấn chưa xác minh, cần kiểm tra ở bước lập kế hoạch:
- ~~Thời tiết~~ **Đã xác minh (2026-12-20, khi lập kế hoạch):** `buildEncounter` trả về `field: fieldFor(arena)` (`encounter.mjs:31`); đấu trường nước, sa mạc, tuyết, núi lửa có thời tiết mặc định mưa, bão cát, tuyết, nắng (`engine/field.mjs:12-14`). `createSession` truyền `field.weather` vào trận (`session.mjs:26`), simulator thì không (`simulate.mjs:38-41`). Đây là khác biệt thứ chín của bảng trên.
- Dữ liệu chiêu học được của người chơi: game thật tải bằng `fetchBattleLearnset`, simulator chỉ có dữ liệu cục bộ. Chưa so hai nguồn có giống nhau không.
- Khi Worker trả lời quá hạn (`deadlineMs`), game thật chuyển sang phương án dự phòng yếu hơn (`aiClient.mjs:74-76`). Kết quả thật vì thế còn phụ thuộc tốc độ máy; simulator chỉ mô hình hóa đường không quá hạn.

## 3. Mục tiêu, không phải mục tiêu

**Mục tiêu**
1. Simulator điều khiển trận bằng đúng các hàm mà game thật dùng: session, `aiProtocol.handle`, hàm dựng đội hình mở trận, hàm Auto của người chơi.
2. Mỗi hành vi ở bảng mục 2 chỉ còn một nơi định nghĩa.
3. Có kiểm thử chứng minh trình tự điều khiển giống nhau trên các trường hợp cố định.
4. Hành vi của game thật **không đổi** (trừ mục 7, nếu được duyệt riêng).

**Không phải mục tiêu**
- Không xây hay huấn luyện thêm mô hình dự đoán, không chạy chiến dịch mô phỏng, không đổi cổng chất lượng.
- Không đổi giao diện, văn bản hay thời gian chờ của game.
- Không chứng minh simulator dự đoán đúng người chơi thật: Auto khác người chơi thủ công, và đường quá hạn của Worker không được mô hình hóa.

**Điều phải tránh**: một simulator "giống hơn" nhưng vẫn là bản sao thứ hai của logic, tức là lại lệch dần.

## 4. Các phương án

| | Mô tả | Được | Mất |
|---|---|---|---|
| **A (khuyến nghị)** | Simulator mới chạy trên `createSession` thật và `aiProtocol.handle` thật. Chỉ tách ra thành hàm dùng chung những phần hiện nằm trong React: dựng đội hình mở trận (`index.tsx`), tham số lệnh của đối thủ (`useBattle.aiFor`), vòng Auto của người chơi (`GameSheet`) | Đúng bằng cấu trúc, thay đổi nhỏ nhất, game thật gần như không đổi | Simulator chậm hơn một chút do session; cần chuyển ba đoạn mã khỏi React cẩn thận |
| B | Tạo một mô-đun "chính sách trận" mới, session và simulator cùng gọi | Ranh giới sạch nhất | Refactor lớn, đụng `session.mjs` và UI nhiều hơn mức cần |
| C | Giữ hai luồng, chỉ vá simulator và thêm test đối chiếu | Ít sửa nhất | Không đáp ứng "dùng chung"; sẽ lệch lại |

Chọn **A**: đạt đúng yêu cầu dùng chung với phạm vi nhỏ nhất. Nếu khi lập kế hoạch thấy một phần tách ra không gọn thì mới cân nhắc B cho riêng phần đó.

## 5. Thiết kế (phương án A)

Tên tệp và chữ ký hàm chốt ở bước lập kế hoạch; dưới đây là trách nhiệm.

1. **Đội hình mở trận dùng chung.** Chuyển logic ở `BattlePage/index.tsx:74-83` thành một hàm thuần (đầu vào: encounter đã dựng, cấu hình Auto, cờ Auto bật; đầu ra: `opening`). `index.tsx` và simulator cùng gọi.
2. **Tham số lệnh đối thủ dùng chung.** Chuyển phần dựng `{ tactical, lastSwitched, config.rolesByPokemon, seed }` trong `useBattle.aiFor` thành hàm thuần. `useBattle` và simulator cùng gọi, rồi gửi qua `aiProtocol.handle`.
3. **Vòng Auto của người chơi dùng chung.** Chuyển trình tự trong `GameSheet.tsx:307-338` thành các hàm thuần: áp dụng đổi chiêu khẩn cấp, lấy lệnh Auto, ghi `lastSwitched`. Phần hẹn giờ, huỷ và giao diện ở lại `GameSheet`. Thay Pokémon của người chơi dùng `decideAutoReplacement` như ở `GameSheet.tsx:344`, qua `session.submitReplacement`.
4. **Simulator mới trên session thật.** Hàm mới (tên chốt khi lập kế hoạch) dựng setup như `index.tsx`, gọi `createSession`, rồi lặp: đổi chiêu khẩn cấp người chơi → lệnh Auto → lệnh đối thủ qua `aiProtocol.handle` → `session.submit` → thay Pokémon. Trả về cùng dạng kết quả để công cụ hiện có dùng lại.
5. **Giữ `playEncounter` cũ** làm "chính sách cũ" cho `gym-gauntlet`, `advisor-dataset` và các test hiện tại. Ghi rõ trong mã đây không phải chính sách của game thật. Việc chuyển bộ sinh dữ liệu `advisor-v2` sang simulator mới là quyết định riêng.
6. **Dấu phiên bản chính sách** (`BATTLE_POLICY_VERSION`) ghi vào đầu ra của dữ liệu sinh ra, để dữ liệu cũ không bị trộn với dữ liệu mới. Việc này cũng đóng khoảng trống "tệp dữ liệu không có dấu cấu hình".

## 6. Kiểm thử và tiêu chí nghiệm thu

1. **Đặc tả hành vi trước khi sửa**: test ghi lại hành vi hiện tại của `index.tsx`, `useBattle` và vòng Auto của `GameSheet` (đội hình mở trận, tham số lệnh đối thủ, thứ tự đổi chiêu khẩn cấp → lệnh → `lastSwitched`). Các test này phải xanh trước và sau khi tách hàm.
2. **Đối chiếu từng lượt**: với một bộ trường hợp cố định (các chế độ 1v1, 2v2, đối thủ wild/NPC/gym/E4/champion, có và không có thời tiết, có đổi chiêu khẩn cấp, có thay Pokémon), một bộ điều khiển tham chiếu viết tay theo trình tự `useBattle` + `GameSheet` phải cho cùng chuỗi sự kiện với simulator mới. Bộ điều khiển tham chiếu phải độc lập, không gọi lại hàm của simulator, nếu không phép so sánh là vô nghĩa.
3. **Kiểm tra nguồn**: test khẳng định `index.tsx`, `useBattle.ts`, `GameSheet.tsx` và simulator cùng import các hàm dùng chung (theo kiểu `autoUi.test.mjs` hiện có).
4. **Hồi quy**: toàn bộ 2.075 test hiện có vẫn đạt; `session.test.mjs` không đổi; TypeScript không lỗi.
5. **Hiệu năng**: đo thời gian mỗi trận trên 3 trường hợp cố định trước và sau. Ngưỡng đề xuất: không chậm quá 25% so với `playEncounter` cũ (đây là đề xuất, chủ dự án có thể đổi).
6. **Kiểm tra trình duyệt cục bộ** một trận Auto, vì `GameSheet.tsx` bị đụng tới; chỉ dùng tài khoản fixture cục bộ.

Điều kiện không đạt: nếu test đối chiếu cho thấy simulator mới vẫn lệch ở hành vi nào, ghi rõ hành vi đó thay vì xoá test hay nới tiêu chí.

## 7. Câu hỏi cần chủ dự án quyết định

1. **Lỗi lượt đầu (hiệu ứng mở trận làm lệnh đã chọn thành bất hợp lệ).** Simulator hiện thử lại một lần; game thật chưa có. Khi dùng chung, nơi thử lại này có thể nằm trong mã dùng chung và sửa luôn lỗi của game thật. Đề xuất: làm thành **task cuối, tách riêng, cần duyệt riêng**, vì nó đổi hành vi game thật. Nếu chưa duyệt, sự khác biệt này được ghi là "đã biết, chưa dùng chung".
2. Có chuyển bộ sinh dữ liệu `advisor-v2` sang simulator mới ngay không? Đề xuất: **không** trong thay đổi này.

## 8. Ảnh hưởng đến nghiên cứu dự đoán

- Dữ liệu schema 2 và 3 được sinh bằng chính sách cũ, trong đó đối thủ dùng tìm kiếm thay vì Auto chiến thuật như game thật (xác minh qua mã, chưa đo tác động). Vì vậy chúng **không nên được diễn giải như mô hình hoá đối thủ trong game thật**. Kết luận "không phát hành phần trăm thắng" vẫn đúng vì nó dựa trên cổng chất lượng đã chốt.
- Mọi thử nghiệm so sánh item sau này phải dùng chính sách mới, bộ dữ liệu mới và tiêu chí chốt trước; TEST cũ đã dùng hết.
- Không đổi cổng chất lượng.

## 9. Thứ tự thực hiện dự kiến

1. Test đặc tả hành vi hiện tại (mục 6.1).
2. Tách hàm đội hình mở trận và tham số lệnh đối thủ; `index.tsx`, `useBattle` dùng lại.
3. Tách vòng Auto của người chơi; `GameSheet` dùng lại.
4. Simulator mới trên session thật, kèm `BATTLE_POLICY_VERSION`.
5. Test đối chiếu từng lượt, đo hiệu năng, kiểm tra trình duyệt cục bộ.
6. (Chỉ khi duyệt riêng) xử lý lỗi lượt đầu trong mã dùng chung.
7. Một lượt rà soát độc lập toàn bộ thay đổi.

Ràng buộc tài nguyên khi chạy mô phỏng đo hiệu năng: tối đa 14 worker (mặc định 12), ưu tiên BelowNormal, affinity logical CPU 16-31, mỗi worker một luồng native. Không commit, không push, không triển khai nếu chưa có yêu cầu mới.

## 10. Kết quả triển khai và giới hạn kiểm chứng (2026-12-20)

- Đã thêm `session/livePolicy.mjs`: `buildOpening`, `enemyChooseOpts`, `applyPlayerEmergency`, `switchMarks`, `BATTLE_POLICY_VERSION=1`; các vị trí trong React gọi chung thay vì chép logic.
- `advisor/sessionSimulate.mjs` chạy `createSession` và `aiProtocol.handle` thật; dùng thời tiết, vai trò, đội hình đối thủ, đổi chiêu khẩn cấp và thay người của session. `playEncounter` cũ vẫn dùng cho các công cụ cũ; chưa chuyển bộ sinh dữ liệu.
- Kết quả mới có `policyVersion`. Đây chỉ là dấu phiên bản chính sách, **không** thay thế manifest/hash engine, dữ liệu và cấu hình; chưa sửa cơ chế resume của bộ sinh dữ liệu.
- Sau rà soát, sửa riêng simulator mới: giới hạn dựa trên 150 lượt engine hoàn tất; pha thay người không tiêu tốn lượt. `turns` và `stat.turns` mới là số lượt hoàn tất, dấu thời gian faint theo lượt engine; khác quy ước chỉ số vòng lặp của simulator cũ. Có test RED→GREEN cho thay hai người ở lượt 149 rồi dừng đúng 150.
- Bộ đối chiếu gồm 15 trường hợp: gym 1v1 thật, nhiều trận 2v2, NPC, wild, huyền thoại 2v1, E4, champion, thời tiết, đổi chiêu khẩn cấp được session chấp nhận và thực thi `focus-blast`, hai ô người chơi cùng trống có dự bị, giới hạn lượt. Các nhánh hiếm dùng trạng thái kiểm thử được chuẩn bị rõ ràng: hai Pokémon đã gục và cần thay; engine bắt đầu ở lượt 149. Không tuyên bố đã mô phỏng tự nhiên toàn bộ 150 lượt hay tạo đòn làm gục đồng thời hai Pokémon.
- Bộ tham chiếu gọi trực tiếp các primitive, không gọi `livePolicy`; đột biến tắt đội hình người chơi làm test đối chiếu thất bại, khôi phục thì đạt.
- Đo tuần tự 5 seed/cặp, BelowNormal, affinity `0xFFFF0000` đã xác nhận, native thread=1: Brock cũ1064ms/mới661ms; Lorelei2604/566; champion1437/487. Mỗi bên chạy chính sách khác nhau nên đây là đo chi phí thực tế, không phải benchmark cùng khối lượng công việc. Không có lỗi ở 15 cặp đo.
- Trình duyệt cục bộ: fixture một Pokémon đã chơi Auto ×4 đến thua thực tế, console không lỗi; chưa kiểm tra thay người/đổi chiêu khẩn cấp trong UI. Không có ảnh baseline để khẳng định giao diện giống từng pixel.
- Còn giới hạn đã biết: lỗi lệnh lượt đầu vẫn truyền ra như game thật (chưa sửa); không mô hình hóa Worker quá hạn; chỉ dùng learnset cục bộ người chơi, không nguồn tải mạng. Các giới hạn này ngăn tuyên bố tương đương mọi trường hợp hay suy ra tỷ lệ thắng của người chơi thủ công.
- Chưa chạy nghiên cứu xác suất hay thử nghiệm hiệu quả đổi item; chưa deploy. Chủ dự án đã yêu cầu commit/push phần dùng chung chính sách sau kiểm chứng.
