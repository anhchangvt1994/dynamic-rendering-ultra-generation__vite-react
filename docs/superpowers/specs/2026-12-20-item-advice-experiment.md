# Thử nghiệm nhỏ: lọc gợi ý item bằng mô phỏng

## Phạm vi được duyệt và lựa chọn

Người dùng duyệt tiếp tục thử nghiệm gợi ý đổi item, native, tự quyết chi tiết. Chọn một phép gán item do policy định tính hiện có đề xuất, rồi dùng mô phỏng để nhận hoặc từ chối. Không tìm kiếm mọi tổ hợp item (chi phí/selection bias lớn); không dự đoán xác suất tuyệt đối; không sửa UI, database, hay legacy generator. Đây là thử nghiệm **gán item vào ô trống**, không chứng minh thay thế item đang cầm.

## Protocol đóng băng trước chạy

- 24 đội mới: seed 1960001..1960024, không tái dùng TRAIN/TEST trước.
- 4 Gym cố định: kanto-brock, kanto-misty, kanto-lt-surge, kanto-erika. Tên tồn tại phải được kiểm tra trước chạy; không đổi sau xem kết quả.
- Roster 4–6 loài từ randomSpec, chỉ số như buildRealTeam. Thay initial moves bằng tối đa 4 chiêu level-up được seed cho phép tại level đó, engine hỗ trợ; ưu tiên chiêu damage theo power rồi ID, còn lại status. Không có chiêu dùng được: fail preflight, không loại đội sau xem outcome. Đây là đội synthetic IV/EV được khai báo, không đại diện phân bố người chơi thật.
- battleLearnset dùng fixture đã lọc catalogue TM như loader game. Mỗi loài/chiêu initial được kiểm tra lại trước chạy. Không coi canonical đối thủ là learnset người chơi.
- Đầu vào item=null cho mọi thành viên; stock một bản của mỗi type-boost item, thứ tự catalogue cố định. Lấy gợi ý item đầu tiên từ suggest() hiện có. Không chuyển item từ người khác, không sửa roles/moves/roster trong intervention.
- So sánh ba nhánh: giữ nguyên, luôn nhận gợi ý định tính, nhận gợi ý nếu **mean score decision tăng >0**. Nếu không có gợi ý: cả ba giữ nguyên, vẫn tính coverage/population.
- 2 seed decision ghép cặp (4 trận), 8 seed evaluation độc lập ghép cặp (16 trận). SHA-256 domain-separated team/Gym/split/index tạo seed; không seed outcome nào dùng để chọn gợi ý item. rosterSeed cố định theo team/Gym độc lập outcome seed.
- Score: thắng=1, thua=0, draw/timeout=0.5. Báo riêng timeout/blocked/errors, không coi error là thua.
- Tối đa 96 case ×20 =1920 trận, 45 phút wall clock. Deadline vượt: hủy toàn bộ run, kết quả incomplete/no gate decision, không tiếp tục im lặng hoặc đổi budget.
- Chạy tối đa 12 workers, native pools=1, BelowNormal, affinity logical CPU16–31 (0xFFFF0000L). Không khẳng định CPU% bảo đảm. Memory pressure kill: không tự khởi động lại.
- Provenance: policyVersion, git HEAD, source hash, seed SQL hash, protocol/hash, Node/runtime và concurrency; không resume output cũ. Ghi từng case vào JSONL, báo cáo riêng chỉ khi tất cả case hoàn tất.

## Gate đánh giá, không sửa sau xem outcome

- Dùng toàn bộ 96 case cho gain; team là đơn vị cluster (24), không coi 768 seed như 768 đội độc lập.
- Bootstrap 10000 lần theo team; hai khoảng percentile 97.5% riêng (Bonferroni simultaneous ít nhất 95% theo phương pháp bootstrap xấp xỉ): filtered−unchanged, filtered−qualitative. Báo rõ bootstrap không bảo đảm coverage chính xác ở mẫu nhỏ.
- Chỉ đáng thử sản phẩm tiếp nếu: mean filtered−unchanged ≥0.03; cả hai lower bounds >0; accept coverage ≥25% trên toàn population; p95 thời gian serial bốn battle decision ≤30s. Đây là latency offline dưới contention, không phải Worker/device measurement.
- Nếu không đạt: giữ định tính, không phát hành filtered advisor, không nới gate/tăng budget để cứu kết quả. Pilot không đạt không chứng minh mọi phương án item đều vô ích.
- Không dùng thử nghiệm này để chọn lại mô hình tỷ lệ thắng hay công bố một % thắng.

## Kết quả lần chạy đóng băng — 2026-12-20

Hoàn tất 96/96 case duy nhất, 24 team clusters, 1920 trận, 0 timeout; manifest complete, source/seed hash không đổi trong run. 12 workers; 16:24:35–16:31:45 UTC, khoảng 7 phút 9 giây. Full regression 2125/2125 PASS, TypeScript PASS trước khi có kết quả.

| Nhánh | Mean evaluation score |
|---|---:|
| Giữ nguyên | 0.187500 |
| Luôn nhận gợi ý định tính | 0.205078 |
| Lọc bằng hai decision seeds | 0.201172 |

- Filtered−unchanged: +1.3672 điểm phần trăm; bootstrap interval [0.2604, 2.9297] điểm.
- Filtered−qualitative: −0.3906 điểm; interval [−1.9531, 1.0417] điểm.
- 96 case có proposal; chỉ 5/96 nhận (coverage 5.2083%).
- p95 serial decision latency dưới contention: 18.074 giây; không phải latency thiết bị/Worker.
- Gate gain >=3 điểm: FAIL; lower CI hơn unchanged: PASS; lower CI hơn qualitative: FAIL; coverage >=25%: FAIL; latency <=30s: PASS. Tổng: FAIL.

Quyết định: không đưa bộ lọc mô phỏng vào sản phẩm; giữ gợi ý định tính hiện có. Không rerun/tăng seed/nới gate trên population đã đánh giá. Kết quả chỉ nói bộ lọc hai-seed với một gợi ý gán type-item vào ô trống không hơn baseline đủ rõ; không chứng minh mọi thay thế item hay mọi policy đều vô ích. Score trung bình không phải dự đoán win probability cho người chơi.

Provenance: HEAD c79ded274d1cca7615f8ec050325819ac5c53390, policy 2, Node v26.13.1; protocol SHA256 b198caaf9665f9bd9467e0c69c56206bb50dc490c53a92b799ea4a2cf6856fd6; source aa7263c9ec69b8405a183000da31d348dfb9642f000f02b2df16403c66e247aa; SQL seed 3f181751bbc128712c8c6e71828203a273f5d60c73b3e29d600766dd427eb310. Harness còn uncommitted lúc chạy nên source hash, không chỉ HEAD, xác định snapshot.

Raw manifest/report/cases lưu trong scratch session; số liệu chính và quyết định được giữ bền vững trong tài liệu này. Không migration, deploy, thay đổi UI hoặc commit/push trong bước nghiên cứu này.
