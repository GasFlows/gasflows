const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const E = SG.E, CP = SG.CP, M = SG.Market;
const year = +(process.argv[2] || 2005);
const G = E.newGame({ name: 'A', year, mode: 'history', capital: 1e9, seed: 3 });
for (let i = 0; i < 5; i++) E.step(G);
console.log('date', SG.fmtDate(G.day));
for (const id of ['CAPE', 'KMAX', 'VLCC', 'MR', 'LNG174', 'PMAX', 'CH38']) {
  const md = CP.mood(G, id); console.log(id, md.lvl, 'x', md.x.toFixed(2), 'vol12', M.volAt(id, 12).toFixed(2), 'vol36', M.volAt(id, 36).toFixed(2));
  const o = { cls: id, type: 'tc', yrs: 2, mkt: CP.mkt(G, id, 'tc', 2), pref: {}, ok: {}, no: {} };
  const mk = h => CP.make(G, o, h);
  for (const h of ['fixed', 'index', 'floor', 'collar', 'ps']) { const t = mk(h), p = CP.price(G, id, 'tc', 2, t); console.log('  ', h.padEnd(6), CP.describe(t).padEnd(70), 'fe', Math.round(p.fe), 'mu', Math.round(p.mu), 'lo', Math.round(p.lo), 'hi', Math.round(p.hi)); }
  const t = { h: 'fixed', rate: o.mkt, opt: { yrs: 1, rate: Math.round(o.mkt) } }; const p = CP.price(G, id, 'tc', 2, t);
  console.log('   option 1y at market: value/day', Math.round(p.opt), ' hhw', Math.round(CP.price(G, id, 'tc', 2, { h: 'fixed', rate: o.mkt, hhw: true }).hhw), ' esc', Math.round(CP.price(G, id, 'tc', 5, { h: 'fixed', rate: o.mkt, esc: true }).fe - o.mkt), 'bb mkt 5y', Math.round(CP.mkt(G, id, 'bb', 5)));
}
// enquiries
const stats = {}; let n = 0;
for (let i = 0; i < 400; i++) { const cls = SG.pick(G, SG.CLASSES).id; const o = E.mkTcEnq(G, cls); n++;
  const k = o.type + ':' + o.want.h + (o.want.opt ? '+opt' : '') + (o.want.hhw ? '+hhw' : '') + (o.want.esc ? '+esc' : ''); stats[k] = (stats[k] || 0) + 1;
  const sc = CP.score(G, o, o.want); if (Math.abs(sc / o.ask - 1) > 0.01) console.log('score mismatch', cls, o.type, o.want, sc, o.ask);
  for (const x of ['want']) if (JSON.stringify(o[x]).includes('null') && !o.want.hasOwnProperty('opt')) console.log('null?', o[x]);
  if (!isFinite(o.mkt) || !isFinite(o.ask)) console.log('nan', o);
}
console.log(stats);
const ex = []; for (const cls of ['CAPE', 'VLCC', 'LNG174', 'PMAX']) for (let i = 0; i < 3; i++) { const o = E.mkTcEnq(G, cls); ex.push(`${cls} ${o.type} ${o.yrs}y ${o.ch} (${o.kind}): ${CP.describe(o.want)} | ok: ${Object.keys(o.ok).filter(k => o.ok[k]).join(',')}`); }
console.log(ex.join('\n'));
