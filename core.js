// Core maths for zeta-spacing. Plain ES module: runs in the page, a worker, and Node tests.

export const TWO_PI = 2 * Math.PI;

// ---------- random numbers ----------
export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function gauss(r) {
  let u = 0, v = 0;
  while (u === 0) u = r();
  v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TWO_PI * v);
}
// Gamma(shape>=1, 1) by Marsaglia-Tsang
export function gamma(shape, r) {
  const d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x, v;
    do { x = gauss(r); v = 1 + c * x; } while (v <= 0);
    v = v * v * v;
    const u = r();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

// ---------- real zeta zeros ----------
// Odlyzko tables are packed as uint32 deltas of ordinates rounded to 1e-8 (see tools/build_data.py).
export function decodeOrdinates(buf, first) {
  const d = new Uint32Array(buf);
  const out = new Float64Array(d.length + 1);
  let acc = Math.round(first * 1e8);
  out[0] = acc / 1e8;
  for (let i = 0; i < d.length; i++) { acc += d[i]; out[i + 1] = acc / 1e8; }
  return out;
}
// Riemann-Siegel theta: the smooth part of the zero count is N(t) ~ theta(t)/pi + 1
export function theta(t) {
  return (t / 2) * Math.log(t / TWO_PI) - t / 2 - Math.PI / 8 + 1 / (48 * t) + 7 / (5760 * t * t * t);
}
// First `count` zeros of the absolute table -> `count` unfolded positions (mean gap = 1)
export function unfoldAbsolute(ords, count) {
  const x = new Float64Array(count);
  for (let i = 0; i < count; i++) x[i] = theta(ords[i]) / Math.PI + 1;
  return x;
}
// Offset tables (gamma - base): gap * log(t/2pi)/2pi using the local density at the midpoint
export function unfoldOffset(offs, base, count) {
  const x = new Float64Array(count);
  for (let i = 1; i < count; i++) {
    const mid = base + 0.5 * (offs[i] + offs[i - 1]);
    x[i] = x[i - 1] + (offs[i] - offs[i - 1]) * Math.log(mid / TWO_PI) / TWO_PI;
  }
  return x;
}
export function spacingsOf(x) {
  const s = new Float64Array(x.length - 1);
  for (let i = 0; i < s.length; i++) s[i] = x[i + 1] - x[i];
  return s;
}

// ---------- random points ----------
export function poissonPoints(n, r) {
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = r() * n;
  x.sort();
  return x;
}

// ---------- GUE ----------
// Dumitriu-Edelman beta=2 tridiagonal model: same eigenvalue law as an n x n GUE matrix,
// but O(n) to sample and O(n^2) to diagonalise. Diagonal ~ N(0,1), off-diagonal_i ~ sqrt(Gamma(n-i)).
export function tridiagEigenvalues(d, e) {
  const n = d.length;
  e = Float64Array.from(e);
  const ee = new Float64Array(n);
  for (let i = 0; i < n - 1; i++) ee[i] = e[i];
  const EPS = 2.220446049250313e-16;
  for (let l = 0; l < n; l++) {
    let iter = 0, m;
    do {
      for (m = l; m < n - 1; m++) {
        const dd = Math.abs(d[m]) + Math.abs(d[m + 1]);
        if (Math.abs(ee[m]) <= EPS * dd) break;
      }
      if (m !== l) {
        if (iter++ === 80) break;
        let g = (d[l + 1] - d[l]) / (2 * ee[l]);
        let r = Math.sqrt(g * g + 1);
        g = d[m] - d[l] + ee[l] / (g + (g >= 0 ? Math.abs(r) : -Math.abs(r)));
        let s = 1, c = 1, p = 0, i;
        for (i = m - 1; i >= l; i--) {
          const f = s * ee[i], b = c * ee[i];
          r = Math.sqrt(f * f + g * g);
          ee[i + 1] = r;
          if (r === 0) { d[i + 1] -= p; ee[m] = 0; break; }
          s = f / r; c = g / r;
          g = d[i + 1] - p;
          r = (d[i] - g) * s + 2 * c * b;
          p = s * r;
          d[i + 1] = g + p;
          g = c * r - b;
        }
        if (r === 0 && i >= l) continue;
        d[l] -= p; ee[l] = g; ee[m] = 0;
      }
    } while (m !== l);
  }
  return d;
}
export function sampleGUEEigenvalues(n, r) {
  const d = new Float64Array(n), e = new Float64Array(n - 1);
  for (let i = 0; i < n; i++) d[i] = gauss(r);
  for (let i = 1; i < n; i++) e[i - 1] = Math.sqrt(gamma(n - i, r));
  const ev = tridiagEigenvalues(d, e);
  ev.sort();
  return ev;
}
// Semicircle law on [-2 sqrt(n), 2 sqrt(n)]: unfolded position = n * CDF(lambda)
export function unfoldSemicircle(ev) {
  const n = ev.length, R = 2 * Math.sqrt(n);
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let u = ev[i] / R; u = Math.max(-1, Math.min(1, u));
    x[i] = n * (0.5 + (u * Math.sqrt(1 - u * u) + Math.asin(u)) / Math.PI);
  }
  return x;
}
export const GUE_MAX_N = 10000;
// Returns unfolded points from the central ~60% of a sampled n x n GUE matrix, enough for `want` spacings.
export function gueUnfoldedPoints(want, r) {
  const n = Math.min(GUE_MAX_N, Math.max(120, Math.ceil((want + 1) / 0.6) + 10));
  const ev = sampleGUEEigenvalues(n, r);
  const x = unfoldSemicircle(ev);
  const lo = Math.floor(n * 0.2), hi = Math.ceil(n * 0.8);
  const take = Math.min(hi - lo, want + 1);
  const start = lo + Math.floor(((hi - lo) - take) / 2);
  return { points: x.slice(start, start + take), n };
}

// ---------- statistics ----------
export const gueSurmise = (s) => (32 / (Math.PI * Math.PI)) * s * s * Math.exp((-4 * s * s) / Math.PI);
export const poissonPdf = (s) => Math.exp(-s);
export const montgomery = (u) => {
  if (u === 0) return 0;
  const a = Math.sin(Math.PI * u) / (Math.PI * u);
  return 1 - a * a;
};
// Density histogram over [0, max]; density = count / (all spacings * binWidth)
export function histogram(sp, binW, max) {
  const nb = Math.round(max / binW), h = new Float64Array(nb);
  for (let i = 0; i < sp.length; i++) { const b = Math.floor(sp[i] / binW); if (b < nb) h[b]++; }
  for (let b = 0; b < nb; b++) h[b] /= sp.length * binW;
  return h;
}
// Pair correlation R2(u): for each point, density of other points at distance u (mean density = 1)
export function pairCorrelation(x, binW, max) {
  const nb = Math.round(max / binW), h = new Float64Array(nb);
  const n = x.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const du = x[j] - x[i];
      if (du >= max) break;
      h[Math.floor(du / binW)]++;
    }
  }
  for (let b = 0; b < nb; b++) h[b] /= n * binW;
  return h;
}
export function fractionBelow(sp, t) { let c = 0; for (let i = 0; i < sp.length; i++) if (sp[i] < t) c++; return c / sp.length; }
export function integrate(f, a, b, n = 2000) { const h = (b - a) / n; let s = 0.5 * (f(a) + f(b)); for (let i = 1; i < n; i++) s += f(a + i * h); return s * h; }
export function rmsToCurve(h, binW, f) {
  let s = 0;
  for (let b = 0; b < h.length; b++) { const m = f((b + 0.5) * binW); s += (h[b] - m) * (h[b] - m); }
  return Math.sqrt(s / h.length);
}
export function mean(a) { let s = 0; for (const v of a) s += v; return s / a.length; }
export function variance(a) { const m = mean(a); let s = 0; for (const v of a) s += (v - m) * (v - m); return s / a.length; }
