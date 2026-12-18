// competitors' ships: does every ship at sea fit the narrow waters on her present route? node shipcheck.js <jsdir> <year> <mode>
const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const G = SG.E.newGame({ name: 'T', year: +(process.argv[2] || 2015), mode: process.argv[3] || 'hist', capital: 1e9, seed: 9 }); const T = SG.Traffic, bad = {}, ways = {}; let n = 0, lim = 0;
for (let i = 0; i < 900; i++) { SG.E.step(G); G.pauseReq = false; if (i % 60) continue; const m = G.mk.cur.m, dry = SG.E.risk(G, 'panamaDry') > 0;
  for (const s of T.get(G).all) { const rt = T.rt(s); if (!rt) continue; const c = SG.CLASS[s.c], laden = s.st === 2 || s.st === 6, d = laden ? SG.draftOf(c, s.q / 63) : SG.draftOf(c, null); n++;
    for (const t of rt.tags) { const w = SG.WAYS[t]; if (!w) continue; ways[t] = (ways[t] || 0) + 1; if (w.lim(c, m, dry) < d - 1e-6) { const was = s.fl, now = T.flags(G, c, true, null, s.l, s.d); console.log(SG.fmtDate(G.day), c.id, s.l + "-" + s.d, "fill", s.q, "flags at departure", was, "flags today", now, "left", s.d0 != null ? SG.fmtDate(s.d0) : Object.keys(s).join(",")); } }
    if (laden && s.q < 56 && c.seg !== 'box') lim++; } }
console.log(SG.fmtDate(G.day), 'ship-routes checked', n, 'passages by waterway', JSON.stringify(ways), 'bulk/tanker cargoes cut by draft', lim, 'violations', JSON.stringify(bad));
