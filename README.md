# Sổ việc

Sổ ghi việc phát sinh hằng ngày cho người quản lý cơ điện. Chỉ một người dùng, mở trên iPhone.

- Gõ một câu như khi ghi sổ, ví dụ “Thay đèn kho thành phẩm mai gấp, quản đốc giao”. App tự nhận ra hạn, mức gấp, người giao, khu vực và loại việc.
- Màn hình đầu cho thấy việc nên làm trước, việc trễ hạn và việc đang chờ người khác.
- Báo cáo tuần và tháng có biểu đồ, có đoạn tóm tắt tự viết, và có thể sao chép thành chữ để dán vào Zalo, WeChat hoặc Word.
- Dữ liệu nằm trong Google Sheet “Sổ việc” của bạn, trang **Viec**. Mở app phải nhập PIN 6 số.

## Cách chạy

| Phần | Nằm ở đâu |
|---|---|
| Giao diện | GitHub Pages: `https://luongquangdao8386-ops.github.io/SoViec/` |
| Máy chủ | Apps Script gắn với Google Sheet “Sổ việc” (file `apps-script/Code.gs`) |
| Dữ liệu | Google Sheet “Sổ việc”, trang `Viec` |

Mỗi thay đổi được lưu ngay trên máy rồi gửi lên Sheet. Nếu đang mất mạng, app giữ lại và tự gửi khi có mạng.

## Cài đặt lần đầu

1. Mở Google Sheet “Sổ việc” → **Tiện ích mở rộng → Apps Script** (Extensions → Apps Script).
2. Xoá hết nội dung trong `Code.gs`, dán toàn bộ file [`apps-script/Code.gs`](apps-script/Code.gs) vào, rồi bấm **Lưu**.
3. Ở thanh trên cùng, chọn hàm **setup** → bấm **Chạy** → cấp quyền. Nếu Google báo “ứng dụng chưa được xác minh”, bấm **Nâng cao → Đi tới Sổ việc → Cho phép**.
4. Bấm nút **Triển khai → Bài triển khai mới** (Deploy → New deployment), chọn loại **Ứng dụng web** (Web app):
   - Thực thi với tư cách (Execute as): **Tôi** (Me)
   - Người có quyền truy cập (Who has access): **Bất kỳ ai** (Anyone)

   Bấm **Triển khai** và sao chép link có đuôi `/exec`.
5. Mở link GitHub Pages trên iPhone bằng Safari, dán link `/exec`, rồi tạo PIN 6 số.
6. Bấm nút **Chia sẻ → Thêm vào MH chính** để có biểu tượng Sổ việc như một app.

Khi sửa `Code.gs` về sau: **Triển khai → Quản lý bài triển khai** (Manage deployments) → biểu tượng bút chì → Phiên bản: **Phiên bản mới** (New version) → **Triển khai**. Làm như vậy thì link `/exec` giữ nguyên.

## Quên PIN

Mở Apps Script, chọn hàm **resetPin** rồi bấm **Chạy**. Lần mở app sau sẽ được tạo PIN mới. Việc đã ghi vẫn giữ nguyên.

## Các file

- `index.html`, `app.css`, `app.js`: giao diện.
- `config.js`: link Apps Script. Để trống thì app hỏi link lần đầu.
- `manifest.webmanifest`, `icons/`: biểu tượng khi thêm vào màn hình chính.
- `apps-script/Code.gs`: phần chạy trên Google (PIN, đọc và ghi Sheet).
- `KE-HOACH.md`: các quyết định và kế hoạch các phiên.
