/* Tiện ích, lưu trữ trong trình duyệt, tạo CSV, ZIP và tải file */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const p2 = n => String(n).padStart(2, '0'), num = (v, d = 1) => v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
const day = d => { d = new Date(d); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }, hm = d => { d = new Date(d); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }, dmy = d => { d = new Date(d); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`; };
const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + p2(s % 60); };
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN, median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
const LS = { get(k, d) { try { return JSON.parse(localStorage.getItem('kt-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('kt-' + k, JSON.stringify(v)); } catch { } } };
const DB = (() => {
  const mem = new Map(); let dbp; const open = () => dbp ??= new Promise(r => { try { const q = indexedDB.open('kich-thich-song-nao', 1); q.onupgradeneeded = () => q.result.createObjectStore('runs', { keyPath: 'id' }); q.onsuccess = () => r(q.result); q.onerror = q.onblocked = () => r(null); } catch { r(null); } });
  const op = async (m, f, g) => { const d = await open(); if (!d) { DB.durable = false; return g(); } return new Promise((ok, no) => { const t = d.transaction('runs', m), q = f(t.objectStore('runs')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || Error('Không ghi được vào bộ nhớ trình duyệt')); }); };
  return { durable: true, put: r => op('readwrite', s => s.put(r), () => void mem.set(r.id, r)), all: () => op('readonly', s => s.getAll(), () => [...mem.values()]), get: id => op('readonly', s => s.get(id), () => mem.get(id)), del: id => op('readwrite', s => s.delete(id), () => void mem.delete(id)) };
})();

/* ---------- File kết quả ---------- */
const COLS = ['subject', 'task', 'block', 'trial', 'event', 'condition', 'onset_s', 'onset_utc', 'duration_s', 'key', 'rt_ms', 'correct', 'outcome', 'frame_drops', 'note'];
const csvCell = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const csvOf = run => '\ufeff' + [COLS.join(','), ...run.events.map(e => COLS.map(c => csvCell(c === 'subject' ? run.subject : c === 'task' ? run.task : e[c])).join(','))].join('\n') + '\n';
const jsonOf = run => JSON.stringify(run, null, 2);
const fileOf = run => `${day(run.started)}_${hm(run.started).replace(':', '')}_${run.subject}_${run.task}`;
const enc = s => new TextEncoder().encode(s), CRCT = Uint32Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1; return c; });
function zip(files) {
  const A = [], C = []; let off = 0; for (const [name, text] of files) { const u = enc(text), n = enc(name); let c = ~0; for (const b of u) c = CRCT[(c ^ b) & 255] ^ c >>> 8; c = ~c >>> 0; const h = (z) => { const b = new Uint8Array(z ? 46 : 30), v = new DataView(b.buffer), p = z ? 6 : 4; v.setUint32(0, z ? 0x02014b50 : 0x04034b50, true); if (z) { v.setUint16(4, 20, true); v.setUint32(42, off, true); } v.setUint16(p, 20, true); v.setUint16(p + 2, 0x800, true); v.setUint16(p + 8, 0x5c21, true); v.setUint32(p + 10, c, true); v.setUint32(p + 14, u.length, true); v.setUint32(p + 18, u.length, true); v.setUint16(p + 22, n.length, true); return b; }; A.push(h(), n, u); C.push(h(1), n); off += 30 + n.length + u.length; }
  const cs = C.reduce((s, x) => s + x.length, 0), e = new Uint8Array(22), v = new DataView(e.buffer); v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, cs, true); v.setUint32(16, off, true); return new Blob([...A, ...C, e], { type: 'application/zip' });
}
let DL = null; if (self.claude?.use) claude.use('downloads').then(d => DL = d).catch(() => { });
async function save(name, data) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: name.endsWith('json') ? 'application/json' : 'text/csv;charset=utf-8' });
  try { if (DL) await DL.save({ filename: name, data: blob }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4); } toast('Đã tạo ' + name); return true; }
  catch (e) { toast(e.code === 'declined' ? 'Đã huỷ lưu file.' : e.code === 'rate_limited' ? 'Đang có một yêu cầu lưu khác, thử lại sau giây lát.' : 'Chưa lưu được file. Hãy mở trang bằng trình duyệt trên máy tính.', 1); return false; }
}
let tT; function toast(m, bad) { const t = $('#toast'); t.textContent = m; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(tT); tT = setTimeout(() => t.className = '', bad ? 6000 : 3000); }
