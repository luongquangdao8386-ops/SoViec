# Kế hoạch Sổ việc

## Đã chốt

- **Người dùng:** chỉ một người. Dùng như sổ tay ghi việc phát sinh.
- **Thiết bị:** iPhone trước. Máy tính mở được nhưng không ưu tiên.
- **Ngôn ngữ:** tiếng Việt.
- **Màu:** than chì (#262b33) phối xanh ngọc (#2ec4b6), nhấn đỏ cho việc trễ hạn. Có giao diện tối theo máy.
- **Báo cáo:** tuần và tháng, chỉ xem trong app (có nút sao chép thành chữ). Không gửi mail, không thông báo.
- **Không liên kết** với app M&E và Checksheet.
- **Cách chạy:** GitHub Pages (giao diện) + Apps Script (máy chủ) + Google Sheet (dữ liệu), giống các app khác.
- **Bảo vệ:** PIN 6 số, lưu dạng băm có muối. Sai 5 lần thì khoá 15 phút. Máy đã nhập đúng PIN được nhớ 180 ngày.

## Dữ liệu (trang `Viec`)

| Cột | Ghi gì |
|---|---|
| Mã | mã việc do app tạo. Dòng gõ tay trong Sheet sẽ được app tự thêm mã |
| Nội dung | việc cần làm |
| Người giao | ví dụ Giám đốc, Quản đốc xưởng, Tự phát hiện |
| Khu vực / thiết bị | ví dụ Phòng máy nén, tủ điện DB-02 |
| Loại việc | Điện, Chiếu sáng, Nước, Khí nén, Điều hoà thông gió, Máy móc, Giấy tờ mua sắm, Khác |
| Hạn | yyyy-mm-dd |
| Ưu tiên | Gấp, Thường, Khi rảnh |
| Trạng thái | Mới, Đang làm, Chờ, Xong |
| Lý do chờ | Chờ vật tư, Chờ nhà thầu, Chờ duyệt, Chờ việc khác |
| Ngày bắt đầu chờ | yyyy-mm-dd |
| Ngày ghi | yyyy-mm-dd hh:mm |
| Ngày xong | yyyy-mm-dd |
| Ghi chú cập nhật | mỗi dòng một ghi chú: `yyyy-mm-dd hh:mm \| nội dung` |
| Sửa lần cuối | app tự ghi |

Có thể sửa trực tiếp trong Sheet. Lần mở app sau sẽ thấy thay đổi.

## Các phiên

### Phiên 1: Bản dùng được (đã xong, chạy thật trên iPhone từ 17/12/2026)
- Chuyển toàn bộ bản thử sang app thật: ghi việc bằng câu tự nhiên, việc nên làm trước, gợi ý, bộ lọc, tìm kiếm, ghi chú cập nhật, đánh dấu xong và hoàn tác, xoá và hoàn tác, báo cáo tuần và tháng, sao chép báo cáo.
- Apps Script: lưu vào Google Sheet, PIN 6 số, đổi PIN, khoá app, quên PIN (resetPin).
- Ghi việc lúc mất mạng: lưu trên máy, có mạng tự gửi.
- Thêm vào màn hình chính iPhone (biểu tượng riêng).
- Chưa có: ảnh đính kèm.

### Phiên 2: Ảnh và mở không cần mạng
- Chụp ảnh hiện trường, lưu vào thư mục Google Drive, Sheet giữ link ảnh.
- Mở app khi không có mạng (service worker).
- Cuối năm chuyển việc đã xong sang trang lưu trữ để app luôn nhẹ.

### Phiên 3: Dùng thử 1–2 tuần rồi chỉnh
- Sửa theo góp ý khi dùng thật: từ khoá nhận loại việc, người giao hay gặp, cách báo cáo.
- Xuất Excel báo cáo tháng nếu cần.

## Ghi chú kỹ thuật (cho phiên sau đọc trước khi sửa)

**Người dùng:** trả lời bằng tiếng Việt, gọi là “bạn”. Hướng dẫn thao tác Google/GitHub từng bước, ghi kèm tên menu tiếng Anh trong ngoặc. Chạy thử trên khung iPhone trước khi đẩy lên `main`.

**Gọi Apps Script:** `fetch` POST tới link `/exec`, `Content-Type: text/plain`, thân là JSON `{action, token, ...}`.
- Không cần token: `status` (trả `hasPin`), `setPin`, `login` (trả `token`).
- Cần token: `list`, `save` (`task`), `delete` (`id`), `changePin` (`old`, `pin`), `logout`.
- Trả về `{ok, error}`. `auth:true` là token hết hạn → app hiện màn hình PIN. `bad:true` là dữ liệu sai → app bỏ thay đổi đó. Lỗi khác là lỗi tạm thời → app giữ lại, gửi sau.

**Bên app (`app.js`):**
- localStorage: `soviec.api` (link dán trên máy), `soviec.token`, `soviec.cache` (danh sách việc), `soviec.outbox` (thay đổi chưa gửi), `soviec.lastSync`.
- Mỗi thay đổi: sửa `tasks` → `change({op:'save',task})` hoặc `{op:'del',id}` → lưu máy → gửi. Hàng đợi chỉ giữ thay đổi mới nhất của mỗi việc.
- Đồng bộ: gửi hết hàng đợi rồi `list`; dữ liệu Sheet được lấy làm gốc, sau đó áp lại các thay đổi còn trong hàng đợi.
- `config.js` đang để trống `apiUrl`; link /exec được dán trên iPhone (nằm trong `soviec.api`).

**Sheet:** cột theo `COLS` trong `Code.gs`. Sheet đã có dữ liệu thật: **chỉ thêm cột mới vào cuối**, không đổi thứ tự cột cũ. `setup()` chỉ ghi tiêu đề khi dòng 1 trống, nên cột mới cần thêm tiêu đề riêng.

**Khi sửa:**
- `app.js`/`app.css`: tăng số `?v=` trong `index.html` (GitHub Pages giữ bản cũ khoảng 10 phút).
- `Code.gs`: người dùng dán lại code, rồi **Quản lý bài triển khai → bút chì → Phiên bản mới**, để link /exec giữ nguyên. Nếu cần quyền mới (ví dụ Google Drive cho ảnh), người dùng phải chạy một hàm trong trình sửa một lần để cấp quyền.

**Chạy thử (không cần Google):**
- `node tests/gas-unit.js`: kiểm tra `Code.gs` trên Sheet giả lập.
- `node tests/e2e.js`: chạy cả app trên khung iPhone 13 (Playwright), nối với `Code.gs` giả lập; ảnh chụp ở `tests/shots/`.

**Gợi ý cho Phiên 2:**
- Ảnh: thu nhỏ trên máy (cạnh dài 900px, JPEG 0.72, hàm dưới đây lấy từ bản thử) → gửi base64 lên Apps Script → lưu vào thư mục Drive “Sổ việc – Ảnh” → thêm cột “Ảnh” ở cuối Sheet giữ link.
  ```js
  function shrink(file){
   return new Promise((ok,no)=>{
    const u=URL.createObjectURL(file),im=new Image();
    im.onload=()=>{const k=Math.min(1,900/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',.72))};
    im.onerror=()=>{URL.revokeObjectURL(u);no()};im.src=u;
   });
  }
  ```
- Mở không cần mạng: service worker chỉ lưu các file của app; không lưu lời gọi Apps Script.
- Lưu trữ năm: chuyển việc đã xong của năm cũ sang trang `LuuTru_<năm>`; báo cáo năm cũ vẫn đọc được.

