const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
// Old saves must keep loading and running: plays each saved game on for about three years and checks every price.
// node tools/load-saves.js [folder with save-sim.json and save-hist.json]   (default: both sets in tools/saves)
const dirs = process.argv[2] ? [process.argv[2]] : ['early', 'later'].map(d => path.join(__dirname, 'saves', d));
const E = SG.E, M = SG.Market; for (const dir of dirs) for (const n of ['sim', 'hist']) { const G = JSON.parse(SG.reviveSave(fs.readFileSync(path.join(dir, 'save-' + n + '.json'), 'utf8')));
  const bad = []; SG.Traffic.get(G); let last = {}; let jump = 0, jd = '';
  for (let i = 0; i < 1100 && !G.over; i++) { E.step(G); G.pauseReq = false; for (const c of SG.CLASSES) { const v = [M.tc(G, c.id, 0.25), M.tc(G, c.id, 1), M.value(G, c.id, 5), M.forward(G, c.id, 1, 3)]; if (v.some(x => !Number.isFinite(x) || x <= 0)) bad.push(c.id + i); if (last[c.id]) { const j = Math.abs(Math.log(v[2] / last[c.id][2])); if (j > jump) { jump = j; jd = c.id + ' ' + SG.fmtDate(G.day); } } last[c.id] = v; } }
  console.log('ships', SG.Traffic.get(G).all.length, G.rv.cos.length, 'companies'); console.log(path.basename(dir), n, 'to', SG.fmtDate(G.day), 'over', !!G.over, 'seasons from', SG.fmtMonth(G.mk.seaFrom), 'bad', bad.length, 'largest one-day value move', (jump * 100).toFixed(1) + '%', jd); }
