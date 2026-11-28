import fs from 'fs';
import * as C from '../core.js';
const man = JSON.parse(fs.readFileSync('data/manifest.json'));
const near = (a, b, tol, msg) => { const ok = Math.abs(a - b) <= tol; console.log(ok ? 'PASS' : 'FAIL', msg, a.toFixed(5), 'vs', b.toFixed(5), '+-', tol); if (!ok) process.exitCode = 1; };
const load = (k) => { const b = fs.readFileSync('data/' + man[k].file); return C.decodeOrdinates(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), man[k].first); };
// 1. decoded ordinates match the raw Odlyzko text
const raw = fs.readFileSync('raw/zeros1.txt', 'utf8').split(/\s+/).filter(Boolean).map(Number);
const z = load('first');
let worst = 0; for (let i = 0; i < raw.length; i++) worst = Math.max(worst, Math.abs(raw[i] - z[i]));
near(z.length, 100000, 0, 'zero count'); near(worst, 0, 6e-9, 'decode error vs raw text');
near(z[0], 14.134725142, 1e-8, 'gamma_1'); near(z[99999], 74920.827498994, 1e-8, 'gamma_100000');
// 2. unfolding: mean spacing = 1 and Wigner/GUE-like variance
const stats = (name, sp) => ({ name, mean: C.mean(sp), var: C.variance(sp), small: C.fractionBelow(sp, 0.5) });
const out = [];
for (const [k, N] of [['first', 100000], ['first', 2000], ['e12', 10000], ['e21', 10000], ['e22', 10000]]) {
  const o = load(k);
  const x = k === 'first' ? C.unfoldAbsolute(o, N) : C.unfoldOffset(o, Number(man[k].base), N);
  const sp = C.spacingsOf(x);
  out.push({ ...stats(k + ' ' + N, sp), rms: C.rmsToCurve(C.histogram(sp, 0.1, 3), 0.1, C.gueSurmise), rmsP: C.rmsToCurve(C.histogram(sp, 0.1, 3), 0.1, C.poissonPdf) });
  near(C.mean(sp), 1, k === 'first' && N === 2000 ? 0.02 : 0.01, `mean spacing ${k} ${N}`);
}
console.table(out);
// 3. GUE sampler: unfolded central spacings mean 1, variance near 0.180, small-gap fraction near surmise
const r = C.rng(7);
const { points, n } = C.gueUnfoldedPoints(6000, r);
const gs = C.spacingsOf(points);
const surmiseSmall = C.integrate(C.gueSurmise, 0, 0.5);
near(C.mean(gs), 1, 0.01, 'GUE mean spacing (n=' + n + ')');
near(C.variance(gs), 0.180, 0.01, 'GUE spacing variance');
near(C.fractionBelow(gs, 0.5), surmiseSmall, 0.012, 'GUE P(s<0.5) vs surmise');
near(C.integrate(C.gueSurmise, 0, 8), 1, 1e-4, 'surmise normalised');
near(C.integrate((s) => s * C.gueSurmise(s), 0, 8), 1, 1e-3, 'surmise mean 1');
// 4. Poisson
const ps = C.spacingsOf(C.poissonPoints(6000, C.rng(3)));
near(C.fractionBelow(ps, 0.5), 1 - Math.exp(-0.5), 0.02, 'Poisson P(s<0.5)');
// 5. pair correlation of GUE sample near Montgomery curve
const g = C.pairCorrelation(points, 0.1, 3);
near(C.rmsToCurve(g, 0.1, C.montgomery), 0, 0.05, 'GUE pair corr rms to 1-sinc^2');
const zz = C.unfoldOffset(load('e21'), Number(man.e21.base), 10000);
near(C.rmsToCurve(C.pairCorrelation(zz, 0.1, 3), 0.1, C.montgomery), 0, 0.05, 'zeros@1e21 pair corr rms to Montgomery');
console.log('surmise P(s<0.5)=', surmiseSmall.toFixed(4), ' poisson=', (1 - Math.exp(-0.5)).toFixed(4));
