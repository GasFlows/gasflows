// checks: future scenarios respect y0; needs/ends work; forced start of a dependent scenario
const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const SG = global.SG, E = SG.E, M = SG.Market;
let bad = 0, n = 0, nf = 0;
for (let sd = 1; sd <= 6; sd++) {
  const G = E.newGame({ name: 'T', year: 2020, mode: 'sim', capital: 150e6, seed: sd * 104729, evRate: 2 });
  G.co.cash = 1e12; const end = G.day + 22 * 365;
  const chk = new Set();
  while (G.day < end && !G.over) { E.step(G); G.pauseReq = false;
    for (const e of G.mk.events) { const sc = e.id && SG.SCEN[e.id]; if (!sc || chk.has(e)) continue; chk.add(e); n++; const yr = SG.Y0 + Math.floor(e.m / 12); if (sc.fut) nf++; if (sc.y0 && yr < sc.y0) { bad++; console.log('EARLY', e.id, yr); } if (sc.needs && !G.mk.events.some(x => sc.needs.includes(x.id) && x !== e)) { bad++; console.log('NEEDS', e.id); } } }
  console.log('seed', sd, SG.fmtDate(G.day), G.over ? G.over.reason : 'running', 'seen', (G.mk.seen || []).length);;
}
console.log('events', n, 'future', nf, 'violations', bad);
// needs / ends
const G = E.newGame({ name: 'T', year: 2027, mode: 'sim', capital: 150e6, seed: 5, evRate: 0 });
E.starter(G, 'box');
for (let i = 0; i < 40; i++) { E.step(G); G.pauseReq = false; };
console.log('can force reopening before crisis:', M.canForce(G, 'redseareturn'));
M.forceScenario(G, 'redsea'); E.histEvents(G);
for (let i = 0; i < 120; i++) { E.step(G); G.pauseReq = false; };
console.log('red risk during crisis:', M.fx(G).risk.red, 'can force reopening:', M.canForce(G, 'redseareturn'));
const rs = G.mk.events.find(e => e.id === 'redsea'); const before = { end: rs.end, dur: rs.dur };
M.forceScenario(G, 'redseareturn'); E.histEvents(G);
console.log('redsea end', SG.fmtDate(before.end), '->', SG.fmtDate(rs.end), 'dur', before.dur, '->', rs.dur, 'news:', G.news[0].t, G.news[0].fut);
for (let i = 0; i < 3; i++) { E.step(G); G.pauseReq = false; };
console.log('red risk after reopening:', M.fx(G).risk.red || 0, 'live:', M.liveScenarios(G).map(e => e.id).join(','));
console.log('can force redsea again while fading:', M.canForce(G, 'redsea'));
for (let i = 0; i < 150; i++) { E.step(G); G.pauseReq = false; };
console.log('after 5 months live:', M.liveScenarios(G).map(e => e.id).join(','), 'canForce redsea:', M.canForce(G, 'redsea'));
