// seasonality: realised monthly pattern, forward and short-charter fairness by calendar month. node seasontest.js <dir> startYear mode years seeds
const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const [y0, mode, yrs, seeds] = [+(process.argv[2] || 2026), process.argv[3] || 'sim', +(process.argv[4] || 10), +(process.argv[5] || 4)];
const E = SG.E, M = SG.Market, seg = {}, F = {}, TC = {}, seasonalEv = {}, bad = [];
const mk = () => Array.from({ length: 12 }, () => [0, 0]);
for (let sd = 1; sd <= seeds; sd++) {
  const G = E.newGame({ name: 'T', year: y0, mode, capital: 150e6, seed: sd * 13 }), m0 = G.mk.simStart;
  const q = [];
  for (let m = m0; m < m0 + yrs * 12; m++) {
    const y = 2000 + Math.floor(m / 12); M.daily(G, SG.dayOf(y, m % 12, 1));
    for (const e of G.mk.events) if (e.m === m && SG.SCEN[e.id] && SG.SCEN[e.id].mo) { seasonalEv[e.id] = (seasonalEv[e.id] || 0) + 1; if (!SG.SCEN[e.id].mo.includes(m % 12 + 1)) bad.push(e.id + ' ' + m % 12); }
    for (const c of SG.CLASSES) for (const k of [3, 6]) q.push([c, m + k, M.forward(G, c.id, k, k)]);
    for (const c of SG.CLASSES) q.push([c, m, M.tc(G, c.id, 0.25), 'tc']);
  }
  M.ensure(G, m0 + yrs * 12 + 8);
  for (const [c, m, f, t] of q) { if (c.seg === 'box') continue;
    const real = t ? (M.c(G, c.id, 'spot', m) + M.c(G, c.id, 'spot', m + 1) + M.c(G, c.id, 'spot', m + 2)) / 3 : M.c(G, c.id, 'spot', m);
    const b = ((t ? TC : F)[c.seg] = (t ? TC : F)[c.seg] || mk())[m % 12], l = c.lrBase; b[0] += Math.log(real / l); b[1] += Math.log(f / l); b[2] = (b[2] || 0) + 1; }
  for (const c of SG.CLASSES) for (let y = 0; y < yrs; y++) { let a = 0; const v = []; for (let k = 0; k < 12; k++) { v.push(M.c(G, c.id, 'spot', m0 + y * 12 + k)); a += v[k] / 12; } const s = seg[c.seg] = seg[c.seg] || new Array(13).fill(0); v.forEach((x, k) => s[k] += x / a); s[12]++; }
}
const pct = x => (x >= 0 ? '+' : '') + (x * 100).toFixed(0).padStart(2);
console.log('spot vs yearly average, Jan..Dec (%) [target in brackets]');
for (const [s, a] of Object.entries(seg)) { const t = SG.SEASON[s]; console.log(s.padEnd(8), a.slice(0, 12).map(x => pct(x / a[12] - 1)).join(' '), t ? ' [' + t.map(x => pct(x / (t.reduce((p, q) => p + q) / 12) - 1)).join(' ') + ']' : ''); }
for (const [n, o] of [['forward 3-6 months ahead: realised vs quoted by delivery month (%, log mean)', F], ['3-month charter: realised spot vs quote by start month', TC]]) { console.log(n); for (const [s, a] of Object.entries(o)) console.log(s.padEnd(8), a.map(b => pct((b[0] - b[1]) / b[2])).join(' ')); }
console.log('season-bound events', JSON.stringify(seasonalEv), 'out of season', bad.length);
