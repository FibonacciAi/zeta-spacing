import * as C from './core.js';

const $ = (s) => document.querySelector(s);
const fmt = (n) => n.toLocaleString('en-US');
const pct = (v) => (v * 100).toFixed(v < 0.095 ? 1 : 0) + '%';
const COL = { cobalt: '#1e3cc8', ink: '#0e1630', tea: '#c9741a', teaLight: '#ffa042', green: '#0b8a69', sky: '#a9bcff', grid: '#e3e8f3' };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------------ data
let manifest = null;
const sets = {}; // key -> { ords, x (unfolded) }
const loading = {};
async function loadSet(key) {
  if (sets[key]) return sets[key];
  if (!loading[key]) loading[key] = (async () => {
    manifest = manifest || await (await fetch('data/manifest.json')).json();
    const m = manifest[key];
    const buf = await (await fetch('data/' + m.file)).arrayBuffer();
    const ords = C.decodeOrdinates(buf, m.first);
    const x = m.kind === 'absolute' ? C.unfoldAbsolute(ords, ords.length) : C.unfoldOffset(ords, Number(m.base), ords.length);
    return (sets[key] = { ords, x, m });
  })();
  return loading[key];
}

// ------------------------------------------------------------------ hero strip
const strip = (() => {
  const cv = $('#stripCanvas'), ctx = cv.getContext('2d');
  const ROW_H = 80, TOP = 6;
  const rows = [
    { name: 'Real zeta zeros', color: '#ffffff', pts: null, u0: 0 },
    { name: 'Sampled random matrix (GUE)', color: COL.sky, pts: null, u0: 0 },
    { name: 'Random points', color: COL.teaLight, pts: null, u0: 0 },
  ];
  const S = { off: 0, speed: 2.2, drifting: !reduceMotion, reveal: reduceMotion ? 1 : 0, listen: false, row: 0, lastPlayU: null, flash: 0, t: 0, W: 0, H: 0, dpr: 1, running: false, visible: true };
  const r = C.rng(20261128);
  rows[1].pts = C.gueUnfoldedPoints(1500, r).points; rows[1].u0 = rows[1].pts[0] + 5;
  rows[2].pts = C.poissonPoints(2600, r); rows[2].u0 = 50;

  function size() {
    const rect = cv.getBoundingClientRect();
    S.dpr = Math.min(window.devicePixelRatio || 1, 2);
    S.W = rect.width; S.H = rect.height;
    cv.width = Math.round(S.W * S.dpr); cv.height = Math.round(S.H * S.dpr);
  }
  const ppu = () => Math.max(21, Math.min(34, S.W / 38));
  function lowerBound(a, v) { let lo = 0, hi = a.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (a[mid] < v) lo = mid + 1; else hi = mid; } return lo; }

  function draw() {
    const { W, H, dpr } = S; if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const k = ppu(), vis = W / k, revealX = W * easeOut(S.reveal);
    ctx.font = '600 13px Bricolage, system-ui, sans-serif';
    ctx.textBaseline = 'alphabetic';
    rows.forEach((row, i) => {
      const y0 = TOP + i * ROW_H;
      const baseY = y0 + 70;
      ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(0, baseY + 1, W, 1);
      if (!row.pts) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.textAlign = 'left'; ctx.fillText(row.name + ' (loading)', 20, y0 + 14); return; }
      const lo = row.u0 + S.off, hi = lo + vis + 1;
      let idx = Math.max(0, lowerBound(row.pts, lo - 1)), tight = 0, prev = null;
      ctx.lineWidth = 2.4; ctx.strokeStyle = row.color;
      ctx.beginPath();
      const xs = [];
      for (; idx < row.pts.length && row.pts[idx] < hi; idx++) {
        const px = (row.pts[idx] - lo) * k;
        xs.push(px);
        if (px > revealX) continue;
        ctx.moveTo(px, baseY - 48); ctx.lineTo(px, baseY);
      }
      ctx.stroke();
      // tight pairs
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.6; ctx.beginPath();
      for (let j = 1; j < xs.length; j++) {
        if ((xs[j] - xs[j - 1]) / k < 0.25 && xs[j] <= revealX && xs[j] >= 0) {
          tight++;
          const a = xs[j - 1], b = xs[j], by = baseY + 7;
          ctx.moveTo(a, by - 4); ctx.lineTo(a, by); ctx.lineTo(b, by); ctx.lineTo(b, by - 4);
        }
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.textAlign = 'left'; ctx.fillText(row.name, 20 > W * .05 ? 20 : 20, y0 + 14);
      ctx.fillStyle = tight ? '#fff' : 'rgba(255,255,255,.62)'; ctx.textAlign = 'right';
      ctx.fillText(tight + (tight === 1 ? ' tight pair' : ' tight pairs') + ' in view', W - 20, y0 + 14);
    });
    if (S.listen) {
      const px = W * 0.2, a = 0.55 + 0.45 * Math.max(0, S.flash);
      ctx.strokeStyle = `rgba(255,160,66,${a})`; ctx.lineWidth = 2;
      const y = TOP + S.row * ROW_H;
      ctx.beginPath(); ctx.moveTo(px, y + 18); ctx.lineTo(px, y + 78); ctx.stroke();
      ctx.fillStyle = COL.teaLight; ctx.beginPath(); ctx.arc(px, y + 18, 3 + 3 * Math.max(0, S.flash), 0, 7); ctx.fill();
    }
  }
  const easeOut = (t) => 1 - Math.pow(1 - Math.min(1, t), 3);

  let last = 0;
  function frame(ts) {
    const dt = Math.min(0.1, (ts - last) / 1000 || 0); last = ts;
    if (S.reveal < 1) S.reveal += dt / 1.3;
    if (S.drifting) {
      const prevU = S.off; S.off += dt * S.speed;
      if (S.off > 1400) { S.off = 0; S.lastPlayU = null; }
      if (S.listen) trigger(prevU, S.off);
    }
    S.flash -= dt * 4;
    draw();
    if ((S.drifting || S.reveal < 1 || S.flash > 0) && S.visible) requestAnimationFrame(frame); else S.running = false;
  }
  function kick() { if (!S.running) { S.running = true; last = performance.now(); requestAnimationFrame(frame); } }
  function trigger(prevOff, off) {
    const row = rows[S.row]; if (!row.pts) return;
    const play = (u) => row.u0 + u + (W() * 0.2) / ppu();
    const a = play(prevOff), b = play(off);
    let i = lowerBound(row.pts, a);
    while (i < row.pts.length && row.pts[i] < b) { if (row.pts[i] >= a) blip(S.row); S.flash = 1; i++; }
  }
  const W = () => S.W;

  // audio: one soft pluck per tick that crosses the playhead
  let ac = null;
  function blip(rowIdx) {
    if (!ac) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = [392, 523.25, 659.25][rowIdx];
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.42);
  }

  size(); draw();
  new ResizeObserver(() => { size(); draw(); }).observe(cv);
  new IntersectionObserver((e) => { S.visible = e[0].isIntersecting; if (S.visible) kick(); }).observe(cv);
  document.fonts && document.fonts.ready.then(draw);
  kick();

  $('#driftBtn').textContent = S.drifting ? 'Pause' : 'Play';
  $('#driftBtn').setAttribute('aria-pressed', String(S.drifting));
  $('#driftBtn').addEventListener('click', () => {
    S.drifting = !S.drifting;
    $('#driftBtn').textContent = S.drifting ? 'Pause' : 'Play';
    $('#driftBtn').setAttribute('aria-pressed', String(S.drifting)); kick();
  });
  $('#listenBtn').addEventListener('click', () => {
    S.listen = !S.listen;
    $('#listenBtn').setAttribute('aria-pressed', String(S.listen));
    $('#listenBtn').textContent = S.listen ? 'Stop listening' : 'Listen';
    $('#listenRows').hidden = !S.listen;
    if (S.listen) {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      if (!S.drifting) { S.drifting = true; $('#driftBtn').textContent = 'Pause'; $('#driftBtn').setAttribute('aria-pressed', 'true'); }
    }
    kick(); draw();
  });
  $('#listenRows').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    S.row = Number(b.dataset.row);
    $('#listenRows').querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    kick(); draw();
  });
  return { setZeros(x) { rows[0].pts = x; rows[0].u0 = x[Math.min(60000, x.length - 3000)]; draw(); }, state: S };
})();

// ------------------------------------------------------------------ lab state
const st = { set: 'first', n: 5000, gue: true, poi: true, thy: true, seed: 1 };
(function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('set') && ['first', 'e12', 'e21', 'e22'].includes(p.get('set'))) st.set = p.get('set');
  if (Number(p.get('n')) >= 100) st.n = Math.round(Number(p.get('n')));
  if (p.get('seed')) st.seed = Number(p.get('seed')) || 1;
})();
const maxN = () => (st.set === 'first' ? 100000 : 10000);
const niceN = (v) => { const p = Math.pow(10, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };
const posToN = (pos) => Math.min(maxN(), niceN(100 * Math.pow(maxN() / 100, pos / 1000)));
const nToPos = (n) => Math.round((1000 * Math.log(n / 100)) / Math.log(maxN() / 100));
const BIN_H = 0.1, H_MAX = 3;
const pairBin = () => (st.n >= 3000 ? 0.05 : 0.1);

let cur = null;      // computed stats for the current settings
let gueRes = null;   // sampled matrix result for current want

function compute() {
  const S = sets[st.set]; if (!S) return;
  const n = Math.min(st.n, S.x.length);
  const x = S.x.subarray(0, n);
  const sp = C.spacingsOf(x);
  const rr = C.rng(1000 + st.seed * 7919 + n);
  const rp = C.poissonPoints(n, rr), rsp = C.spacingsOf(rp);
  cur = {
    n, set: st.set,
    zeros: { sp, h: C.histogram(sp, BIN_H, H_MAX), p: C.pairCorrelation(x, pairBin(), 3) },
    poi: { sp: rsp, h: C.histogram(rsp, BIN_H, H_MAX), p: C.pairCorrelation(rp, pairBin(), 3) },
    gue: null,
  };
  for (const k of ['zeros', 'poi']) {
    cur[k].small = C.fractionBelow(cur[k].sp, 0.5);
    cur[k].rms = C.rmsToCurve(cur[k].h, BIN_H, C.gueSurmise);
    cur[k].var = C.variance(cur[k].sp);
  }
  applyGue();
  requestGue();
}
function applyGue() {
  if (!cur) return;
  const want = Math.min(cur.n - 1, C.GUE_MAX_N * 0.6 - 10 | 0);
  const g = gueRes && gueRes.want === want && gueRes.seed === st.seed ? gueRes : null;
  if (!g) { cur.gue = null; return render(); }
  const sp = g.spacings, pts = new Float64Array(sp.length + 1);
  for (let i = 0; i < sp.length; i++) pts[i + 1] = pts[i] + sp[i];
  const h = C.histogram(sp, BIN_H, H_MAX);
  cur.gue = { sp, h, p: C.pairCorrelation(pts, pairBin(), 3), n: g.n, small: C.fractionBelow(sp, 0.5), rms: C.rmsToCurve(h, BIN_H, C.gueSurmise), var: C.variance(sp) };
  render();
  document.body.dataset.gue = '1';
}

// GUE sampling in a worker (falls back to the main thread)
let worker = null, busy = false, queued = null, reqId = 0;
const gueCache = new Map();
function requestGue() {
  const want = Math.min(cur.n - 1, C.GUE_MAX_N * 0.6 - 10 | 0);
  const key = want + ':' + st.seed;
  if (gueCache.has(key)) { gueRes = gueCache.get(key); return applyGue(); }
  document.body.dataset.gue = '0';
  const job = { want, seed: st.seed, key };
  if (busy) { queued = job; return; }
  runGue(job);
}
function runGue(job) {
  busy = true;
  const done = (spacings, n) => {
    busy = false;
    const res = { want: job.want, seed: job.seed, spacings, n };
    gueCache.set(job.key, res); if (gueCache.size > 8) gueCache.delete(gueCache.keys().next().value);
    if (queued) { const q = queued; queued = null; if (gueCache.has(q.key)) { gueRes = gueCache.get(q.key); applyGue(); } else runGue(q); }
    else { gueRes = res; applyGue(); }
  };
  try {
    worker = worker || new Worker('gue-worker.js', { type: 'module' });
    worker.onmessage = (e) => done(e.data.spacings, e.data.n);
    worker.onerror = () => { worker = null; fallback(); };
    worker.postMessage({ id: ++reqId, want: job.want, seed: job.seed });
  } catch (err) { fallback(); }
  function fallback() {
    setTimeout(() => { const { points, n } = C.gueUnfoldedPoints(job.want, C.rng(job.seed)); done(C.spacingsOf(points), n); }, 0);
  }
}

// ------------------------------------------------------------------ charts
function chartFrame(svg, { xmax, ymax, xticks, yticks, xlabel, ylabel, yfmt }) {
  const W = Math.max(280, svg.parentElement.clientWidth), H = Math.round(Math.max(250, Math.min(360, W * 0.66)));
  const m = { l: 40, r: 10, t: 24, b: 40 };
  const x = (v) => m.l + (v / xmax) * (W - m.l - m.r), y = (v) => H - m.b - (v / ymax) * (H - m.t - m.b);
  let s = '';
  for (const t of yticks) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}" stroke="${COL.grid}" stroke-width="1"/><text x="${m.l - 8}" y="${y(t) + 4}" text-anchor="end">${yfmt ? yfmt(t) : t}</text>`;
  for (const t of xticks) s += `<text x="${x(t)}" y="${H - m.b + 18}" text-anchor="middle">${t}</text>`;
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}" stroke="${COL.ink}" stroke-width="1.5"/>`;
  s += `<text class="axis-title" x="${m.l}" y="13">${ylabel}</text>`;
  s += `<text class="axis-title" x="${(m.l + W - m.r) / 2}" y="${H - 6}" text-anchor="middle">${xlabel}</text>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
  return { s, x, y, W, H, m };
}
const path = (xs, ys) => xs.map((v, i) => (i ? 'L' : 'M') + v.toFixed(1) + ' ' + ys[i].toFixed(1)).join('');
function curvePath(f, F, step = 0.02, max = 3) { const xs = [], ys = []; for (let u = 0; u <= max + 1e-9; u += step) { xs.push(F.x(u)); ys.push(F.y(f(u))); } return path(xs, ys); }
function dots(F, arr, binW, color, hollow) {
  let s = '';
  for (let b = 0; b < arr.length; b++) {
    const cx = F.x((b + 0.5) * binW), cy = F.y(arr[b]);
    s += hollow ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.6" fill="#fff" stroke="${color}" stroke-width="2"/>` : `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.8" fill="${color}" stroke="#fff" stroke-width="1.5"/>`;
  }
  return s;
}
function lineThrough(F, arr, binW, color, w = 1.4, op = .55) { const xs = [], ys = []; for (let b = 0; b < arr.length; b++) { xs.push(F.x((b + 0.5) * binW)); ys.push(F.y(arr[b])); } return `<path d="${path(xs, ys)}" fill="none" stroke="${color}" stroke-width="${w}" opacity="${op}"/>`; }

let guides = { hist: null, pair: null };
function drawHist() {
  const svg = $('#histSvg'), c = cur;
  let ymax = 1.05; for (const v of c.zeros.h) ymax = Math.max(ymax, v * 1.08);
  const F = chartFrame(svg, { xmax: 3, ymax, xticks: [0, 0.5, 1, 1.5, 2, 2.5, 3], yticks: ymax > 1.3 ? [0, 0.5, 1, 1.5] : [0, 0.25, 0.5, 0.75, 1], xlabel: 'gap, in units of the average gap', ylabel: 'share of gaps' });
  let s = F.s;
  const bw = F.x(BIN_H) - F.x(0);
  c.zeros.h.forEach((v, b) => { s += `<rect x="${(F.x(b * BIN_H) + 1).toFixed(1)}" y="${F.y(v).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${Math.max(0, F.y(0) - F.y(v)).toFixed(1)}" fill="${COL.cobalt}" opacity=".9"/>`; });
  if (st.thy) {
    s += `<path d="${curvePath(C.poissonPdf, F)}" fill="none" stroke="${COL.tea}" stroke-width="2.4" stroke-dasharray="7 5"/>`;
    s += `<path d="${curvePath(C.gueSurmise, F)}" fill="none" stroke="${COL.ink}" stroke-width="2.6"/>`;
  }
  if (st.poi) { s += lineThrough(F, c.poi.h, BIN_H, COL.tea) + dots(F, c.poi.h, BIN_H, COL.tea, true); }
  if (st.gue && c.gue) { s += lineThrough(F, c.gue.h, BIN_H, COL.green) + dots(F, c.gue.h, BIN_H, COL.green, false); }
  s += `<line id="g1" x1="0" x2="0" y1="${F.m.t}" y2="${F.y(0)}" stroke="${COL.ink}" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>`;
  svg.innerHTML = s; guides.hist = { F, bin: BIN_H, nb: c.zeros.h.length };
  svg.setAttribute('aria-label', `Histogram of gaps between ${fmt(c.n)} zeta zeros. ${pct(c.zeros.small)} of gaps are under half the average. GUE theory predicts 11%, random points 39%.`);
}
function drawPair() {
  const svg = $('#pairSvg'), c = cur, bin = pairBin();
  let ymax = 1.35; const all = [c.zeros.p]; if (st.poi) all.push(c.poi.p); if (st.gue && c.gue) all.push(c.gue.p);
  for (const a of all) for (const v of a) ymax = Math.max(ymax, v * 1.06);
  ymax = Math.min(ymax, 3);
  const F = chartFrame(svg, { xmax: 3, ymax, xticks: [0, 0.5, 1, 1.5, 2, 2.5, 3], yticks: ymax > 1.8 ? [0, 0.5, 1, 1.5, 2] : [0, 0.5, 1], xlabel: 'distance u, in units of the average gap', ylabel: 'density of other zeros at distance u' });
  let s = F.s;
  if (st.thy) {
    s += `<line x1="${F.m.l}" x2="${F.W - F.m.r}" y1="${F.y(1)}" y2="${F.y(1)}" stroke="${COL.tea}" stroke-width="2.4" stroke-dasharray="7 5"/>`;
    s += `<path d="${curvePath(C.montgomery, F, 0.01)}" fill="none" stroke="${COL.ink}" stroke-width="2.6"/>`;
  }
  if (st.poi) { s += lineThrough(F, c.poi.p, bin, COL.tea) + dots(F, c.poi.p, bin, COL.tea, true); }
  if (st.gue && c.gue) { s += lineThrough(F, c.gue.p, bin, COL.green) + dots(F, c.gue.p, bin, COL.green, false); }
  s += lineThrough(F, c.zeros.p, bin, COL.cobalt, 2.4, .95) + dots(F, c.zeros.p, bin, COL.cobalt, false);
  s += `<line id="g2" x1="0" x2="0" y1="${F.m.t}" y2="${F.y(0)}" stroke="${COL.ink}" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>`;
  svg.innerHTML = s; guides.pair = { F, bin, nb: c.zeros.p.length };
  svg.setAttribute('aria-label', `Pair correlation of ${fmt(c.n)} zeta zeros compared with Montgomery's curve, 1 minus sinc squared of u.`);
}

function bindHover(svgSel, outSel, guideId, key, getText) {
  const svg = $(svgSel), out = $(outSel);
  const move = (e) => {
    const G = guides[key]; if (!G || !cur) return;
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * (G.F.W / r.width);
    const u = ((px - G.F.m.l) / (G.F.W - G.F.m.l - G.F.m.r)) * 3;
    const b = Math.floor(u / G.bin); if (b < 0 || b >= G.nb) return clear();
    const g = svg.querySelector('#' + guideId), gx = G.F.x((b + 0.5) * G.bin);
    g.setAttribute('x1', gx); g.setAttribute('x2', gx); g.setAttribute('opacity', '.7');
    out.textContent = getText(b, G.bin);
  };
  const clear = () => { const g = svg.querySelector('#' + guideId); if (g) g.setAttribute('opacity', '0'); };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move); svg.addEventListener('pointerleave', clear);
}
const f2 = (v) => v.toFixed(2);
bindHover('#histSvg', '#hover1', 'g1', 'hist', (b, w) => `Gap ${f2(b * w)} to ${f2((b + 1) * w)}: real zeros ${f2(cur.zeros.h[b])}` + (cur.gue ? `, matrix ${f2(cur.gue.h[b])}` : '') + `, random ${f2(cur.poi.h[b])}. GUE curve ${f2(C.gueSurmise((b + 0.5) * w))}.`);
bindHover('#pairSvg', '#hover2', 'g2', 'pair', (b, w) => `u from ${f2(b * w)} to ${f2((b + 1) * w)}: real zeros ${f2(cur.zeros.p[b])}` + (cur.gue ? `, matrix ${f2(cur.gue.p[b])}` : '') + `, random ${f2(cur.poi.p[b])}. Montgomery ${f2(C.montgomery((b + 0.5) * w))}.`);

// ------------------------------------------------------------------ text readouts
const GUE_SMALL = C.integrate(C.gueSurmise, 0, 0.5), POI_SMALL = 1 - Math.exp(-0.5);
function sci(v) { const [m, e] = v.toExponential(2).split('e'); return `${m} × 10<sup>${Number(e)}</sup>`; }
function renderText() {
  const c = cur, S = sets[st.set], m = S.m;
  $('#nOut').textContent = fmt(c.n);
  const hi = S.ords[c.n - 1];
  $('#nWhere').innerHTML = `Zeros #1 to #${fmt(c.n)}, at heights 14 to ${fmt(Math.round(hi))} along the line.`;
  if (m.kind !== 'absolute') $('#nWhere').innerHTML = `Zeros #10<sup>${m.k.split('^')[1]}</sup> + 1 to + ${fmt(c.n)}, near height ${sci(Number(m.base) + hi)}.`;
  const z = c.zeros, g = c.gue, p = c.poi;
  $('#verdict').textContent = `Only ${pct(z.small)} of ${fmt(c.n)} real zeros sit closer than half an average gap. For random points it is ${pct(p.small)}.` + (g ? ` A sampled random matrix: ${pct(g.small)}.` : '');
  const dot = (col) => `<span class="dot" style="background:${col}"></span>`;
  let rows = `<tr><td>${dot(COL.cobalt)}Real zeta zeros (${fmt(c.n)})</td><td>${pct(z.small)}</td><td>${z.rms.toFixed(3)}</td></tr>`;
  rows += g ? `<tr><td>${dot(COL.green)}Sampled random matrix (${fmt(g.n)} × ${fmt(g.n)})</td><td>${pct(g.small)}</td><td>${g.rms.toFixed(3)}</td></tr>` : `<tr><td>${dot(COL.green)}Sampled random matrix</td><td colspan="2">sampling…</td></tr>`;
  rows += `<tr><td>${dot(COL.tea)}Random points (${fmt(c.n)})</td><td>${pct(p.small)}</td><td>${p.rms.toFixed(3)}</td></tr>`;
  rows += `<tr class="theory"><td>Theory, GUE</td><td>${pct(GUE_SMALL)}</td><td>0</td></tr><tr class="theory"><td>Theory, random points</td><td>${pct(POI_SMALL)}</td><td>${C.rmsToCurve(new Float64Array(30).map((_, b) => C.poissonPdf((b + .5) * BIN_H)), BIN_H, C.gueSurmise).toFixed(3)}</td></tr>`;
  $('#cmpBody').innerHTML = rows;
  let cav = `Spread of the gaps (variance): real zeros ${z.var.toFixed(3)}, ${g ? 'random matrix ' + g.var.toFixed(3) + ', ' : ''}random points ${p.var.toFixed(2)}. GUE predicts about 0.180, random points 1. `;
  if (c.n < 1000) cav += `With only ${fmt(c.n)} zeros the bars wobble a lot. That is sampling noise. Slide to the right.`;
  else if (st.set === 'first' && c.n >= 20000) cav += `At these low heights the real zeros are a touch more rigid than GUE. Switch to the 10²¹ block and they sit almost exactly on it.`;
  else if (st.set !== 'first') cav += `Far out on the line the real zeros follow GUE closely. That is Odlyzko's finding.`;
  $('#caveat').textContent = cav;
  if (g && st.n > g.n * 0.6) { /* matrix is capped */ }
}
function render() {
  if (!cur) return;
  drawHist(); drawPair(); renderText();
  document.body.dataset.ready = '1';
}

// ------------------------------------------------------------------ controls
function syncControls() {
  const sl = $('#nSlider'); sl.value = nToPos(st.n);
  $('#setSeg').querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.set === st.set)));
  $('#tGue').checked = st.gue; $('#tPoi').checked = st.poi; $('#tThy').checked = st.thy;
  const t = $('.ticks'); t.innerHTML = st.set === 'first' ? '<span>100</span><span>1,000</span><span>10,000</span><span>100,000</span>' : '<span>100</span><span>1,000</span><span>10,000</span>';
}
let hashT = 0;
function saveHash() { clearTimeout(hashT); hashT = setTimeout(() => history.replaceState(null, '', `#n=${st.n}&set=${st.set}` + (st.seed !== 1 ? `&seed=${st.seed}` : '')), 300); }
async function setDataset(key) {
  st.set = key; st.n = Math.min(st.n, maxN());
  syncControls(); await loadSet(key); compute(); saveHash();
}
$('#nSlider').addEventListener('input', (e) => { st.n = posToN(Number(e.target.value)); $('#nOut').textContent = fmt(st.n); compute(); saveHash(); });
$('#setSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.dataset.set !== st.set) setDataset(b.dataset.set); });
for (const [id, k] of [['#tGue', 'gue'], ['#tPoi', 'poi'], ['#tThy', 'thy']]) $(id).addEventListener('change', (e) => { st[k] = e.target.checked; render(); });
$('#resample').addEventListener('click', () => { st.seed += 1; compute(); saveHash(); });
let rz; new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => cur && render(), 80); }).observe($('#fig1'));

// ------------------------------------------------------------------ boot
(async () => {
  syncControls();
  const first = await loadSet('first');
  strip.setZeros(first.x);
  if (st.set !== 'first') await loadSet(st.set);
  compute();
  document.body.dataset.stripReady = '1';
})().catch((err) => { console.error(err); $('#verdict').textContent = 'Could not load the zeros. Try reloading the page.'; });
