const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const E = SG.E, PE = SG.PE, FH = SG.FH, YR = 365.25, m = v => '$' + (v / 1e6).toFixed(1) + 'm', pc = v => (v * 100).toFixed(1) + '%';
const run = (label, t, choose, opts = {}) => {
  const G = E.newGame({ name: 'A', year: opts.year || 2010, mode: 'history', capital: opts.capital || 3e8, seed: opts.seed || 5 });
  E.starter(G, opts.seg || 'crude'); for (const s of G.ships) s.auto = true;
  for (let d = 0; d < 30; d++) E.step(G);
  const o = E.equityOffer(G, 'pe','stocks', t);
  if (o.err) { console.log(label, 'offer error', o.err); return; }
  const nav0 = E.nav(G), w0 = E.wealth(G), amt = opts.amt || Math.min(o.max, 60e6);
  E.raiseEquity(G, o, amt);
  const d = G.co.peDeal;
  console.log(`\n${label}: price ${pc(o.pnav)} of NAV (base ${pc(E.pnav(G))}), max ${m(o.max)}, raised ${m(amt)}, fund ${d.fund} stake ${pc(PE.stake(G))}, wealth ${m(w0)} -> ${m(E.wealth(G))}`);
  if (opts.div) E.dividend(G, opts.div);
  if (opts.burn) G.co.cash -= opts.burn;
  let n = 0, bad = 0;
  while (!G.over && n < (t.yrs + 1) * YR) {
    E.step(G); n++;
    const dec = G.decisions.find(x => x.type === 'peExit');
    if (dec && choose !== 'none') { const before = G.decisions.length; E.resolve(G, dec.id, choose); if (G.decisions.length >= before) { console.log('  option refused:', G.alerts[0].x); E.resolve(G, G.decisions.find(x => x.type === 'peExit').id, 'none'); } }
    if (!G.co.peDeal && n > 30) break;
    for (const v of [E.nav(G), E.wealth(G), G.co.cash, G.co.shares]) if (!isFinite(v)) bad++;
  }
  for (let k = 0; k < 120 && !G.over; k++) E.step(G);
  const h = (G.co.peHist || [])[0], fh = FH.calc(G);
  console.log(`  ${SG.fmtDate(G.day)}: ${h ? `${h.how}, fund got ${m(h.value)} (${pc(h.irr)} a year)` : 'no exit'} | stake ${pc(G.co.playerShares / G.co.shares)} | wealth ${m(E.wealth(G))} | cash ${m(G.co.cash)} | notes ${G.loans.filter(l => l.kind === 'note').map(l => m(l.bal)).join(',') || '-'} | listed ${G.co.listed} | over ${G.over ? G.over.reason.slice(0, 90) : '-'} | bad ${bad}`);
  console.log('  news:', G.news.filter(x => /fund|Capital|Partners|Equity|lists/.test(x.t)).slice(0, 3).map(x => x.t + ' — ' + x.x).join('\n        '));
};
run('No protection, do nothing', { yrs: 5 }, 'none');
run('Min return, do nothing (cash ok)', { yrs: 5, minRet: true }, 'none');
run('Min return, cash short -> note', { yrs: 5, minRet: true }, 'none', { burn: 2.6e8 });
run('Drag-along, do nothing', { yrs: 5, drag: true }, 'none');
run('Min return + drag, cash short', { yrs: 7, minRet: true, drag: true }, 'none', { burn: 2.6e8 });
run('Company buyback', { yrs: 5, minRet: true }, 'co');
run('Owner buys personally', { yrs: 5 }, 'me', { div: 80e6 });
run('Owner buys, not enough money', { yrs: 5, drag: true }, 'me');
run('List at exit', { yrs: 5, minRet: true }, 'ipo', { capital: 6e8, seg: 'dry', year: 2003 });
