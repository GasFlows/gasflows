// distribution of simulated spot / long-run rate per segment: node simstats.js <dir> startYear mode years seeds
const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const [y0, mode, yrs, seeds] = [+(process.argv[2] || 2026), process.argv[3] || 'hist', +(process.argv[4] || 20), +(process.argv[5] || 12)];
const E = SG.E, M = SG.Market, by = {};
for (let sd = 1; sd <= seeds; sd++) {
  const G = E.newGame({ name: 'T', year: y0, mode, capital: 150e6, seed: sd * 13 });
  const m0 = G.mk.simStart; M.ensure(G, m0 + yrs * 12);
  for (const c of SG.CLASSES) for (let m = m0; m < m0 + yrs * 12; m++) { const r = M.c(G, c.id, 'spot', m) / (c.lrBase * M.g(G, 'opexIdx', m)); (by[c.seg] = by[c.seg] || []).push(r); }
}
const q = (a, p) => a[Math.min(a.length - 1, Math.floor(p * a.length))];
for (const [seg, a] of Object.entries(by)) { a.sort((x, y) => x - y); console.log(seg.padEnd(8), 'p10', q(a, .1).toFixed(2), 'p50', q(a, .5).toFixed(2), 'mean', (a.reduce((s, x) => s + x, 0) / a.length).toFixed(2), 'p90', q(a, .9).toFixed(2), 'p99', q(a, .99).toFixed(2), '>5x', (a.filter(x => x > 5).length / a.length * 100).toFixed(1) + '%'); }
