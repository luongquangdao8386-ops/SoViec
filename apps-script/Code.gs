/**
 * Sổ việc – phần Apps Script (Phiên 5.1: dịch nội dung việc sang tiếng Trung – trang "DichTrung")
 *
 * Dán TOÀN BỘ file này vào Apps Script của Google Sheet "Sổ việc"
 * (Tiện ích mở rộng → Apps Script), thay hết nội dung cũ, rồi bấm Lưu.
 *
 * - setup()     : tạo trang "Viec", thêm cột "Ảnh" ở cuối nếu chưa có, tạo thư mục Drive
 *                 "Sổ việc – Ảnh". Chạy 1 lần để cấp quyền (Phiên 2 cần thêm quyền Google Drive).
 *                 Chạy lại không sao: dữ liệu và thứ tự cột cũ giữ nguyên.
 * - resetPin()  : khi QUÊN PIN – chạy hàm này, lần mở app sau sẽ được tạo PIN mới.
 * - luuTruNamCu(): chuyển việc đã xong của các năm trước sang trang LuuTru_<năm> (app cũng có nút này).
 * - Trang "TuKhoa" (Phiên 3): từ khoá riêng giúp app nhận đúng loại việc, người giao, khu vực.
 *   App tự tạo trang này khi bạn thêm từ khoá đầu tiên. Sửa trực tiếp trong Sheet cũng được.
 * - Trang "DichTrung" (Phiên 5.1): bản dịch tiếng Trung của nội dung việc, người giao, khu vực, ghi chú
 *   (Google Dịch tự dịch, 2 cột: Tiếng Việt · 中文). Dịch sai thì sửa cột 中文, lần mở app sau sẽ thấy.
 * - thuDich()   : chạy thử Google Dịch (và cấp quyền nếu Google hỏi).
 *
 * Triển khai (Deploy) → Bài triển khai mới (New deployment) → Ứng dụng web (Web app)
 *   Thực thi với tư cách: Tôi (Me) · Người có quyền truy cập: Bất kỳ ai (Anyone)
 * Sửa code về sau: Quản lý bài triển khai → bút chì → Phiên bản mới → link /exec giữ nguyên.
 */

const SHEET_NAME = 'Viec';
const TZ = 'Asia/Ho_Chi_Minh';
const TOKEN_DAYS = 180;   // máy đã nhập đúng PIN được nhớ 180 ngày
const MAX_FAIL = 5;       // sai PIN 5 lần liên tiếp
const LOCK_MIN = 15;      // thì khoá 15 phút
const PHOTO_HEAD = 'Ảnh';            // cột giữ link ảnh, nằm sau các cột cũ (tìm theo tiêu đề)
const PHOTO_DIR = 'Sổ việc – Ảnh';   // thư mục Google Drive chứa ảnh
const MAX_PHOTOS = 12;               // tối đa ảnh cho một việc
const ARCH_PREFIX = 'LuuTru_';       // trang lưu trữ: LuuTru_2026, LuuTru_2027…
const WORD_SHEET = 'TuKhoa';         // từ khoá riêng (Phiên 3)
const WORD_HEAD = ['Từ khoá', 'Áp vào', 'Ghi thành'];
const WORD_FIELDS = { cat: 'Loại việc', by: 'Người giao', area: 'Khu vực' };
const MAX_WORDS = 300;
const ZH_SHEET = 'DichTrung';        // bản dịch tiếng Trung (Phiên 5.1)
const ZH_HEAD = ['Tiếng Việt', '中文'];
const MAX_ZH = 8000;                 // số dòng dịch gửi về app tối đa
const ZH_BATCH = 30;                 // số câu dịch tối đa mỗi lần app hỏi

// [khoá trong app, tiêu đề cột trong Sheet] – KHÔNG đổi thứ tự cột
const COLS = [
  ['id', 'Mã'],
  ['t', 'Nội dung'],
  ['by', 'Người giao'],
  ['area', 'Khu vực / thiết bị'],
  ['cat', 'Loại việc'],
  ['due', 'Hạn'],
  ['pri', 'Ưu tiên'],
  ['st', 'Trạng thái'],
  ['wait', 'Lý do chờ'],
  ['waitSince', 'Ngày bắt đầu chờ'],
  ['created', 'Ngày ghi'],
  ['done', 'Ngày xong'],
  ['notes', 'Ghi chú cập nhật'],
  ['updated', 'Sửa lần cuối']
];

// Trong Sheet ghi chữ tiếng Việt cho dễ đọc, trong app dùng mã
const LABELS = {
  cat: { dien: 'Điện', den: 'Chiếu sáng', nuoc: 'Nước', khi: 'Khí nén', hvac: 'Điều hoà, thông gió', may: 'Máy móc', giay: 'Giấy tờ, mua sắm', khac: 'Khác' },
  pri: { gap: 'Gấp', thuong: 'Thường', thap: 'Khi rảnh' },
  st: { moi: 'Mới', lam: 'Đang làm', cho: 'Chờ', xong: 'Xong' },
  wait: { 'vat-tu': 'Chờ vật tư', 'nha-thau': 'Chờ nhà thầu', duyet: 'Chờ duyệt', khac: 'Chờ việc khác' }
};
const DATE_KEYS = ['due', 'waitSince', 'done'];

/* ---------------- cổng nhận yêu cầu ---------------- */

function doGet() {
  return ContentService.createTextOutput('Sổ việc: Apps Script đang chạy. Mở app trên GitHub Pages để dùng.');
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return out_({ ok: false, error: 'Yêu cầu không hợp lệ.' });
  }
  try {
    const p = PropertiesService.getScriptProperties();
    switch (req.action) {
      case 'status': return out_({ ok: true, hasPin: !!p.getProperty('PIN_HASH'), version: 4 });
      case 'setPin': return out_(setPin_(req.pin));
      case 'login': return out_(login_(req.pin));
    }
    if (!checkToken_(req.token)) return out_({ ok: false, auth: true, error: 'Cần nhập lại PIN.' });
    switch (req.action) {
      case 'list': return out_({ ok: true, tasks: listTasks_(), archives: archiveYears_(), words: listWords_(), zh: listZh_() });
      case 'save': return out_({ ok: true, task: saveTask_(req.task) });
      case 'delete': deleteTask_(req.id); return out_({ ok: true });
      case 'addPhoto': return out_(addPhoto_(req.id, req.pid, req.data));
      case 'delPhoto': return out_(delPhoto_(req.id, req.file));
      case 'photo': return out_({ ok: true, data: getPhotos_(req.files) });
      case 'archive': return out_(archive_(req.year));
      case 'listArchive': return out_({ ok: true, tasks: listArchive_(req.year) });
      case 'saveWords': return out_({ ok: true, words: saveWords_(req.words) });
      case 'translate': return out_(translate_(req.texts));
      case 'changePin': return out_(changePin_(req.old, req.pin));
      case 'logout': p.deleteProperty('TOK_' + req.token); return out_({ ok: true });
    }
    return out_({ ok: false, error: 'Không rõ yêu cầu: ' + req.action });
  } catch (err) {
    // bad: lỗi do dữ liệu gửi lên (app bỏ qua thay đổi đó); không có bad: lỗi tạm thời (app gửi lại sau)
    return out_({ ok: false, bad: !!(err && err.bad), error: String((err && err.message) || err) });
  }
}

function bad_(msg) {
  const e = new Error(msg);
  e.bad = true;
  return e;
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- PIN ---------------- */

function hash_(pin, salt) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pin, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(b);
}

function validPin_(pin) {
  return /^\d{6}$/.test(String(pin || ''));
}

function setPin_(pin) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const p = PropertiesService.getScriptProperties();
    if (p.getProperty('PIN_HASH')) return { ok: false, error: 'PIN đã được tạo. Hãy nhập PIN.' };
    if (!validPin_(pin)) return { ok: false, error: 'PIN phải gồm đúng 6 chữ số.' };
    const salt = Utilities.getUuid();
    p.setProperties({ PIN_SALT: salt, PIN_HASH: hash_(pin, salt) });
    setupSheet_();
    return { ok: true, token: newToken_() };
  } finally {
    lock.releaseLock();
  }
}

function login_(pin) {
  const c = CacheService.getScriptCache();
  const fails = Number(c.get('PIN_FAIL') || 0);
  const lockedMsg = 'Nhập sai quá ' + MAX_FAIL + ' lần. Thử lại sau ' + LOCK_MIN + ' phút.';
  if (fails >= MAX_FAIL) return { ok: false, error: lockedMsg };
  const p = PropertiesService.getScriptProperties();
  const h = p.getProperty('PIN_HASH');
  if (!h) return { ok: false, error: 'Chưa có PIN. Hãy tạo PIN.' };
  if (!validPin_(pin) || hash_(pin, p.getProperty('PIN_SALT')) !== h) {
    c.put('PIN_FAIL', String(fails + 1), LOCK_MIN * 60);
    const left = MAX_FAIL - fails - 1;
    return { ok: false, error: left > 0 ? 'Sai PIN. Còn ' + left + ' lần thử.' : lockedMsg };
  }
  c.remove('PIN_FAIL');
  return { ok: true, token: newToken_() };
}

function changePin_(oldPin, pin) {
  const p = PropertiesService.getScriptProperties();
  if (!validPin_(oldPin) || hash_(oldPin, p.getProperty('PIN_SALT')) !== p.getProperty('PIN_HASH')) {
    return { ok: false, error: 'PIN hiện tại không đúng.' };
  }
  if (!validPin_(pin)) return { ok: false, error: 'PIN mới phải gồm đúng 6 chữ số.' };
  const salt = Utilities.getUuid();
  p.setProperties({ PIN_SALT: salt, PIN_HASH: hash_(pin, salt) });
  return { ok: true };
}

function newToken_() {
  const p = PropertiesService.getScriptProperties();
  const now = Date.now();
  const all = p.getProperties();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('TOK_') === 0 && Number(all[k]) < now) p.deleteProperty(k);
  });
  const t = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  p.setProperty('TOK_' + t, String(now + TOKEN_DAYS * 864e5));
  return t;
}

function checkToken_(t) {
  if (!t || !/^[a-f0-9]{64}$/.test(t)) return false;
  const v = PropertiesService.getScriptProperties().getProperty('TOK_' + t);
  return !!v && Number(v) > Date.now();
}

/** QUÊN PIN: chọn hàm resetPin ở thanh trên cùng rồi bấm Chạy. Việc đã ghi vẫn giữ nguyên. */
function resetPin() {
  const p = PropertiesService.getScriptProperties();
  const all = p.getProperties();
  Object.keys(all).forEach(function (k) {
    if (k === 'PIN_HASH' || k === 'PIN_SALT' || k.indexOf('TOK_') === 0) p.deleteProperty(k);
  });
  CacheService.getScriptCache().remove('PIN_FAIL');
}

/* ---------------- Google Sheet ---------------- */

/**
 * Tạo trang "Viec" có tiêu đề cột, thêm cột "Ảnh" ở cuối nếu chưa có, tạo thư mục ảnh trên Drive.
 * Chạy 1 lần từ trình sửa để cấp quyền; chạy lại không sao (không đụng tới dữ liệu và cột cũ).
 */
function setup() {
  const sh = setupSheet_();
  photoFolder_();
  return sh;
}

function setupSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME, 0);
  const head = COLS.map(function (c) { return c[1]; });
  const first = sh.getRange(1, 1, 1, head.length).getValues()[0].join('');
  if (!first) {
    sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@').setVerticalAlignment('top');
    sh.getRange(1, 1, 1, head.length).setValues([head])
      .setFontWeight('bold').setBackground('#262b33').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    [90, 320, 140, 160, 140, 95, 80, 90, 120, 120, 130, 95, 320, 130]
      .forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  }
  photoCol_(sh, true);
  return sh;
}

function sheet_() {
  return SpreadsheetApp.getActive().getSheetByName(SHEET_NAME) || setupSheet_();
}

function listTasks_() {
  const sh = sheet_();
  return readRows_(sh, true);
}

/** Đọc các việc trong một trang (Viec hoặc LuuTru_…). fixIds: thêm mã cho dòng gõ tay. */
function readRows_(sh, fixIds) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const pc = photoCol_(sh, false);
  const w = Math.max(COLS.length, pc);
  const vals = sh.getRange(2, 1, n, w).getDisplayValues();
  const res = [];
  vals.forEach(function (r, i) {
    if (!String(r[0]).trim() && !String(r[1]).trim()) return;   // dòng trống
    if (!String(r[0]).trim()) {                                   // dòng tự gõ trong Sheet, chưa có mã
      r[0] = 'r' + Date.now().toString(36) + i;
      if (fixIds) sh.getRange(i + 2, 1).setNumberFormat('@').setValue(r[0]);
    }
    const t = fromRow_(r);
    t.photos = pc ? parsePhotos_(r[pc - 1]) : [];
    res.push(t);
  });
  return res;
}

function saveTask_(t) {
  if (!t || !/^[\w-]{1,40}$/.test(String(t.id || ''))) throw bad_('Mã việc không hợp lệ.');
  if (!String(t.t || '').trim()) throw bad_('Thiếu nội dung việc.');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = sheet_();
    const v = toValues_(t);
    const row = COLS.map(function (c) { return safe_(v[c[0]]); });
    const found = findRow_(sh, t.id);
    const at = found || sh.getLastRow() + 1;
    sh.getRange(at, 1, 1, row.length).setNumberFormat('@').setValues([row]);
    const res = fromRow_(COLS.map(function (c) { return v[c[0]]; }));
    // Cột Ảnh chỉ do addPhoto/delPhoto sửa. Riêng dòng mới (ví dụ hoàn tác xoá) thì ghi lại ảnh cũ.
    const pc = photoCol_(sh, true);
    if (found) {
      res.photos = parsePhotos_(sh.getRange(at, pc).getDisplayValue());
    } else {
      res.photos = cleanIds_(t.photos);
      if (res.photos.length) sh.getRange(at, pc).setNumberFormat('@').setValue(photoText_(res.photos));
    }
    return res;
  } finally {
    lock.releaseLock();
  }
}

function deleteTask_(id) {
  if (!id) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = sheet_();
    const n = sh.getLastRow() - 1;
    if (n < 1) return;
    const ids = sh.getRange(2, 1, n, 1).getDisplayValues();
    for (let i = ids.length - 1; i >= 0; i--) {
      if (ids[i][0] === id) sh.deleteRow(i + 2);
    }
  } finally {
    lock.releaseLock();
  }
}

function findRow_(sh, id) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const ids = sh.getRange(2, 1, n, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) if (ids[i][0] === id) return i + 2;
  return 0;
}

/* ---------------- ảnh hiện trường (Google Drive) ---------------- */

/** Số cột "Ảnh" (tìm theo tiêu đề ở dòng 1). create: chưa có thì thêm vào sau cột cuối cùng. */
function photoCol_(sh, create) {
  const last = sh.getLastColumn();
  if (last > 0) {
    const head = sh.getRange(1, 1, 1, last).getDisplayValues()[0];
    for (let i = COLS.length; i < head.length; i++) if (String(head[i]).trim() === PHOTO_HEAD) return i + 1;
  }
  if (!create) return 0;
  const c = Math.max(last, COLS.length) + 1;
  sh.getRange(1, c).setValue(PHOTO_HEAD)
    .setFontWeight('bold').setBackground('#262b33').setFontColor('#ffffff');
  sh.getRange(2, c, Math.max(1, sh.getMaxRows() - 1), 1).setNumberFormat('@').setVerticalAlignment('top');
  sh.setColumnWidth(c, 320);
  return c;
}

function photoFolder_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('PHOTO_DIR');
  if (id) {
    try {
      const f = DriveApp.getFolderById(id);
      if (!f.isTrashed()) return f;
    } catch (err) { /* thư mục đã bị xoá hẳn: tạo lại */ }
  }
  const it = DriveApp.getFoldersByName(PHOTO_DIR);
  let f = null;
  while (it.hasNext()) { const x = it.next(); if (!x.isTrashed()) { f = x; break; } }
  if (!f) f = DriveApp.createFolder(PHOTO_DIR);
  p.setProperty('PHOTO_DIR', f.getId());
  return f;
}

function fileIdOk_(id) { return /^[\w-]{20,80}$/.test(String(id || '')); }

function parsePhotos_(s) {
  const ids = [];
  String(s || '').split(/[\n,; ]+/).forEach(function (l) {
    l = l.trim();
    if (!l) return;
    const m = l.match(/\/d\/([\w-]{20,80})/) || l.match(/[?&]id=([\w-]{20,80})/) || l.match(/^([\w-]{20,80})$/);
    if (m && ids.indexOf(m[1]) < 0) ids.push(m[1]);
  });
  return ids;
}

function cleanIds_(a) {
  const ids = [];
  (Array.isArray(a) ? a : []).forEach(function (x) { if (fileIdOk_(x) && ids.indexOf(x) < 0) ids.push(String(x)); });
  return ids.slice(0, MAX_PHOTOS);
}

function photoText_(ids) {
  return ids.map(function (id) { return 'https://drive.google.com/file/d/' + id + '/view'; }).join('\n');
}

function inFolder_(file) {
  const dir = photoFolder_().getId();
  const it = file.getParents();
  while (it.hasNext()) if (it.next().getId() === dir) return true;
  return false;
}

/** Lưu một ảnh (JPEG base64 đã thu nhỏ trên máy) vào Drive, thêm link vào cột Ảnh của việc. */
function addPhoto_(id, pid, data) {
  if (!/^[\w-]{1,40}$/.test(String(id || ''))) throw bad_('Mã việc không hợp lệ.');
  if (!/^[\w-]{1,40}$/.test(String(pid || ''))) throw bad_('Mã ảnh không hợp lệ.');
  const m = String(data || '').match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+\/=]+)$/);
  if (!m) throw bad_('Ảnh không đọc được.');
  if (m[2].length > 8e6) throw bad_('Ảnh quá lớn.');
  const c = CacheService.getScriptCache();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_();
    const row = findRow_(sh, id);
    if (!row) throw bad_('Không thấy việc để gắn ảnh (có thể việc đã bị xoá).');
    const pc = photoCol_(sh, true);
    const cell = sh.getRange(row, pc);
    const ids = parsePhotos_(cell.getDisplayValue());
    let fid = c.get('PH_' + pid);                    // gửi lại cùng một ảnh (mất mạng giữa chừng) thì không tạo trùng
    if (!fid) {
      if (ids.length >= MAX_PHOTOS) throw bad_('Mỗi việc chỉ giữ tối đa ' + MAX_PHOTOS + ' ảnh.');
      const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
      const text = String(sh.getRange(row, 2).getDisplayValue()).replace(/[\\\/:*?"<>|\n\r]+/g, ' ').trim().slice(0, 50);
      const name = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HHmm') + ' ' + (text || id) + ' (' + id + ').' + ext;
      const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), 'image/' + m[1], name);
      const f = photoFolder_().createFile(blob);
      f.setDescription('Sổ việc · ' + id + ' · ' + pid);
      fid = f.getId();
      c.put('PH_' + pid, fid, 21600);
    }
    if (ids.indexOf(fid) < 0) ids.push(fid);
    cell.setNumberFormat('@').setValue(photoText_(ids));
    return { ok: true, file: fid, photos: ids };
  } finally {
    lock.releaseLock();
  }
}

/** Bỏ ảnh khỏi việc và chuyển file ảnh vào Thùng rác của Drive (khôi phục được trong 30 ngày). */
function delPhoto_(id, fid) {
  if (!fileIdOk_(fid)) throw bad_('Mã ảnh không hợp lệ.');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = sheet_();
    const row = findRow_(sh, String(id || ''));
    let ids = [];
    if (row) {
      const pc = photoCol_(sh, true);
      ids = parsePhotos_(sh.getRange(row, pc).getDisplayValue()).filter(function (x) { return x !== fid; });
      sh.getRange(row, pc).setNumberFormat('@').setValue(photoText_(ids));
    }
    try {
      const f = DriveApp.getFileById(fid);
      if (inFolder_(f)) f.setTrashed(true);
    } catch (err) { /* file đã bị xoá trên Drive */ }
    return { ok: true, photos: ids };
  } finally {
    lock.releaseLock();
  }
}

/** Trả về ảnh (data URL) để app xem. Chỉ đọc file nằm trong thư mục "Sổ việc – Ảnh". */
function getPhotos_(files) {
  const res = {};
  (Array.isArray(files) ? files : []).slice(0, 6).forEach(function (fid) {
    if (!fileIdOk_(fid)) return;
    try {
      const f = DriveApp.getFileById(fid);
      if (!inFolder_(f)) { res[fid] = ''; return; }
      const b = f.getBlob();
      res[fid] = 'data:' + (b.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(b.getBytes());
    } catch (err) {
      res[fid] = '';   // không còn file
    }
  });
  return res;
}

/* ---------------- lưu trữ cuối năm ---------------- */

function archiveYears_() {
  const ys = [];
  SpreadsheetApp.getActive().getSheets().forEach(function (s) {
    const m = s.getName().match(/^LuuTru_(\d{4})$/);
    if (m) ys.push(Number(m[1]));
  });
  return ys.sort();
}

function archiveSheet_(year, head) {
  const ss = SpreadsheetApp.getActive();
  const name = ARCH_PREFIX + year;
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@').setVerticalAlignment('top');
    sh.getRange(1, 1, 1, head.length).setValues([head])
      .setFontWeight('bold').setBackground('#262b33').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}

/**
 * Chuyển việc đã xong (Ngày xong thuộc năm `year` hoặc trước đó) từ trang Viec sang LuuTru_<năm xong>.
 * Giữ đủ mọi cột (kể cả cột Ảnh và cột bạn tự thêm). Việc chưa xong không bị đụng tới.
 */
function archive_(year) {
  year = Number(year);
  const thisYear = Number(today_().slice(0, 4));
  if (!(year >= 2000 && year <= thisYear)) throw bad_('Năm lưu trữ không hợp lệ.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = sheet_();
    const n = sh.getLastRow() - 1;
    const res = { ok: true, moved: 0, years: {} };
    if (n < 1) { res.archives = archiveYears_(); return res; }
    const w = Math.max(sh.getLastColumn(), COLS.length);
    const head = sh.getRange(1, 1, 1, w).getDisplayValues()[0];
    const vals = sh.getRange(2, 1, n, w).getDisplayValues();
    const by = {}, gone = [];
    vals.forEach(function (r, i) {
      if (!String(r[0]).trim() && !String(r[1]).trim()) return;
      if (code_('st', String(r[7]).trim()) !== 'xong') return;
      const d = isoDate_(r[11]) || isoDate_(r[13]);
      const y = Number(d.slice(0, 4));
      if (!y || y > year) return;
      (by[y] = by[y] || []).push(r.map(safe_));
      gone.push(i + 2);
    });
    Object.keys(by).forEach(function (y) {
      const dst = archiveSheet_(y, head);
      const rows = by[y];
      const at = dst.getLastRow() + 1;
      dst.getRange(at, 1, rows.length, w).setNumberFormat('@').setValues(rows);
      res.years[y] = rows.length;
      res.moved += rows.length;
    });
    // xoá từ dưới lên, gộp các dòng liền nhau
    for (let k = gone.length - 1; k >= 0;) {
      let j = k;
      while (j > 0 && gone[j - 1] === gone[j] - 1) j--;
      sh.deleteRows(gone[j], k - j + 1);
      k = j - 1;
    }
    res.archives = archiveYears_();
    return res;
  } finally {
    lock.releaseLock();
  }
}

function listArchive_(year) {
  if (!/^\d{4}$/.test(String(year))) throw bad_('Năm lưu trữ không hợp lệ.');
  const sh = SpreadsheetApp.getActive().getSheetByName(ARCH_PREFIX + year);
  return sh ? readRows_(sh, false) : [];
}

/** Chạy từ trình sửa: chuyển việc đã xong của các năm TRƯỚC năm nay sang trang lưu trữ. */
function luuTruNamCu() {
  const r = archive_(Number(today_().slice(0, 4)) - 1);
  Logger.log('Đã chuyển ' + r.moved + ' việc sang trang lưu trữ: ' + JSON.stringify(r.years));
  return r;
}

/* ---------------- từ khoá riêng (trang TuKhoa) ---------------- */

/** Đọc từ khoá riêng: mỗi dòng [Từ khoá, Áp vào (Loại việc / Người giao / Khu vực), Ghi thành]. */
function listWords_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(WORD_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  const res = [];
  sh.getRange(2, 1, sh.getLastRow() - 1, 3).getDisplayValues().forEach(function (r) {
    const w = cleanWord_({ k: r[0], f: wordField_(r[1]), v: r[2] });
    if (w) res.push(w);
  });
  return res.slice(0, MAX_WORDS);
}

function wordField_(s) {
  s = String(s || '').trim().toLowerCase();
  for (const k in WORD_FIELDS) if (k === s || WORD_FIELDS[k].toLowerCase() === s) return k;
  if (/^khu vực|thiết bị/.test(s)) return 'area';
  return '';
}

function cleanWord_(x) {
  if (!x) return null;
  const k = clip_(String(x.k == null ? '' : x.k).replace(/^'/, ''), 60), f = String(x.f || '');
  let v = clip_(String(x.v == null ? '' : x.v).replace(/^'/, ''), 200);
  if (!k || !v || !WORD_FIELDS[f]) return null;
  if (f === 'cat') { v = code_('cat', v); if (!v) return null; }
  return { k: k, f: f, v: v };
}

/** App gửi cả danh sách từ khoá: ghi đè trang TuKhoa (tạo trang nếu chưa có). */
function saveWords_(list) {
  if (!Array.isArray(list)) throw bad_('Danh sách từ khoá không hợp lệ.');
  const words = list.map(cleanWord_).filter(Boolean).slice(0, MAX_WORDS);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActive();
    let sh = ss.getSheetByName(WORD_SHEET);
    if (!sh) {
      sh = ss.insertSheet(WORD_SHEET);
      sh.getRange(1, 1, sh.getMaxRows(), 3).setNumberFormat('@').setVerticalAlignment('top');
      sh.getRange(1, 1, 1, 3).setValues([WORD_HEAD])
        .setFontWeight('bold').setBackground('#262b33').setFontColor('#ffffff');
      sh.setFrozenRows(1);
      [180, 120, 220].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
    }
    const old = sh.getLastRow() - 1;
    if (old > 0) sh.getRange(2, 1, old, 3).clearContent();
    if (words.length) {
      sh.getRange(2, 1, words.length, 3).setNumberFormat('@').setValues(words.map(function (w) {
        return [safe_(w.k), WORD_FIELDS[w.f], safe_(w.f === 'cat' ? LABELS.cat[w.v] : w.v)];
      }));
    }
    return words;
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- dịch tiếng Trung (trang DichTrung) ---------------- */

/** Các bản dịch đã có: [[tiếng Việt, 中文], …] (bỏ dòng trống, lấy các dòng mới nhất). */
function listZh_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(ZH_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  const res = [];
  sh.getRange(2, 1, sh.getLastRow() - 1, 2).getDisplayValues().forEach(function (r) {
    const v = String(r[0]).replace(/^'/, '').trim(), z = String(r[1]).replace(/^'/, '').trim();
    if (v && z) res.push([v, z]);
  });
  return res.slice(-MAX_ZH);
}

function zhSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(ZH_SHEET);
  if (!sh) {
    sh = ss.insertSheet(ZH_SHEET);
    sh.getRange(1, 1, sh.getMaxRows(), 2).setNumberFormat('@').setVerticalAlignment('top');
    sh.getRange(1, 1, 1, 2).setValues([ZH_HEAD])
      .setFontWeight('bold').setBackground('#262b33').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    [320, 320].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  }
  return sh;
}

function zhOne_(s) {
  return LanguageApp.translate(s, 'vi', 'zh-CN');
}

/** App gửi các câu tiếng Việt chưa có bản dịch: câu nào đã có trong trang thì lấy lại, chưa có thì Google Dịch rồi ghi thêm. */
function translate_(texts) {
  if (!Array.isArray(texts)) throw bad_('Danh sách câu cần dịch không hợp lệ.');
  const want = [];
  texts.forEach(function (x) {
    const s = clip_(String(x == null ? '' : x).replace(/^'/, ''), 1000);
    if (s && want.indexOf(s) < 0 && want.length < ZH_BATCH) want.push(s);
  });
  const res = {};
  if (!want.length) return { ok: true, zh: res };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = zhSheet_(), have = {};
    listZh_().forEach(function (r) { have[r[0]] = r[1]; });
    const rows = [];
    let stop = '';
    want.forEach(function (s) {
      if (have[s]) { res[s] = have[s]; return; }
      if (stop) return;
      let z = '';
      try { z = String(zhOne_(s) || '').trim(); } catch (err) { stop = String((err && err.message) || err); return; }
      if (!z) return;
      res[s] = have[s] = z;
      rows.push([safe_(s), safe_(z)]);
    });
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, 2).setNumberFormat('@').setValues(rows);
    return stop && !rows.length && !Object.keys(res).length ? { ok: false, error: 'Google Dịch báo lỗi: ' + stop } : { ok: true, zh: res };
  } finally {
    lock.releaseLock();
  }
}

/** Chạy thử trong trình sửa Apps Script: chọn thuDich → Chạy (Google hỏi quyền thì Cho phép). */
function thuDich() {
  Logger.log(zhOne_('Thay đèn kho thành phẩm'));
}

/* ---------------- đổi qua lại giữa app và Sheet ---------------- */

function toValues_(t) {
  const st = LABELS.st[t.st] ? t.st : 'moi';
  return {
    id: String(t.id),
    t: clip_(t.t, 2000),
    by: clip_(t.by, 200),
    area: clip_(t.area, 200),
    cat: LABELS.cat[t.cat] || '',
    due: isoDate_(t.due),
    pri: LABELS.pri[t.pri] || LABELS.pri.thuong,
    st: LABELS.st[st],
    wait: st === 'cho' ? (LABELS.wait[t.wait] || '') : '',
    waitSince: st === 'cho' ? isoDate_(t.waitSince) : '',
    created: isoStamp_(t.created) || now_(),
    done: st === 'xong' ? (isoDate_(t.done) || today_()) : '',
    notes: clip_(notesText_(t.notes), 45000),
    updated: now_()
  };
}

function fromRow_(r) {
  const t = {};
  COLS.forEach(function (c, i) { t[c[0]] = String(r[i] == null ? '' : r[i]).replace(/^'/, '').trim(); });
  ['cat', 'pri', 'st', 'wait'].forEach(function (k) { t[k] = code_(k, t[k]); });
  if (!t.st) t.st = 'moi';
  if (!t.pri) t.pri = 'thuong';
  DATE_KEYS.forEach(function (k) { t[k] = isoDate_(t[k]); });
  t.created = isoStamp_(t.created).replace(' ', 'T');
  if (t.st === 'xong' && !t.done) t.done = isoDate_(t.updated) || today_();
  t.notes = parseNotes_(t.notes);
  delete t.updated;
  return t;
}

function code_(k, v) {
  if (!v) return '';
  const m = LABELS[k];
  if (m[v]) return v;
  const lv = String(v).toLowerCase();
  for (const c in m) if (m[c].toLowerCase() === lv) return c;
  return k === 'cat' ? 'khac' : '';
}

function parseNotes_(s) {
  if (!s) return [];
  return String(s).split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
    const m = l.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}) \| ([\s\S]*)$/);
    return m ? { at: m[1], x: m[2] } : { at: '', x: l };
  });
}

function notesText_(a) {
  return (Array.isArray(a) ? a : []).map(function (n) {
    const x = String((n && n.x) || '').replace(/\s*\n\s*/g, ' ').trim();
    if (!x) return '';
    const at = isoStamp_(n.at);
    return at ? at + ' | ' + x : x;
  }).filter(Boolean).join('\n');
}

function isoDate_(v) {
  v = String(v == null ? '' : v).trim();
  if (!v) return '';
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + pad_(m[2]) + '-' + pad_(m[3]);
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + '-' + pad_(m[2]) + '-' + pad_(m[1]);
  return '';
}

function isoStamp_(v) {
  const d = isoDate_(v);
  if (!d) return '';
  const m = String(v).match(/[ T](\d{1,2}):(\d{2})/);
  return d + ' ' + (m ? pad_(m[1]) + ':' + m[2] : '00:00');
}

function pad_(x) { return ('0' + x).slice(-2); }
function clip_(s, n) { return String(s == null ? '' : s).trim().slice(0, n); }
function safe_(s) { s = String(s == null ? '' : s); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function now_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
