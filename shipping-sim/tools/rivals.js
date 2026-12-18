const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const SG = global.SG, E = SG.E, M = SG.Market, R = SG.Rivals;
const [y0, mode, yrs, seeds, verbose] = [+(process.argv[2] || 2000), process.argv[3] || 'hist', +(process.argv[4] || 25), +(process.argv[5] || 1), process.argv[6]];
const segs = Object.keys(SG.SEGMENTS), agg = { fail: 0, merge: 0, start: 0, end: 0, yrs: 0, why: {} };
for (let sd = 1; sd <= seeds; sd++) {
  const t0 = Date.now(); const G = E.newGame({ name: 'T', year: y0, mode, capital: 150e6, seed: sd * 7919 }); const t1 = Date.now();
  const rep = () => { const out = []; for (const s of segs) { let n = 0, w = 0, ob = 0; const cl = SG.CLASSES.filter(c => c.seg === s); for (const c of cl) { w += R.world(G, c.id); for (const co of G.rv.cos) { for (const y in co.f[c.id] || {}) n += co.f[c.id][y]; for (const o of co.ob) if (o.c === c.id) ob += o.n; } } const t = R.table(G, s); const top = t.sort((a, b) => b.n - a.n).slice(0, 5).map(x => x.n).join('/'); out.push(`${s} cos ${t.length} n ${n}/${Math.round(w)} ${(100 * n / Math.max(1, w)).toFixed(0)}% ob ${(100 * ob / Math.max(1, n)).toFixed(0)}/${(100 * M.obRatio(G, s, G.mk.cur.m)).toFixed(0)}% top ${top}`); } return out; };
  const ltv = () => { const a = G.rv.cos.map(c => R.sum(G, c)); const q = (k, p) => { const v = a.map(x => x[k]).sort((x, y) => x - y); return v[Math.floor(v.length * p)]; }; return `alive ${a.length} ltv p50 ${q('ltv', .5).toFixed(2)} p90 ${q('ltv', .9).toFixed(2)} cash/assets p50 ${(a.map(x => x.cash / x.assets).sort((x, y) => x - y)[a.length >> 1]).toFixed(2)} nav sum ${Math.round(a.reduce((x, y) => x + y.nav, 0) / 1000)}bn age p50 ${q('age', .5).toFixed(1)} rev ${Math.round(a.reduce((x, y) => x + y.rev, 0) / 1000)}bn distressed ${G.rv.cos.filter(c => R.health(G, c) === 3).length}`; };
  if (verbose) { console.log('init', t1 - t0, 'ms', 'save', JSON.stringify(G).length, 'rv', JSON.stringify(G.rv).length); console.log(rep().join('\n')); }
  agg.start += G.rv.cos.length;
  let ms = 0; const bad = [];
  for (let y = 0; y < yrs; y++) {
    for (let d = 0; d < 365; d++) { const a = process.hrtime.bigint(); E.step(G); ms += Number(process.hrtime.bigint() - a) / 1e6; G.pauseReq = false; if (G.over) G.over = null; G.co.cash = 1e9; }
    if (verbose) console.log(SG.yearOf(G.day), ltv(), 'gone', G.rv.gone.length);
    for (const c of G.rv.cos) for (const k of ['cash', 'debt', 'rep', 'amb', 'x']) if (!isFinite(c[k])) bad.push(R.name(G, c.id) + k);
  }
  if (bad.length) console.log('BAD', bad.slice(0, 10));
  agg.end += G.rv.cos.length; agg.yrs += yrs; for (const g of G.rv.gone) { agg[g.w === 'insolvent' ? 'fail' : 'merge']++; }
  if (verbose) { console.log(rep().join('\n')); console.log(G.rv.gone.map(g => `${SG.fmtMonth(SG.monthIdx(g.d))} ${g.n} ${g.w} ${g.by || ''} (${g.s})`).join('\n')); console.log('avg ms/day', (ms / yrs / 365).toFixed(3), 'save', JSON.stringify(G).length, 'rv', JSON.stringify(G.rv).length, 'news', G.news.slice(0, 250).filter(n => n.kind === 'riv').length, '/', G.news.length);
    for (const s of verbose === 'top' ? segs : []) { console.log('== ' + s); for (const x of R.table(G, s).sort((a, b) => b.n - a.n).slice(0, 8)) console.log(`  ${x.name.padEnd(32)} n ${x.n} cin ${x.cin} dwt ${(x.dwt / 1e6).toFixed(1)}m age ${x.age && x.age.toFixed(1)} eco ${x.eco && x.eco.toFixed(2)} ob ${x.ob} rev ${x.rev.toFixed(0)} eb ${x.eb.toFixed(0)} net ${x.net.toFixed(0)} nav ${x.nav.toFixed(0)} assets ${x.assets.toFixed(0)} ltv ${x.ltv.toFixed(2)} cash ${x.cash.toFixed(0)}`); } }
}
console.log(JSON.stringify(agg), 'fail/yr', (agg.fail / agg.yrs).toFixed(2), 'merge/yr', (agg.merge / agg.yrs).toFixed(2));
