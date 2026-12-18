const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const E = SG.E, SM = SG.SM, YR = 365.25;
// shipping index through history
{ const G = E.newGame({ name: 'A', year: 2025, mode: 'hist', capital: 3e8, seed: 1 }); SM.day(G);
  console.log('shipping index (hist):', [0, 36, 60, 84, 102, 108, 114, 120, 144, 192, 252, 264, 288, 300].map(m => `${SG.fmtMonth(m)} ${SM.at(G, 'ship', m).toFixed(0)}`).join(' | ')); }
// simulated futures: yearly return spread and worst drawdown
const res = [];
for (let seed = 1; seed <= 24; seed++) {
  const G = E.newGame({ name: 'A', year: 2015, mode: 'sim', capital: 3e8, seed: 100 + seed }); E.starter(G, 'dry'); for (const s of G.ships) s.auto = true;
  const l0 = {}; E.step(G); for (const k of SM.KEYS) l0[k] = SM.lv(G, k);
  let peak = 0, mdd = 0, yr = [], lastY = SM.lv(G, 'mkt');
  for (let d = 1; d < 10 * YR; d++) { E.step(G); const v = SM.lv(G, 'mkt'); peak = Math.max(peak, v); mdd = Math.max(mdd, 1 - v / peak); if (d % 365 === 0) { yr.push(v / lastY - 1); lastY = v; } }
  const cagr = k => Math.pow(SM.lv(G, k) / l0[k], 1 / 10) - 1;
  res.push({ seed, mkt: cagr('mkt'), blue: cagr('blue'), growth: cagr('growth'), mdd, worst: Math.min(...yr), best: Math.max(...yr), sdY: Math.sqrt(yr.reduce((a, x) => a + x * x, 0) / yr.length - (yr.reduce((a, x) => a + x, 0) / yr.length) ** 2), rf: SM.rf(G) });
}
const p = v => (v * 100).toFixed(1).padStart(6);
for (const r of res) console.log(`seed ${String(r.seed).padStart(2)} a year: mkt ${p(r.mkt)} blue ${p(r.blue)} growth ${p(r.growth)} | worst fall ${p(-r.mdd)} | yearly returns: worst ${p(r.worst)} best ${p(r.best)} sd ${p(r.sdY)}`);
const avg = k => res.reduce((a, r) => a + r[k], 0) / res.length;
console.log(`average a year: mkt ${p(avg('mkt'))} blue ${p(avg('blue'))} growth ${p(avg('growth'))}; average worst fall ${p(-avg('mdd'))}; yearly sd ${p(avg('sdY'))}`);
