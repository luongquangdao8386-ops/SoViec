/**
 * Sổ việc – phần Apps Script (Phiên 1)
 *
 * Dán TOÀN BỘ file này vào Apps Script của Google Sheet "Sổ việc"
 * (Tiện ích mở rộng → Apps Script), thay hết nội dung cũ, rồi bấm Lưu.
 *
 * - setup()     : tạo trang "Viec" có sẵn tiêu đề cột. Chạy 1 lần để cấp quyền.
 * - resetPin()  : khi QUÊN PIN – chạy hàm này, lần mở app sau sẽ được tạo PIN mới.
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
      case 'status': return out_({ ok: true, hasPin: !!p.getProperty('PIN_HASH'), version: 1 });
      case 'setPin': return out_(setPin_(req.pin));
      case 'login': return out_(login_(req.pin));
    }
    if (!checkToken_(req.token)) return out_({ ok: false, auth: true, error: 'Cần nhập lại PIN.' });
    switch (req.action) {
      case 'list': return out_({ ok: true, tasks: listTasks_() });
      case 'save': return out_({ ok: true, task: saveTask_(req.task) });
      case 'delete': deleteTask_(req.id); return out_({ ok: true });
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
    setup();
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

/** Tạo trang "Viec" có tiêu đề cột. Chạy 1 lần từ trình sửa để cấp quyền; chạy lại không sao. */
function setup() {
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
  return sh;
}

function sheet_() {
  return SpreadsheetApp.getActive().getSheetByName(SHEET_NAME) || setup();
}

function listTasks_() {
  const sh = sheet_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const vals = sh.getRange(2, 1, n, COLS.length).getDisplayValues();
  const res = [];
  vals.forEach(function (r, i) {
    if (!String(r[0]).trim() && !String(r[1]).trim()) return;   // dòng trống
    if (!String(r[0]).trim()) {                                   // dòng tự gõ trong Sheet, chưa có mã
      r[0] = 'r' + Date.now().toString(36) + i;
      sh.getRange(i + 2, 1).setNumberFormat('@').setValue(r[0]);
    }
    res.push(fromRow_(r));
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
    const at = findRow_(sh, t.id) || sh.getLastRow() + 1;
    sh.getRange(at, 1, 1, row.length).setNumberFormat('@').setValues([row]);
    return fromRow_(COLS.map(function (c) { return v[c[0]]; }));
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
