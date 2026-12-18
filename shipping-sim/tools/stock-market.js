const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const E = SG.E, SM = SG.SM, Inv = SG.Inv, YR = 365.25, m = v => '$' + (v / 1e6).toFixed(1) + 'm', pc = v => (v * 100).toFixed(1) + '%';
// history: year-end levels against the data
const H = SM.H; let row = 'year-end (hist):';
for (const y of [2002, 2007, 2008, 2009, 2019, 2020, 2022, 2025]) row += ` ${y} mkt ${H.mkt[(y - 1999) * 12].toFixed(0)} blue ${H.blue[(y - 1999) * 12].toFixed(0)} growth ${H.growth[(y - 1999) * 12].toFixed(0)} |`;
console.log(row);
const run = (mode, year, yrs, seed, buy) => {
  const G = E.newGame({ name: 'A', year, mode, capital: 3e8, seed });
  E.starter(G, 'crude'); for (const s of G.ships) s.auto = true;
  // book equity at founding: today's books less what the ledger has booked so far
  const eq0 = E.bookBal(G).eq - Object.entries(G.led.cur).filter(([k]) => !k.startsWith('cf_')).reduce((a, [, v]) => a + v, 0);
  for (let d = 0; d < 3; d++) E.step(G);
  const L0 = G.ledHist.length;
  if (buy) for (const [k, a] of Object.entries(buy)) { const e = Inv.buy(G, k, a); if (e) console.log('buy err', e); }
  let bad = 0, mn = { mkt: 1e9 }, mx = { mkt: 0 }, ipo = null;
  for (let d = 0; d < yrs * YR && !G.over; d++) {
    E.step(G);
    for (const k of SM.KEYS) if (!isFinite(G.sm.lv[k]) || G.sm.lv[k] <= 0) bad++;
    if (!isFinite(E.nav(G)) || !isFinite(E.wealth(G))) bad++;
  }
  const all = {}; for (const r of G.ledHist.concat([G.led.cur])) for (const k in r) if (k !== 'm') all[k] = (all[k] || 0) + r[k];
  let np = 0; for (const k in all) if (!k.startsWith('cf_')) np += all[k];
  const gap = E.bookBal(G).eq - (eq0 + np + Object.keys(all).filter(k => k.startsWith('cf_equity') || k === 'cf_nc_equity').reduce((a, k) => a + all[k], 0) + (all.cf_div || 0));
  const I = G.inv ? Object.fromEntries(Object.entries(G.inv.h).map(([k, h]) => [k, m(h.v)])) : {};
  console.log(`${mode} ${year}+${yrs}: ${SG.fmtDate(G.day)} over ${!!G.over} bad ${bad} eqGap ${(gap / 1e6).toFixed(3)}m | mkt ${SM.lv(G, 'mkt').toFixed(0)} blue ${SM.lv(G, 'blue').toFixed(0)} growth ${SM.lv(G, 'growth').toFixed(0)} ship ${SM.ship(G).toFixed(0)} vol ${pc(G.sm.v)} | rf ${SM.rf(G).toFixed(2)}% bond ${SM.bondY(G).toFixed(2)}% | inv ${JSON.stringify(I)} income ${m(all.invinc || 0)} gains ${m(all.invgain || 0)} | mood ${SM.mood(G).toFixed(3)} dd ${pc(SM.dd(G))}`);
  return G;
};
run('hist', 2004, 5, 3, { mm: 50e6, bond: 50e6, blue: 30e6, mkt: 30e6, growth: 30e6 });
run('hist', 2019, 4, 4, { mm: 40e6, bond: 40e6, mkt: 40e6 });
run('hist', 2012, 16, 5, { mm: 40e6, bond: 40e6, blue: 30e6, mkt: 30e6, growth: 30e6 });
for (const sd of [11, 12, 13]) run('sim', 2015, 12, sd, { mkt: 50e6, growth: 30e6, bond: 40e6 });
