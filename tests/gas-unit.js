// Kiểm tra Code.gs trên Sheet giả lập. Chạy: node tests/gas-unit.js
const { makeEnv } = require('./gasmock');
const assert = require('assert');
const E = makeEnv();
let r;
r = E.post({ action: 'status' }); assert.deepStrictEqual([r.ok, r.hasPin], [true, false]);
r = E.post({ action: 'list', token: 'x' }); assert(r.auth, 'list without token must be auth error');
r = E.post({ action: 'setPin', pin: '12345' }); assert(!r.ok && /6 chữ số/.test(r.error));
r = E.post({ action: 'setPin', pin: '123456' }); assert(r.ok && /^[a-f0-9]{64}$/.test(r.token)); const tok = r.token;
assert.strictEqual(E.sheet().data[0][0], 'Mã'); assert.strictEqual(E.sheet().data[0].length, 15); assert.strictEqual(E.sheet().data[0][14], 'Ảnh');
r = E.post({ action: 'setPin', pin: '999999' }); assert(!r.ok && /đã được tạo/.test(r.error));
r = E.post({ action: 'status' }); assert(r.hasPin);
// save
const t1 = { id: 'kabc1', t: '=SUM(1) Thay đèn kho', by: 'Quản đốc xưởng', area: 'Kho', cat: 'den', due: '2026-12-18', pri: 'gap', st: 'moi', created: '2026-12-17T08:05', notes: [{ at: '2026-12-17 09:00', x: 'gọi thợ\nngày mai' }] };
r = E.post({ action: 'save', token: tok, task: t1 }); assert(r.ok, JSON.stringify(r));
const row = E.sheet().data[1];
console.log('row:', JSON.stringify(row));
assert.strictEqual(row[1], "'=SUM(1) Thay đèn kho"); assert.strictEqual(row[4], 'Chiếu sáng'); assert.strictEqual(row[6], 'Gấp'); assert.strictEqual(row[7], 'Mới');
assert.strictEqual(row[10], '2026-12-17 08:05'); assert.strictEqual(row[12], '2026-12-17 09:00 | gọi thợ ngày mai');
// update same id -> same row
r = E.post({ action: 'save', token: tok, task: { ...t1, st: 'xong', done: '2026-12-17' } }); assert(r.ok);
assert.strictEqual(E.sheet().getLastRow(), 2); assert.strictEqual(E.sheet().data[1][7], 'Xong'); assert.strictEqual(E.sheet().data[1][11], '2026-12-17');
// cho with wait
r = E.post({ action: 'save', token: tok, task: { id: 'kabc2', t: 'Báo giá điều hoà', st: 'cho', wait: 'nha-thau', waitSince: '2026-12-15', created: '2026-12-14T10:00' } }); assert(r.ok);
// manual row typed in Sheet, dd/mm/yyyy dates, Vietnamese labels
E.sheet().data[3] = ['', 'Sửa vòi nước', 'Phòng Hành chính', 'Căng tin', 'nước', '20/12/2026', 'gấp', 'đang làm', '', '', '16/12/2026', '', 'ghi tay', ''];
r = E.post({ action: 'list', token: tok }); assert(r.ok);
console.log('list:', JSON.stringify(r.tasks, null, 0));
assert.strictEqual(r.tasks.length, 3);
const a = r.tasks[0]; assert.strictEqual(a.t, '=SUM(1) Thay đèn kho'); assert.strictEqual(a.st, 'xong'); assert.strictEqual(a.created, '2026-12-17T08:05'); assert.deepStrictEqual(a.notes, [{ at: '2026-12-17 09:00', x: 'gọi thợ ngày mai' }]);
const b = r.tasks[1]; assert.strictEqual(b.wait, 'nha-thau'); assert.strictEqual(b.waitSince, '2026-12-15');
const c = r.tasks[2]; assert(/^r/.test(c.id)); assert.strictEqual(c.cat, 'nuoc'); assert.strictEqual(c.pri, 'gap'); assert.strictEqual(c.st, 'lam'); assert.strictEqual(c.due, '2026-12-20'); assert.strictEqual(c.created, '2026-12-16T00:00'); assert.deepStrictEqual(c.notes, [{ at: '', x: 'ghi tay' }]);
assert.strictEqual(E.sheet().data[3][0], c.id, 'id written back');
r = E.post({ action: 'list', token: tok }); assert.strictEqual(r.tasks[2].id, c.id, 'stable id');
// bad data
r = E.post({ action: 'save', token: tok, task: { id: 'bad id!', t: 'x' } }); assert(!r.ok && r.bad);
r = E.post({ action: 'save', token: tok, task: { id: 'k1', t: '  ' } }); assert(!r.ok && r.bad);
// delete
r = E.post({ action: 'delete', token: tok, id: 'kabc2' }); assert(r.ok); assert.strictEqual(E.post({ action: 'list', token: tok }).tasks.length, 2);
// login & lockout
for (let i = 0; i < 4; i++) { r = E.post({ action: 'login', pin: '000000' }); assert(!r.ok); }
console.log('4th fail:', r.error);
r = E.post({ action: 'login', pin: '123456' }); assert(r.ok, 'correct pin after 4 fails ok');
for (let i = 0; i < 5; i++) r = E.post({ action: 'login', pin: '000000' });
console.log('5th fail:', r.error);
r = E.post({ action: 'login', pin: '123456' }); assert(!r.ok && /Thử lại sau/.test(r.error), 'locked');
delete E.cache.PIN_FAIL;
// change pin
r = E.post({ action: 'changePin', token: tok, old: '111111', pin: '222222' }); assert(!r.ok);
r = E.post({ action: 'changePin', token: tok, old: '123456', pin: '222222' }); assert(r.ok);
r = E.post({ action: 'login', pin: '222222' }); assert(r.ok);
// logout
r = E.post({ action: 'logout', token: tok }); assert(r.ok); assert(E.post({ action: 'list', token: tok }).auth);
// expired token cleanup
E.props['TOK_' + 'a'.repeat(64)] = String(Date.now() - 1000);
assert(E.post({ action: 'list', token: 'a'.repeat(64) }).auth);
E.post({ action: 'login', pin: '222222' }); assert(!('TOK_' + 'a'.repeat(64) in E.props), 'expired token cleaned');
// resetPin
E.api.resetPin(); assert(!E.post({ action: 'status' }).hasPin); assert.strictEqual(E.post({ action: 'list', token: r.token }).auth, true);
// bad json / unknown action
assert(!E.post('not json').ok);
r = E.post({ action: 'setPin', pin: '333333' }); assert(r.ok); r = E.post({ action: 'zzz', token: r.token }); assert(/Không rõ/.test(r.error));
console.log('doGet:', E.api.doGet().getContent());

/* ================= Phiên 2 ================= */
const JPG = 'data:image/jpeg;base64,' + Buffer.from('fake-jpeg-bytes-' + 'x'.repeat(50)).toString('base64');

// --- 1. Sheet thật của Phiên 1: 14 cột có dữ liệu + 1 cột người dùng tự thêm. Không được mất / đổi thứ tự.
{
  const P = makeEnv();
  const sh = P.ss.insertSheet('Viec', 0);
  const head = ['Mã', 'Nội dung', 'Người giao', 'Khu vực / thiết bị', 'Loại việc', 'Hạn', 'Ưu tiên', 'Trạng thái', 'Lý do chờ', 'Ngày bắt đầu chờ', 'Ngày ghi', 'Ngày xong', 'Ghi chú cập nhật', 'Sửa lần cuối', 'Ghi chú riêng'];
  sh.data.push(head.slice());
  sh.data.push(['kold1', 'Thay đèn kho', 'Quản đốc xưởng', 'Kho', 'Chiếu sáng', '2025-12-20', 'Gấp', 'Xong', '', '', '2025-12-10 08:00', '2025-12-19', '', '2025-12-19 10:00', 'cột tôi tự ghi 1']);
  sh.data.push(['kold2', 'Sửa bơm nước', '', 'Bể nước', 'Nước', '2026-01-05', 'Thường', 'Đang làm', '', '', '2025-12-28 09:00', '', '', '2025-12-29 10:00', 'cột tôi tự ghi 2']);
  sh.data.push(['kold3', 'Mua aptomat', '', '', 'Giấy tờ, mua sắm', '', 'Thường', 'Xong', '', '', '2026-03-01 09:00', '2026-03-02', '', '2026-03-02 10:00', '']);
  sh.data.push(['kold4', 'Xong không ghi ngày', '', '', '', '', 'Thường', 'Xong', '', '', '2024-05-01 09:00', '', '', '2024-05-03 10:00', 'x']);
  const before = JSON.stringify(sh.data.map(r => r.slice(0, 15)));
  P.api.setup();
  assert.strictEqual(JSON.stringify(sh.data.map(r => r.slice(0, 15))), before, 'setup must not touch old columns');
  assert.strictEqual(sh.data[0][15], 'Ảnh', 'photo column appended AFTER user column');
  P.api.setup(); assert.strictEqual(sh.data[0].filter(x => x === 'Ảnh').length, 1, 'setup twice adds one column');
  assert.strictEqual(Object.values(P.drive.folders).filter(f => f.name === 'Sổ việc – Ảnh').length, 1, 'drive folder created');
  P.api.setup(); assert.strictEqual(Object.values(P.drive.folders).length, 1, 'folder reused');
  r = P.post({ action: 'setPin', pin: '111111' }); const tk = r.token;
  r = P.post({ action: 'list', token: tk }); assert.strictEqual(r.tasks.length, 4); assert.deepStrictEqual(r.tasks[0].photos, []); assert.deepStrictEqual(r.archives, []);

  // ảnh
  r = P.post({ action: 'addPhoto', token: tk, id: 'kold2', pid: 'p1', data: JPG }); assert(r.ok, JSON.stringify(r));
  const f1 = r.file; assert(/^file_/.test(f1)); assert.deepStrictEqual(r.photos, [f1]);
  assert.strictEqual(sh.data[2][15], 'https://drive.google.com/file/d/' + f1 + '/view');
  assert.strictEqual(sh.data[2][14], 'cột tôi tự ghi 2', 'user column untouched by photo');
  r = P.post({ action: 'addPhoto', token: tk, id: 'kold2', pid: 'p1', data: JPG }); assert.strictEqual(r.file, f1, 'resend same pid => no duplicate');
  assert.strictEqual(Object.keys(P.drive.files).length, 1);
  r = P.post({ action: 'addPhoto', token: tk, id: 'kold2', pid: 'p2', data: JPG }); const f2 = r.file; assert.deepStrictEqual(r.photos, [f1, f2]);
  assert(/^\d{4}-\d{2}-\d{2} \d{4} Sửa bơm nước \(kold2\)\.jpg$/.test(P.drive.files[f2].name), P.drive.files[f2].name);
  r = P.post({ action: 'addPhoto', token: tk, id: 'khong-co', pid: 'p3', data: JPG }); assert(!r.ok && r.bad, 'photo for missing task is bad');
  r = P.post({ action: 'addPhoto', token: tk, id: 'kold2', pid: 'p4', data: 'data:text/html;base64,AAAA' }); assert(!r.ok && r.bad);
  r = P.post({ action: 'addPhoto', id: 'kold2', pid: 'p5', data: JPG }); assert(r.auth, 'photo needs token');
  // list trả ảnh; save việc cũ không xoá cột ảnh
  r = P.post({ action: 'list', token: tk }); const t2 = r.tasks.find(t => t.id === 'kold2'); assert.deepStrictEqual(t2.photos, [f1, f2]);
  r = P.post({ action: 'save', token: tk, task: { ...t2, t: 'Sửa bơm nước bể ngầm', photos: [] } }); assert(r.ok); assert.deepStrictEqual(r.task.photos, [f1, f2], 'save keeps photo column');
  assert.strictEqual(sh.data[2][15].split('\n').length, 2); assert.strictEqual(sh.data[2][14], 'cột tôi tự ghi 2');
  // xem ảnh
  r = P.post({ action: 'photo', token: tk, files: [f1, 'file_9999abcdefghijklmnopqrstu', 'bad id'] }); assert(r.ok);
  assert.strictEqual(r.data[f1], JPG); assert.strictEqual(r.data['file_9999abcdefghijklmnopqrstu'], ''); assert(!('bad id' in r.data));
  // không cho đọc file ngoài thư mục ảnh
  const other = P.api; const outF = 'file_out1abcdefghijklmnopqrstu'; P.drive.files[outF] = { id: outF, parent: 'elsewhere', bytes: [1], mime: 'image/jpeg' }; P.drive.folders.elsewhere = { id: 'elsewhere', api: { getId: () => 'elsewhere' } };
  r = P.post({ action: 'photo', token: tk, files: [outF] }); assert.strictEqual(r.data[outF], '', 'file outside folder not served');
  // xoá ảnh
  r = P.post({ action: 'delPhoto', token: tk, id: 'kold2', file: f1 }); assert(r.ok); assert.deepStrictEqual(r.photos, [f2]); assert(P.drive.files[f1].trashed);
  r = P.post({ action: 'delPhoto', token: tk, id: 'kold2', file: outF }); assert(r.ok); assert(!P.drive.files[outF].trashed, 'never trash files outside folder');
  // xoá việc rồi hoàn tác: dòng mới ghi lại ảnh cũ
  r = P.post({ action: 'list', token: tk }); const t2b = r.tasks.find(t => t.id === 'kold2');
  P.post({ action: 'delete', token: tk, id: 'kold2' });
  r = P.post({ action: 'save', token: tk, task: t2b }); assert.deepStrictEqual(r.task.photos, [f2], 'undo delete restores photos');
  r = P.post({ action: 'list', token: tk }); assert.deepStrictEqual(r.tasks.find(t => t.id === 'kold2').photos, [f2]);
  // tối đa 12 ảnh
  for (let i = 0; i < 11; i++) assert(P.post({ action: 'addPhoto', token: tk, id: 'kold2', pid: 'm' + i, data: JPG }).ok);
  r = P.post({ action: 'addPhoto', token: tk, id: 'kold2', pid: 'm99', data: JPG }); assert(!r.ok && r.bad && /12/.test(r.error));
  // link gõ tay trong Sheet vẫn đọc được
  sh.data[1][15] = 'https://drive.google.com/open?id=abcdefghijklmnopqrstuvwxyz1\nabcdefghijklmnopqrstuvwxyz2';
  r = P.post({ action: 'list', token: tk }); assert.deepStrictEqual(r.tasks.find(t => t.id === 'kold1').photos, ['abcdefghijklmnopqrstuvwxyz1', 'abcdefghijklmnopqrstuvwxyz2']);

  // --- lưu trữ cuối năm
  const nowY = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric' }).format(new Date()));
  r = P.post({ action: 'archive', token: tk, year: nowY + 1 }); assert(!r.ok && r.bad, 'future year refused');
  r = P.post({ action: 'archive', token: tk, year: 2025 }); assert(r.ok, JSON.stringify(r));
  console.log('archive 2025:', JSON.stringify(r));
  assert.strictEqual(r.moved, 2); assert.deepStrictEqual(r.years, { 2024: 1, 2025: 1 }); assert.deepStrictEqual(r.archives, [2024, 2025]);
  const a25 = P.sheets.LuuTru_2025.data;
  assert.deepStrictEqual(a25[0], sh.data[0], 'archive header = Viec header (all columns)');
  assert.strictEqual(a25[1][0], 'kold1'); assert.strictEqual(a25[1][14], 'cột tôi tự ghi 1', 'user column kept in archive'); assert(/abcdefghijklmnopqrstuvwxyz1/.test(a25[1][15]), 'photo links kept');
  assert.strictEqual(P.sheets.LuuTru_2024.data[1][0], 'kold4', 'done date falls back to Sửa lần cuối');
  r = P.post({ action: 'list', token: tk }); assert.deepStrictEqual(r.tasks.map(t => t.id).sort(), ['kold2', 'kold3']); assert.deepStrictEqual(r.archives, [2024, 2025]);
  r = P.post({ action: 'listArchive', token: tk, year: 2025 }); assert(r.ok); assert.strictEqual(r.tasks.length, 1); assert.strictEqual(r.tasks[0].st, 'xong'); assert.strictEqual(r.tasks[0].done, '2025-12-19'); assert.strictEqual(r.tasks[0].photos.length, 2);
  r = P.post({ action: 'listArchive', token: tk, year: 1999 }); assert(r.ok); assert.deepStrictEqual(r.tasks, []);
  r = P.post({ action: 'listArchive', token: tk, year: 'x' }); assert(!r.ok && r.bad);
  // lưu trữ lần nữa: ghi nối tiếp, không trùng
  sh.data.push(['kold5', 'Việc xong cuối năm 2025 sửa muộn', '', '', '', '', 'Thường', 'Xong', '', '', '2025-12-30 09:00', '2025-12-31', '', '2026-01-02 10:00', '', '']);
  r = P.api.luuTruNamCu(); assert.strictEqual(r.moved, nowY - 1 >= 2025 ? 1 : 0);
  if (nowY - 1 >= 2025) { assert.strictEqual(P.sheets.LuuTru_2025.getLastRow(), 3); }
  r = P.post({ action: 'archive', token: tk, year: 2026 }); assert.strictEqual(r.moved, 1); assert.strictEqual(P.sheets.LuuTru_2026.data[1][0], 'kold3');
  r = P.post({ action: 'list', token: tk }); assert.deepStrictEqual(r.tasks.map(t => t.id), ['kold2'], 'unfinished task stays');
  assert.strictEqual(sh.data[1][0], 'kold2'); assert.strictEqual(sh.getLastRow(), 2);
  // xoá nhiều dòng liền nhau + rời nhau
  const Q = makeEnv(); r = Q.post({ action: 'setPin', pin: '222222' }); const tq = r.token;
  const mk = (id, st, done) => Q.post({ action: 'save', token: tq, task: { id, t: 'Việc ' + id, st, done, created: '2025-01-01T08:00' } });
  ['a1', 'a2', 'a3'].forEach(i => mk(i, 'xong', '2025-02-01')); mk('b1', 'moi'); mk('a4', 'xong', '2025-03-01'); mk('b2', 'lam'); mk('a5', 'xong', '2025-04-01');
  r = Q.post({ action: 'archive', token: tq, year: 2025 }); assert.strictEqual(r.moved, 5);
  assert.deepStrictEqual(Q.sheet().data.slice(1).map(x => x[0]), ['b1', 'b2']);
  assert.deepStrictEqual(Q.sheets.LuuTru_2025.data.slice(1).map(x => x[0]), ['a1', 'a2', 'a3', 'a4', 'a5']);
}
/* ================= Phiên 3: từ khoá riêng (trang TuKhoa) ================= */
{
  const W = makeEnv(); let r = W.post({ action: 'setPin', pin: '333333' }); const tw = r.token;
  r = W.post({ action: 'status' }); assert.strictEqual(r.version, 4);
  r = W.post({ action: 'list', token: tw }); assert(r.ok); assert.deepStrictEqual(r.words, [], 'chưa có trang TuKhoa');
  assert(!W.sheets.TuKhoa, 'chỉ tạo trang khi có từ khoá');
  r = W.post({ action: 'saveWords', token: tw, words: [
    { k: 'lò hơi', f: 'area', v: 'Khu lò hơi' }, { k: 'anh Tuấn', f: 'by', v: 'Phó giám đốc' }, { k: 'PCCC', f: 'cat', v: 'khac' },
    { k: 'camera', f: 'cat', v: 'dien' }, { k: '', f: 'area', v: 'x' }, { k: 'x', f: 'sai', v: 'y' }, { k: '=cmd', f: 'area', v: '+bad' }
  ] });
  assert(r.ok, JSON.stringify(r)); assert.strictEqual(r.words.length, 5, 'bỏ dòng thiếu từ khoá / sai trường');
  const tk = W.sheets.TuKhoa.data;
  console.log('TuKhoa:', JSON.stringify(tk));
  assert.deepStrictEqual(tk[0], ['Từ khoá', 'Áp vào', 'Ghi thành']);
  assert.deepStrictEqual(tk[1], ['lò hơi', 'Khu vực', 'Khu lò hơi']);
  assert.deepStrictEqual(tk[3], ['PCCC', 'Loại việc', 'Khác']);
  assert.deepStrictEqual(tk[4], ['camera', 'Loại việc', 'Điện']);
  assert.deepStrictEqual(tk[5], ["'=cmd", 'Khu vực', "'+bad"], 'chặn công thức');
  // sửa tay trong Sheet: chữ thường, tên loại việc tiếng Việt
  tk[6] = ['máy chấm công', 'loại việc', 'giấy tờ, mua sắm']; tk[7] = ['kho B', 'Khu vực / thiết bị', 'Kho bao bì']; tk[8] = ['', '', ''];
  r = W.post({ action: 'list', token: tw });
  console.log('words:', JSON.stringify(r.words));
  assert.strictEqual(r.words.length, 7);
  assert.deepStrictEqual(r.words[3], { k: 'camera', f: 'cat', v: 'dien' });
  assert.deepStrictEqual(r.words[4], { k: '=cmd', f: 'area', v: '+bad' });
  assert.deepStrictEqual(r.words[5], { k: 'máy chấm công', f: 'cat', v: 'giay' });
  assert.deepStrictEqual(r.words[6], { k: 'kho B', f: 'area', v: 'Kho bao bì' });
  // ghi đè: danh sách ngắn hơn thì xoá dòng thừa
  r = W.post({ action: 'saveWords', token: tw, words: [{ k: 'lò hơi', f: 'area', v: 'Khu lò hơi' }] }); assert(r.ok);
  assert.strictEqual(W.sheets.TuKhoa.getLastRow(), 2);
  r = W.post({ action: 'saveWords', token: tw, words: [] }); assert(r.ok); assert.strictEqual(W.sheets.TuKhoa.getLastRow(), 1);
  r = W.post({ action: 'saveWords', token: tw, words: 'x' }); assert(!r.ok && r.bad);
  r = W.post({ action: 'saveWords', token: 'x', words: [] }); assert(r.auth);
  // trang Viec không bị đụng tới
  assert.strictEqual(W.sheet().data[0].length, 15);
}
/* ================= Phiên 5.1: dịch tiếng Trung (trang DichTrung) ================= */
{
  const D = makeEnv(); let r = D.post({ action: 'setPin', pin: '444444' }); const td = r.token;
  r = D.post({ action: 'list', token: td }); assert(r.ok); assert.deepStrictEqual(r.zh, []); assert(!D.sheets.DichTrung, 'chưa dịch thì chưa tạo trang');
  r = D.post({ action: 'translate', token: 'x', texts: ['a'] }); assert(r.auth);
  r = D.post({ action: 'translate', token: td, texts: 'x' }); assert(!r.ok && r.bad);
  r = D.post({ action: 'translate', token: td, texts: [] }); assert(r.ok); assert(!D.sheets.DichTrung);
  r = D.post({ action: 'translate', token: td, texts: ['Thay đèn kho', ' Thay đèn kho ', '', null, '=SUM(A1)', 'Phòng điện'] });
  assert(r.ok); assert.deepStrictEqual(r.zh, { 'Thay đèn kho': '〔Thay đèn kho〕', '=SUM(A1)': '〔=SUM(A1)〕', 'Phòng điện': '〔Phòng điện〕' });
  const dt = D.sheets.DichTrung.data;
  assert.deepStrictEqual(dt[0], ['Tiếng Việt', '中文']);
  assert.deepStrictEqual(dt[2], ["'=SUM(A1)", '〔=SUM(A1)〕'], 'chặn công thức');
  assert.strictEqual(D.sheets.DichTrung.getLastRow(), 4);
  // câu đã dịch thì lấy lại, không ghi trùng; người dùng sửa bản dịch trong Sheet thì app nhận bản sửa
  dt[1][1] = '更换仓库灯';
  r = D.post({ action: 'translate', token: td, texts: ['Thay đèn kho', 'Sửa bơm'] });
  assert.deepStrictEqual(r.zh, { 'Thay đèn kho': '更换仓库灯', 'Sửa bơm': '〔Sửa bơm〕' });
  assert.strictEqual(D.sheets.DichTrung.getLastRow(), 5);
  r = D.post({ action: 'list', token: td });
  assert.deepStrictEqual(r.zh, [['Thay đèn kho', '更换仓库灯'], ['=SUM(A1)', '〔=SUM(A1)〕'], ['Phòng điện', '〔Phòng điện〕'], ['Sửa bơm', '〔Sửa bơm〕']]);
  // Google Dịch hết lượt giữa chừng: giữ câu đã dịch, câu sau để lần sau
  r = D.post({ action: 'translate', token: td, texts: ['Câu một', 'LỖI DỊCH', 'Câu ba'] });
  assert(r.ok); assert.deepStrictEqual(r.zh, { 'Câu một': '〔Câu một〕' });
  r = D.post({ action: 'translate', token: td, texts: ['LỖI DỊCH'] }); assert(!r.ok && !r.bad && /Google Dịch/.test(r.error));
  // tối đa 30 câu một lần, câu dài cắt 1000 chữ
  r = D.post({ action: 'translate', token: td, texts: Array.from({ length: 40 }, (_, i) => 'Việc ' + i) });
  assert.strictEqual(Object.keys(r.zh).length, 30);
  r = D.post({ action: 'translate', token: td, texts: ['x'.repeat(1500)] }); assert.strictEqual(Object.keys(r.zh)[0].length, 1000);
  assert.strictEqual(D.sheet().data[0].length, 15, 'trang Viec không đổi cột');
  D.api.thuDich();
}
console.log('ALL GAS TESTS PASSED');
