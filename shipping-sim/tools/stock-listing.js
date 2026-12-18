const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const E = SG.E, SM = SG.SM, Inv = SG.Inv, YR = 365.25, m = v => '$' + (v / 1e6).toFixed(1) + 'm', pc = v => (v * 100).toFixed(1) + '%';
const G = E.newGame({ name: 'A', year: 2005, mode: 'hist', capital: 6e8, seed: 21 }); E.starter(G, 'dry');
while (G.ships.filter(s => s.own !== 'tcin').length < 6) { const s = E.makeShip(G, { cls: 'KMAX', built: G.day - 4 * YR, cond: 88, port: 'SIN' }); s.cost = s.bv = E.value(G, s); E.cash(G, 'capex', -s.bv); G.ships.push(s); }
for (const s of G.ships) s.auto = true;
for (let d = 0; d < 30; d++) E.step(G);
const o = E.equityOffer(G, 'ipo'); console.log('IPO offer:', o.err || `${pc(o.pnav)} of NAV; ${o.note}`);
E.raiseEquity(G, o, 100e6); console.log(' ', G.news[0].x);
console.log(`  listed: price $${(E.sharePrice(G) / 1e6).toFixed(2)} cap ${m(E.marketCap(G))} P/NAV ${pc(SM.pnav(G))} wealth ${m(E.wealth(G))} stake-at-NAV ${m(E.nav(G) * G.co.playerShares / G.co.shares)}`);
// cap on share funds
console.log('  cap test:', Inv.buy(G, 'growth', 0.5 * E.nav(G)) || 'bought', '| room', m(Inv.room(G)));
console.log('  buy within room:', Inv.buy(G, 'mkt', Inv.room(G) * 0.9) || 'ok', '| bond', Inv.buy(G, 'bond', 50e6) || 'ok', '| mm', Inv.buy(G, 'mm', 50e6) || 'ok');
const row = () => `${SG.fmtDate(G.day)} mkt ${SM.lv(G, 'mkt').toFixed(0)} ship ${SM.ship(G).toFixed(0)} | price $${(E.sharePrice(G) / 1e6).toFixed(2)} P/NAV ${pc(SM.pnav(G))} target ${pc(E.pnav(G))} cap ${m(E.marketCap(G))} | wealth ${m(E.wealth(G))} | inv ${m(Inv.total(G))} cash ${m(G.co.cash)}`;
for (let y = 0; y < 5; y++) { for (let d = 0; d < YR / 2; d++) E.step(G); console.log('  ' + row()); }
const f = E.equityOffer(G, 'follow'); console.log('follow-on:', f.err || `${pc(f.pnav)} of NAV (market ${pc(SM.pnav(G))}), up to ${m(f.max)} = 40% of cap ${m(E.marketCap(G))}`);
const sh0 = G.co.shares; E.buyback(G, 20e6); console.log('buyback:', G.news[0].x, '| shares', (sh0 - G.co.shares).toFixed(2), 'm bought');
// cash shortfall covered from investments
const before = Inv.total(G); E.cash(G, 'capex', -(G.co.cash + 30e6)); E.step(G); console.log(`shortfall: cash ${m(G.co.cash)} investments ${m(before)} -> ${m(Inv.total(G))} | ${G.news.find(n => n.t.startsWith('Investments sold')) ? 'news: ' + G.news.find(n => n.t.startsWith('Investments sold')).x : 'no news'}`);
