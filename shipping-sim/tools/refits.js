const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const E = SG.E, FH = SG.FH, YR = 365.25, m = v => (v / 1e6).toFixed(1);
const G = E.newGame({ name: 'A', year: 2009, mode: 'history', capital: 4e8, seed: 11 });
E.starter(G, 'dry'); G.co.autoDock = 'CN';
const old = E.makeShip(G, { cls: 'KMAX', built: G.day - 18.5 * YR, cond: 74, port: 'SIN', lastDock: G.day - 2.2 * YR }); old.cost = old.bv = E.value(G, old); E.cash(G, 'capex', -old.bv); G.ships.push(old);
const old2 = E.makeShip(G, { cls: 'KMAX', built: G.day - 18.5 * YR, cond: 74, port: 'SIN', lastDock: G.day - 2.2 * YR }); old2.cost = old2.bv = E.value(G, old2); E.cash(G, 'capex', -old2.bv); G.ships.push(old2);
old.lifex = 'full';
for (const s of G.ships) s.auto = true;
const eq0 = E.bookBal(G).eq - Object.entries(G.led.cur).filter(([k]) => !k.startsWith('cf_')).reduce((a, [, v]) => a + v, 0);
let bad = 0;
for (let y = 0; y < 10; y++) {
  for (let d = 0; d < 365; d++) { E.step(G); if (G.over) break; for (const a of G.alerts) if (a.k === 'life' && !a.seen) { a.seen = 1; console.log('   alert', SG.fmtDate(a.d), a.t); } }
  if (G.over) { console.log('over', G.over.reason); break; }
  const all = {}; for (const r of G.ledHist.concat([G.led.cur])) for (const k in r) if (k !== 'm') all[k] = (all[k] || 0) + r[k];
  let np = 0; for (const k in all) if (!k.startsWith('cf_')) np += all[k];
  const gap = E.bookBal(G).eq - (eq0 + np + Object.keys(all).filter(k => k.startsWith('cf_equity') || k === 'cf_nc_equity').reduce((a, k) => a + all[k], 0) + (all.cf_div || 0));
  const row = s => s.st === 'sold' || s.st === 'scrapping' ? s.st : `age ${E.age(G, s).toFixed(1)} life ${E.lifeOf(s)} cond ${s.cond.toFixed(0)} opex ${E.opexDay(G, s).toFixed(0)} val ${m(E.value(G, s))} bv ${m(s.bv)}`;
  for (const s of [old, old2]) for (const v of [E.value(G, s), s.bv, s.cond, E.opexDay(G, s)]) if (!isFinite(v)) bad++;
  console.log(`${SG.fmtMonth(G.mk.cur.m)} eqGap ${m(gap)} bad ${bad}\n   refitted: ${row(old)}\n   plain:    ${row(old2)}`);
}
console.log('refits', JSON.stringify(old.lifexHist), 'capex', m(G.ledHist.reduce((a, r) => a + (r.cf_upgr || 0), 0)));
