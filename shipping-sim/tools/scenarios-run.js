// full engine run in sim mode; reports scenarios fired, decisions raised, errors
const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const SG = global.SG, E = SG.E, M = SG.Market;
if (process.env.DBG) { const tl = E.tradeLoop; E.tradeLoop = (G, s) => { if (!s.port) console.log('tradeLoop no port', SG.fmtDate(G.day), s.name, s.st, JSON.stringify(s.emp), 'voy', s.voy && s.voy.kind, '| news:', G.news.slice(0, 8).map(n => SG.fmtDate(n.d) + ' ' + n.t).join(' | ')); return tl(G, s); }; }
const [seg, y0, mode, yrs, seeds, rate] = [process.argv[2] || 'dry', +(process.argv[3] || 2010), process.argv[4] || 'sim', +(process.argv[5] || 20), +(process.argv[6] || 3), +(process.argv[7] || 1)];
let fired = {}, decs = {}, tot = 0;
for (let sd = 1; sd <= seeds; sd++) {
  const G = E.newGame({ name: 'T', year: y0, mode, capital: 150e6, seed: sd * 7919, evRate: rate });
  E.starter(G, seg); for (const s of G.ships) s.auto = true;
  const end = G.day + yrs * 365, seenD = new Set();
  try {
  while (G.day < end && !G.over) {
    E.step(G);
    for (const s of G.ships) { if (s.own !== 'tcin' && !s.pendingDock && s.st !== 'dock' && E.nextDock(G, s) - G.day < 60 && !(s.voy && s.voy.kind === 'dock')) E.goDock(G, s, 'CN'); if (s.st === 'idle' && !s.voy && !s.pendingFix) { s.auto = true; E.autoFix(G, s); } }
    G.pauseReq = false;
    for (const d of G.decisions) if (!seenD.has(d.id)) { seenD.add(d.id); const k = d.type + (d.p.sid ? ':' + d.p.sid : ''); decs[k] = (decs[k] || 0) + 1; if (d.type === 'scen' && sd === 1) console.log('  DEC', SG.fmtDate(G.day), d.t, '|', d.o.map(o => o[1] + ' [' + o[2] + ']').join(' / ')); }
  }
  } catch (e) { console.log('ERROR', SG.fmtDate(G.day), e.stack); process.exit(1); }
  for (const id of G.mk.seen || []) { fired[id] = (fired[id] || 0) + 1; tot++; }
  console.log('seed', sd, 'day', SG.fmtDate(G.day), 'over', !!G.over, G.over ? G.over.reason : '', 'cash', (G.co.cash / 1e6).toFixed(1), 'ships', G.ships.length, 'rep', G.co.rep.toFixed(0), 'scen', (G.mk.seen || []).length);
}
console.log('scenarios fired', tot, 'distinct', Object.keys(fired).length);
console.log(Object.entries(fired).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ':' + v).join(' '));
console.log('decision-days', JSON.stringify(decs));
