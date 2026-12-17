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
| Ảnh | (Phiên 2) mỗi dòng một link `https://drive.google.com/file/d/<mã>/view`. Cột này nằm **sau cột cuối cùng** lúc chạy `setup`, được tìm theo tiêu đề “Ảnh” |

Có thể sửa trực tiếp trong Sheet. Lần mở app sau sẽ thấy thay đổi.
Trang `LuuTru_<năm>`: cùng tiêu đề và thứ tự cột như `Viec`, chứa việc đã xong của năm đó.
Trang `TuKhoa` (Phiên 3): 3 cột **Từ khoá · Áp vào · Ghi thành**. “Áp vào” là Loại việc / Người giao / Khu vực; với Loại việc, “Ghi thành” là tên loại (Điện, Nước…). App ghi đè cả trang mỗi lần sửa danh sách.

## Các phiên

### Phiên 1: Bản dùng được (đã xong, chạy thật trên iPhone từ 17/12/2026)
- Chuyển toàn bộ bản thử sang app thật: ghi việc bằng câu tự nhiên, việc nên làm trước, gợi ý, bộ lọc, tìm kiếm, ghi chú cập nhật, đánh dấu xong và hoàn tác, xoá và hoàn tác, báo cáo tuần và tháng, sao chép báo cáo.
- Apps Script: lưu vào Google Sheet, PIN 6 số, đổi PIN, khoá app, quên PIN (resetPin).
- Ghi việc lúc mất mạng: lưu trên máy, có mạng tự gửi.
- Thêm vào màn hình chính iPhone (biểu tượng riêng).
- Chưa có: ảnh đính kèm.

### Phiên 2: Ảnh và mở không cần mạng (đã xong 17/12/2026, bản 2.0)
- Chụp ảnh hiện trường (cả lúc ghi việc mới), thu nhỏ trên máy, lưu vào thư mục Drive “Sổ việc – Ảnh”, cột “Ảnh” giữ link. Xem to, vuốt, xoá ảnh. Tối đa 12 ảnh mỗi việc.
- Mở app khi không có mạng (`sw.js`). Ảnh chụp lúc mất mạng giữ trong IndexedDB, có mạng tự gửi.
- Lưu trữ cuối năm: nút trong Cài đặt (từ tháng 12) và gợi ý ở màn hình đầu (khi còn việc xong của năm trước). Báo cáo kỳ cũ đọc lại từ `LuuTru_<năm>`.

### Phiên 3: Nhận câu chính xác hơn, từ khoá riêng, xuất Excel (đã xong 17/12/2026, bản 3.0)
- Mẫu góp ý người dùng gửi lúc làm phiên này còn để trống (app mới chạy thật từ 17/12/2026), nên phiên này sửa những lỗi nhận câu tự tìm ra và thêm cách để người dùng tự dạy app:
  - So khớp có dấu: “đến” không còn thành Chiếu sáng, “với” không thành Nước, “lãnh đạo” không thành Điều hoà, “mùa” không thành mua sắm, “mái” không thành “mai”, “cn” (công nhân) không thành chủ nhật. Câu gõ không dấu vẫn hiểu như cũ. “hòa” và “hoà” coi như nhau.
  - Thêm từ khoá loại việc (chập, cầu dao, biến áp, máy lạnh, bồn cầu, tắc…). Loại việc xét câu đã bỏ phần khu vực trước (“chập điện kho lạnh” là Điện).
  - Hạn: thêm “20/12/2026”, “ngày 28”, “20 tháng 12”, “cuối tháng”, “cuối năm”, “tuần này”, “thứ 5 tuần sau”, “ngày mốt”, “3 hôm”.
  - Gấp / khi rảnh: thêm “làm ngay”, “xử lý ngay”, “ưu tiên”, “hoả tốc”, “không vội”, “từ từ”.
  - Người giao: “anh Hùng giao”, “chị Lan nhờ”, “phòng QA yêu cầu”, “pgđ”, “thủ kho”, “đi tuần thấy” (Tự phát hiện).
  - Khu vực: ngoài khu vực đã ghi trước đây, app đoán từ “kho …”, “xưởng …”, “phòng …”, “tủ điện …”, “nhà ăn”, “hành lang tầng 2”…
- **Từ khoá riêng** (Cài đặt; trang `TuKhoa`): người dùng tự thêm “chữ trong câu → loại việc / người giao / khu vực”, được ưu tiên hơn cách app đoán.
- **Xuất Excel** báo cáo tuần và tháng (3 trang: Tóm tắt, Việc đã xong, Việc còn tồn), tạo ngay trên máy, iPhone mở bảng Chia sẻ.
- Báo cáo trong app giữ nguyên (chưa có góp ý cụ thể).

### Phiên 4: Sửa theo góp ý dùng thật (đã xong 17/12/2026, bản 4.0)
- Góp ý sau khi Phiên 3 chạy thật trên iPhone (ngày bắt đầu dùng chưa ghi trong mẫu góp ý). Chỉ sửa `app.js`, **không sửa `Code.gs`** (không phải dán lại Apps Script).
- Câu bị nhận sai (đã thêm vào bộ câu mẫu bước 20, mã `r1`–`r6`):
  - “Thay CB tủ DB-03 xưởng 2” → Loại việc Điện. Chạy lại trên bản sạch thì 3.0 đã ra Điện; vẫn thêm vào bộ câu mẫu, và “tủ” + mã tủ (DB-03, MSB1, ATS…) giờ thành khu vực “Tủ DB-03”, nên loại việc xét phần còn lại của câu.
  - “Chị Hoa kho báo hỏng quạt” → Người giao Phòng Kho (bản 3.0 ra “Chị Hoa Kho”). Bộ phận đứng ngay trước chữ giao/báo/nhờ/yêu cầu… là người giao (`DEPT`, `DRX`): kho, QA, QC, kế toán, hành chính, nhân sự, sản xuất, kỹ thuật, kế hoạch, mua hàng. “theo yêu cầu (của) QA” cũng vậy. “báo cáo”, “báo giá”, “báo cháy”, “báo động”, “báo cho” không tính là “báo”.
  - “Sửa máy ép số 4 trước thứ 2” → Hạn thứ 2 tuần sau. Bản 3.0 trên máy thử đã ra đúng 21/12; vẫn thêm vào bộ câu mẫu, nhận thêm “thứ2” (viết liền) và “sang tuần”.
- Người giao, khu vực hay gặp (người dùng ghi đúng tên muốn hiện): hằng số `FAV` trong `app.js`.
  - Người giao: **Phó giám đốc Tuấn** (thay “Phó giám đốc”: pgđ, phó giám đốc, sếp Tuấn, anh Tuấn), **Trưởng ca** (trưởng ca, ca trưởng, trưởng kíp), **Phòng QA** (theo quy tắc bộ phận ở trên).
  - Khu vực (`AALIAS`): **Xưởng ép**, **Kho bao bì**, **Trạm khí nén** (cả “trạm khí”, “trạm máy nén”). Không thấy khu vực nào khác thì đoán theo thiết bị (`AHINT`): “máy ép” → Xưởng ép, “máy nén khí / máy sấy khí / bình chứa khí” → Trạm khí nén.
  - Hiện sẵn thành nút chọn nhanh ở Người giao / Khu vực khi ghi việc và trong Từ khoá riêng (`favs()`).
- Người giao dạng “Phòng …” (trong danh sách sẵn hoặc đã ghi trước đây) chỉ được lấy khi có chữ giao/báo/nhờ… đi kèm; không có thì là khu vực (“Thay ổ cắm phòng QA” → Khu vực Phòng QA). Bản 3.0 lấy luôn làm người giao và bỏ khu vực.
- Báo cáo, Xuất Excel, Từ khoá riêng: giữ nguyên (mẫu góp ý để trống). Không có lỗi khác được báo.
- **Bản 4.1** (góp ý thêm cùng ngày: hay chạm nhầm vào ô tròn):
  - Bấm ô tròn (hoặc nút “Đã xong” ở ô “Nên làm trước”) thì hiện hộp hỏi lại “Xác nhận đã xong việc này?” (`#cf`, `askDone`). Việc đã xong thì hỏi “Chuyển việc này về chưa làm?”. Chạm ra ngoài hoặc “Chưa” thì không đổi gì. Bấm “Đã xong” trong vòng 0,4 giây sau khi hộp hiện không được tính (chạm 2 lần liền tay).
  - Chi tiết việc đã xong: dải “Đã xong …” có nút **Chuyển về chưa làm** (lưu luôn, trạng thái Mới, xoá ngày xong), ô **Ngày xong** sửa được (không quá hôm nay). Nội dung và các mục khác sửa rồi bấm Lưu như việc chưa xong.

- **Bản 4.2** (góp ý kèm ảnh chụp iPhone: phần đầu màn hình Việc chiếm chỗ quá to): thu gọn phần đầu, thấp đi khoảng 30%. Hai nút Tìm / Cài đặt lên ngang dòng lời chào để tiêu đề nằm một dòng (chữ 22px thay 32px). Ô “Nên làm trước” gọn lại: vòng tròn 56px thay 92px (chỉ còn “0/2 xong” hoặc dấu tích), tên việc tối đa 2 dòng, dòng hạn · khu vực 1 dòng, nút nhỏ hơn. Màu giữ nguyên.

### Phiên 5: Song ngữ Việt – Trung (đã xong 17/12/2026, bản 5.0)
Yêu cầu: “App này tôi cần song ngữ việt trung. Báo cáo hay tất cả đều song ngữ.”
- **Cài đặt → Ngôn ngữ · 语言** có 3 chế độ: **Song ngữ 双语** (mặc định), **Tiếng Việt**, **中文**. Màn hình nhập PIN / dán link cũng có nút đổi ngôn ngữ. Lưu trên máy (`soviec.lang`).
- Song ngữ trên màn hình: chữ Việt trước, chữ Trung nhỏ hơn ngay sau (tiêu đề, gợi ý dài: chữ Trung xuống dòng). Chữ trong ô nhỏ (nhãn hạn, thông báo): “Việt / 中文”.
- Báo cáo: đoạn tóm tắt, số liệu, theo loại việc, theo người giao đều song ngữ. **Sao chép** (dán Zalo/WeChat): mỗi dòng tóm tắt có câu tiếng Việt rồi câu tiếng Trung, tiêu đề mục “Việt / 中文”.
- **Excel**: tên trang “Tóm tắt 摘要”, “Việc đã xong 已完成”, “Việc còn tồn 未完成”; tiêu đề cột hai dòng (Việt xuống dòng Trung); loại việc, mức gấp, tình hình “Điện / 电气”. Chế độ Tiếng Việt giữ đúng file như trước, chế độ 中文 toàn tiếng Trung.
- **Giữ nguyên tiếng Việt:** nội dung việc, người giao, khu vực, ghi chú người dùng gõ; Google Sheet (cột, loại việc, trạng thái ghi như cũ). Phần hiểu câu gõ / đọc micro vẫn là tiếng Việt (gợi ý tiếng Trung có dặn “请用越南语”).
- Lỗi do `Code.gs` trả về (tiếng Việt) được app dịch trên máy (`SRV`), nên không phải sửa `Code.gs`.
- **Bản 5.1** (góp ý kèm ảnh: “Phần này không dịch sang luôn à”, chỉ vào danh sách việc): dịch cả **nội dung việc, người giao, khu vực, ghi chú** sang tiếng Trung. `Code.gs` có thêm `translate` dùng Google Dịch (`LanguageApp`, miễn phí, không cần khoá), bản dịch lưu ở trang mới **DichTrung** (2 cột: Tiếng Việt · 中文), dịch sai thì sửa cột 中文, lần mở app sau sẽ thấy. Trang `Viec` không đổi.
  - Song ngữ: tên việc tiếng Việt, bản dịch xuống dòng ngay dưới (chữ xám nhỏ hơn); khu vực, người giao: bản dịch đứng sau. Ô “Nên làm trước” có thêm một dòng bản dịch. Chi tiết việc: dòng “中文：…” dưới ô nội dung. Tìm việc được bằng chữ Trung.
  - 中文: chỉ hiện bản dịch (việc chưa dịch xong thì tạm hiện tiếng Việt). Tiếng Việt: không hiện bản dịch, không gọi dịch.
  - Báo cáo: danh sách việc có bản dịch; chữ sao chép có dòng tiếng Trung thụt vào dưới mỗi việc; Excel ô Nội dung / Người giao / Khu vực / Ghi chú hai dòng.
  - Cần dán lại `Code.gs` (Phiên bản mới). Chưa dán thì app vẫn chạy như 5.0, chỉ không dịch nội dung.

### Phiên sau (khi có góp ý thật)
- Câu bị nhận sai: thêm vào bộ câu mẫu ở bước 20 của `tests/e2e.js` (câu → kết quả đúng), rồi sửa `RULES` / `dueOf` / `giverOf` / `areaGuess` trong `app.js`. Lỗi riêng của một người hay một nơi thì hướng dẫn người dùng thêm **Từ khoá riêng** thay vì sửa code.

## Ghi chú kỹ thuật (cho phiên sau đọc trước khi sửa)

**Người dùng:** trả lời bằng tiếng Việt, gọi là “bạn”. Hướng dẫn thao tác Google/GitHub từng bước, ghi kèm tên menu tiếng Anh trong ngoặc. Chạy thử trên khung iPhone trước khi đẩy lên `main`.

**Mỗi phiên có sửa `Code.gs` (người dùng dặn 17/12/2026, giống các app khác):** trong tin nhắn cuối phiên, gửi **link raw** của `Code.gs` để người dùng mở rồi chép hết (Ctrl+A, Ctrl+C) dán vào Apps Script:
`https://raw.githubusercontent.com/luongquangdao8386-ops/SoViec/main/apps-script/Code.gs`
(nếu chưa đẩy lên `main` thì thay `main` bằng tên nhánh đang làm). Mở thử link trước khi gửi để chắc là bản mới. Sau đó là các bước **Quản lý bài triển khai → bút chì → Phiên bản mới**.

**Gọi Apps Script:** `fetch` POST tới link `/exec`, `Content-Type: text/plain`, thân là JSON `{action, token, ...}`.
- Không cần token: `status` (trả `hasPin`), `setPin`, `login` (trả `token`).
- Cần token: `list` (trả thêm `archives`: các năm đã có trang lưu trữ; Phiên 3 thêm `words`), `save` (`task`), `delete` (`id`), `changePin` (`old`, `pin`), `logout`.
- Phiên 4 và Phiên 5 (5.0) không đổi `Code.gs`. Bản 5.1: `status` trả `version: 4`; `list` trả thêm `zh` = `[[tiếng Việt, 中文], …]` (trang `DichTrung`, tối đa 8000 dòng mới nhất); `translate` (`texts`: tối đa 30 câu, mỗi câu cắt 1000 chữ) → `{ok, zh: {câu: bản dịch}}`: câu đã có trong trang thì lấy lại, chưa có thì `LanguageApp.translate(câu, 'vi', 'zh-CN')` rồi ghi thêm dòng. Google Dịch báo lỗi giữa chừng (hết lượt) thì trả các câu đã dịch, câu còn lại để lần sau. Hàm `thuDich()` để chạy thử / cấp quyền trong trình sửa.
- Phiên 3: `saveWords` (`words`: cả danh sách `{k, f: 'cat'|'by'|'area', v}`, với `cat` thì `v` là mã loại việc) → ghi đè trang `TuKhoa`, trả lại danh sách đã làm sạch. `status` trả `version: 3`.
- Phiên 2: `addPhoto` (`id` việc, `pid` mã ảnh do app tạo, `data` data URL JPEG; gửi lại cùng `pid` trong 6 giờ không tạo trùng), `delPhoto` (`id`, `file`), `photo` (`files`: tối đa 6 mã file → `data` {mã: data URL}; chỉ đọc file trong thư mục ảnh), `archive` (`year`: chuyển việc xong có năm xong ≤ `year`), `listArchive` (`year`).
- `save` không sửa cột Ảnh của dòng đã có (chỉ `addPhoto`/`delPhoto` sửa). Dòng mới (ví dụ hoàn tác xoá) thì ghi lại `task.photos`.
- Trả về `{ok, error}`. `auth:true` là token hết hạn → app hiện màn hình PIN. `bad:true` là dữ liệu sai → app bỏ thay đổi đó. Lỗi khác là lỗi tạm thời → app giữ lại, gửi sau.

**Bên app (`app.js`):**
- localStorage: `soviec.api` (link dán trên máy), `soviec.token`, `soviec.cache` (danh sách việc), `soviec.outbox` (thay đổi chưa gửi), `soviec.lastSync`, `soviec.arch` (các năm đã lưu trữ), `soviec.photoCache` (thứ tự ảnh đã tải, giữ 200 ảnh), `soviec.words` (từ khoá riêng, Phiên 3).
- IndexedDB `soviec`, kho `kv`: `p:<mã>` ảnh chưa gửi, `c:<mã file Drive>` ảnh đã tải, `a:<năm>` việc lưu trữ năm đó.
- Hàng đợi có thêm `{op:'photo', id:<mã ảnh>, tid:<mã việc>}` và `{op:'unphoto', id:'u'+file, tid, file}`. Khi gửi: việc (save/del) đi trước, ảnh đi sau.
- Phiên 3: `{op:'words', id:'~words', words}` (cả danh sách), gửi sau cùng để Code.gs cũ chưa có `saveWords` không chặn việc và ảnh. Khi `list` trả `words` mà hàng đợi không còn `words` thì lấy bản trong Sheet.
- Phiên 4: `giverOf` xét theo thứ tự: từ khoá riêng → bộ phận trước chữ giao/báo (`DRX`) → “anh/chị Tên giao” (chữ thứ hai là bộ phận thì lấy bộ phận) → `GALIAS` và người giao đã ghi (bỏ qua dạng “Phòng …”) → “phòng X giao”. Khu vực: từ khoá riêng → khu vực đã ghi + `AALIAS` (khớp dài nhất) → `areaGuess` → `AHINT`.
- Hiểu câu gõ (Phiên 3): `matcher(text)` có `has` (từ khoá của app: luôn so có dấu, trừ khi cả câu không dấu) và `loose` (chữ người dùng ghi: từ khoá không dấu thì so bỏ dấu). `detect(t, area)` = loại việc; `parse(text)` = `{due, pri, by, area}` qua `dueOf`, `giverOf`, `areaGuess`. Thứ tự ưu tiên: từ khoá riêng → từ khoá của app / giá trị đã ghi trước đây → đoán.
- Phiên 5 (song ngữ): `lang` = `'bi'|'vi'|'zh'` (localStorage `soviec.lang`). Mọi chữ cố định viết bằng tiếng Việt rồi qua `tx(v)` (chữ thường, song ngữ “v / z”) hoặc `th(v)` (HTML, song ngữ `v<span class="zh">z</span>`; tham số `'b'` → lớp `zb` cho chữ Trung xuống dòng; **không dùng lớp `b`** vì trùng nhãn `.b`). Chữ Trung tra trong từ điển `Z` (khoá = câu tiếng Việt). Câu có số / tên thì truyền cặp `tx(v, z)`. Câu chưa có trong `Z` được ghi vào `MISS` — bài chạy thử bắt buộc `SoViecTest.miss()` rỗng. Chữ trong `index.html` có `data-t` / `data-tp` (placeholder) / `data-ta` (aria-label), `staticText()` điền lại khi đổi ngôn ngữ. `setLang` xoá HTML các màn đã vẽ để vẽ lại. Hàm trả câu (`tonStatus`, `story`, `dueP`, `dayP`, `titleP`) trả `{v, z}`. Lỗi `Code.gs` dịch bằng `srv()` (danh sách `SRV`).
- Bản 5.1 (dịch nội dung): `ZH` = {câu tiếng Việt: bản dịch} (localStorage `soviec.zh`, thay bằng bản của Sheet mỗi lần `list`). `own(s)` trả `{v: s, z: bản dịch hoặc s}`; `uh(s, 'b')` HTML, `ut(s)` chữ “v / z”, `ux(s)` ô Excel hai dòng; `zt(s)` bản dịch ('' khi chế độ Tiếng Việt). `zhOk` = `list` có trả `zh` không (Code.gs cũ thì không gọi `translate`). Sau mỗi lần đồng bộ và khi đổi sang Song ngữ / 中文: `zhLater()` → `zhFill()` gửi các câu chưa có bản dịch (`zhNeed()`), câu dịch không được thì bỏ qua đến lần mở app sau (`zhTried`).
- `window.SoViecTest = {parse, detect, today}` chỉ để bài chạy thử gọi phần hiểu câu với ngày giả định.
- Xuất Excel: `workbook()` tự gói file .xlsx (zip không nén + CRC32, chữ ghi thẳng trong ô, ngày là ngày thật định dạng dd/mm/yyyy). `exportXlsx()` dùng `navigator.share` có file (iPhone), không được thì tải về.
- `task.photos`: mã file Drive. Ảnh chưa gửi không nằm trong `photos` mà lấy từ hàng đợi (`pend(id)`).
- Mỗi thay đổi: sửa `tasks` → `change({op:'save',task})` hoặc `{op:'del',id}` → lưu máy → gửi. Hàng đợi chỉ giữ thay đổi mới nhất của mỗi việc.
- Đồng bộ: gửi hết hàng đợi rồi `list`; dữ liệu Sheet được lấy làm gốc, sau đó áp lại các thay đổi còn trong hàng đợi.
- `config.js` đang để trống `apiUrl`; link /exec được dán trên iPhone (nằm trong `soviec.api`).

**Sheet:** cột theo `COLS` trong `Code.gs`. Sheet đã có dữ liệu thật: **chỉ thêm cột mới vào cuối**, không đổi thứ tự cột cũ. `setup()` chỉ ghi tiêu đề khi dòng 1 trống, nên cột mới cần thêm tiêu đề riêng.

**Khi sửa:**
- `app.js`/`app.css`/`config.js`: tăng số `?v=` trong `index.html`, **đồng thời** `VER` trong `app.js` và `sw.js` (bài chạy thử kiểm tra ba chỗ khớp nhau). GitHub Pages giữ bản cũ khoảng 10 phút.
- `sw.js`: trang chính lấy trên mạng trước (chờ 4 giây), không được thì dùng bản lưu; file khác dùng bản lưu rồi tải bản mới cho lần sau. Không đụng lời gọi Apps Script (POST).
- `Code.gs`: người dùng dán lại code, rồi **Quản lý bài triển khai → bút chì → Phiên bản mới**, để link /exec giữ nguyên. Nếu cần quyền mới (ví dụ Google Drive cho ảnh), người dùng phải chạy một hàm trong trình sửa một lần để cấp quyền.

**Chạy thử (không cần Google):**
- `node tests/gas-unit.js`: kiểm tra `Code.gs` trên Sheet giả lập.
- `node tests/e2e.js`: chạy cả app trên khung iPhone 13 (Playwright), nối với `Code.gs` giả lập (có Drive giả lập); ảnh chụp ở `tests/shots/`. Có bước tắt hẳn mạng rồi tải lại trang để thử `sw.js`.
  Phiên 3 thêm: bộ câu mẫu (bước 20), từ khoá riêng (21), xuất Excel rồi đọc lại bằng `openpyxl` của Python (22), app 3.0 chạy với `Code.gs` Phiên 2 lấy từ git (23).
  Bản 5.1 thêm: `gas-unit` phần `DichTrung` (Google Dịch giả lập trong `gasmock.js`: vài câu có bản dịch thật cho ảnh chụp, câu khác thành 〔…〕, câu có “LỖI DỊCH” giả lập hết lượt); e2e bước 26: việc được dịch và ghi trang DichTrung, sửa bản dịch trong Sheet thì app nhận, chi tiết việc, tìm bằng chữ Trung, chữ sao chép, Excel, chế độ 中文 / Tiếng Việt (ảnh `26a`–`26c`); bước 23: Code.gs cũ không gọi `translate`, cập nhật xong thì việc mới được dịch.
  Phiên 5 thêm: bước 25 song ngữ — báo cáo song ngữ, đổi sang Tiếng Việt (không còn chữ Trung trên màn hình, Excel giống bản cũ), sang 中文 (Excel, chữ sao chép tiếng Trung), về Song ngữ; `SoViecTest.miss()` phải rỗng (ảnh `25a`–`25f`). Các bước cũ chạy ở chế độ Song ngữ.
  Phiên 4 thêm: hộp xác nhận đã xong, sửa ngày xong, chuyển về chưa làm (bước 4, ảnh `04a-xac-nhan-xong.png`, `04b-viec-da-xong.png`); câu góp ý và người giao / khu vực hay gặp vào bộ câu mẫu (bước 20, mã `r…`, `s…`), nút chọn nhanh hay gặp rồi ghi lên Sheet (24, ảnh `24-nut-hay-gap.png`).

**Ghi chú gốc cho Phiên 2 (đã làm):**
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

