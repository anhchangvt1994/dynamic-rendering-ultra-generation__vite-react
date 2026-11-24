# Battle Pokémon — lộ trình nâng cấp (4 spec)

Ngày: 2026-11-24 · Trạng thái: chờ duyệt · Bổ sung/ghi đè cho `2026-11-14-pokemon-battle-design.md` (§3.2 lưới, §12.1 VFX)

## Vì sao làm

Người chơi (chủ dự án) thử bản hiện tại và thấy ba vấn đề:
1. Chiêu thức chưa đẹp, cả style lẫn animation.
2. Luật ô sân quá khó tiếp thu: không biết lúc nào nên tiến/lùi/trái/phải, không hiểu vì sao trượt chiêu, không rõ buff/debuff có tác dụng không.
3. Chưa có lý do quay lại sau vài trận (nhu cầu giữ chân).

**Mục tiêu chung:** người chơi nhìn là hiểu mọi quyết định trên sân; con số hiển thị khớp 100% với kết quả engine; chiêu thức đẹp theo hướng Pokémon Legends: Arceus / Linh Thú Online; có chế độ auto để trận nhanh.

**Không làm (anti-goal):** thêm luật mà người chơi phải học thuộc; số ước tính lệch với kết quả thật; animation tự quyết định kết quả (engine vẫn là nguồn sự thật duy nhất).

## Phương án đã cân nhắc

- **A. Bỏ lưới, về battle chuẩn:** dễ hiểu nhất nhưng mất nét riêng và bỏ engine/AI đã làm.
- **B. Rút còn 3 làn, bỏ tiến/lùi:** gọn, nhưng người chơi muốn giữ đủ 4 hướng.
- **C. Giữ lưới, chỉ thêm giải thích:** ít công, nhưng không giải quyết "luật khó".
- **Chọn: giữ lưới 3×3 mỗi bên + thêm bản ước tính theo từng ô** (người chơi chọn, kết hợp C và ý B). Thay vì bắt học luật, người chơi so hai con số gây/nhận ở mỗi ô.

## Bốn spec, làm theo thứ tự (mỗi spec có plan riêng, đồng bộ từ đầu đến cuối)

Thứ tự này là lựa chọn của tôi: luật engine trước, giao diện ước tính sau, vì ước tính phải phản ánh đúng thứ tự lượt và trạng thái kẹt.

| # | Spec | Nội dung | Phụ thuộc |
|---|---|---|---|
| S1 | `2026-11-24-battle-s1-turn-and-mobility-design.md` | Thứ tự lượt theo Speed (đi rồi ra chiêu ngay), bậc tốc độ di chuyển, kẹt do trói/đóng băng/tê liệt/ngủ, sự kiện có lý do | — |
| S2 | ước tính ô + giải thích (viết sau S1) | Preview gây/nhận mỗi ô, bố cục 320px/desktop, giải thích trượt/buff, ranh giới 9+9 ô và Pokéball giữa, **nhật ký trận** (bong bóng nổi → popup; mỗi dòng một sự kiện, phân theo lượt, avatar ta trái/đối thủ phải, icon loại: ra chiêu/hồi phục/buff/bất lợi/mất lượt kèm nguyên nhân từ `source`/`reason`) | S1 |
| S3 | animation chiêu (viết sau S2) | ~20 kiểu chuyển động + chữ ký theo hệ, chiêu buff/hồi máu/debuff có hiệu ứng riêng, Three.js + CSS fallback | S1, S2 |
| S4 | auto battle (viết sau S3) | Kịch bản "nếu… thì…" và/hoặc theo lượt, tốc độ ×1/×2/×4, mặc định lưu trong cài đặt, chọn lại mỗi trận | S1 |

## Quyết định đã chốt xuyên suốt

- Lưới **3×3 mỗi bên** (code đã là 3×3: `engine/constants.mjs`; chỉ spec cũ ghi 3×5). Hai bên tách rõ bằng vạch giữa, giữ quả Pokéball ở giữa như hiện tại.
- Ước tính sát thương gọi **đúng `calcDamage`** (IV, EV, nature, Def/SpD, bậc buff, ability, item, thời tiết, địa hình, màn chắn, Trick/Wonder Room, hệ số ô). "Nhận" là **tối đa** theo chiêu mạnh nhất đối thủ có thể dùng.
- Mọi chiêu tác động chỉ số/sân/ability/item phải được quét và có test bao phủ tự động (đã quét: gần đủ; còn kiểm tra `clear-smog`, `spectral-thief`).
- Mọi buff, debuff, hồi máu, chiêu hỗ trợ đều có style và hiệu ứng bắt mắt, không chỉ chiêu gây sát thương.
- S3 phải có: hiệu ứng **bám liên tục** cho mỗi trạng thái (băng bọc, bong bóng Zzz, xích quấn, tia điện, sao choáng) và hiệu ứng **kết thúc** riêng (băng vỡ, giật mình tỉnh, xích đứt). Mọi hồi máu/tăng giáp/đổi chỉ số hiện **nguồn** (icon + tên chiêu/ability/item/sân, ví dụ "+12 HP · Grassy Terrain"). Sân theo hệ, thời tiết, màn chắn, Tailwind có lớp hiển thị bám trên sân suốt thời gian hiệu lực, kèm số lượt còn lại cạnh Pokéball.
- Cài đặt auto (thứ tự chiêu, tốc độ) có **giá trị mặc định lưu theo tài khoản**; mỗi trận vẫn chỉnh được trước khi vào.

## Việc cần sửa ở spec cũ khi bắt đầu thực hiện

- §3.2: đổi 3×5 thành 3×3; thay bảng hệ số khoảng cách nếu S1/S2 cân lại.
- §12.1: bỏ yêu cầu "mỗi move ID một animation riêng"; thay bằng hệ kiểu chuyển động + chữ ký hệ (S3).
