// Giả lập Apps Script + Google Sheet để chạy Code.gs trong Node (không cần Google)
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');

function makeEnv() {
  const sheets = {};
  const props = {};
  const cache = {};
  function Sheet(name) {
    const data = []; // mảng 2 chiều chuỗi
    const sh = {
      name, data,
      getMaxRows: () => 1000,
      getName: () => name,
      getLastRow: () => { for (let i = data.length - 1; i >= 0; i--) if ((data[i] || []).some(v => String(v ?? '') !== '')) return i + 1; return 0; },
      getLastColumn: () => { let m = 0; for (const row of data) for (let j = (row || []).length - 1; j >= m; j--) if (String(row[j] ?? '') !== '') { m = j + 1; break; } return m; },
      setFrozenRows() {}, setColumnWidth() {},
      deleteRow(r) { data.splice(r - 1, 1); },
      deleteRows(r, n) { data.splice(r - 1, n); },
      getRange(r, c, nr = 1, nc = 1) {
        const rg = {
          getValues() { const o = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) row.push(((data[r - 1 + i] || [])[c - 1 + j]) ?? ''); o.push(row); } return o; },
          getDisplayValues() { return rg.getValues().map(row => row.map(v => String(v))); },
          getDisplayValue() { return rg.getDisplayValues()[0][0]; },
          setValues(v) { for (let i = 0; i < nr; i++) { data[r - 1 + i] = data[r - 1 + i] || []; for (let j = 0; j < nc; j++) data[r - 1 + i][c - 1 + j] = v[i][j]; } return rg; },
          setValue(v) { return rg.setValues([[v]]); },
          setNumberFormat() { return rg; }, setVerticalAlignment() { return rg; }, setFontWeight() { return rg; },
          setBackground() { return rg; }, setFontColor() { return rg; },
          clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (data[r - 1 + i]) data[r - 1 + i][c - 1 + j] = ''; return rg; }
        };
        return rg;
      }
    };
    return sh;
  }
  const order = [];
  const ss = {
    getSheetByName: n => sheets[n] || null,
    insertSheet: (n, i) => { sheets[n] = Sheet(n); if (i === 0) order.unshift(n); else order.push(n); return sheets[n]; },
    getSheets: () => order.map(n => sheets[n])
  };
  // Google Drive giả lập: thư mục + file ảnh
  const drive = { folders: {}, files: {}, n: 0 };
  const newId = p => p + '_' + (++drive.n).toString().padStart(4, '0') + 'abcdefghijklmnopqrstu';
  function Folder(name) {
    const f = { id: newId('fold'), name, trashed: false };
    f.api = { getId: () => f.id, isTrashed: () => f.trashed, getName: () => f.name,
      createFile(blob) {
        const x = { id: newId('file'), name: blob.name, mime: blob.type, bytes: blob.bytes, parent: f.id, trashed: false, desc: '' };
        drive.files[x.id] = x;
        return fileApi(x);
      } };
    drive.folders[f.id] = f;
    return f;
  }
  function fileApi(x) {
    return { getId: () => x.id, getName: () => x.name, setDescription(d) { x.desc = d; return this; },
      setTrashed(v) { x.trashed = v; return this; }, isTrashed: () => x.trashed,
      getParents() { let done = false; return { hasNext: () => !done, next: () => { done = true; return drive.folders[x.parent].api; } }; },
      getBlob: () => ({ getContentType: () => x.mime, getBytes: () => x.bytes }) };
  }
  const iter = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
  const DriveApp = {
    getFolderById: id => { if (!drive.folders[id]) throw new Error('no folder'); return drive.folders[id].api; },
    getFoldersByName: n => iter(Object.values(drive.folders).filter(f => f.name === n).map(f => f.api)),
    createFolder: n => Folder(n).api,
    getFileById: id => { if (!drive.files[id]) throw new Error('no file'); return fileApi(drive.files[id]); }
  };
  const fmt = (d, tz, f) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
    return f.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute);
  };
  const ctx = {
    console,
    SpreadsheetApp: { getActive: () => ss },
    DriveApp, Logger: { log() {} },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: k => (k in props ? props[k] : null),
      setProperty: (k, v) => { props[k] = String(v); },
      setProperties: o => { for (const k in o) props[k] = String(o[k]); },
      deleteProperty: k => { delete props[k]; },
      getProperties: () => ({ ...props })
    }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (a, s) => [...crypto.createHash('sha256').update(s, 'utf8').digest()].map(b => (b > 127 ? b - 256 : b)),
      base64Encode: b => Buffer.from(b.map(x => (x + 256) % 256)).toString('base64'),
      base64Decode: s => [...Buffer.from(s, 'base64')].map(b => (b > 127 ? b - 256 : b)),
      newBlob: (bytes, type, name) => ({ bytes, type, name }),
      getUuid: () => crypto.randomUUID(),
      formatDate: fmt
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; }, getContent() { return s; } }) }
  };
  vm.createContext(ctx);
  const code = fs.readFileSync(process.env.CODE_GS || require('path').join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
  vm.runInContext(code + '\n;this.__api={doPost,doGet,setup,resetPin,luuTruNamCu,COLS};', ctx);
  const api = ctx.__api;
  return {
    api, props, cache, sheets, drive, ss,
    post: body => JSON.parse(api.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).getContent()),
    sheet: () => sheets.Viec
  };
}
module.exports = { makeEnv };
