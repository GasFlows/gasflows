const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const E = SG.E, PE = SG.PE, YR = 365.25, m = v => '$' + (v / 1e6).toFixed(1) + 'm', pc = v => (v * 100).toFixed(1) + '%';
const mk = (early) => {
  const G = E.newGame({ name: 'A', year: 2004, mode: 'history', capital: 5e8, seed: 9 });
  E.starter(G, 'crude');
  while (G.ships.filter(s => s.own !== 'tcin').length < 6) { const s = E.makeShip(G, { cls: 'AFRA', built: G.day - 5 * YR, cond: 85, port: 'SIN' }); s.cost = s.bv = E.value(G, s); E.cash(G, 'capex', -s.bv); G.ships.push(s); }
  for (const s of G.ships) s.auto = true;
  for (let d = 0; d < 20; d++) E.step(G);
  const o = E.equityOffer(G, 'pe','stocks', { yrs: 5, minRet: true }); E.raiseEquity(G, o, 80e6);
  console.log(`\n${early ? 'Early IPO' : 'IPO at exit'}: fund ${G.co.peDeal.fund} ${pc(PE.stake(G))} for $80m at ${pc(o.pnav)}; your stake ${pc(G.co.playerShares / G.co.shares)}`);
  return G;
};
// early IPO with new money, two years in
let G = mk(true); for (let d = 0; d < 2 * YR; d++) E.step(G);
const ipo = E.equityOffer(G, 'ipo'); console.log('  IPO offer', ipo.err || `${pc(ipo.pnav)} of NAV`, '| fair', m(PE.fair(G)), 'guar', m(PE.guar(G)), 'early buyout price', m(PE.price(G, true)));
if (!ipo.err) { E.raiseEquity(G, ipo, 50e6); console.log(`  after IPO: listed ${G.co.listed} deal ${!!G.co.peDeal} stake ${pc(G.co.playerShares / G.co.shares)} hist ${JSON.stringify(G.co.peHist.map(h => [h.how, m(h.value), pc(h.irr)]))}`); console.log('  ', G.news.slice(0, 3).map(n => n.t + ': ' + n.x).join('\n   ')); }
console.log('  PE offer now:', E.equityOffer(G, 'pe').err);
// listing at exit, no new money
G = mk(false); let n = 0;
while (!G.over && n++ < 6 * YR) { E.step(G); const dec = G.decisions.find(x => x.type === 'peExit'); if (dec) { console.log('  decision:', dec.t, '|', dec.x); for (const o of dec.o) console.log('    -', o[1], '|', o[2]); E.resolve(G, dec.id, 'ipo'); break; } }
console.log(`  after: listed ${G.co.listed} deal ${!!G.co.peDeal} stake ${pc(G.co.playerShares / G.co.shares)} hist ${JSON.stringify((G.co.peHist || []).map(h => [h.how, m(h.value), pc(h.irr)]))}`);
console.log('  ', G.news.slice(0, 3).map(n => n.t + ': ' + n.x).join('\n   '));
// early buyout from the finance panel, and the scorecard line in the last year
G = mk(true); for (let d = 0; d < 4.3 * YR; d++) E.step(G);
const D = SG.FH.due(G); console.log(`  year 4.3: put due within 12 months ${m(D.peDue)}; alerts ${G.alerts.filter(a => a.k === 'pe').map(a => a.t).join(' | ')}`);
console.log('  early buyout:', PE.buyout(G, 'co', true) || 'done', '|', G.news[0].x);
