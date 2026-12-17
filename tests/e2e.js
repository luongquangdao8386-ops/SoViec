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

(async () => {
  await new Promise(r => srv.listen(8765, r));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], timezoneId: 'Asia/Ho_Chi_Minh', locale: 'vi-VN' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('https://fonts.googleapis.com/**', r => r.abort());
  await page.route(API, async route => {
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

  // 13. giao diện tối
  await page.emulateMedia({ colorScheme: 'dark' });
  await shot('11-toi');
  await page.emulateMedia({ colorScheme: 'light' });

  console.log('sheet rows:', rows().length, 'api calls:', calls.length);
  console.log('ERRORS:', JSON.stringify(errors));
  assert.deepStrictEqual(errors, []);
  console.log('E2E PASSED');
  await browser.close(); srv.close();
})().catch(async e => { console.error('FAIL:', e); process.exit(1); });
