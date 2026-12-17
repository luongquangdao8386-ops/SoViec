/* Sổ việc – service worker (Phiên 2): mở app khi không có mạng.
 * Chỉ giữ các file giao diện của app (và phông chữ). KHÔNG đụng tới lời gọi Apps Script:
 * dữ liệu việc vẫn do app.js lưu trên máy và gửi lên Google Sheet.
 * Khi đổi app.js / app.css / config.js: tăng số ?v= trong index.html VÀ số VER dưới đây cho khớp.
 */
const VER = '4.1';
const CACHE = 'soviec-' + VER;
const FONTS = 'soviec-fonts';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest',
  'app.css?v=' + VER, 'app.js?v=' + VER, 'config.js?v=' + VER,
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('soviec-') && k !== CACHE && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Trang chính: lấy bản mới trên mạng (chờ tối đa 4 giây), không được thì dùng bản đã lưu.
async function page(req) {
  const c = await caches.open(CACHE);
  const net = fetch(req).then(res => {
    if (res.ok) c.put('index.html', res.clone());
    return res;
  });
  net.catch(() => {});
  const slow = new Promise(ok => setTimeout(ok, 4000));
  try {
    const res = await Promise.race([net, slow.then(() => null)]);
    if (res) return res;
  } catch (err) { /* mất mạng */ }
  const hit = await c.match('index.html');
  return hit || net;
}

// File của app và phông chữ: dùng bản đã lưu ngay, đồng thời tải bản mới về cho lần sau.
async function asset(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  const net = fetch(req).then(res => {
    if (res.ok || res.type === 'opaque') c.put(req, res.clone());
    return res;
  }).catch(() => hit || Response.error());
  return hit || net;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // lời gọi Apps Script (POST) đi thẳng ra mạng
  const u = new URL(req.url);
  if (u.origin === self.location.origin) {
    if (req.mode === 'navigate') return e.respondWith(page(req));
    if (u.pathname.endsWith('/sw.js')) return;
    return e.respondWith(asset(req, CACHE));
  }
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return e.respondWith(asset(req, FONTS));
});
