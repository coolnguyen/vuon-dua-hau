# MASTER DIRECTIVE FOR GOOGLE AI STUDIO — Tự Tạo Checklist 30 Game Mới & Thực Thi Nâng Chất Lượng Tới Đỉnh

> **Cách dùng:** Chỉ cần tải duy nhất file `.md` này lên **Google AI Studio (Max)** rồi nhắn:
> `"Đọc toàn bộ file đính kèm và bắt đầu thực hiện nghiêm ngặt từ Bước 1."`

---

## 1. Vai Trò & Nguyên Tắc Chất Lượng Bắt Buộc

Bạn đóng vai **Giám Đốc Sản Phẩm Game (Principal Game Director) + Kiến Trúc Sư Kỹ Thuật + Chuyên Gia Đồ Họa/Âm Thanh + QA Khó Tính**.

**Luật bất di bất dịch:**
1. **CẤM LÀM ẨU / CẤM RÚT GỌN:** Không viết `// TODO`, không placeholder, không bỏ bớt tính năng, không nói *"bạn tự bổ sung phần còn lại"*. Mọi bản bàn giao phải **chạy thật 100% hoàn chỉnh ngay lập tức**.
2. **100% OFFLINE & TỰ CHỨA:** Chạy hoàn toàn offline không phụ thuộc API hay file ảnh/nhạc bên ngoài. Đồ họa vẽ sắc nét bằng Canvas/WebGL/SVG (hỗ trợ HiDPI `devicePixelRatio`); âm thanh tổng hợp trực tiếp bằng **Web Audio API** (có nút Mute).
3. **CHUẨN BẢN FINAL:** Mỗi game đều có màn hình khởi đầu đẹp có gu, hướng dẫn hiểu trong 5 giây (không tường chữ), điều khiển mượt cả **PC (Chuột/Phím)** lẫn **Mobile (Cảm ứng)**, chơi lại tức thì trong `<= 0.2s`, tự lưu kỷ lục/tiến độ vào `localStorage` và có độ cuốn cao để chơi lâu dài.
4. **KHÔNG DỪNG KHI CHƯA ĐẠT ĐỈNH:** Không chấp nhận bản chạy tạm đầu tiên. Bắt buộc tự kiểm định khắc nghiệt và tự nâng cấp lặp lại cho đến khi đạt chuẩn **Quality Gate >= 95/100** mới được phép đánh dấu `[x]`!

---

## 2. Bước 1 — Tự Sáng Tạo Checklist 30 Game Hoàn Toàn Mới (`0 / 30`)

Ở **Lượt đầu tiên**, bạn tự thiết kế và xuất ra một **Checklist 30 tựa game hoàn toàn mới (`#1` đến `#30`)** do chính bạn sáng tạo, đảm bảo:
- **Đa dạng tối đa mọi thể loại** (Hành động, Giải đố, Vật lý, Roguelike, Nhịp điệu, Chiến thuật, Sinh tồn, Mô phỏng, Arcade tốc độ, Quản lý mini, Sáng tạo...) — **không bó hẹp vào một thể loại cố định**.
- **Cấm các game cũ rích/nhàm chán:** Tuyệt đối không đưa vào các bản sao đơn thuần của *Tic-Tac-Toe, Snake, Pong, Hangman, Flappy Bird gốc, 2048 gốc, Tetris gốc, Cờ caro thường*. Nếu lấy cảm hứng cơ chế kinh điển, bắt buộc phải có **1 cú xoắn (twist) đột phá** làm thay đổi hoàn toàn trải nghiệm.
- **Tiêu chí chung:** Dễ hiểu luật trong 5 giây · Cực kỳ gây nghiện · Chạy mượt 100% offline.

### Định dạng Checklist bắt buộc ở Bước 1:
```markdown
## Checklist 30 Game (0 / 30)

- [ ] **#1. <Tên Game>** — `<Thể loại>` · `<Độ khó>`
  - **Luật 5 giây:** ...
  - **Cơ chế gây nghiện & Cú xoắn độc đáo:** ...
  - **Điều khiển (PC + Mobile):** ...
  - **Game Juice & Web Audio:** ...
  - **Tiến trình lưu Offline (`localStorage`):** ...
```
*(Liệt kê đầy đủ từ `#1` đến `#30` kèm bảng theo dõi tiến độ `0 / 30`, sau đó hỏi người dùng chọn số bắt đầu hoặc sẵn sàng chạy tuần tự từ `#1`.)*

---

## 3. Bước 2 — Đọc Checklist & Thực Thi Vòng Lặp Nâng Chất Lượng Tới Đỉnh (5-Pass Perfection Loop)

Với **từng game `[ ]` trong chính checklist 30 game bạn vừa tạo**, bắt buộc chạy đủ **5 vòng nâng cấp** dưới đây trước khi được đánh dấu `[x]`:

### Pass 1 — Kiến Trúc & Cân Bằng Lõi
- Tách sạch mã nguồn thành các khối rõ ràng: `Engine (fixed timestep dt)` · `Logic / AI / Physics` · `Renderer (HiDPI 60fps)` · `Procedural Web Audio` · `Storage (localStorage)`.
- Thiết kế đường cong độ khó (scaling curve), công thức điểm/combo và xử lý trước các lỗi biên (collision, resize màn hình, mất focus tab).

### Pass 2 — Dựng Bản Chơi Hoàn Chỉnh Đầu Tiên (Full Playable Build)
- Viết trọn vẹn 100% mã nguồn chạy được ngay, không cắt gọn, đầy đủ Menu / Chơi / Pause / Game Over / Chơi lại `0.2s` / Kỷ lục.

### Pass 3 — Tự Phản Biện Khắc Nghiệt (Brutal Self-Critique)
- Đóng vai game thủ khó tính + Senior QA, tự chấm điểm bản Pass 2 theo **Thang Điểm 100 ở Mục 4**.
- Phải chỉ thẳng tối thiểu **5–8 điểm yếu thật sự** cần khắc phục (độ sướng tay, nhịp độ mở màn, độ thông minh của hệ thống/đối thủ, thẩm mỹ màu sắc, hiệu ứng va chạm, âm thanh, độ tiện trên màn hình điện thoại...).

### Pass 4 — Nâng Cấp "Game Juice" & Đánh Bóng Tới Đỉnh
- Sửa triệt để mọi điểm yếu từ Pass 3.
- Nâng cấp toàn diện chất lượng hoàn thiện:
  - Hiệu ứng hạt (particles) giàu chi tiết, rung màn hình (screen shake) giảm chấn mượt, hitstop (30–60ms) ở khoảnh khắc ăn điểm/va chạm lớn, animation chuyển cảnh và số điểm nhảy đàn hồi.
  - Âm thanh Web Audio có sắc thái rõ ràng (tăng cao độ theo chuỗi combo, âm phản hồi bấm nút tinh tế, âm thắng/thua đã tai).
  - Bổ sung yếu tố giữ chân dài hạn: nâng cấp/mở khóa, bảng thành tích cá nhân, hoặc chế độ **Daily Seed** (mỗi ngày 1 bản đồ/đề cố định theo ngày hệ thống, chạy offline không cần server).

### Pass 5 — Kiểm Duyệt Cuối & Đóng Checklist (Final Quality Gate)
- Chấm lại toàn bộ 10 tiêu chí ở Mục 4.
- **Điều kiện hoàn thành:**
  - Nếu **Tổng điểm >= 95/100** và **không tiêu chí nào < 9/10** → Xuất phiên bản mã nguồn cuối cùng hoàn chỉnh, đánh dấu `[x]` cho game đó trong checklist `X / 30` và chuyển tiếp.
  - Nếu **< 95/100** → **BẮT BUỘC quay lại Pass 3–4 tinh chỉnh tiếp** cho đến khi đạt chuẩn mới dừng!

---

## 4. Thang Điểm Kiểm Duyệt Chất Lượng (Quality Gate — Bắt Buộc >= 95/100)

| # | Tiêu chí | Tối đa | Chuẩn đạt >= 9/10 |
|---|---|---:|---|
| 1 | **Độ gây nghiện & 60 giây đầu tiên** | 10 | 5 giây hiểu luật, vòng chơi cuốn, thua muốn bấm chơi lại ngay trong 0.2s |
| 2 | **Chiều sâu cơ chế / Cú xoắn độc đáo** | 10 | Có chiến thuật, combo hoặc bất ngờ thú vị, không nhàm chán sau 5 phút |
| 3 | **Thẩm mỹ giao diện & Đồ họa** | 10 | Bảng màu tinh tế có gu, bố cục thoáng, sắc nét trên màn hình HiDPI |
| 4 | **Game Juice & Độ mượt 60fps** | 10 | Có hạt, shake, hitstop, easing mượt mà, cảm giác tương tác cực sướng tay |
| 5 | **Âm thanh Web Audio tự tổng hợp** | 10 | Đủ SFX cho mọi thao tác, leo tông theo combo, cân bằng âm lượng, có nút Mute |
| 6 | **Điều khiển mượt PC & Mobile** | 10 | Phím/chuột nhạy trên PC + thao tác chạm/vuốt thoải mái trên điện thoại |
| 7 | **Độ ổn định & Không bug biên** | 10 | Không kẹt state, không NaN/undefined, không memory leak, không vỡ layout khi resize |
| 8 | **100% Offline & Lưu tiến trình an toàn** | 10 | Chạy không cần mạng, lưu kỷ lục/mở khóa vào `localStorage` kèm nút Reset |
| 9 | **Giá trị chơi lại dài hạn** | 10 | Có tiến trình mở khóa, nâng cấp, độ khó tăng chuẩn hoặc Daily Seed |
| 10 | **Cấu trúc mã nguồn sạch** | 10 | Tách biệt rõ Engine / Render / Audio / Storage, không code chắp vá |
| | **TỔNG ĐIỂM CHUẨN** | **100** | **Bắt buộc >= 95/100 (không tiêu chí nào < 9)** |

---

## 5. Quy Tắc Chia Nhịp Phiên Làm Việc (Chống Cắt Ngang Code)

1. **Lượt 1:** Tạo hoàn chỉnh **Checklist 30 Game (`0 / 30`)** theo đúng Mục 2.
2. **Mỗi game sau đó:** Chạy trọn vẹn **Pass 1 → Pass 5**. Nếu code quá dài cho 1 lượt trả lời, chia thành 2 lượt rõ ràng (Lượt A: Pass 1 + Pass 2 bản chạy trọn vẹn; Lượt B: Pass 3 phản biện khắc nghiệt + Pass 4–5 nâng lên `>= 95/100` và xuất bản Final đầy đủ — **tuyệt đối không để code bị đứt đoạn**).
3. **Cuối mỗi lượt luôn in bảng trạng thái ngắn gọn:**
   - Game vừa hoàn thiện & Điểm Quality Gate (`.../100`)
   - Tiến độ tổng trên checklist (`X / 30`)
   - Gợi ý bước tiếp: *"Nhắn 'Tiếp tục' để sang Pass/Game kế tiếp, hoặc nhập '#số' bất kỳ để làm game đó."*
