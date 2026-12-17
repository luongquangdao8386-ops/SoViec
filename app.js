/* Sổ việc – app.js (Phiên 5)
 * Giao diện ghi việc + báo cáo, lưu vào Google Sheet qua Apps Script.
 * Mỗi thay đổi lưu ngay trên máy, rồi gửi lên Sheet (hết mạng thì giữ lại, có mạng tự gửi).
 * Phiên 2: ảnh hiện trường (Google Drive), mở app không cần mạng (sw.js), lưu trữ cuối năm.
 * Phiên 3: nhận câu gõ chính xác hơn (so khớp có dấu, đoán khu vực, người giao), từ khoá riêng (trang TuKhoa),
 *          xuất báo cáo ra Excel (.xlsx tạo ngay trên máy).
 * Phiên 4: sửa câu nhận sai theo góp ý dùng thật (bộ phận trước chữ báo/giao là người giao, “tủ DB-03” là khu vực,
 *          “phòng QA” không có chữ giao/báo là nơi làm việc), người giao / khu vực hay gặp có sẵn nút chọn nhanh.
 *          4.1: hỏi lại trước khi đánh dấu xong / chuyển về chưa làm; sửa ngày xong của việc đã xong.
 *          4.2: phần đầu màn hình Việc gọn lại.
 * Phiên 5: song ngữ Việt – Trung (Cài đặt → Ngôn ngữ: Song ngữ / Tiếng Việt / 中文) cho mọi chữ của app, báo cáo,
 *          chữ sao chép và file Excel. Google Sheet giữ nguyên tiếng Việt.
 *          5.1: nội dung việc, người giao, khu vực, ghi chú được dịch sang tiếng Trung (Google Dịch qua Apps Script,
 *          lưu ở trang DichTrung, sửa được trong Sheet).
 */
(() => {
'use strict';
const VER = '5.1';
const LS = { api: 'soviec.api', tok: 'soviec.token', cache: 'soviec.cache', out: 'soviec.outbox', sync: 'soviec.lastSync', arch: 'soviec.arch', pc: 'soviec.photoCache', kw: 'soviec.words', lang: 'soviec.lang', zh: 'soviec.zh' };

/* ---------- tiện ích ---------- */
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
const add = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
const diff = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WDL = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const WDZ = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const WDLZ = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
const isD = s => /^\d{4}-\d{2}-\d{2}/.test(s || '');
const dm = s => { if (!isD(s)) return ''; const d = pd(s.slice(0, 10)); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1); };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const words = s => ' ' + norm(s).replace(/[^a-z0-9\/]+/g, ' ').trim() + ' ';
const hm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
const stamp = () => { const d = new Date(); return ymd(d) + ' ' + hm(d); };
const uid = () => 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const weekStart = s => { const d = pd(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return ymd(d); };
const at2 = s => isD(s) ? dm(s) + (s.length >= 16 ? ' ' + s.slice(11, 16) : '') : '';
let TODAY = ymd(new Date());

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* bỏ qua */ } }
};
const getJ = (k, d) => { try { const v = store.get(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };

/* ---------- song ngữ Việt – Trung (Phiên 5) ----------
 * lang: 'bi' song ngữ (mặc định), 'vi' chỉ tiếng Việt, 'zh' chỉ tiếng Trung. Lưu trên máy (soviec.lang).
 * Chữ cố định tra trong Z (tiếng Việt → tiếng Trung). Chữ có số thì truyền thẳng cả hai: tx(vi, zh).
 * Nội dung việc, người giao, khu vực, ghi chú do bạn gõ: Sheet vẫn giữ tiếng Việt; bản dịch tiếng Trung (Phiên 5.1) do
 * Apps Script nhờ Google Dịch, lưu ở trang DichTrung, trên máy ở ZH (soviec.zh). Hiện bằng own()/uh()/ux(). */
const LANGS = { bi: 'Song ngữ 双语', vi: 'Tiếng Việt', zh: '中文' };
let lang = LANGS[store.get(LS.lang)] ? store.get(LS.lang) : 'bi';
const MISS = new Set();
const pair = (v, z) => (v && typeof v === 'object' ? v : { v: String(v ?? ''), z: z == null ? (Z[v] ?? null) : String(z) });
/** chữ bạn tự gõ: tiếng Trung lấy từ bản dịch (chưa dịch thì giữ nguyên) */
let ZH = {};
const zt = s => (lang === 'vi' ? '' : ZH[String(s ?? '').trim()] || '');
const own = s => { s = String(s ?? ''); return { v: s, z: zt(s) || s }; };
const uh = (s, cls) => th(own(s), null, cls);   // HTML
const ut = s => tx(own(s));                       // chữ thường: “Việt / 中文”
const ux = s => { const p = own(s); return lang === 'zh' ? p.z : lang === 'bi' && p.z !== p.v ? p.v + '\n' + p.z : p.v; };   // ô Excel: hai dòng
const pj = (list, sep) => ({ v: list.map(x => pair(x).v).join(sep), z: list.map(x => { const p = pair(x); return p.z ?? p.v; }).join(sep) });
/** chữ thường (thông báo, tiêu đề, Excel, chữ sao chép): song ngữ thì “tiếng Việt / tiếng Trung” */
function tx(v, z) {
  const p = pair(v, z);
  if (p.z == null) { if (/\p{L}/u.test(p.v)) MISS.add(p.v); return p.v; }
  return lang === 'vi' || p.z === p.v ? p.v : lang === 'zh' ? p.z : p.v + ' / ' + p.z;
}
/** chữ trên màn hình: song ngữ thì tiếng Trung nhỏ hơn, ngay sau (cls 'b' → lớp zb: xuống dòng) */
function th(v, z, cls) {
  const p = pair(v, z);
  if (p.z == null) { if (/\p{L}/u.test(p.v)) MISS.add(p.v); return esc(p.v); }
  return lang === 'vi' || p.z === p.v ? esc(p.v) : lang === 'zh' ? esc(p.z) : esc(p.v) + `<span class="zh${cls ? ' z' + cls : ''}">${esc(p.z)}</span>`;
}
/** như th nhưng vi, zh đã là HTML an toàn (có <b>…) */
const thr = (v, z, cls) => lang === 'vi' ? v : lang === 'zh' ? z : v + `<span class="zh${cls ? ' z' + cls : ''}">${z}</span>`;
const Z = {
  // chung
  'Sổ việc': '工作记录', 'Việc': '工作', 'Báo cáo': '报告', 'Lưu': '保存', 'Huỷ': '取消', 'Xong': '完成', 'Đóng': '关闭', 'Thêm': '添加',
  'Thử lại': '重试', 'Quay lại': '返回', 'Tiếp tục': '继续', 'Chi tiết': '详情', 'Đã xong': '已完成', 'Chưa': '暂不', 'Cài đặt': '设置',
  'Tuần': '周', 'Tháng': '月', 'Ghi việc mới': '新增工作', 'Tìm việc': '搜索工作', 'Tìm việc, người giao, khu vực…': '搜索工作、交办人、区域…',
  'Kỳ báo cáo': '报告期', 'Kỳ trước': '上一期', 'Kỳ sau': '下一期', 'Chuyển màn hình': '切换页面', 'Cài đặt và đồng bộ': '设置与同步',
  'Sao chép báo cáo': '复制报告', 'Xuất Excel': '导出Excel', 'Báo cáo dạng chữ': '文字报告',
  'Sao chép để dán vào Zalo, WeChat hoặc Word. Xuất Excel để lưu vào Tệp hoặc gửi file.': '复制后可粘贴到Zalo、微信或Word。导出Excel可保存到文件或发送。',
  'Xem ảnh': '查看照片', 'Xoá ảnh': '删除照片', 'Ảnh trước': '上一张', 'Ảnh sau': '下一张', 'Ảnh hiện trường': '现场照片',
  'Ngôn ngữ': '语言',
  // loại việc, ưu tiên, trạng thái, chờ
  'Điện': '电气', 'Chiếu sáng': '照明', 'Nước': '给排水', 'Khí nén': '压缩空气', 'Điều hoà, thông gió': '空调通风', 'Máy móc': '机械设备',
  'Giấy tờ, mua sắm': '文件采购', 'Khác': '其他',
  'Gấp': '紧急', 'Thường': '一般', 'Khi rảnh': '空闲时', 'Mới': '新', 'Đang làm': '进行中', 'Chờ': '等待',
  'Chờ vật tư': '等材料', 'Chờ nhà thầu': '等承包商', 'Chờ duyệt': '等审批', 'Chờ việc khác': '等其他工作', 'Đang chờ': '等待中',
  'Hôm nay': '今天', 'Ngày mai': '明天', '3 ngày': '3天', '1 tuần': '1周', 'Không hạn': '无期限',
  'Tự phát hiện': '自行发现', 'Chưa ghi người giao': '未填交办人',
  // màn hình Việc
  'Tất cả': '全部', 'Trễ hạn': '逾期', 'Sắp tới': '即将到期', 'Đang chờ người khác': '等待他人', 'Chưa đặt hạn': '未设期限',
  'Lọc việc': '筛选', 'Không còn việc nào tồn.': '没有未完成的工作。', 'Chưa có việc nào xong.': '还没有已完成的工作。',
  'Không có việc nào ở đây.': '这里没有工作。', 'Không thấy việc nào khớp.': '没有找到匹配的工作。',
  'Chưa tải được việc từ Google Sheet.': '无法从Google表格加载工作。', 'Đang tải việc từ Google Sheet…': '正在从Google表格加载工作…',
  'Hôm nay không có việc đến hạn': '今天没有到期的工作', 'Đã xong hết việc': '工作已全部完成', 'Sổ việc còn trống': '工作记录为空',
  'Ghi việc đầu tiên': '记录第一项工作', 'Bấm nút + ở dưới, gõ một câu như khi ghi sổ.': '点下方的 + 按钮，像记笔记一样输入一句话。',
  'Tuyệt vời': '太好了', 'Không còn việc nào tồn': '没有未完成的工作', 'Có việc mới thì bấm nút + bên dưới.': '有新工作请点下方的 + 按钮。',
  'Nên làm trước': '优先处理', 'Đã trễ hạn': '已逾期', 'Đến hạn hôm nay': '今天到期', 'Việc gần hạn nhất': '最近到期',
  'Mở lại việc': '重新打开', 'Đánh dấu đã xong': '标记为已完成',
  // ghi việc, chi tiết
  'Chi tiết việc': '工作详情', 'Việc gì cần làm?': '需要做什么？', 'Nội dung việc': '工作内容', 'Lưu việc': '保存工作', 'Sửa chi tiết': '编辑详情',
  'Trạng thái': '状态', 'Ngày xong': '完成日期', 'Hạn': '期限', 'Mức ưu tiên': '优先级', 'Loại việc': '类别', 'Người giao': '交办人',
  'Khu vực / thiết bị': '区域/设备', 'Khu vực': '区域', 'VD: Quản đốc xưởng, tự phát hiện': '例：车间主任、自行发现', 'VD: Phòng máy nén, tủ điện DB-02': '例：空压机房、配电柜DB-02',
  'Ghi chú cập nhật': '更新备注', 'VD: đã gọi nhà thầu, hẹn thứ năm': '例：已联系承包商，约周四', 'Ghi trực tiếp trong Google Sheet': '直接在Google表格中记录',
  'Xoá việc này': '删除此工作', 'Bấm lần nữa để xoá': '再按一次删除', 'Chuyển về chưa làm': '改回未完成',
  'Ghi nội dung việc trước đã.': '请先填写工作内容。', 'Đã ghi việc.': '已记录工作。', 'Đã lưu thay đổi.': '已保存修改。', 'Đã chuyển về chưa làm.': '已改回未完成。',
  'Đã xoá việc.': '已删除工作。', 'Đã mở lại việc.': '已重新打开工作。', 'Hoàn tác': '撤销',
  'Xác nhận đã xong việc này?': '确认此工作已完成？', 'Chuyển việc này về chưa làm?': '将此工作改回未完成？',
  'Chụp ảnh': '拍照', 'Thêm ảnh': '添加照片', 'Đang tải ảnh…': '正在加载照片…', 'Đã xoá ảnh.': '已删除照片。', 'Đã thêm ảnh.': '已添加照片。',
  'Cần có mạng để tải ảnh này lần đầu.': '首次加载此照片需要网络。', 'Không tải được ảnh. Có thể ảnh đã bị xoá trên Google Drive.': '无法加载照片，可能已在Google云端硬盘中删除。',
  // báo cáo
  'Báo cáo công việc': '工作报告', 'Tuần này': '本周', 'Tuần đó': '该周', 'Tháng này': '本月', 'Tháng đó': '该月',
  'Việc mới nhận': '新接工作', 'Còn tồn': '未完成', 'Xong đúng hạn': '按期完成率', 'Tóm tắt': '摘要', 'Theo loại việc': '按类别', 'Theo người giao': '按交办人',
  'Việc đã xong': '已完成工作', 'Việc còn tồn': '未完成工作', 'Chưa có việc nào xong trong kỳ này.': '本期没有已完成的工作。', 'Không còn việc tồn.': '没有未完成的工作。',
  'Không có.': '无。', 'Đã sao chép báo cáo.': '已复制报告。', 'Chạm giữ trong ô chữ bên dưới để sao chép.': '长按下方文字框进行复制。',
  'Đang tải dữ liệu lưu trữ, thử lại sau giây lát.': '正在加载归档数据，请稍后再试。', 'Chưa tạo được file Excel.': '无法生成Excel文件。',
  'STT': '序号', 'Nội dung': '内容', 'Đúng hạn': '按期', 'Ngày ghi': '记录日期', 'Ưu tiên': '优先级', 'Tình hình': '情况', 'Còn hạn': '未到期',
  'Chỉ số': '指标', 'Số việc': '数量', 'Cộng': '合计', 'Trong đó trễ hạn': '其中逾期',
  // cài đặt
  'Đồng bộ với Google Sheet': '与Google表格同步', 'Đồng bộ ngay': '立即同步', 'Đã đồng bộ xong.': '同步完成。', 'Chưa đồng bộ được.': '同步失败。',
  'Đổi PIN': '修改PIN', 'PIN đang dùng': '当前PIN', 'PIN mới (6 số)': '新PIN（6位）', 'PIN mới': '新PIN', 'Đã đổi PIN.': '已修改PIN。',
  'PIN đang dùng phải gồm 6 chữ số.': '当前PIN必须是6位数字。', 'PIN mới phải gồm 6 chữ số.': '新PIN必须是6位数字。', 'PIN mới đang giống PIN cũ.': '新PIN与旧PIN相同。',
  'Chưa đổi được PIN.': '无法修改PIN。', 'Khoá app': '锁定应用', 'Khoá ngay': '立即锁定', 'Lần mở sau phải nhập PIN. Việc chưa gửi vẫn được giữ.': '下次打开需输入PIN，未发送的修改会保留。',
  'Link Apps Script': 'Apps Script链接', 'Đổi link': '更换链接', 'Đã dán trên máy này.': '已在本机粘贴。', 'Lấy từ file config.js trên GitHub.': '来自GitHub上的config.js文件。',
  'Chọn cách hiện chữ trong app, báo cáo, chữ sao chép và file Excel.': '选择应用、报告、复制文字和Excel文件的显示语言。',
  'Từ khoá riêng': '自定义关键词', 'Dạy app hiểu cách bạn hay ghi. Câu có từ khoá thì app tự điền loại việc, người giao hoặc khu vực theo ý bạn.': '教应用理解你的记录习惯。句子含有关键词时，应用会按你的设置自动填写类别、交办人或区域。',
  'Khi câu có chữ': '句子含有', 'thì điền': '则填写', 'Điền vào': '填写到', 'VD: lò hơi': '例：锅炉', 'Thêm từ khoá': '添加关键词',
  'Người giao là, VD: Phó giám đốc': '交办人，例：副总经理', 'Khu vực là, VD: Khu lò hơi': '区域，例：锅炉区',
  'Ghi người giao muốn điền.': '请填写交办人。', 'Ghi khu vực muốn điền.': '请填写区域。', 'Ghi từ khoá trước đã (ít nhất 2 chữ cái).': '请先填写关键词（至少2个字母）。',
  'Lưu trữ cuối năm': '年终归档', 'Không còn việc đã xong nào cần lưu trữ.': '没有需要归档的已完成工作。', 'Đang chuyển…': '正在转移…',
  'Bấm lần nữa để chuyển sang LuuTru': '再按一次转到归档', 'Không có việc nào cần chuyển.': '没有需要转移的工作。',
  'Còn thay đổi chưa gửi lên Google Sheet. Cần có mạng để lưu trữ.': '还有修改未发送到Google表格，归档需要网络。',
  'Apps Script báo lỗi.': 'Apps Script报错。', 'Hãy nhập lại PIN.': '请重新输入PIN。', 'Hãy nhập lại PIN để tiếp tục.': '请重新输入PIN以继续。',
  // màn hình PIN
  'Nối với Google Sheet': '连接Google表格', 'Đang kết nối Google Sheet…': '正在连接Google表格…',
  'Chưa kết nối được': '无法连接', 'Đổi link Apps Script': '更换Apps Script链接', 'Tạo PIN 6 số': '创建6位PIN', 'PIN dùng để mở Sổ việc. Chỉ bạn biết.': 'PIN用于打开工作记录，只有你知道。',
  'Nhập lại PIN': '再次输入PIN', 'Nhập lại 6 số vừa tạo cho chắc.': '再输入一次刚设置的6位数字。', 'Nhập PIN': '输入PIN', 'Mở Sổ việc': '打开工作记录',
  'Xoá số vừa nhập': '删除刚输入的数字', 'Đang kiểm tra…': '正在验证…', 'Hai lần nhập không khớp. Tạo lại nhé.': '两次输入不一致，请重新创建。',
  'Không mở được.': '无法打开。', 'Đang mở…': '正在打开…', 'Chưa có PIN trên Apps Script. Hãy tạo PIN mới.': 'Apps Script上还没有PIN，请创建新PIN。',
  'Đây là link thử (/dev). Hãy dùng link có đuôi /exec.': '这是测试链接（/dev），请使用以 /exec 结尾的链接。',
  'Link chưa đúng. Link phải bắt đầu bằng https://script.google.com/ và kết thúc bằng /exec.': '链接不正确，必须以 https://script.google.com/ 开头，以 /exec 结尾。',
  // đồng bộ, lỗi mạng
  'Máy đang mất mạng.': '设备已断网。', 'Không gọi được Apps Script. Kiểm tra mạng, link /exec và quyền truy cập “Bất kỳ ai”.': '无法连接Apps Script，请检查网络、/exec链接和“任何人”访问权限。',
  'Link này không trả về dữ liệu của Sổ việc. Kiểm tra lại link /exec.': '此链接没有返回工作记录的数据，请检查 /exec 链接。',
  'Trình duyệt đang chặn lưu trên máy. Việc chỉ được lưu khi có mạng.': '浏览器禁止本机存储，只有联网时才能保存。',
  'Đang đồng bộ với Google Sheet…': '正在与Google表格同步…', 'Chưa kết nối được Google Sheet. Đang xem bản lưu trên máy.': '无法连接Google表格，正在查看本机保存的数据。',
  'Chưa đồng bộ với Google Sheet.': '尚未与Google表格同步。', 'Bộ nhớ trình duyệt đầy, chưa lưu được trên máy.': '浏览器存储已满，无法保存在本机。',
  'Sẽ tự gửi khi có mạng.': '联网后自动发送。'
};
// thông báo của Apps Script (Code.gs viết bằng tiếng Việt): dịch khi hiện ra
const SRV = [
  [/^Cần nhập lại PIN\.$/, '需要重新输入PIN。'], [/^PIN đã được tạo\. Hãy nhập PIN\.$/, 'PIN已创建，请输入PIN。'],
  [/^PIN phải gồm đúng 6 chữ số\.$/, 'PIN必须是6位数字。'], [/^PIN mới phải gồm đúng 6 chữ số\.$/, '新PIN必须是6位数字。'],
  [/^Chưa có PIN\. Hãy tạo PIN\.$/, '尚未设置PIN，请创建PIN。'], [/^Sai PIN\. Còn (\d+) lần thử\.$/, '密码错误，还可尝试$1次。'],
  [/^Nhập sai quá (\d+) lần\. Thử lại sau (\d+) phút\.$/, '输错超过$1次，请$2分钟后再试。'], [/^PIN hiện tại không đúng\.$/, '当前PIN不正确。'],
  [/^Không rõ yêu cầu: (.*)$/, '未知请求：$1'], [/^Yêu cầu không hợp lệ\.$/, '请求无效。'], [/^Mã việc không hợp lệ\.$/, '工作编号无效。'],
  [/^Thiếu nội dung việc\.$/, '缺少工作内容。'], [/^Ảnh không đọc được\.$/, '无法读取照片。'], [/^Ảnh quá lớn\.$/, '照片太大。'],
  [/^Mỗi việc chỉ giữ tối đa (\d+) ảnh\.$/, '每项工作最多保留$1张照片。'], [/^Năm lưu trữ không hợp lệ\.$/, '归档年份无效。']
];
const srv = m => { m = String(m || ''); for (const [r, z] of SRV) if (r.test(m)) return tx(m, m.replace(r, z)); return tx(m, Z[m] ?? m); };
function setLang(l) {
  if (!LANGS[l]) return; lang = l; store.set(LS.lang, l);
  document.documentElement.lang = l === 'zh' ? 'zh-CN' : 'vi';
  document.body.classList.toggle('bi', l === 'bi');
  staticText();
  for (const id of ['top', 'list', 'rp', 'heroSlot']) { const el = $('#' + id); if (el) el.innerHTML = ''; }   // màn hình đang ẩn vẽ lại khi mở
  if (l !== 'vi') zhLater();
}
// chữ cố định trong index.html: data-t (nội dung), data-tp (placeholder), data-ta (aria-label)
function staticText() {
  document.querySelectorAll('[data-t]').forEach(el => { el.innerHTML = th(el.dataset.t); });
  document.querySelectorAll('[data-tp]').forEach(el => { el.placeholder = tx(el.dataset.tp); });
  document.querySelectorAll('[data-ta]').forEach(el => { el.setAttribute('aria-label', tx(el.dataset.ta)); });
  document.title = tx('Sổ việc');
}

/* Ảnh và dữ liệu lưu trữ nằm trong IndexedDB (localStorage quá nhỏ cho ảnh).
 * Khoá: 'p:<mã ảnh>' ảnh chụp chưa gửi · 'c:<mã file Drive>' ảnh đã tải về · 'a:<năm>' việc lưu trữ năm đó. */
const db = (() => {
  let op = null;
  const mem = new Map();   // trình duyệt không có IndexedDB: giữ tạm trong bộ nhớ
  const open = () => op || (op = new Promise(ok => {
    try {
      const r = indexedDB.open('soviec', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result);
      r.onerror = r.onblocked = () => ok(null);
    } catch (e) { ok(null); }
  }));
  const run = async (mode, fn) => {
    const d = await open(); if (!d) return undefined;
    return new Promise(ok => {
      try {
        const t = d.transaction('kv', mode), q = fn(t.objectStore('kv'));
        t.oncomplete = () => ok(q && q.result !== undefined ? q.result : true);
        t.onerror = t.onabort = () => ok(undefined);
      } catch (e) { ok(undefined); }
    });
  };
  return {
    async get(k) { if (mem.has(k)) return mem.get(k); const v = await run('readonly', s => s.get(k)); return v === true || v === undefined ? null : v; },
    async set(k, v) { const r = await run('readwrite', s => s.put(v, k)); if (r === undefined) mem.set(k, v); },
    async del(k) { mem.delete(k); await run('readwrite', s => s.delete(k)); }
  };
})();

/* ---------- biểu tượng, loại việc ---------- */
const I = {
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', flag: 'M5 21V4h11l-2 4 2 4H5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  pin: 'M12 21s7-6.1 7-11.5a7 7 0 0 0-14 0C5 14.9 12 21 12 21zM12 11.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  chart: 'M5 20v-8M12 20V5M19 20v-5', chev: 'm9 6 6 6-6 6', down: 'm6 9 6 6 6-6', check: 'm6 12.5 4 4 8-9',
  book: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  back: 'M21 5H9l-6 7 6 7h12zM17 9l-6 6M11 9l6 6',
  cam: 'M4 8h3l2-3h6l2 3h3v12H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  up: 'M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1 0 8M12 12v8M9 15l3-3 3 3',
  arch: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
  left: 'm15 5-7 7 7 7', right: 'm9 5 7 7-7 7', x: 'M6 6l12 12M18 6 6 18',
  wifi: 'M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M12 20h.01M5 12.9a10 10 0 0 1 5.2-2.8M19 12.9a10 10 0 0 0-2.4-1.7M1.4 9a15 15 0 0 1 4.3-2.7M22.6 9A15 15 0 0 0 10.7 5'
};
const ic = (k, c) => `<svg class="i${c ? ' ' + c : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`;

const CAT = {
  dien: { n: 'Điện', c: '#1240e0', d: '#8aa2ff', p: 'M13 3 5 13.5h6L10 21l8-10.5h-6z' },
  den: { n: 'Chiếu sáng', c: '#a15c00', d: '#ffc861', p: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2v.1h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z' },
  nuoc: { n: 'Nước', c: '#0072a3', d: '#6cc8f0', p: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z' },
  khi: { n: 'Khí nén', c: '#4a5568', d: '#b4bfd0', p: 'M4 16a8 8 0 1 1 16 0M12 16l4-4M12 16h.01' },
  hvac: { n: 'Điều hoà, thông gió', c: '#0b7a75', d: '#5fd3c9', p: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9' },
  may: { n: 'Máy móc', c: '#7c3aed', d: '#c4a5ff', p: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1' },
  giay: { n: 'Giấy tờ, mua sắm', c: '#b0215b', d: '#ff8fb8', p: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6' },
  khac: { n: 'Khác', c: '#5a6478', d: '#a3adc2', p: 'M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8 7.2 20l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z' }
};
/* ---------- nhận câu gõ: so khớp có dấu ---------- */
// Phiên 3: từ khoá có dấu thì so khớp có dấu, để “đến” không thành “đèn”, “với” không thành “vòi”,
// “lãnh đạo” không thành “lạnh”, “mùa” không thành “mua”. Câu gõ không dấu thì so khớp bỏ dấu như cũ.
const TONE = { 'òa': 'oà', 'óa': 'oá', 'ỏa': 'oả', 'õa': 'oã', 'ọa': 'oạ', 'òe': 'oè', 'óe': 'oé', 'ỏe': 'oẻ', 'õe': 'oẽ', 'ọe': 'oẹ', 'ùy': 'uỳ', 'úy': 'uý', 'ủy': 'uỷ', 'ũy': 'uỹ', 'ụy': 'uỵ' };
const canon = s => String(s || '').normalize('NFC').toLowerCase().replace(/[òóỏõọ][ae]|[ùúủũụ]y/g, m => TONE[m] || m);   // “hòa” = “hoà”
const toks = s => ' ' + canon(s).replace(/[^\p{L}\p{N}\/]+/gu, ' ').trim() + ' ';
const KC = new Map();
function keyOf(k) {
  let o = KC.get(k);
  if (!o) { const d = toks(k), s = words(k); o = { d, s, dia: norm(d) !== d, n: s.trim().length }; if (KC.size > 3000) KC.clear(); KC.set(k, o); }
  return o;
}
function matcher(text) {
  const d = toks(text), s = words(text), plain = norm(d) === d;
  // has: từ khoá của app (luôn so có dấu, trừ khi cả câu không dấu) · loose: chữ bạn tự ghi (từ khoá không dấu thì so bỏ dấu)
  const has = k => { const o = keyOf(k); return o.n > 0 && (plain ? s.includes(o.s) : d.includes(o.d)); };
  const loose = k => { const o = keyOf(k); return o.n > 0 && (plain || !o.dia ? s.includes(o.s) : d.includes(o.d)); };
  return { d, s, plain, has, loose };
}
// Tìm từ khoá khớp dài nhất trong danh sách [[giá trị, [từ, từ, …]], …]
function best(m, list) {
  let v = null, len = 0;
  for (const [val, keys] of list) for (const k of keys) { if (m.loose(k)) { const n = keyOf(k).n; if (n > len) { v = val; len = n; } } }
  return v;
}

/* từ khoá riêng của bạn (Cài đặt → Từ khoá riêng; trang TuKhoa trong Sheet) */
const KWF = { cat: 'Loại việc', by: 'Người giao', area: 'Khu vực' };
const cleanKw = a => (Array.isArray(a) ? a : []).map(x => ({ k: String((x && x.k) || '').trim().slice(0, 60), f: String((x && x.f) || ''), v: String((x && x.v) || '').trim().slice(0, 200) }))
  .filter(x => x.k && x.v && KWF[x.f] && (x.f !== 'cat' || CAT[x.v]));
let kws = cleanKw(getJ(LS.kw, []));
ZH = (o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {}))(getJ(LS.zh, {}));
const kwList = f => kws.filter(x => x.f === f).map(x => [x.v, [x.k]]);
// push: gửi cả danh sách lên trang TuKhoa (hàng đợi chỉ giữ bản mới nhất)
function setKw(list, push) {
  kws = cleanKw(list); store.set(LS.kw, JSON.stringify(kws));
  if (push) change({ op: 'words', id: '~words', words: kws });
}

const RULES = [
  ['giay', 'hồ sơ|kiểm định|hợp đồng|báo cáo|nghiệm thu|thanh toán|thanh lý|chứng từ|đặt hàng'],
  ['khi', 'máy nén|khí nén|bình chứa khí|máy sấy khí|van khí|ống khí|rò khí|xì khí|hơi nén'],
  ['hvac', 'điều hoà|máy lạnh|quạt|tháp giải nhiệt|chiller|thông gió|ahu|fcu|kho lạnh|lạnh|hút mùi|hút khói|dàn nóng|dàn lạnh|nạp gas|gas lạnh'],
  ['may', 'máy phát|thang máy|bạc đạn|vòng bi|động cơ|hộp số|băng tải|xe nâng|dây curoa|bánh răng|puly|xích tải'],
  ['dien', 'điện|tủ điện|contactor|khởi động từ|aptomat|át|cb|mcb|mccb|acb|elcb|rcbo|ổ cắm|phích cắm|công tắc|cos|cáp|dây cáp|cuộn cáp|msb|db|ups|ats|biến tần|inverter|rơ le|role|relay|cầu dao|cầu chì|biến áp|tụ bù|chập|tiếp địa|chống sét|plc|cảm biến|sensor'],
  ['den', 'đèn|led|bóng|chiếu sáng'],
  ['nuoc', 'nước|vòi|bơm|bể nước|bồn nước|rò rỉ|rò|bồn cầu|bồn rửa|lavabo|cống|tắc|nghẹt|wc|toilet|nhà vệ sinh'],
  ['may', 'motor|mô tơ|máy|thiết bị|bôi trơn'],
  ['giay', 'báo giá|mua|đề nghị|vật tư|dự toán|đơn hàng|giấy tờ|phiếu']
].map(([k, s]) => [k, s.split('|')]);
// Loại việc: từ khoá riêng trước; rồi xét câu đã bỏ phần khu vực (“chập điện kho lạnh” là việc Điện), cuối cùng xét cả câu.
function detect(s, area) {
  const all = matcher(s + ' ' + (area || '')), own = best(all, kwList('cat'));
  if (own) return own;
  const rule = m => { for (const [k, keys] of RULES) if (keys.some(m.has)) return k; return ''; };
  return (area && rule(matcher(toks(s).replace(toks(area), ' ')))) || rule(all) || 'khac';
}
const catOf = t => (CAT[t.cat] ? t.cat : '') || detect(t.t, t.area);
const catT = k => tx(CAT[k].n), catH = (k, c) => th(CAT[k].n, null, c);
const tile = (k, sz) => { const c = CAT[k] || CAT.khac; return `<span class="tile${sz ? ' ' + sz : ''}" style="--c:${c.c};--cd:${c.d}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${c.p}"/></svg></span>`; };

const PRI = { gap: 'Gấp', thuong: 'Thường', thap: 'Khi rảnh' };
const ST = { moi: 'Mới', lam: 'Đang làm', cho: 'Chờ', xong: 'Xong' };
const WAIT = { 'vat-tu': 'Chờ vật tư', 'nha-thau': 'Chờ nhà thầu', 'duyet': 'Chờ duyệt', 'khac': 'Chờ việc khác' };
const DUE = [['nay', 'Hôm nay', 0], ['mai', 'Ngày mai', 1], ['ba', '3 ngày', 3], ['tuan', '1 tuần', 7], ['khong', 'Không hạn', null]];
const BLANK = { id: '', t: '', by: '', area: '', cat: '', due: '', pri: 'thuong', st: 'moi', wait: '', waitSince: '', created: '', done: '', notes: [], photos: [] };
const MAX_PHOTOS = 12;
const fileOk = x => /^[\w-]{20,80}$/.test(String(x || ''));
const GIVERS = ['Giám đốc', 'Phó giám đốc Tuấn', 'Quản đốc xưởng', 'Trưởng ca', 'Phòng QA', 'Phòng Kho', 'Phòng Hành chính', 'Phòng Kế toán', 'Phòng Sản xuất', 'Tự phát hiện'];
// Phiên 4: người giao và khu vực bạn hay gặp (hiện sẵn thành nút chọn nhanh, app nhận ra trong câu gõ)
const FAV = { by: ['Phó giám đốc Tuấn', 'Trưởng ca', 'Phòng QA'], area: ['Xưởng ép', 'Kho bao bì', 'Trạm khí nén'] };
const AALIAS = [
  ['Xưởng ép', 'xưởng ép|phân xưởng ép'], ['Kho bao bì', 'kho bao bì'], ['Trạm khí nén', 'trạm khí nén|trạm khí|trạm nén khí|trạm máy nén|trạm máy nén khí']
].map(([v, s]) => [v, s.split('|')]);
// không thấy khu vực nào khác thì đoán theo thiết bị: máy ép nằm ở Xưởng ép, máy nén khí ở Trạm khí nén
const AHINT = [['Xưởng ép', ['máy ép']], ['Trạm khí nén', ['máy nén khí', 'máy sấy khí', 'bình chứa khí']]];

/** Chuẩn hoá một việc (từ máy, từ Sheet) để mọi chỗ khác không phải đoán */
function clean(t) {
  const o = { ...BLANK };
  for (const k in BLANK) if (k !== 'notes' && k !== 'photos') o[k] = t && t[k] != null ? String(t[k]) : BLANK[k];
  o.notes = Array.isArray(t && t.notes) ? t.notes.filter(n => n && String(n.x || '').trim()).map(n => ({ at: String(n.at || ''), x: String(n.x) })) : [];
  o.photos = Array.isArray(t && t.photos) ? [...new Set(t.photos.map(String).filter(fileOk))] : [];
  if (!PRI[o.pri]) o.pri = 'thuong';
  if (!ST[o.st]) o.st = 'moi';
  if (o.cat && !CAT[o.cat]) o.cat = 'khac';
  for (const k of ['due', 'waitSince', 'done']) if (!isD(o[k])) o[k] = ''; else o[k] = o[k].slice(0, 10);
  if (o.st === 'xong' && !o.done) o.done = TODAY;
  return o;
}

/* ---------- dữ liệu trên máy ---------- */
const CFG = window.SOVIEC_CONFIG || {};
const apiUrl = () => store.get(LS.api) || CFG.apiUrl || '';
let token = store.get(LS.tok) || '';
const setToken = t => { token = t || ''; if (token) store.set(LS.tok, token); else store.del(LS.tok); };

const cached = getJ(LS.cache, null);
let tasks = cached && Array.isArray(cached.tasks) ? cached.tasks.map(clean) : [];
let loaded = !!cached;
let outbox = getJ(LS.out, []);
if (!Array.isArray(outbox)) outbox = [];
let lastSync = +store.get(LS.sync) || 0;
let archYears = getJ(LS.arch, []);
if (!Array.isArray(archYears)) archYears = [];
const canSave = store.set('soviec.test', '1');

function saveLocal() {
  const a = store.set(LS.cache, JSON.stringify({ v: 1, tasks }));
  const b = store.set(LS.out, JSON.stringify(outbox));
  if (canSave && !(a && b)) toast(tx('Bộ nhớ trình duyệt đầy, chưa lưu được trên máy.'));
}

/* ---------- gọi Apps Script ---------- */
async function call(action, data) {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 30000);
  let res;
  try {
    res = await fetch(apiUrl(), {
      method: 'POST', redirect: 'follow', signal: ctl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token, ...(data || {}) })
    });
  } catch (e) {
    const er = new Error(tx(navigator.onLine === false ? 'Máy đang mất mạng.' : 'Không gọi được Apps Script. Kiểm tra mạng, link /exec và quyền truy cập “Bất kỳ ai”.'));
    er.net = true; throw er;
  } finally { clearTimeout(tm); }
  try { return await res.json(); } catch (e) {
    const er = new Error(tx('Link này không trả về dữ liệu của Sổ việc. Kiểm tra lại link /exec.'));
    er.net = true; throw er;
  }
}

/* ---------- đồng bộ ---------- */
let sstate = loaded ? 'idle' : 'sync', serr = '', syncing = null, again = false, againPull = false, lastTry = 0, fq;

function queue(op) {
  op.id = op.id || op.task.id;
  if (op.task) op.task = JSON.parse(JSON.stringify(op.task));
  outbox = outbox.filter(x => x.id !== op.id);   // chỉ giữ thay đổi mới nhất của mỗi việc
  op.seq = uid();
  outbox.push(op);
}
function change(op) {
  queue(op); saveLocal(); drawSync();
  clearTimeout(fq); fq = setTimeout(() => sync(false), 400);
}
// Gửi việc (lưu, xoá) trước, ảnh sau: ảnh chỉ gắn được vào việc đã có trong Sheet.
// Từ khoá riêng gửi sau cùng (Code.gs cũ chưa có saveWords thì việc và ảnh vẫn gửi được).
const nextOp = () => outbox.find(o => o.op === 'save' || o.op === 'del') || outbox.find(o => o.op !== 'words') || outbox[0];
async function flush() {
  while (outbox.length) {
    const op = nextOp();
    let r, pic = null;
    if (op.op === 'del') r = await call('delete', { id: op.id });
    else if (op.op === 'save') r = await call('save', { task: op.task });
    else if (op.op === 'photo') {
      pic = await db.get('p:' + op.id);
      r = pic ? await call('addPhoto', { id: op.tid, pid: op.id, data: pic.data }) : { ok: false, bad: true, error: 'ảnh không còn trên máy.' };
    } else if (op.op === 'unphoto') r = await call('delPhoto', { id: op.tid, file: op.file });
    else if (op.op === 'words') r = await call('saveWords', { words: op.words });
    else r = { ok: false, bad: true, error: 'thay đổi không rõ.' };
    if (r.auth) { const e = new Error('auth'); e.auth = true; throw e; }
    if (!r.ok && !r.bad) { const e = new Error(r.error ? srv(r.error) : tx('Apps Script báo lỗi.')); throw e; }
    if (!r.ok) toast((op.op === 'photo' ? tx('Không lưu được 1 ảnh:', '1张照片未能保存：') : op.op === 'words' ? tx('Không lưu được từ khoá:', '关键词未能保存：') : tx('Không lưu được 1 việc:', '1项工作未能保存：')) + ' ' + srv(r.error || ''));
    if (op.op === 'photo') {
      if (r.ok && r.file) {
        await cachePhoto(r.file, pic.data);
        const t = tasks.find(x => x.id === op.tid);
        if (!outbox.some(x => x.seq === op.seq)) queue({ op: 'unphoto', id: 'u' + r.file, tid: op.tid, file: r.file });   // bị xoá lúc đang gửi
        else if (t && !t.photos.includes(r.file)) t.photos.push(r.file);
      }
      db.del('p:' + op.id);
    }
    outbox = outbox.filter(x => x.seq !== op.seq);
    saveLocal();
    if (op.op === 'photo' && r.ok && r.file) swapPhoto(op.id, r.file);
  }
}
function applyServer(list) {
  const m = new Map();
  for (const t of list || []) if (t && t.id) m.set(t.id, clean(t));
  for (const op of outbox) {
    if (op.op === 'save') { const s = m.get(op.id), t = clean(op.task); if (s) t.photos = s.photos; m.set(op.id, t); }
    else if (op.op === 'del') m.delete(op.id);
  }
  for (const op of outbox) if (op.op === 'unphoto') { const t = m.get(op.tid); if (t) t.photos = t.photos.filter(x => x !== op.file); }
  tasks = [...m.values()];
  loaded = true;
  saveLocal();
}
const pend = id => outbox.filter(o => o.op === 'photo' && o.tid === id).map(o => o.id);
async function sync(pull) {
  if (!token || !apiUrl()) return;
  if (syncing) { again = true; againPull = againPull || !!pull; return syncing; }
  lastTry = Date.now();
  syncing = (async () => {
    sstate = 'sync'; drawSync();
    try {
      await flush();
      if (pull) {
        const r = await call('list');
        if (r.auth) { const e = new Error('auth'); e.auth = true; throw e; }
        if (!r.ok) throw new Error(r.error ? srv(r.error) : tx('Apps Script báo lỗi.'));
        applyServer(r.tasks);
        if (Array.isArray(r.archives)) setArch(r.archives);
        if (Array.isArray(r.words) && !outbox.some(o => o.op === 'words')) setKw(r.words);
        zhOk = Array.isArray(r.zh);   // Code.gs cũ (trước 5.1) không có bản dịch
        if (zhOk) setZh(r.zh);
      }
      sstate = 'ok'; serr = '';
      lastSync = Date.now(); store.set(LS.sync, String(lastSync));
      return pull;
    } catch (e) {
      if (e.auth) { sstate = 'idle'; needPin(tx('Hãy nhập lại PIN để tiếp tục.')); return false; }
      sstate = e.net ? 'off' : 'err'; serr = e.message;
      return false;
    }
  })();
  const pulled = await syncing;
  syncing = null;
  if (pulled || !loaded) render(); else drawSync();
  if (again) { const p = againPull; again = againPull = false; sync(p); }
  else zhLater();
}

/* ---------- dịch nội dung việc sang tiếng Trung (Phiên 5.1) ----------
 * Câu chưa có bản dịch → gửi Apps Script (translate, tối đa 30 câu/lần) → Google Dịch, lưu ở trang DichTrung.
 * Danh sách bản dịch đầy đủ về cùng list (Sheet là gốc: sửa bản dịch trong Sheet thì app nhận bản sửa).
 * Chế độ Tiếng Việt không dịch. Code.gs cũ không có translate thì thôi, không báo lỗi. */
let zhOk = null, zhBusy = false, zhT, zhTried = new Set();
function setZh(list) {
  const o = {};
  for (const r of list) if (Array.isArray(r) && r[0] && r[1]) o[String(r[0]).trim()] = String(r[1]);
  ZH = o; store.set(LS.zh, JSON.stringify(ZH));
}
function zhNeed() {
  const S = new Set();
  for (const t of tasks) for (let x of [t.t, t.by, t.area, ...t.notes.map(n => n.x)]) {
    x = String(x || '').trim();
    if (x && x.length <= 1000 && !ZH[x] && !zhTried.has(x) && /\p{L}/u.test(x)) S.add(x);
  }
  return [...S];
}
function zhLater() { clearTimeout(zhT); zhT = setTimeout(zhFill, 500); }
async function zhFill() {
  if (lang === 'vi' || zhOk === false || zhBusy || syncing || !token || !apiUrl()) return;
  let need = zhNeed(), got = false;
  if (!need.length) return;
  zhBusy = true;
  try {
    while (need.length) {
      const part = need.slice(0, 30); need = need.slice(30);
      const r = await call('translate', { texts: part });
      if (!r.ok) { if (/Không rõ yêu cầu/.test(r.error || '')) zhOk = false; break; }
      zhOk = true;
      const m = r.zh && typeof r.zh === 'object' ? r.zh : {};
      for (const x of part) { if (m[x]) { ZH[x] = String(m[x]); got = true; } else zhTried.add(x); }   // chưa dịch được: thử lại lần mở app sau
    }
  } catch (e) { /* mất mạng: lần đồng bộ sau thử lại */ }
  zhBusy = false;
  if (got) { store.set(LS.zh, JSON.stringify(ZH)); render(); }
}
function syncText() {
  const n = outbox.length, np = outbox.filter(o => o.op === 'photo').length;
  const pv0 = np ? ' (có ' + np + ' ảnh)' : '', pz = np ? '（含' + np + '张照片）' : '';
  if (!canSave) return [tx('Trình duyệt đang chặn lưu trên máy. Việc chỉ được lưu khi có mạng.'), 'warn'];
  if (sstate === 'sync') return [n ? tx('Đang gửi ' + n + ' thay đổi' + pv0 + ' lên Google Sheet…', '正在发送' + n + '项修改' + pz + '到Google表格…') : tx('Đang đồng bộ với Google Sheet…'), ''];
  if (n) return [tx('Còn ' + n + ' thay đổi' + pv0 + ' chưa gửi lên Google Sheet.', '还有' + n + '项修改' + pz + '未发送到Google表格。') + (sstate === 'off' ? ' ' + tx('Sẽ tự gửi khi có mạng.') : sstate === 'err' ? ' ' + serr : ''), 'warn'];
  if (sstate === 'off') return [tx('Chưa kết nối được Google Sheet. Đang xem bản lưu trên máy.'), 'warn'];
  if (sstate === 'err') return [tx('Lỗi đồng bộ:', '同步错误：') + ' ' + serr, 'warn'];
  if (lastSync) { const d = new Date(lastSync), od = ymd(d) === TODAY ? '' : dm(ymd(d)); return [tx('Đã đồng bộ với Google Sheet lúc ' + hm(d) + (od ? ' ngày ' + od : ''), '已于' + (od ? od + ' ' : '') + hm(d) + '与Google表格同步'), '']; }
  return [tx('Chưa đồng bộ với Google Sheet.'), ''];
}
function drawSync() {
  const [t, c] = syncText(), el = $('#sync');
  if (el) { el.textContent = t; el.className = 'sync' + (c ? ' ' + c : ''); }
  $('#gbtn').classList.toggle('dot', !!outbox.length || sstate === 'off' || sstate === 'err');
  const s = $('#st-sync'); if (s) { s.textContent = t; s.className = c ? 'warn' : ''; }
}

/* ---------- thông báo nhỏ ---------- */
let tt;
function toast(msg, undo) {
  const el = $('#toast'); el.textContent = '';
  const s = document.createElement('span'); s.textContent = msg; el.append(s);
  if (undo) { const b = document.createElement('button'); b.type = 'button'; b.textContent = tx('Hoàn tác'); b.onclick = () => { undo(); el.hidden = true; }; el.append(b); }
  el.hidden = false; clearTimeout(tt); tt = setTimeout(() => { el.hidden = true; }, undo ? 5000 : 2600);
}

/* ---------- hiểu câu gõ tự nhiên ---------- */
function nextWd(w, allowToday) { const d = pd(TODAY); let n = (w - d.getDay() + 7) % 7; if (n === 0 && !allowToday) n = 7; return add(TODAY, n); }
const WDN = { '2': 1, '3': 2, '4': 3, '5': 4, '6': 5, '7': 6, hai: 1, ba: 2, tu: 3, nam: 4, sau: 5, bay: 6 };
function dueOf(m) {
  const x = m.plain ? m.s : m.d, f = src => x.match(new RegExp(m.plain ? norm(src) : src)), has = m.has;
  const T = pd(TODAY), Y = T.getFullYear(), M = T.getMonth() + 1;
  const day = (y, mo, d) => { const dt = new Date(y, mo - 1, d); return d >= 1 && dt.getMonth() === mo - 1 ? ymd(dt) : ''; };
  const ahead = (mo, d, y) => { if (y) return day(y < 100 ? 2000 + y : y, mo, d); let v = day(Y, mo, d); if (v && v < TODAY) v = day(Y + 1, mo, d); return v; };
  const endM = k => ymd(new Date(Y, M - 1 + k + 1, 0));
  let r, v;
  if (['hôm nay', 'tối nay', 'chiều nay', 'sáng nay', 'trưa nay', 'bây giờ'].some(has)) return TODAY;
  if (has('ngày mai') || has('mai')) return add(TODAY, 1);
  if (has('trong ngày')) return TODAY;
  if (has('ngày kia') || has('ngày mốt') || (!m.plain && has('mốt'))) return add(TODAY, 2);   // gõ không dấu thì “mot” có thể là “một”
  if ((r = f(' (\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))? ')) && (v = ahead(+r[2], +r[1], r[3] && +r[3]))) return v;
  if ((r = f(' (\\d{1,2}) tháng (\\d{1,2}) ')) && (v = ahead(+r[2], +r[1]))) return v;
  if ((r = f(' (\\d{1,2}) (?:ngày|hôm) ')) && +r[1] <= 90) return add(TODAY, +r[1]);
  if ((r = f(' ngày (\\d{1,2}) '))) { v = day(Y, M, +r[1]); if (!v || v < TODAY) v = day(M === 12 ? Y + 1 : Y, M % 12 + 1, +r[1]); if (v) return v; }
  const nxt = has('tuần sau') || has('tuần tới') || has('sang tuần');
  let w = -1;
  if ((r = f(' thứ ?(2|3|4|5|6|7|hai|ba|tư|năm|sáu|bảy) ')) || (r = f(' t([2-7]) '))) w = WDN[norm(r[1])];
  else if (has('chủ nhật') || f(' (?:thứ|trước|vào|hạn|đến|sáng|chiều|tối) cn ')) w = 0;
  if (w >= 0) { v = nextWd(w); if (nxt && v < nextWd(1)) v = add(v, 7); return v; }
  if (has('cuối tuần sau') || has('cuối tuần tới')) return add(nextWd(6, true), 7);
  if (has('cuối tuần')) return nextWd(6, true);
  if (nxt) return nextWd(1);
  if (has('tuần này') || has('trong tuần')) return T.getDay() === 0 ? TODAY : nextWd(6, true);
  if (has('cuối tháng sau')) return endM(1);
  if (has('cuối tháng') || has('trong tháng') || has('tháng này')) return endM(0);
  if (has('cuối năm')) return Y + '-12-31';
  return undefined;
}
const PRI_LOW = 'không gấp|không cần gấp|khi rảnh|lúc rảnh|khi nào rảnh|lúc nào rảnh|không vội|từ từ|khi có thời gian'.split('|');
const PRI_HIGH = 'gấp|khẩn|khẩn cấp|cấp bách|hoả tốc|ngay lập tức|làm ngay|sửa ngay|xử lý ngay|ngay hôm nay|càng sớm càng tốt|ưu tiên'.split('|');
const GALIAS = [
  ['Giám đốc', 'giám đốc|sếp|gđ|ban giám đốc|bgđ'], ['Phó giám đốc Tuấn', 'phó giám đốc|pgđ|phó gđ|sếp tuấn|anh tuấn|a tuấn'],
  ['Quản đốc xưởng', 'quản đốc|qđ'], ['Trưởng ca', 'trưởng ca|ca trưởng|trưởng kíp'], ['Tự phát hiện', 'tự phát hiện|tự kiểm tra|đi kiểm tra thấy|đi tuần thấy'], ['Phòng Kho', 'thủ kho']
].map(([v, s]) => [v, s.split('|')]);
const HON = { a: 'Anh', anh: 'Anh', c: 'Chị', 'chị': 'Chị', 'chú': 'Chú', 'cô': 'Cô', 'bác': 'Bác', em: 'Em', 'ông': 'Ông', 'bà': 'Bà' };
const VERB = '(?:giao|bảo|nhờ|yêu cầu|báo|nhắc|dặn|kêu|đề nghị)';
// Phiên 4: bộ phận đứng ngay trước chữ giao/báo/nhờ… là người giao (“chị Hoa kho báo” → Phòng Kho, “QA yêu cầu” → Phòng QA)
const DEPT = { kho: 'Phòng Kho', qa: 'Phòng QA', qc: 'Phòng QC', 'kế toán': 'Phòng Kế toán', 'hành chính': 'Phòng Hành chính', 'nhân sự': 'Phòng Nhân sự', 'sản xuất': 'Phòng Sản xuất', 'kỹ thuật': 'Phòng Kỹ thuật', 'kế hoạch': 'Phòng Kế hoạch', 'mua hàng': 'Phòng Mua hàng' };
const DEPTN = Object.fromEntries(Object.entries(DEPT).map(([k, v]) => [norm(k), v]));
const DVERB = '(?:giao|nhờ|yêu cầu|báo|nhắc|dặn|kêu|đề nghị|phản ánh|gọi)(?! (?:cáo|giá|cháy|động|cho) )';
const DRX = ' (?:phòng |bên |tổ |bộ phận )?(' + Object.keys(DEPT).join('|') + ') ' + DVERB + ' | theo (?:yêu cầu|đề nghị|ý kiến) (?:của )?(?:phòng |bên |tổ )?(' + Object.keys(DEPT).join('|') + ') ';
const isDept = g => /^(phòng|tổ|bộ phận|ban|bên) /.test(canon(g));
const NOTNAME = /^(ấy|ta|kia|này|mình|em|ơi|giao|bảo|nhờ|báo|vừa|mới|đã|có|cũng|lại)$/;
const capW = s => s.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
function giverOf(m, text) {
  const own = best(m, kwList('by')); if (own) return own;
  const t = ' ' + String(text || '').normalize('NFC').replace(/[^\p{L}\p{N}\-]+/gu, ' ') + ' ';
  const alias = nm => { const c = canon(nm); for (const [v, keys] of GALIAS) if (keys.some(k => canon(k) === c)) return v; return ''; };
  const known = nm => recent('by', 50).concat(GIVERS).find(x => canon(x) === canon(nm)) || alias(nm) || nm;
  const x = m.plain ? m.s : m.d;
  let d = x.match(new RegExp(m.plain ? norm(DRX) : DRX, 'u'));
  if (d) return known(DEPTN[norm(d[1] || d[2])]);
  // “anh Hùng giao”, “chị Lan nhờ”: tên người đứng ngay trước chữ giao/nhờ/bảo… là chắc nhất
  let r = t.match(new RegExp(' (anh|chị|chú|cô|bác|em|ông|bà|a|c) (\\p{L}+)(?: (\\p{L}+))? ' + VERB + ' ', 'iu'));
  if (r && r[3] && DEPTN[norm(r[3])]) return known(DEPTN[norm(r[3])]);   // “chị Hoa kho báo cáo…”: kho là bộ phận, không phải tên
  if (r && !NOTNAME.test(canon(r[2])) && !(r[3] && NOTNAME.test(canon(r[3])))) return known(HON[canon(r[1])] + ' ' + capW([r[2], r[3]].filter(Boolean).join(' ')));
  const L = [...GALIAS];
  for (const g of [...new Set([...recent('by', 30), ...GIVERS])]) {
    if (isDept(g)) continue;   // “thay đèn phòng QA”: phòng QA là khu vực; người giao chỉ khi có chữ giao/báo/nhờ… đi kèm
    const p = canon(g).split(/\s+/), keys = [g];
    if (p.length >= 3) keys.push(p.slice(0, 2).join(' '));
    L.push([g, keys.filter(k => keyOf(k).n >= 5)]);
  }
  const g = best(m, L); if (g) return g;
  r = t.match(new RegExp(' (phòng|tổ|bộ phận|ban) ([\\p{L}\\p{N}\\-]+(?: [\\p{L}\\p{N}\\-]+)?) ' + VERB + ' ', 'iu'));
  if (r && !/^(giao|bảo|nhờ|báo|họp|ăn|nghỉ|khách|máy|điện|vệ|thay|server)( |$)/.test(canon(r[2]))) return known(cap(canon(r[1])) + ' ' + (r[2] === r[2].toLowerCase() ? cap(r[2]) : r[2]));
  return '';
}
/* khu vực: từ khoá riêng → khu vực đã ghi trước đây → đoán từ chữ “kho …”, “xưởng …”, “phòng …” */
const HEADS = ['tủ điện', 'tủ', 'phân xưởng', 'xưởng', 'kho', 'khu vực', 'khu', 'phòng', 'văn phòng', 'tầng', 'nhà ăn', 'nhà xe', 'nhà kho', 'nhà vệ sinh', 'nhà bảo vệ', 'nhà máy', 'căng tin', 'canteen', 'dây chuyền', 'chuyền', 'line', 'trạm', 'sảnh', 'hành lang', 'cầu thang', 'bãi xe', 'cổng', 'sân', 'lò hơi', 'tòa nhà', 'tháp nước'].map(h => canon(h).split(' ')).sort((a, b) => b.length - a.length);
const NEEDMORE = new Set(['khu', 'khu vực', 'phòng', 'tầng', 'chuyền', 'dây chuyền', 'line', 'trạm', 'tủ điện', 'phân xưởng']);
const PANEL = /^(?:[a-z]{1,5}-?\d[\w-]*|msb|mdb|smdb|db|dp|ats|mcc|acb|ups)$/;   // mã tủ: DB-03, MSB1, ATS…
const isPanel = w => PANEL.test(norm(w || '')) && !/^t[2-7]$/.test(norm(w || ''));
const NOTAREA = { 'phòng': /^(chay|chong|ngua|khi|ho|truong|thi)$/ };   // “phòng cháy”, “phòng ngừa” không phải khu vực
const STOPW = new Set(('mai hôm ngày nay thứ tuần cuối đầu sáng chiều tối trưa gấp khẩn giao bảo nhờ báo yêu đề nhắc dặn trước sau bị đang cần kêu hỏng hư không chưa và với để cho do vì lúc khi rồi nữa đã thì là có ở tại của quản giám sếp phó anh chị chú cô bác ông bà em phải nên ngay lắm quá hết xong rất bên sửa thay kiểm lắp làm gặp lấy mua đo vệ thì hoặc hay mà nhưng còn t2 t3 t4 t5 t6 t7 cn gđ qđ pgđ ưu').split(' '));
const STOPN = new Set([...STOPW].map(norm).filter(w => !['phong', 'kho', 'khu', 'tang', 'nha'].includes(w)));
function areaGuess(text, by, plain) {
  // câu không dấu: so với chữ đầu và chữ dừng đã bỏ dấu
  const H = plain ? HEADS.map(p => p.map(norm)) : HEADS, SW = plain ? STOPN : STOPW, byN = norm(by);
  // “tủ” chỉ là khu vực khi có mã tủ đi sau (“tủ DB-03”), không phải “tủ lạnh”, “tủ hồ sơ”
  const at = (C, j) => { const k = H.findIndex(p => p.every((x, q) => C[j + q] === x)); return k >= 0 && HEADS[k].join(' ') === 'tủ' && !isPanel(C[j + 1]) ? -1 : k; };
  for (const seg of String(text || '').normalize('NFC').split(/[,.;:!?\n()]+/)) {
    const W = seg.trim().split(/\s+/).filter(Boolean), C = W.map(w => canon(w).replace(/[^\p{L}\p{N}\-]/gu, ''));
    for (let i = 0; i < W.length; i++) {
      const hi = at(C, i); if (hi < 0) continue;
      const h = HEADS[hi], hk = h.join(' '), nx = C[i + h.length] || '';
      if (NOTAREA[hk] && NOTAREA[hk].test(norm(nx))) continue;
      let j = i + h.length;
      if ((hk === 'tủ' || hk === 'tủ điện') && isPanel(C[j])) j++;   // “tủ điện DB-02 cháy” → Tủ điện DB-02
      else while (j < W.length && j - i < h.length + 4 && C[j] && !SW.has(C[j]) && !/\//.test(C[j]) && (norm(C[j]) === 'tang' || at(C, j) < 0)) j++;
      if (j === i + h.length && NEEDMORE.has(hk)) continue;
      const a = cap(W.slice(i, j).join(' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''));
      if (byN && (norm(a) === byN || byN.endsWith(norm(a)))) continue;
      return a;
    }
  }
  return '';
}
function parse(text) {
  const m = matcher(text), r = {};
  const due = dueOf(m); if (due) r.due = due;
  if (PRI_LOW.some(m.has)) r.pri = 'thap';
  else if (PRI_HIGH.some(m.has)) r.pri = 'gap';
  const by = giverOf(m, text); if (by) r.by = by;
  let ar = best(m, kwList('area'));
  if (!ar) { let len = 0; for (const [a, keys] of [...recent('area', 50).map(a => [a, [a]]), ...AALIAS]) for (const k of keys) { const n = keyOf(k).n; if (n >= 4 && n > len && m.has(k)) { ar = a; len = n; } } }
  if (!ar) { const g = areaGuess(text, by, m.plain); if (g) ar = recent('area', 200).find(x => norm(x) === norm(g)) || g; }
  if (!ar) for (const [a, keys] of AHINT) if (keys.some(m.has)) { ar = recent('area', 200).find(x => norm(x) === norm(a)) || a; break; }
  if (ar) r.area = ar;
  return r;
}

/* ---------- nhóm việc ---------- */
const dayP = s => { const n = diff(s, TODAY), w = pd(s).getDay(); return n === 0 ? pair('hôm nay', '今天') : n === 1 ? pair('hôm qua', '昨天') : pair(WD[w] + ', ' + dm(s), WDZ[w] + ' ' + dm(s)); };
const dayLabel = s => dayP(s).v;
const open = () => tasks.filter(t => t.st !== 'xong');
const waitDays = t => Math.max(0, diff(t.waitSince || TODAY, TODAY));
const PO = { gap: 0, thuong: 1, thap: 2 };
const sortT = (a, b) => (PO[a.pri] ?? 1) - (PO[b.pri] ?? 1) || (a.due || '9').localeCompare(b.due || '9') || a.created.localeCompare(b.created);
function groups() {
  const g = { qua: [], nay: [], toi: [], cho: [], khong: [] };
  for (const t of open()) {
    if (t.st === 'cho') g.cho.push(t);
    else if (!t.due) g.khong.push(t);
    else if (t.due < TODAY) g.qua.push(t);
    else if (t.due === TODAY) g.nay.push(t);
    else g.toi.push(t);
  }
  for (const k in g) g[k].sort(sortT);
  g.toi.sort((a, b) => a.due.localeCompare(b.due) || sortT(a, b));
  g.cho.sort((a, b) => waitDays(b) - waitDays(a));
  return g;
}
function dueP(d) {
  if (!d) return pair('Không hạn'); const n = diff(TODAY, d), w = pd(d).getDay();
  return n < 0 ? pair('Trễ ' + (-n) + ' ngày', '逾期' + (-n) + '天') : n === 0 ? pair('Hạn hôm nay', '今天到期') : n === 1 ? pair('Hạn mai', '明天到期') : n === 2 ? pair('Hạn ngày kia', '后天到期') : pair('Hạn ' + WD[w] + ', ' + dm(d), WDZ[w] + ' ' + dm(d) + '到期');
}
const dueText = d => tx(dueP(d));

function card(t) {
  const x = t.st === 'xong', B = [];
  if (x) { const d = dayP(t.done); B.push(`<span class="b">${th('Xong ' + d.v, d.z + '完成')}</span>`); }
  else if (t.st === 'cho') { const n = waitDays(t), w = pair(WAIT[t.wait] || 'Đang chờ'); B.push(`<span class="b${n > 3 ? ' waitl' : ''}">${th(w.v + ' · ' + (n ? n + ' ngày' : 'từ hôm nay'), w.z + ' · ' + (n ? n + '天' : '今天起'))}</span>`); }
  else if (t.due) { const n = diff(TODAY, t.due); B.push(`<span class="b${n < 0 ? ' late' : n === 0 ? ' today' : ''}">${th(dueP(t.due))}</span>`); }
  if (!x && t.pri === 'gap') B.push(`<span class="b gap">${th('Gấp')}</span>`);
  if (t.st === 'lam') B.push(`<span class="b lam">${th('Đang làm')}</span>`);
  const M = [];
  if (t.by) M.push(`<span>${ic('user')}${uh(t.by)}</span>`);
  if (t.area) M.push(`<span>${ic('pin')}${uh(t.area)}</span>`);
  if (t.notes.length) M.push(`<span>${ic('note')}${t.notes.length}</span>`);
  const np = t.photos.length + pend(t.id).length;
  if (np) M.push(`<span class="mph">${ic('cam')}${np}</span>`);
  return `<article class="card${x ? ' done' : ''}" data-id="${esc(t.id)}">
  ${tile(catOf(t))}
  <div class="bd" data-act="open" role="button" tabindex="0">
   <div class="tt">${uh(t.t, 'b')}</div>
   ${B.length ? '<div class="bdg">' + B.join('') + '</div>' : ''}
   ${M.length ? '<div class="mt">' + M.join('') + '</div>' : ''}
  </div>
  <button type="button" class="chk${t.pri === 'gap' && !x ? ' gap' : ''}" data-act="chk" aria-label="${tx(x ? 'Mở lại việc' : 'Đánh dấu đã xong')}"><span>${ic('check')}</span></button>
 </article>`;
}
const sec = (k, l, body) => `<section class="grp g-${k}" id="g-${k}"><h2>${l}</h2>${body}</section>`;

/* ---------- màn hình Việc ---------- */
let flt = 'all';
function greet() {
  const d = new Date(), h = d.getHours();
  const g = h < 11 ? ['Chào buổi sáng', '早上好'] : h < 13 ? ['Chào buổi trưa', '中午好'] : h < 18 ? ['Chào buổi chiều', '下午好'] : ['Chào buổi tối', '晚上好'];
  $('#greet').textContent = tx(g[0] + ' · ' + WDL[d.getDay()] + ', ' + dm(TODAY), g[1] + ' · ' + WDLZ[d.getDay()] + ' ' + dm(TODAY));
}
function heroHtml(g) {
  const doneToday = tasks.filter(t => t.done === TODAY).length;
  const need = g.qua.length + g.nay.length, tot = need + doneToday, p = tot ? doneToday / tot : 1, L = 2 * Math.PI * 36;
  const next = g.qua[0] || g.nay[0] || g.toi[0] || g.khong[0];
  const ring = `<div class="ring"><svg viewBox="0 0 92 92"><circle class="t" cx="46" cy="46" r="36"/>${p > 0 ? `<circle class="v" cx="46" cy="46" r="36" stroke-dasharray="${(L * p).toFixed(1)} ${L.toFixed(1)}"/>` : ''}</svg><div>${tot ? `<b>${doneToday}/${tot}</b><span>${tx('xong', '完成')}</span>` : ic('check')}</div></div>`;
  if (!tasks.length) return `<div class="hero">${ring}<div><span class="lbl">${th('Sổ việc còn trống')}</span><p class="ttl">${th('Ghi việc đầu tiên')}</p><p class="sub">${th('Bấm nút + ở dưới, gõ một câu như khi ghi sổ.')}</p></div></div>`;
  if (!next) return `<div class="hero">${ring}<div><span class="lbl">${th('Tuyệt vời')}</span><p class="ttl">${th('Không còn việc nào tồn')}</p><p class="sub">${th('Có việc mới thì bấm nút + bên dưới.')}</p></div></div>`;
  const why = pair(next.due && next.due < TODAY ? 'Đã trễ hạn' : next.due === TODAY ? 'Đến hạn hôm nay' : 'Việc gần hạn nhất');
  const sub = pj([dueP(next.due), ...(next.area ? [own(next.area)] : [])], ' · ');
  return `<div class="hero" data-id="${esc(next.id)}">${ring}<div><span class="lbl">${th('Nên làm trước · ' + why.v, '优先处理 · ' + why.z)}</span><p class="ttl">${esc(lang === 'zh' ? own(next.t).z : next.t)}</p>${lang === 'bi' && zt(next.t) ? `<p class="ttz">${esc(zt(next.t))}</p>` : ''}<p class="sub">${th(sub)}</p><div class="hb"><button type="button" class="btn w sm" data-act="chk">${th('Đã xong')}</button><button type="button" class="btn o sm" data-act="open">${th('Chi tiết')}</button></div></div></div>`;
}
const tip = (i, c, h, attr) => `<button type="button" class="tip" ${attr}><span class="ti ${c}">${ic(i)}</span><span>${h}</span>${ic('chev', 'mute')}</button>`;
function tipsHtml() {
  const L = [];
  open().filter(t => t.st === 'cho' && waitDays(t) > 3).sort((a, b) => waitDays(b) - waitDays(a)).slice(0, 2)
    .forEach(t => { const w = pair(WAIT[t.wait] || 'Đang chờ'), n = waitDays(t); L.push(tip('clock', 'warm', `<b>${th(w.v + ' ' + n + ' ngày:', w.z + n + '天：')}</b> ${uh(t.t)}. ${th('Nên hỏi lại.', '应再询问。')}`, `data-act="open" data-id="${esc(t.id)}"`)); });
  if (tasks.length) {
    const d = pd(TODAY), wd = d.getDay(), day = d.getDate(), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    if (wd === 6 || wd === 0) L.push(tip('chart', 'cool', thr('<b>Báo cáo tuần này</b> đã sẵn sàng', '<b>本周报告</b>已就绪'), 'data-rp="week|0"'));
    if (wd === 1) L.push(tip('chart', 'cool', thr('<b>Báo cáo tuần trước</b> đã sẵn sàng', '<b>上周报告</b>已就绪'), 'data-rp="week|-1"'));
    if (day >= last - 1) L.push(tip('chart', 'cool', thr(`<b>Báo cáo tháng ${d.getMonth() + 1}</b> đã sẵn sàng`, `<b>${d.getMonth() + 1}月报告</b>已就绪`), 'data-rp="month|0"'));
    if (day <= 3) L.push(tip('chart', 'cool', thr('<b>Báo cáo tháng trước</b> đã sẵn sàng', '<b>上月报告</b>已就绪'), 'data-rp="month|-1"'));
    const A = archInfo();
    if (A.old) L.push(tip('arch', 'cool', thr(`<b>Lưu trữ năm cũ:</b> có ${A.old} việc đã xong từ năm ${A.oldYear} trở về trước. Chuyển sang trang lưu trữ cho app nhẹ.`, `<b>旧年归档：</b>有${A.old}项${A.oldYear}年及以前已完成的工作，转到归档页可让应用更轻快。`, 'b'), 'data-go="arch"'));
  }
  return L.length ? '<div class="tips">' + L.join('') + '</div>' : '';
}
function renderViec() {
  const g = groups(), q = norm($('#q').value.trim());
  const need = g.qua.length + g.nay.length, op = open().length;
  if (!loaded && !tasks.length) {
    $('#h1').innerHTML = th('Sổ việc');
    $('#heroSlot').innerHTML = ''; $('#top').innerHTML = '';
    $('#list').innerHTML = sstate === 'off' || sstate === 'err'
      ? `<div class="empty big">${th('Chưa tải được việc từ Google Sheet.', null, 'b')}<br><button type="button" class="btn wide" id="retry">${th('Thử lại')}</button></div>`
      : `<div class="empty big">${th('Đang tải việc từ Google Sheet…', null, 'b')}</div>`;
    return;
  }
  $('#h1').innerHTML = need ? th('Hôm nay cần xử lý ' + need + ' việc', '今天需处理' + need + '项工作', 'b') : th(op ? 'Hôm nay không có việc đến hạn' : tasks.length ? 'Đã xong hết việc' : 'Sổ việc còn trống', null, 'b');
  if (q) {
    $('#top').innerHTML = ''; $('#heroSlot').innerHTML = '';
    const r = tasks.filter(t => norm([t.t, t.by, t.area, CAT[catOf(t)].n, ...t.notes.map(n => n.x), ...[t.t, t.by, t.area].map(x => ZH[String(x || '').trim()] || '')].join(' ')).includes(q)).sort((a, b) => (a.st === 'xong') - (b.st === 'xong') || sortT(a, b));
    $('#list').innerHTML = sec('kq', th('Kết quả tìm · ' + r.length, '搜索结果 · ' + r.length), r.map(card).join('') || `<p class="empty">${th('Không thấy việc nào khớp.')}</p>`);
    return;
  }
  const F = [['all', 'Tất cả', op], ['qua', 'Trễ hạn', g.qua.length], ['nay', 'Hôm nay', g.nay.length], ['cho', 'Đang chờ', g.cho.length], ['xong', 'Đã xong', null]];
  $('#heroSlot').innerHTML = heroHtml(g);
  $('#top').innerHTML = tipsHtml() + (tasks.length ? `<div class="flt" role="group" aria-label="${tx('Lọc việc')}">` + F.map(([k, l, n]) => `<button type="button" class="f${n === null ? ' nc' : ''}${k === 'qua' && n ? ' hot' : ''}" data-f="${k}" aria-pressed="${flt === k}">${th(l)}${n === null ? '' : '<i>' + n + '</i>'}</button>`).join('') + '</div>' : '');
  let h = '';
  if (!tasks.length) h = '';
  else if (flt === 'all') {
    h = [['qua', 'Trễ hạn'], ['nay', 'Hôm nay'], ['toi', 'Sắp tới'], ['cho', 'Đang chờ người khác'], ['khong', 'Chưa đặt hạn']]
      .filter(([k]) => g[k].length).map(([k, l]) => sec(k, th(l) + ' · ' + g[k].length, g[k].map(card).join(''))).join('');
    if (!h) h = `<div class="empty big">${th('Không còn việc nào tồn.')}</div>`;
  } else if (flt === 'xong') {
    const by = {};
    tasks.filter(t => t.st === 'xong' && t.done).sort((a, b) => b.done.localeCompare(a.done)).slice(0, 300).forEach(t => { (by[t.done] = by[t.done] || []).push(t); });
    const ks = Object.keys(by).sort().reverse();
    h = ks.length ? ks.map(k => { const d = dayP(k); return sec('d' + k, th(cap(d.v), d.z) + ' · ' + by[k].length, by[k].map(card).join('')); }).join('') : `<div class="empty big">${th('Chưa có việc nào xong.')}</div>`;
  } else {
    h = g[flt].length ? '<div class="grp g-' + flt + '">' + g[flt].map(card).join('') + '</div>' : `<div class="empty big">${th('Không có việc nào ở đây.')}</div>`;
  }
  $('#list').innerHTML = h;
}

/* ---------- lưu trữ cuối năm ---------- */
// Việc đã xong được chuyển sang trang LuuTru_<năm xong> trong Sheet. Báo cáo năm cũ đọc lại từ đó.
const ARCH = {};   // năm -> danh sách việc | 'load' | 'fail'
function setArch(a) { archYears = a.map(Number).filter(y => y > 1999).sort(); store.set(LS.arch, JSON.stringify(archYears)); }
function archInfo() {
  const Y = +TODAY.slice(0, 4), dec = pd(TODAY).getMonth() === 11, by = {};
  for (const t of tasks) if (t.st === 'xong' && t.done) { const y = +t.done.slice(0, 4); (by[y] = by[y] || 0); by[y]++; }
  let old = 0, oldYear = 0;
  for (const y in by) if (+y < Y) { old += by[y]; oldYear = Math.max(oldYear, +y); }
  const yr = dec ? Y : Y - 1, n = old + (dec ? by[Y] || 0 : 0);
  return { old, oldYear, year: yr, n, by };
}
async function loadArch(y, force) {
  if (ARCH[y] === 'load' || (Array.isArray(ARCH[y]) && !force)) return;
  ARCH[y] = 'load';
  const c = await db.get('a:' + y);
  if (c && Array.isArray(c.tasks) && !force) { ARCH[y] = c.tasks.map(clean); if (tab === 'bc') renderReport(); return; }
  try {
    if (!token) throw new Error('auth');
    const r = await call('listArchive', { year: y });
    if (!r.ok) throw new Error(r.error ? srv(r.error) : tx('Apps Script báo lỗi.'));
    ARCH[y] = (r.tasks || []).map(clean);
    db.set('a:' + y, { at: Date.now(), tasks: ARCH[y] });
  } catch (e) { ARCH[y] = c && Array.isArray(c.tasks) ? c.tasks.map(clean) : 'fail'; }
  if (tab === 'bc') renderReport();
}
/** Việc dùng cho báo cáo kỳ bắt đầu từ ngày s: việc trong app + việc đã lưu trữ có thể liên quan. */
function reportSrc(s) {
  const y0 = +s.slice(0, 4), need = archYears.filter(y => y >= y0), have = new Set(tasks.map(t => t.id));
  let src = tasks; const wait = [], fail = [];
  for (const y of need) {
    const a = ARCH[y];
    if (Array.isArray(a)) src = src.concat(a.filter(t => !have.has(t.id)));
    else if (a === 'fail') fail.push(y);
    else { wait.push(y); loadArch(y); }
  }
  return { src, wait, fail, have };
}

/* ---------- báo cáo ---------- */
let rp = { mode: 'week', off: 0 };
function calc() {
  let s, e, label, range;
  let rz;
  if (rp.mode === 'week') { s = add(weekStart(TODAY), rp.off * 7); e = add(s, 6); range = rz = dm(s) + ' – ' + dm(e) + '/' + pd(e).getFullYear(); label = pair('Tuần ' + range, '周 ' + range); }
  else { const d = pd(TODAY), f = new Date(d.getFullYear(), d.getMonth() + rp.off, 1), l = new Date(f.getFullYear(), f.getMonth() + 1, 0); s = ymd(f); e = ymd(l); range = (f.getMonth() + 1) + '/' + f.getFullYear(); rz = f.getFullYear() + '年' + (f.getMonth() + 1) + '月'; label = pair('Tháng ' + range, rz); }
  const cd = t => t.created.slice(0, 10);
  const R = reportSrc(s), all = R.src;
  const moi = all.filter(t => cd(t) >= s && cd(t) <= e);
  const xong = all.filter(t => t.done && t.done >= s && t.done <= e).sort((a, b) => a.done.localeCompare(b.done));
  const ton = all.filter(t => cd(t) <= e && (!t.done || t.done > e)).sort(sortT);
  const cut = e < TODAY ? add(e, 1) : TODAY;
  const tre = ton.filter(t => t.due && t.due < cut);
  const wd = xong.filter(t => t.due), ok = wd.filter(t => t.done <= t.due).length;
  const pct = wd.length ? Math.round(ok / wd.length * 100) + '%' : '—';
  const tally = f => { const m = {}; for (const t of xong) { const k = f(t); (m[k] = m[k] || { x: 0, t: 0 }).x++; } for (const t of ton) { const k = f(t); (m[k] = m[k] || { x: 0, t: 0 }).t++; } return Object.entries(m).sort((a, b) => (b[1].x + b[1].t) - (a[1].x + a[1].t)); };
  const cats = tally(catOf), giv = tally(t => t.by || NOBY);
  const mx = a => Math.max(1, ...a.map(([, v]) => v.x + v.t));
  return { s, e, label, range, rz, moi, xong, ton, tre, pct, cats, giv, mc: mx(cats), mg: mx(giv), cut, R };
}
const NOBY = 'Chưa ghi người giao';
const byT = k => k === NOBY ? tx(k) : ut(k);
/** tình hình việc còn tồn: { v: tiếng Việt, z: tiếng Trung } */
function tonStatus(t, cut) {
  const p = [];
  if (t.st === 'cho') p.push(pair(WAIT[t.wait] || 'Đang chờ')); else if (t.st === 'lam') p.push(pair('Đang làm'));
  p.push(t.due ? (t.due < cut ? pair('Trễ hạn ' + dm(t.due), '逾期 ' + dm(t.due)) : pair('Hạn ' + dm(t.due), '期限 ' + dm(t.due))) : pair('Chưa đặt hạn'));
  if (t.by) p.push(own(t.by));
  return pj(p, ' · ');
}
/** đoạn tóm tắt tự viết, cả hai thứ tiếng */
function story(P) {
  const V = [], C = [], nx = P.xong.length, nt = P.ton.length, nl = P.tre.length;
  V.push(nx ? `Đã xong ${nx} việc${P.pct !== '—' ? ', ' + P.pct + ' xong đúng hạn' : ''}.` : 'Chưa có việc nào xong trong kỳ này.');
  C.push(nx ? `已完成${nx}项工作${P.pct !== '—' ? '，按期完成率' + P.pct : ''}。` : '本期没有已完成的工作。');
  const top = [...P.cats].sort((a, b) => b[1].x - a[1].x)[0];
  if (top && top[1].x > 1) { V.push(`Làm nhiều nhất là việc ${CAT[top[0]].n.toLowerCase()} (${top[1].x} việc).`); C.push(`完成最多的是${Z[CAT[top[0]].n]}类工作（${top[1].x}项）。`); }
  V.push(nt ? `Còn ${nt} việc tồn${nl ? ', trong đó ' + nl + ' việc đã trễ hạn' : ''}.` : 'Không còn việc tồn.');
  C.push(nt ? `尚有${nt}项未完成${nl ? '，其中' + nl + '项已逾期' : ''}。` : '没有未完成的工作。');
  const w = P.ton.filter(t => t.st === 'cho').sort((a, b) => waitDays(b) - waitDays(a))[0];
  if (w && waitDays(w) > 0) { V.push(`Chờ lâu nhất: ${w.t} (${waitDays(w)} ngày).`); C.push(`等待最久：${w.t}（${waitDays(w)}天）。`); }
  return { v: V.join(' '), z: C.join('') };
}
function bars(P) {
  const b = [];
  if (rp.mode === 'week') { for (let i = 0; i < 7; i++) { const d = add(P.s, i), w = pd(d).getDay(); b.push({ l: lang === 'zh' ? WDZ[w] : WD[w], n: P.xong.filter(t => t.done === d).length, on: d === TODAY }); } }
  else {
    const f = pd(P.s), off = (f.getDay() + 6) % 7, last = pd(P.e).getDate(), nw = Math.ceil((last + off) / 7);
    for (let w = 0; w < nw; w++) b.push({ l: lang === 'zh' ? '第' + (w + 1) + '周' : lang === 'bi' ? 'T.' + (w + 1) : 'Tuần ' + (w + 1), n: 0, on: false });
    for (const t of P.xong) b[Math.floor((pd(t.done).getDate() - 1 + off) / 7)].n++;
    if (TODAY >= P.s && TODAY <= P.e) b[Math.floor((pd(TODAY).getDate() - 1 + off) / 7)].on = true;
  }
  const mx = Math.max(1, ...b.map(x => x.n));
  return '<div class="chart">' + b.map(x => `<div class="cb${x.on ? ' on' : ''}"><em>${x.n || ''}</em><span style="height:${Math.max(4, Math.round(x.n / mx * 84))}px"></span><small>${x.l}</small></div>`).join('') + '</div>';
}
const barRow = (lead, name, v, m) => `<div class="cr">${lead}<div><div class="bl"><span>${esc(name)}</span><span class="mute">${esc(tx(v.x + ' xong' + (v.t ? ' · ' + v.t + ' tồn' : ''), v.x + '完成' + (v.t ? ' · ' + v.t + '未完成' : '')))}</span></div><div class="trk"><span class="a" style="width:${v.x / m * 100}%"></span><span class="b2" style="width:${v.t / m * 100}%"></span></div></div></div>`;
function renderReport() {
  const P = calc(), cur = rp.off === 0;
  $('#h1').innerHTML = th('Báo cáo công việc', null, 'b'); $('#heroSlot').innerHTML = '';
  $('#rp-l').innerHTML = th(P.label, null, 'b');
  $('#rp-next').disabled = rp.off >= 0;
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === rp.mode)));
  const kname = pair(rp.mode === 'week' ? (cur ? 'Tuần này' : 'Tuần đó') : (cur ? 'Tháng này' : 'Tháng đó'));
  const li = t => P.R.have.has(t.id) ? `data-act="open" data-id="${esc(t.id)}" tabindex="0"` : 'class="ar"';
  const note = P.R.wait.length ? `<p class="hint">${th('Đang tải dữ liệu lưu trữ năm ' + P.R.wait.join(', ') + '…', '正在加载' + P.R.wait.join('、') + '年归档数据…')}</p>`
    : P.R.fail.length ? `<p class="hint warn">${th('Chưa tải được trang lưu trữ năm ' + P.R.fail.join(', ') + ' (cần mạng). Số liệu kỳ này có thể thiếu.', '无法加载' + P.R.fail.join('、') + '年归档页（需要网络），本期数据可能不完整。')} <button type="button" class="lnk" id="arch-retry">${th('Thử lại')}</button></p>` : '';
  const st = story(P);
  $('#rp').innerHTML = note + `<div class="rhero"><span class="lbl">${th(kname.v + ' bạn đã xong', kname.z + '已完成')}</span><div class="big"><b>${P.xong.length}</b>${th('việc', '项')}</div>${bars(P)}</div>
 <div class="kpis">
  <div class="kpi"><b>${P.moi.length}</b><span>${th('Việc mới nhận', null, 'b')}</span></div>
  <div class="kpi"><b>${P.ton.length}</b><span>${th('Còn tồn', null, 'b')}${P.tre.length ? '<br><em class="warn">' + th(P.tre.length + ' trễ hạn', P.tre.length + '项逾期') + '</em>' : ''}</span></div>
  <div class="kpi"><b>${P.pct}</b><span>${th('Xong đúng hạn', null, 'b')}</span></div>
 </div>
 <h3>${th('Tóm tắt')}</h3><p class="story">${th(st, null, 'b')}</p>
 ${P.cats.length ? `<h3>${th('Theo loại việc')}</h3>` + P.cats.map(([k, v]) => barRow(tile(k, 'sm'), catT(k), v, P.mc)).join('') : ''}
 ${P.giv.length ? `<h3>${th('Theo người giao')}</h3>` + P.giv.map(([k, v]) => barRow(`<span class="tile sm" style="--c:#5a6478;--cd:#a3adc2"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I.user}"/></svg></span>`, byT(k), v, P.mg)).join('') : ''}
 <h3>${th('Việc đã xong')} · ${P.xong.length}</h3>
 ${P.xong.length ? '<ul class="rl">' + P.xong.map(t => `<li ${li(t)}>${tile(catOf(t), 'sm')}<span>${uh(t.t, 'b')}<small>${esc([dm(t.done), t.by && ut(t.by)].filter(Boolean).join(' · '))}</small></span></li>`).join('') + '</ul>' : `<p class="empty">${th('Chưa có việc nào xong trong kỳ này.')}</p>`}
 <h3>${th('Việc còn tồn')} · ${P.ton.length}</h3>
 ${P.ton.length ? '<ul class="rl">' + P.ton.map(t => `<li ${li(t)}>${tile(catOf(t), 'sm')}<span>${uh(t.t, 'b')}<small class="${t.due && t.due < P.cut ? 'warn' : ''}">${esc(tx(tonStatus(t, P.cut)))}</small></span></li>`).join('') + '</ul>' : `<p class="empty">${th('Không còn việc tồn.')}</p>`}`;
  $('#copytxt').hidden = true;
}
const titleP = P => rp.mode === 'week' ? pair('BÁO CÁO CÔNG VIỆC TUẦN ' + P.range, '工作周报 ' + P.rz) : pair('BÁO CÁO CÔNG VIỆC THÁNG ' + P.range, P.rz + '工作月报');
function reportText() {
  const P = calc(), L = [], st = story(P);
  L.push(tx(titleP(P)), '');
  if (lang === 'bi') L.push(st.v, st.z, ''); else L.push(tx(st), '');
  L.push('- ' + tx('Việc mới nhận') + ': ' + P.moi.length);
  L.push('- ' + tx('Đã xong') + ': ' + P.xong.length + (P.pct !== '—' ? ' (' + tx('đúng hạn', '按期') + ' ' + P.pct + ')' : ''));
  L.push('- ' + tx('Còn tồn') + ': ' + P.ton.length + (P.tre.length ? ' (' + tx('trễ hạn', '逾期') + ' ' + P.tre.length + ')' : ''), '');
  L.push('I. ' + tx('VIỆC ĐÃ XONG', '已完成工作'));
  // song ngữ: dòng việc tiếng Việt, bản dịch tiếng Trung xuống dòng ngay dưới
  const tl = t => lang === 'zh' ? own(t.t).z : t.t, tz = t => lang === 'bi' && zt(t.t) ? '\n    ' + zt(t.t) : '';
  P.xong.forEach((t, i) => L.push((i + 1) + '. ' + dm(t.done) + ' – ' + tl(t) + (t.by ? ' (' + ut(t.by) + ')' : '') + tz(t)));
  if (!P.xong.length) L.push(tx('Không có.'));
  L.push('', 'II. ' + tx('VIỆC CÒN TỒN', '未完成工作'));
  P.ton.forEach((t, i) => L.push((i + 1) + '. ' + tl(t) + ' – ' + tx(tonStatus(t, P.cut)) + tz(t)));
  if (!P.ton.length) L.push(tx('Không có.'));
  return L.join('\n');
}

/* ---------- xuất Excel (.xlsx) ---------- */
// File .xlsx được tạo ngay trên máy (không cần mạng, không cần thư viện): vài file XML gói trong một file zip.
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files, type) {
  const enc = new TextEncoder(), parts = [], cen = [], d = new Date();
  const tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  let off = 0;
  for (const [name, text] of files) {
    const nm = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x800, 2], [10, tm, 2], [12, dt, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, nm.length, 2]]
      .forEach(([o, v, n]) => n === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x800, 2], [12, tm, 2], [14, dt, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, nm.length, 2], [42, off, 4]]
      .forEach(([o, v, n]) => n === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
    parts.push(h, nm, data); cen.push(c, nm);
    off += 30 + nm.length + data.length;
  }
  const e = new DataView(new ArrayBuffer(22)), size = cen.reduce((s, x) => s + x.byteLength, 0);
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, e], { type });
}
const xe = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const colL = i => (i >= 26 ? colL(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
// kiểu ô: số thứ tự trong styles.xml bên dưới
const XS = { title: 1, h: 2, t: 3, n: 4, d: 5, late: 6, sec: 7, mute: 8, dlate: 9, para: 10 };
const XSTYLE = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>
<fonts count="6"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="14"/><color rgb="FF262B33"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFB42D1F"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font><font><i/><sz val="10"/><color rgb="FF5C5F66"/><name val="Arial"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF262B33"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD8F5F1"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFC9C8C2"/></left><right style="thin"><color rgb="FFC9C8C2"/></right><top style="thin"><color rgb="FFC9C8C2"/></top><bottom style="thin"><color rgb="FFC9C8C2"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="11">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
const serial = s => (Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5;
/** Một trang tính. rows: mảng dòng; ô là chữ, số, {d:'yyyy-mm-dd'} hoặc {v, s: kiểu}. */
function sheetXml(sh) {
  const R = sh.rows.map((row, r) => {
    const cells = row.map((x, c) => {
      const o = x !== null && typeof x === 'object' ? x : { v: x }, v = o.d ? o.d : o.v, ref = colL(c) + (r + 1);
      let s = XS[o.s] || 0;
      if (o.d) { if (!isD(o.d)) return s ? `<c r="${ref}" s="${s}"/>` : ''; return `<c r="${ref}" s="${s || XS.d}"><v>${serial(o.d)}</v></c>`; }
      if (typeof v === 'number') return `<c r="${ref}" s="${s || XS.n}"><v>${v}</v></c>`;
      if (v === '' || v == null) return s ? `<c r="${ref}" s="${s}"/>` : '';
      return `<c r="${ref}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${xe(v)}</t></is></c>`;
    }).join('');
    const ht = sh.ht && sh.ht[r] ? ` ht="${sh.ht[r]}" customHeight="1"` : '';
    return `<row r="${r + 1}"${ht}>${cells}</row>`;
  }).join('');
  const fz = sh.freeze ? `<pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${sh.freeze + 1}" sqref="A${sh.freeze + 1}"/>` : '';
  const mg = (sh.merge || []).length ? `<mergeCells count="${sh.merge.length}">${sh.merge.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0">${fz}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${R}</sheetData>${mg}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}
function workbook(sheets) {
  const n = sheets.length, ns = 'http://schemas.openxmlformats.org/', X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const files = [
    ['[Content_Types].xml', X + `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', X + `<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', X + `<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xe(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', X + `<Relationships xmlns="${ns}package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${ns}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="${ns}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', XSTYLE],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)])
  ];
  return zip(files, XLSX);
}
const dmy = s => isD(s) ? dm(s) + '/' + s.slice(0, 4) : '';
const noteLines = t => t.notes.map(n => (n.at ? at2(n.at) + ': ' : '') + ux(n.x)).join('\n');
/** Báo cáo kỳ đang xem → file Excel 3 trang: Tóm tắt, Việc đã xong, Việc còn tồn. */
function reportXlsx() {
  const P = calc(), wk = rp.mode === 'week', now = new Date();
  // song ngữ: tiêu đề cột hai dòng (tiếng Việt / tiếng Trung), chữ trong ô “tiếng Việt / tiếng Trung”
  const hx = (v, z) => { const p = pair(v, z); return lang === 'bi' && p.z != null && p.z !== p.v ? p.v + '\n' + p.z : tx(p); };
  const H = a => a.map(v => ({ v: hx(v), s: 'h' })), T = v => ({ v, s: 't' }), N = v => ({ v, s: 'n' });
  const sec = (v, w) => [{ v, s: 'sec' }, ...Array(w - 1).fill({ v: '', s: 'sec' })];
  const sp = story(P), st = lang === 'bi' ? sp.v + '\n' + sp.z : tx(sp), lines = Math.max(2, Math.ceil(sp.v.length / 95) + (lang === 'bi' ? Math.ceil(sp.z.length / 50) : 0));
  const tally = (head, list, name) => [H([head, 'Đã xong', 'Còn tồn', 'Cộng']), ...list.map(([k, v]) => [T(name(k)), N(v.x), N(v.t), N(v.x + v.t)])];
  const sum = [
    [{ v: tx(titleP(P)), s: 'title' }],
    [{ v: tx('Từ ' + dmy(P.s) + ' đến ' + dmy(P.e) + ' · Xuất từ Sổ việc lúc ' + hm(now) + ' ngày ' + dmy(ymd(now)), dmy(P.s) + ' 至 ' + dmy(P.e) + ' · 导出于 ' + dmy(ymd(now)) + ' ' + hm(now)), s: 'mute' }],
    [],
    sec(tx('Tóm tắt'), 4),
    [{ v: st, s: 'para' }],
    [],
    H(['Chỉ số', 'Số việc']),
    [T(tx('Việc mới nhận')), N(P.moi.length)], [T(tx('Đã xong')), N(P.xong.length)], [T(tx('Xong đúng hạn')), N(P.pct)],
    [T(tx('Còn tồn')), N(P.ton.length)], [P.tre.length ? { v: tx('Trong đó trễ hạn'), s: 'late' } : T(tx('Trong đó trễ hạn')), N(P.tre.length)],
    [], ...tally('Loại việc', P.cats, catT),
    [], ...tally('Người giao', P.giv, k => k === NOBY ? tx(k) : ux(k))
  ];
  const ht = {}; ht[4] = 15 * lines + 4;
  if (lang === 'bi') ht[6] = ht[13] = ht[14 + P.cats.length + 1] = 30;
  const late1 = (v, z) => ({ v: tx(v, z), s: 'late' });
  const xong = [H(['STT', 'Ngày xong', 'Nội dung', 'Loại việc', 'Người giao', 'Khu vực / thiết bị', 'Hạn', 'Đúng hạn', 'Ngày ghi', 'Ghi chú cập nhật'])]
    .concat(P.xong.map((t, i) => {
      const late = t.due && t.done > t.due, n = diff(t.due, t.done);
      return [N(i + 1), { d: t.done }, T(ux(t.t)), T(catT(catOf(t))), T(ux(t.by)), T(ux(t.area)), { d: t.due }, t.due ? (late ? late1('Trễ ' + n + ' ngày', '逾期' + n + '天') : N(tx('Đúng hạn'))) : N(''), { d: t.created.slice(0, 10) }, T(noteLines(t))];
    }));
  const ton = [H(['STT', 'Nội dung', 'Loại việc', 'Người giao', 'Khu vực / thiết bị', 'Ngày ghi', 'Hạn', 'Ưu tiên', 'Trạng thái', 'Tình hình', 'Ghi chú cập nhật'])]
    .concat(P.ton.map((t, i) => {
      const late = t.due && t.due < P.cut, ref = P.cut > TODAY ? TODAY : add(P.cut, -1), n = late ? Math.max(1, diff(t.due, ref)) : 0, w = pair(WAIT[t.wait] || 'Đang chờ');
      const how = late ? late1('Trễ ' + n + ' ngày', '逾期' + n + '天') : t.st === 'cho' ? T(tx(w.v + (t.waitSince ? ' từ ' + dm(t.waitSince) : ''), (t.waitSince ? dm(t.waitSince) + '起' : '') + w.z)) : T(tx(t.due ? 'Còn hạn' : 'Chưa đặt hạn'));
      return [N(i + 1), T(ux(t.t)), T(catT(catOf(t))), T(ux(t.by)), T(ux(t.area)), { d: t.created.slice(0, 10) }, { d: t.due, s: late ? 'dlate' : '' }, N(tx(PRI[t.pri])), N(t.st === 'xong' ? tx('Xong ' + dm(t.done), dm(t.done) + '完成') : tx(ST[t.st])), how, T(noteLines(t))];
    }));
  const sn = (v, z) => lang === 'vi' ? v : lang === 'zh' ? z : v + ' ' + z;   // tên trang: không được có dấu “/”
  const hr = lang === 'bi' ? { 0: 32 } : undefined;
  const blob = workbook([
    { name: sn('Tóm tắt', '摘要'), cols: [lang === 'bi' ? 34 : 30, 12, 12, 12], rows: sum, merge: ['A5:D5'], ht },
    { name: sn('Việc đã xong', '已完成'), cols: [6, 12, 46, 18, 18, 22, 12, 13, 12, 40], rows: xong, freeze: 1, ht: hr },
    { name: sn('Việc còn tồn', '未完成'), cols: [6, 46, 18, 18, 22, 12, 12, 10, 11, 20, 40], rows: ton, freeze: 1, ht: hr }
  ]);
  const name = 'So-viec_bao-cao-' + (wk ? 'tuan_' + P.s : 'thang_' + P.s.slice(0, 7)) + '.xlsx';
  return { blob, name, P };
}
async function exportXlsx() {
  if (calc().R.wait.length) return toast(tx('Đang tải dữ liệu lưu trữ, thử lại sau giây lát.'));
  let x;
  try { x = reportXlsx(); } catch (e) { return toast(tx('Chưa tạo được file Excel.')); }
  const warn = x.P.R.fail.length ? ' ' + tx('Thiếu dữ liệu lưu trữ năm ' + x.P.R.fail.join(', ') + '.', '缺少' + x.P.R.fail.join('、') + '年归档数据。') : '';
  const file = typeof File === 'function' ? new File([x.blob], x.name, { type: XLSX }) : null;
  // iPhone: mở bảng Chia sẻ (lưu vào Tệp, gửi Zalo, Mail…). Máy khác: tải file về.
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); if (warn) toast(warn.trim()); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const u = URL.createObjectURL(x.blob), a = document.createElement('a');
  a.href = u; a.download = x.name; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  toast(tx('Đã tạo file ' + x.name + '.', '已生成文件 ' + x.name + '。') + warn);
}

/* ---------- điều hướng ---------- */
let tab = 'viec';
function render() {
  TODAY = ymd(new Date()); greet();
  if (tab === 'viec') renderViec(); else renderReport();
  drawSync();
}
function show(t) {
  tab = t;
  $('#v-viec').hidden = t !== 'viec'; $('#v-bc').hidden = t !== 'bc';
  $('#sbtn').hidden = t !== 'viec'; if (t !== 'viec') { $('#q').hidden = true; $('#q').value = ''; }
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === t ? 'page' : 'false'));
  render(); window.scrollTo(0, 0);
}
function toggle(id, el) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  const prev = { st: t.st, done: t.done };
  const undo = () => { const u = tasks.find(x => x.id === id); if (!u) return; Object.assign(u, prev); change({ op: 'save', task: u }); render(); };
  if (t.st === 'xong') { t.st = 'moi'; t.done = ''; change({ op: 'save', task: t }); render(); toast(tx('Đã mở lại việc.'), undo); return; }
  t.st = 'xong'; t.done = TODAY; change({ op: 'save', task: t });
  if (el) el.classList.add('ticking');
  setTimeout(() => { render(); toast(tx('Đã xong:', '已完成：') + ' ' + t.t, undo); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280);
}

// Phiên 4: bấm vòng tròn (hoặc nút Đã xong) thì hỏi lại trước, tránh chạm nhầm
const cf = { id: '', el: null, at: 0 };
function askDone(id, el) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  const x = t.st === 'xong';
  Object.assign(cf, { id, el, at: Date.now() });
  $('#cf-h').innerHTML = th(x ? 'Chuyển việc này về chưa làm?' : 'Xác nhận đã xong việc này?', null, 'b');
  $('#cf-t').textContent = t.t;
  $('#cf-ok').innerHTML = th(x ? 'Chuyển về chưa làm' : 'Đã xong');
  $('#toast').hidden = true; $('#cf').hidden = false; lockScroll(true);
}
function closeCf() { $('#cf').hidden = true; cf.id = ''; cf.el = null; lockScroll(false); }
$('#cf').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) { if (e.target.id === 'cf') closeCf(); return; }
  if (b.id === 'cf-no') return closeCf();
  if (b.id === 'cf-ok') {
    if (Date.now() - cf.at < 400) return;   // chạm 2 lần liền tay thì lần sau không tính là đồng ý
    const { id, el } = cf; closeCf(); toggle(id, el);
  }
});

/* ---------- ảnh hiện trường ---------- */
// Thu nhỏ trên máy (cạnh dài 900px, JPEG 0.72) rồi mới lưu và gửi: ảnh iPhone 3–4 MB còn khoảng 100 KB.
function shrink(file) {
  return new Promise((ok, no) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.72));
    };
    im.onerror = () => { URL.revokeObjectURL(u); no(new Error('img')); };
    im.src = u;
  });
}
// Ảnh đã tải về được giữ trên máy để xem lại khi mất mạng (tối đa 200 ảnh gần nhất).
async function cachePhoto(f, data) {
  await db.set('c:' + f, { data, at: Date.now() });
  let L = getJ(LS.pc, []); if (!Array.isArray(L)) L = [];
  L = L.filter(x => x !== f); L.push(f);
  while (L.length > 200) db.del('c:' + L.shift());
  store.set(LS.pc, JSON.stringify(L));
}
const want = new Map(), inflight = new Map();
let wantT = 0;
async function photoSrc(k) {
  const v = await db.get(k);
  if (v && v.data) return v.data;
  if (k[0] !== 'c' || !token || !apiUrl()) return '';
  const f = k.slice(2);
  if (!inflight.has(f)) {
    const pr = new Promise(ok => { want.set(f, ok); clearTimeout(wantT); wantT = setTimeout(pullPhotos, 30); });
    inflight.set(f, pr); pr.then(() => inflight.delete(f));
  }
  return inflight.get(f);
}
async function pullPhotos() {
  const all = [...want.entries()]; want.clear();
  for (let i = 0; i < all.length; i += 4) {
    const part = all.slice(i, i + 4);
    let data = {};
    try { const r = await call('photo', { files: part.map(x => x[0]) }); if (r.ok) data = r.data || {}; } catch (e) { /* mất mạng */ }
    for (const [f, ok] of part) { const d = data[f] || ''; if (d) await cachePhoto(f, d); ok(d); }
  }
}
/** Các ảnh của việc đang mở: 'c:<file Drive>' đã lưu, 'p:<mã>' chụp xong nhưng chưa gửi. */
function photoKeys() {
  if (!ed) return [];
  if (ed._new) return ed._pp.map(p => 'p:' + p);
  const t = tasks.find(x => x.id === ed.id);
  return [...(t ? t.photos : []).map(f => 'c:' + f), ...pend(ed.id).map(p => 'p:' + p)];
}
function drawPhotos() {
  const el = $('#ph'); if (!el) return;
  const K = photoKeys();
  el.innerHTML = K.map((k, i) => `<button type="button" class="pt${k[0] === 'p' ? ' pd' : ''}" data-ph="${esc(k)}" aria-label="${tx('Xem ảnh ' + (i + 1) + (k[0] === 'p' ? ', chưa gửi' : ''), '查看照片' + (i + 1) + (k[0] === 'p' ? '，未发送' : ''))}"><img alt="">${k[0] === 'p' ? '<i>' + ic('up') + '</i>' : ''}</button>`).join('')
    + (K.length < MAX_PHOTOS ? `<button type="button" class="pa" id="ph-add">${ic('cam')}<span>${th(K.length ? 'Thêm ảnh' : 'Chụp ảnh')}</span></button>` : '');
  el.querySelectorAll('[data-ph]').forEach(async b => {
    const src = await photoSrc(b.dataset.ph);
    const im = b.querySelector('img');
    if (src) { im.src = src; b.classList.add('ok'); } else b.classList.add('miss');
  });
}
function swapPhoto(pid, file) {
  if (ed && !ed._new) drawPhotos();
  const i = pv.keys.indexOf('p:' + pid); if (i >= 0) { pv.keys[i] = 'c:' + file; if (!$('#pv').hidden && i === pv.i) $('#pv-n').textContent = (pv.i + 1) + '/' + pv.keys.length; }
}
async function addPhotos(files) {
  if (!ed) return;
  const id = ed.id, isNew = !!ed._new, me = ed;
  let room = MAX_PHOTOS - photoKeys().length, added = 0, bad = 0, full = false;
  for (const f of files) {
    if (room <= 0) { full = true; break; }
    let data;
    try { data = await shrink(f); } catch (e) { bad++; continue; }
    const pid = 'p' + uid().slice(1);
    await db.set('p:' + pid, { data, at: Date.now() });
    if (isNew) { if (ed !== me) { db.del('p:' + pid); return; } ed._pp.push(pid); }
    else if (tasks.some(x => x.id === id)) change({ op: 'photo', id: pid, tid: id });
    else { db.del('p:' + pid); continue; }
    room--; added++;
  }
  drawPhotos(); if (!isNew) render();
  if (full) toast(tx('Mỗi việc giữ tối đa ' + MAX_PHOTOS + ' ảnh.', '每项工作最多保留' + MAX_PHOTOS + '张照片。'));
  else if (bad) toast(tx('Không đọc được ' + bad + ' ảnh.', bad + '张照片无法读取。'));
  else if (added && !isNew) toast(added > 1 ? tx('Đã thêm ' + added + ' ảnh.', '已添加' + added + '张照片。') : tx('Đã thêm ảnh.'));
}
function removePhoto(k) {
  const v = k.slice(2);
  db.del(k);
  if (ed._new) { ed._pp = ed._pp.filter(x => x !== v); return; }
  if (k[0] === 'p') { outbox = outbox.filter(o => !(o.op === 'photo' && o.id === v)); saveLocal(); drawSync(); return; }
  const t = tasks.find(x => x.id === ed.id); if (t) t.photos = t.photos.filter(x => x !== v);
  change({ op: 'unphoto', id: 'u' + v, tid: ed.id, file: v });
}

/* xem ảnh to */
const pv = { keys: [], i: 0, arm: false };
function openViewer(k) {
  pv.keys = photoKeys(); pv.i = Math.max(0, pv.keys.indexOf(k));
  $('#pv').hidden = false; lockScroll(true); showPv();
}
function closeViewer() { $('#pv').hidden = true; $('#pv-img').removeAttribute('src'); lockScroll(false); }
async function showPv() {
  const k = pv.keys[pv.i]; pv.arm = false;
  if (!k) return closeViewer();
  $('#pv-n').textContent = (pv.i + 1) + '/' + pv.keys.length + (k[0] === 'p' ? ' · ' + tx('chưa gửi', '未发送') : '');
  $('#pv-del').innerHTML = th('Xoá ảnh');
  $('#pv-prev').hidden = $('#pv-next').hidden = pv.keys.length < 2;
  const img = $('#pv-img'), m = $('#pv-msg');
  img.removeAttribute('src'); m.hidden = false; m.textContent = tx('Đang tải ảnh…');
  const src = await photoSrc(k);
  if (pv.keys[pv.i] !== k || $('#pv').hidden) return;
  if (src) { img.src = src; m.hidden = true; }
  else m.textContent = tx(navigator.onLine === false ? 'Cần có mạng để tải ảnh này lần đầu.' : 'Không tải được ảnh. Có thể ảnh đã bị xoá trên Google Drive.');
}
function stepPv(d) { if (pv.keys.length < 2) return; pv.i = (pv.i + d + pv.keys.length) % pv.keys.length; showPv(); }
$('#pv').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'pv-x') return closeViewer();
  if (b.id === 'pv-prev') return stepPv(-1);
  if (b.id === 'pv-next') return stepPv(1);
  if (b.id === 'pv-del') {
    if (!pv.arm) { pv.arm = true; b.textContent = tx('Bấm lần nữa để xoá'); return; }
    if (!ed) return closeViewer();
    removePhoto(pv.keys[pv.i]);
    pv.keys = photoKeys(); pv.i = Math.min(pv.i, pv.keys.length - 1);
    drawPhotos(); render(); toast(tx('Đã xoá ảnh.'));
    if (pv.keys.length) showPv(); else closeViewer();
  }
});
let tx0 = null;
$('#pv').addEventListener('touchstart', e => { tx0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
$('#pv').addEventListener('touchend', e => { if (tx0 === null) return; const dx = e.changedTouches[0].clientX - tx0; tx0 = null; if (Math.abs(dx) > 60) stepPv(dx < 0 ? 1 : -1); });
$('#f-photo').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addPhotos(f); });

/* ---------- bảng nhập ---------- */
let ed = null, delArm = false;
function recent(f, n) {
  const m = {}; for (const t of tasks) if (t[f]) m[t[f]] = (m[t[f]] || 0) + 1;
  return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n || 6).map(([k]) => k);
}
// nút chọn nhanh: hay dùng gần đây, thêm người giao / khu vực hay gặp (FAV) chưa có trong đó
const favs = f => { const r = recent(f); for (const v of FAV[f] || []) if (!r.some(x => canon(x) === canon(v))) r.push(v); return r; };
const chip = (g, k, l) => `<button type="button" class="chip" data-g="${g}" data-k="${k}" aria-pressed="false">${th(l)}</button>`;
const notesHtml = () => ed.notes.map(n => `<li>${uh(n.x, 'b')}${n.at ? '<small>' + esc(at2(n.at)) + '</small>' : ''}</li>`).join('');
const DEF = { due: () => add(TODAY, 3), pri: () => 'thuong', by: () => '', area: () => '' };
function lockScroll(on) { document.body.classList.toggle('lock', on || !$('#ov').hidden || !$('#ov2').hidden || !$('#cf').hidden || !$('#gate').hidden || !$('#pv').hidden); }
function openSheet(id) {
  const t = id && tasks.find(x => x.id === id);
  if (id && !t) return;
  ed = t ? JSON.parse(JSON.stringify(t)) : { ...BLANK, notes: [], photos: [], due: add(TODAY, 3), _new: true, _man: {}, _auto: {}, _open: false, _pp: [] };
  delArm = false;
  $('#ov').hidden = false; lockScroll(true);
  drawSheet();
  if (ed._new) $('#f-t').focus();
}
function closeSheet() {
  if (ed && ed._new) for (const p of ed._pp) db.del('p:' + p);   // huỷ việc mới thì bỏ luôn ảnh vừa chụp
  if (!$('#pv').hidden) closeViewer();
  $('#ov').hidden = true; ed = null; lockScroll(false);
}
function drawSheet() {
  const e = ed, nw = !!e._new;
  const rc = f => favs(f).map(v => `<button type="button" class="chip s" data-fill="${f}" data-v="${esc(v)}">${esc(v)}</button>`).join('');
  $('#sh-h').innerHTML = th(nw ? 'Ghi việc mới' : 'Chi tiết việc');
  const meta = pj([e.created ? pair('Ghi lúc ' + at2(e.created.replace('T', ' ')), '记录于 ' + at2(e.created.replace('T', ' '))) : pair('Ghi trực tiếp trong Google Sheet'), ...(e.done ? [pair('Xong ' + dm(e.done), dm(e.done) + '完成')] : [])], ' · ');
  $('#sh-b').innerHTML = `
 <textarea id="f-t" rows="${nw ? 3 : 2}" placeholder="${esc(tx('Việc gì cần làm?'))}" aria-label="${esc(tx('Nội dung việc'))}">${esc(e.t)}</textarea>
 ${!nw && zt(e.t) ? `<p class="hint zhv" id="f-zh">${esc('中文：' + zt(e.t))}</p>` : ''}
 ${nw ? `<p class="hint" id="f-err">${th('Gõ hoặc bấm micro trên bàn phím để nói, ví dụ: “Thay đèn kho thành phẩm mai gấp, quản đốc giao”. App tự nhận ra hạn, mức gấp, người giao, khu vực và loại việc.', '可打字或点键盘上的麦克风说话（请用越南语），例如：“Thay đèn kho thành phẩm mai gấp, quản đốc giao”。应用会自动识别期限、紧急程度、交办人、区域和类别。', 'b')}</p>
 <div class="sum" id="sum"></div>
 <div class="ph" id="ph"></div>
 <button type="button" class="btn wide big" id="sh-ok2">${th('Lưu việc')}</button>
 <button type="button" class="lnk" id="more" aria-expanded="${!!e._open}">${th('Sửa chi tiết')} ${ic('down')}</button>` : '<p class="hint warn" id="f-err" hidden></p>'}
 <div id="det"${nw && !e._open ? ' hidden' : ''}>
  ${nw ? '' : `<div id="dn"></div>
  <span class="lb">${th('Trạng thái')}</span><div class="chips">${Object.entries(ST).map(([k, l]) => chip('st', k, l)).join('')}</div>
  <div class="chips mt8" id="w-row">${Object.entries(WAIT).map(([k, l]) => chip('wait', k, l)).join('')}</div>
  <div id="dn-row"><label class="lb" for="f-done">${th('Ngày xong')}</label><input type="date" id="f-done" max="${TODAY}" value="${esc(e.done)}"></div>`}
  <label class="lb" for="f-due">${th('Hạn')}</label>
  <div class="chips">${DUE.map(([k, l]) => chip('due', k, l)).join('')}</div>
  <input type="date" id="f-due" class="mt8" value="${esc(e.due)}">
  <span class="lb">${th('Mức ưu tiên')}</span>
  <div class="chips">${Object.entries(PRI).map(([k, l]) => chip('pri', k, l)).join('')}</div>
  <span class="lb">${th('Loại việc')}</span>
  <div class="chips">${Object.keys(CAT).map(k => `<button type="button" class="chip c" data-g="cat" data-k="${k}" aria-pressed="false">${tile(k, 'xs')}${catH(k)}</button>`).join('')}</div>
  <label class="lb" for="f-by">${th('Người giao')}</label>
  <input id="f-by" type="text" value="${esc(e.by)}" placeholder="${esc(tx('VD: Quản đốc xưởng, tự phát hiện'))}" autocomplete="off">
  <div class="chips mt8">${rc('by')}</div>
  <label class="lb" for="f-area">${th('Khu vực / thiết bị')}</label>
  <input id="f-area" type="text" value="${esc(e.area)}" placeholder="${esc(tx('VD: Phòng máy nén, tủ điện DB-02'))}" autocomplete="off">
  <div class="chips mt8">${rc('area')}</div>
  ${nw ? `<p class="hint">${thr('App hay nhận sai một chữ nào đó? Dạy app trong <b>Cài đặt → Từ khoá riêng</b>.', '应用经常认错某个词？可在<b>设置 → 自定义关键词</b>中教它。', 'b')}</p>` : `<span class="lb">${th('Ảnh hiện trường')}</span>
  <div class="ph" id="ph"></div>
  <label class="lb" for="f-n">${th('Ghi chú cập nhật')}</label>
  <div class="nrow"><input id="f-n" type="text" placeholder="${esc(tx('VD: đã gọi nhà thầu, hẹn thứ năm'))}" autocomplete="off"><button type="button" class="btn" id="n-add">${th('Thêm')}</button></div>
  <ul class="notes" id="notes">${notesHtml()}</ul>
  <p class="meta">${th(meta)}</p>
  <button type="button" class="btn ghost danger wide" id="del">${th('Xoá việc này')}</button>`}
 </div>`;
  syncSheet(); drawPhotos();
}
function dueKey(d) { if (!d) return 'khong'; for (const [k, , n] of DUE) if (n !== null && d === add(TODAY, n)) return k; return ''; }
const sc = (i, t, a) => `<button type="button" class="sc${a ? ' auto' : ''}" data-more="1">${ic(i)}${esc(t)}</button>`;
function renderSum() {
  const s = $('#sum'); if (!s) return;
  const a = ed._auto || {}, L = [sc('cal', dueText(ed.due), a.due)];
  if (ed.pri !== 'thuong') L.push(sc('flag', tx(PRI[ed.pri]), a.pri));
  if (ed.by) L.push(sc('user', ed.by, a.by));
  if (ed.area) L.push(sc('pin', ed.area, a.area));
  const k = catOf(ed);
  if (k !== 'khac') L.push(`<button type="button" class="sc${ed.cat ? '' : ' auto'}" data-more="1">${tile(k, 'xs')}${esc(catT(k))}</button>`);
  s.innerHTML = L.join('');
}
function syncSheet() {
  const ck = catOf(ed);
  $('#sh-b').querySelectorAll('[data-g]').forEach(c => {
    const g = c.dataset.g, k = c.dataset.k;
    c.setAttribute('aria-pressed', String(g === 'due' ? dueKey(ed.due) === k : g === 'cat' ? ck === k : ed[g] === k));
  });
  const w = $('#w-row'); if (w) w.hidden = ed.st !== 'cho';
  const dr = $('#dn-row'); if (dr) { dr.hidden = ed.st !== 'xong'; const i = $('#f-done'); if (document.activeElement !== i) i.value = ed.done || ''; }
  const dn = $('#dn'); if (dn) { const d = dayP(ed.done || TODAY); dn.innerHTML = ed.st === 'xong' ? `<div class="dbar">${ic('check')}<span>${th('Đã xong ' + d.v, d.z + '已完成')}</span><button type="button" class="btn sm" id="reopen">${th('Chuyển về chưa làm')}</button></div>` : ''; }
  $('#f-due').value = ed.due || '';
  for (const f of ['by', 'area']) { const i = $('#f-' + f); if (i && document.activeElement !== i) i.value = ed[f]; }
  renderSum();
}
function autoFill() {
  const p = parse(ed.t); ed._auto = {};
  for (const f of ['due', 'pri', 'by', 'area']) {
    if (ed._man[f]) continue;
    if (p[f] !== undefined) { ed[f] = p[f]; ed._auto[f] = true; } else ed[f] = DEF[f]();
  }
}
function setSt(k) {
  if (k === 'cho' && ed.st !== 'cho') { ed.waitSince = TODAY; if (!ed.wait) ed.wait = 'khac'; }
  if (k === 'xong') { if (!ed.done) ed.done = TODAY; } else ed.done = '';
  ed.st = k;
}
function man(f) { if (ed._man) ed._man[f] = true; if (ed._auto) ed._auto[f] = false; }
function commit(msg) {
  const t = (ed.t || '').trim();
  if (!t) { const f = $('#f-t'); f.classList.add('err'); f.focus(); const m = $('#f-err'); m.hidden = false; m.textContent = tx('Ghi nội dung việc trước đã.'); m.className = 'hint warn'; return; }
  const isNew = !!ed._new, o = clean({ ...ed, t, by: ed.by.trim(), area: ed.area.trim() });
  o.cat = o.cat || detect(o.t, o.area);
  if (isNew) { o.id = uid(); o.created = stamp().replace(' ', 'T'); o.photos = []; tasks.push(o); }
  else { const i = tasks.findIndex(x => x.id === o.id); if (i >= 0) { o.photos = tasks[i].photos; tasks[i] = o; } else tasks.push(o); }
  change({ op: 'save', task: o });
  if (isNew) { for (const p of ed._pp) queue({ op: 'photo', id: p, tid: o.id }); ed._pp = []; saveLocal(); }
  closeSheet();
  if (isNew && tab === 'viec' && flt !== 'all') flt = 'all';
  render(); toast(tx(isNew ? 'Đã ghi việc.' : msg || 'Đã lưu thay đổi.'));
}

const ov = $('#ov');
ov.addEventListener('click', e => {
  if (e.target === ov) { closeSheet(); return; }
  const b = e.target.closest('button'); if (!b || !ed) return;
  if (b.id === 'sh-x') return closeSheet();
  if (b.id === 'sh-ok' || b.id === 'sh-ok2') return commit();
  if (b.id === 'reopen') { setSt('moi'); return commit('Đã chuyển về chưa làm.'); }
  if (b.id === 'ph-add') return $('#f-photo').click();
  if (b.dataset.ph) return openViewer(b.dataset.ph);
  if (b.id === 'more' || b.dataset.more) {
    ed._open = b.id === 'more' ? !ed._open : true; $('#det').hidden = !ed._open;
    const m = $('#more'); if (m) m.setAttribute('aria-expanded', String(ed._open));
    if (ed._open && b.dataset.more) $('#det').scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  if (b.dataset.g) {
    const g = b.dataset.g, k = b.dataset.k;
    if (g === 'due') { const d = DUE.find(x => x[0] === k); ed.due = d[2] === null ? '' : add(TODAY, d[2]); man('due'); }
    else if (g === 'st') setSt(k);
    else if (g === 'cat') ed.cat = k;
    else { ed[g] = k; man(g); }
    return syncSheet();
  }
  if (b.dataset.fill) { const f = b.dataset.fill; ed[f] = b.dataset.v; man(f); $('#f-' + f).value = b.dataset.v; return renderSum(); }
  if (b.id === 'n-add') {
    const i = $('#f-n'), v = i.value.trim(); if (!v) return i.focus();
    const n = { at: stamp(), x: v }; ed.notes.unshift(n);
    const t = tasks.find(x => x.id === ed.id);
    if (t) { t.notes.unshift({ ...n }); change({ op: 'save', task: t }); render(); }
    i.value = ''; $('#notes').innerHTML = notesHtml(); return;
  }
  if (b.id === 'del') {
    if (!delArm) { delArm = true; b.innerHTML = th('Bấm lần nữa để xoá'); return; }
    const i = tasks.findIndex(x => x.id === ed.id); if (i < 0) return closeSheet();
    const [gone] = tasks.splice(i, 1); change({ op: 'del', id: gone.id }); closeSheet(); render();
    toast(tx('Đã xoá việc.'), () => { tasks.splice(Math.min(i, tasks.length), 0, gone); change({ op: 'save', task: gone }); render(); });
  }
});
ov.addEventListener('input', e => {
  if (!ed) return; const id = e.target.id;
  if (id === 'f-t') { ed.t = e.target.value; e.target.classList.remove('err'); if (ed._new) { autoFill(); syncSheet(); } else renderSum(); }
  else if (id === 'f-by') { ed.by = e.target.value; man('by'); renderSum(); }
  else if (id === 'f-area') { ed.area = e.target.value; man('area'); syncSheet(); }
  else if (id === 'f-due') { ed.due = e.target.value; man('due'); syncSheet(); }
  else if (id === 'f-done') { let v = e.target.value; if (v > TODAY) v = e.target.value = TODAY; if (v) { ed.done = v; syncSheet(); } }
});
ov.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'f-n') { e.preventDefault(); $('#n-add').click(); }
});

/* ---------- cài đặt ---------- */
const ov2 = $('#ov2');
function openSet() {
  const u = apiUrl(), own = !!store.get(LS.api);
  $('#st-h').innerHTML = th('Cài đặt'); $('#st-x').innerHTML = th('Xong');
  $('#st-b').innerHTML = `
  <section class="sg" id="st-lang"><h3>Ngôn ngữ · 语言</h3><p>${th('Chọn cách hiện chữ trong app, báo cáo, chữ sao chép và file Excel.', null, 'b')}</p>
   <div class="chips" role="group" aria-label="Ngôn ngữ / 语言">${Object.entries(LANGS).map(([k, l]) => `<button type="button" class="chip" data-lang="${k}" aria-pressed="${lang === k}">${esc(l)}</button>`).join('')}</div></section>
  <section class="sg"><h3>${th('Đồng bộ với Google Sheet')}</h3><p id="st-sync"></p>
   <button type="button" class="btn ghost wide" id="st-now">${th('Đồng bộ ngay')}</button></section>
  ${kwHtml()}
  <section class="sg"><h3>${th('Đổi PIN')}</h3>
   <div class="pinrow">
    <input id="st-old" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="${esc(tx('PIN đang dùng'))}" autocomplete="off" aria-label="${esc(tx('PIN đang dùng'))}">
    <input id="st-new" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="${esc(tx('PIN mới (6 số)'))}" autocomplete="off" aria-label="${esc(tx('PIN mới'))}">
   </div>
   <p class="hint warn" id="st-perr" hidden></p>
   <button type="button" class="btn ghost wide" id="st-pin">${th('Đổi PIN')}</button></section>
  ${archHtml()}
  <section class="sg"><h3>${th('Khoá app')}</h3><p>${th('Lần mở sau phải nhập PIN. Việc chưa gửi vẫn được giữ.', null, 'b')}</p>
   <button type="button" class="btn ghost wide" id="st-lock">${th('Khoá ngay')}</button></section>
  <section class="sg"><h3>${th('Link Apps Script')}</h3><p class="url">${esc(u)}</p><p>${th(own ? 'Đã dán trên máy này.' : 'Lấy từ file config.js trên GitHub.')}</p>
   <button type="button" class="btn ghost wide" id="st-url">${th('Đổi link')}</button></section>
  <p class="meta">${th('Sổ việc ' + VER + ' · Dữ liệu nằm trong Google Sheet “Sổ việc” của bạn.', '工作记录 ' + VER + ' · 数据保存在你的Google表格“Sổ việc”中。', 'b')}</p>`;
  ov2.hidden = false; lockScroll(true); drawSync();
}
/* từ khoá riêng: danh sách + ô thêm mới */
const kwDraft = { k: '', f: 'area', v: '', cat: 'khac' };
function kwHtml() {
  const L = kws.map((x, i) => `<li><span class="kwt"><b>${esc(x.k)}</b> → ${esc(tx(KWF[x.f]))}: ${esc(x.f === 'cat' ? catT(x.v) : x.v)}</span><button type="button" class="kx" data-kwdel="${i}" aria-label="${esc(tx('Xoá từ khoá ' + x.k, '删除关键词 ' + x.k))}">${ic('x')}</button></li>`).join('');
  return `<section class="sg" id="st-kw"><h3>${th('Từ khoá riêng')}</h3>
   <p>${th('Dạy app hiểu cách bạn hay ghi. Câu có từ khoá thì app tự điền loại việc, người giao hoặc khu vực theo ý bạn.', null, 'b')}</p>
   ${L ? '<ul class="kwl">' + L + '</ul>' : `<p class="kwe">${th('Chưa có từ khoá nào. Ví dụ: “lò hơi” → Khu vực: Khu lò hơi · “anh Long” → Người giao: Trưởng ca · “PCCC” → Loại việc: Khác.', '还没有关键词。例如：“lò hơi” → 区域：Khu lò hơi · “anh Long” → 交办人：Trưởng ca · “PCCC” → 类别：其他。', 'b')}</p>`}
   <label class="lb" for="kw-k">${th('Khi câu có chữ')}</label>
   <input id="kw-k" type="text" placeholder="${esc(tx('VD: lò hơi'))}" autocomplete="off" maxlength="60" value="${esc(kwDraft.k)}">
   <span class="lb">${th('thì điền')}</span>
   <div class="chips" role="group" aria-label="${esc(tx('Điền vào'))}">${Object.entries(KWF).map(([k, l]) => `<button type="button" class="chip" data-kwf="${k}" aria-pressed="${kwDraft.f === k}">${th(l)}</button>`).join('')}</div>
   <div id="kw-vb">${kwVal()}</div>
   <p class="hint warn" id="kw-err" hidden></p>
   <button type="button" class="btn ghost wide" id="kw-add">${th('Thêm từ khoá')}</button>
   <p class="hint">${thr('Có thể sửa nhiều từ khoá cùng lúc trong Google Sheet, trang <b>TuKhoa</b>.', '也可在Google表格的<b>TuKhoa</b>页中一次修改多个关键词。', 'b')}</p></section>`;
}
function kwVal() {
  if (kwDraft.f === 'cat') return `<div class="chips mt8" role="group" aria-label="${esc(tx('Loại việc'))}">${Object.keys(CAT).map(k => `<button type="button" class="chip c" data-kwc="${k}" aria-pressed="${kwDraft.cat === k}">${tile(k, 'xs')}${catH(k)}</button>`).join('')}</div>`;
  const ph = esc(tx(kwDraft.f === 'by' ? 'Người giao là, VD: Phó giám đốc' : 'Khu vực là, VD: Khu lò hơi'));
  const rc = favs(kwDraft.f).map(v => `<button type="button" class="chip s" data-kwv="${esc(v)}">${esc(v)}</button>`).join('');
  return `<input id="kw-v" class="mt8" type="text" placeholder="${ph}" aria-label="${ph}" autocomplete="off" maxlength="200" value="${esc(kwDraft.v)}">${rc ? '<div class="chips mt8">' + rc + '</div>' : ''}`;
}
function kwRedraw() { const s = $('#st-kw'); if (s) s.outerHTML = kwHtml(); }
function kwClick(b) {
  const keep = () => { const k = $('#kw-k'), v = $('#kw-v'); if (k) kwDraft.k = k.value; if (v) kwDraft.v = v.value; };
  if (b.dataset.kwf) { keep(); if (kwDraft.f !== b.dataset.kwf) kwDraft.v = ''; kwDraft.f = b.dataset.kwf; document.querySelectorAll('[data-kwf]').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.kwf === kwDraft.f))); $('#kw-vb').innerHTML = kwVal(); return; }
  if (b.dataset.kwc) { kwDraft.cat = b.dataset.kwc; document.querySelectorAll('[data-kwc]').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.kwc === kwDraft.cat))); return; }
  if (b.dataset.kwv !== undefined) { $('#kw-v').value = b.dataset.kwv; return; }
  if (b.dataset.kwdel !== undefined) {
    const i = +b.dataset.kwdel, old = kws.slice(), gone = kws[i]; if (!gone) return;
    setKw(kws.filter((x, j) => j !== i), true); kwRedraw();
    toast(tx('Đã xoá từ khoá “' + gone.k + '”.', '已删除关键词“' + gone.k + '”。'), () => { setKw(old, true); kwRedraw(); });
    return;
  }
  if (b.id === 'kw-add') {
    keep();
    const k = kwDraft.k.trim(), v = kwDraft.f === 'cat' ? kwDraft.cat : kwDraft.v.trim(), er = $('#kw-err');
    const bad = m => { er.hidden = false; er.textContent = m; };
    if (keyOf(k).n < 2) { bad(tx('Ghi từ khoá trước đã (ít nhất 2 chữ cái).')); return $('#kw-k').focus(); }
    if (!v) { bad(tx(kwDraft.f === 'by' ? 'Ghi người giao muốn điền.' : 'Ghi khu vực muốn điền.')); return $('#kw-v').focus(); }
    const same = x => x.f === kwDraft.f && canon(x.k) === canon(k);
    const had = kws.some(same);
    setKw([...kws.filter(x => !same(x)), { k, f: kwDraft.f, v }], true);
    kwDraft.k = ''; kwDraft.v = ''; kwRedraw();
    toast(had ? tx('Đã sửa từ khoá “' + k + '”.', '已修改关键词“' + k + '”。') : tx('Đã thêm từ khoá “' + k + '”.', '已添加关键词“' + k + '”。'));
  }
}
function archHtml() {
  const A = archInfo(), Y = +TODAY.slice(0, 4);
  const yl = archYears.map(y => '<b>LuuTru_' + y + '</b>').join(', ');
  const have = archYears.length ? '<p>' + thr('Đã có trong Sheet: ' + yl + '.', '表格中已有：' + yl + '。') + '</p>' : '';
  const btn = A.n ? `<button type="button" class="btn ghost wide" id="st-arch-go" data-arch="${A.year}">${th('Chuyển ' + A.n + ' việc đã xong đến hết năm ' + A.year, '转移' + A.year + '年底前已完成的' + A.n + '项工作')}</button>`
    : `<p>${A.year === Y ? th('Không còn việc đã xong nào cần lưu trữ.') : th('Chưa có việc nào cần lưu trữ. Từ tháng 12 sẽ có nút lưu trữ năm ' + Y + '.', '暂时没有需要归档的工作。12月起会出现' + Y + '年归档按钮。', 'b')}</p>`;
  return `<section class="sg" id="st-arch"><h3>${th('Lưu trữ cuối năm')}</h3>
   <p>${thr('Chuyển việc đã xong sang trang <b>LuuTru_&lt;năm&gt;</b> trong Google Sheet để app luôn nhẹ. Việc chưa xong giữ nguyên. Báo cáo năm cũ vẫn xem được.', '把已完成的工作转到Google表格的<b>LuuTru_&lt;年&gt;</b>页，让应用保持轻快。未完成的工作保持不变，旧年报告仍可查看。', 'b')}</p>
   ${have}${btn}<p class="hint warn" id="st-aerr" hidden></p></section>`;
}
async function doArchive(b) {
  const y = +b.dataset.arch, er = $('#st-aerr');
  if (!b.dataset.arm) { b.dataset.arm = '1'; b.innerHTML = th('Bấm lần nữa để chuyển sang LuuTru'); return; }
  b.disabled = true; b.innerHTML = th('Đang chuyển…'); er.hidden = true;
  const fail = m => { b.disabled = false; delete b.dataset.arm; b.innerHTML = th('Thử lại'); er.hidden = false; er.textContent = m; };
  await sync(false);
  if (!token) return;
  if (outbox.length) return fail(tx('Còn thay đổi chưa gửi lên Google Sheet. Cần có mạng để lưu trữ.'));
  try {
    const r = await call('archive', { year: y });
    if (r.auth) return needPin(tx('Hãy nhập lại PIN.'));
    if (!r.ok) return fail(r.error ? srv(r.error) : tx('Apps Script báo lỗi.'));
    if (Array.isArray(r.archives)) setArch(r.archives);
    for (const k in r.years || {}) { delete ARCH[k]; db.del('a:' + k); }
    await sync(true);
    toast(r.moved ? tx('Đã chuyển ' + r.moved + ' việc sang trang lưu trữ.', '已将' + r.moved + '项工作转到归档页。') : tx('Không có việc nào cần chuyển.'));
    if (!ov2.hidden) { const s = $('#st-arch'); s.outerHTML = archHtml(); }
  } catch (e) { fail(e.message); }
}
function closeSet() { ov2.hidden = true; lockScroll(false); }
ov2.addEventListener('click', async e => {
  if (e.target === ov2) return closeSet();
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'st-x') return closeSet();
  if (b.id === 'st-now') { await sync(true); toast(tx(sstate === 'ok' ? 'Đã đồng bộ xong.' : 'Chưa đồng bộ được.')); return; }
  if (b.dataset.lang) { setLang(b.dataset.lang); render(); openSet(); $('#st-lang').scrollIntoView({ block: 'start' }); return; }
  if (b.id === 'st-lock') {
    const t = token; setToken(''); closeSet(); gate('enter');
    if (t) call('logout', { token: t }).catch(() => {});
    return;
  }
  if (b.id === 'st-url') { closeSet(); return gate('url'); }
  if (b.dataset.arch) return doArchive(b);
  if (b.closest('#st-kw')) return kwClick(b);
  if (b.id === 'st-pin') {
    const o = $('#st-old').value.trim(), n = $('#st-new').value.trim(), er = $('#st-perr');
    const bad = m => { er.hidden = false; er.textContent = m; };
    if (!/^\d{6}$/.test(o)) return bad(tx('PIN đang dùng phải gồm 6 chữ số.'));
    if (!/^\d{6}$/.test(n)) return bad(tx('PIN mới phải gồm 6 chữ số.'));
    if (o === n) return bad(tx('PIN mới đang giống PIN cũ.'));
    b.disabled = true; er.hidden = true;
    try {
      const r = await call('changePin', { old: o, pin: n });
      if (r.auth) { closeSet(); return needPin(tx('Hãy nhập lại PIN.')); }
      if (!r.ok) return bad(r.error ? srv(r.error) : tx('Chưa đổi được PIN.'));
      $('#st-old').value = ''; $('#st-new').value = ''; toast(tx('Đã đổi PIN.'));
    } catch (err) { bad(err.message); } finally { b.disabled = false; }
  }
});

ov2.addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.target.id === 'kw-k' || e.target.id === 'kw-v')) { e.preventDefault(); kwClick($('#kw-add')); }
});

/* ---------- màn hình PIN ---------- */
const gs = { mode: '', pin: '', first: '', busy: false };
const PINMODE = { create: 1, confirm: 1, enter: 1 };
const okUrl = u => /^https:\/\/script\.google\.com\/(a\/macros\/[^/\s]+|macros)\/s\/[\w-]+\/exec$/.test(u);
function gate(mode, msg, shake) {
  gs.mode = mode; gs.pin = ''; gs.busy = false;
  if (mode === 'create') gs.first = '';
  const logo = `<div class="glogo">${ic('book')}</div>`;
  const keys = `<div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join('')}<span></span><button type="button" data-k="0">0</button><button type="button" class="nb" data-k="x" aria-label="${esc(tx('Xoá số vừa nhập'))}">${ic('back')}</button></div>`;
  const lsw = `<div class="glang" role="group" aria-label="Ngôn ngữ / 语言">${Object.entries(LANGS).map(([k, l]) => `<button type="button" data-glang="${k}" aria-pressed="${lang === k}">${esc(l)}</button>`).join('')}</div>`;
  const pinBox = (h, p, foot) => `${logo}<h2>${th(h, null, 'b')}</h2><p class="gp">${th(p, null, 'b')}</p><div class="dots${shake ? ' shake' : ''}" id="dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div><p class="gerr" id="gerr" role="status">${esc(msg || '')}</p>${keys}${foot || ''}${lsw}`;
  let h = '';
  if (mode === 'url') {
    const back = !!apiUrl();
    h = `${logo}<h2>${th('Nối với Google Sheet', null, 'b')}</h2><p class="gp">${thr('Dán link Ứng dụng web của Apps Script (link có đuôi <b>/exec</b>).', '粘贴Apps Script网页应用链接（以<b>/exec</b>结尾）。', 'b')}</p>
     <input id="g-in" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(apiUrl())}" aria-label="${esc(tx('Link Apps Script'))}">
     <p class="gerr" id="gerr" role="status">${esc(msg || '')}</p>
     <button type="button" class="btn wide big" id="g-go">${th('Tiếp tục')}</button>
     ${back ? `<button type="button" class="btn ghost wide" id="g-cancel">${th('Quay lại')}</button>` : ''}
     <p class="hint">${th('Lấy link trong Apps Script: Triển khai → Quản lý bài triển khai (Manage deployments) → Ứng dụng web.', '在Apps Script中获取链接：部署 → 管理部署（Manage deployments）→ 网页应用。', 'b')}</p>${lsw}`;
  } else if (mode === 'load') {
    h = `${logo}<h2>${th('Sổ việc')}</h2><p class="gp">${th('Đang kết nối Google Sheet…', null, 'b')}</p>`;
  } else if (mode === 'fail') {
    h = `${logo}<h2>${th('Chưa kết nối được', null, 'b')}</h2><div class="gfail"><p class="gp">${esc(msg || '')}</p></div>
     <button type="button" class="btn wide big" id="g-retry">${th('Thử lại')}</button>
     <button type="button" class="btn ghost wide" id="g-url">${th('Đổi link Apps Script')}</button>`;
  } else if (mode === 'create') {
    h = pinBox('Tạo PIN 6 số', 'PIN dùng để mở Sổ việc. Chỉ bạn biết.');
  } else if (mode === 'confirm') {
    h = pinBox('Nhập lại PIN', 'Nhập lại 6 số vừa tạo cho chắc.');
  } else if (mode === 'enter') {
    h = pinBox('Nhập PIN', 'Mở Sổ việc', `<p class="hint">${thr('Quên PIN: mở Apps Script, chọn hàm <b>resetPin</b> rồi bấm Chạy. Việc đã ghi vẫn giữ nguyên.', '忘记PIN：打开Apps Script，选择函数<b>resetPin</b>后点运行。已记录的工作不会丢失。', 'b')}</p>`);
  }
  $('#gbox').innerHTML = h;
  $('#toast').hidden = true;
  $('#gate').hidden = false; $('#app').inert = true; $('#app').setAttribute('aria-hidden', 'true'); lockScroll(true);
  if (mode === 'url') setTimeout(() => { const i = $('#g-in'); if (i) i.focus(); }, 50);
}
function dots() { document.querySelectorAll('#dots i').forEach((d, i) => d.classList.toggle('on', i < gs.pin.length)); }
function gmsg(m, err) { const g = $('#gerr'); if (g) { g.textContent = m || ''; g.style.color = err === false ? 'rgba(255,255,255,.8)' : ''; } }
function key(k) {
  if (gs.busy || !PINMODE[gs.mode]) return;
  if (k === 'x') gs.pin = gs.pin.slice(0, -1); else if (gs.pin.length < 6) gs.pin += k;
  gmsg('');
  dots();
  if (gs.pin.length === 6) { gs.busy = true; setTimeout(submitPin, 120); }
}
async function submitPin() {
  const p = gs.pin, mode = gs.mode;
  if (mode === 'create') { gs.first = p; return gate('confirm'); }
  if (mode === 'confirm' && p !== gs.first) return gate('create', tx('Hai lần nhập không khớp. Tạo lại nhé.'), true);
  gmsg(tx('Đang kiểm tra…'), false);
  document.querySelectorAll('.keys button').forEach(b => { b.disabled = true; });
  try {
    const r = await call(mode === 'confirm' ? 'setPin' : 'login', { pin: p });
    if (r.ok && r.token) { setToken(r.token); return enterApp(); }
    if (mode === 'confirm' && /đã được tạo/i.test(r.error || '')) return gate('enter', srv(r.error));
    pinFail(r.error ? srv(r.error) : tx('Không mở được.'));
  } catch (e) { pinFail(e.message); }
}
function pinFail(m) {
  gs.busy = false; gs.pin = ''; dots();
  document.querySelectorAll('.keys button').forEach(b => { b.disabled = false; });
  const d = $('#dots'); if (d) { d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); }
  gmsg(m);
}
function saveUrl() {
  const u = ($('#g-in').value || '').trim();
  if (!okUrl(u)) return gmsg(tx(/\/dev$/.test(u) ? 'Đây là link thử (/dev). Hãy dùng link có đuôi /exec.' : 'Link chưa đúng. Link phải bắt đầu bằng https://script.google.com/ và kết thúc bằng /exec.'));
  if (u !== apiUrl()) setToken('');
  if (u === CFG.apiUrl) store.del(LS.api); else store.set(LS.api, u);
  boot();
}
function showApp() {
  $('#gate').hidden = true; $('#app').inert = false; $('#app').removeAttribute('aria-hidden'); lockScroll(false);
  render();
}
function enterApp() { showApp(); sync(true); }
async function needPin(msg) {
  setToken(''); closeSheet(); closeSet(); gate('load');
  try {
    const r = await call('status');
    if (!r.ok) throw new Error(r.error ? srv(r.error) : tx('Apps Script báo lỗi.'));
    gate(r.hasPin ? 'enter' : 'create', r.hasPin ? msg : tx('Chưa có PIN trên Apps Script. Hãy tạo PIN mới.'));
  } catch (e) { gate('fail', e.message); }
}
async function boot() {
  if (!apiUrl()) return gate('url');
  if (token) { showApp(); sync(true); return; }
  gate('load');
  try {
    const r = await call('status');
    if (!r.ok) throw new Error(r.error ? srv(r.error) : tx('Apps Script báo lỗi.'));
    gate(r.hasPin ? 'enter' : 'create');
  } catch (e) { gate('fail', e.message); }
}
$('#gate').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.k !== undefined) return key(b.dataset.k);
  if (b.dataset.glang) { const m = gs.mode, v = $('#g-in') ? $('#g-in').value : null; setLang(b.dataset.glang); gate(m); if (v !== null && $('#g-in')) $('#g-in').value = v; return; }
  if (b.id === 'g-go') return saveUrl();
  if (b.id === 'g-retry' || b.id === 'g-cancel') return boot();
  if (b.id === 'g-url') return gate('url');
});
$('#gate').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'g-in') { e.preventDefault(); saveUrl(); } });

/* ---------- sự kiện chung ---------- */
document.addEventListener('click', async e => {
  if (ov.contains(e.target) || ov2.contains(e.target) || $('#cf').contains(e.target) || $('#gate').contains(e.target) || $('#pv').contains(e.target)) return;
  const b = e.target.closest('button,[data-act]'); if (!b) return;
  if (b.id === 'fab') return openSheet();
  if (b.id === 'gbtn') return openSet();
  if (b.id === 'retry') { sstate = 'sync'; renderViec(); return sync(true); }
  if (b.id === 'sbtn') { const q = $('#q'); q.hidden = !q.hidden; if (q.hidden) { q.value = ''; renderViec(); } else q.focus(); return; }
  if (b.dataset.tab) return show(b.dataset.tab);
  if (b.dataset.f) { flt = b.dataset.f; return renderViec(); }
  if (b.dataset.go === 'arch') { openSet(); const a = $('#st-arch'); if (a) a.scrollIntoView({ block: 'start' }); return; }
  if (b.id === 'arch-retry') { for (const y in ARCH) if (ARCH[y] === 'fail') delete ARCH[y]; return renderReport(); }
  if (b.dataset.rp) { const [m, o] = b.dataset.rp.split('|'); rp = { mode: m, off: +o }; return show('bc'); }
  if (b.dataset.mode) { rp = { mode: b.dataset.mode, off: 0 }; return renderReport(); }
  if (b.dataset.nav) { rp.off = Math.min(0, rp.off + (+b.dataset.nav)); return renderReport(); }
  if (b.id === 'xlsx') return exportXlsx();
  if (b.id === 'copy') {
    const txt = reportText();
    try { await navigator.clipboard.writeText(txt); toast(tx('Đã sao chép báo cáo.')); }
    catch (err) { const a = $('#copytxt'); a.hidden = false; a.value = txt; a.focus(); a.select(); toast(tx('Chạm giữ trong ô chữ bên dưới để sao chép.')); }
    return;
  }
  const r = b.closest('[data-id]'); if (!r) return;
  if (b.dataset.act === 'chk') return askDone(r.dataset.id, r);
  if (b.dataset.act === 'open') return openSheet(r.dataset.id);
});
document.addEventListener('keydown', e => {
  if (!$('#gate').hidden) {
    if (PINMODE[gs.mode] && /^\d$/.test(e.key)) { e.preventDefault(); key(e.key); }
    else if (PINMODE[gs.mode] && e.key === 'Backspace') { e.preventDefault(); key('x'); }
    return;
  }
  if (!$('#pv').hidden) {
    if (e.key === 'Escape') closeViewer(); else if (e.key === 'ArrowLeft') stepPv(-1); else if (e.key === 'ArrowRight') stepPv(1);
    return;
  }
  if (e.key === 'Escape') { if (!$('#cf').hidden) return closeCf(); if (ed) return closeSheet(); if (!ov2.hidden) return closeSet(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-act=open]') && e.target.tagName !== 'BUTTON') {
    e.preventDefault(); const r = e.target.closest('[data-id]'); if (r) openSheet(r.dataset.id);
  }
});
$('#q').addEventListener('input', renderViec);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !$('#gate').hidden) return;
  if (!ed) render();
  if (Date.now() - lastTry > 15000) sync(true);
});
window.addEventListener('online', () => { if (token && $('#gate').hidden) sync(true); });
setInterval(() => { if (token && outbox.length && !syncing && $('#gate').hidden) sync(false); }, 30000);

// Mở app khi không có mạng: sw.js giữ sẵn các file giao diện trên máy.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* không sao, app vẫn chạy khi có mạng */ }); });
}

// cho bài chạy thử (tests/) gọi thẳng phần hiểu câu gõ
window.SoViecTest = { parse, detect, today: d => { if (d) TODAY = d; return TODAY; }, miss: () => [...MISS], lang: () => lang };

setLang(lang);
boot();
})();
