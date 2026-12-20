# Offline player learnsets — native implementation

## Phạm vi và quyết định

Người dùng giao quyền tự quyết và thực hiện native đến hết ngày 2026-12-20. Hoàn tất lớp dữ liệu fixture ngoại tuyến dùng để kiểm chứng simulator, không phát hành dự đoán hay tự mở chiến dịch nghiên cứu mới.

Thiết kế: tách phép chiếu/bộ lọc learnset hiện có của loader game thành hàm thuần; fixture đọc seed SQL đã commit, dùng cùng phép chiếu để tạo learnset người chơi. Giữ canonical của đối thủ và buildRealTeam/legacy datasets nguyên vẹn. Không dùng canonical nguyên bản cho người chơi vì nó không lọc catalogue TM. Không tải production vì không cần và không thể suy ra dữ liệu production từ seed.

Fixture này chỉ tương đương hợp đồng learnset trên snapshot seed, không khẳng định toàn bộ đội sinh có chỉ số/bộ chiêu ban đầu hợp lệ như đội người chơi server. Không tự sửa lỗi lượt đầu hoặc Worker fallback.

## Các bước

1. RED→GREEN: hàm chiếu learnset dùng chung với loader; kiểm tra giữ chiêu level/egg, loại machine không có catalogue, metadata và không mutation.
2. RED→GREEN: fixture đọc seed bằng đường dẫn URL an toàn trên Windows, gắn build.battleLearnset vào bản sao đội; đọc SQL đúng định dạng seed, từ chối dữ liệu hỏng/loài thiếu; kiểm tra seed thật và emergency Auto đi qua session simulator.
3. Chạy targeted tests, toàn bộ suite, TypeScript, build nếu phù hợp; tự rà soát native, cập nhật graph.
4. Báo kết quả và giới hạn. Không commit/push mới trừ khi được yêu cầu cho phần này.

## Tiến độ

- Thiết kế: chọn shared projection + seed fixture mới; không thay đổi canonical hoặc generator cũ.
- Kiểm chứng nghiên cứu item: ngoài deliverable này; chưa có kết luận hiệu quả item.
- Hoàn tất shared projection trong `src/pages/MyPokemonPage/build/learnset.mjs`; loader game dùng cùng hàm, giữ nguyên truy vấn và dữ liệu moves.
- Hoàn tất `scripts/pokemon-battle/player-fixture.mjs`: parser chỉ đọc INSERT của seed, từ chối section/tuple không hợp lệ, không thực thi SQL; load qua URL tương thích Windows; attach deep-copy giữ metadata và từ chối loài thiếu.
- RED: projection giữ nhầm machine không có TM; fixture không gắn learnset, không từ chối seed hỏng và không tạo emergency plan. GREEN: cả các hành vi này đã có assertion đạt. Import missing ban đầu không được tính là behavioral RED.
- Parser ban đầu giả định method `level`, seed thật dùng `level-up`; sửa theo dữ liệu seed, không sửa seed. Test seed thật bảo vệ định dạng này.
- Tự rà soát native: xác nhận chỉ live loader chuyển sang shared projection; canonical đối thủ, random-team và dataset generators không sửa. Test loader dùng transport trong bộ nhớ, không truy cập Supabase; fixture integration dùng trạng thái đã started và foe dark để chủ động kiểm tra immunity, không phải bằng chứng sửa lỗi lượt đầu.
- Xác minh cuối: `node --test --test-concurrency=4 "src/**/*.test.mjs" "scripts/pokemon-battle/*.test.mjs"` → 2115/2115 pass, 0 fail/skipped; `tsc --noEmit` → exit 0; Vite build → exit 0. Suite có cảnh báo Node localStorage experimental, không có test fail.
- Graph cập nhật; còn cảnh báo thiếu tree_sitter_sql của môi trường, không cài thêm dependency.

## Sử dụng fixture (opt-in)

```js
import { loadPlayerSeed, attachPlayerLearnsets } from './player-fixture.mjs'
import { buildRealTeam, randomSpec } from './random-team.mjs'

const snapshot = loadPlayerSeed() // đọc một lần cho mỗi batch; không truy cập server
const spec = randomSpec(950001)
const team = attachPlayerLearnsets(buildRealTeam({
  ids: spec.ids, level: spec.level, jitter: spec.jit,
}), snapshot)
// Truyền team vào playSessionEncounter({ playerTeam: team, ... })
```

Snapshot seed không được đồng nhất với database deployed. Muốn đánh giá item cho game thật còn cần protocol nghiên cứu riêng, kiểm soát tính hợp lệ bộ chiêu ban đầu, provenance và lỗi lượt đầu; phần này không tuyên bố đã giải quyết các vấn đề đó.
