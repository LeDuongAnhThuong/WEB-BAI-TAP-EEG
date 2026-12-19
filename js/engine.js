/* Trang 3 · bộ máy chạy chung cho mọi bài.
   Chuỗi kích thích tính trước. Hình vẽ theo requestAnimationFrame. Âm đặt lịch bằng đồng hồ AudioContext. Không gọi mạng khi đang chạy. */
const bus = 'BroadcastChannel' in self ? new BroadcastChannel('kt-nguoi-do') : null;
const W = '#fff', KEYL = { Space: 'Phím cách', ArrowLeft: '←', ArrowRight: '→', KeyD: 'D', KeyV: 'V', KeyX: 'X' }, KEYC = { Space: 'space', ArrowLeft: 'left', ArrowRight: 'right', KeyD: 'D', KeyV: 'V', KeyX: 'X' };
const Sound = {
  ctx: null, live: new Set(), ring: [],
  open() { const A = self.AudioContext || self.webkitAudioContext; if (!A) return null; this.ctx ??= new A({ latencyHint: 'interactive' }); this.ctx.resume?.(); return this.ctx; },
  get lat() { const c = this.ctx; return c ? Math.min(300, (c.outputLatency || c.baseLatency || 0) * 1000) : 0; },
  /* currentTime nhảy theo khối mẫu: giữ 90 lần đọc gần nhất, lấy hiệu lớn nhất để quy đổi đồng hồ ổn định */
  sample() { if (!this.ctx) return 0; this.ring.push(this.ctx.currentTime * 1000 - performance.now()); if (this.ring.length > 90) this.ring.shift(); return Math.max(...this.ring); },
  /* Phát sao cho âm ra loa vào thời điểm at (theo performance.now), đã bù độ trễ đầu ra mà trình duyệt báo */
  at(f, at, len, vol) {
    const c = this.open(); if (!c) return at; const d = this.sample(), t = Math.max(c.currentTime + .004, (at + d - this.lat) / 1000), o = c.createOscillator(), g = c.createGain(), L = len / 1000, r = Math.min(.005, L / 4);
    o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + r); g.gain.setValueAtTime(vol, t + L - r); g.gain.linearRampToValueAtTime(0, t + L); o.connect(g).connect(c.destination); o.start(t); o.stop(t + L + .02); this.live.add(o); o.onended = () => this.live.delete(o); return t * 1000 - d + this.lat;
  },
  hush() { for (const o of this.live) try { o.onended = null; o.stop(); o.disconnect(); } catch { } this.live.clear(); }
};
function measure(n) { return new Promise(r => { const a = []; let p; const f = t => { if (p) a.push(t - p); p = t; a.length < n ? requestAnimationFrame(f) : r(a); }; requestAnimationFrame(f); }).then(a => { const m = median(a), F = a.reduce((s, v) => s + v, 0) / a.reduce((s, v) => s + Math.max(1, Math.round(v / m)), 0); return { F, hz: 1000 / F, drops: a.filter(v => v > F * 1.5).length, n: a.length, jit: Math.sqrt(mean(a.filter(v => v < F * 1.5).map(v => (v - F) ** 2))) }; }); }

let RUN = null;
class Runner {
  constructor(t, p, o) { Object.assign(this, { t, p, o, root: $('#run'), ev: [], keys: val(t, 'keys', p) || [], vol: o.vol, pd: o.pd, st: 'idle' }); this.win = t.win || 1000; this.seed = p.seed === '' ? crypto.getRandomValues(new Uint32Array(1))[0] % 1e9 : +p.seed; this.plan = makePlan(t, p, this.seed); }
  /* ---- giao diện ---- */
  card(h) { const u = $('.ui', this.root); u.innerHTML = h ? `<section>${h}</section>` : ''; u.hidden = !h; }
  ask(guard = 350) { this.st = 'card'; return new Promise((r, no) => { this.reject = no; const t0 = performance.now(); this.pick = v => { this.pick = null; this.st = 'idle'; r(v); }; $$('button[data-v]', this.root).forEach(b => b.onclick = () => performance.now() - t0 > guard && this.pick?.(b.dataset.v)); $('button.go', this.root)?.focus({ preventScroll: true }); }); }
  async start() {
    RUN = this; const b = document.body; b.classList.add('running'); this.root.hidden = false; this.root.innerHTML = '<canvas></canvas><div class="ui" hidden></div><div class="pads" hidden></div><div class="halt" hidden></div>'; this.cv = $('canvas', this.root); this.g = this.cv.getContext('2d', { alpha: false });
    const on = [[window, 'resize', () => this.size()], [window, 'keydown', e => this.key(e)], [document, 'fullscreenchange', () => { if (!document.fullscreenElement) this.halt('Thoát toàn màn hình'); }], [document, 'visibilitychange', () => document.hidden && this.halt('Trang bị ẩn')], [window, 'blur', () => this.st === 'block' && this.log({ event: 'note', note: 'Cửa sổ mất focus' })]]; on.forEach(([t, e, f]) => t.addEventListener(e, f)); this.size();
    try { this.m = await measure(60); this.F = this.m.F; await this.media(); await this.flow(); this.ok = true; } catch (e) { if (e !== 'stop') { console.error(e); toast('Bài dừng vì lỗi: ' + e.message, 1); } }
    Sound.hush(); on.forEach(([t, e, f]) => t.removeEventListener(e, f)); this.vid?.pause(); this.st = 'idle'; this.tell({ phase: 'Kết thúc' }); RUN = null; b.classList.remove('running'); this.root.hidden = true; this.root.innerHTML = ''; return this.result();
  }
  size() { const d = devicePixelRatio || 1; this.w = innerWidth; this.h = innerHeight; this.cv.width = this.w * d; this.cv.height = this.h * d; this.g.setTransform(d, 0, 0, d, 0, 0); this.clear(); }
  clear() { this.g.fillStyle = '#000'; this.g.fillRect(0, 0, this.w, this.h); }
  async media() {
    const F = this.o.files?.[this.t.id] || {}; if (F.film?.[0]) { const v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.src = URL.createObjectURL(F.film[0]); await v.play().then(() => this.vid = v).catch(() => toast('Không mở được file video, dùng hình có sẵn.', 1)); }
    if (F.pics?.length) { this.pics = { 1: [], 0: [], '-1': [] }; for (const f of F.pics) { const n = f.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), k = /vui/.test(n) ? 1 : /buon/.test(n) ? -1 : /trung/.test(n) ? 0 : null; if (k != null) this.pics[k].push(await createImageBitmap(f)); } }
  }
  /* ---- trình tự: hướng dẫn, làm thử, mốc bắt đầu, các phần và nghỉ, mốc kết thúc ---- */
  async flow() {
    const t = this.t, p = this.p, B = this.plan.length, keys = this.keys.length ? `<p class="keys">${this.keys.map(k => `<kbd>${KEYL[k]}</kbd>`).join('')}</p>` : '', pr = p.practice && t.np, only = this.o.preview; this.phase('Hướng dẫn');
    const pos = this.o.of > 1 ? `<p class="dim">Bài ${this.o.i} trên ${this.o.of}</p>` : '';
    this.card(`${pos}<h1>${esc(t.n)}</h1><p class="big">${esc(val(t, 'text', p))}</p>${keys}<div class="row"><button data-v="x">Thoát</button><button class="go" data-v="go">${pr || only ? 'Làm thử' : 'Tiếp tục'}</button></div>`); if (await this.ask() === 'x') throw 'stop';
    while (pr || only) {
      this.phase('Làm thử'); const r = rng(this.seed + 99), it = t.build(p, r, 2, t.np, true); await this.block(it, 0); const s = this.score.filter(i => i.outcome), k = s.filter(i => i.correct).length; this.phase('Xong làm thử');
      this.card(`<h1>Đã xong phần làm thử</h1>${s.length ? `<p class="big">Bạn làm đúng ${k} trên ${s.length} lượt.</p>` : ''}<div class="row"><button data-v="again">Làm lại</button><button class="go" data-v="go">${only ? 'Đóng xem thử' : 'Tiếp tục'}</button></div>`); if (await this.ask(1000) === 'go') break;
    } if (only) throw 'stop';
    const c = b => { const q = t.card?.(p, b); return q ? `<p class="next"><b>${esc(q[0])}</b>${esc(q[1])}</p>` : ''; };
    this.phase('Chờ bắt đầu'); this.card(`<h1>Sẵn sàng</h1><p class="big">Ngồi thoải mái, nhìn vào giữa màn hình.</p>${c(1)}<div class="op"><b>Dành cho người đo</b><ol><li>Bấm ghi trên máy EEG.</li><li>Bấm Bắt đầu ở đây.</li><li>Nghe ba tiếng bíp cách đều, bấm marker đúng tiếng thứ ba.</li></ol></div><button class="go" data-v="go">Bắt đầu</button>`); await this.ask(); this.card('');
    this.started = Date.now(); this.t0 = await this.mark('start');
    for (let b = 1; b <= B; b++) {
      this.b = b; await this.block(this.plan[b - 1], b); if (b === B) break; const s = +p.rest; let k = s; this.phase(`Nghỉ sau phần ${b}`); const r0 = performance.now(); this.log({ event: 'rest', condition: 'break', block: b, t: r0 }); const R = this.ev.at(-1);
      this.card(`<h1>Nghỉ một chút</h1><p class="big">Bạn đã xong ${b} trên ${B} phần. Thả lỏng và chớp mắt thoải mái.</p><div class="bar"><i style="width:${b / B * 100}%"></i></div>${c(b + 1)}<p id="cd" class="dim"></p><button class="go" data-v="go">Tiếp tục</button>`); const f = () => { const e = $('#cd'); if (e) e.textContent = k > 0 ? `Nên nghỉ thêm ${k} giây` : 'Bấm khi đã sẵn sàng'; }; f(); const iv = setInterval(() => { k--; f(); }, 1000); await this.ask(1500).finally(() => clearInterval(iv)); R.duration_s = (performance.now() - r0) / 1000; this.card('');
    }
    this.b = null; await this.mark('end'); this.phase('Xong bài'); this.done = true;
    this.card(`<h1>Xong rồi, cảm ơn bạn</h1><p class="big">Ngồi yên thêm giây lát.</p><div class="op"><b>Dành cho người đo</b><p>${this.o.i < this.o.of ? `Bài kế tiếp: ${esc(this.o.next)}. Có thể để máy EEG ghi tiếp, hoặc dừng và ghi file mới.` : 'Dừng ghi trên máy EEG.'}</p></div><button class="go" data-v="go">${this.o.i < this.o.of ? 'Sang bài kế tiếp' : 'Xem kết quả'}</button>`); await this.ask();
  }
  /* Ba tiếng bíp cách nhau 1 giây kèm ba lần nháy. Tiếng thứ ba là giây 0 của file kết quả */
  mark(k) {
    this.phase(k === 'start' ? 'Mốc bắt đầu' : 'Mốc kết thúc'); this.st = 'mark'; return new Promise((ok, no) => { this.reject = no; let T; this.remark = () => { this.ev = this.ev.filter(e => !(e.event === 'mark' && e.condition.startsWith(k))); T = 0; requestAnimationFrame(go); }; const go = ts => { if (this.st !== 'mark') return; if (!T) { T = ts + 900; for (let i = 0; i < 3; i++) { const a = Sound.at(1500, T + i * 1000, 120, this.vol); this.log({ event: 'mark', condition: `${k}_${i + 1}`, t: a, duration_s: .12 }); } this.tell({ mark: performance.timeOrigin + T + 2000 }); } const d = ts - T; this.clear(); this.cross(); this.sq(d > -this.F / 2 && d < 2200 && (d + this.F / 2) % 1000 < 120); if (d > 3200) { this.st = 'idle'; ok(T + 2000); } else requestAnimationFrame(go); }; requestAnimationFrame(go); });
  }
  /* ---- một phần ---- */
  block(items, b) {
    this.card(''); document.activeElement?.blur?.();
    const F = this.F, q = ms => Math.max(1, Math.round(ms / F)) * F; let tr = 0; this.items = items.map((i, k) => ({ ...i, k, b, tr: i.tr || ++tr, sound: !!i.snd && ['cross', 'film'].includes(i.d.t) && i.ev === 'stimulus' })); this.score = this.items.filter(i => i.ev === 'stimulus'); this.n = this.score.length; this.st = 'block'; this.k = 0; this.prac = !b; this.fb = null;
    const pads = $('.pads', this.root); if (this.keys.length && matchMedia('(pointer:coarse)').matches) { pads.hidden = false; pads.innerHTML = this.keys.map(k => `<button data-k="${k}">${KEYL[k]}</button>`).join(''); pads.onpointerdown = e => e.target.dataset.k && this.press(e.target.dataset.k, e.timeStamp); }
    return new Promise((ok, no) => {
      this.reject = no; const lay = (t, from) => { for (let i = from; i < items.length; i++) { const x = this.items[i]; x.at = t; x.end = t + (x.sound ? x.dur : q(x.dur)); t += x.sound ? q(x.dur + x.gap) : q(x.dur) + (x.gap > 1 ? q(x.gap) : 0); x.next = t; } };
      let prev = 0; this.loop = ts => {
        if (this.st !== 'block') return; if (!this.laid) { lay(ts + q(1000), this.k); this.laid = true; prev = 0; this.sync(); } Sound.sample();
        if (prev) { const d = Math.round((ts - prev) / F) - 1; if (d > 0) { const c = this.items[this.k]; c.drops = (c.drops || 0) + d; } } prev = ts;
        for (let i = this.k; i < Math.min(this.k + 3, items.length); i++) { const x = this.items[i]; if (x.snd && !x.snded && ts >= x.at - 200) { x.snded = 1; let a; x.snd.forEach(([f, o, l], j) => { const r = Sound.at(f, x.at + o, l, this.vol); if (!j) a = r; }); if (x.sound) x.t = a; } }
        let x = this.items[this.k]; while (ts >= x.next - F / 2 && x.on) { if (this.k === items.length - 1) { if (ts < x.next + (this.keys.length ? Math.max(0, Math.min(this.win, 1500) - (x.next - x.at)) : 0) + 400) break; this.st = 'idle'; this.laid = false; this.clear(); pads.hidden = true; this.close(); return ok(); } x = this.items[++this.k]; }
        if (!x.on && ts >= x.at - F / 2) { x.on = 1; x.t ??= ts; if (b) { this.log({ event: x.ev, condition: x.cond, block: b, trial: x.tr, t: x.t, duration_s: x.dur / 1000, item: x }); } if (x.hot || x.ev !== 'stimulus') x.shown = 1; }
        this.draw(x, ts); requestAnimationFrame(this.loop);
      }; this.laid = false; requestAnimationFrame(this.loop);
    });
  }
  /* Chốt kết quả từng lượt: đúng, sót, nhấn nhầm */
  close() { for (const i of this.score) { if (!('exp' in i) || !this.keys.length || !i.on || i.outcome === 'interrupted') continue; i.outcome ??= i.exp ? 'miss' : 'correct_rejection'; i.correct = /^(hit|correct_rejection)$/.test(i.outcome); } }
  press(code, time) {
    const now = performance.now(); if (!(time > 0 && time <= now + 5 && now - time < 2000)) time = now; if (this.st !== 'block' || !this.keys.includes(code)) return; let x = null; for (const i of this.score) if (i.on && i.t <= time) x = i; const rt = x ? time - x.t : null;
    let out = ''; if (x && 'exp' in x && rt >= 100 && rt <= this.win && !x.outcome) { out = x.outcome = x.exp === null ? 'false_alarm' : code === x.exp ? 'hit' : 'wrong'; x.rt = rt; x.key = KEYC[code]; if (this.prac) this.fb = { ok: out === 'hit', t: now + 400 }; }
    if (this.prac) return; this.log({ event: 'response', condition: x?.cond || '', block: this.b, trial: x?.tr, t: time, key: KEYC[code], rt_ms: rt, outcome: out, correct: out ? out === 'hit' : '' }); this.tell({ resp: { key: KEYC[code], rt, out } });
  }
  key(e) {
    if (e.code === 'Escape' && this.st !== 'idle') { e.preventDefault(); return this.halt('Phím Esc'); }
    if (this.st === 'block' && this.keys.includes(e.code)) { e.preventDefault(); if (!e.repeat) this.press(e.code, e.timeStamp); }
  }
  /* Dừng ngay: tắt hình và âm. Có thể chạy tiếp từ lượt đang dở */
  async halt(why) {
    if (!['block', 'mark', 'card'].includes(this.st) || this.done || (this.st === 'card' && why === 'Trang bị ẩn')) return; const was = this.st; this.st = 'halt'; Sound.hush(); if (was !== 'card') this.clear(); const now = performance.now(), no = this.reject;
    if (this.started && (was !== 'block' || !this.prac)) { this.ev = this.ev.filter(e => e.t <= now); this.log({ event: 'note', note: 'Dừng: ' + why, block: this.b }); } const ph = this.ph; this.phase('Đang tạm dừng');
    const h = $('.halt', this.root), rs = was === 'block'; h.hidden = false; h.innerHTML = `<section><h1>Đã dừng</h1><p class="big">Nghỉ một chút, chờ người đo hướng dẫn.</p>${rs ? '<p class="dim">Chạy tiếp sẽ làm lại lượt đang dở.</p>' : ''}<div class="row"><button data-h="x">Kết thúc và lưu</button><button data-h="go" class="alt">Chạy tiếp</button></div></section>`;
    const r = await new Promise(f => { this.unhalt = f; h.onclick = e => e.target.dataset.h && f(e.target.dataset.h); }); h.hidden = true; this.unhalt = null; if (r === 'x') { if (rs) for (const i of this.items) if (i.on && i.tr === this.items[this.k].tr) i.outcome = 'interrupted'; return no('stop'); } if (this.o.fs && !document.fullscreenElement) await this.root.requestFullscreen?.().catch(() => { });
    if (!rs) { this.st = was; this.phase(ph); if (was === 'mark') this.remark(); return; }
    const c = this.items[Math.min(this.k, this.items.length - 1)]; let k = this.items.findIndex(i => i.tr === c.tr); for (let i = k; i < this.items.length; i++) { const x = this.items[i]; if (x.on) { const e = this.ev.find(e => e.item === x); if (e) { e.outcome = 'interrupted'; e.item = null; e.duration_s = Math.min(e.duration_s, (now - e.t) / 1000); } } for (const q of ['on', 'snded', 't', 'outcome', 'rt', 'key', 'drops', 'correct']) delete x[q]; } this.k = k;
    if (!this.prac) this.log({ event: 'note', note: 'Chạy tiếp', block: this.b }); this.phase(this.prac ? 'Làm thử' : `Phần ${this.b}`); this.st = 'block'; this.laid = false; requestAnimationFrame(this.loop);
  }
  /* ---- nhật ký và cửa sổ người đo ---- */
  log(o) { if (!this.started) return; this.ev.push({ t: performance.now(), block: this.b ?? '', trial: '', condition: '', ...o }); }
  note(s) { this.log({ event: 'note', note: s }); }
  phase(s) { this.ph = s; this.tell({ phase: s }); }
  tell(o) { bus?.postMessage({ k: 'run', task: this.t.n, subject: this.o.subject, phase: this.ph, b: this.b || 0, B: this.plan.length, ...o }); }
  sync() { const O = performance.timeOrigin; this.tell({ phase: this.prac ? 'Làm thử' : `Phần ${this.b}`, keys: this.keys, items: this.items.map(i => ({ at: O + i.at, end: O + i.next, c: i.cond, tr: i.tr, hot: !!i.hot, s: i.ev === 'stimulus' })) }); }
  result() {
    this.close?.call({ ...this, score: this.score || [] }); if (!this.started) return null; const now = performance.now(), O = performance.timeOrigin, t0 = this.t0 ?? this.ev.find(e => e.condition === 'start_3')?.t ?? this.ev[0]?.t ?? now, all = this.ev.filter(e => e.t <= now).sort((a, b) => a.t - b.t);
    const events = all.map(({ t, item: x, ...e }) => ({ block: e.block ?? '', trial: e.trial ?? '', event: e.event, condition: e.condition || '', onset_s: +((t - t0) / 1000).toFixed(4), onset_utc: new Date(O + t).toISOString(), duration_s: e.duration_s != null ? +e.duration_s.toFixed(4) : '', key: e.key ?? x?.key ?? '', rt_ms: e.rt_ms != null ? +e.rt_ms.toFixed(1) : x?.rt != null ? +x.rt.toFixed(1) : '', correct: e.correct ?? x?.correct ?? '', outcome: e.outcome || x?.outcome || '', frame_drops: x ? x.drops || 0 : '', note: e.note || '' }));
    return { id: this.started + '-' + this.t.id, subject: this.o.subject, session_note: this.o.note, task: this.t.id, task_name: this.t.n, started: this.started, completed: !!this.done, zero: 'onset_s = 0 tại tiếng bíp thứ ba của mốc bắt đầu', seed: this.seed, settings: { ...this.p, seed: this.seed }, volume: this.vol, light_square_each_stimulus: this.pd, refresh_hz: +this.m.hz.toFixed(3), audio_output_latency_ms: +Sound.lat.toFixed(1), screen: `${screen.width}x${screen.height}@${devicePixelRatio}`, browser: navigator.userAgent, summary: summarize(events), events };
  }
  /* ---- vẽ ---- */
  cross() { const g = this.g, x = this.w / 2, y = this.h / 2; g.strokeStyle = '#b9b9b9'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 15, y); g.lineTo(x + 15, y); g.moveTo(x, y - 15); g.lineTo(x, y + 15); g.stroke(); }
  sq(on) { if (on) { this.g.fillStyle = W; this.g.fillRect(0, this.h - 60, 60, 60); } }
  draw(x, ts) {
    const g = this.g, cx = this.w / 2, cy = this.h / 2, m = Math.min(this.w, this.h), d = x.d, el = ts - x.at, vis = x.on && ts < x.end - this.F / 2; this.clear();
    if (d.t === 'film') this.film(ts); else if (d.t === 'checker') this.checker(x.on ? d.k : 1 - d.k, d.s, m); else if (!(vis && !['cross'].includes(d.t)) && d.t !== 'flash') this.cross();
    if (vis) switch (d.t) {
      case 'circle': g.fillStyle = '#5f93ff'; g.beginPath(); g.arc(cx, cy, m * .11, 0, 7); g.fill(); break;
      case 'square': g.fillStyle = '#ff8547'; g.fillRect(cx - m * .1, cy - m * .1, m * .2, m * .2); break;
      case 'cross2': g.strokeStyle = '#ff8547'; g.lineWidth = m * .045; g.beginPath(); for (const s of [1, -1]) { g.moveTo(cx - m * .085, cy - s * m * .085); g.lineTo(cx + m * .085, cy + s * m * .085); } g.stroke(); break;
      case 'novel': g.fillStyle = `hsl(${d.h} 75% 65%)`; g.beginPath(); d.a.forEach((r, i) => { const a = i / 7 * 6.283; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r * m * .14, cy + Math.sin(a) * r * m * .14); }); g.closePath(); g.fill(); break;
      case 'flash': g.fillStyle = W; g.fillRect(0, 0, this.w, this.h); break;
      case 'flicker': { const v = Math.round(127.5 * (1 - Math.cos(2 * Math.PI * d.f * Math.max(0, el) / 1000))), s = Math.min(m * .6, 500); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(cx - s / 2, cy - s / 2, s, s); g.strokeStyle = '#ff3b30'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - 17, cy); g.lineTo(cx + 17, cy); g.moveTo(cx, cy - 17); g.lineTo(cx, cy + 17); g.stroke(); break; }
      case 'text': g.fillStyle = d.c || W; g.font = `600 ${m * d.z}px "Be Vietnam Pro",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(d.s, cx, cy, this.w * .92); break;
      case 'arrow': { const s = d.s ? 1 : -1, u = m * .05; g.fillStyle = W; g.beginPath(); [[-3, -.7], [.8, -.7], [.8, -2], [3.4, 0], [.8, 2], [.8, .7], [-3, .7]].forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](cx + s * a * u, cy + b * u)); g.closePath(); g.fill(); break; }
      case 'face': { const P = this.pics?.[d.m]; if (P?.length) { const im = P[d.q * P.length | 0], s = Math.min(this.w * .7 / im.width, this.h * .7 / im.height); g.drawImage(im, cx - im.width * s / 2, cy - im.height * s / 2, im.width * s, im.height * s); break; } const r = m * .22; g.strokeStyle = g.fillStyle = W; g.lineWidth = r * .07; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * r * .36, cy - r * .16, r * .085, 0, 7); g.fill(); g.beginPath(); g.moveTo(cx + s * r * .2, cy - r * (d.m < 0 ? .5 : .42)); g.lineTo(cx + s * r * .54, cy - r * (d.m < 0 ? .34 : .44)); g.stroke(); } g.beginPath(); g.moveTo(cx - r * .42, cy + r * (.42 - d.m * .08)); g.quadraticCurveTo(cx, cy + r * (.42 + d.m * .4), cx + r * .42, cy + r * (.42 - d.m * .08)); g.stroke(); }
    }
    if (this.fb && performance.now() < this.fb.t) { g.fillStyle = this.fb.ok ? '#6fdcb0' : '#ff9c85'; g.font = '600 26px "Be Vietnam Pro",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(this.fb.ok ? 'Đúng' : 'Chưa đúng', cx, cy + m * .3); }
    if (this.pd && x.on && x.ev === 'stimulus') this.sq(ts - x.t < 100 - this.F / 2);
  }
  checker(k, c, m) { const g = this.g, n = Math.floor(m * .8 / c / 2) * 2, x0 = this.w / 2 - n * c / 2, y0 = this.h / 2 - n * c / 2; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y + k) & 1 ? W : '#000'; g.fillRect(x0 + x * c, y0 + y * c, c, c); } g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(this.w / 2, this.h / 2, 6, 0, 7); g.fill(); }
  /* Phim câm cho MMN: video của người đo, hoặc các hình trôi chậm không theo nhịp âm */
  film(ts) { const g = this.g, v = this.vid; if (v?.videoWidth) { const s = Math.min(this.w / v.videoWidth, this.h / v.videoHeight); g.drawImage(v, (this.w - v.videoWidth * s) / 2, (this.h - v.videoHeight * s) / 2, v.videoWidth * s, v.videoHeight * s); return; } const t = ts / 1000; for (let i = 0; i < 9; i++) { g.fillStyle = `hsl(${(i * 41 + t * 3) % 360} 45% 42%)`; g.beginPath(); g.arc(this.w * (.5 + .42 * Math.sin(t * (.05 + i * .013) + i * 1.7)), this.h * (.5 + .4 * Math.cos(t * (.043 + i * .011) + i * 2.3)), Math.min(this.w, this.h) * (.05 + .018 * (i % 4)), 0, 7); g.fill(); } }
}
function summarize(ev) {
  const S = ev.filter(e => e.event === 'stimulus' && e.outcome !== 'interrupted'), k = o => S.filter(e => e.outcome === o).length, rt = S.filter(e => e.outcome === 'hit').map(e => e.rt_ms), C = {}; S.forEach(e => { const c = C[e.condition] ??= { n: 0, ok: 0, judged: 0, rt: [] }; c.n++; if (e.outcome) c.judged++; if (e.correct === true) c.ok++; if (e.outcome === 'hit') c.rt.push(e.rt_ms); });
  return { trials: S.length, scored: S.filter(e => e.outcome).length, hits: k('hit'), misses: k('miss'), wrong: k('wrong'), false_alarms: k('false_alarm'), correct: S.filter(e => e.correct === true).length, mean_rt_ms: rt.length ? +mean(rt).toFixed(1) : null, frame_drops: ev.reduce((s, e) => s + (+e.frame_drops || 0), 0), conditions: Object.fromEntries(Object.entries(C).map(([n, c]) => [n, { trials: c.n, correct: c.judged ? c.ok : null, mean_rt_ms: c.rt.length ? +mean(c.rt).toFixed(1) : null }])) };
}
/* Lệnh từ cửa sổ người đo */
if (bus) bus.addEventListener('message', ({ data: d }) => {
  if (d.k !== 'ctl') return; if (d.c === 'hello') { if (RUN) { RUN.st === 'block' && RUN.laid ? RUN.sync() : RUN.tell({}); } else bus.postMessage({ k: 'run', phase: 'Chưa chạy bài nào', idle: 1 }); return; } if (!RUN) return;
  if (d.c === 'pause') RUN.halt('Người đo tạm dừng'); if (d.c === 'resume') RUN.unhalt?.('go'); if (d.c === 'stop') RUN.unhalt ? RUN.unhalt('x') : (RUN.halt('Người đo dừng bài'), RUN.unhalt?.('x')); if (d.c === 'note') RUN.note(d.s); if (d.c === 'key') RUN.press(d.code, d.at - performance.timeOrigin);
});
