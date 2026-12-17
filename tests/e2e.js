// Chạy thử toàn bộ app trên khung iPhone, nối với Code.gs giả lập.
// Chạy: node tests/e2e.js  (cần playwright + chromium). Ảnh chụp lưu ở tests/shots/
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const { makeEnv } = require('./gasmock');
const assert = require('assert');

const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const API = 'https://script.google.com/macros/s/AKfyTEST_123/exec';
const E = makeEnv();
let offline = false, calls = [];

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, s) => {
  const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s);
});

const sleep = ms => new Promise(r => setTimeout(r, ms));
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const YEAR = +today.slice(0, 4);

// số phiên bản phải khớp: index.html (?v=), app.js (VER), sw.js (VER)
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const vs = [...html.matchAll(/\?v=([\d.]+)/g)].map(m => m[1]);
  const appV = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8').match(/const VER = '([\d.]+)'/)[1];
  const swV = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').match(/const VER = '([\d.]+)'/)[1];
  assert(vs.length === 3 && vs.every(v => v === swV) && appV === swV, 'version mismatch: ' + vs + ' app ' + appV + ' sw ' + swV);
}

(async () => {
  await new Promise(r => srv.listen(8765, r));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], timezoneId: 'Asia/Ho_Chi_Minh', locale: 'vi-VN' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route(API, async route => {
    if (offline) return route.abort('internetdisconnected');
    const body = route.request().postData();
    const res = E.post(body);
    calls.push(JSON.parse(body).action);
    await sleep(60);
    route.fulfill({ status: 200, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(res) });
  });
  const shot = async n => { await sleep(350); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
  const pinPress = async pin => { for (const d of pin) await page.click(`#gate [data-k="${d}"]`); };
  const rows = () => E.sheet() ? E.sheet().data.slice(1).filter(r => r.some(v => v !== '')) : [];

  await page.goto('http://localhost:8765/');
  // 1. hỏi link
  await page.waitForSelector('#g-in');
  await shot('01-link');
  await page.fill('#g-in', 'https://script.google.com/macros/s/AKfyTEST_123/dev');
  await page.click('#g-go');
  assert(/\/dev/.test(await page.textContent('#gerr')));
  await page.fill('#g-in', 'abc');
  await page.click('#g-go');
  assert(/https:\/\/script\.google\.com/.test(await page.textContent('#gerr')));
  await page.fill('#g-in', API);
  await page.click('#g-go');
  // 2. tạo PIN
  await page.waitForSelector('text=Tạo PIN 6 số');
  await pinPress('123');
  await shot('02-tao-pin');
  await pinPress('456');
  await page.waitForSelector('text=Nhập lại PIN');
  await pinPress('654321');
  await page.waitForSelector('text=Hai lần nhập không khớp');
  await pinPress('123456');
  await page.waitForSelector('text=Nhập lại PIN');
  await pinPress('123456');
  await page.waitForSelector('#gate', { state: 'hidden' });
  assert(E.sheet(), 'sheet created');
  await page.waitForSelector('text=Đã đồng bộ');
  await shot('03-trong');

  // 3. ghi việc bằng câu tự nhiên
  const addTask = async (txt, opts = {}) => {
    await page.click('#fab');
    await page.fill('#f-t', txt);
    await sleep(100);
    if (opts.check) await opts.check();
    await page.click('#sh-ok2');
    await page.waitForSelector('#ov', { state: 'hidden' });
  };
  await addTask('Thay đèn kho thành phẩm mai gấp, quản đốc giao', {
    check: async () => {
      const s = await page.textContent('#sum');
      console.log('sum1:', s);
      assert(/Hạn mai/.test(s) && /Gấp/.test(s) && /Quản đốc xưởng/.test(s) && /Chiếu sáng/.test(s));
      await shot('04-ghi-viec');
    }
  });
  await page.click('#fab'); await page.click('#more');
  await page.fill('#f-t', 'Kiểm tra máy nén khí số 2 kêu to');
  await page.fill('#f-area', 'Phòng máy nén');
  await page.click('[data-g=due][data-k=nay]');
  await page.click('#sh-ok2'); await page.waitForSelector('#ov', { state: 'hidden' });
  await addTask('Gặp nhà thầu sửa mái tôn xưởng in thứ 5', { check: async () => { const s = await page.textContent('#sum'); console.log('sum3:', s); assert(!/Gấp/.test(s)); } });
  await addTask('Lấy báo giá sửa điều hoà phòng họp, giám đốc giao');
  await addTask('Đo cách điện motor máy cắt số 3 hôm nay gấp');
  await sleep(1200);
  let R = rows();
  console.log('rows after add:', R.length, R.map(r => [r[1], r[2], r[3], r[4], r[5], r[6], r[7]].join(' | ')));
  assert.strictEqual(R.length, 5);
  assert(R.find(r => /Thay đèn/.test(r[1]))[4] === 'Chiếu sáng');
  assert(R.find(r => /máy nén khí/.test(r[1]))[3] === 'Phòng máy nén');
  assert(R.find(r => /máy nén khí/.test(r[1]))[4] === 'Khí nén');
  assert(R.find(r => /máy nén khí/.test(r[1]))[5] === today);
  await shot('05-danh-sach');

  // 4. đánh dấu xong + hoàn tác
  const idOf = async txt => page.$eval(`.card:has-text("${txt}")`, el => el.dataset.id);
  const idDo = await idOf('Đo cách điện');
  await page.click(`.card[data-id="${idDo}"] .chk`);
  await page.waitForSelector('#toast:has-text("Đã xong")');
  await sleep(900);
  assert.strictEqual(rows().find(r => r[0] === idDo)[7], 'Xong');
  assert.strictEqual(rows().find(r => r[0] === idDo)[11], today);
  await page.click('#toast button');
  await sleep(900);
  assert.strictEqual(rows().find(r => r[0] === idDo)[7], 'Mới');
  await page.click(`.card[data-id="${idDo}"] .chk`); await sleep(900);

  // 5. chi tiết: chuyển Chờ nhà thầu, thêm ghi chú
  const idBg = await idOf('báo giá');
  await page.click(`.card[data-id="${idBg}"] .bd`);
  await page.click('[data-g=st][data-k=cho]');
  await page.click('[data-g=wait][data-k=nha-thau]');
  await page.fill('#f-n', 'Đã gọi nhà thầu, hẹn thứ năm');
  await page.click('#n-add');
  await shot('06-chi-tiet');
  await page.click('#sh-ok');
  await sleep(900);
  const rb = rows().find(r => r[0] === idBg);
  console.log('cho row:', rb.join(' | '));
  assert.strictEqual(rb[7], 'Chờ'); assert.strictEqual(rb[8], 'Chờ nhà thầu'); assert(/ \| Đã gọi nhà thầu/.test(rb[12]));

  // 6. xoá + hoàn tác
  const idMai = await idOf('mái tôn');
  await page.click(`.card[data-id="${idMai}"] .bd`);
  await page.click('#del'); await page.click('#del');
  await sleep(900);
  assert(!rows().find(r => r[0] === idMai), 'deleted on sheet');
  await page.click('#toast button');
  await sleep(900);
  assert(rows().find(r => r[0] === idMai), 'restored on sheet');

  // 7. mất mạng: ghi việc vẫn giữ, có mạng thì gửi
  offline = true;
  await addTask('Thay contactor quạt hút xưởng in');
  await sleep(1200);
  const syncTxt = await page.textContent('#sync');
  console.log('offline sync line:', syncTxt);
  assert(/Còn 1 thay đổi chưa gửi/.test(syncTxt));
  assert(await page.$eval('#gbtn', b => b.classList.contains('dot')));
  assert(!rows().find(r => /contactor/.test(r[1])));
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await shot('07-mat-mang');
  await page.evaluate(() => window.scrollTo(0, 0));
  offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await sleep(1500);
  assert(rows().find(r => /contactor/.test(r[1])), 'sent after online');
  assert(/Đã đồng bộ/.test(await page.textContent('#sync')));

  // 8. dòng gõ tay trong Sheet hiện trong app sau khi tải lại
  const sh = E.sheet(); sh.data[sh.getLastRow()] = ['', 'Sửa vòi nước căng tin', 'Phòng Hành chính', 'Căng tin', '', '', 'Thường', 'Mới', '', '', '', '', '', ''];
  await page.reload();
  await page.waitForSelector('text=Sửa vòi nước căng tin');
  assert(await page.$('#gate[hidden]'), 'no PIN needed after reload');
  console.log('cards after reload:', await page.$$eval('.card', c => c.length));

  // 9. tìm kiếm
  await page.click('#sbtn'); await page.fill('#q', 'nha thau');
  const kq = await page.textContent('#list'); assert(/Lấy báo giá/.test(kq));
  await page.click('#sbtn');

  // 10. báo cáo
  await page.click('[data-tab=bc]');
  await page.waitForSelector('.rhero');
  await shot('08-bao-cao');
  await page.click('[data-mode=month]');
  const story = await page.textContent('.story'); console.log('story:', story);
  await page.click('[data-tab=viec]');

  // 11. cài đặt: đổi PIN, khoá, mở lại
  await page.click('#gbtn');
  await page.waitForSelector('#st-sync');
  await shot('09-cai-dat');
  await page.fill('#st-old', '111111'); await page.fill('#st-new', '246810'); await page.click('#st-pin');
  await page.waitForSelector('#st-perr:has-text("không đúng")');
  await page.fill('#st-old', '123456'); await page.click('#st-pin');
  await page.waitForSelector('#toast:has-text("Đã đổi PIN")');
  await page.click('#st-lock');
  await page.waitForSelector('text=Nhập PIN');
  await pinPress('123456');
  await page.waitForSelector('#gerr:has-text("Sai PIN")');
  console.log('wrong pin msg:', await page.textContent('#gerr'));
  await shot('10-nhap-pin');
  await pinPress('246810');
  await page.waitForSelector('#gate', { state: 'hidden' });

  // 12. quên PIN -> resetPin trên Apps Script -> app đòi tạo PIN mới, việc chưa gửi vẫn giữ
  E.api.resetPin();
  offline = true;
  await addTask('Việc ghi lúc mất mạng trước khi đổi PIN');
  offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForSelector('text=Tạo PIN 6 số');
  console.log('after reset:', await page.textContent('#gerr'));
  await pinPress('135790'); await page.waitForSelector('text=Nhập lại PIN'); await pinPress('135790');
  await page.waitForSelector('#gate', { state: 'hidden' });
  await sleep(1500);
  assert(rows().find(r => /trước khi đổi PIN/.test(r[1])), 'pending change kept and sent after new PIN');

  /* ================= Phiên 2 ================= */
  const PH = 14;   // cột "Ảnh" (thứ 15) trong Sheet giả lập
  const bigImg = await page.screenshot({ type: 'jpeg', quality: 90 });   // 1170x2532 như ảnh iPhone
  const imgFile = n => ({ name: 'IMG_' + n + '.jpg', mimeType: 'image/jpeg', buffer: bigImg });
  const dims = async data => page.evaluate(d => new Promise(ok => { const i = new Image(); i.onload = () => ok([i.naturalWidth, i.naturalHeight]); i.src = d; }), data);
  const driveData = id => { const f = E.drive.files[id]; return 'data:' + f.mime + ';base64,' + Buffer.from(f.bytes.map(x => (x + 256) % 256)).toString('base64'); };
  const idbKeys = () => page.evaluate(() => new Promise(ok => { const r = indexedDB.open('soviec', 1); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => { ok(q.result); r.result.close(); }; }; }));

  // 14. chụp ảnh cho việc có sẵn
  const idMn = await idOf('máy nén khí');
  await page.click(`.card[data-id="${idMn}"] .bd`);
  await page.waitForSelector('#ph-add');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ph-add')]);
  assert(fc.isMultiple(), 'chọn được nhiều ảnh');
  await fc.setFiles([imgFile(1)]);
  await page.waitForSelector('#toast:has-text("Đã thêm ảnh")');
  await page.waitForFunction(() => !document.querySelector('#ph .pd'));   // đã gửi xong
  let rowMn = rows().find(r => r[0] === idMn);
  console.log('photo cell:', rowMn[PH]);
  const f1 = (rowMn[PH].match(/\/d\/([\w-]+)\/view/) || [])[1];
  assert(f1 && E.drive.files[f1], 'ảnh nằm trên Drive, Sheet giữ link');
  assert.strictEqual(E.drive.folders[E.drive.files[f1].parent].name, 'Sổ việc – Ảnh');
  const d1 = driveData(f1), wh = await dims(d1);
  console.log('photo size:', wh, Math.round(E.drive.files[f1].bytes.length / 1024) + ' KB');
  assert(E.drive.files[f1].bytes[0] === -1 && E.drive.files[f1].bytes[1] === -40, 'JPEG');
  assert(Math.max(...wh) === 900, 'thu nhỏ còn cạnh dài 900px');
  await page.waitForSelector('#ph .pt.ok img');
  await shot('12-anh-chi-tiet');
  await page.click('#ph .pt');
  await page.waitForSelector('#pv-img[src^="data:image/jpeg"]');
  await shot('13-xem-anh');
  await page.click('#pv-x');
  await page.click('#sh-x');
  assert(/1/.test(await page.textContent(`.card[data-id="${idMn}"] .mph`)), 'thẻ việc hiện số ảnh');

  // 15. xoá bộ nhớ ảnh trên máy -> ảnh được tải lại từ Drive qua Apps Script
  await page.evaluate(() => new Promise(ok => { const r = indexedDB.deleteDatabase('soviec'); r.onsuccess = r.onerror = r.onblocked = () => ok(); }));
  await page.reload(); await page.waitForSelector(`.card[data-id="${idMn}"]`);
  calls = [];
  await page.click(`.card[data-id="${idMn}"] .bd`);
  await page.waitForSelector('#ph .pt.ok img');
  assert(calls.includes('photo'), 'tải ảnh từ Drive');
  // xoá ảnh (bấm 2 lần)
  await page.click('#ph .pt'); await page.waitForSelector('#pv-img[src]');
  await page.click('#pv-del'); assert(/lần nữa/.test(await page.textContent('#pv-del')));
  await page.click('#pv-del');
  await page.waitForSelector('#pv', { state: 'hidden' });
  await sleep(1000);
  assert(E.drive.files[f1].trashed, 'file ảnh vào Thùng rác Drive');
  assert.strictEqual(rows().find(r => r[0] === idMn)[PH], '', 'Sheet bỏ link');
  await page.click('#sh-x');

  // 16. mất mạng: ghi việc mới kèm 2 ảnh, tắt hẳn mạng rồi mở lại app
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 10000 });
  offline = true;
  await page.click('#fab');
  await page.fill('#f-t', 'Ống nước rò rỉ sau nhà ăn gấp');
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ph-add')]);
  await fc2.setFiles([imgFile(2), imgFile(3)]);
  await page.waitForSelector('#ph .pt.pd.ok >> nth=1');
  await shot('14-ghi-viec-kem-anh');
  await page.click('#sh-ok2'); await page.waitForSelector('#ov', { state: 'hidden' });
  await sleep(1200);
  let syncTxt2 = await page.textContent('#sync'); console.log('offline photos:', syncTxt2);
  assert(/Còn 3 thay đổi \(có 2 ảnh\)/.test(syncTxt2));
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.card:has-text("Ống nước rò rỉ")', { timeout: 10000 });
  assert(await page.$('#gate[hidden]'), 'mở được app khi không có mạng, không đòi PIN');
  assert(/2/.test(await page.textContent('.card:has-text("Ống nước rò rỉ") .mph')));
  assert(/Còn 3 thay đổi/.test(await page.textContent('#sync')));
  await page.click('.card:has-text("Ống nước rò rỉ") .bd');
  await page.waitForSelector('#ph .pt.pd.ok >> nth=1');   // ảnh chưa gửi vẫn xem được
  await page.click('#sh-x');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await shot('15-mo-khi-mat-mang');
  await page.evaluate(() => window.scrollTo(0, 0));
  assert(!rows().find(r => /Ống nước rò rỉ/.test(r[1])));
  await ctx.setOffline(false); offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForFunction(() => /Đã đồng bộ/.test(document.querySelector('#sync').textContent), null, { timeout: 15000 });
  const rowOng = rows().find(r => /Ống nước rò rỉ/.test(r[1]));
  console.log('offline photo cell:', rowOng[PH]);
  assert.strictEqual(rowOng[PH].split('\n').length, 2, '2 ảnh gửi lên sau khi có mạng');
  assert(!(await idbKeys()).some(k => k.startsWith('p:')), 'không còn ảnh chờ gửi trên máy');

  // 17. lưu trữ cuối năm
  const LY = YEAR - 1;
  const shv = E.sheet(); let at = shv.getLastRow();
  shv.data[at++] = ['kly1', 'Sửa máy phát điện', 'Giám đốc', 'Nhà máy phát', 'Máy móc', LY + '-12-05', 'Gấp', 'Xong', '', '', LY + '-12-01 08:00', LY + '-12-04', '', '', ''];
  shv.data[at++] = ['kly2', 'Thay đèn nhà xe', '', 'Nhà xe', 'Chiếu sáng', LY + '-12-10', 'Thường', 'Xong', '', '', LY + '-12-02 08:00', LY + '-12-11', '', '', ''];
  shv.data[at++] = ['kly3', 'Lập hồ sơ kiểm định', '', '', 'Giấy tờ, mua sắm', LY + '-12-20', 'Thường', 'Xong', '', '', LY + '-12-03 08:00', LY + '-12-19', '', '', ''];
  shv.data[at++] = ['kly4', 'Sơn lại tủ điện tổng', '', 'MSB', 'Điện', '', 'Khi rảnh', 'Mới', '', '', LY + '-12-15 08:00', '', '', '', ''];
  await page.reload();
  await page.waitForSelector('[data-go=arch]');
  const tipTxt = await page.textContent('[data-go=arch]'); console.log('tip:', tipTxt);
  assert(new RegExp('3 việc đã xong từ năm ' + LY).test(tipTxt));
  await shot('16-goi-y-luu-tru');
  // báo cáo tháng này trước khi lưu trữ
  await page.click('[data-tab=bc]'); await page.click('[data-mode=month]');
  const before = await page.textContent('#rp'); const doneNow = await page.textContent('.rhero .big b');
  await page.click('[data-tab=viec]');
  await page.click('[data-go=arch]');
  await page.waitForSelector('#st-arch-go');
  console.log('archive button:', await page.textContent('#st-arch-go'));
  await page.click('#st-arch-go'); await page.click('#st-arch-go');
  await page.waitForSelector('#toast:has-text("sang trang lưu trữ")');
  await shot('17-da-luu-tru');
  await page.click('#st-x');
  assert.strictEqual(E.sheets['LuuTru_' + LY].getLastRow(), 4, 'LuuTru năm trước có 3 việc');
  assert(E.sheets['LuuTru_' + YEAR], 'LuuTru năm nay (tháng 12)');
  assert(!rows().some(r => r[7] === 'Xong'), 'trang Viec không còn việc đã xong');
  assert(rows().find(r => r[0] === 'kly4'), 'việc chưa xong giữ nguyên');
  assert(!(await page.$('.card[data-id=kly1]')) && await page.$('.card[data-id=kly4]'));
  assert(!(await page.$('[data-go=arch]')), 'hết gợi ý lưu trữ');
  // báo cáo tháng này vẫn như cũ (đọc thêm từ trang lưu trữ)
  calls = [];
  await page.click('[data-tab=bc]'); await page.click('[data-mode=month]');
  await page.waitForFunction(n => document.querySelector('.rhero .big b') && document.querySelector('.rhero .big b').textContent === n && !document.querySelector('#rp .hint'), doneNow);
  assert(calls.includes('listArchive'));
  console.log('month done before/after archive:', doneNow);
  // báo cáo tháng 12 năm trước
  for (let i = 0; i < 12; i++) await page.click('[data-nav="-1"]');
  await page.waitForFunction(() => document.querySelectorAll('#rp .rl li').length >= 4);
  const old = await page.textContent('#rp'); console.log('old report hero:', await page.textContent('.rhero .big'));
  assert(/Sửa máy phát điện/.test(old) && /Lập hồ sơ kiểm định/.test(old) && /Sơn lại tủ điện tổng/.test(old));
  assert.strictEqual(await page.textContent('.rhero .big b'), '3');
  await shot('18-bao-cao-nam-cu');
  // mất mạng vẫn xem được báo cáo năm cũ (đã giữ trên máy)
  await ctx.setOffline(true); offline = true;
  await page.reload();
  await page.waitForSelector('#gate', { state: 'hidden' });
  await page.click('[data-tab=bc]'); await page.click('[data-mode=month]');
  for (let i = 0; i < 12; i++) await page.click('[data-nav="-1"]');
  await page.waitForFunction(() => document.querySelectorAll('#rp .rl li').length >= 4);
  assert(!(await page.$('#rp .hint.warn')), 'không báo thiếu dữ liệu');
  await ctx.setOffline(false); offline = false;
  await page.click('[data-tab=viec]');

  // 13. giao diện tối
  await page.emulateMedia({ colorScheme: 'dark' });
  await shot('11-toi');
  await page.click('.card:has-text("Ống nước rò rỉ") .bd');
  await page.waitForSelector('#ph .pt.ok img');
  await page.$eval('#ph', el => el.scrollIntoView({ block: 'center' }));
  await shot('19-toi-anh');
  await page.click('#sh-x');
  await page.emulateMedia({ colorScheme: 'light' });

  console.log('sheet rows:', rows().length, 'api calls:', calls.length);
  console.log('ERRORS:', JSON.stringify(errors));
  assert.deepStrictEqual(errors, []);
  console.log('E2E PASSED');
  await browser.close(); srv.close();
})().catch(async e => { console.error('FAIL:', e); process.exit(1); });
