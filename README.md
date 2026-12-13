# Vườn Dưa Hấu

Thả hai quả cùng loại chạm nhau để ghép thành quả lớn hơn. Tạo dưa hấu và ghi điểm trước khi hộp đầy.

## Chạy trong VS Code

Mở thư mục chứa `package.json`. Dùng Node.js 24 và chạy trong Terminal:

```sh
npm ci
npm run dev
```

Mở [Vườn Dưa Hấu](http://127.0.0.1:3000/) hoặc địa chỉ Vite in ra. Từ lần sau chỉ cần `npm run dev`.

## Điều khiển

- Di chuột để ngắm rồi nhấp để thả. Trên màn hình cảm ứng, kéo và nhấc tay để thả.
- Dùng ← → hoặc A/D để ngắm, Space hoặc ↓ để thả.
- C đổi với quả tiếp theo một lần mỗi lượt. S lắc hộp để gỡ kẹt.
- P hoặc Esc tạm dừng và tiếp tục. M bật tắt âm thanh. R mở xác nhận chơi lại.

Kỷ lục và tùy chọn âm thanh được lưu trên trình duyệt. Tải lại trang sẽ bắt đầu ván mới.

## Kiểm tra và phát hành

- `npm test` chạy kiểm thử Suika.
- `npm run lint` kiểm tra TypeScript.
- `npm run build` tạo thư mục `dist` để đưa lên hosting tĩnh.
- `npm run preview` chạy thử bản build trên máy.

Game dùng React, TypeScript và Canvas 2D. Ảnh và phông chữ được phục vụ cùng ứng dụng. Không cần máy chủ API hay khóa dịch vụ.
