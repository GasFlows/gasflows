// Plays the same seeded games with the code in a folder and prints a hash of everything except the competitors' ships at sea.
// Compare two versions after a refactor: node tools/same-game.js js   and   node tools/same-game.js <folder with the other version's js>
const fs = require('fs'), vm = require('vm'), path = require('path'), cr = require('crypto'); global.window = global; const dir = process.argv[2];
for (const f of ['data','land','scenarios','market','geo','engine','ops','charter','finhealth','pe','stocks','routes','miles','cargo','rivals-data','rivals','traffic']) { const p = path.join(dir, f + '.js'); if (fs.existsSync(p)) vm.runInThisContext(fs.readFileSync(p, 'utf8'), { filename: f }); }
const SG = global.SG, E = SG.E, T = SG.Traffic; let errs = 0, hired = 0, fixes = 0;
if (T) { const h = T.hired, f = T.fixed; T.hired = (...a) => { hired++; return h(...a); }; T.fixed = (...a) => { fixes++; return f(...a); }; }
for (const seg of ['dry','crude','product','chem','lpg','lng','box']) for (const [y, mode] of [[2003, 'hist'], [2024, 'sim']]) {
  const G = E.newGame({ name: 'T', year: y, mode, capital: 400e6, seed: 77 }); E.starter(G, seg); let hires = 0;
  for (let d = 0; d < 5 * 365 && !G.over; d++) {
    E.step(G); G.pauseReq = false; for (const s of G.ships) s.auto = true;
    if (d % 90 === 45) { const L = (G.tcin || G.offers && G.offers.tcin || []); for (const k in G) if (Array.isArray(G[k]) && G[k][0] && G[k][0].hire && 0) hires++; }
  }
  const sh = G.rv.sh; let hid = 0, nx = 0, fr = 0, bad = 0;
  if (T) { const A = T.get(G); for (const s of A.all) { if (s.hid) hid++; if (s.nx) nx++; if (s.fr) fr++; const p = T.pos(s, G.day, [0,0,0,0,0]); if (!isFinite(p[0] + p[1])) bad++; if (!T.name(G, s)) bad++; T.plan(G, s); } let n = 0; for (const c of SG.Rivals.list ? SG.Rivals.list(G) : []) ; }
  const rv = Object.assign({}, G.rv); delete rv.sh; const X = Object.assign({}, G, { rv });
  console.log(seg.padEnd(6), y, mode, cr.createHash('md5').update(JSON.stringify(X, (k, v) => k === '_p' ? undefined : v)).digest('hex').slice(0, 12), 'nav', (E.nav(G) / 1e6).toFixed(2), 'ships', G.ships.length, T ? `| hid ${hid} next ${nx} fix ${fr} bad ${bad}` : '');
}
if (T) console.log('fixed calls', fixes, 'hired calls', hired);
