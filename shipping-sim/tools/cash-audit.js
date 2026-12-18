// Cash audit: each day the change in cash must equal the cash entries booked in the ledger,
// and book equity must equal start + net profit + equity flows to and from owners.
const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const E = SG.E, Inv = SG.Inv, PE = SG.PE, YR = 365.25, m = v => (v / 1e6).toFixed(3) + 'm';
const NONCASH = new Set(['dep', 'gain', 'invgain']);
const cashOf = r => { let a = 0; for (const k in r) if (k !== 'm' && !NONCASH.has(k) && !k.startsWith('cf_nc_')) a += r[k]; return a; };
const ownerOf = r => { let a = 0; for (const k in r) if (k.startsWith('cf_equity') || k === 'cf_div' || k === 'cf_nc_equity') a += r[k]; return a; };
const plOf = r => { let a = 0; for (const k in r) if (k !== 'm' && !k.startsWith('cf_')) a += r[k]; return a; };
const keys = new Set();
const run = (seg, yr, mode, years, ops) => {
  const G = E.newGame({ name: 'A', year: yr, mode, capital: 4e8, seed: 11 });
  const cash0 = G.co.cash; E.starter(G, seg);
  while (G.ships.filter(s => s.own !== 'tcin').length < 6) { const s = E.makeShip(G, { cls: G.ships[0].cls, built: G.day - 5 * YR, cond: 88, port: G.ships[0].port }); s.cost = s.bv = E.value(G, s); E.cash(G, 'ships', -s.bv); G.ships.push(s); }
  for (const s of G.ships) s.auto = true;
  const eq0 = E.bookBal(G).eq - plOf(G.led.cur) - ownerOf(G.led.cur);
  let cashBad = 0, eqBad = 0, lastEqGap = 0, firstEq = null;
  const tot = () => { const a = {}; for (const r of (G.ledOld ? [G.ledOld] : []).concat(G.ledHist, [G.led.cur])) for (const k in r) if (k !== 'm') { a[k] = (a[k] || 0) + r[k]; keys.add(k); } return a; };
  const check = (why) => {
    if (!isFinite(G.co.cash)) { const bad = Object.entries(G.led.cur).filter(([, v]) => !isFinite(v)).map(([k]) => k); throw new Error(`cash not a number after ${why} ${SG.fmtDate(G.day)}; ledger keys ${bad}`); }
    const a = tot(), dc = G.co.cash - cash0 - cashOf(a);
    if (Math.abs(dc) > 1) { if (cashBad++ < 3) console.log(`  CASH gap ${m(dc)} after ${why} ${SG.fmtDate(G.day)}`); }
    const ge = E.bookBal(G).eq - (eq0 + plOf(a) + ownerOf(a));
    if (Math.abs(ge - lastEqGap) > 1) { eqBad++; if (eqBad <= 4) console.log(`  EQUITY gap moved ${m(ge - lastEqGap)} after ${why} ${SG.fmtDate(G.day)}`); lastEqGap = ge; }
  };
  check('start');
  for (let d = 0; d < years * YR; d++) {
    const op = ops[d]; if (op) { op(G); check(op.name || 'op'); }
    E.step(G); G.pauseReq = false; if (G.over) { console.log('  over', G.over.reason); break; }
    check('day');
  }
  console.log(`${seg} ${yr} ${mode}: ${SG.fmtDate(G.day)} cash ${m(G.co.cash)} ships ${G.ships.length} | cash gaps ${cashBad} equity gap moves ${eqBad} final equity gap ${m(lastEqGap)}`);
};
const ops = {
  5: function loanAndInvest(G) { const free = G.ships.filter(s => s.own !== 'tcin' && !G.loans.some(l => (l.ships || []).includes(s.id))); if (free[0]) { const o = E.loanOffer(G, 'lease', [free[0].id]); if (!o.err) { E.takeLoan(G, o, o.amt); G.leased = free[0].id; } } if (free[1]) { const o = E.loanOffer(G, 'bank', [free[1].id]); if (!o.err) E.takeLoan(G, o, o.amt); } Inv.buy(G, 'mm', 10e6); Inv.buy(G, 'mkt', 5e6); },
  40: function buyShip(G) { const o = G.snp && G.snp[0]; if (o) E.buyShip(G, o, o.ask); },
  60: function orderNb(G) { const c = G.ships[0].cls, q = E.nbQuote(G, c, Object.keys(SG.YARDS)[0]); if (q && !q.err) E.orderNb(G, q, 'Test'); },
  120: function prefAndIpo(G) { const p = E.equityOffer(G, 'pref'); if (p && !p.err) E.raiseEquity(G, p, 20e6); const o = E.equityOffer(G, 'ipo'); if (o && !o.err) E.raiseEquity(G, o, 30e6); },
  200: function cancelNb(G) { const n = G.nbs[0]; if (n) E.yardResolve(G, { n: n.id, nb: n.id }, 'cancel'); },
  300: function divAndBuyback(G) { E.dividend(G, 3e6); E.buyback(G, 3e6); Inv.sell(G, 'mkt', 2e6); },
  400: function sellShip(G) { const s = E.ship(G, G.leased) || G.ships.find(s => s.own !== 'tcin' && !s.sale); if (s) { E.sellShip(G, s, 'market'); console.log('  selling', s.name, 'leased', s.id === G.leased); } },
  800: function prepay(G) { const l = G.loans[0]; if (l) E.prepay(G, l, l.bal * 0.3); },
};
run('dry', 2005, 'hist', 6, ops);
run('crude', 2008, 'hist', 5, ops);
run('box', 2012, 'sim', 5, {});
run('chem', 2000, 'hist', 31, ops);
run('product', 2026, 'sim', 5, ops);
run('box', 2000, 'sim', 31, {});
console.log('ledger keys:', [...keys].sort().join(' '));
