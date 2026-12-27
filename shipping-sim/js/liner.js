// Container liner services: the world's container cargo between about sixty ports, freight rates for it, the player's own lines with fixed
// rotations and departures, big clients under yearly contracts, spot bookings, and feeder lines that meet the main lines at hub ports.
//
// Cargo: SG.LN.FLOW holds how many containers move between the regions of the world in 2025; ports share it by what their hinterland exports
// and imports. It grows with the world's container volume (js/miles.js, js/market.js) and follows seasons and world events.
// Freight: what a shipment costs the usual ship of the trade at the usual load, times the state of the charter market. The stronger direction
// pays for most of the round trip. A line earns more than that only by being better than usual: fuller ships, the right size, short port calls.
// Bookings: a line gets the share of the cargo between two ports that its space, frequency, transit time, reliability, price and name deserve
// against the space the other lines offer there.
// Everything here has its own random stream (G.ln.rng), so games without a line run as before.
(function () {
const SG = window.SG, M = SG.Market, E = SG.E, K = 1000, MIL = 1e6, clamp = SG.clamp, YR = 365.25;
const LN = SG.LN = {};
const sum = a => a.reduce((x, y) => x + y, 0);

// ---------- ports ----------
LN.BLK = { NEA: 'China, Korea and Japan', SEA: 'South-East Asia', IND: 'India and Pakistan', MEG: 'Middle East', EUN: 'North Europe', MED: 'Mediterranean', AFW: 'West Africa', AFE: 'South and East Africa',
  NAE: 'North America East', NAW: 'North America West', LAE: 'South America East', LAC: 'Caribbean', LAW: 'Latin America West', OCE: 'Australia and New Zealand' };
const BREG = { NEA: 'ea', SEA: 'sa', OCE: 'sa', IND: 'me', MEG: 'me', EUN: 'eu', MED: 'eu', AFW: 'eu', AFE: 'eu', NAE: 'am', NAW: 'am', LAE: 'am', LAC: 'am', LAW: 'am' };
// block, country, exports and imports of the hinterland (weights within the block), largest ship (TEU), moves an hour on a large ship, handling $ per TEU
// lifted (2020 money), share of the deep-sea cargo that comes and goes by feeder, strength as a hub
const PT = `SHA NEA CN 22 17 24000 150 75 .05 .4|NGB NEA CN 19 9 24000 150 72 .05 .3|SZN NEA CN 20 13 24000 140 88 .05 .6|QDO NEA CN 12 12 24000 140 72 .1 .2|TXG NEA CN 8 9 24000 125 72 .2 0|
PUS NEA KR 6 7 24000 110 80 0 1|ULS NEA KR 1 1 5000 60 80 .5 0|TYO NEA JP 4 9 14000 85 130 .1 0|KHH NEA TW 5 6 24000 100 78 0 .5|
SIN SEA SG 4 5 24000 120 88 0 1.5|PKG SEA MY 4 4.5 24000 100 66 0 .6|LCB SEA TH 6 5 24000 90 72 .15 0|SGN SEA VN 8 6.5 24000 90 70 .1 .1|HPH SEA VN 5 4.5 14000 75 68 .35 0|JKT SEA ID 5 5.5 14000 60 78 .5 0|MNL SEA PH 1.6 4 5000 45 95 .6 0|
CMB IND LK .6 .8 24000 100 62 0 .7|NSA IND IN 4.5 3.8 14000 80 68 .1 0|MUN IND IN 4.5 4 24000 110 64 .05 0|KHI IND PK 1.6 1.9 14000 60 78 .3 0|MAA IND IN 1.6 1.6 10000 55 72 .6 0|CGP IND BD 1.6 1.6 3000 30 85 1 0|
JEA MEG AE 4 6 24000 110 88 0 .8|JUB MEG SA .9 1.6 14000 80 85 .5 0|JED MEG SA 1.2 3 24000 90 88 .1 .5|SLL MEG OM .3 .3 24000 110 66 0 .4|
RTM EUN NL 5.5 6.5 24000 110 135 0 1|ANR EUN BE 5.5 5 24000 110 125 0 .6|HAM EUN DE 3.6 3.6 24000 90 145 0 .8|FXT EUN GB 1.6 3.2 24000 80 145 .05 0|GDN EUN PL 1.2 1.3 24000 80 105 .4 .1|GOT EUN SE .8 .6 14000 65 130 .6 0|HEL EUN FI .7 .6 3000 50 120 1 0|
ALG MED ES .8 .8 24000 100 95 0 .8|VLC MED ES 2.2 2 24000 90 105 0 .5|GOA MED IT 2.2 2 14000 65 125 .1 0|PIR MED GR .8 1.2 24000 90 88 0 .9|IST MED TR 3 3 14000 70 90 .3 0|ALX MED EG 1.4 2 14000 60 85 .4 0|
LOS AFW NG 1 2.2 5000 28 135 .3 0|ABJ AFW CI 1.2 1.2 10000 45 120 .3 0|DUR AFE ZA 1.6 1.6 10000 40 115 .15 0|MBA AFE KE .6 1.1 5000 35 110 .5 0|
NYC NAE US 2.4 4.8 14000 80 235 0 0|SAV NAE US 2.2 3.2 14000 85 190 0 0|HOU NAE US 2.6 2.2 10000 75 195 0 0|LAX NAW US 3.4 9 20000 85 245 0 0|VAN NAW CA 1.2 2 14000 55 200 0 0|
SSZ LAE BR 3 2.4 12000 65 115 0 0|BUE LAE AR .9 .8 10000 45 130 .3 0|COL LAC PA .3 .7 14000 80 90 0 .7|CTG LAC CO .8 .8 14000 75 85 .1 .5|KIN LAC JM .2 .4 14000 65 92 .1 .6|
CLL LAW PE 1 1.2 14000 60 105 .1 0|SAI LAW CL 1.2 1.1 14000 60 110 0 0|MZL LAW MX 1 1.8 14000 70 100 0 .1|SYD OCE AU 1 1.5 10000 50 165 0 0|MEL OCE AU 1.3 1.6 10000 50 160 0 0|AKL OCE NZ .9 .8 5000 45 145 .3 0`;
LN.P = {};
for (const t of PT.split('|')) { const [id, blk, cc, ex, im, max, mph, h, ts, hub] = t.trim().split(/\s+/); LN.P[id] = { id, blk, cc, ex: +ex, im: +im, max: +max, mph: +mph, h: +h, ts: +ts, hub: +hub, name: SG.PORTS[id].name }; }
LN.PORTS = Object.keys(LN.P);
LN.reg = p => BREG[LN.P[p].blk];

// ---------- how much cargo moves ----------
// full containers between the regions in 2025, million TEU a year
const COLS = ['NEA', 'SEA', 'IND', 'MEG', 'EUN', 'MED', 'AFW', 'AFE', 'NAE', 'NAW', 'LAE', 'LAC', 'LAW', 'OCE'];
LN.FLOW = {}; `NEA 22 16 5 4.2 8.6 5.2 1.7 1.3 7.6 10.6 1.7 1.3 2.5 2.1|SEA 10 6 1.8 1.1 2.2 1 .5 .4 2 2 .3 .2 .3 .9|IND 1.1 1 .7 1.6 1.5 .9 .3 .7 1.3 .3 .15 .1 .1 .12|MEG 1 .7 1.4 1.2 .4 .5 .1 .6 .1 .02 .05 .02 .02 .03
EUN 3.2 1 .8 1.1 3.5 1 .9 .4 2.9 .5 .6 .3 .3 .4|MED 1.3 .4 .5 1.2 1.2 4 .5 .15 1.6 .3 .3 .15 .15 .2|AFW .45 .35 .15 .05 .45 .15 .15 .03 .08 .01 .02 .01 .01 .01|AFE .5 .3 .2 .25 .5 .12 .08 .2 .1 .02 .03 .01 .01 .03
NAE 1.5 .7 .6 .4 1.4 .8 .2 .1 .2 .02 .35 .8 .35 .12|NAW 3.2 1 .2 .1 .25 .1 .02 .02 .02 .1 .03 .05 .15 .15|LAE 1 .5 .2 .5 .8 .45 .15 .12 .7 .1 .8 .15 .1 .02|LAC .1 .05 .02 .02 .35 .15 .01 .01 1.1 .05 .05 .4 .1 .01
LAW .8 .15 .05 .03 .7 .3 .01 .01 .6 .3 .15 .15 .4 .05|OCE 1.2 .7 .15 .15 .12 .05 .02 .03 .12 .15 .02 .01 .03 .4`.split(/[|\n]/).forEach(l => { const [a, ...v] = l.trim().split(/\s+/); LN.FLOW[a] = Object.fromEntries(COLS.map((b, i) => [b, +v[i]])); });
const SX = {}, SI = {}, INTRA = {};
for (const p of Object.values(LN.P)) { SX[p.blk] = (SX[p.blk] || 0) + p.ex; SI[p.blk] = (SI[p.blk] || 0) + p.im; }
for (const a of Object.values(LN.P)) for (const b of Object.values(LN.P)) if (a.blk === b.blk && a.cc !== b.cc) INTRA[a.blk] = (INTRA[a.blk] || 0) + a.ex * b.im;
// share of the trade between two regions that moves between these two ports
const part = (a, b) => a === b ? 0 : a.blk !== b.blk ? a.ex / SX[a.blk] * b.im / SI[b.blk] : a.cc === b.cc ? 0 : a.ex * b.im / INTRA[a.blk];
// the year of a trade: factories stock the shelves of the West from July to October and close for the New Year holidays in February; fruit from the south
const SEAS = { asia: [1.02, .88, .95, .98, 1, 1.02, 1.05, 1.08, 1.07, 1.02, .97, .96], fruit: [1.12, 1.1, 1.05, 1, .97, .95, .93, .93, .94, .96, 1, 1.05], other: [.97, .98, 1.02, 1.01, 1.01, 1, .99, .99, 1.01, 1.02, 1.01, .99] };
const seaKey = (a, b) => (a === 'NEA' || a === 'SEA') && a !== b ? 'asia' : ['LAW', 'AFE', 'LAC', 'OCE', 'AFW'].includes(a) ? 'fruit' : 'other';
const season = (k, d) => { const t = SG.ymd(d), p = t.m + (t.day - 15) / 30.4, i = Math.floor(p), f = p - i, a = SEAS[k]; return a[(i + 12) % 12] * (1 - f) + a[(i + 13) % 12] * f; };
const BKEYS = ['NPMX', 'ULCV', 'PMAX', 'FEED'], V25 = sum(BKEYS.map(k => sum(SG.Miles.F[k].map(f => f.t[4]))));
// the world's container volume in month m against 2025
LN.volIdx = (G, m = G.mk.cur.m) => sum(BKEYS.map(k => SG.Miles.vol(G, k, m))) / V25;
const memo = { ln: null, d: -1, f: new Map(), r: new Map() };
const fresh = G => { if (memo.G !== G || memo.d !== G.day) { memo.G = G; memo.d = G.day; memo.f.clear(); memo.r.clear(); memo.v = null; } return memo; };
// where feeder cargo of a small port changes ships
const HUBS = Object.values(LN.P).filter(p => p.hub), hubW = {};
const hubShare = (h, x) => { const w = hubW[x] || (hubW[x] = Object.fromEntries(HUBS.filter(q => q.id !== x).map(q => { const r = SG.route(q.id, x, { suez: true, panama: true }); return [q.id, r && r.nm < 3800 ? q.hub * Math.exp(-r.nm / 800) : 0]; }))); const t = sum(Object.values(w)); return t ? (w[h] || 0) / (t + 0.04) : 0; }; // far from every hub, more of the cargo moves directly
const deep = (p, out) => sum(COLS.filter(b => b !== p.blk).map(b => out ? LN.FLOW[p.blk][b] * p.ex / SX[p.blk] : LN.FLOW[b][p.blk] * p.im / SI[p.blk]));
// usual containers a week from a to b, 2025, and how much busier or thinner than usual a short trade is: many lines crowd the busy ones
const baseM = new Map(), usual = (a, b) => { const k = a.id + b.id; let v = baseM.get(k); if (v === undefined) baseM.set(k, v = (LN.FLOW[a.blk][b.blk] * part(a, b) + (a.ts && b.hub ? deep(a, true) * a.ts * hubShare(b.id, a.id) : 0) + (b.ts && a.hub ? deep(b, false) * b.ts * hubShare(a.id, b.id) : 0)) * MIL / 52); return v; };
LN.CROWD = [0.15, 0.03]; const crowd = (a, b, nm) => { const near = Math.max(0, 1 - nm / 4500); return near ? clamp(1 - near * (LN.CROWD[1] + LN.CROWD[0] * Math.log2(Math.max(200, (usual(a, b) + usual(b, a)) / 2) / 6000)), 0.6, 1.3) : 1; };
// full containers a week from port a to port b today, TEU: the trade between them, and boxes of other lines that a feeder brings to or fetches from a hub
LN.flow = (G, a, b) => {
  const c = fresh(G), k = a + b; let v = c.f.get(k); if (v !== undefined) return v;
  const A = LN.P[a], B = LN.P[b]; if (!A || !B || a === b) return 0;
  if (c.v == null) c.v = LN.volIdx(G);
  const own = LN.FLOW[A.blk][B.blk] * part(A, B), seed = SG.Routes.seed(G), w = Math.floor(G.day / 7);
  let ts = 0; if (A.ts && B.hub) ts += deep(A, true) * A.ts * hubShare(b, a); if (B.ts && A.hub) ts += deep(B, false) * B.ts * hubShare(a, b);
  v = (own * season(seaKey(A.blk, B.blk), G.day) + ts) * MIL / 52 * c.v * Math.exp(0.07 * SG.Routes.drift(seed, 'lnf' + A.blk + B.blk, w, 0.985)) * M.laneW(G, [a, b, 1, 'containers']);
  c.f.set(k, v); return v;
};
// what a port sends out and takes in a week
LN.port = (G, p) => { let ex = 0, im = 0, bo = null, bi = null, xo = 0, xi = 0; for (const q of LN.PORTS) if (q !== p) { const o = LN.flow(G, p, q), i = LN.flow(G, q, p); ex += o; im += i; if (o > xo) { xo = o; bo = q; } if (i > xi) { xi = i; bi = q; } } return { ex, im, to: bo, from: bi }; };

// ---------- freight ----------
// the usual ship of a trade
const EASTWEST = (a, b) => (a === 'NEA' || a === 'SEA') && (b === 'EUN' || b === 'MED');
const refCls = (A, B, nm, y) => {
  if (nm < 1500) return 'FEED'; if (nm < 3500) return 'PMAX'; const f = LN.FLOW[A.blk][B.blk] + LN.FLOW[B.blk][A.blk];
  if (EASTWEST(A.blk, B.blk) || EASTWEST(B.blk, A.blk)) return y >= 2014 ? 'ULCV' : y >= 2004 ? 'NPMX' : 'PMAX';
  return f > 2.5 && y >= 2005 ? 'NPMX' : 'PMAX';
};
const RP = LN.RP = { ULCV: [12, 5.5], NPMX: [5, 3], PMAX: [4.6, 3], FEED: [2.8, 2.1] }; // days in port and calls, each way
LN.MG = 1.17; LN.LF = 0.88; LN.EQ = 1.1; LN.DOC = 22; LN.COMM = 0.04; // usual load in the strong direction; container costs $ a day; paperwork $ and commission per box
LN.DUES = 0.5; // a liner call pays half the harbour dues of a tramp ship
// freight to a small port covers the feeder ship and the extra handling at a hub, the more so the more of its cargo comes that way
LN.VIA = 320; const viaHub = p => LN.VIA * Math.min(1, 1.5 * p.ts);
// how hard the lines compete on the large trades
const EDGE = LN.EDGE = { NEANAW: 0.92, SEANAW: 0.95, NEASEA: 0.94, EUNNAE: 1.12, MEDNAE: 1.12, NEALAE: 1.08, SEALAE: 1.08, EUNLAE: 1.06 }, edge = (a, b) => EDGE[a + b] || EDGE[b + a] || 1;
// what the ships of the other lines cost: z is the 1-year rate against its long-run level. Freight swings a little more than hire
const mkt = z => Math.max(0.3, z + 0.15 * (z - 1));
// how busy cranes and depots make handling and containers dearer in a boom
const boom = z => 1 + 0.12 * Math.max(0, z - 1.2);
LN.z = G => { const q = G.mk.cur.NPMX; return q.tc1 / q.lr; };
// the freight per TEU from a to b in the world W (today's game or a past month), given the 1-year rate of a class against its long-run level.
// net: what is left for the voyage after handling, containers and paperwork
LN.rateAt = (W, a, b, zOf, dev) => {
  const A = LN.P[a], B = LN.P[b], y = SG.yearOf(W.day), nm0 = (SG.route(a, b, { suez: true, panama: true }) || { nm: 5000 }).nm, id = refCls(A, B, nm0, y), c = SG.CLASS[id], q = W.mk.cur, ix = q.opexIdx, v = c.speed * 0.8;
  const p = E.passage(W, c, a, b, true, E.defaultAvoid(W), 0.7).rt, tcn = c.lrBase * K, fuel = 433 * (0.25 + 0.75 * q.comp / ix / 433), [pd, calls] = RP[id];
  let sea = p.nm * 1.12 / (24 * v) * 1.04, toll = 0; for (const t of p.tags) if (t === 'suez' || t === 'panama') { sea += 1.3; toll += E.canalToll(W, c, t, true) / ix / c.cap; }
  const burn = c.cons * Math.pow(0.8, 3), ets = E.etsShare(W, a, b) * burn * 3.114 * q.eua / ix;
  const z = zOf(id), hire = tcn * mkt(z), slot = 2 * (sea * (hire + burn * fuel + ets) + pd * hire + calls * c.port * LN.DUES) / c.cap + 2 * toll;
  const f = LN.FLOW[A.blk][B.blk], g = LN.FLOW[B.blk][A.blk], head = Math.max(f, g), imb = Math.min(f, g) / head, B0 = 0.15 + 0.85 * imb;
  const ground = (A.h + B.h) * boom(z) + LN.EQ * (sea + 24) + LN.DOC + (viaHub(A) + viaHub(B)) * clamp((nm0 - 2500) / 3500, 0, 1) + (1 - imb) * (f >= g ? 1 : 0) * 95;
  const thin = 1 + 0.25 * Math.max(0, 1 - (f + g) / 2.5); // small trades have few ships to choose from
  const net = slot * LN.MG * edge(A.blk, B.blk) * thin * crowd(A, B, nm0) / (LN.LF * (1 + imb * B0)) * (f >= g ? 1 : B0) * (dev || 1);
  return { r: (net + ground) * ix / (1 - LN.COMM), net: net * ix, nm: p.nm, t: sea + 3, ref: id, tags: p.tags };
};
const zNow = G => id => { const q = G.mk.cur[id]; return q.tc1 / q.lr; };
// today's market freight, $ per TEU
LN.rate = (G, a, b) => {
  const c = fresh(G), k = a + b; let v = c.r.get(k); if (v) return v;
  const w = Math.floor(G.day / 7), f = G.day / 7 - w, s = SG.Routes.seed(G), key = 'lnr' + LN.P[a].blk + LN.P[b].blk, dr = 0.08 * (SG.Routes.drift(s, key, w, 0.93) * (1 - f) + SG.Routes.drift(s, key, w + 1, 0.93) * f), sk = seaKey(LN.P[a].blk, LN.P[b].blk);
  v = LN.rateAt(G, a, b, zNow(G), Math.pow(SG.Routes.dev(G, 'NPMX', a, b), 1.4) * Math.exp(dr) * Math.pow(season(sk, G.day), 0.8)); c.r.set(k, v); return v;
};
// what the freight is expected to average over the next months: charter market back towards normal, no passing swings
LN.expRate = (G, a, b, months = 12) => LN.rateAt(G, a, b, id => { let s = 0; for (let k = 0; k < months; k++) s += M.expect(G, id, k + 0.5); return s / months / G.mk.cur[id].lr; }, 1).r;
// the same in a past month m, for the charts; W is the world as it was then
LN.rateM = (G, W, a, b, m) => { const d = W.day, w = Math.floor(d / 7), A = LN.P[a].blk, B = LN.P[b].blk, z = id => { let v; try { v = M.c(G, id, 'tc1', m); } catch (e) { v = null; } return v ? v / M.lr(G, id, m) : z('NPMX'); }; return LN.rateAt(W, a, b, z, Math.pow(SG.Routes.dev(G, 'NPMX', a, b, d), 1.4) * Math.exp(0.08 * SG.Routes.drift(SG.Routes.seed(G), 'lnr' + A + B, w, 0.93)) * Math.pow(season(seaKey(A, B), d), 0.8)).r; };
LN.normRate = (G, a, b) => LN.rateAt(G, a, b, () => 1, 1);
// full ships in the trade today: the share of their space that the other lines fill in the strong direction
LN.lfm = (G, id = 'NPMX') => clamp(0.86 + 1.2 * (M.uOf(G, id, G.mk.cur.m) - 0.88), 0.7, 0.98);

// ---------- state ----------
LN.get = G => G.ln || (G.ln = { rng: (((G.seed || 7) * 48271) ^ 0x5bd1e995) >>> 0, nid: 1, lines: [], con: [], off: [], ts: {}, pit: {}, log: [], old: [] });
LN.on = G => !!(G.ln && G.ln.lines.length);
const rr = G => SG.rand(LN.get(G)), rrn = G => SG.randn(LN.get(G)), pickN = (G, a) => a[Math.floor(rr(G) * a.length)];
LN.line = (G, id) => (G.ln ? G.ln.lines : []).find(l => l.id === id) || null;
LN.of = (G, s) => s.emp && s.emp.type === 'line' ? LN.line(G, s.emp.line) : null;
LN.ships = (G, L) => G.ships.filter(s => s.emp && s.emp.type === 'line' && s.emp.line === L.id);
// ships that will sail the next rotations
LN.active = (G, L) => LN.ships(G, L).filter(s => !s.emp.leave && s.st !== 'sold' && s.st !== 'scrapping');
LN.boxShip = s => SG.CLASS[s.cls].seg === 'box';

// ---------- timetable ----------
LN.CRANE = [42, 58, 100, 155]; const crane = c => LN.CRANE[c.cap < 3000 ? 0 : c.cap < 6000 ? 1 : c.cap < 12000 ? 2 : 3]; // moves an hour the length of the ship allows
const PER = 1.6; // TEU per move
LN.callDays = (port, c, teu) => (7 + teu / PER / Math.min(LN.P[port].mph, crane(c))) / 24;
// the legs of a rotation for a class of ship
LN.legs = (G, P, c) => P.map((a, i) => {
  const b = P[(i + 1) % P.length], p = E.passage(G, c, a, b, true, E.defaultAvoid(G), 0.7); let can = 0; for (const t of p.rt.tags) if (t === 'suez' || t === 'panama') can += 1 + (t === 'panama' && E.risk(G, 'panamaDry') ? 4 : 0.3);
  return { a, b, nm: p.rt.nm, tags: p.rt.tags, rt: p.rt, can, ok: p.ok };
});
LN.vmin = c => Math.max(10, c.speed * 0.6); LN.vmax = c => c.speed + 1;
// Speed follows from the number of ships: a rotation of T days with a departure every f days needs T / f ships.
// ex: containers moved at each call. Returns speed, days, the real interval between departures and planned arrival of every call after leaving the first port
LN.sched = (G, d, legs, ex) => {
  const c = SG.CLASS[d.cls], n = Math.max(1, d.n), P = d.ports, port = P.map((p, i) => LN.callDays(p, c, ex[i]) + 0.2 + Math.min(4, 0.6 * M.wait(G, p))), nm = sum(legs.map(l => l.nm)) * 1.04, can = sum(legs.map(l => l.can));
  const vmax = LN.vmax(c), vmin = LN.vmin(c), slack = 0.03 * nm / (24 * c.speed * 0.8) + 0.12 * P.length, fix = sum(port) + can + slack, int = Math.max(d.freq, (nm / (24 * vmax) + fix) / n), T = int * n, v = clamp(nm / (24 * Math.max(0.1, T - fix)), vmin, vmax), idle = Math.max(0, T - fix - nm / (24 * v));
  const sea = legs.map(l => l.nm * 1.04 / (24 * v) + l.can + slack / legs.length), arr = [0]; let t = 0; for (let i = 0; i < P.length; i++) { t += sea[i]; arr.push(t); t += i + 1 < P.length ? port[i + 1] : 0; }
  const want = x => Math.ceil((nm / (24 * c.speed * x) + fix) / d.freq - 0.05);
  return { v, int, T, nm, port, sea, arr, idle, fix, vmin, vmax, need: Math.max(1, Math.ceil((nm / (24 * vmax) + fix) / d.freq - 1e-6)), rec: Math.max(1, want(0.8)), most: Math.max(1, Math.floor((nm / (24 * vmin) + fix) / d.freq + 1e-6)) };
};

// ---------- who gets the cargo ----------
const FQ = i => i <= 7.5 ? 1 : Math.pow(7.2 / i, 0.5);
const ramp = d => d == null ? 1 : 0.5 + 0.5 * clamp(d / 180, 0, 1); // shippers need about half a year to get used to a new service
const hand = (G, p) => LN.P[p].h * E.idx(G) * M.portMult(G, p) * boom(LN.z(G));
LN.hand = hand;
LN.eqDay = G => LN.EQ * E.idx(G) * boom(LN.z(G));
// how attractive the line is to a shipper, apart from price and transit time: 1 is the average carrier
LN.name = (G, a, b) => { const br = (SG.BR.brand(G, LN.reg(a)) + SG.BR.brand(G, LN.reg(b))) / 2; return clamp(0.8 + br / 250, 0.8, 1.2); };
LN.quality = (G, d) => ({ freq: FQ(d.int || d.freq), rel: 1 + 0.4 * ((d.rel ?? 0.75) - 0.65), sat: 0.9 + 0.2 * (d.sat ?? 50) / 100 });
// space the company's other lines already offer between two ports, and in part between their neighbours in the same two regions
const plans = new WeakMap(), pc = G => { const o = LN.get(G); let p = plans.get(o); if (!p) plans.set(o, p = {}); return p; };
const ownX = (G, a, b, id) => { let x = 0; const p = pc(G); for (const L of G.ln ? G.ln.lines : []) if (L.id !== id && p[L.id]) { const xs = p[L.id].plan.xs; for (const k in xs) x += k === a + b ? xs[k] : near(k, a, b) ? 0.25 * xs[k] : 0; } return x; };
const near = (k, a, b) => LN.P[k.slice(0, 3)].blk === LN.P[a].blk && LN.P[k.slice(3)].blk === LN.P[b].blk && (k.slice(0, 3) === a || k.slice(3) === b);
// lines of the other kind that meet this one: a feeder line and a main line sharing a port
LN.meets = (G, d) => !G.ln ? [] : G.ln.lines.filter(L => L.id !== d.id && L.kind !== d.kind && !L.closing && LN.active(G, L).length && L.ports.some(p => d.ports.includes(p)));
// first calls ahead of call i at each other port: [port, steps]
const ahead = (P, i) => { const o = [], seen = new Set([P[i]]); for (let k = 1; k < P.length; k++) { const p = P[(i + k) % P.length]; if (p === P[i]) break; if (!seen.has(p)) { seen.add(p); o.push([p, k]); } } return o; };
LN.ahead = ahead;
// transit days of a line from port a to port b, the quickest sailing
const hop = (sc, P, a, b) => { let best = null; P.forEach((p, i) => { if (p !== a) return; const x = ahead(P, i).find(q => q[0] === b); if (!x) return; let t = 0; for (let k = 0; k < x[1]; k++) { t += sc.sea[(i + k) % P.length]; if (k + 1 < x[1]) t += sc.port[(i + k + 1) % P.length]; } if (!best || t < best.t) best = { t, i, k: x[1] }; }); return best; };
const transit = LN.transit = (sc, P, a, b) => { const h = hop(sc, P, a, b); return h && h.t; };

// The line in steady state at today's market: bookings, loads on every leg, money a week.
// d: { kind, ports, freq, price, spot, n, cls, id, since (first departures by port), rel, sat }. norm: in a normal market instead of today's
LN.plan = (G, d, norm, extra) => {
  const c = SG.CLASS[d.cls], P = d.ports, N = P.length, legs = LN.legs(G, P, c), meets = LN.meets(G, d).concat(extra || []), ix = E.idx(G), z = norm ? 1 : LN.z(G), con = (G.ln && d.id ? G.ln.con : []).filter(k => k.ln === d.id && !k.one && G.day >= k.d0 - 7 && G.day < k.d1);
  const R = norm ? (a, b) => LN.normRate(G, a, b) : (a, b) => LN.rate(G, a, b), H = p => LN.P[p].h * ix * M.portMult(G, p) * boom(z), thr = (a, b) => R(a, b).net * 1.05, eq = LN.EQ * ix * boom(z);
  let ex = P.map(() => c.cap * 1.8 / Math.max(2, N) * 1.2), sc, pairs, X, free, xs, gain = null;
  for (let it = 0; it < 2; it++) {
    sc = LN.sched(G, d, legs, ex); X = c.cap * 7 / sc.int; pairs = []; const q0 = LN.quality(G, Object.assign({}, d, { int: sc.int }));
    const add = (i, k, a, b, o) => { // cargo loaded at call i and landed k calls later; a and b are where it comes from and goes to
      const A = LN.P[a], B = LN.P[b], r = R(a, b); let nm = 0, t = 0; for (let s = 0; s < k; s++) { nm += legs[(i + s) % N].nm; t += sc.sea[(i + s) % N]; if (s + 1 < k) t += sc.port[(i + s + 1) % N]; }
      nm += o.nm || 0; t += o.t || 0; if (nm > Math.max(r.nm * 2.2, r.nm + 1500) || t > r.t * 2.4 + 6) return;
      const F = LN.flow(G, a, b), Fb = LN.flow(G, b, a); if (F < 2) return;
      const sig = LN.FLOW[A.blk][B.blk], sib = LN.FLOW[B.blk][A.blk], imb = Math.min(1, sib / sig), rate = r.r * (1 + (d.price || 0));
      const cost = H(a) + H(b) + (o.hub ? 2 * TS * H(o.hub) : 0) + eq * (t + 22) + LN.DOC * ix + (o.slot || 0), em = (1 - imb) * 95 * ix, el = clamp(LN.EL * r.r / Math.max(1, r.r * (1 - LN.COMM) - cost - em), 3.4, 6.5); // shippers compare freight most closely where little is left above the costs
      const nq = q0.freq * q0.rel * q0.sat * LN.name(G, a, b) * clamp(Math.pow(r.t / Math.max(t, 1), 0.7), 0.45, 1.15) * Math.pow(1 + (d.price || 0), -el) * Math.min(ramp(d.since ? (d.since[P[i]] != null ? G.day - d.since[P[i]] : 0) : null), ramp(d.since ? (d.since[P[(i + k) % N]] != null ? G.day - d.since[P[(i + k) % N]] : 0) : null)) * (o.hub ? 0.92 : 1);
      pairs.push({ i, k, a, b, on: P[i], off: P[(i + k) % N], hub: o.hub || null, ot: o.ot || null, fh: o.fh || null, F, Fm: Math.max(F, Fb), Q: nq, t, rate, net: r.net, mk: r.r, cost, em, val: rate * (1 - LN.COMM) - cost - em, nm, q: 0 });
    };
    for (let i = 0; i < N; i++) for (const [b, k] of ahead(P, i)) {
      add(i, k, P[i], b, {});
      if (d.kind === 'main') for (const L of meets) {
        const f = L.sc ? L : LN.planOf(G, L), dw = Math.min(10, f.sc.int / 2) + 1.5;
        // beyond the hub by feeder, and from a feeder port through the hub
        if (L.ports.includes(b)) for (const x of new Set(L.ports)) if (!P.includes(x)) { const tt = hop(f.sc, L.ports, b, x); if (tt) add(i, k, P[i], x, { hub: b, t: dw + tt.t, nm: 0, slot: thr(b, x), ot: L.id, fh: tt }); }
        if (L.ports.includes(P[i])) for (const x of new Set(L.ports)) if (!P.includes(x)) { const tt = hop(f.sc, L.ports, x, P[i]); if (tt) add(i, k, x, b, { hub: P[i], t: dw + tt.t, nm: 0, slot: thr(x, P[i]), ot: L.id, fh: tt }); }
      }
    }
    // the space of the ship is spread over the pairs by how much cargo they have and how well it pays
    const top = Math.max(1, ...pairs.map(p => p.val)), load = new Array(N).fill(0), via = new Array(N).fill(0); for (const p of pairs) { p.w = p.F * clamp(p.val / top, 0.04, 1); for (let s = 0; s < p.k; s++) (p.hub ? via : load)[(p.i + s) % N] += p.w; }
    xs = {}; for (const p of pairs) { let m = 0, w = 0; for (let s = 0; s < p.k; s++) { const j = (p.i + s) % N; m += legs[j].nm * (load[j] + (p.hub ? via[j] : 0)); w += legs[j].nm; } p.x = X * p.w * w / m; xs[p.a + p.b] = (xs[p.a + p.b] || 0) + p.x; } // cargo by feeder comes on top
    for (const p of pairs) {
      const share = 0.65, lf = norm ? 0.86 : LN.lfm(G, R(p.a, p.b).ref), S = share * p.Fm / lf + ownX(G, p.a, p.b, d.id), x = p.x;
      const sh = p.Q * x / (p.Q * x + Math.max(0.3 * S, S - 0.5 * x)); p.D = share * p.F * sh; p.sh = sh; const cut = LN.CUT * sh * p.net; p.rate -= cut; p.val -= cut * (1 - LN.COMM); // whoever wants a large part of a trade has to be cheaper
    }
    // boxes from the own main lines first, then contracts, then the best-paying bookings as far as there is room on every leg
    free = new Array(N).fill(X); const fr = {}; if (d.kind === 'main') for (const L of meets) fr[L.id] = new Array(L.ports.length).fill(L.X || LN.planOf(G, L).X); // what goes on by feeder also needs room there
    const room = p => { let m = Infinity; for (let s = 0; s < p.k; s++) m = Math.min(m, free[(p.i + s) % N]); if (p.fh) { const f = fr[p.ot]; for (let s = 0; s < p.fh.k; s++) m = Math.min(m, f[(p.fh.i + s) % f.length]); } return m; };
    const take = (p, q) => { for (let s = 0; s < p.k; s++) free[(p.i + s) % N] -= q; if (p.fh) { const f = fr[p.ot]; for (let s = 0; s < p.fh.k; s++) f[(p.fh.i + s) % f.length] -= q; } };
    // a feeder line also carries what the main lines hand over at the hub
    if (d.kind === 'feeder') for (const L of meets) {
      // (for a line that is only planned: what the main line would hand over to it)
      const f = d.id ? (pc(G)[L.id] ? pc(G)[L.id].plan : null) : it ? LN.plan(G, desc(G, L), norm, { id: 'new', kind: 'feeder', ports: P, sc, X }) : null; if (!f) continue;
      if (!d.id) (gain = gain || []).push({ L, net: f.net - LN.plan(G, desc(G, L), norm).net });
      for (const p of f.pairs) { if (!p.hub || p.ot !== (d.id || 'new') || !P.includes(p.hub)) continue; const to = P.includes(p.b) && !L.ports.includes(p.b), x = to ? p.b : p.a, a = to ? p.hub : x, b = to ? x : p.hub, tot = p.q + (p.cq || 0); if (!P.includes(x) || !tot) continue;
        const own = pairs.filter(q => q.a === a && q.b === b).sort((u, v) => u.t - v.t)[0]; if (!own) continue; const q = Math.min(tot, Math.max(0, room(own))); own.tq = (own.tq || 0) + q; own.trev = (own.trev || 0) + q * LN.thr(G, a, b, norm); take(own, q); }
    }
    for (const k of con) { const p = pairs.filter(x => x.a === k.a && x.b === k.b).sort((x, y) => x.t - y.t)[0]; if (!p) continue; const q = Math.min(k.wk * wkf(G, k), Math.max(0, room(p))); p.cq = (p.cq || 0) + q; p.crev = (p.crev || 0) + q * k.rate; take(p, q); }
    const lim = (d.spot ?? 1) * X, used = new Array(N).fill(0);
    for (const p of pairs.slice().sort((x, y) => y.val - x.val)) { if (p.val <= 0) continue; let m = room(p); for (let s = 0; s < p.k; s++) m = Math.min(m, lim - used[(p.i + s) % N]); const q = clamp(Math.max(0.15 * p.D, p.D - (p.cq || 0)), 0, Math.max(0, m)); p.q = q; take(p, q); for (let s = 0; s < p.k; s++) used[(p.i + s) % N] += q; }
    ex = P.map((p, i) => sum(pairs.map(x => ((x.i === i ? 1 : 0) + ((x.i + x.k) % N === i ? 1 : 0)) * (x.q + (x.cq || 0) + (x.tq || 0)))) * sc.int / 7);
  }
  // money a week
  const wk = 7 / sc.int, o = { sc, legs, pairs, X, xs, gain, util: free.map(f => 1 - f / X), rev: 0, crev: 0, xrev: 0, hand: 0, comm: 0, teu: 0, cteu: 0, tteu: 0 };
  const inn = {}, out = {};
  for (const p of pairs) {
    const q = p.q + (p.cq || 0), t = p.tq || 0; o.teu += q; o.cteu += p.cq || 0; o.tteu += t; const rv = p.q * p.rate + (p.crev || 0); o.rev += rv; o.crev += p.crev || 0; o.xrev += p.trev || 0; o.comm += rv * LN.COMM + q * LN.DOC * ix;
    const l = (x, w) => H(x) * (w && p.hub === x ? TS : 1); o.hand += q * (l(p.on, 1) + l(p.off, 1) + eq * (p.t + 22)) + t * (H(p.on) * (LN.P[p.on].hub ? TS : 1) + H(p.off) * (LN.P[p.off].hub ? TS : 1));
    if (p.hub) { const fe = LN.thr(G, p.hub === p.off ? p.hub : p.a, p.hub === p.off ? p.b : p.hub, norm) * q; o.xrev -= fe; } // the feeder line's part of the through freight
    out[p.on] = (out[p.on] || 0) + q + t; inn[p.off] = (inn[p.off] || 0) + q + t;
  }
  o.empty = sum(P.filter((p, i) => P.indexOf(p) === i).map(p => Math.max(0, (inn[p] || 0) - (out[p] || 0)))); o.hand += o.empty * EMP * ix * boom(z); o.ex = ex;
  const sh0 = d.ship || { cls: d.cls, eco: E.year(G) >= 2015, cond: 90, own: 'x' }, q = G.mk.cur, burn = v => c.cons * Math.pow(v / c.speed, 3) * (d.ff || 1.03), fp = d.fp || q.comp; void sh0;
  const seaD = sc.nm / (24 * sc.v); o.fuelT = (burn(sc.v) * seaD + c.cons * 0.12 * (sum(sc.port) + sc.idle)) * wk; o.fuel = o.fuelT * fp;
  o.ports = sum(P.map(p => c.port * (SG.PORT_COST[SG.PORTS[p].region] || 1) * M.portMult(G, p))) * ix * LN.DUES * wk;
  o.canal = sum(legs.map(l => sum(l.tags.filter(t => t === 'suez' || t === 'panama').map(t => E.canalToll(G, c, t, true))))) * wk;
  o.ets = sum(legs.map(l => E.etsShare(G, l.a, l.b) * burn(sc.v) * l.nm / (24 * sc.v) * 3.114 * q.eua)) * wk;
  o.adm = LN.admin(G, d) / 52; o.cost = o.hand + o.comm + o.fuel + o.ports + o.canal + o.ets + o.adm; o.net = o.rev + o.xrev - o.cost; o.days = sc.int * d.n * wk; o.tce = o.net / (7 * d.n);
  o.lf = sum(legs.map((l, i) => l.nm * o.util[i])) / sum(legs.map(l => l.nm)); o.peak = Math.max(...o.util);
  return o;
};
LN.EL = 1.8;
LN.CUT = 0.4;
const TS = 0.75; // a box that changes ships at a hub is lifted at a discount
const EMP = 105; // bringing an empty container back, $ (2020 money): two lifts and storage; the space on the way back is free
LN.EMP = EMP;
// a feeder's part of the through freight
LN.thr = (G, a, b, norm) => { const H = p => LN.P[p].h * (LN.P[p].hub ? TS : 1) * E.idx(G) * M.portMult(G, p) * boom(norm ? 1 : LN.z(G)); return (norm ? LN.normRate(G, a, b) : LN.rate(G, a, b)).net * 1.05 + H(a) + H(b); };
// offices and people of a line, $ a year
LN.admin = (G, d) => ((d.kind === 'feeder' ? 260 : 650) + (d.kind === 'feeder' ? 55 : 130) * new Set(d.ports).size) * K * E.idx(G);

// the plan of a line of the company, renewed every few days
const desc = (G, L) => {
  const a = LN.active(G, L), all = a.length ? a : LN.ships(G, L), cl = {}; for (const s of all) cl[s.cls] = (cl[s.cls] || 0) + 1; const cls = Object.keys(cl).sort((x, y) => cl[y] - cl[x])[0] || L.cls;
  const own = all.filter(s => s.cls === cls), ff = own.length ? sum(own.map(s => E.fuelFactor(G, s))) / own.length : 1.03, fp = own.length ? sum(own.map(s => E.fuelPrice(G, s))) / own.length : null;
  return { kind: L.kind, ports: L.ports, freq: L.freq, price: L.price, spot: L.spot, n: Math.max(1, a.length), cls, id: L.id, since: L.since, rel: L.rel, sat: SG.BR.v(G, 'line:' + L.id), ff, fp };
};
LN.desc = desc;
let deepP = 0;
LN.planOf = (G, L) => {
  const p = pc(G), d = desc(G, L), sig = [L.ports.join(), L.freq, L.price, L.spot, d.n, d.cls, G.ln.con.length, LN.meets(G, d).map(x => x.id + x.ports.join()).join()].join('/'), c = p[L.id];
  if (c && c.sig === sig && G.day - c.d < 5 && G.day >= c.d) return c.plan;
  if (deepP > 1 && c) return c.plan; // lines that feed each other are worked out one after the other
  deepP++; try { const plan = LN.plan(G, d); p[L.id] = { sig, d: G.day, plan }; return plan; } finally { deepP--; }
};
LN.dirty = G => { plans.delete(LN.get(G)); };
// ship types the brokers keep looking for: those of your lines and those you asked for
LN.wanted = G => { if (!G.ln) return []; const w = new Set(G.ln.lines.filter(l => !l.closing).map(l => l.cls)); for (const k in G.ln.want || {}) if (G.ln.want[k] > G.day) w.add(k); return [...w]; };
LN.seek = (G, cls) => { const l = LN.get(G); (l.want = l.want || {})[cls] = G.day + 90; for (let i = G.cin.filter(o => o.cls === cls).length; i < 2; i++) G.cin.push(E.mkCin(G, cls)); };

// ---------- help with the planning ----------
// the number of ships that keeps the timetable at an economical speed
LN.autoN = (G, d) => { const c = SG.CLASS[d.cls], N = d.ports.length; return LN.sched(G, Object.assign({}, d, { n: 1 }), LN.legs(G, d.ports, c), d.ports.map(() => c.cap * 2.16 / Math.max(2, N))).rec; };
const evalP = (G, d, P, n) => { const x = Object.assign({}, d, { ports: P }); if (LN.check(G, x)) return null; x.n = n || LN.autoN(G, x); const o = LN.plan(G, x); return { P, n: x.n, tce: o.tce, plan: o }; };
LN.evalP = evalP;
const nmOf = (a, b) => { const r = SG.route(a, b, { suez: true, panama: true }); return r ? r.nm : 9e4; };
// the best place for another call at port p, or null when it cannot be served
LN.tryPort = (G, d, p, n) => {
  const P = d.ports, c = SG.CLASS[d.cls]; if (LN.P[p].max < c.cap || P.length >= LN.MAXP) return null; if (!P.length) return { P: [p], tce: null };
  const at = []; for (let i = d.kind === 'feeder' ? 1 : 0; i <= P.length; i++) { const a = P[(i - 1 + P.length) % P.length], b = P[i % P.length]; if (a === p || b === p) continue; at.push([nmOf(a, p) + nmOf(p, b) - (a === b ? 0 : nmOf(a, b)), i]); }
  let best = null; for (const [, i] of at.sort((x, y) => x[0] - y[0]).slice(0, P.length < 2 ? 1 : 2)) { const Q = P.slice(); Q.splice(i, 0, p); const r = evalP(G, d, Q, n); if (r && (!best || r.tce > best.tce)) best = r; } return best;
};
// tries other orders of the same calls; a feeder line keeps its hub in front
LN.bestOrder = (G, d, n) => {
  let b = evalP(G, d, d.ports, n), k0 = d.kind === 'feeder' ? 1 : 0; const N = d.ports.length;
  for (let go = 0; go < 3; go++) { let up = false; for (let i = k0; i < N; i++) for (let j = k0; j < N; j++) { if (i === j) continue; const Q = (b ? b.P : d.ports).slice(), [p] = Q.splice(i, 1); Q.splice(j, 0, p); const r = evalP(G, d, Q, n); if (r && (!b || r.tce > b.tce + 1)) { b = r; up = true; } } if (!up) break; }
  return b;
};
// what would make the line earn more, best first: [gain in $ per ship and day, text, change]
LN.tips = (G, d, o) => {
  const t = [], c = SG.CLASS[d.cls], P = d.ports, hire = G.mk.cur[d.cls].tc1 * K, f = v => '$' + Math.round(v).toLocaleString('en-US'), prof = (x, n) => (x.tce - hire) * n, base = prof(o, d.n), try1 = (ch, txt) => { const x = Object.assign({}, d, ch); if (LN.check(G, x)) return; const q = LN.plan(G, x), g = (prof(q, x.n) - base) / d.n; if (g > Math.max(300, 0.02 * hire)) t.push([g, txt(q, g), ch]); };
  if (d.n < o.sc.need) { const q = LN.plan(G, Object.assign({}, d, { n: o.sc.need })), g = (prof(q, o.sc.need) - base) / o.sc.need, s = `${d.n} ship${d.n > 1 ? 's' : ''} can offer a departure only every ${o.sc.int.toFixed(1)} days instead of every ${d.freq}.`; if (g > 0) t.push([1e5, `${s} With ${o.sc.need} the line would earn ${f(g)} a day more per ship.`, { n: o.sc.need }]); }
  else try1({ n: d.n + 1 }, (q, g) => `One more ship lets the line sail at ${q.sc.v.toFixed(1)} instead of ${o.sc.v.toFixed(1)} knots and is worth ${f(g)} a day per ship after her own cost.`);
  if (d.n > 1 && d.n - 1 >= o.sc.need) try1({ n: d.n - 1 }, (q, g) => `One ship less would do: the others sail at ${q.sc.v.toFixed(1)} knots and each earns ${f(g)} a day more.`);
  if (new Set(P).size > 2) P.forEach((p, i) => { if (d.kind === 'feeder' && !i) return; const Q = P.filter((_, j) => j !== i); if (Q[(i - 1 + Q.length) % Q.length] === Q[i % Q.length]) return; try1({ ports: Q }, (q, g) => `Without the call at ${LN.P[p].name} each ship would earn ${f(g)} a day more.`); });
  try1({ price: (d.price || 0) + 0.05 }, (q, g) => `Freight 5% higher would pay ${f(g)} a day more per ship, with ${Math.round((1 - q.teu / o.teu) * 100)}% less cargo.`);
  try1({ price: (d.price || 0) - 0.05 }, (q, g) => `Freight 5% lower would bring ${Math.round((q.teu / o.teu - 1) * 100)}% more cargo and ${f(g)} a day more per ship.`);
  return t.sort((a, b) => b[0] - a[0]).slice(0, 4);
};
// the load on the busiest leg at which the line earns just the hire of its ships
LN.even = (o, hire, n) => { const c = o.rev + o.xrev - o.hand - o.comm; return c > 0 ? o.peak * (o.cost - o.hand - o.comm + hire * n * 7) / c : null; };
// largest ports of each region, for the trades overview
LN.main = b => LN.PORTS.filter(p => LN.P[p].blk === b).sort((x, y) => LN.P[y].ex + LN.P[y].im - LN.P[x].ex - LN.P[x].im)[0];
// ports worth feeding from a hub: their deep-sea boxes that change ships there
LN.spokes = (G, h) => LN.PORTS.filter(p => p !== h && LN.P[p].ts > 0.05 && hubShare(h, p) > 0.05).map(p => ({ p, nm: nmOf(h, p), out: LN.flow(G, h, p), back: LN.flow(G, p, h) })).filter(x => x.nm < 3000).sort((a, b) => b.out + b.back - a.out - a.back);

// ---------- founding and changing a line ----------
LN.MAXP = 14;
// why a rotation cannot be sailed, or null
LN.check = (G, d) => {
  const c = SG.CLASS[d.cls], P = d.ports; if (new Set(P).size < 2) return 'Choose at least two ports';
  if (P.length > LN.MAXP) return `At most ${LN.MAXP} calls`;
  for (let i = 0; i < P.length; i++) if (P[i] === P[(i + 1) % P.length]) return `${LN.P[P[i]].name} follows itself`;
  for (const p of P) if (LN.P[p].max < c.cap) return `${LN.P[p].name} takes ships up to ${LN.P[p].max.toLocaleString('en-US')} TEU`;
  const bad = LN.legs(G, P, c).find(l => !l.ok); if (bad) return `She cannot pass between ${LN.P[bad.a].name} and ${LN.P[bad.b].name}`;
  return null;
};
LN.autoName = (G, d) => { const b = [...new Set(d.ports.map(p => LN.P[p].blk))], S = { NEA: 'East Asia', SEA: 'South-East Asia', IND: 'India', MEG: 'Middle East', EUN: 'North Europe', MED: 'Mediterranean', AFW: 'West Africa', AFE: 'Africa', NAE: 'US East Coast', NAW: 'US West Coast', LAE: 'Brazil', LAC: 'Caribbean', LAW: 'Andes', OCE: 'Oceania' };
  const w = b.map(x => [x, sum(d.ports.filter(p => LN.P[p].blk === x).map(p => LN.P[p].ex + LN.P[p].im))]).sort((x, y) => y[1] - x[1]).map(x => x[0]); let n = d.kind === 'feeder' ? `${LN.P[d.ports[0]].name} Feeder` : w.length > 1 ? `${S[w[0]]} – ${S[w[w[0] === 'SEA' && w[1] === 'NEA' ? Math.min(2, w.length - 1) : 1]]}` : `${S[w[0]]} Express`;
  const used = new Set(LN.get(G).lines.map(l => l.name)); if (used.has(n)) { let i = 2; while (used.has(n + ' ' + i)) i++; n += ' ' + i; } return n; };
LN.setup = (G, d) => ((d.kind === 'feeder' ? 40 : 120) + (d.kind === 'feeder' ? 15 : 40) * new Set(d.ports).size) * K * E.idx(G);
LN.create = (G, d) => {
  const ln = LN.get(G), L = { id: 'L' + ln.nid++, name: (d.name || LN.autoName(G, d)).slice(0, 40), kind: d.kind, ports: d.ports.slice(), freq: d.freq, cls: d.cls, price: d.price || 0, spot: d.spot ?? 1, d0: G.day, since: {}, last: {}, next: null, rel: 0.75, eb: {}, cur: {}, hist: [], tot: {} };
  E.book(G, 'ga', -LN.setup(G, d)); ln.lines.push(L);
  E.news(G, `${L.name} announced`, `${L.kind === 'feeder' ? 'Feeder line' : 'Liner service'} ${L.ports.map(p => LN.P[p].name).join(', ')}, a departure every ${L.freq === 7 ? 'week' : L.freq + ' days'}.`, 'co');
  LN.dirty(G); return L;
};
// why a ship cannot join, or null
LN.canJoin = (G, s, L) => {
  const c = SG.CLASS[s.cls]; if (c.seg !== 'box') return 'Not a containership'; if (s.st === 'sold' || s.st === 'scrapping') return 'Sold'; if (s.st === 'layup') return 'Laid up'; if (s.forSale) return 'Listed for sale';
  if (s.emp && s.emp.type === 'line') return s.emp.line === L.id ? 'Already on this line' : 'Sails on another line';
  if (s.emp && s.emp.type !== 'spot') return 'On charter'; if (s.pendingFix || s.nextFix) return 'New charter agreed'; if (s.voy && s.voy.kind !== 'ballast') return s.voy.kind === 'dock' ? 'In dry dock' : 'Busy'; if (s.classSusp) return 'Class suspended';
  if (s.own === 'tcin' && s.hire.end - G.day < 30) return 'Her hire ends within a month';
  return LN.check(G, { ports: L.ports, cls: s.cls });
};
LN.join = (G, s, L) => {
  const w = LN.canJoin(G, s, L); if (w) return w;
  s.auto = false; s.emp = { type: 'line', line: L.id, i: 0, ob: {}, tb: [], d0: null, start: G.day }; s.back = null; const p0 = L.ports[0], c = SG.CLASS[s.cls]; if (!LN.active(G, L).some(x => x !== s && x.cls === L.cls)) L.cls = s.cls;
  if (s.voy) { // already sailing empty: she turns towards the first port when she arrives where she was going
    s.voy.kind = 'line'; s.emp.pos = 1;
  } else if (s.port === p0) E.startVoyage(G, s, { kind: 'line', legs: [{ k: 'port', at: p0, op: 'line', i: 0, days: 0.5 }] });
  else E.startVoyage(G, s, { kind: 'line', legs: [Object.assign(E.seaLeg(G, s, s.port, p0, false, 'service', E.defaultAvoid(G))), { k: 'port', at: p0, op: 'line', i: 0, days: 0.5 }] });
  void c; LN.dirty(G); return null;
};
// changing the rotation, frequency or price. Ships keep their place; cargo for a port that is dropped is sent on at the company's cost
LN.edit = (G, L, d) => {
  const old = L.ports, ch = d.ports && d.ports.join() !== old.join();
  if (d.name) L.name = d.name.slice(0, 40); if (d.price != null) L.price = clamp(d.price, -0.2, 0.2); if (d.spot != null) L.spot = clamp(d.spot, 0, 1); if (d.freq) { L.freq = d.freq; if (L.next != null) L.next = Math.min(L.next, G.day + d.freq); }
  if (ch) {
    E.book(G, 'ga', -0.5 * LN.setup(G, { kind: L.kind, ports: d.ports.filter(p => !old.includes(p)).concat(d.ports[0]) })); L.ports = d.ports.slice(); const keep = {}; L.last = {}; for (const p in L.since) if (d.ports.includes(p)) keep[p] = L.since[p]; L.since = keep;
    for (const s of LN.ships(G, L)) {
      const at = s.voy ? s.voy.legs[s.voy.legs.length - 1].at || s.port : s.port, i = L.ports.indexOf(at); s.emp.i = i < 0 ? -1 : i; for (const g of s.voy ? s.voy.legs : []) if (g.op === 'line') g.i = i; if (s.emp.until != null) s.emp.until = null; void at;
      for (const p in s.emp.ob) if (!L.ports.includes(p)) { const q = s.emp.ob[p]; delete s.emp.ob[p]; s.emp.tb = s.emp.tb.filter(t => t.h !== p); LN.forward(G, L, q, p, s); }
    }
    for (const k of G.ln.con.slice()) if (k.ln === L.id && !LN.serves(G, L, k.a, k.b)) LN.dropCon(G, k, true);
  }
  LN.dirty(G);
};
// does the line carry cargo from a to b, on its own or with a feeder line?
LN.serves = (G, L, a, b) => { const P = L.ports; if (P.includes(a) && P.includes(b)) return true; return LN.meets(G, { id: L.id, kind: L.kind, ports: P }).some(f => (P.includes(a) && f.ports.includes(b)) || (P.includes(b) && f.ports.includes(a))); };
const tell = (G, L, t, x, k = 'co') => E.news(G, `${L.name}: ${t}`, x, k);
// containers that cannot travel on the company's ships go with another carrier, at the company's expense
LN.forward = (G, L, q, p, s) => { if (q < 1) return; const v = q * (260 * E.idx(G) * (0.5 + 0.5 * LN.z(G)) + hand(G, p)); E.book(G, 'hand', -v); if (s) { s.pnl.cost += v; E.sl(G, s, 'hand', -v); } if (L) { L.cur.hand = (L.cur.hand || 0) + v; L.cur.fw = (L.cur.fw || 0) + q; } };
LN.leave = (G, s, now) => { if (!s.emp || s.emp.type !== 'line') return; s.emp.leave = now ? 'next' : 'end'; LN.dirty(G); if (!s.voy) LN.next(G, s); };
LN.stay = (G, s) => { if (s.emp && s.emp.type === 'line') { delete s.emp.leave; LN.dirty(G); } };
LN.close = (G, L) => {
  L.closing = G.day; for (const s of LN.ships(G, L)) s.emp.leave = 'next'; for (const k of G.ln.con.slice()) if (k.ln === L.id) LN.dropCon(G, k, true); G.ln.off = G.ln.off.filter(o => o.ln !== L.id);
  for (const s of LN.ships(G, L)) if (!s.voy) LN.next(G, s); LN.finish(G, L); LN.dirty(G);
};
LN.finish = (G, L) => {
  if (!L.closing || LN.ships(G, L).length || !G.ln.lines.includes(L)) return;
  G.ln.lines = G.ln.lines.filter(x => x !== L); for (const s of G.ships) if (s.back === L.id) s.back = null; closeMonth(G, L);
  G.ln.old.unshift({ name: L.name, kind: L.kind, ports: L.ports, d0: L.d0, d1: G.day, tot: L.tot }); if (G.ln.old.length > 12) G.ln.old.length = 12; if (G.br) delete G.br.cust['line:' + L.id];
  tell(G, L, 'service ended', 'All ships have left the line.'); LN.stray(G, 0); LN.dirty(G);
};

// ---------- sailing ----------
const obSum = e => sum(Object.values(e.ob)), add1 = (o, k, v) => { o[k] = (o[k] || 0) + v; };
LN.onboard = s => obSum(s.emp);
// called for every cost of a voyage of a ship on a line
let forL = null; // cargo a feeder ship books for a main line is that line's business
LN.cost = (G, s, k, v) => { const L = forL || LN.of(G, s); if (L) add1(L.cur, k, v); };
const income = (G, s, L, q, rate, con) => { const v = q * rate; if (!v) return; E.book(G, 'box', v); s.pnl.rev += v; E.sl(G, s, 'box', v); add1(L.cur, 'rev', v); add1(L.cur, 'teu', q); if (con) { add1(L.cur, 'crev', v); add1(L.cur, 'cteu', q); } E.vc(G, s, 'comm', v * LN.COMM * (con ? 0.4 : 1) + q * LN.DOC * E.idx(G)); };
const store = (G, p, to, q) => { const t = G.ln.ts[p] || (G.ln.ts[p] = {}), x = t[to] || (t[to] = { q: 0, d: G.day }); x.d = x.q > 0 ? Math.round((x.d * x.q + G.day * q) / (x.q + q)) : G.day; x.q += q; };
// how far she may take cargo: a ship that leaves the line, docks or goes back to her owners stops at the end of the rotation or earlier
const horizon = (G, s, L, i) => { const N = L.ports.length, e = s.emp; if (s.st === 'sold' || s.st === 'scrapping' || L.closing || e.leave === 'next') return 0; if (e.until != null) return Math.max(0, e.until - i); return i > 0 && (e.leave || s.pendingDock) ? N - i : N - 1; };
const work = (G, s, L, i, when, disOnly) => {
  const P = L.ports, a = P[i], c = SG.CLASS[s.cls], e = s.emp, N = P.length; let teu = 0;
  // landing
  const dq = e.ob[a] || 0;
  if (dq) {
    delete e.ob[a]; teu += dq; let on = 0; add1(L.cur, 'lifts', dq);
    for (const t of e.tb.filter(t => t.h === a)) { store(G, a, t.to, t.q); on += t.q; } add1(L.eb, a, dq - on); E.vc(G, s, 'hand', (dq - on * (1 - TS)) * hand(G, a)); e.tb = e.tb.filter(t => t.h !== a);
  }
  if (disOnly) return teu;
  // loading
  const H = horizon(G, s, L, i), pl = LN.planOf(G, L), int = pl.sc.int, room = k => { let on = 0; const seen = {}; ahead(P, i).forEach(([p, x]) => { seen[p] = x; }); let m = Infinity; for (let j = 0; j < k; j++) { on = 0; for (const p in e.ob) if ((seen[p] || N) > j) on += e.ob[p]; m = Math.min(m, c.cap - on); } return m; };
  const put = (off, q, hub, to, ts) => { add1(e.ob, off, q); if (!ts) add1(L.eb, a, -q); teu += q; E.vc(G, s, 'hand', q * hand(G, a) * (ts ? TS : 1)); add1(L.cur, 'lifts', q); if (hub && hub === off) { const t = e.tb.find(x => x.h === hub && x.to === to); if (t) t.q += q; else e.tb.push({ h: hub, to, q }); } };
  const days = clamp(when - (L.last[i] ?? when - int), 0.5, int * 1.7); L.last[i] = when; if (L.since[a] == null) L.since[a] = G.day;
  const ah = Object.fromEntries(ahead(P, i)), t0 = G.ln.ts[a];
  // boxes waiting here from another ship of the company: their freight is paid
  if (t0) for (const to in t0) { const k = ah[to]; if (!k || k > H) continue; const q = Math.min(t0[to].q, Math.max(0, room(k))); if (q < 1) continue; t0[to].q -= q; put(to, q, null, null, true); add1(L.cur, 'tteu', q); if (L.kind === 'feeder') add1(L.cur, 'xrev', q * LN.thr(G, a, to)); if (t0[to].q < 1) delete t0[to]; }
  // big clients
  const mine = G.ln.con.filter(k => k.ln === L.id && G.day >= k.d0 && G.day < k.d1 + (k.one ? 0 : 10));
  const one = {}; // a shipper who books one large shipment does not book in the ordinary way
  for (const k of mine) {
    const p = pl.pairs.filter(x => x.i === i && x.a === k.a && x.b === k.b && (x.on === k.a || x.hub === x.on)).sort((x, y) => x.t - y.t)[0]; if (!p || p.on !== k.a) continue;
    if (!k.one) { const due = G.day < k.d1 ? k.wk * wkf(G, k) * days / 7 * clamp(1 + 0.08 * rrn(G), 0.75, 1.25) : 0; k.w = (k.w || 0) + due; k.due = (k.due || 0) + due; }
    const q = p.k > H ? 0 : Math.min(k.w, Math.max(0, room(p.k))); if (q >= 1) { if (k.one) one[k.a + k.b] = (one[k.a + k.b] || 0) + q; put(p.off, q, p.hub, k.b); k.w -= q; k.done = (k.done || 0) + q; income(G, s, L, q, k.rate, true); ship2(G, s, L, p, q); k.rev = (k.rev || 0) + q * k.rate; }
    if (k.w > 1) { k.roll = (k.roll || 0) + k.w; add1(L.cur, 'roll', k.w); }
    if (k.one && k.w < 1) LN.endCon(G, k);
  }
  // spot bookings: the best-paying first, each pair within its share of the space
  if (L.spot > 0) {
    const rs = new Array(N).fill(0); // space kept for contract cargo at the next ports
    for (const k of G.ln.con) if (k.ln === L.id && !k.one && k.a !== a && G.day >= k.d0 - 5 && G.day < k.d1) { const p = pl.pairs.filter(x => x.a === k.a && x.b === k.b).sort((x, y) => x.t - y.t)[0]; if (!p) continue; const u = (p.i - i + N) % N; for (let j = u; j < Math.min(N, u + p.k); j++) rs[j] += (k.w || 0) + k.wk * wkf(G, k) * int / 7; }
    const spare = k => { let m = Infinity; for (let j = 0; j < k; j++) { let on = 0; for (const p in e.ob) if ((ah[p] || N) > j) on += e.ob[p]; m = Math.min(m, c.cap - on - rs[j]); } return m; };
    for (const p of pl.pairs.filter(x => x.i === i && x.val > 0 && x.k <= H && !(x.hub && x.hub === x.on)).sort((x, y) => y.val - x.val)) {
      const D = Math.max(0.15 * p.D * days / 7, Math.max(0.15 * p.D, p.D - (p.cq || 0)) * days / 7 * clamp(1 + 0.12 * rrn(G), 0.6, 1.5) - 0.7 * (one[p.a + p.b] || 0)), q = Math.floor(Math.min(D, p.q * days / 7 * 1.3 + 2, Math.max(0, spare(p.k)))); add1(L.cur, 'ask', D); if (q < 1) continue;
      put(p.off, q, p.hub, p.b); income(G, s, L, q, p.rate, false); ship2(G, s, L, p, q);
    }
  }
  // on a feeder line: what the main lines have sold from this port by way of the hub
  if (L.kind === 'feeder') for (const m of LN.meets(G, { id: L.id, kind: L.kind, ports: P })) {
    if (!(m.spot > 0)) continue; for (const p of LN.planOf(G, m).pairs) {
      if (p.ot !== L.id || p.on !== p.hub || p.a !== a || !(p.q > 0) || !ah[p.hub] || ah[p.hub] > H) continue;
      const q = Math.floor(Math.min(p.q * days / 7 * clamp(1 + 0.12 * rrn(G), 0.6, 1.3), Math.max(0, room(ah[p.hub])))); if (q < 1) continue;
      put(p.hub, q, p.hub, p.b); add1(L.cur, 'tteu', q); add1(L.cur, 'xrev', q * LN.thr(G, a, p.hub)); forL = m; income(G, s, m, q, p.rate, false); ship2(G, s, m, p, q); forL = null;
    }
  }
  // empties that pile up here ride back in free space
  const eb = L.eb[a] || 0; if (eb > 0) { const q = Math.min(eb, Math.max(0, c.cap - obSum(e))); if (q > 1) { E.vc(G, s, 'hand', q * EMP * E.idx(G) * boom(LN.z(G))); L.eb[a] -= q; add1(L.cur, 'emp', q); teu += q; } }
  for (const p in L.eb) if (!P.includes(p) || L.eb[p] < -4 * c.cap) L.eb[p] = 0;
  return teu;
};
// containers on hire for the journey, and the feeder line's part of a through freight
const ship2 = (G, s, L, p, q) => { E.vc(G, s, 'hand', q * LN.eqDay(G) * (p.t + 22)); if (p.hub) { const v = q * LN.thr(G, p.off === p.hub ? p.hub : p.a, p.off === p.hub ? p.b : p.hub); add1(L.cur, 'xrev', -v); } };
// the ship reaches a port of the line. L0: the leg of the voyage
LN.arrive = (G, s, L0) => {
  const L = LN.of(G, s), e = s.emp; if (!L || L0.i == null || L0.i < 0) { L0.days = 0.3; return; }
  const i = L0.i, P = L.ports, a = P[i], c = SG.CLASS[s.cls], sc = LN.planOf(G, L).sc; e.i = i;
  const wait = Math.max(0, (rr(G) < 0.12 ? 1.6 * rr(G) : 0.3 * rr(G)) + M.wait(G, a) * (0.3 + 0.6 * rr(G)));
  let held = 0;
  if (!L0.ph) {
    E.vc(G, s, 'ports', E.portCost(G, s, a) * LN.DUES); L0.days = 0; E.portCall(G, s, a); held = L0.days; add1(L.cur, 'calls', 1);
    if (e.d0 != null) { const late = L0.d0 - (e.d0 + (i === 0 ? sc.arr[P.length] : sc.arr[i])); const ok = late < 1; L.rel = clamp(L.rel + 0.03 * ((ok ? 1 : 0) - L.rel), 0, 1); if (!ok) add1(L.cur, 'late', 1); }
  }
  if (i > 0) { const teu = work(G, s, L, i, L0.d0); L0.days = held + wait + LN.callDays(a, c, teu); return; }
  // the first port: cargo out, then the ship waits for her place in the timetable and loads
  if (!L0.ph) {
    const out = work(G, s, L, 0, L0.d0, true), ready = L0.d0 + held + wait + LN.callDays(a, c, out);
    if (leaves(G, s, L)) { L0.days = ready - L0.d0; e.go = 1; return; }
    const ld = LN.callDays(a, c, c.cap * 0.7) * 0.8, dep = Math.max(ready + ld, L.next ?? 0); L.next = dep + sc.int; e.d0 = dep; L0.days = Math.max(0.1, dep - ld - L0.d0); s.voy.legs.push({ k: 'port', at: a, op: 'line', i: 0, ph: 2, days: ld });
    // a hired ship that cannot finish another round trip before she goes back sails part of it
    e.until = null; if (s.own === 'tcin' && s.hire.end + 20 < dep + sc.T) { let u = 0; for (let j = 1; j < P.length; j++) if (dep + sc.arr[j] <= s.hire.end + 5) u = j; if (!u) { e.go = 1; s.voy.legs.pop(); L.next = dep; L0.days = ready - L0.d0; } else e.until = u; }
    return;
  }
  work(G, s, L, 0, e.d0);
};
const leaves = (G, s, L) => !!(L.closing || s.emp.leave || s.pendingDock || s.st === 'sold' || s.st === 'scrapping');
// the call is over: on to the next port, or off the line
LN.next = (G, s, t0 = G.day) => {
  const L = LN.of(G, s), e = s.emp; if (!L) { s.emp = null; return E.open(G, s); }
  const N = L.ports.length, sold = s.st === 'sold' || s.st === 'scrapping';
  if (e.pos || e.i < 0) { delete e.pos; if (!sold && !e.leave && !L.closing && !s.pendingDock) { e.i = 0; const p0 = L.ports[0]; if (obSum(e)) strand(G, s, L); const legs = s.port === p0 ? [] : [E.seaLeg(G, s, s.port, p0, false, 'service', E.defaultAvoid(G))]; legs.push({ k: 'port', at: p0, op: 'line', i: 0, days: 0.5 }); return E.startVoyage(G, s, { kind: 'line', legs }); } return off(G, s, L); }
  if (e.go || sold || L.closing || e.leave === 'next' || (e.until != null && e.i >= e.until)) return off(G, s, L);
  const j = (e.i + 1) % N, a = L.ports[e.i], b = L.ports[j], c = SG.CLASS[s.cls], sc = LN.planOf(G, L).sc, rt = E.passage(G, c, a, b, true, E.defaultAvoid(G), clamp(0.25 + 0.6 * obSum(e) / c.cap, 0.3, 0.9)).rt;
  let can = 0; for (const t of rt.tags) if (t === 'suez' || t === 'panama') can += 1 + (t === 'panama' && E.risk(G, 'panamaDry') ? 4 : 0.3);
  // speed to be on time: late ships hurry, early ones save fuel
  const left = (e.d0 ?? G.day) + (j ? sc.arr[j] : sc.arr[N]) - t0 - can, top = E.speeds(G, s).full, v = clamp(rt.nm * 1.04 / (24 * Math.max(0.2, left)), Math.min(sc.vmin, top), top), days = rt.nm * 1.04 / (24 * v) + can;
  const ets = E.etsShare(G, a, b); if (ets) E.vc(G, s, 'ets', ets * E.consAt(G, s, v, true) * rt.nm / (24 * v) * 3.114 * G.mk.cur.eua);
  add1(L.cur, 'cnm', rt.nm * c.cap); add1(L.cur, 'lnm', rt.nm * obSum(e)); (L.lv = L.lv || {})[e.i] = +(obSum(e) / c.cap).toFixed(3);
  E.startVoyage(G, s, { kind: 'line', legs: [{ k: 'sea', from: a, to: b, nm: rt.nm, v, laden: true, days, rt, tags: rt.tags }, { k: 'port', at: b, op: 'line', i: j, days: 1 }] }, t0);
};
// what is still on board waits on the quay for the next ship of the line, or goes with another carrier
const strand = (G, s, L) => { const e = s.emp; for (const p in e.ob) { const q = e.ob[p]; if (q < 1) continue; const vb = e.tb.filter(t => t.h === p), own = sum(vb.map(t => t.q)); E.vc(G, s, 'hand', q * hand(G, s.port in LN.P ? s.port : L.ports[0]) * 1.5); if (!L.closing && L.ports.includes(s.port)) { if (q - own > 1) store(G, s.port, p, q - own); for (const t of vb) store(G, s.port, L.ports.includes(p) ? p : t.to, t.q); } else LN.forward(G, L, q, L.ports[0], s); add1(L.cur, 'left', q); } e.ob = {}; e.tb = []; };
const off = (G, s, L) => {
  if (obSum(s.emp) > 1) strand(G, s, L); const sold = s.st === 'sold' || s.st === 'scrapping', dock = s.pendingDock, back = dock && !s.emp.leave && !L.closing && !sold ? L.id : null; s.emp = null; LN.dirty(G);
  if (sold) { s.voy = null; s.pendingDock = s.nextFix = null; LN.finish(G, L); return; }
  s.st = 'idle'; if (back) s.back = back;
  if (s.own === 'tcin' && G.day >= s.hire.end) { E.redeliverIn(G, s); LN.finish(G, L); return; }
  LN.finish(G, L); if (dock) return E.goDock(G, s, dock); E.open(G, s);
};
// days before her survey that a ship is booked into dry dock: on a line she finishes her round trip first
LN.dockAhead = (G, s) => { const L = LN.of(G, s); return L ? 45 + LN.planOf(G, L).sc.T : 75; };
// after her dry dock a ship returns to her line
LN.back = (G, s) => { const L = s.back && LN.line(G, s.back); s.back = null; if (!L || L.closing) return false; return LN.join(G, s, L) === null; };

// ---------- big clients ----------
// name, what it ships, where from and where to, thousand TEU a year, what it looks at first
const CT = `Everhome Stores|furniture and household goods|NEA SEA|NAE NAW|180|price
Maple & Finch Retail|clothing and toys|NEA SEA IND|NAE NAW|120|time
Hartwell Department Stores|consumer goods|NEA SEA|EUN|150|price
Lindqvist Interiors|flat-pack furniture|NEA SEA EUN|EUN MED NAE OCE|140|price
Novatek Devices|electronics|NEA SEA|NAW NAE EUN|70|time
Orion Home Appliances|household appliances|NEA|EUN MED MEG LAE|110|reliable
Kiyomizu Motor Parts|car parts|NEA|NAE NAW EUN SEA|90|reliable
Rheintal Automotive|car parts and machinery|EUN MED|NAE NEA LAE AFE|85|reliable
Alpenwerk Machinery|machinery|EUN MED|NEA MEG IND NAE|60|time
Danube Chemicals|chemicals in drums|EUN|NEA SEA NAE IND|75|price
Aurora Beverages|wine and spirits|EUN MED OCE|NAE NEA EUN|65|reliable
Solano Produce|fruit in reefers|LAW LAC AFE|EUN NAE NEA|80|time
Pampa Meat Packers|frozen meat|LAE OCE|NEA MEG EUN|95|reliable
Serra Coffee Traders|coffee and sugar|LAE LAC SEA|EUN NAE MED|70|price
Northwoods Paper|paper and pulp|EUN NAW LAE|NEA IND MED|100|price
Great Basin Farms|hay, nuts and cotton|NAW NAE|NEA SEA IND|110|price
Bengal Garments|clothing|IND SEA|EUN NAE MED|95|time
Deccan Textiles|textiles and carpets|IND|NAE EUN MEG|60|price
Mekong Footwear|shoes|SEA|NAW NAE EUN|75|reliable
Straits Rubber|rubber and tyres|SEA|NEA EUN NAE|80|price
Gulf Polymers|plastic resins|MEG|NEA IND AFE MED|120|price
Bosporus White Goods|household appliances and tiles|MED|EUN NAE MEG|70|price
Kansai Trading House|mixed industrial goods|NEA|SEA NEA NAW IND|130|reliable
Harbour Bridge Foods|food and wine|OCE|NEA SEA|60|reliable
Savanna Cocoa and Nuts|cocoa and cashews|AFW AFE|EUN MED NEA|55|price
Lagoon Building Supplies|building materials|NEA MED|AFW AFE MEG|90|price
Baltic Forest Products|timber and board|EUN|EUN MED MEG|70|price
Nordwind Seafood|frozen fish|EUN NEA|EUN NEA AFW|50|time
Southern Cross Dairy|milk powder and cheese|OCE|SEA NEA MEG|65|reliable
Pan-Asian Parcel Group|online orders|NEA SEA|SEA NEA MEG|140|time`;
const BH = { ea: 'Orion Home Appliances|Kiyomizu Motor Parts|Kansai Trading House|Novatek Devices|Lagoon Building Supplies|Pan-Asian Parcel Group', sa: 'Mekong Footwear|Straits Rubber|Harbour Bridge Foods|Southern Cross Dairy', me: 'Bengal Garments|Deccan Textiles|Gulf Polymers', am: 'Everhome Stores|Maple & Finch Retail|Solano Produce|Pampa Meat Packers|Serra Coffee Traders|Northwoods Paper|Great Basin Farms' };
LN.CL = CT.split('\n').map((l, i) => { const [name, cargo, from, to, vol, want] = l.split('|'); return { id: 'S' + i, name, cargo, from: from.split(' '), to: to.split(' '), vol: +vol, want, reg: Object.keys(BH).find(k => BH[k].split('|').includes(name)) || 'eu' }; });
LN.client = n => LN.CL.find(c => c.name === n) || null;
LN.WANT = { price: 'Low freight', time: 'Short transit time', reliable: 'Ships that arrive on time' };
// a client ships less under a contract that has become dearer than the market, and a little more under a cheap one
const wkf = (G, k) => { const x = LN.rate(G, k.a, k.b).r / k.rate; return clamp(1 + 1.2 * (x - 0.95), 0.6, 1.1); };
LN.wkf = wkf;
// what a client thinks of moving cargo from a to b on this line: the most it would pay against the expected market, how much it would give, or why not
LN.fit = (G, cl, L, p) => {
  const A = LN.P[p.a], B = LN.P[p.b]; if (!cl.from.includes(A.blk) || !cl.to.includes(B.blk) || (A.blk === B.blk && A.cc === B.cc)) return null;
  const v = SG.BR.v(G, cl.name), br = (SG.BR.brand(G, cl.reg) + SG.BR.brand(G, LN.reg(p.a))) / 2, r = LN.rate(G, p.a, p.b), pl = LN.planOf(G, L), int = pl.sc.int, tq = r.t / Math.max(1, p.t);
  const w = cl.want, sc = 0.3 * (v - 50) / 50 + 0.35 * (br - 45) / 45 + (w === 'reliable' ? 1.4 : 0.6) * (L.rel - 0.7) + (w === 'time' ? 0.9 : 0.4) * (Math.min(1.25, tq) - 1) - (int > 7.5 ? (int > 10.5 ? 0.35 : 0.15) : 0);
  const no = v < 35 ? 'They were let down by you before' : int > 15 ? 'Departures are too rare for them' : L.rel < (w === 'reliable' ? 0.6 : 0.45) ? 'Too many ships arrive late' : tq < (w === 'time' ? 0.72 : 0.5) ? 'The voyage takes too long' : sc < -0.45 ? 'They do not know you well enough' : null;
  const trade = LN.FLOW[A.blk][B.blk], tot = sum(cl.from.map(x => sum(cl.to.map(y => LN.FLOW[x][y]))));
  const has = sum(G.ln.con.filter(k => !k.one && k.a === p.a && k.b === p.b).map(k => k.wk)); // one carrier gets only so much of a trade
  const left = 0.35 * cl.vol * K / 52 * LN.volIdx(G) - sum(G.ln.con.filter(k => k.cl === cl.name && !k.one).map(k => k.wk)); // and of each client
  const vol = Math.min(cl.vol * K / 52 * LN.volIdx(G) * trade / tot * 2.2 * Math.sqrt(part(A, B)), Math.max(0, 0.12 * LN.flow(G, p.a, p.b) - 0.8 * has), Math.max(0, 0.85 * p.D + 10 - has), 0.25 * pl.X, left) * clamp(0.65 + 0.7 * sc, 0.3, 1.2);
  return { no, sc, wk: Math.round(vol / 5) * 5, max: (w === 'price' ? 0.965 : 1.0) + 0.07 * clamp(sc, -0.6, 0.8) };
};
// weekly containers that still fit on the line between two ports once all contracts are carried
LN.room = (G, L, a, b) => { const pl = LN.planOf(G, L), N = L.ports.length, l = new Array(N).fill(0); let p = null; for (const x of pl.pairs) { if (x.cq) for (let s = 0; s < x.k; s++) l[(x.i + s) % N] += x.cq; if (x.a === a && x.b === b && (!p || x.t < p.t)) p = x; } if (!p) return 0; for (const k of G.ln.con) if (k.ln === L.id && !k.one && G.day < k.d0 - 7) { const x = pl.pairs.filter(y => y.a === k.a && y.b === k.b).sort((u, v) => u.t - v.t)[0]; if (x) for (let s = 0; s < x.k; s++) l[(x.i + s) % N] += k.wk; } let m = 0; for (let s = 0; s < p.k; s++) m = Math.max(m, l[(p.i + s) % N]); return Math.max(0, Math.round(pl.X - m)); };
const busy = LN.busy = (G, name, a, b) => G.ln.con.some(k => k.cl === name && !k.one && LN.P[k.a].blk === LN.P[a].blk && LN.P[k.b].blk === LN.P[b].blk) || G.ln.off.some(o => o.cl === name && LN.P[o.a].blk === LN.P[a].blk && LN.P[o.b].blk === LN.P[b].blk);
// the pairs of ports a line can offer to big clients
LN.pairsFor = (G, L) => { const o = new Map(); for (const p of LN.planOf(G, L).pairs) { if (p.hub && p.on !== p.a) continue; const k = p.a + p.b, x = o.get(k); if (!x || p.t < x.t) o.set(k, p); } return [...o.values()]; };
const offer = (G, cl, L, p, f, how) => {
  const e = LN.expRate(G, p.a, p.b, 12), lim = e * f.max * clamp(1 + 0.012 * rrn(G), 0.97, 1.03), start = Math.max(G.day + 14, L.d0 + 21);
  return { id: E.uid(G), cl: cl.name, cg: cl.cargo, ln: L.id, a: p.a, b: p.b, hub: p.hub, wk: f.wk, rate: Math.round(lim * (0.955 + 0.02 * rr(G)) / 5) * 5, lim, exp0: e, d0: start, d1: start + 364, exp: G.day + 21, how, n: 0 };
};
const TENDER = { NAE: 4, NAW: 4, EUN: 0, MED: 0 }; // most contracts to North America start in May, those to Europe in January
const inSeason = (G, b) => { const t = TENDER[LN.P[b].blk]; if (t == null) return 1; const m = SG.ymd(G.day).m, d = (t - m + 12) % 12; return d >= 1 && d <= 3 ? 2 : 0.7; };
// clients who ask for space, more of them the better the company's name, and more in the tender season
const invite = G => {
  const ln = G.ln; if (ln.off.filter(o => !o.one).length >= 5) return; const c = [];
  for (const L of ln.lines) { if (L.closing || !LN.active(G, L).length) continue; for (const p of LN.pairsFor(G, L)) for (const cl of LN.CL) { if (busy(G, cl.name, p.a, p.b)) continue; const f = LN.fit(G, cl, L, p); if (f && !f.no && f.wk >= 15) c.push([L, p, cl, f, f.wk * inSeason(G, p.b) * (SG.BR.v(G, cl.name) > 65 ? 2 : 1)]); } }
  if (!c.length) return; const x = SG.wpick(ln, c, y => y[4]), o = offer(G, x[2], x[0], x[1], x[3], 'came'); ln.off.push(o);
  E.alert(G, `${o.cl} asks for space on ${x[0].name}`, `${o.wk} TEU of ${o.cg} a week from ${LN.P[o.a].name} to ${LN.P[o.b].name} for a year.`, null, false, 'line');
};
// the player asks a client for a contract: at most once every two months for each client and line
LN.pitchWait = (G, cl, L) => Math.max(0, Math.ceil(((LN.get(G).pit[cl.id + L.id] ?? -999) + 60) - G.day));
LN.pitchCost = G => 15 * K * E.idx(G);
LN.pitch = (G, cl, L, a, b) => {
  if (LN.pitchWait(G, cl, L)) return { no: 'Wait before you ask again' }; const p = LN.pairsFor(G, L).find(x => x.a === a && x.b === b), f = p && LN.fit(G, cl, L, p); if (!f) return { no: 'The line does not serve this trade' }; if (busy(G, cl.name, a, b)) return { no: 'They already ship with you between these regions' };
  G.ln.pit[cl.id + L.id] = G.day; E.book(G, 'mktg', -LN.pitchCost(G)); if (f.no) return { no: f.no }; if (f.wk < 10) return { no: 'They have too little cargo on this trade' };
  const o = offer(G, cl, L, p, f, 'pitch'); G.ln.off.push(o); return { ok: o };
};
// asking for a better rate: the client has a limit, and walks away if pushed too often
LN.haggle = (G, o, rate) => {
  if (rate <= o.rate) { o.rate = rate; return 'ok'; } o.n++; if (rate <= o.lim) { o.rate = rate; return 'ok'; }
  if (o.n >= 3 || rate > o.lim * 1.12) { G.ln.off = G.ln.off.filter(x => x !== o); SG.BR.shift(G, o.cl, -2, 'Talks broken off'); return 'gone'; }
  o.rate = Math.max(o.rate, Math.round((o.rate + 0.6 * (o.lim - o.rate)) / 5) * 5); return 'counter';
};
LN.accept = (G, o) => { const ln = G.ln; ln.off = ln.off.filter(x => x !== o); const L = LN.line(G, o.ln); if (!L) return; const k = { id: o.id, cl: o.cl, cg: o.cg, ln: o.ln, a: o.a, b: o.b, wk: o.wk, rate: o.rate, d0: o.one ? G.day : o.d0, d1: o.d1, w: o.one ? o.wk : 0, due: o.one ? o.wk : 0, done: 0, roll: 0, rv: (o.one ? G.day : o.d0) }; if (o.one) k.one = 1; ln.con.push(k); LN.dirty(G);
  if (!o.one) E.news(G, `${o.cl} signs with ${L.name}`, `${o.wk} TEU a week from ${LN.P[o.a].name} to ${LN.P[o.b].name} for a year at $${Math.round(o.rate).toLocaleString('en-US')} per TEU.`, 'co'); return k; };
LN.decline = (G, o) => { G.ln.off = G.ln.off.filter(x => x !== o); };
// a contract the company cannot or will not carry out any longer
LN.dropCost = (G, k) => k.one ? 0.35 * k.w * k.rate : Math.min(8, Math.max(0, k.d1 - Math.max(G.day, k.d0)) / 7) * k.wk * k.rate * 0.25;
LN.dropCon = (G, k, by) => { const v = LN.dropCost(G, k); G.ln.con = G.ln.con.filter(x => x !== k); if (v) E.book(G, 'claims', -v); SG.BR.shift(G, k.cl, k.one ? -8 : -15, 'Contract broken'); E.news(G, `Contract with ${k.cl} ended early`, `Compensation $${Math.round(v / K).toLocaleString('en-US')}k. ${by ? 'The line no longer serves this trade.' : ''}`, 'bad'); LN.dirty(G); };
const review = (G, k, last) => {
  const L = LN.line(G, k.ln); if (!L) return; const due = Math.max(1, k.due || 0), rolled = clamp((k.w || 0) / Math.max(1, k.wk * 2) + 0.35 * (k.roll || 0) / due, 0, 1.5), p = LN.pairsFor(G, L).find(x => x.a === k.a && x.b === k.b), cl = LN.client(k.cl), why = []; let q = 72; const add = (v, t) => { q += v; why.push([v, t]); };
  add(clamp((L.rel - 0.7) * (cl && cl.want === 'reliable' ? 80 : 50), -25, 16), L.rel >= 0.7 ? 'ships on time' : 'late ships'); if (rolled > 0.03) add(-55 * rolled, 'containers left behind'); if (p) { const t = LN.rate(G, k.a, k.b).t / p.t; add(clamp((t - 0.95) * (cl && cl.want === 'time' ? 60 : 30), -15, 10), t >= 0.95 ? 'short transit time' : 'slow service'); }
  const sv = SG.BR.svc ? SG.BR.svc(G, k.cl) : 0; if (sv) add(sv, 'customer care and people nearby'); q += 4 * rrn(G); SG.BR.mark(G, k.cl, q, k.one ? 0.08 : 0.15, (k.one ? 'Spot shipment' : 'Container contract') + (last && !k.one ? ', final review' : k.one ? '' : ', review'), null, why);
  k.last = Math.round(clamp(q, 0, 100)); k.roll = 0; k.due = k.w || 0; k.rv = G.day; return q;
};
LN.endCon = (G, k) => {
  review(G, k, true); G.ln.con = G.ln.con.filter(x => x !== k); LN.dirty(G); if (k.one) return; const L = LN.line(G, k.ln), cl = LN.client(k.cl); if (k.w > 1) LN.forward(G, L, k.w, k.b); if (!L || L.closing || !cl) return;
  const p = LN.pairsFor(G, L).find(x => x.a === k.a && x.b === k.b), f = p && LN.fit(G, cl, L, p); if (f && !f.no && f.wk >= 10 && SG.BR.v(G, k.cl) >= 45) { const o = offer(G, cl, L, p, f, 'renew'); o.d0 = G.day; o.d1 = G.day + 364; G.ln.off.push(o); E.alert(G, `${k.cl} offers to renew`, `${o.wk} TEU a week from ${LN.P[o.a].name} to ${LN.P[o.b].name} on ${L.name}.`, null, true, 'line'); } else E.news(G, `Contract with ${k.cl} has ended`, 'They take their containers to another line.', 'co');
};

// ---------- single shipments on the spot market ----------
const FORW = ['Cargo Compass', 'Bluebird Forwarding', 'Interlink Freight', 'Tidewater Logistics', 'Silk & Sail Forwarders', 'Meridian Parcel Freight', 'Corsair Logistics', 'Harbour Lane Freight', 'Anchor Point Cargo', 'Seven Winds Logistics'];
const GOODS = { NEA: 'electronics|solar panels|machinery|toys|steel parts|furniture', SEA: 'furniture|shoes|rubber|rice|clothing', IND: 'textiles|rice|chemicals', MEG: 'plastic resins|aluminium', EUN: 'machinery|paper|beverages|car parts', MED: 'tiles|olive oil|household appliances', AFW: 'cocoa|cashews|timber', AFE: 'citrus fruit|tea|ores in bags', NAE: 'cotton|resins|machinery', NAW: 'hay|almonds|waste paper', LAE: 'coffee|frozen meat|sugar', LAC: 'bananas|coffee', LAW: 'cherries|copper|fish meal', OCE: 'wool|meat|wine' };
const spotOffer = G => {
  const ln = G.ln, L = pickN(G, ln.lines.filter(l => !l.closing && LN.active(G, l).length && l.next != null)); if (!L || ln.off.filter(o => o.one).length >= 6) return;
  const a = LN.pairsFor(G, L).filter(p => p.F > 20 && p.val > -200); if (!a.length) return; const p = SG.wpick(ln, a, x => Math.sqrt(x.F)), pl = LN.planOf(G, L), tight = LN.lfm(G) - 0.86;
  const q = Math.round(clamp(p.F * (0.06 + 0.2 * rr(G)), 20, pl.X * 0.1) / 10) * 10, f = clamp(1 + 0.9 * tight + 0.07 * rrn(G) + 0.04 * (SG.BR.image(G) - 50) / 50, 0.78, 1.25), days = Math.round(Math.max(2.2 * pl.sc.int, 14) + 8 * rr(G)); if (q < 20) return;
  ln.off.push({ id: E.uid(G), one: 1, cl: pickN(G, FORW), cg: pickN(G, GOODS[LN.P[p.a].blk].split('|')), ln: L.id, a: p.a, b: p.b, hub: p.hub, wk: q, rate: Math.round(p.mk * f / 5) * 5, mk: p.mk, exp: G.day + 7 + Math.round(5 * rr(G)), d0: G.day, d1: G.day + days, how: 'spot', n: 0 });
};

// ---------- day and month ----------
const MK = ['rev', 'crev', 'teu', 'cteu', 'tteu', 'xrev', 'hand', 'comm', 'bunkers', 'ports', 'canal', 'ets', 'war', 'adm', 'days', 'ship', 'mkt', 'calls', 'late', 'roll', 'cnm', 'lnm', 'lifts', 'emp', 'ask', 'fw', 'left'];
function closeMonth(G, L) { const r = { m: G.led.m }; for (const k of MK) if (L.cur[k]) { r[k] = Math.round(L.cur[k]); L.tot[k] = (L.tot[k] || 0) + r[k]; } r.rel = +L.rel.toFixed(3); L.hist.push(r); if (L.hist.length > 36) L.hist.shift(); L.cur = {}; }
// boxes stuck at a port because no ship of the company comes for them
LN.stray = (G, max = 40) => { for (const p in G.ln.ts) { const t = G.ln.ts[p]; for (const to in t) { const x = t[to]; if (G.day - x.d < max) continue; const L = G.ln.lines.find(l => l.ports.includes(p)) || null; LN.forward(G, L, x.q, to); if (L) L.rel = clamp(L.rel - 0.02, 0, 1); delete t[to]; } if (!Object.keys(t).length) delete G.ln.ts[p]; } };
LN.day = G => {
  if (!LN.on(G)) return; const ln = G.ln;
  for (const s of G.ships) if (s.emp && s.emp.type === 'line') { const L = LN.line(G, s.emp.line); if (!L) { s.emp = null; continue; } add1(L.cur, 'days', 1); add1(L.cur, 'mkt', G.mk.cur[s.cls].tc1 * K); if (s.own === 'tcin') add1(L.cur, 'ship', s.hire.rate); }
  ln.off = ln.off.filter(o => o.exp > G.day);
  for (const k of ln.con.slice()) { if (k.one ? G.day >= k.d1 : G.day >= k.d1) { if (k.one) { SG.BR.mark(G, k.cl, 20, 0.12, 'Spot shipment', null, [[-50, 'not shipped in time']]); const v = 0.35 * k.w * k.rate; if (v > 0) E.book(G, 'claims', -v); ln.con = ln.con.filter(x => x !== k); const L = LN.line(G, k.ln); if (L) add1(L.cur, 'roll', k.w); E.news(G, `${k.cl}: containers left on the quay`, `${Math.round(k.w)} TEU were not loaded in time. Compensation $${Math.round(v / K)}k.`, 'bad'); } else LN.endCon(G, k); } else if (!k.one && G.day - k.rv >= 91) review(G, k); }
  if (G.day % 7 === 3) {
    if (rr(G) < 0.45 * clamp(SG.BR.total(G) / 45, 0.5, 1.6)) invite(G);
    const n = ln.lines.filter(l => !l.closing).length; for (let i = 0; i < Math.min(3, n) + 1; i++) if (rr(G) < 0.4) spotOffer(G);
    // containers of a client left behind for more than two sailings cost the company money
    for (const k of ln.con) if (!k.one && k.w > 2.5 * k.wk) { const over = k.w - 2.5 * k.wk, L = LN.line(G, k.ln); LN.forward(G, L, over, k.b); k.w -= over; k.roll = (k.roll || 0) + over; }
    LN.stray(G);
  }
};
LN.month = G => {
  if (!LN.on(G)) return;
  for (const L of G.ln.lines) {
    const v = LN.admin(G, L) / 12; E.book(G, 'ga', -v); add1(L.cur, 'adm', v);
    for (const s of LN.ships(G, L)) if (s.own !== 'tcin') add1(L.cur, 'ship', E.runCosts(G, s).total * 30.4);
    // what the many small shippers think of the service
    if (L.cur.calls) { const why = [[(L.rel - 0.7) * 60, L.rel >= 0.7 ? 'ships on time' : 'late ships']], sv = SG.BR.svc ? SG.BR.svc(G, 'line:' + L.id) : 0, lf = LN.planOf(G, L); let q = 70 + clamp((L.rel - 0.7) * 60, -30, 18) + sv; if (lf.sc.int > 10.5) { q -= 6; why.push([-6, 'few departures']); } if (L.price > 0.05) { q -= 5; why.push([-5, 'high freight']); } SG.BR.mark(G, 'line:' + L.id, q + 3 * rrn(G), 0.12, 'Liner service', null, why); }
    closeMonth(G, L);
  }
};
// the last twelve months of a line
LN.year = L => { const o = {}; for (const r of L.hist.slice(-12)) for (const k of MK) o[k] = (o[k] || 0) + (r[k] || 0); for (const k of MK) o[k] = o[k] || 0; o.n = Math.min(12, L.hist.length); o.vc = ['hand', 'comm', 'bunkers', 'ports', 'canal', 'ets', 'war', 'adm'].reduce((a, k) => a + o[k], 0); o.net = o.rev + o.xrev - o.vc; o.tce = o.days ? o.net / o.days : 0; o.res = o.net - o.ship; o.lf = o.cnm ? o.lnm / o.cnm : 0; return o; };
})();
