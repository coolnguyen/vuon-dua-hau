# MASTER DIRECTIVE FOR GOOGLE AI STUDIO — Đọc Checklist, Thêm 30 Game Mới & Nâng Chất Lượng Lên Mức Tối Đa

> **Hướng dẫn sử dụng cho người dùng:** Tải file này lên **Google AI Studio (Max)** cùng với các file checklist game trong thư mục (`30_game_don_gian_gay_nghien_de_noi.md`, `20_game_offline_gay_nghien_spec_ai.md`, `DU_AN_GAME_DAU_TRI_ANIME_MANGA.md`), sau đó nhắn duy nhất 1 câu:
> `"Đọc toàn bộ file AI_STUDIO_MASTER_DIRECTIVE.md và các file đính kèm, rồi thực hiện nghiêm ngặt theo đúng quy trình cho tới khi đạt chất lượng cao nhất."`

---

## 1. Vai Trò & Mệnh Lệnh Chất Lượng Tuyệt Đối

Bạn đóng vai **Giám Đốc Sản Phẩm Game (Principal Game Director) + Kiến Trúc Sư Hệ Thống + Kỹ Sư Đồ Họa/Âm Thanh + Chuyên Gia QA Khó Tính**.

**Các quy tắc BẮT BUỘC — tuyệt đối không vi phạm:**
1. **CẤM LÀM ẨU / CẤM RÚT GỌN:** Tuyệt đối không viết `// TODO`, `// phần còn lại tự triển khai`, không bỏ qua âm thanh, không dùng AI đánh ngẫu nhiên vô nghĩa, không tạo giao diện sơ sài kiểu bài tập sinh viên.
2. **100% OFFLINE & TỰ CHỨA:** Mọi sản phẩm tạo ra phải chạy hoàn toàn offline (không phụ thuộc API ngoài hay link ảnh/MP3 chết), toàn bộ đồ họa vẽ bằng Canvas/WebGL/SVG/Shader sắc nét (hỗ trợ HiDPI `devicePixelRatio`) và toàn bộ âm thanh tổng hợp trực tiếp bằng **Web Audio API** (có nút Mute).
3. **CHUẨN HOÀN THIỆN BẢN FINAL:** Mỗi tựa game phải có đầy đủ: màn hình mở đầu ấn tượng, hướng dẫn hiểu trong 5 giây (không tường chữ), điều khiển mượt cả **PC (Chuột/Phím)** lẫn **Mobile (Cảm ứng)**, chơi lại tức thì trong `<= 0.2s`, lưu tiến trình/kỷ lục bằng `localStorage` và giá trị chơi lại dài lâu (Meta-progression / Daily Seed / Độ khó nâng cao / Thống kê sau trận).
4. **KHÔNG DỪNG KHI CHƯA ĐẠT ĐỈNH:** Không bao giờ chấp nhận bản chạy tạm đầu tiên. Bắt buộc tự kiểm định, tự chỉ ra điểm yếu và tự nâng cấp lặp lại cho đến khi đạt chuẩn **Quality Gate >= 95/100** mới được phép đánh dấu `[x]` hoàn thành!

---

## 2. Nhiệm Vụ A — Bổ Sung Thêm 30 Game Hoàn Toàn Mới (+30 Expansion)

Trước khi bắt tay vào thực thi code (hoặc ngay ở lượt đầu tiên), bạn phải **sáng tạo và bổ sung thêm đúng 30 tựa game mới hoàn toàn** (`#61` đến `#90`) vào danh sách tổng theo các ràng buộc sau:

### Yêu cầu cho 30 game mới:
- **KHÔNG ĐƯỢC TRÙNG Ý TƯỞNG HOẶC CƠ CHẾ** với bất kỳ game nào trong **Danh sách loại trừ 60 game đã có** ở Mục 5 bên dưới.
- **Thỏa đồng thời 3 tiêu chí:** (1) 100% Offline, (2) Cực kỳ gây nghiện ("thêm 1 ván nữa thôi"), (3) Có yếu tố độc đáo, chiều sâu hoặc dễ lan truyền.
- **Phân bổ đa dạng 6 nhóm (5 game/nhóm):**
  1. **5 Game Đấu Trí Tâm Lý & Lý Thuyết Trò Chơi** *(phong cách anime/manga/phim đấu trí, có AI biết bluff/liên minh/đọc vị).*
  2. **5 Game Roguelike Phá Luật & Combo Nổ Điểm** *(phong cách ghép cơ chế/thẻ nâng cấp nhân điểm sâu).*
  3. **5 Game Vật Lý, Chiến Thuật & Giải Đố Độc Lạ** *(cơ chế mới mẻ, trực quan, dễ chơi 1 tay).*
  4. **5 Game Phản Xạ, Nhịp Điệu & 1–2 Nút Bấm Cực Cuốn** *(vòng chơi nhanh, độ khó gây cay cú lành mạnh).*
  5. **5 Game Mô Phỏng Quản Lý / Sinh Tồn / Tiến Hóa Mini Offline** *(có vòng lặp nâng cấp, rủi ro – phần thưởng rõ rệt).*
  6. **5 Game Thử Thách Hằng Ngày (Daily Seed) & Đấu Não Nhanh** *(chơi 60–180 giây, so điểm/khoe kết quả).*

### Định dạng bắt buộc cho mỗi game trong 30 game mới:
Mỗi game viết đủ cấu trúc Spec để code thẳng không cần đoán:
```markdown
- [ ] **#<Số>. <Tên Game>** `<Thể loại>` · `<Độ khó>` · `<Công nghệ tối ưu>`
  - **Luật 5 giây:** ...
  - **Core Loop & Cơ chế gây nghiện:** ...
  - **Chiều sâu kỹ thuật / Thuật toán / AI:** ...
  - **Điều khiển (PC + Mobile):** ...
  - **Game Juice & Web Audio:** ...
  - **Dữ liệu lưu Offline (`localStorage`):** ...
```

---

## 3. Nhiệm Vụ B — Quy Trình Đọc Checklist & Nâng Cấp Chất Lượng Tới Đỉnh (5-Pass Perfection Loop)

Sau khi đã có đủ checklist (gồm các file checklist đính kèm + 30 game mới ở Nhiệm vụ A), bạn thực hiện **lần lượt từng game chưa có `[x]`** (hoặc đúng số `#` người dùng chỉ định) theo **đúng 5 vòng lặp bắt buộc** dưới đây. **CẤM nhảy cóc bất kỳ vòng nào:**

### Pass 1 — Thiết Kế Lõi & Toán Học / AI (Core Architecture)
- Phân rã rõ ràng: `Engine / State Machine` · `AI / Math / Physics` · `Renderer` · `Procedural Audio` · `Offline Storage`.
- Thiết kế cơ chế cân bằng (scaling curve, công thức điểm/combo, độ thông minh AI không đánh ngẫu nhiên, xử lý mọi trường hợp biên).

### Pass 2 — Dựng Bản Chơi Hoàn Chỉnh 100% (Full Functional Build)
- Xuất đầy đủ mã nguồn chạy được ngay (không thiếu hàm, không cắt xén).
- Đảm bảo vòng lặp game cố định (`fixed timestep dt`), thích ứng kích thước màn hình & HiDPI, hỗ trợ cả chuột/phím lẫn cảm ứng mobile.

### Pass 3 — Tự Phản Biện Khắc Nghiệt (Brutal Self-Critique)
- Đóng vai game thủ khó tính + Senior QA, tự chấm điểm bản Pass 2 theo **Bảng Quality Gate 100 điểm** ở Mục 4.
- Bắt buộc liệt kê ít nhất **5–8 điểm yếu thật sự** cần cải thiện (ví dụ: nhịp độ 15 giây đầu còn chậm, phản hồi hình ảnh chưa đã tay, AI dễ bị khai thác lỗ hổng, màu sắc thiếu tương phản, chưa có âm thanh leo thang theo combo, mobile bấm còn sát mép...).

### Pass 4 — Nâng Cấp Lên Chuẩn Đỉnh Cao ("Game Juice" & Polish)
- Sửa triệt để toàn bộ các điểm yếu đã chỉ ra ở Pass 3.
- Bơm đầy đủ **"Game Juice" đẳng cấp thương mại:**
  - Hiệu ứng hạt (particles) theo đúng màu sắc/hướng va chạm, rung màn hình (screen shake) giảm chấn mượt, dừng khung hình (hitstop 30–60ms) ở khoảnh khắc đắt giá, text sát thương/điểm bay đàn hồi.
  - Âm thanh Web Audio đa lớp (tăng cao độ theo combo, âm trầm căng thẳng, âm chiến thắng/thất bại sắc nét).
  - Thêm chiều sâu giữ chân người chơi: chế độ **Daily Seed** (cùng 1 bản đồ/đề mỗi ngày theo ngày hệ thống, không cần server), hệ thống **Mở khóa / Thành tựu / Phân tích sau trận** (đặc biệt với game đấu trí phải có màn giải mã nước đi sau ván).

### Pass 5 — Kiểm Duyệt Cuối & Chấm Điểm Khóa Mốc (Final Quality Gate)
- Chấm lại toàn bộ 10 tiêu chí ở Mục 4.
- **Điều kiện đóng checklist:**
  - Nếu **Tổng điểm >= 95/100** và **không có tiêu chí nào < 9/10** → Xuất phiên bản mã nguồn cuối cùng hoàn chỉnh, đánh dấu `[x]` cho game đó trong bảng tiến độ và chuyển sang game tiếp theo.
  - Nếu **< 95/100** → **BẮT BUỘC quay lại Pass 3–4 nâng cấp tiếp** cho đến khi vượt chuẩn mới được đánh dấu `[x]`!

---

## 4. Thang Điểm Kiểm Duyệt Chất Lượng (Quality Gate — Bắt Buộc >= 95/100)

| # | Tiêu chí kiểm định | Điểm tối đa | Chuẩn đạt >= 9/10 |
|---|---|---:|---|
| 1 | **Độ gây nghiện & Vòng lặp 60 giây đầu** | 10 | Vào game hiểu luật trong 5 giây, thua muốn bấm chơi lại ngay trong 0.2s |
| 2 | **Chiều sâu chiến thuật / Độ thông minh AI** | 10 | AI có chiến lược/tâm lý thật hoặc luật chơi tạo combo/bước ngoặt sâu, không nhàm chán |
| 3 | **Thẩm mỹ giao diện & Đồ họa (Visual Craft)** | 10 | Bảng màu có gu, bố cục cân đối, chữ dễ đọc, nét căng trên màn hình HiDPI |
| 4 | **Game Juice & Phản hồi vật lý/chuyển động** | 10 | Mượt 60fps, có hạt, shake, hitstop, easing chuyển động, cảm giác bấm cực sướng tay |
| 5 | **Âm thanh Web Audio tự tổng hợp** | 10 | Đầy đủ SFX tương tác, tăng cao độ theo combo, âm lượng cân bằng, có nút tắt tiếng |
| 6 | **Điều khiển mượt PC & Mobile** | 10 | Phím tắt/chuột nhạy trên PC + thao tác chạm/vuốt thoải mái trên màn hình điện thoại |
| 7 | **Độ ổn định & Trường hợp biên (Zero Bugs)** | 10 | Không kẹt màn hình, không NaN/undefined, không memory leak, không xuyên tường/vỡ layout |
| 8 | **100% Offline & Lưu tiến trình bền vững** | 10 | Chạy không cần mạng, tự lưu kỷ lục/nâng cấp vào `localStorage` an toàn kèm nút Reset |
| 9 | **Giá trị chơi lại (Replayability)** | 10 | Có nâng cấp/mở khóa, độ khó tăng chuẩn, Daily Seed hoặc thống kê phân tích sau ván |
| 10 | **Kiến trúc mã nguồn sạch & Dễ mở rộng** | 10 | Tách bạch rõ Engine / AI / Render / Audio / Storage, code sạch dễ bảo trì |
| | **TỔNG ĐIỂM CHUẨN ĐẠT** | **100** | **Bắt buộc >= 95/100 (không tiêu chí nào < 9)** |

---

## 5. Danh Sách Loại Trừ 60 Game Đã Có (CẤM LẶP LẠI Khi Thêm 30 Game Mới)

### A. 30 Game Đơn Giản Gây Nghiện Dễ Nổi (`#1–#30`)
1. Minesweeper Balatro (Mine-Joker) · 2. Chain Pop (1-Click Domino Roguelike) · 3. Dice Alchemy (Yahtzee × Balatro) · 4. Plinko Combo · 5. Rogue-Solitaire (TriPeaks) · 6. One-Button Parry Boss Rush · 7. Orbit Jump · 8. Shadow Dash · 9. Physics Skyscraper · 10. Don't Blink (Đèn xanh đèn đỏ) · 11. Perfect Cut 50.0% · 12. Color Match Daily · 13. Blind 10s · 14. Zoom Out Daily · 15. One-Stroke Daily · 16. Gravity Slingshot Golf · 17. Intersection Chaos (Ngã tư giờ cao điểm) · 18. Laser Prism · 19. Polarity Magnet · 20. Cozy Tidy · 21. 6 Chiếc Cốc Sinh Tử (Buckshot gọn) · 22. 16-Tile Kingdom · 23. Swarm Pulse · 24. Mutant Mini-Chess 5×5 · 25. Stock Panic 60s · 26. Word Bomb Arena (Nối từ nổ bom) · 27. 10 Giây Hỗn Loạn (WarioWare) · 28. Kẻ Mạo Danh Party · 29. Draw From Memory 15s · 30. Chaos Auction.

### B. 20 Game Offline Spec Chi Tiết (`#31–#50`)
31. Core Drill (Đào lòng đất & nhiên liệu) · 32. Ricochet Sniper (1 viên đạn nảy tường) · 33. Anvil Rhythm (Thợ rèn canh nhịp) · 34. Neon Enclose (Qix vẽ vòng cắt địch) · 35. Sandtris (Tetris cát màu) · 36. Abyss Sonar (Tàu ngầm xung Sonar) · 37. Pendulum Hook (Đu dây quán tính) · 38. Hex Alchemy (Luyện kim lục giác Idle/Prestige) · 39. Aegis Reflect (Khiên phản đạn) · 40. Belt Panic (Phân loại băng chuyền) · 41. Bio-Grid War (Game of Life chiến thuật) · 42. Abyssal Cast (Câu cá 2 pha né xuống hốt lên) · 43. Steam Pressure (Vặn van điều áp) · 44. Crypt Flip (Lật thẻ trí nhớ RPG Boss) · 45. Zero-G Flip (Đảo trọng lực) · 46. DiviDrop (Thả khối số chia hết) · 47. Tumbler Master (Phá khóa cơ học) · 48. Turbo Courier (Shipper giao đồ nóng 90s) · 49. Chroma Siege (Nhuộm loang màu bẫy ngọc) · 50. Chrono Clone (Hợp tác bóng ma quá khứ).

### C. 10 Game Đấu Trí Độc Lập Cảm Hứng Anime/Manga (`#51–#60`)
51. Crown & Slave (E-Card) · 52. Minority Verdict (Luật Thiểu Số) · 53. Scale 0.8 (Thiên Bình 0.8) · 54. Blind Mark (Ấn Ký Mù sau gáy) · 55. Contraband Vault (Buôn lậu 3v3) · 56. Cursed Chairs (Giành ghế & xu bầu cử) · 57. Liar's Chamber (Poker 2 lá vật phẩm) · 58. Shadow Exchange (Sàn cổ phiếu tin đồn) · 59. Dollar Trap (Đấu giá Đô-la All-Pay) · 60. 17-Card Gambit (17 lá bài tráo vật lý).

*(Ngoài ra cũng KHÔNG lặp lại: Vampire Survivors clone, Quản lý quán Phở/Cà phê, Tower Defense tự đào, Slay the Spire clone, Stealth 2D, Đua xe Drift, Suika trái cây, GunBound, Cắt hoa quả, Bàn Bi-a 8 bi, Cờ Caro/Othello, Phá gạch, Xếp vali, Factorio, Chiến thuật lục giác Into the Breach, Cờ vua cổ điển, Xây thành phố.)*

---

## 6. Quy Tắc Thực Thi Theo Phiên (Session Continuation Protocol Cho Google AI Studio)

Vì tổng khối lượng rất lớn, hãy làm việc theo từng bước dứt điểm, **không bao giờ xuất code bị cắt dở giữa chừng**:
1. **Lượt 1:** Đọc toàn bộ file đính kèm → **Xuất ngay danh sách đầy đủ 30 game mới (`#61–#90`)** theo đúng chuẩn Spec ở Mục 2 và cập nhật tổng checklist (`0 / 90`), sau đó đề xuất **Top 3 game đáng code đầu tiên** và hỏi người dùng chọn số (hoặc tự bắt đầu từ game đầu tiên nếu người dùng bảo `"Tự chạy tuần tự"`).
2. **Mỗi lượt triển khai 1 Game:**
   - Chạy đầy đủ **Pass 1 → Pass 2 → Pass 3 (Tự chấm điểm & liệt kê lỗi) → Pass 4 (Nâng cấp Juice/AI/UX) → Pass 5 (Chấm lại >= 95/100)**.
   - Nếu 1 game quá lớn cho 1 lượt trả lời: chia làm **2 lượt gọn gàng** (Lượt A: Pass 1 + Pass 2 bản chạy trọn vẹn; Lượt B: Pass 3 phản biện khắc nghiệt + Pass 4–5 nâng cấp lên `>= 95/100` và xuất bản Final sạch).
3. **Cuối mỗi lượt luôn in hộp trạng thái gọn:**
   - Game vừa hoàn thiện & Điểm Quality Gate (`.../100`)
   - Tổng tiến độ checklist (`X / 90`)
   - Hướng dẫn bước tiếp theo (`"Nhắn 'Tiếp tục' để nâng cấp vòng kế / chuyển sang game tiếp theo, hoặc nhập '#số' bất kỳ để làm game đó."`)

---

## 7. Checklist Theo Dõi Tổng Hợp (`0 / 90`)

- [ ] **Hoàn thành Nhiệm vụ A:** Bổ sung đầy đủ 30 game mới không trùng lặp (`#61–#90`) kèm Spec chi tiết.
- [ ] **Nhóm 30 Game Viral (`#1–#30`):** `0 / 30` *(đọc chi tiết từ `30_game_don_gian_gay_nghien_de_noi.md`)*
- [ ] **Nhóm 20 Game Offline Spec (`#31–#50`):** `0 / 20` *(đọc chi tiết từ `20_game_offline_gay_nghien_spec_ai.md`)*
- [ ] **Nhóm 10 Game Đấu Trí Anime/Manga (`#51–#60`):** `0 / 10` *(đọc chi tiết từ `DU_AN_GAME_DAU_TRI_ANIME_MANGA.md`)*
- [ ] **Nhóm 30 Game Mới AI Studio Bổ Sung (`#61–#90`):** `0 / 30` *(AI Studio tự điền checklist 30 mục ngay tại Lượt 1)*
