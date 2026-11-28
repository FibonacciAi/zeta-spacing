import { rng, gueUnfoldedPoints, spacingsOf, histogram, pairCorrelation } from './core.js';
self.onmessage = (ev) => {
  const { id, want, seed, binW, hMax, pBinW, pMax } = ev.data;
  const r = rng(seed);
  const { points, n } = gueUnfoldedPoints(want, r);
  const sp = spacingsOf(points);
  self.postMessage({ id, n, count: sp.length, spacings: sp, points: points.slice(0, 400) });
};
