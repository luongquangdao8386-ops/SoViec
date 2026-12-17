// Kiểm tra Code.gs trên Sheet giả lập. Chạy: node tests/gas-unit.js
const { makeEnv } = require('./gasmock');
const assert = require('assert');
const E = makeEnv();
let r;
r = E.post({ action: 'status' }); assert.deepStrictEqual([r.ok, r.hasPin], [true, false]);
r = E.post({ action: 'list', token: 'x' }); assert(r.auth, 'list without token must be auth error');
r = E.post({ action: 'setPin', pin: '12345' }); assert(!r.ok && /6 chữ số/.test(r.error));
r = E.post({ action: 'setPin', pin: '123456' }); assert(r.ok && /^[a-f0-9]{64}$/.test(r.token)); const tok = r.token;
assert.strictEqual(E.sheet().data[0][0], 'Mã'); assert.strictEqual(E.sheet().data[0].length, 14);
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
console.log('ALL GAS TESTS PASSED');
