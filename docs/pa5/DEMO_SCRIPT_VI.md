# Kịch bản demo PA5 (bản tiếng Việt)

*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: pending | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Jira: SCRUM-86. Trạng thái: **bản nháp, chưa tập thử**. Đây là bản để cả nhóm dùng khi demo. Bản nộp bài là bản tiếng Anh: [DEMO_SCRIPT.md](DEMO_SCRIPT.md). Khi sửa một bản, nhớ sửa cả bản kia.

Demo dài khoảng 15 phút, làm **online qua video call**, không dùng slide. Cả năm người đều nói, mỗi người ngồi ở máy của mình.

**Cách dùng**

- **Làm** = bấm gì trên màn hình. **Nói** = nói gì với thầy cô. Có thể nói theo cách của mình.
- Phần tranh luận trực tiếp ở bước 3 **nói bằng tiếng Anh**, đọc đúng câu trong bảng.
- Tên nút giữ nguyên tiếng Anh, giống trên app.
- Đọc phần 1 từ hôm trước. Mở sẵn phần 3 trong lúc demo.
- Có lỗi thì xem phần 5. Đừng ngồi sửa lỗi trước mặt thầy cô.

**Demo online chạy thế nào**

- App chạy trên laptop của Triết (**máy chủ demo**). Mọi người vào app bằng một link công khai.
- Giọng nói trong trận tranh luận đi qua LiveKit Cloud, không đi qua video call.
- Triết chia sẻ màn hình và bấm từ đầu đến cuối. Người đang nói cần chuyển trang thì nói "tiếp" để Triết bấm.
- Riêng ở bước 3, Khoa tự bấm trên máy của Khoa.

## 1. Chuẩn bị
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: pending | Edited by: Nguyễn Bảo Minh Triết (24125047)*

### Hôm trước

| # | Việc cần làm | Ai làm |
|---|---|---|
| 1 | Merge code cuối cùng vào `pa5`. Sau đó không sửa gì nữa. | Lộc |
| 2 | Gửi key của phần giọng nói, AI và tìm kiếm cho Triết bằng tin nhắn riêng. Không để lộ, không commit. | Khoa, Tuấn |
| 3 | Cài link công khai và cấu hình trên máy chủ demo (xem bên dưới). Chạy app, kiểm tra mọi service đều chạy. | Triết, Lộc |
| 4 | Chuẩn bị ba tài khoản đã xác nhận email: người học **A**, người học **B** và một **admin**. | Triết, Tài |
| 5 | Khóa hai tài khoản có sẵn (xem bên dưới). | Tài, Triết |
| 6 | Triết (A) và Khoa (B) tranh luận bằng giọng nói một trận đầy đủ, **dùng hai mạng khác nhau**. Đợi có báo cáo, mở ra kiểm tra từng phần. **Đây là báo cáo chuẩn bị sẵn** cho bước 4. | Triết, Khoa, Tuấn |
| 7 | Tranh luận thêm hai trận ngắn, để A có ít nhất ba báo cáo và mục "Your progress" có dữ liệu. | Triết, Khoa |
| 8 | Quay màn hình một lần chạy tốt, có tiếng. Đây là video dự phòng. Gửi cho Lộc một bản. | Triết |
| 9 | Tập cả buổi demo hai lần trong video call thật, có bấm giờ. | Cả nhóm |

**Link công khai.** Đăng nhập Tailscale trên máy chủ demo, rồi chạy:

```bash
tailscale funnel 5173
```

Lệnh này hiện một link dạng `https://<name>.ts.net`. Chép link lại, rồi bấm `Ctrl+C` để tạm đóng. Lần đầu, Tailscale có thể hỏi có cho phép Funnel không.

**Cấu hình.** Tạo một project LiveKit Cloud miễn phí. Trên máy chủ demo, điền các dòng này vào `.env.full.local` (Git bỏ qua file này):

```bash
FRONTEND_URL=https://<name>.ts.net
LIVEKIT_URL=wss://<project>.livekit.cloud
LIVEKIT_ADMIN_URL=https://<project>.livekit.cloud
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
STT_PROVIDER=
STT_API_KEY=
STT_MODEL=
LLM_PROVIDER=
LLM_API_KEY=
LLM_MODEL=
SEARCH_PROVIDER=
SEARCH_API_KEY=
```

File này cũng cần bốn khóa bí mật của app: `APP_JWT_SECRET`, `JWT_SECRET`, `INTERNAL_WORKER_SECRET` và `ANALYSIS_SERVICE_TOKEN`. `FRONTEND_URL` phải đúng y link, không có dấu `/` ở cuối.

**Chạy app** từ thư mục gốc. Mỗi lần đổi cấu hình phải chạy lại:

```bash
docker compose --env-file .env --env-file .env.full.local -f docker-compose.yml -f compose.pa5.yml --profile full up -d --build
docker ps -a
```

Mọi người đều vào bằng link công khai, **kể cả trên máy chủ demo**. Với cấu hình này, đăng nhập ở `http://localhost:5173` sẽ không được.

**Tài khoản có sẵn.** Server chỉ tạo một người học và một admin khi có `SEED_LEARNER_PASSWORD` và `SEED_ADMIN_PASSWORD`. Hãy để trống cả hai. Database từ bản cũ có thể vẫn còn hai tài khoản này, và mật khẩu cũ của chúng nằm trong lịch sử Git. App không có trang để tạo admin: với tài khoản admin ở dòng 4, Tài đặt `role` thành `ADMIN` trong bảng `users`. Chạy app trước, rồi khóa cả hai:

```bash
docker exec debatespeak-db psql -U debatespeak -d debatespeak -c "UPDATE users SET is_suspended = true WHERE email IN ('learner@example.com', 'admin@debatespeak.org');"
```

Sau đó chạy lại `tailscale funnel 5173` và giữ cửa sổ đó mở. Đóng cửa sổ là link ngừng chạy.

### Trước giờ demo 30 phút

- [ ] Máy chủ demo: đang sạc, không tự ngủ, có mạng. Có sẵn hotspot điện thoại.
- [ ] Máy chủ demo: Docker và link công khai đang chạy. Lộc mở được link từ nhà.
- [ ] Mọi người đã vào video call và tắt thông báo.
- [ ] **Triết, cửa sổ 1:** đã đăng nhập người học A. Báo cáo chuẩn bị sẵn mở ở một tab khác.
- [ ] **Triết, cửa sổ 2** (trình duyệt khác): đã đăng nhập admin.
- [ ] **Khoa, máy của Khoa:** đã đăng nhập người học B.
- [ ] Triết và Khoa đeo tai nghe. Micro chạy được cả trong app **và** trong call.
- [ ] Triết chia sẻ màn hình **có tiếng**. Một người trong call xác nhận chữ đủ to và nghe được tiếng.
- [ ] Video dự phòng mở sẵn và đang dừng, trên máy Triết và máy Lộc.
- [ ] Không để mật khẩu hiện trên màn hình hoặc trong khung chat của call.

### Âm thanh trong call

Thầy cô phải nghe rõ cả hai người, mỗi người một lần, không bị vọng. Trong lúc tranh luận ở bước 3:

| Người | Trong video call | Trong app |
|---|---|---|
| Triết (A) | **Bật** micro. Chia sẻ màn hình có tiếng | Bật micro |
| Khoa (B) | **Tắt** micro và **tắt** tiếng của call | Bật micro |
| Những người còn lại | **Tắt** micro | Không vào phòng |

**Vì sao?** App không phát lại giọng của chính mình. Vì vậy thầy cô nghe Khoa qua tiếng màn hình của Triết, và nghe Triết qua call.

- **Zoom:** chia sẻ cả màn hình và chọn **Share sound**.
- **Google Meet:** chia sẻ tab trình duyệt kèm âm thanh. Tập trước cách đổi sang tab báo cáo và trang admin.

## 2. Phân chia thời gian
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: pending | Edited by: Nguyễn Bảo Minh Triết (24125047)*

| Bước | Thời gian | Nội dung | Người nói | Người bấm | Chức năng |
|---|---|---|---|---|---|
| 1 | 0:00 – 1:30 | Giới thiệu | Lộc | Triết | – |
| 2 | 1:30 – 3:00 | Tài khoản và đề tài | Tài | Triết | FG-01, FG-02 |
| 3 | 3:00 – 6:30 | Tranh luận trực tiếp (tiếng Anh) | Triết và Khoa | Triết và Khoa | FG-03, FG-04, FG-05 |
| 4 | 6:30 – 9:30 | Báo cáo của AI | Tuấn | Triết | FG-06, FG-07, FG-09, FG-10 |
| 5 | 9:30 – 11:00 | Kiểm chứng thông tin | Lộc | Triết | FG-08 |
| 6 | 11:00 – 12:30 | Lịch sử, tiến bộ và admin | Tài | Triết | FG-10, FG-02, FG-03 |
| 7 | 12:30 – 14:40 | Nhóm đã làm như thế nào | Khoa, Tuấn, Lộc | Triết | – |
| 8 | 14:40 – 15:00 | Kết thúc | Triết | Triết | – |

Một người không nói sẽ canh giờ và nhắn vào nhóm chat khi mỗi bước còn một phút. Ai không nói thì tắt micro trong call.

## 3. Kịch bản
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: pending | Edited by: Nguyễn Bảo Minh Triết (24125047)*

### Bước 1. Giới thiệu – Lộc (1:30)

**Làm:** Mở trang chào mừng.

**Nói:**
> "Em chào thầy cô, tụi em là Nhóm 02. Sản phẩm của nhóm em là DebateSpeak AI.
> Nhiều người học tiếng Anh nắm được ngữ pháp, nhưng khi phải nói và phản xạ nhanh thì lại thấy khó. Họ ít có cơ hội luyện với người thật và ít khi nhận được góp ý rõ ràng.
> DebateSpeak là một trang web để hai người học tranh luận với nhau bằng giọng nói. Sau trận tranh luận, AI góp ý cho từng người, dựa trên đúng những câu mà họ đã nói.
> Sản phẩm dành cho người học tiếng Anh từ trình độ A2 đến C1, ví dụ như sinh viên đại học."

### Bước 2. Tài khoản và đề tài – Tài (1:30)

**Làm (cửa sổ 1, người học A):**
1. Mở **Account**. Chỉ vào tên, trình độ tiếng Anh và mục tiêu.
2. Về **Home**, bấm **Browse all motions**.
3. Chọn một trình độ, rồi một chủ đề. Danh sách ngắn lại.
4. Chọn "Cities should ban private cars from the centre".

**Nói:**
> "Mỗi người học có một tài khoản kèm trình độ tiếng Anh. Motion là đề tài để tranh luận. Người học có thể tìm và chọn đề tài hợp với trình độ của mình."

### Bước 3. Tranh luận trực tiếp – Triết (người học A) và Khoa (người học B) (3:30)

**Làm:**
1. Triết: chọn **Free flow** và 5 phút, rồi bấm **Create room**. Chỉ vào mã mời.
2. Khoa: tắt micro và tắt tiếng của call. Nhập mã và bấm **Take the open seat**.
3. Cả hai: chọn **I agree for this debate**, bấm **Test microphone**, nói vài từ, rồi bấm **I'm ready**.
4. Đợi đếm ngược 3 giây.
5. Triết: mở cài đặt (nút bánh răng) và chọn **Show captions**.
6. Đọc các câu trong bảng dưới. Nói chậm, từng người một. Không nói chuyện ngoài lề, vì AI sẽ chấm cả những câu đó.
7. Triết: bấm **End debate**, rồi **End for both of you**.
8. Khoa: khi trang hiện **Debate finished**, bật lại micro và tiếng của call.

**Triết nói trước khi tranh luận (tiếng Việt):**
> "Không có gì được ghi lại hoặc gửi cho AI cho đến khi cả hai người cùng đồng ý. Điều này quan trọng để bảo vệ quyền riêng tư."

**Lời tranh luận (đọc bằng tiếng Anh).** Một số lỗi là cố ý, để AI có lỗi mà tìm.

| Người nói | Câu nói |
|---|---|
| Triết (A) | "I think cities should ban private cars from the centre. Cars makes the air dirty, and many people is sick because of this. London has charged drivers to enter the city centre since 2003." |
| Khoa (B) | "I disagree. Many people live far from the centre and they need a car to go to work. If we ban cars, small shops will lose their customers." |
| Triết (A) | "But people can take the bus or the train. When there are less cars, the bus is more faster, so more people can come to the shops." |
| Khoa (B) | "Only a stupid person thinks buses are enough. Every city in Europe has already banned cars, and their shops all closed." |
| Triết (A) | "That is not an answer to my point. You talk about me, not about the buses." |

**Khoa nói sau khi tranh luận xong (tiếng Việt):**
> "Mỗi người có một luồng âm thanh riêng, nên app luôn biết ai đang nói. Chữ trên màn hình được chuyển từ giọng nói ngay trong lúc tụi em nói chuyện.
> Các lỗi tiếng Anh, câu nói thiếu lịch sự và thông tin sai vừa rồi là tụi em cố ý đưa vào, để thầy cô thấy AI xử lý ra sao."

### Bước 4. Báo cáo của AI – Tuấn (3:00)

Báo cáo mới cần thời gian để viết. Đừng đợi. Dùng báo cáo chuẩn bị sẵn.

**Làm:**
1. Ở trang **Debate finished**, chỉ cho thấy báo cáo mới đang được viết.
2. Chuyển sang tab có **báo cáo chuẩn bị sẵn**. Kiểm tra thầy cô đã thấy tab này.
3. Mở **Summary**, rồi **Language**. Mở một ghi chú và chỉ vào đúng câu người học đã nói.
4. Mở **Argument**. Chỉ vào một luận điểm và câu trả lời cho luận điểm đó.
5. Bấm **Show scores**.
6. Mở **Practice next**.

**Nói:**
> "Báo cáo mới đang được viết, nên em xin trình bày báo cáo của một trận mà nhóm em đã tranh luận trước đó.
> Phần Language chỉ ra lỗi, giải thích vì sao sai và cách sửa. Phần Argument cho biết một luận điểm đã được đối phương trả lời hay chưa.
> Mỗi ghi chú phải dùng đúng lời của người học. Nếu câu trích không có trong bản ghi thì ghi chú đó không được hiện. Nhờ vậy AI không thể trích một câu mà người học không nói.
> Có ba giám khảo AI cùng chấm và nhóm em lấy điểm ở giữa. Nếu các giám khảo chấm lệch nhau nhiều, báo cáo sẽ nói rõ."

**Đừng nói** rằng các số liệu nói (tốc độ, khoảng dừng, từ đệm) đã chạy, trừ khi báo cáo chuẩn bị sẵn có hiện số. Hiện tại phần này ghi "Not enough data".

### Bước 5. Kiểm chứng thông tin – Lộc (1:30)

**Làm:**
1. Trong cùng báo cáo đó, mở **Evidence**.
2. Chỉ vào một thông tin, kết quả và **Sources** của nó. Mở một nguồn.

**Nói:**
> "App chọn ra những thông tin trong trận tranh luận có thể kiểm chứng được, rồi tìm trên web và so sánh các nguồn. Sau đó có thêm một lượt kiểm tra thứ hai để tìm điểm sai trong câu trả lời đầu tiên.
> Nếu không đủ bằng chứng, app sẽ nói thẳng là không đủ, chứ không đoán."

### Bước 6. Lịch sử, tiến bộ và admin – Tài (1:30)

**Làm:**
1. Cửa sổ 1: mở **Debate history**. Chỉ vào danh sách và **Your progress**.
2. Bấm **Read transcript** ở một trận. Chỉ vào các nút tải về.
3. Cửa sổ 2 (admin): mở **Manage motions**, rồi **Reports**.

**Nói:**
> "Người học có thể xem lại các trận cũ và biết lỗi nào hay lặp lại. Họ cũng có thể xóa tài khoản của mình.
> Admin quản lý các đề tài, đọc các báo cáo về hành vi xấu, và có thể kết thúc một trận hoặc khóa một tài khoản."

Nếu báo cáo mới từ bước 3 đã xong, mở ra vài giây, để thầy cô thấy cả hệ thống chạy thật.

### Bước 7. Nhóm đã làm như thế nào – Khoa, Tuấn, Lộc (2:10)

**Làm:** Mở sơ đồ container trong `docs/architecture/ARCHITECTURE_C4_CONTAINER.md`.

**Khoa nói (45 giây):**
> "Trang web dùng React và TypeScript. Server chính dùng Java Spring Boot với cơ sở dữ liệu PostgreSQL. LiveKit truyền giọng nói. Một worker viết bằng Python nghe từng người và chuyển giọng nói thành chữ."

**Tuấn nói (40 giây):**
> "Sau trận tranh luận, server gửi phần chữ sang dịch vụ phân tích viết bằng Python. Các công việc xếp hàng trong Redis. Mỗi phần AI làm một việc riêng: ngôn ngữ, lập luận, kiểm chứng, chấm điểm và bài luyện tập. Nếu một phần bị lỗi, những phần đã làm xong vẫn được hiện."

**Lộc nói (45 giây):**
> "Nhóm em dùng Spec Kit. Với mỗi chức năng, tụi em viết spec trước, rồi đến kế hoạch, danh sách công việc và code. Spec cũng cho tụi em những test case đầu tiên. Một số test case bị sai, nên tụi em đã kiểm tra và sửa lại. Mỗi lần thay đổi, test tự động đều chạy cho trang web, server và các worker AI."

### Bước 8. Kết thúc – Triết (0:20)

**Nói:**
> "DebateSpeak giúp người học luyện nói với người thật và thấy rõ mình cần cải thiện điều gì. Tụi em cảm ơn thầy cô đã theo dõi, và rất mong nhận được câu hỏi ạ."

## 4. Nên và không nên cho xem
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: pending | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Kiểm tra ngày 24/12. Hai dòng về người nghe và **Try the missing parts again** được cập nhật ngày 27/12 theo code, chưa thử trực tiếp. Lộc cập nhật lại sau lần merge cuối.

| Chức năng | Cho xem? | Lý do |
|---|---|---|
| Màu và chế độ sáng, tối | Chỉ khi đã merge | Nằm ở nhánh `feature/SCRUM-xx-appearance` |
| Thêm hai phút trong free flow | Chỉ khi đã merge | Chạy được trên cùng nhánh đó |
| Người nghe trực tiếp (listeners) | Chỉ khi đã merge và đã thử với LiveKit Cloud | Các lỗi đã sửa ngày 26/12. Xem N9 trong `web/API_CONTRACT.md` |
| Điểm xếp hạng (debate rating) | **Không** | Chưa có phần server |
| Tốc độ nói, khoảng dừng, từ đệm | **Không** | Báo cáo chưa có số liệu này |
| **Try the missing parts again** | Chỉ khi đã merge và đã thử | Trước đây không làm gì khi mọi phần đều lỗi. Đã sửa ngày 26/12 (N9) |

Nếu thầy cô hỏi về một trong các phần này, hãy nói thật: "Dạ phần này nhóm em chưa làm xong ạ."

## 5. Khi có sự cố
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: pending | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Đợi tối đa **20 giây**, rồi dùng phương án dự phòng.

| Sự cố | Cách xử lý | Câu nói |
|---|---|---|
| Micro không chạy | Tạo phòng mới. Triết và Khoa cùng bấm **Type instead** và gõ các câu | "Dạ app cũng có thể tranh luận bằng cách gõ chữ." |
| Không nghe tiếng người kia | Bấm **Turn on sound** nếu có. Nếu không, tiếp tục với phụ đề | "Dạ lời nói vẫn hiện trên màn hình." |
| Thầy cô không nghe được Khoa | Khoa bật micro của call. Triết tắt tiếng khi chia sẻ màn hình | "Dạ tụi em xin dùng âm thanh của call." |
| Bị vọng tiếng | Mọi người trừ Triết tắt micro của call. Khoa tắt tiếng của call | – |
| Khoa bị mất mạng | Khoa mở lại link và quay lại phòng. Nếu lâu quá, mở báo cáo chuẩn bị sẵn | "Dạ đây là báo cáo của một trận nhóm em đã làm trước." |
| Không có phụ đề | Tiếp tục tranh luận, rồi mở bản ghi chuẩn bị sẵn | "Dạ phần chuyển giọng nói đang chậm. Đây là bản ghi của một trận trước." |
| Báo cáo mới chậm hoặc thiếu phần | Ở lại báo cáo chuẩn bị sẵn | "Dạ đây là báo cáo của một trận nhóm em đã làm trước." |
| Một trang không mở được | Tải lại trang một lần | – |
| Mạng của Triết, link hoặc cả app bị ngừng | Lộc chia sẻ màn hình, mở video dự phòng, mọi người nói theo video | "Dạ đây là video quay app của nhóm em trong lúc tập." |
| Một người vắng | Triết nói thay. Nếu Khoa vắng, Lộc vào tranh luận với vai người học B | – |
| Triết vắng | App không chạy được vì nằm trên máy của Triết. Lộc mở video dự phòng và dẫn buổi demo | "Dạ đây là video quay app của nhóm em trong lúc tập." |

Luôn nói rõ khi cho xem thứ đã chuẩn bị hoặc quay sẵn. Không bao giờ cho xem báo cáo mẫu của app giả lập như thể đó là báo cáo AI thật.

### Sau khi demo

Đóng link công khai: bấm `Ctrl+C` trong cửa sổ của nó, hoặc chạy `tailscale funnel reset`.

## 6. Câu hỏi thầy cô có thể hỏi
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: pending | Edited by: Nguyễn Bảo Minh Triết (24125047)*

| Câu hỏi | Trả lời ngắn | Ai trả lời |
|---|---|---|
| Làm sao để AI không bịa ra lỗi? | Mỗi ghi chú phải trích đúng lời trong bản ghi. Không khớp thì ghi chú bị bỏ. AI vẫn có thể nhận xét sai, nên người học luôn thấy câu gốc để tự kiểm tra. | Tuấn |
| Làm sao biết ai đang nói? | Mỗi người có một luồng âm thanh riêng. | Khoa |
| Nếu hai người không đồng ý cho xử lý giọng nói? | Trận tranh luận không bắt đầu. | Triết |
| Kiểm chứng thông tin có luôn đúng không? | Không. App hiện nguồn để người học tự kiểm tra, và có thể nói là không đủ bằng chứng. | Lộc |
| Dữ liệu ở đâu, có xóa được không? | Trong cơ sở dữ liệu PostgreSQL của nhóm. Người học có thể xóa tài khoản của mình. | Tài |
| Vì sao đổi server từ Python sang Java? | Tài quen Spring Boot hơn nên làm nhanh hơn. Các worker AI vẫn dùng Python. | Tài |
| Nhóm dùng công cụ AI như thế nào? | Dùng cho code, test và tài liệu. Tụi em kiểm tra kết quả và ghi lại trong báo cáo sử dụng AI. | Mỗi người nói phần của mình |

## 7. Ghi lại các lần tập
*Performed by: all members | Reviewed by: pending | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Ghi vào [phần 7 của bản tiếng Anh](DEMO_SCRIPT.md#7-practice-record) để chỉ có một chỗ ghi.
