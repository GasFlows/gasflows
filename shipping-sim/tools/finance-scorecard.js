const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const E = SG.E, FH = SG.FH;
const L = { g: 'G', a: 'a', r: 'R', n: '-' };
for (const [seg, yr] of [['dry', 2005], ['crude', 2006], ['box', 2010], ['lng', 2014]]) {
  const G = E.newGame({ name: 'A', year: yr, mode: 'history', capital: 6e7, seed: 7 });
  E.starter(G, seg); if (G.loans[0]) E.prepay(G, G.loans[0], G.loans[0].bal * 0.4); const eq0 = E.bookBal(G).eq - Object.entries(G.led.cur).filter(([k]) => !k.startsWith('cf_')).reduce((a, [, v]) => a + v, 0);
  for (const s of G.ships) s.auto = true;
  let bad = 0;
  console.log(`\n${seg} ${yr} ships ${G.ships.length} loans ${G.loans.length} debt ${(E.debt(G)/1e6).toFixed(0)}m`);
  for (let y = 0; y < 9; y++) {
    for (let d = 0; d < 365; d++) { const m = G.led.m; E.step(G); if (G.over) break; }
    if (G.over) { console.log('over', G.over.reason); break; }
    const c = FH.calc(G), K = c.K;
    for (const k in K) for (const [, v] of K[k].rows) if (/NaN|Infinity|undefined/.test(String(v))) bad++;
    for (const k in K) if (/NaN|Infinity|undefined/.test(K[k].txt)) bad++;
    // book equity identity: start + net profit + equity and dividend cash flows
    const all = {}; for (const r of G.ledHist.concat([G.led.cur])) for (const k in r) if (k !== 'm') all[k] = (all[k] || 0) + r[k];
    let np = 0; for (const k in all) if (!k.startsWith('cf_')) np += all[k];
    const gap = E.bookBal(G).eq - (eq0 + np + Object.keys(all).filter(k => k.startsWith('cf_equity') || k === 'cf_nc_equity').reduce((a, k) => a + all[k], 0) + (all.cf_div || 0));
    console.log(`${SG.fmtMonth(G.mk.cur.m)} ${K.all.light.toUpperCase()} ${K.all.txt.padEnd(22)} ${c.groups.map(g => g.kpis.map(k => L[k.light]).join('')).join(' ')}  bad ${bad} eqGap ${(gap/1e6).toFixed(2)}m`);
    console.log('   ' + ['ocf','fcf','dscr','ltv','nde','de','adg1','adg2','roe','roce','cash','quick','current','ebitdam','ebitm','ebtm'].map(k => k + ' ' + K[k].txt).join(' | '));
  }
}
