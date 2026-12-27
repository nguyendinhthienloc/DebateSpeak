# Rà soát PA5 của Tuấn — việc đã sửa và toàn bộ phần còn thiếu

Historical December6 record. See [December8 completion](COMPLETION_2026-12-08.md) for implemented resolutions and current evidence.

*Performed by: Trần Lê Anh Tuấn (24125107), AI Orchestrator & Analysis Lead, with Codex assistance | Reviewed by: Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead / Nguyễn Đình Thiên Lộc (24125093), DevOps & QA / Fact-Checking Lead — pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Historical record: this document preserves the earlier preparation/audit/bundled implementation and its dated receipts. It is not verification of the current rebased PR head. Current PR verification belongs in [PR_VERIFICATION_2026-12-10.md](PR_VERIFICATION_2026-12-10.md). SCRUM-88 is deferred by the user; its local unpublished material and provider-setup note are excluded from these PRs.

Ngày rà soát: 2026-12-06, Asia/Bangkok. Phạm vi: bốn task trong ảnh Jira (SCRUM-71/75/76/84), SCRUM-88 và trách nhiệm review ghi trong bản phân công PA5. Đối chiếu source local, 12 tài liệu spec, test, log và các contract trên remote đã có; đây không phải xác nhận trạng thái Jira trực tiếp. Chưa có peer approval hoặc full-product acceptance.

Tên ngắn trong các bảng dưới đây chỉ các thành viên chính thức:

| Tên ngắn | Họ tên và MSSV | Vai trò chính thức |
|---|---|---|
| Lộc | Nguyễn Đình Thiên Lộc — 24125093 | DevOps & QA / Fact-Checking Lead |
| Triết | Nguyễn Bảo Minh Triết — 24125047 | Frontend & WebRTC/Audio Lead |
| Tài | Nguyễn Hồng Tấn Tài — 24125078 | Backend & Real-Time Media Lead |
| Khoa | Nguyễn Anh Khoa — 24125058 | AI Audio & Speech Pipeline Lead |
| Tuấn | Trần Lê Anh Tuấn — 24125107 | AI Orchestrator & Analysis Lead |

## Kết luận hiện tại

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Phần worker đã có code và kiểm thử local, nhưng chưa đủ bằng chứng để đóng toàn bộ ticket. Có những lỗi kỹ thuật được tìm thấy và sửa trong lần rà soát này; các điểm còn thiếu không chỉ là thêm API key: còn contract tích hợp, môi trường thực, chất lượng AI thực tế, review, CI và bằng chứng nghiệm thu.

Kết quả sau sửa: **314 test pass, 1 test provider thật bị skip**, 4 cảnh báo deprecation từ thư viện, 4.62 giây. [AUDIT_TEST_RESULTS.xml](AUDIT_TEST_RESULTS.xml) là receipt mới; [TEST_RESULTS.xml](TEST_RESULTS.xml) giữ nguyên receipt trước đó 278 pass/1 skip. Lần audit bổ sung **36 regression test**, không tính lại test cũ thành test mới. Ruff lint và format đều pass; format kiểm tra 53 file Python. Các số này chứng minh những contract được test, không chứng minh mọi nhận xét của LLM là đúng.

Đã chạy thêm toàn bộ suite trên **Python 3.11.18**, là dòng phiên bản tối thiểu: **314 pass, 1 skip, 4 cảnh báo, 5.67 giây**. Receipt riêng: [AUDIT_TEST_RESULTS_PY311.xml](AUDIT_TEST_RESULTS_PY311.xml). Cả hai lần chạy đều trên Windows; chưa có bằng chứng Linux/container hoặc live provider. Không cộng hai lần chạy thành số test khác nhau.

## Những lỗi đã sửa và phần đã tối ưu

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Các mã `AUDIT-TUAN-*` dưới đây là mã theo dõi local, không phải Bug ID trên Jira hay các dòng đã được thêm vào báo cáo chung của Lộc.

| Mã local | Vấn đề tìm thấy | Thay đổi và phạm vi chứng minh |
|---|---|---|
| AUDIT-TUAN-01 | Argument Coach chỉ nhận lời của chính người được nhận xét, thiếu lời đối phương nên không đủ ngữ cảnh đánh giá phản biện | Bổ sung transcript hai bên làm context cho Argument Coach; vẫn chỉ chấp nhận critique có quote của đúng người. Test giữ được ngữ cảnh đối phương và từ chối gán quote sai người |
| AUDIT-TUAN-02 | Những stage độc lập chạy tuần tự, tăng thời gian chờ; provider có thể mở connection mới liên tục hoặc bị gọi quá nhiều khi song song | Scheduler chạy tối đa hai stage sẵn sàng; checkpoint được ghi có điều phối. Worker tái sử dụng HTTP client/pool, provider có giới hạn concurrency. Test chứng minh giới hạn gọi và bảo toàn dependency, chưa phải benchmark latency với provider thật |
| AUDIT-TUAN-03 | Lease Redis chỉ được kiểm tra/renew theo nhịp; writer cũ có nguy cơ ghi checkpoint sau khi mất quyền sở hữu | Ghi/xóa có kiểm tra token lease nguyên tử bằng Lua; mất lease không được ghi lại snapshot. Test cạnh tranh, mất lease, cancellation và cleanup bằng Redis-compatible engine |
| AUDIT-TUAN-04 | Lifecycle của queue/deletion/startup/shutdown cần xử lý rõ; lỗi không được làm sống lại dữ liệu đã xóa hoặc rò rỉ HTTP resource | Bổ sung xử lý job đã xóa, retry theo lease và đóng pool khi startup thất bại/shutdown. Có regression cho lifecycle; chưa chứng minh vận hành process thực hoặc chính sách retention của backend |
| AUDIT-TUAN-05 | Fact-check dependency có thể còn request chạy sau khi một nhánh lỗi; log exception có nguy cơ chứa dữ liệu nhạy cảm | Cleanup/cancellation và redaction đã được tăng cường, có regression. Nguồn SCRUM-77 được ghi rõ provenance; việc sửa local không thay cho review của Lộc |
| AUDIT-TUAN-06 | Evidence output thiếu liên kết trực tiếp về transcript line dùng ở UI | Bridge ghép `claim_id` với detector để giữ `segment_id` và `normalized_text`, không sửa `ClaimInput` của Lộc. Test luồng đầy đủ kiểm tra mapping; adapter/public report contract với Tài/Triết vẫn chưa được thống nhất |
| AUDIT-TUAN-07 | Runner provider thật chỉ chạy language/argument/judge; tỷ lệ quote chỉ đo output đã được guard giữ lại và CLI có thể trả thành công dù feedback rỗng | Runner mở rộng claims, evidence khi có cấu hình, learning report khi đủ dependency, panel baseline/attack; ghi accepted/rejected/empty/unavailable, structural failure trả exit code 1. Test tránh false pass với output rỗng và phản ánh thiếu search rõ ràng |
| AUDIT-TUAN-08 | Golden set cũ chỉ có oracle cho quote; chưa có tiêu chí review semantic cho đủ chức năng | Thêm [semantic fixture](../../../tests/fixtures/analysis_semantic_golden.json) với tám kỳ vọng draft: lỗi/clean grammar, CEFR, fallacy/rebuttal, claim normalization, rubric, injection và report. Nhãn và kết quả semantic đều chờ con người xác nhận; đây chưa phải semantic pass |

## SCRUM-71 — spec còn thiếu gì để nghiệm thu

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

Đã có đủ 12 file `spec.md`, `plan.md`, `tasks.md` cho `specs/010`–`013`. Còn các việc sau:

1. **Khoa review bộ spec và xác nhận yêu cầu FG-06/07.** Chưa có approval của Nguyễn Anh Khoa (24125058), AI Audio & Speech Pipeline Lead. Các checkbox code/test local không thay cho review.
2. **Chốt transcript đầu vào với Khoa và Tài:** ID segment/line, ID speaker/debate, finality, thứ tự thời gian, typed/spoken, CEFR và authoritative consent. `AnalysisRequest` hiện có contract riêng của worker; cần map từ dữ liệu thật. Spec FG-05/06 của Khoa không có trên PA5 base được kiểm tra, nên không được giả định đã đồng bộ.
3. **Chốt fact-check contract với Lộc:** import source và test local chưa phải SCRUM-77 đã merge/review. Xác nhận ownership, verdict/source và lỗi từng claim, provenance, ngân sách, mapping claim → transcript.
4. **Chốt report/public API contract với Tài và Triết.** Contract remote trên `origin/feature/SCRUM-xx-ai-handoff` khác worker hiện tại; cần quyết định mapping và sửa spec/code/test tương ứng, không tự coi hai bên đã tương thích.
5. **Thống nhất ranh giới kiến trúc:** user-supplied invariant mô tả FastAPI, repository hiện có Spring Boot room backend. Thay đổi local không migrate backend. Nhóm cần xác nhận mô hình room backend → private Python analysis service/worker trước deployment.

## SCRUM-75 — orchestrator/coaches còn thiếu gì

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

1. **Nguồn transcript/job thật:** nối sự kiện debate kết thúc hoặc snapshot hợp lệ từ SCRUM-72/73. Hiện đã test bằng synthetic snapshot; chưa chứng minh transcript live/typed thật đi qua worker đến báo cáo.
2. **Authorize từ backend thật:** backend của Tài phải kiểm tra người dùng, room membership, current consent và quyền retry/read trước khi dùng internal service token. Token này có quyền service, không phải quyền theo từng learner. Chưa có bài test browser/public API với người thứ ba truy cập sai room.
3. **Consent withdrawal/cancellation đang chạy:** worker kiểm tra snapshot consent lúc nhận; chưa có API hủy ngay provider call khi một người rút consent. DELETE khi đang chạy có thể trả 409 và cần retry. Cần chốt cơ chế revoke/cancel với Tài trước khi nhận là đầy đủ lifecycle riêng tư.
4. **Redis 7/process thật:** các bài Lua/ARQ local dùng fakeredis. Cần chạy worker/service process riêng với Redis 7 thật, thử restart/crash/reconnect, kiểm tra persistence, recovery và mutex giữa process. Cấu hình network/private Redis, persistence và backup chưa được nghiệm thu.
5. **Đóng gói/vận hành:** chưa có bằng chứng full compose/deployment đưa analysis service và worker vào demo stack. Runbook khởi chạy thủ công đã có; còn cần thống nhất service discovery, secret injection, health/readiness, resource quota và logging/monitoring theo môi trường nhóm.
6. **Chất lượng coach với provider thật:** cần cấu hình provider/model/key hoặc endpoint local được phép; chạy corpus và human review CEFR, lỗi ngữ pháp, fallacy, phản biện và remediation. Encoding/quote guard không bảo đảm chặn mọi prompt injection hoặc mọi nhận xét sai có kèm quote thật.
7. **Khoa review implementation và contract lỗi/retry.** Chưa có peer approval. Giới hạn concurrency hiện đã test về logic; chưa đo p50/p95 latency, token/cost và rate-limit behavior với model đang sử dụng.
8. **Tự xử lý job treo/hết hạn:** chưa có watchdog/reconciliation tự phát hiện snapshot `running` sau khi process chết hoặc `queued` khi queue job đã hết hạn. Retry thủ công có thể tiếp tục checkpoint, nhưng chưa có cơ chế tự động khôi phục toàn bộ các trạng thái này.
9. **Ghim phiên bản khi retry:** checkpoint chưa lưu và kiểm tra fingerprint của model/provider/prompt/schema. Đổi cấu hình hoặc triển khai code mới giữa hai lần chạy có thể trộn kết quả từ các phiên bản; cần chính sách invalidate/recompute hoặc pin version trước vận hành lâu dài.
10. **Retention và xóa dữ liệu:** Redis hiện chỉ có explicit deletion, không tự hết hạn report. Backend phải áp dụng chính sách lưu/xóa, đồng bộ PostgreSQL/Redis và consent lifecycle; chưa có bằng chứng end-to-end cho việc này.

## SCRUM-76 — detector/judge/report còn thiếu gì

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

1. **Detector semantic:** review nhãn factual/opinion/prediction, check-worthiness, ý nghĩa normalized claim và điều kiện đi kèm. Quote đúng không chứng minh normalization đúng. Top-N/ranking/deduplication đã có test contract.
2. **Evidence thật:** cấu hình search và LLM, chạy claim thực, kiểm tra URL/snippet/verdict và disputed outcomes. Lộc xác nhận dependency SCRUM-77; Tài xác nhận persistence `claims`/`evidence_sources`. Nguồn synthetic trong test không phải bằng chứng của một fact-check thật.
3. **Rubric được nhóm chấp nhận:** median/spread/>15 đúng về toán học, nhưng hiện dùng ba perspective qua một provider. Cần human review tiêu chí, tính công bằng, mức điểm và rationale. Chưa có chuẩn chuyên gia để khẳng định judge chấm đúng.
4. **Report semantic:** review summary, key issues và ít nhất ba bài tập mỗi người để chắc chúng hữu ích, đúng trình độ, không lặp ý hoặc bịa thiếu sót. Quote grounding chỉ kiểm tra attribution, không tự chứng minh khuyến nghị đúng về nội dung.
5. **Adapter ra UI còn chưa chốt:** remote UI dùng `READY/PROCESSING/UNAVAILABLE`, quote `{line_id,text}`, notes có loại lỗi và `problem/repair`, argument points có `ANSWERED/CONCEDED/NO_ANSWER` kèm quote trả lời của đối phương, các dimension score và speech metrics. Worker có status stage riêng, `FeedbackItem`, ba rubric dimension và source provenance. Cần map hoặc điều chỉnh contract với Tài/Triết; không bịa outcome, metric, thời gian, motion hoặc điểm mà worker chưa tính.
6. **Speech metrics là phụ thuộc của Khoa:** word timing, fluency, pauses, filler/talk-share không được suy từ plain text nếu thiếu dữ liệu. Cần trạng thái unavailable/null rõ ràng ở adapter.
7. **PostgreSQL/report history/retry/delete/moderation:** Redis checkpoint không thay các API/database của SCRUM-73/74. Cần test lưu, đọc đúng người, lịch sử và lifecycle thực.
8. **Browser flow:** chưa có bằng chứng debate → processing → feedback/evidence/practice hoạt động qua SPA của SCRUM-79, cả desktop/mobile, failure và retry.
9. **Lộc review implementation và kết quả AI.** Chưa có peer approval hay real-provider acceptance.

## SCRUM-84 — bằng chứng kiểm thử còn thiếu gì

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

**Thiếu số lượng refinement theo đúng ảnh Jira:** hiện chỉ có **14 dòng gắn nhãn Refined**, trong khi deliverable ghi **ít nhất 15 refined cases**. Case New không tự động được tính là refined. Cần thêm ít nhất một refinement có nguồn đối chiếu thật, đồng thời xác nhận provenance Spec Kit và human review; không đổi nhãn để đủ số.

1. **Năm manual cases chưa chạy:** TC-06-01-19 (language/CEFR), TC-07-01-02 (argument/rebuttal), TC-08-01-T02 (normalization/evidence), TC-09-01-05 (real rubric/attack-control), TC-10-01-05 (learning report). [Case matrix](../test_cases/tuan_ai_analysis.md) hiện có **33 case: 28 auto có bằng chứng local, 5 manual chưa chạy**; ban đầu là 29 case và được giữ như lịch sử.
2. **Semantic golden labels cần con người duyệt:** tám kỳ vọng draft vừa bổ sung chưa phải ground truth được chuyên gia xác nhận. Cần thống nhất đáp án/tiêu chí, người chấm, pass/fail và chấp nhận độ biến thiên của provider.
3. **Chạy provider thật cho từng AI use case:** điều kiện exit của TEST_PLAN yêu cầu điều này. Hiện `ANALYSIS_REAL_PROVIDER` vẫn skip; chưa có receipt provider/model thực, semantic review hoặc điều kiện search đầy đủ.
4. **Prompt injection cần actual-model comparison:** collector có baseline và attack panels, nhưng chưa có outputs thật để review. Một điểm số thay đổi không tự động chứng minh bypass; phải kiểm tra rationale, fabricated quote và instruction-following.
5. **Bằng chứng refine từ Spec Kit chưa hoàn chỉnh:** case Refined hiện truy về test repository có thật và thay đổi PA5, nhưng chưa xác minh test gốc được Spec Kit sinh ở artifact/version nào hoặc human review. Cần source generation evidence, hoặc test-plan owner đồng ý phân loại các case thành derived/new. Không được tự ghi rằng nguồn Spec Kit đã được chứng minh.
6. **Lộc cross-review test cases; chạy trên build merge/freeze.** Local code chưa thay điều kiện entry của plan: PR/spec đã merge, CI xanh, test case reviewed và môi trường đúng. Chưa chạy final frozen full-stack test.
7. **Consolidate kết quả/defect với Lộc:** chuyển IDs, actual result, failures/known limitations sang report chung theo ownership. Các mã local audit đã sửa chưa tự trở thành Jira Bug, và chưa có Jira link cho review/triage. Không chỉnh thay shared checklist/BUG_REPORT của Lộc.
8. **Kiểm tra CI và portability:** lint/test local đã pass, và toàn bộ suite pass trên cả Python 3.11.18 và 3.12.16 ở Windows. Chưa có CI receipt cho PR, Linux/container hoặc runtime deployment của nhóm. Cần kiểm thử với cấu hình/dependency versions thực tế của môi trường triển khai.

## SCRUM-88, các review và phần nộp còn thiếu

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

- **SCRUM-88 (deferred):** This work is deferred by the user. Local unpublished material is excluded from these PRs; genuine member declarations and confirmations remain a separate future task. No declaration or signature is invented.
- **Review Tuấn được phân công:** SCRUM-70 (spec Khoa), SCRUM-77 (fact-check), SCRUM-85 (test report), SCRUM-87 (reflective report), SCRUM-89 (weekly report) chưa có formal review/approval được ghi nhận. Một số source/report có trên feature branch remote; việc đọc để tích hợp không thay review được nhóm ghi nhận.
- **Reflection cá nhân:** đoạn phản ánh kinh nghiệm/cống hiến của Tuấn cần chính Tuấn xác nhận; không viết như một lời chứng đã được cá nhân đồng ý.
- **Git/CI/review:** thay đổi hiện local, chưa commit/push, chưa có PR vào `pa5`, CI hoặc approval/merge. Khi chuẩn bị PR cần dùng branch theo quy ước ticket và đối chiếu dependency branch/current `pa5`; không merge tất cả remote branches một cách tự động.
- **Jira:** trạng thái/acceptance/assignee/deadline hiện tại chưa được truy vấn trực tiếp. Không có Jira transition/Done hoặc bình luận thay nhóm trong phiên này.
- **Submission:** chưa build PDF bằng Pandoc/Mermaid/latexmk, chưa có final frozen artifact/demo/packaging. Checklist/freeze và final archive thuộc Lộc; chỉ chuẩn bị thư mục nộp sau khi các dòng checklist hoàn tất theo AGENTS.md.

## Thứ tự xử lý tiếp đề xuất

*Performed by: Trần Lê Anh Tuấn (24125107), with Codex assistance | Reviewed by: Pending | Edited by: Trần Lê Anh Tuấn (24125107), with Codex assistance*

1. Chốt contract transcript/consent/report và rubric với Khoa/Tài/Triết/Lộc; giải quyết các trường UI hiện chưa có dữ liệu.
2. Có provider/search configuration hợp lệ trong môi trường local hoặc deployment; con người duyệt semantic benchmark labels rồi chạy collector và review năm manual case. Không gửi key vào chat hoặc commit.
3. Chạy Redis 7 + worker/service process thật, sau đó nối backend/DB/SPA và kiểm thử đầy đủ quyền truy cập, retry, deletion/revocation, status và partial failure.
4. Review code/spec/cases, tạo PR/CI và thống nhất defect/known limitation; chạy lại trên frozen build.
5. Hoàn tất AI log/member confirmations, các review được giao và tài liệu/PDF/submission theo ownership của nhóm.

Không có tỷ lệ phần trăm hoàn thành được đo hợp lệ từ số test pass. Danh sách trên tách phần đã sửa có regression với phần còn thiếu để người dùng và nhóm quyết định acceptance dựa trên bằng chứng thực tế.
