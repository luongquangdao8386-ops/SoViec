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

### Phiên 1: Bản dùng được (đã xong)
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
