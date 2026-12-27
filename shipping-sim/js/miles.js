// Tonne-miles: how much cargo moves, how far it goes, and how many ship-days that takes.
// Every ship class has a set of trade flows with yearly tonnages (2000-2025, approximate). Distances come from the same sea routes the ships use,
// so a closed canal, a lost supplier or a new long-haul trade changes the average haul and, with it, the number of ships the cargo needs:
//   tonne-miles = cargo x distance with cargo;   ship demand = cargo x ship-days per tonne (sea days loaded and empty, plus port days).
// js/market.js turns ship demand against the fleet into rates. In the replayed history rates are observed, so tonne-miles are shown but drive nothing.
// Hauls are not stored: they are worked out from the calendar, the game's seed and the permanent list of world events.
(function () {
const SG = window.SG, M = SG.Market, W = SG.Miles = {}, clamp = SG.clamp, Y0 = SG.Y0;

// ---------- trade flows ----------
// per class: "load-discharge cargo t2000 t2008 t2015 t2021 t2025", tonnage in million tonnes a year (containers: million TEU); "*nm" stands for the many smaller
// trades at their average distance. A flow marked ! is Russian: rerouted after 2022, and its ships mostly kept using the Red Sea.
const YS = [2000, 2008, 2015, 2021, 2025];
const FL = {
  CAPE: `PHE-QDO iron_ore 40 250 720 790 860;PHE-TYO iron_ore 120 140 130 110 100;TUB-QDO iron_ore 30 130 210 230 260;TUB-TYO iron_ore 35 50 45 35 30;TUB-RTM iron_ore 90 100 60 45 40;KMS-QDO bauxite 0 0 8 60 150;RBY-QDO coal 5 10 25 10 20;RBY-RTM coal 55 50 20 10 15;PBV-RTM coal 30 45 50 30 25;NCL-TYO coal 85 105 130 120 110;*3000 40 50 60 60 60`,
  KMAX: `NOL-QDO grain 40 45 60 75 60;SSZ-QDO soybeans 8 25 75 105 130;SSZ-RTM soybeans 25 30 30 30 30;SMD-PDP coal 10 45 130 110 110;SMD-QDO coal 5 40 90 160 160;NCL-ULS coal 60 75 110 110 105;VAN-QDO grain 20 22 35 45 50;RBY-PDP coal 5 20 40 45 50;PBV-RTM coal 25 35 35 20 15;PRI-RTM coal! 10 40 50 50 5;PRI-PDP coal! 0 0 3 8 40;NOV-SIN wheat 3 8 15 25 25;*5000 180 240 300 320 330`,
  UMAX: `SMD-QDO coal 10 40 90 130 130;NOL-RTM grain 20 20 22 22 25;SSZ-QDO sugar 4 8 12 14 16;RBY-PDP coal 5 15 30 35 40;NOV-ALX wheat 10 20 35 45 45;PNG-QDO corn 8 10 20 25 35;QDO-SIN steel 30 60 90 70 95;NOV-PDP fertiliser 8 12 20 25 35;QDO-RTM steel 8 20 20 18 18;*5000 400 540 780 900 950`,
  HANDY: `PNG-RTM sugar 12 14 14 14 14;VAN-ULS grain 20 20 22 24 25;NOV-ALX wheat 12 20 40 45 50;NOL-SSZ fertiliser 12 18 22 30 32;QDO-SIN steel 20 40 60 45 60;SMD-PDP coal 8 15 20 20 20;RTM-SIN scrap 8 12 15 18 18;NOV-MBA wheat 3 6 12 16 20;*4000 540 640 740 780 800`,
  VLCC: `RTA-NGB crude 30 90 190 330 330;RTA-ULS crude 250 250 230 180 180;RTA-SIK crude 40 75 110 110 110;BNY-NGB crude 25 55 70 70 55;CCH-NGB crude 0 0 0 60 45;CCH-RTM crude 0 0 0 20 45;SSZ-QDO crude 0 5 30 45 50;RTA-RTM crude 70 50 40 20 30;RTA-HOU crude 110 110 65 15 15;PLC-NGB crude 0 15 30 10 15`,
  SUEZ: `BNY-RTM crude 45 50 55 45 45;NOV-AUG crude 35 45 50 55 50;RTA-SIK crude 15 25 30 30 35;CCH-RTM crude 0 0 0 35 50;BNY-SIK crude 5 15 35 30 20;PLC-HOU crude 30 30 20 0 5;RTA-AUG crude 25 25 25 30 20;PRI-SIK crude! 0 0 0 1 45;NOV-SIK crude! 1 1 2 3 25;*4500 180 200 200 220 230`,
  AFRA: `PRI-RTM crude! 55 70 75 70 5;NOV-AUG crude 40 45 45 45 50;PLC-HOU crude 60 40 25 0 12;HOU-RTM crude 0 0 0 40 45;SUL-RTM crude 110 70 45 40 35;SIN-SYD crude 12 15 14 10 8;PRI-SIK crude! 0 0 0 2 40;*1500 240 280 290 290 300`,
  LR2: `RTA-TYO naphtha 35 45 55 60 60;JUB-RTM jet/diesel 8 15 25 35 40;SIK-RTM diesel 0 8 20 25 25;RTA-SIN naphtha 10 15 20 20 20;JUB-MBA gasoil 3 5 8 10 14;PRI-SSZ diesel! 0 0 0 0 12;RTM-TYO naphtha 5 8 12 12 8;*2500 15 20 25 30 35`,
  LR1: `RTA-TYO naphtha 20 30 35 30 28;SIK-RTM diesel 0 5 12 14 14;PRI-NYC fuel_oil! 8 15 15 15 1;PRI-SIK fuel_oil! 0 0 3 3 14;JUB-MBA gasoil 5 8 10 12 14;HOU-SSZ diesel 3 5 12 14 12;*2500 25 35 40 40 42`,
  MR: `RTM-NYC gasoline 25 45 30 25 20;HOU-RTM diesel 3 15 35 20 35;SIN-SYD gasoil 8 12 22 28 28;JUB-MBA gasoil 8 12 15 18 20;HOU-SSZ diesel 5 12 35 50 45;ULS-SIN jet_fuel 10 20 30 28 28;SIK-MBA gasoil 1 6 12 14 16;PRI-RTM diesel! 25 45 65 60 8;PRI-SSZ diesel! 0 0 0 0 25;NOV-ALX diesel 10 20 25 25 40;JUB-RTM jet/diesel 2 5 10 14 14;*1700 330 420 440 440 450`,
  CH38: `HOU-RTM methanol 10 14 16 18 18;HOU-ULS styrene 12 14 16 20 24;RTM-HOU chemicals 8 9 10 11 11;JUB-NGB methanol 8 14 28 36 42;JUB-RTM MEG 5 8 10 10 10;SIN-NGB palm_oil 10 18 18 20 20;SIN-RTM palm_oil 6 12 12 11 11;ULS-SIN aromatics 6 10 14 16 18;HOU-NGB methanol 0 0 1 5 6;*3000 30 45 55 65 70`,
  CH19: `RTM-HOU specialty_chemicals 5 5 6 6 6;HOU-SSZ chemicals 4 5 6 7 7;SIN-NGB palm_oil 8 14 15 16 16;ULS-SIN aromatics 8 12 16 18 20;JUB-SIK methanol 4 8 12 16 18;RTM-AUG vegetable_oils 8 9 10 11 11;*1500 30 42 55 62 68`,
  VLGC: `RTA-TYO LPG 22 22 14 10 9;RTA-NGB LPG 2 4 9 14 14;RTA-SIK LPG 1 3 9 17 20;HOU-TYO LPG 0 0 6 18 18;HOU-NGB LPG 0 0 3 14 16;HOU-RTM LPG 0 0 3 6 9;HOU-SIK LPG 0 0 0 0 4;RTA-RTM LPG 2 2 2 1 1;*2500 4 5 6 7 9`,
  MGC: `HOU-RTM ammonia 3 4 3 4 5;RTA-SIK LPG 2 3 4 4 4;BNY-RTM LPG 2 3 3 3 3;HOU-SSZ LPG 2 3 5 7 8;JUB-MBA ammonia 1 1 1 2 2;JUB-SIK ammonia 2 2 3 4 4;PLC-RTM ammonia 4 5 5 4 3;*1500 10 12 14 15 17`,
  LNG: `RLF-TYO LNG 14 18 24 18 14;RLF-NGB LNG 0 1 5 10 25;RLF-DAH LNG 0 7 12 12 13;RLF-RTM LNG 0 6 16 18 11;BNY-RTM LNG 5 16 12 15 14;BNY-NGB LNG 0 2 8 6 6;GLD-TYO LNG 7 15 27 48 45;GLD-NGB LNG 0 3 6 34 32;SAB-RTM LNG 0 0 0 24 68;SAB-TYO LNG 0 0 0 28 20;SAB-NGB LNG 0 0 0 10 2;SAB-DAH LNG 0 0 0 5 6;BTU-TYO LNG 44 50 48 38 38;BTU-NGB LNG 0 4 10 18 24;PRI-RTM LNG! 0 0 0 15 15;PRI-NGB LNG! 0 0 0 5 5;*1500 33 49 77 66 85`,
  NPMX: `SHA-RTM containers 3 9 11 13 15;SHA-ALG containers 2 6 7 9 11;SHA-LAX containers 6 11 13 18 18;SHA-NYC containers 1.5 4 6 9 10;SHA-SSZ containers .6 2 3 4 5;SHA-JUB containers 1.5 5 8 9 11;*3000 2 6 12 16 18`,
  ULCV: `SHA-RTM containers 0 0 1 4 6;SHA-ALG containers 0 0 .3 1.5 3;*9000 .1 .1 .1 .3 .5`,
  PMAX: `RTM-NYC containers 3 5 5.5 6.5 7;RTM-SSZ containers 1 2 2.5 3 3;SHA-SYD containers 1 2 3 3.5 3.5;RTM-SIN containers 1.5 3 3 3 3;*2500 12 20 25 28 29`,
  FEED: `SHA-SIN containers 8 15 25 32 35;RTM-BNY containers .5 1 1.5 2 2;JED-MBA containers .3 .6 1 1.3 1.5;*1000 20 35 42 46 48`,
};
// seaborne volume in years that fall off the line between those dates
const DIP = { dry: { 2009: .96, 2020: .98, 2022: .97 }, crude: { 2009: .97, 2020: .95, 2021: .97 }, product: { 2009: .99, 2020: .92 }, chem: { 2009: .98 }, lpg: {}, lng: { 2012: .99, 2013: .98 }, box: { 2009: .9, 2020: .97, 2022: .95, 2023: .95 } };
// length of the empty voyage as a share of the loaded one; days in port and waiting per voyage (containers: one way of the loop)
const BAL = { CAPE: .85, KMAX: .65, UMAX: .5, HANDY: .45, VLCC: .85, SUEZ: .75, AFRA: .7, LR2: .75, LR1: .65, MR: .5, CH38: .35, CH19: .35, VLGC: .9, MGC: .7, LNG: .9, NPMX: 0, PMAX: 0, FEED: 0, ULCV: 0 };
const PORT = { CAPE: 9, KMAX: 11, UMAX: 13, HANDY: 14, VLCC: 5.5, SUEZ: 5, AFRA: 5, LR2: 5, LR1: 5, MR: 6, CH38: 10, CH19: 9, VLGC: 4.5, MGC: 4.5, LNG: 3.5, NPMX: 12, PMAX: 9, FEED: 5, ULCV: 14 };
// share of ships that avoid the Red Sea while it is under attack: lines and gas carriers nearly all, tankers and bulkers about half
const AVOID = W.AVOID = { box: .9, lng: .95, lpg: .85, chem: .5, product: .5, crude: .5, dry: .45 };
// share of Panama traffic that goes the long way: [2016, 2021, from 2025] in normal times, and during a drought
const PAN = { lpg: [.05, .2, .3, .65], lng: [.1, .5, .75, .95], box: [.3, .3, .3, .45], chem: [0, 0, 0, .2], dry: [.35, .4, .45, .75], product: [0, 0, 0, .3], crude: [0, 0, 0, .3] };
const SHIFT = 0.4;   // how far a scenario's change in the cargoes on offer carries over to the world trade pattern: lost suppliers are partly replaced
const DRIFT = 0.1;   // slow swings of trade shares in the simulated market
const SWITCH = 0.5;  // share of a size's extra work that spreads to the neighbouring sizes of its segment

const segOf = key => key === 'LNG' ? 'lng' : SG.CLASS[key].seg, clsOf = key => SG.CLASS[key === 'LNG' ? 'LNG174' : key];
W.key = id => SG.CLASS[id].seg === 'lng' ? 'LNG' : id;
const F = W.F = {}, KEYS = {};
for (const [key, txt] of Object.entries(FL)) {
  (KEYS[segOf(key)] = KEYS[segOf(key)] || []).push(key);
  F[key] = txt.split(';').map(s => {
    const a = s.split(' '), o = a[0][0] === '*', t = a.slice(o ? 1 : 2).map(Number), [l, d] = o ? [] : a[0].split('-'), ru = !o && a[1].endsWith('!');
    return o ? { nm: +a[0].slice(1), t, id: key + '*' } : { l, d, cargo: a[1].replace('!', '').replace('_', ' '), ru, t, id: key + l + d, ra: SG.PORTS[l].region, rb: SG.PORTS[d].region };
  });
}
W.keys = seg => KEYS[seg];

// ---------- distances ----------
const AV = new Set(['red', 'suez']);
// the way laden ships take, and the share of a full cargo they carry on it (less where a canal or strait is too shallow: SG.passage)
const leg = (f, c, pan, red, e) => SG.passage(c, f.l, f.d, { suez: red ? false : c.suez, panama: pan, avoid: red ? AV : [], m: e.m, dry: e.dry >= .5, laden: true });
// average distance of a flow, and voyages per tonne (g = 1 / cargo share): part of the ships may avoid the Red Sea or the Panama Canal. neo: the larger Panama locks are open
const dist = (f, c, e, seg) => {
  if (!f.l) return { nm: f.nm, red: 0, pan: 0, g: 1 };
  const ok = c.panama === 'old' || (c.panama === 'neo' && e.neo), sh = Math.max(AVOID[seg] * (f.ru ? .15 : 1) * e.red, e.shut || 0);
  const way = pan => { const p = leg(f, c, pan, false, e), r = p.rt, su = r.tags.includes('suez') || r.tags.includes('red'); if (!(su && sh)) return { nm: r.nm, g: 1 / p.f, r, su }; const q = leg(f, c, pan, true, e); return { nm: r.nm * (1 - sh) + q.rt.nm * sh, g: (1 - sh) / p.f + sh / q.f, r, su }; };
  const a = way(ok), pa = a.r.tags.includes('panama'); if (!pa) return { nm: a.nm, red: a.su ? 1 : 0, pan: 0, g: a.g };
  const b = way(false), P = PAN[seg], y = e.y, p0 = y < 2021 ? P[0] + (P[1] - P[0]) * clamp((y - 2016) / 5, 0, 1) : P[1] + (P[2] - P[1]) * clamp((y - 2021) / 4, 0, 1), p = p0 + (P[3] - p0) * e.dry;
  return { nm: a.nm * (1 - p) + b.nm * p, red: b.su ? p : 0, pan: 1 - p, g: a.g * (1 - p) + b.g * p };
};
const tonnes = (f, y) => { if (y <= 2000) return f.t[0]; for (let i = 1; i < 5; i++) if (y <= YS[i]) { let a = YS[i - 1], b = YS[i], x = f.t[i - 1], z = f.t[i]; if (!x && a === 2015) { if (y < 2016) return 0; a = 2016; } return x + (z - x) * (y - a) / (b - a); } return f.t[4]; };

// what matters for hauls in month m of a game: canals, events, and how far trade has drifted from its usual pattern
const HRED = { 286: .15, 287: .6, 288: .9 }, HDRY = { 283: .2, 284: .4, 285: .6, 286: .8, 287: 1, 288: 1, 289: 1, 290: .8, 291: .6, 292: .4 };
const env = (G, m, plain) => {
  // in simulated years the trade pattern stays as it was when the simulation took over (the growth of ship demand already contains the usual
  // lengthening of hauls): from then on only world events and slow drift move it
  const s0 = G.mk.simStart, sim = m >= s0, y = Y0 + (sim ? s0 - .5 : m + .5) / 12, e = { m, y, neo: m >= 198, red: 0, shut: 0, dry: 0, ev: [], drift: 0, seed: 0 };
  if (!sim) { e.red = m >= 289 ? 1 : HRED[m] || 0; e.dry = HDRY[m] || 0; return e; }
  e.drift = DRIFT * Math.min(1, (m - s0 + 1) / 12); e.seed = SG.Routes.seed(G); if (plain) return e;
  for (const x of M.evHist(G)) {
    const p = SG.scenProf(x, m); if (!p) continue; const f = SG.SCEN[x.id].eff, a = Math.min(1.25, x.a || 1) * p; e.ev.push([f, a, x]);
    if (f.risk && f.risk.red) { e.red = Math.max(e.red, Math.min(1, p)); if (f.shut) e.shut = Math.max(e.shut, Math.min(1, p)); } if (f.risk && f.risk.panamaDry) e.dry = Math.max(e.dry, Math.min(1, p));
  }
  return e;
};
// all flows of a class with today's share of the cargo, distance and ship-days per tonne
const core = (key, e) => {
  const c = clsOf(key), seg = segOf(key), v = c.speed * (seg === 'box' ? .8 : 1) * 24 / 1.04, k = 1 + BAL[key]; let T = 0, L = 0, D = 0, x = 1;
  const a = F[key].map(f => {
    let t = tonnes(f, e.y); if (!t) return null;
    if (e.drift) t *= Math.exp(e.drift * SG.Routes.drift(e.seed, 'tm' + f.id, e.m, .95));
    if (f.l) for (const [ef, p] of e.ev) if (ef.lanes) for (const [ra, rb, cg, w] of ef.lanes) if ((ra === '*' || ra === f.ra) && (rb === '*' || rb === f.rb) && (cg === '*' || cg === f.cargo)) t *= Math.pow(w, (ef.shift ?? SHIFT) * p);
    const q = dist(f, c, e, seg), dd = (q.nm * k / v + PORT[key]) * q.g; T += t; L += t * q.nm; D += t * dd; return { f, t, nm: q.nm, days: dd, red: q.red, pan: q.pan };
  }).filter(Boolean);
  for (const [ef, p] of e.ev) x *= 1 + SG.scenPick(ef.haul, c) * p; // longer or shorter hauls that the main flows do not show
  const sea = 1 - PORT[key] * T / D; // only the time at sea grows with the distance
  return { a, T, x, haul: L / T * x, days: D / T * (1 + (x - 1) * sea), c, seg };
};
let memo = new Map(), mk = '';
const at = W.at = (G, key, m, plain) => {
  const ev = M.evHist(G), k = SG.Routes.seed(G) + ':' + G.startDay + ':' + G.mk.simStart + ':' + ev.length + ':' + ev.reduce((s, e) => s + e.dur, 0); if (k !== mk) { memo = new Map(); mk = k; }
  const q = key + m + (plain ? 'p' : ''); let r = memo.get(q); if (!r) { if (memo.size > 9000) memo.clear(); r = core(key, env(G, m, plain)); memo.set(q, r); } return r;
};
// ---------- for the market engine ----------
// ship-days per tonne of a class. Sizes of a segment compete for the same cargoes, so part of one size's longer hauls is felt by the others too.
const SHARE = {}; for (const s in KEYS) { const w = KEYS[s].map(k => F[k].reduce((a, f) => a + f.t[4], 0)), t = w.reduce((a, b) => a + b, 0); KEYS[s].forEach((k, i) => { SHARE[k] = w[i] / t; }); }
const blend = (key, get) => { const s = KEYS[segOf(key)]; let x = Math.log(get(key)) * (1 - SWITCH); for (const k of s) x += SWITCH * SHARE[k] * Math.log(get(k)); return Math.exp(x); };
W.days = (G, id, m, plain) => blend(W.key(id), k => at(G, k, m, plain).days);

// ---------- volumes and totals for display ----------
const hvol = (key, m) => { const y = Y0 + (m + .5) / 12, d = DIP[segOf(key)], i = Math.floor(y - .5), f = y - .5 - i, q = n => d[n] || 1; return F[key].reduce((s, f2) => s + tonnes(f2, y), 0) * (q(i) * (1 - f) + q(i + 1) * f); };
// cargo of a class in month m, a yearly rate: million tonnes, or million TEU
W.vol = (G, key, m) => {
  const s0 = G.mk.simStart; if (m < s0) return hvol(key, Math.max(0, m));
  const id = clsOf(key).id, g = SG.SEGMENTS[segOf(key)].g, b = hvol(key, Math.max(0, s0 - 1)), m1 = G.mk.mi0 ?? Infinity, v = G.mk.sim.cls[id].v || [];
  if (m < m1) return b * Math.exp(g * (m - s0 + 1) / 12);
  return b * Math.exp(g * (m1 - s0) / 12) * v[Math.min(v.length - 1, m - m1)];
};
// [cargo, average haul, tonne-miles in billions, ship-days per tonne] of a class or a whole segment
W.sum = (G, what, m) => {
  const ks = KEYS[what] || [what]; let v = 0, t = 0, n = 0;
  for (const k of ks) { const a = at(G, k, m), q = W.vol(G, k, m), cap = clsOf(k), unit = cap.unit === 'cbm' ? cap.cap * .45 / 1e6 : cap.unit === 'TEU' ? cap.cap / 1e6 : cap.cap / 1e6; v += q; t += q * a.haul; n += q * a.days / unit / 350; }
  return { vol: v, haul: t / v, tm: t / 1000, ships: n };
};
// the trades of a segment today, largest tonne-miles first
W.trades = (G, seg, m) => {
  const o = new Map(); let V = 0, T = 0;
  for (const k of KEYS[seg]) { const a = at(G, k, m), b = at(G, k, m, true), q = W.vol(G, k, m); for (const r of a.a) { const id = r.f.l ? r.f.l + r.f.d + r.f.cargo : '*', t = q * r.t / a.T, z = b.a.find(x => x.f === r.f), e = o.get(id) || { l: r.f.l, d: r.f.d, cargo: r.f.cargo, t: 0, tm: 0, n0: 0, t0: 0 }; e.t += t; e.tm += t * r.nm * a.x; e.n0 += t * (z ? z.nm : r.nm); e.t0 += z ? q * z.t / b.T : 0; V += t; T += t * r.nm * a.x; o.set(id, e); } }
  return [...o.values()].map(e => ({ ...e, nm: e.tm / e.t, nm0: e.n0 / e.t, sv: e.t / V, st: e.tm / T })).sort((x, y) => (x.l ? 0 : 1) - (y.l ? 0 : 1) || y.tm - x.tm);
};
// share of a segment's cargo that normally passes a canal
W.canal = (G, seg, m, tag) => { let v = 0, t = 0; for (const k of KEYS[seg]) { const a = at(G, k, m), q = W.vol(G, k, m); v += q; t += q * a.a.reduce((s, r) => s + r.t * r[tag], 0) / a.T; } return t / v; };

// ---------- the business cycle of a segment, for the cargo and bunker markets ----------
// cargo of a segment against its long-run growth path (1 = on trend), without world events: the cargo markets add those themselves
const FUEL = { dry: .28, crude: .14, product: .09, chem: .05, lpg: .03, lng: .08, box: .33 }; // share of the world's bunkers each segment burns
const trendDev = (G, id, m) => {
  const m1 = G.mk.mi0, t = G.mk.sim.cls[id].t; if (m1 == null || !t || m < m1 || !t.length) return 1;
  const k = Math.min(t.length - 1, m - m1); return t[k] / Math.exp(SG.SEGMENTS[SG.CLASS[id].seg].g * (k + 1) / 12); // t counts from the month before m1
};
W.cycle = (G, seg, m) => { let s = 0; for (const k of KEYS[seg]) s += SHARE[k] * Math.log(trendDev(G, clsOf(k).id, m)); return Math.exp(s); };
// bunker demand: ships at sea burn more when cargo is above trend and when voyages are longer than when the simulation took over
const detour = (G, k, m) => Math.log(at(G, k, m).days / at(G, k, m, true).days);
W.work = (G, m) => { const s0 = G.mk.simStart; if (m < s0) return 1; let s = 0; for (const seg in FUEL) { let x = 0; for (const k of KEYS[seg]) x += SHARE[k] * (detour(G, k, m) - detour(G, k, s0)); s += FUEL[seg] * (Math.log(W.cycle(G, seg, m)) + x); } return Math.exp(s); };

// ---------- what a world event does to distances ----------
// change of tonne-miles per tonne and of ship-days per tonne for every class, at full strength, on the trade pattern of year y
const BASE = {}, baseEnv = (y, sc) => ({ m: Math.round((y - Y0) * 12), y, neo: y > 2016.5, red: 0, dry: 0, ev: [], drift: 0, seed: 0, ...(sc ? { ev: [[sc.eff, 1]], red: sc.eff.risk && sc.eff.risk.red ? 1 : 0, shut: sc.eff.shut || 0, dry: sc.eff.risk && sc.eff.risk.panamaDry ? 1 : 0 } : {}) });
const efc = new Map();
W.state = (G, m) => { const e = env(G, m); return { red: e.red, shut: e.shut || 0, dry: e.dry }; };
W.moves = sc => { const f = sc.eff; return !!(f.lanes || f.haul || (f.risk && (f.risk.red || f.risk.panamaDry))); };
W.effect = (sc, y = 2026) => {
  const k = sc.id + Math.floor(y); let r = efc.get(k); if (r) return r; const b = BASE[Math.floor(y)] || (BASE[Math.floor(y)] = Object.fromEntries(Object.keys(F).map(q => [q, core(q, baseEnv(y))]))), a = Object.fromEntries(Object.keys(F).map(q => [q, core(q, baseEnv(y, sc))]));
  r = { haul: {}, days: {} }; for (const q in F) { r.haul[q] = a[q].haul / b[q].haul - 1; r.days[q] = blend(q, z => a[z].days / b[z].days) - 1; }
  efc.set(k, r); return r;
};
// what the events of a running game add to the hauls of a segment in month m, one by one
W.drivers = (G, seg, m) => {
  if (m < G.mk.simStart) return []; const e = env(G, m), tot = x => { let t = 0, v = 0; for (const k of KEYS[seg]) { const q = W.vol(G, k, m); t += q * core(k, x).haul; v += q; } return t / v; }, now = tot(e);
  return e.ev.filter(x => W.moves(SG.SCEN[x[2].id])).map(x => { const ev = e.ev.filter(y => y !== x), has = t => ev.some(y => y[0].risk && y[0].risk[t]); return { sc: SG.SCEN[x[2].id], e: x[2], x: now / tot({ ...e, ev, red: has('red') ? e.red : 0, shut: ev.some(y => y[0].shut) ? e.shut : 0, dry: has('panamaDry') ? e.dry : 0 }) - 1 }; }).filter(x => Math.abs(x.x) > .002).sort((a, b) => Math.abs(b.x) - Math.abs(a.x));
};
})();
