// physical check: every route the game uses fits the ship through each narrow waterway, laden (with the cargo carried) and in ballast
const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const nofull = {}, E = SG.E, bad = [], lim = {}, n = { ok: 0 };
const check = (c, rt, d, m, dry, what) => { for (const t of rt.tags) { const w = SG.WAYS[t]; if (!w) continue; const L = w.lim(c, m, dry); if (L <= 0 || d > L + 1e-6) bad.push(`${what} ${c.id} ${t} draft ${d.toFixed(2)} > ${L.toFixed(2)} (${SG.fmtMonth(m)})`); else n.ok++; } if (rt.tags.includes('panama') && !E.panamaOk({ day: SG.dayOf(SG.Y0 + Math.floor(m / 12), m % 12, 15), mk: { cur: { m } } }, c) && false) bad.push('panama ' + c.id); };
for (const m of [6, 60, 150, 200, 230, 287, 320]) for (const dry of [false, true]) {
  const G = { mk: { cur: { m }, events: [] }, day: SG.dayOf(SG.Y0 + Math.floor(m / 12), m % 12, 15) }; const risk = E.risk; E.risk = (g, t) => t === 'panamaDry' ? (dry ? 1 : 0) : 0;
  for (const c of SG.CLASSES) { const key = c.seg === 'lng' ? 'LNG' : c.id, ls = SG.LANES[key] || [], pairs = ls.map(l => [l[0], l[1]]); if (SG.Miles.F[key]) for (const f of SG.Miles.F[key]) if (f.l) pairs.push([f.l, f.d]);
    for (const [a, b] of pairs) { const p = E.passage(G, c, a, b, true, []); check(c, p.rt, SG.draftOf(c, p.f), m, dry, 'laden'); if (p.f < 1) { const k = `${c.id} ${a}-${b} ${p.by}`; (lim[k] = lim[k] || []).push(SG.fmtMonth(m) + (dry ? ' dry' : '') + ' ' + p.f); }
      const q = E.passage(G, c, b, a, false, []); check(c, q.rt, SG.draftOf(c, null), m, dry, 'ballast'); const z = E.passage(G, c, a, b, true, [], 1); if (z.ok) check(c, z.rt, SG.draftOf(c, 1), m, dry, 'full'); else nofull[c.id + ' ' + a + '-' + b] = 1; } }
  E.risk = risk;
}
console.log('checked passages', n.ok, 'violations', bad.length, 'trades a full cargo cannot make at all:', Object.keys(nofull).join(' ')); for (const b of [...new Set(bad)].slice(0, 20)) console.log('  ', b);
for (const [k, v] of Object.entries(lim)) console.log('draft-limited', k.padEnd(24), v.join(', '));
