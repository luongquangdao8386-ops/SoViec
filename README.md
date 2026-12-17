# Sổ việc

Sổ ghi việc phát sinh hằng ngày cho người quản lý cơ điện. Chỉ một người dùng, mở trên iPhone. Song ngữ Việt – Trung (工作记录本，越中双语).

- Gõ một câu như khi ghi sổ, ví dụ “Thay đèn kho thành phẩm mai gấp, quản đốc giao”. App tự nhận ra hạn, mức gấp, người giao, khu vực và loại việc.
- Màn hình đầu cho thấy việc nên làm trước, việc trễ hạn và việc đang chờ người khác.
- Dạy app cách bạn hay ghi bằng **Từ khoá riêng** (ví dụ “lò hơi” → Khu vực: Khu lò hơi). Danh sách nằm trong trang **TuKhoa** của Sheet.
- Báo cáo tuần và tháng có biểu đồ, có đoạn tóm tắt tự viết, và có thể sao chép thành chữ để dán vào Zalo, WeChat hoặc Word, hoặc **xuất ra file Excel**.
- Chụp ảnh hiện trường cho mỗi việc. Ảnh được thu nhỏ trên máy, lưu vào thư mục Google Drive **Sổ việc – Ảnh**, cột **Ảnh** trong Sheet giữ link.
- Mở được app khi không có mạng. Việc và ảnh ghi lúc mất mạng được giữ trên máy, có mạng tự gửi.
- Cuối năm chuyển việc đã xong sang trang **LuuTru_<năm>** để app luôn nhẹ. Báo cáo năm cũ vẫn xem được.
- Dữ liệu nằm trong Google Sheet “Sổ việc” của bạn, trang **Viec**. Mở app phải nhập PIN 6 số.

## Cách chạy

| Phần | Nằm ở đâu |
|---|---|
| Giao diện | GitHub Pages: `https://luongquangdao8386-ops.github.io/SoViec/` |
| Máy chủ | Apps Script gắn với Google Sheet “Sổ việc” (file `apps-script/Code.gs`) |
| Dữ liệu | Google Sheet “Sổ việc”, trang `Viec` (việc đã lưu trữ: `LuuTru_<năm>`, từ khoá riêng: `TuKhoa`, bản dịch tiếng Trung: `DichTrung`) |
| Ảnh | Google Drive, thư mục `Sổ việc – Ảnh` |

Mỗi thay đổi được lưu ngay trên máy rồi gửi lên Sheet. Nếu đang mất mạng, app giữ lại và tự gửi khi có mạng.

## Cài đặt lần đầu

1. Mở Google Sheet “Sổ việc” → **Tiện ích mở rộng → Apps Script** (Extensions → Apps Script).
2. Xoá hết nội dung trong `Code.gs`, dán toàn bộ code từ link <https://raw.githubusercontent.com/luongquangdao8386-ops/SoViec/main/apps-script/Code.gs> (mở link → Ctrl+A, Ctrl+C), rồi bấm **Lưu**.
3. Ở thanh trên cùng, chọn hàm **setup** → bấm **Chạy** → cấp quyền. Nếu Google báo “ứng dụng chưa được xác minh”, bấm **Nâng cao → Đi tới Sổ việc → Cho phép**.
4. Bấm nút **Triển khai → Bài triển khai mới** (Deploy → New deployment), chọn loại **Ứng dụng web** (Web app):
   - Thực thi với tư cách (Execute as): **Tôi** (Me)
   - Người có quyền truy cập (Who has access): **Bất kỳ ai** (Anyone)

   Bấm **Triển khai** và sao chép link có đuôi `/exec`.
5. Mở link GitHub Pages trên iPhone bằng Safari, dán link `/exec`, rồi tạo PIN 6 số.
6. Bấm nút **Chia sẻ → Thêm vào MH chính** để có biểu tượng Sổ việc như một app.

Khi sửa `Code.gs` về sau: **Triển khai → Quản lý bài triển khai** (Manage deployments) → biểu tượng bút chì → Phiên bản: **Phiên bản mới** (New version) → **Triển khai**. Làm như vậy thì link `/exec` giữ nguyên.

## Cập nhật lên bản 5.1 (dịch nội dung việc sang tiếng Trung)

Bản 5.1 dịch cả **nội dung việc, người giao, khu vực, ghi chú** sang tiếng Trung bằng Google Dịch. Lần này **phải dán lại Apps Script**:

1. Mở Google Sheet “Sổ việc” → **Tiện ích mở rộng → Apps Script** (Extensions → Apps Script).
2. Mở link <https://raw.githubusercontent.com/luongquangdao8386-ops/SoViec/main/apps-script/Code.gs> → Ctrl+A, Ctrl+C. Trong `Code.gs` xoá hết, dán vào, bấm **Lưu** (biểu tượng đĩa).
3. Ở thanh trên cùng chọn hàm **thuDich** → **Chạy** (Run). Nếu Google hỏi quyền: **Xem xét quyền → chọn tài khoản → Nâng cao → Đi tới Sổ việc → Cho phép**. Ở **Nhật ký thực thi** (Execution log) thấy một dòng chữ Trung là được.
4. **Triển khai → Quản lý bài triển khai** (Deploy → Manage deployments) → biểu tượng bút chì → Phiên bản: **Phiên bản mới** (New version) → **Triển khai** (Deploy). Link `/exec` giữ nguyên.
5. Chờ khoảng 10 phút, đóng hẳn app trên iPhone rồi mở lại. **Cài đặt** thấy “Sổ việc 5.1” là xong. Lần mở đầu app dịch các việc đang có (vài giây), xong thì bản dịch hiện dưới mỗi việc.

Bản dịch nằm ở trang mới **DichTrung** trong Sheet (cột Tiếng Việt · 中文). Google dịch sai từ chuyên ngành thì sửa thẳng cột 中文, lần mở app sau sẽ thấy. Trang **Viec** không đổi.

## Cập nhật lên Phiên 5 (song ngữ Việt – Trung)

Phiên 5 chỉ sửa giao diện (GitHub Pages), **không phải dán lại Apps Script**.

1. Chờ khoảng 10 phút sau khi bản mới được đẩy lên.
2. Trên iPhone: đóng hẳn app Sổ việc rồi mở lại (chưa thấy thì đóng, mở thêm một lần).
3. Trong **Cài đặt** thấy “Sổ việc 5.0” là xong.

Có gì mới:
- **Cài đặt → Ngôn ngữ · 语言**: **Song ngữ 双语** (mặc định), **Tiếng Việt**, **中文**. Màn hình nhập PIN cũng có nút đổi.
- Song ngữ áp cho mọi chữ của app, báo cáo trên màn hình, chữ **Sao chép** (dán Zalo/WeChat) và file **Excel** (tên trang, tiêu đề cột, loại việc, tình hình…).
- Google Sheet vẫn ghi tiếng Việt như cũ. (Bản 5.1 dịch thêm nội dung việc, xem mục trên.)
- Gõ hoặc nói câu ghi việc vẫn dùng tiếng Việt để app tự nhận ra hạn, người giao, khu vực.

## Cập nhật lên Phiên 4

Phiên 4 chỉ sửa giao diện (GitHub Pages), **không phải dán lại Apps Script**, không cần quyền mới.

1. Chờ khoảng 10 phút sau khi bản mới được đẩy lên.
2. Trên iPhone: đóng hẳn app Sổ việc (vuốt lên trong màn hình đa nhiệm) rồi mở lại. Nếu vẫn thấy bản cũ thì đóng và mở lại thêm một lần.
3. Trong **Cài đặt** thấy “Sổ việc 4.2” là xong.

Có gì mới:
- “Chị Hoa kho báo …”, “QA yêu cầu …”, “theo yêu cầu của phòng QA …”: người giao là bộ phận (Phòng Kho, Phòng QA).
- “Thay ổ cắm phòng QA” (không có chữ giao/báo/nhờ): Phòng QA là khu vực, không phải người giao.
- “tủ DB-03”, “tủ điện MSB1”: khu vực là tủ đó.
- Người giao hay gặp: **Phó giám đốc Tuấn** (gõ “pgđ”, “sếp Tuấn”, “anh Tuấn”), **Trưởng ca**, **Phòng QA**. Khu vực hay gặp: **Xưởng ép** (cả khi chỉ gõ “máy ép”), **Kho bao bì**, **Trạm khí nén** (cả “trạm khí”, “máy nén khí”). Các tên này có sẵn thành nút chọn nhanh trong **Sửa chi tiết**.
- Phần đầu màn hình Việc gọn hơn (tiêu đề một dòng, ô “Nên làm trước” nhỏ lại) để thấy được nhiều việc hơn.
- Bấm ô tròn để đánh dấu xong thì app **hỏi lại** trước (bấm nhầm thì chọn **Chưa** hoặc chạm ra ngoài). Bấm ô tròn của việc đã xong thì hỏi có chuyển về chưa làm không.
- Sửa việc đã xong: vào bộ lọc **Đã xong**, chạm vào nội dung việc để mở chi tiết. Sửa nội dung, **Ngày xong**… rồi bấm **Lưu**, hoặc bấm **Chuyển về chưa làm**.
- Nếu trước đây bạn đã thêm từ khoá riêng “anh Tuấn → Phó giám đốc” thì từ khoá riêng vẫn được ưu tiên: sửa thành “Phó giám đốc Tuấn” hoặc xoá đi.

## Cập nhật lên Phiên 3

1. Mở Google Sheet “Sổ việc” → **Tiện ích mở rộng → Apps Script** (Extensions → Apps Script).
2. Mở link code mới: <https://raw.githubusercontent.com/luongquangdao8386-ops/SoViec/main/apps-script/Code.gs> → **Ctrl+A** rồi **Ctrl+C** (máy Mac: **⌘+A**, **⌘+C**). Quay lại Apps Script, bấm vào trong `Code.gs`, **Ctrl+A** rồi **Ctrl+V** để thay toàn bộ. Bấm **Lưu** (biểu tượng đĩa mềm).
3. **Triển khai → Quản lý bài triển khai** (Deploy → Manage deployments) → chọn bài triển khai đang dùng → biểu tượng **bút chì** (Edit) → ô Phiên bản (Version) chọn **Phiên bản mới** (New version) → **Triển khai** (Deploy). Link `/exec` giữ nguyên.
4. Trên iPhone: đóng hẳn app Sổ việc rồi mở lại. Trong **Cài đặt** thấy “Sổ việc 3.0” và mục **Từ khoá riêng** là xong.

Phiên 3 không cần quyền mới, không phải chạy `setup`. Trang `TuKhoa` được tạo khi bạn thêm từ khoá đầu tiên. Các trang và cột cũ giữ nguyên.
Nếu iPhone lên bản 3.0 trước khi làm bước 2–3: việc vẫn gửi lên Sheet bình thường, riêng từ khoá được giữ trên máy và dòng đồng bộ báo “Không rõ yêu cầu: saveWords”. Làm xong bước 2–3 thì từ khoá tự gửi lên.

## Từ khoá riêng

**Cài đặt → Từ khoá riêng**: ghi chữ hay xuất hiện trong câu, chọn điền vào **Loại việc**, **Người giao** hoặc **Khu vực**, rồi bấm **Thêm từ khoá**. Ví dụ:
- “lò hơi” → Khu vực: Khu lò hơi
- “anh Long” → Người giao: Trưởng ca
- “PCCC” → Loại việc: Khác

Từ khoá riêng được ưu tiên hơn cách app tự đoán. Ghi từ khoá không dấu thì câu có dấu hay không dấu đều khớp. Muốn sửa nhiều cùng lúc: mở trang **TuKhoa** trong Sheet (3 cột: Từ khoá · Áp vào · Ghi thành), lần mở app sau sẽ thấy.

## Xuất Excel

Màn hình **Báo cáo** → chọn tuần hoặc tháng → **Xuất Excel**. Trên iPhone hiện bảng Chia sẻ: **Lưu vào Tệp** (Save to Files), gửi qua Zalo, Mail… File có 3 trang: **Tóm tắt** (số liệu, theo loại việc, theo người giao), **Việc đã xong**, **Việc còn tồn** (có hạn, tình hình trễ, ghi chú). File được tạo ngay trên máy nên không cần mạng. Ở chế độ Song ngữ, tên trang và tiêu đề cột có cả tiếng Trung (ví dụ “Tóm tắt 摘要”).

## Cập nhật lên Phiên 2

1. Mở Google Sheet “Sổ việc” → **Tiện ích mở rộng → Apps Script** (Extensions → Apps Script).
2. Mở link code mới: <https://raw.githubusercontent.com/luongquangdao8386-ops/SoViec/main/apps-script/Code.gs> → **Ctrl+A** rồi **Ctrl+C** (máy Mac: **⌘+A**, **⌘+C**) để chép hết. Quay lại Apps Script, bấm vào trong `Code.gs`, **Ctrl+A** rồi **Ctrl+V** để thay toàn bộ. Bấm **Lưu** (biểu tượng đĩa mềm).
3. Ở thanh trên cùng, chọn hàm **setup** → bấm **Chạy** (Run). Google hỏi quyền mới (**Google Drive**, để lưu ảnh): **Xem xét quyền** (Review permissions) → chọn tài khoản → **Nâng cao** (Advanced) → **Đi tới Sổ việc** (Go to …) → **Cho phép** (Allow).
   Hàm này chỉ thêm cột **Ảnh** vào sau cột cuối cùng của trang `Viec` và tạo thư mục Drive **Sổ việc – Ảnh**. Dữ liệu và thứ tự các cột cũ giữ nguyên.
4. **Triển khai → Quản lý bài triển khai** (Deploy → Manage deployments) → chọn bài triển khai đang dùng → biểu tượng **bút chì** (Edit) → ô Phiên bản (Version) chọn **Phiên bản mới** (New version) → **Triển khai** (Deploy). Link `/exec` giữ nguyên, không cần dán lại trên iPhone.
5. Trên iPhone: đóng hẳn app Sổ việc (vuốt lên trong màn hình đa nhiệm) rồi mở lại. Trong **Cài đặt** thấy “Sổ việc 2.0” là xong.

Nếu iPhone mở app trước khi làm bước 3–4: ảnh vẫn được giữ trên máy, dòng đồng bộ báo “Không rõ yêu cầu: addPhoto”. Làm xong bước 3–4 thì ảnh tự gửi lên.

## Ảnh hiện trường

- Mở một việc → **Chụp ảnh** (chọn chụp mới hoặc lấy trong Thư viện). Lúc ghi việc mới cũng thêm ảnh được. Mỗi việc tối đa 12 ảnh.
- Chạm vào ảnh để xem to, vuốt sang để xem ảnh khác. **Xoá ảnh** (bấm 2 lần) chuyển file vào Thùng rác của Drive (khôi phục được trong 30 ngày).
- Xoá cả việc thì ảnh vẫn nằm trong thư mục Drive (tên file có nội dung và mã việc).
- Ảnh chỉ mở được trong app sau khi nhập PIN (không chia sẻ công khai). Mở link trong Sheet thì cần đăng nhập Google của bạn.

## Mở khi không có mạng

Sau lần mở đầu tiên có mạng, app lưu sẵn giao diện trên máy. Mất mạng vẫn mở được, xem và ghi việc, chụp ảnh. Có mạng lại thì tự gửi. Ảnh của việc cũ chỉ xem được khi mất mạng nếu đã từng mở trên máy đó.

## Lưu trữ cuối năm

**Cài đặt → Lưu trữ cuối năm** (từ tháng 12, hoặc bấm gợi ý hiện ở màn hình đầu từ ngày 1/1): bấm 2 lần để chuyển việc đã xong sang trang `LuuTru_<năm xong>`. Việc chưa xong giữ nguyên trong `Viec`. Chuyển cả mọi cột (kể cả cột Ảnh và cột bạn tự thêm). Báo cáo các kỳ cũ app tự đọc lại từ trang lưu trữ.
Muốn đưa một việc về lại: cắt dòng đó trong `LuuTru_<năm>` và dán vào cuối trang `Viec`. Trong trình sửa Apps Script cũng có hàm **luuTruNamCu** để chuyển việc xong của các năm trước.

## Quên PIN

Mở Apps Script, chọn hàm **resetPin** rồi bấm **Chạy**. Lần mở app sau sẽ được tạo PIN mới. Việc đã ghi vẫn giữ nguyên.

## Các file

- `index.html`, `app.css`, `app.js`: giao diện.
- `config.js`: link Apps Script. Để trống thì app hỏi link lần đầu.
- `manifest.webmanifest`, `icons/`: biểu tượng khi thêm vào màn hình chính.
- `sw.js`: giữ giao diện trên máy để mở khi không có mạng.
- `apps-script/Code.gs`: phần chạy trên Google (PIN, đọc và ghi Sheet, ảnh trên Drive, lưu trữ năm, từ khoá riêng).
- `tests/`: chạy thử không cần Google (`node tests/gas-unit.js`, `node tests/e2e.js`).
- `KE-HOACH.md`: các quyết định và kế hoạch các phiên.
