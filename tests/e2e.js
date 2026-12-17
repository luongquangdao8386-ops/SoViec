// Chạy thử toàn bộ app trên khung iPhone, nối với Code.gs giả lập.
// Chạy: node tests/e2e.js  (cần playwright + chromium). Ảnh chụp lưu ở tests/shots/
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { makeEnv } = require('./gasmock');
const assert = require('assert');

const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const API = 'https://script.google.com/macros/s/AKfyTEST_123/exec';
let E = makeEnv();
let offline = false, calls = [];

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, s) => {
  const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s);
});

const sleep = ms => new Promise(r => setTimeout(r, ms));
const add1 = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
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
  const ctx = await browser.newContext({ ...devices['iPhone 13'], timezoneId: 'Asia/Ho_Chi_Minh', locale: 'vi-VN', permissions: ['clipboard-read', 'clipboard-write'] });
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
  // (Phiên 4) bấm vòng tròn thì hỏi lại; chạm ra ngoài hoặc “Chưa” thì không đổi gì
  const tick = async (id, ok) => {
    await page.click(`.card[data-id="${id}"] .chk`); await page.waitForSelector('#cf', { state: 'visible' });
    await sleep(450); await page.click(ok ? '#cf-ok' : '#cf-no'); await page.waitForSelector('#cf', { state: 'hidden' });
  };
  await page.click(`.card[data-id="${idDo}"] .chk`); await page.waitForSelector('#cf', { state: 'visible' });
  assert(/Xác nhận đã xong/.test(await page.textContent('#cf-h')) && /Đo cách điện/.test(await page.textContent('#cf-t')));
  await page.click('#cf-ok');                                        // chạm liền tay (dưới 0,4 giây): chưa tính
  assert(await page.isVisible('#cf'), 'chạm 2 lần liền không tự xác nhận');
  await shot('04a-xac-nhan-xong');
  await page.mouse.click(195, 80); await page.waitForSelector('#cf', { state: 'hidden' });
  await tick(idDo, false); await sleep(600);
  assert.strictEqual(rows().find(r => r[0] === idDo)[7], 'Mới', 'chưa xác nhận thì chưa xong');
  await tick(idDo, true);
  await page.waitForSelector('#toast:has-text("Đã xong")');
  await sleep(900);
  assert.strictEqual(rows().find(r => r[0] === idDo)[7], 'Xong');
  assert.strictEqual(rows().find(r => r[0] === idDo)[11], today);
  await page.click('#toast button');
  await sleep(900);
  assert.strictEqual(rows().find(r => r[0] === idDo)[7], 'Mới');
  await tick(idDo, true); await sleep(900);
  // (Phiên 4) việc đã xong: mở chi tiết, sửa nội dung và ngày xong, rồi chuyển về chưa làm
  await page.click('[data-f=xong]');
  await page.click(`.card[data-id="${idDo}"] .bd`);
  await page.waitForSelector('#dn .dbar'); assert(!(await page.isHidden('#dn-row')), 'có ô Ngày xong');
  await page.fill('#f-t', 'Đo cách điện động cơ bơm số 2');
  await page.fill('#f-done', add1(today, -1));
  await shot('04b-viec-da-xong');
  await page.click('#sh-ok'); await page.waitForSelector('#ov', { state: 'hidden' }); await sleep(900);
  let rDo = rows().find(r => r[0] === idDo);
  assert.deepStrictEqual([rDo[1], rDo[7], rDo[11]], ['Đo cách điện động cơ bơm số 2', 'Xong', add1(today, -1)]);
  await page.click(`.card[data-id="${idDo}"] .bd`); await page.click('#reopen');
  await page.waitForSelector('#toast:has-text("Đã chuyển về chưa làm")'); await sleep(900);
  rDo = rows().find(r => r[0] === idDo); assert.deepStrictEqual([rDo[7], rDo[11]], ['Mới', '']);
  // việc đã xong: bấm vòng tròn → hỏi “chuyển về chưa làm?”
  await page.click('[data-f=all]'); await tick(idDo, true); await sleep(700);
  await page.click('[data-f=xong]');
  await page.click(`.card[data-id="${idDo}"] .chk`); await page.waitForSelector('#cf', { state: 'visible' });
  assert(/chưa làm/.test(await page.textContent('#cf-h'))); await sleep(450); await page.click('#cf-ok'); await sleep(900);
  assert.strictEqual(rows().find(r => r[0] === idDo)[7], 'Mới');
  await page.click('[data-f=all]');
  await tick(idDo, true); await sleep(900);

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

  /* ================= Phiên 3 ================= */
  // 20. hiểu câu gõ: so khớp có dấu, đoán khu vực, người giao, hạn (ngày giả định: thứ năm 17/12/2026)
  const P3 = await page.evaluate(() => {
    const real = SoViecTest.today(); SoViecTest.today('2026-12-17');
    const S = {
      a: 'Làm việc với nhà thầu về tiến độ đến thứ 6', b: 'Lãnh đạo nhắc kiểm tra lại hồ sơ PCCC', c: 'Mua vật tư cho mùa mưa',
      d: 'anh Hùng giao sửa cửa cuốn kho nguyên liệu trước 20/12', e: 'chị Lan nhờ thay ổ cắm phòng kế toán',
      f: 'Thay bóng đèn hành lang tầng 2 cuối tuần', g: 'Kiểm tra tủ điện DB-02 xưởng 2 thứ 5 tuần sau', h: 'Bảo dưỡng máy phát điện cuối tháng',
      i: 'Nộp hồ sơ kiểm định thang máy ngày 28', j: 'Đi tuần thấy chập dây điện kho lạnh, xử lý ngay', k: 'Vệ sinh điều hòa văn phòng khi rảnh',
      l: 'pgđ yêu cầu lập dự toán cải tạo trạm bơm', m: 'Tháo giàn giáo sân sau ngày 5/1/2027', n: 'cn báo mất nước nhà ăn',
      o: 'Gặp nhà thầu sửa mái tôn xưởng in', p: 'thay den kho mai gap quan doc giao', q: 'Kiểm tra bình phòng cháy chữa cháy',
      // Phiên 4: câu góp ý sau khi dùng thật, và người giao / khu vực hay gặp
      r1: 'Thay CB tủ DB-03 xưởng 2', r2: 'Chị Hoa kho báo hỏng quạt', r3: 'Sửa máy ép số 4 trước thứ 2',
      r4: 'thay cb tu db-03 xuong 2', r5: 'chi hoa kho bao hong quat', r6: 'sua may ep so 4 truoc thu 2',
      s1: 'pgđ Tuấn nhắc thay đèn xưởng ép', s2: 'anh Tuấn giao kiểm tra rò khí trạm khí nén', s3: 'Trưởng ca báo kẹt băng tải kho bao bì',
      s4: 'QA yêu cầu vệ sinh quạt hút', s5: 'Thay ổ cắm phòng QA', s6: 'Kiểm tra camera kho báo động',
      s7: 'Chị Hoa kho báo cáo tồn vật tư', s8: 'Bảo dưỡng máy nén khí số 2 sang tuần', s9: 'Sửa tủ lạnh nhà ăn',
      s10: 'Theo yêu cầu của phòng QA, kiểm tra đèn kho bao bì', s11: 'Tủ điện DB-02 cháy cầu chì'
    };
    const out = {};
    for (const k in S) { const p = SoViecTest.parse(S[k]); out[k] = { ...p, cat: SoViecTest.detect(S[k], p.area) }; }
    SoViecTest.today(real);
    return out;
  });
  console.log('parse P3:', JSON.stringify(P3));
  const eq = (k, o) => { for (const f in o) assert.strictEqual(P3[k][f], o[f], k + '.' + f + ': ' + JSON.stringify(P3[k])); };
  eq('a', { cat: 'khac', due: '2026-12-18' });                       // “đến” không còn thành “đèn”, “với” không thành “vòi”
  eq('b', { cat: 'giay' });                                          // “lãnh đạo” không thành “lạnh”
  eq('c', { cat: 'giay' });
  eq('d', { by: 'Anh Hùng', area: 'Kho nguyên liệu', due: '2026-12-20' });
  eq('e', { by: 'Chị Lan', area: 'Phòng kế toán', cat: 'dien' });
  eq('f', { area: 'Hành lang tầng 2', due: '2026-12-19', cat: 'den' });
  eq('g', { area: 'Tủ điện DB-02', due: '2026-12-24', cat: 'dien' });
  eq('h', { due: '2026-12-31', cat: 'may' });
  eq('i', { due: '2026-12-28', cat: 'giay' });
  eq('j', { by: 'Tự phát hiện', area: 'Kho lạnh', pri: 'gap', cat: 'dien' });
  eq('k', { pri: 'thap', area: 'Văn phòng', cat: 'hvac' });
  eq('l', { by: 'Phó giám đốc Tuấn', area: 'Trạm bơm' });
  eq('m', { due: '2027-01-05', area: 'Sân' });
  eq('n', { due: undefined, cat: 'nuoc', area: 'Nhà ăn' });           // “cn” (công nhân) không thành chủ nhật
  eq('o', { due: undefined, area: 'Xưởng in' });                      // “mái” không thành “mai”
  eq('p', { due: '2026-12-18', pri: 'gap', by: 'Quản đốc xưởng', cat: 'den' });   // gõ không dấu vẫn hiểu
  eq('q', { area: undefined });                                      // “phòng cháy” không phải khu vực
  // Phiên 4
  eq('r1', { cat: 'dien', area: 'Tủ DB-03' });
  eq('r2', { by: 'Phòng Kho', cat: 'hvac', area: undefined });       // “kho” là bộ phận của chị Hoa, không phải khu vực
  eq('r3', { due: '2026-12-21', cat: 'may', area: 'Xưởng ép' });     // trước thứ 2 = thứ 2 tuần sau (hôm nay thứ 5)
  eq('r4', { cat: 'dien' }); eq('r5', { by: 'Phòng Kho', cat: 'hvac' }); eq('r6', { due: '2026-12-21', cat: 'may' });
  eq('s1', { by: 'Phó giám đốc Tuấn', area: 'Xưởng ép', cat: 'den' });
  eq('s2', { by: 'Phó giám đốc Tuấn', area: 'Trạm khí nén', cat: 'khi' });
  eq('s3', { by: 'Trưởng ca', area: 'Kho bao bì', cat: 'may' });
  eq('s4', { by: 'Phòng QA', cat: 'hvac' });
  eq('s5', { by: undefined, area: 'Phòng QA', cat: 'dien' });       // không có chữ giao/báo/nhờ: phòng QA là nơi làm việc
  eq('s6', { by: undefined, area: 'Kho' });                         // “báo động” không phải “báo”
  eq('s7', { by: 'Phòng Kho', cat: 'giay' });
  eq('s8', { due: '2026-12-21', area: 'Trạm khí nén', cat: 'khi' });
  eq('s9', { area: 'Nhà ăn', cat: 'hvac' });                         // “tủ lạnh” không phải tủ điện
  eq('s10', { by: 'Phòng QA', area: 'Kho bao bì', cat: 'den' });
  eq('s11', { area: 'Tủ điện DB-02', cat: 'dien' });

  // 24. (Phiên 4) nút chọn nhanh có sẵn người giao / khu vực hay gặp; câu góp ý ghi đúng
  await addTask('Chị Hoa kho báo hỏng quạt', {
    check: async () => {
      const s = await page.textContent('#sum'); console.log('sum P4:', s);
      assert(/Phòng Kho/.test(s) && /Điều hoà/.test(s));
      await page.click('#more');
      const by = await page.$$eval('[data-fill=by]', l => l.map(b => b.dataset.v)), ar = await page.$$eval('[data-fill=area]', l => l.map(b => b.dataset.v));
      console.log('chips:', JSON.stringify({ by, ar }));
      for (const v of ['Phó giám đốc Tuấn', 'Trưởng ca', 'Phòng QA']) assert(by.includes(v), 'chip ' + v);
      for (const v of ['Xưởng ép', 'Kho bao bì', 'Trạm khí nén']) assert(ar.includes(v), 'chip ' + v);
      await page.click('[data-fill=area][data-v="Kho bao bì"]');
      await page.$eval('#f-area', el => el.scrollIntoView({ block: 'center' }));
      await shot('24-nut-hay-gap');
    }
  });
  await sleep(1200);
  const rp4 = rows().find(r => /Chị Hoa kho báo/.test(r[1]));
  assert.deepStrictEqual([rp4[2], rp4[3], rp4[4]], ['Phòng Kho', 'Kho bao bì', 'Điều hoà, thông gió']);

  // 21. từ khoá riêng: thêm trong Cài đặt → trang TuKhoa → dùng khi ghi việc
  await page.click('#gbtn'); await page.waitForSelector('#st-kw');
  await page.$eval('#st-kw', el => el.scrollIntoView({ block: 'start' }));
  await page.click('#kw-add'); assert(/Ghi từ khoá/.test(await page.textContent('#kw-err')));
  await page.fill('#kw-k', 'lò hơi'); await page.click('[data-kwf=area]'); await page.fill('#kw-v', 'Khu lò hơi'); await page.click('#kw-add');
  await page.waitForSelector('#toast:has-text("Đã thêm từ khoá")');
  await page.fill('#kw-k', 'camera'); await page.click('[data-kwf=cat]'); await page.click('[data-kwc=dien]'); await page.click('#kw-add');
  await page.fill('#kw-k', 'anh Tuấn'); await page.click('[data-kwf=by]'); await page.fill('#kw-v', 'Phó giám đốc'); await page.keyboard.press('Enter');
  await page.fill('#kw-k', 'PCCC'); await page.click('[data-kwf=cat]'); await page.click('[data-kwc=khac]'); await page.click('#kw-add');
  assert.strictEqual(await page.$$eval('.kwl li', l => l.length), 4);
  await page.$eval('#st-kw', el => el.scrollIntoView({ block: 'start' }));
  await shot('20-tu-khoa-rieng');
  await sleep(1200);
  console.log('TuKhoa sheet:', JSON.stringify(E.sheets.TuKhoa.data));
  assert.deepStrictEqual(E.sheets.TuKhoa.data.slice(1, 5), [['lò hơi', 'Khu vực', 'Khu lò hơi'], ['camera', 'Loại việc', 'Điện'], ['anh Tuấn', 'Người giao', 'Phó giám đốc'], ['PCCC', 'Loại việc', 'Khác']]);
  // xoá rồi hoàn tác
  await page.click('[data-kwdel="3"]'); await page.waitForSelector('#toast:has-text("Đã xoá từ khoá")');
  assert.strictEqual(await page.$$eval('.kwl li', l => l.length), 3);
  await page.click('#toast button'); await sleep(1000);
  assert.strictEqual(await page.$$eval('.kwl li', l => l.length), 4);
  assert.strictEqual(E.sheets.TuKhoa.getLastRow(), 5);
  await page.click('#st-x');
  await addTask('anh Tuấn nhắc thay camera lò hơi mai', {
    check: async () => { const s = await page.textContent('#sum'); console.log('sum kw:', s); assert(/Phó giám đốc/.test(s) && /Khu lò hơi/.test(s) && /Điện/.test(s) && /Hạn mai/.test(s)); await shot('21-ghi-viec-tu-khoa'); }
  });
  await sleep(1200);
  const rkw = rows().find(r => /camera lò hơi/.test(r[1]));
  assert.deepStrictEqual([rkw[2], rkw[3], rkw[4]], ['Phó giám đốc', 'Khu lò hơi', 'Điện']);
  // sửa thẳng trong Sheet → mở lại app thì thấy
  E.sheets.TuKhoa.data[5] = ['xưởng B', 'Khu vực', 'Xưởng bao bì'];
  await page.reload(); await page.waitForSelector('#gate', { state: 'hidden' }); await sleep(800);
  await page.click('#gbtn'); await page.waitForSelector('#st-kw');
  assert(/Xưởng bao bì/.test(await page.textContent('#st-kw')), 'từ khoá sửa trong Sheet hiện trong app');
  await page.click('#st-x');

  // 22. xuất Excel báo cáo tháng (và tuần)
  await page.click('[data-tab=bc]'); await page.click('[data-mode=month]');
  await page.waitForFunction(() => !document.querySelector('#rp .hint'));
  await page.$eval('#xlsx', el => el.scrollIntoView({ block: 'center' }));
  await shot('22-xuat-excel');
  const xl = async fn => { const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#xlsx')]); const p = path.join(OUT, dl.suggestedFilename()); await dl.saveAs(p); return p; };
  const xm = await xl();
  console.log('xlsx:', path.basename(xm), fs.statSync(xm).size + ' B');
  assert(/^So-viec_bao-cao-thang_\d{4}-\d{2}\.xlsx$/.test(path.basename(xm)));
  const nDone = +(await page.textContent('.rhero .big b'));
  const nTon = await page.$$eval('#rp h3', hs => +hs.find(h => /^Việc còn tồn/.test(h.textContent)).textContent.split('·')[1]);
  const py = `
import sys, json, openpyxl
wb = openpyxl.load_workbook(sys.argv[1])
o = {'names': wb.sheetnames}
s = wb.worksheets[0]; o['title'] = s['A1'].value; o['story'] = s['A5'].value
o['kpi'] = {s.cell(r, 1).value.split(' / ')[0]: s.cell(r, 2).value for r in range(8, 13)}
x = wb.worksheets[1]; o['xh'] = [c.value for c in x[1]]; o['xn'] = x.max_row - 1
o['xd'] = x['B2'].number_format if x.max_row > 1 else ''; o['xdv'] = str(x['B2'].value) if x.max_row > 1 else ''
t = wb.worksheets[2]; o['th'] = [c.value for c in t[1]]; o['tn'] = t.max_row - 1
o['rows'] = [[str(c.value) if c.value is not None else '' for c in r] for r in t.iter_rows(min_row=2)]
print(json.dumps(o, ensure_ascii=False))`;
  const X = JSON.parse(execFileSync('python3', ['-c', py, xm], { encoding: 'utf8' }));
  console.log('xlsx check:', JSON.stringify({ names: X.names, title: X.title, kpi: X.kpi, xn: X.xn, tn: X.tn, xd: X.xd }));
  // (Phiên 5) mặc định song ngữ: tên trang, tiêu đề, tiêu đề cột, đoạn tóm tắt có cả tiếng Việt và tiếng Trung
  assert.deepStrictEqual(X.names, ['Tóm tắt 摘要', 'Việc đã xong 已完成', 'Việc còn tồn 未完成']);
  assert(/^BÁO CÁO CÔNG VIỆC THÁNG \d+\/\d{4} \/ \d{4}年\d+月工作月报$/.test(X.title), X.title);
  assert.strictEqual(X.th[1], 'Nội dung\n内容'); assert(/\n已完成/.test(X.story), 'tóm tắt có tiếng Trung');
  assert(X.rows.some(r => /camera lò hơi/.test(r[1]) && r[2] === 'Điện / 电气' && r[3] === 'Phó giám đốc\n副总经理'), 'người giao có bản dịch');
  assert.strictEqual(X.kpi['Đã xong'], nDone); assert.strictEqual(X.xn, nDone);
  assert.strictEqual(X.kpi['Còn tồn'], nTon); assert.strictEqual(X.tn, nTon);
  assert(X.story && X.story.length > 10);
  if (nDone) { assert.strictEqual(X.xd, 'dd/mm/yyyy'); assert(/^\d{4}-\d{2}-\d{2}/.test(X.xdv), 'ngày là ngày thật trong Excel'); }
  await page.click('[data-mode=week]');
  const xw = await xl();
  assert(/^So-viec_bao-cao-tuan_\d{4}-\d{2}-\d{2}\.xlsx$/.test(path.basename(xw)));
  execFileSync('python3', ['-c', 'import sys,openpyxl; openpyxl.load_workbook(sys.argv[1])', xw]);

  // 25. (Phiên 5) song ngữ Việt – Trung: mặc định song ngữ; Cài đặt → Ngôn ngữ đổi sang chỉ tiếng Việt / chỉ tiếng Trung
  const CJK = /[\u4e00-\u9fff]/;
  const copyText = async () => {
    await page.click('#copy'); await sleep(300);
    const v = await page.$eval('#copytxt', el => el.hidden ? '' : el.value);
    return v || page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  };
  await page.click('[data-mode=month]'); await page.waitForFunction(() => !document.querySelector('#rp .hint'));
  assert(/Báo cáo công việc/.test(await page.textContent('#h1')) && /工作报告/.test(await page.textContent('#h1')));
  assert(/Tóm tắt/.test(await page.textContent('#rp')) && /摘要/.test(await page.textContent('#rp')));
  await shot('25a-bao-cao-song-ngu');
  const setL = async l => { await page.click('#gbtn'); await page.waitForSelector('#st-lang'); await page.click(`[data-lang=${l}]`); await sleep(200); await page.click('#st-x'); await sleep(200); };
  await setL('vi');
  { const at = await page.textContent('#app'); const i = at.search(CJK); assert(i < 0, 'chỉ tiếng Việt: còn chữ Trung: ' + at.slice(Math.max(0, i - 80), i + 40)); }
  const xv = await xl();
  const XV = JSON.parse(execFileSync('python3', ['-c', py, xv], { encoding: 'utf8' }));
  assert.deepStrictEqual(XV.names, ['Tóm tắt', 'Việc đã xong', 'Việc còn tồn']);
  assert(/^BÁO CÁO CÔNG VIỆC THÁNG \d+\/\d{4}$/.test(XV.title) && XV.th[1] === 'Nội dung' && !CJK.test(XV.story));
  await setL('zh');
  const zt = await page.textContent('#app'); console.log('zh h1:', await page.textContent('#h1'));
  assert(/工作报告/.test(zt) && !/Báo cáo công việc|Tóm tắt|Việc còn tồn/.test(zt), 'chỉ tiếng Trung');
  const XZ = JSON.parse(execFileSync('python3', ['-c', py, await xl()], { encoding: 'utf8' }));
  assert.deepStrictEqual(XZ.names, ['摘要', '已完成', '未完成']); assert(/^\d{4}年\d+月工作月报$/.test(XZ.title)); assert.strictEqual(XZ.th[1], '内容');
  const tz = await copyText(); console.log('copy zh:', tz.split('\n').slice(0, 3).join(' | '));
  assert(/工作月报/.test(tz) && /未完成工作/.test(tz));
  await shot('25b-bao-cao-tieng-trung');
  await page.click('[data-tab=viec]'); await sleep(300);
  assert(!/Tất cả|Hôm nay cần/.test(await page.textContent('#app')));
  await shot('25c-viec-tieng-trung');
  await page.click('#fab'); await page.fill('#f-t', 'Chị Hoa kho báo hỏng quạt mai'); await sleep(150); await page.click('#more');
  await shot('25d-ghi-viec-tieng-trung'); await page.click('#sh-x');
  await setL('bi');
  await shot('25e-viec-song-ngu');
  await page.click('#fab'); await page.fill('#f-t', 'Thay CB tủ DB-03 xưởng 2 thứ 2'); await sleep(150); await page.click('#more'); await sleep(100);
  await shot('25f-ghi-viec-song-ngu'); await page.click('#sh-x');
  await page.click('[data-tab=bc]'); await page.waitForFunction(() => !document.querySelector('#rp .hint'));
  const tb = await copyText(); console.log('copy bi:', tb.split('\n').slice(0, 4).join(' | '));
  assert(/^BÁO CÁO CÔNG VIỆC .* \/ .*工作(周|月)报/.test(tb), tb.slice(0, 80));
  await page.click('[data-tab=viec]');
  const miss = await page.evaluate(() => SoViecTest.miss()); console.log('chưa có tiếng Trung:', JSON.stringify(miss));
  assert.deepStrictEqual(miss, []);
  await page.click('[data-tab=viec]');

  // 26. (Phiên 5.1) dịch nội dung việc sang tiếng Trung: Apps Script nhờ Google Dịch, lưu trang DichTrung
  const KT = 'Kiểm tra máy nén khí số 2 kêu to';
  await page.waitForFunction(t => [...document.querySelectorAll('.card .tt')].some(e => e.textContent.startsWith(t) && /检查/.test(e.textContent)), KT, { timeout: 10000 });
  const dz = E.sheets.DichTrung.data; console.log('DichTrung:', dz.length - 1, 'dòng', JSON.stringify(dz.slice(0, 4)));
  assert.deepStrictEqual(dz[0], ['Tiếng Việt', '中文']);
  assert(dz.some(r => r[0] === KT && r[1] === '检查2号空压机噪音大') && dz.some(r => r[0] === 'Phòng máy nén'), 'nội dung và khu vực được dịch');
  assert.strictEqual(new Set(dz.map(r => r[0])).size, dz.length, 'không ghi trùng');
  assert(/检查2号空压机噪音大/.test(await page.textContent('#heroSlot')), 'ô Nên làm trước có bản dịch');
  // sửa bản dịch trong Sheet → mở lại app thì thấy bản sửa
  dz[dz.findIndex(r => r[0] === KT)][1] = '检查二号空压机异响';
  await page.reload(); await page.waitForSelector('#gate', { state: 'hidden' });
  await page.waitForFunction(() => /检查二号空压机异响/.test(document.querySelector('#list').textContent), null, { timeout: 10000 });
  await shot('26a-viec-dich-trung');
  await page.click(`.card:has-text("${KT}") .bd`); await page.waitForSelector('#f-zh');
  assert.strictEqual(await page.textContent('#f-zh'), '中文：检查二号空压机异响');
  await shot('26b-chi-tiet-dich'); await page.click('#sh-x');
  await page.click('#sbtn'); await page.fill('#q', '空压机'); await sleep(200);
  assert(/检查二号空压机异响/.test(await page.textContent('#list')), 'tìm được bằng chữ Trung');
  await page.click('#sbtn'); await sleep(100);
  // báo cáo: chữ sao chép và Excel có bản dịch
  await page.click('[data-tab=bc]'); await page.waitForFunction(() => !document.querySelector('#rp .hint'));
  const tbz = await copyText();
  assert(tbz.includes(KT) && tbz.includes('\n    检查二号空压机异响'), 'chữ sao chép có dòng tiếng Trung');
  const XB = JSON.parse(execFileSync('python3', ['-c', py, await xl()], { encoding: 'utf8' }));
  assert(XB.rows.some(r => r[1] === KT + '\n检查二号空压机异响'), 'Excel: nội dung hai dòng');
  await setL('zh'); await page.click('[data-tab=viec]'); await sleep(300);
  const lz = await page.textContent('#app');
  assert(/检查二号空压机异响/.test(lz) && !lz.includes(KT), 'chế độ 中文: chỉ bản dịch');
  await shot('26c-viec-chi-tieng-trung');
  await setL('vi'); await sleep(200);
  { const at = await page.innerText('#app'); const ci = at.search(/[\u4e00-\u9fff]/); assert(ci < 0 && at.includes(KT), 'chế độ Tiếng Việt: không hiện bản dịch: ' + at.slice(Math.max(0, ci - 60), ci + 30) + ' | ' + at.includes(KT)); }
  await setL('bi'); await page.click('[data-tab=viec]');

  // 13. giao diện tối
  await page.emulateMedia({ colorScheme: 'dark' });
  await shot('11-toi');
  await page.click('.card:has-text("Ống nước rò rỉ") .bd');
  await page.waitForSelector('#ph .pt.ok img');
  await page.$eval('#ph', el => el.scrollIntoView({ block: 'center' }));
  await shot('19-toi-anh');
  await page.click('#sh-x');
  await page.emulateMedia({ colorScheme: 'light' });

  // 23. iPhone đã lên app 3.0 nhưng Apps Script còn bản Phiên 2: việc vẫn gửi được, từ khoá chờ đến khi cập nhật Code.gs
  const OLD = path.join(OUT, 'Code-phien2.gs');
  fs.writeFileSync(OLD, execFileSync('git', ['show', '502a86a:apps-script/Code.gs'], { cwd: ROOT, encoding: 'utf8' }));
  process.env.CODE_GS = OLD; E = makeEnv(); delete process.env.CODE_GS;
  calls = [];
  await page.evaluate(() => { localStorage.clear(); });
  await page.evaluate(() => new Promise(ok => { const r = indexedDB.deleteDatabase('soviec'); r.onsuccess = r.onerror = r.onblocked = () => ok(); }));
  await page.reload(); await page.waitForSelector('#g-in'); await page.fill('#g-in', API); await page.click('#g-go');
  await page.waitForSelector('text=Tạo PIN 6 số'); await pinPress('112233'); await page.waitForSelector('text=Nhập lại PIN'); await pinPress('112233');
  await page.waitForSelector('#gate', { state: 'hidden' });
  await page.click('#gbtn'); await page.waitForSelector('#st-kw');
  await page.fill('#kw-k', 'lò hơi'); await page.click('[data-kwf=area]'); await page.fill('#kw-v', 'Khu lò hơi'); await page.click('#kw-add');
  await page.click('#st-x');
  await addTask('Kiểm tra van an toàn lò hơi hôm nay');
  await sleep(1500);
  const ro = rows().find(r => /van an toàn/.test(r[1]));
  assert(ro && ro[3] === 'Khu lò hơi', 'việc vẫn lên Sheet với Code.gs cũ');
  const st23 = await page.textContent('#sync'); console.log('old Code.gs:', st23);
  assert(/Còn 1 thay đổi/.test(st23) && /saveWords/.test(st23));
  // cập nhật Code.gs (giữ nguyên dữ liệu Sheet) → từ khoá tự gửi lên
  assert(!calls.includes('translate'), 'Code.gs cũ: không gọi dịch');
  const keep = E; E = makeEnv(); Object.assign(E.sheets, keep.sheets); Object.assign(E.props, keep.props); Object.assign(E.drive, keep.drive);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForFunction(() => /Đã đồng bộ/.test(document.querySelector('#sync').textContent), null, { timeout: 15000 });
  assert.deepStrictEqual(E.sheets.TuKhoa.data[1], ['lò hơi', 'Khu vực', 'Khu lò hơi']);
  // Code.gs cũ không có bản dịch: app không gọi translate; cập nhật Code.gs thì việc mới được dịch
  await page.waitForFunction(() => /〔Kiểm tra van an toàn lò hơi hôm nay〕/.test(document.querySelector('#list').textContent), null, { timeout: 10000 });
  assert(E.sheets.DichTrung.data.some(r => r[0] === 'Kiểm tra van an toàn lò hơi hôm nay'));

  console.log('sheet rows:', rows().length, 'api calls:', calls.length);
  console.log('ERRORS:', JSON.stringify(errors));
  assert.deepStrictEqual(errors, []);
  console.log('E2E PASSED');
  await browser.close(); srv.close();
})().catch(async e => { console.error('FAIL:', e); process.exit(1); });
