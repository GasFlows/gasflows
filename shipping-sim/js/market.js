// Market engine: historical replay + fundamentals-driven simulation (fleet supply vs demand).
// Ship demand is cargo volume x ship-days per tonne (js/miles.js: distance, empty voyage, port time) x ships tied up in queues, storage or slow steaming.
(function () {
const SG = window.SG;
const NM = (SG.Y1 - SG.Y0 + 1) * 12; // months of history
const DAY0 = Date.UTC(2000, 0, 1);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
SG.clamp = clamp;
SG.NM = NM;

// ---- dates ----
SG.dateOf = d => new Date(DAY0 + d * 864e5);
SG.dayOf = (y, m, day = 1) => Math.round((Date.UTC(y, m, day) - DAY0) / 864e5);
SG.ymd = d => { const t = SG.dateOf(d); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), day: t.getUTCDate() }; };
SG.monthIdx = d => { const t = SG.ymd(d); return (t.y - SG.Y0) * 12 + t.m; };
SG.yearOf = d => SG.ymd(d).y;
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
SG.MON = MON;
SG.fmtDate = d => { const t = SG.ymd(d); return t.day + ' ' + MON[t.m] + ' ' + t.y; };
SG.fmtMonth = mi => MON[((mi % 12) + 12) % 12] + ' ' + (SG.Y0 + Math.floor(mi / 12));

// ---- seeded RNG (state kept in game object so saves replay identically) ----
SG.rand = G => { let t = (G.rng += 0x6D2B79F5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
SG.randn = G => { const u = Math.max(1e-9, SG.rand(G)), v = SG.rand(G); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
SG.pick = (G, arr) => arr[Math.floor(SG.rand(G) * arr.length)];
SG.wpick = (G, arr, w) => { const tot = arr.reduce((s, a) => s + w(a), 0); let r = SG.rand(G) * tot; for (const a of arr) { r -= w(a); if (r <= 0) return a; } return arr[arr.length - 1]; };

// ---- history reconstruction ----
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
function toMonthly(arr, shapes, season, amp = 1) {
  const L = arr.map(v => Math.log(Math.max(v, 0.05)));
  const n = L.length, out = new Float64Array(n * 12);
  const at = i => L[clamp(i, 0, n - 1)];
  for (let m = 0; m < n * 12; m++) {
    const p = (m - 5.5) / 12, i = Math.floor(p), f = p - i;
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const cr = 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
    let v = Math.exp(cr);
    const y = SG.Y0 + Math.floor(m / 12), mm = m % 12;
    const sh = shapes && shapes[y];
    if (sh) { const a = sh.map(x => Math.pow(x, amp)), s = arr[y - SG.Y0] * a[mm] / mean(a); v = (mm === 0 && !shapes[y - 1]) || (mm === 11 && !shapes[y + 1]) ? Math.sqrt(s * v) : s; }
    else if (season) { const a = season.map(x => Math.pow(x, amp)); v *= a[mm] / mean(a); }
    out[m] = v;
  }
  return out;
}
// the 1-year rate: smooth from year to year, and following the spot market in part where the course of the year is known
function tcMonthly(arr, spot, spotM, shapes, e) {
  const out = toMonthly(arr, null, null); if (!shapes || !e) return out;
  const flat = toMonthly(spot, null, null), n = out.length, gap = m => m < 0 || m >= n || !shapes[SG.Y0 + Math.floor(m / 12)] ? 0 : Math.log(spotM[m] / flat[m]);
  for (let m = 0; m < n; m++) out[m] *= Math.exp(e * (0.25 * gap(m - 1) + 0.5 * gap(m) + 0.25 * gap(m + 1)));
  // the average of each year stays as recorded
  const f = arr.map((v, i) => Math.log(v / mean([...out.slice(i * 12, i * 12 + 12)])));
  for (let m = 0; m < n; m++) { const p = (m - 5.5) / 12, i = Math.floor(p), x = p - i; out[m] *= Math.exp(f[clamp(i, 0, f.length - 1)] * (1 - x) + f[clamp(i + 1, 0, f.length - 1)] * x); }
  return out;
}
const linMonthly = (arr) => { const out = new Float64Array(arr.length * 12); for (let m = 0; m < out.length; m++) { const p = (m - 5.5) / 12, i = Math.floor(p), f = p - i; const a = arr[clamp(i, 0, arr.length - 1)], b = arr[clamp(i + 1, 0, arr.length - 1)]; out[m] = a + (b - a) * f; } return out; };

const MH = { cls: {} };
for (const [seg, [from, e]] of Object.entries(SG.SHAPES_LIKE)) {
  const own = SG.SHAPES[seg] || {}, a = SG.SHAPES[seg] = {};
  for (const [y, sh] of Object.entries(SG.SHAPES[from])) a[y] = sh.map(x => Math.pow(x, e));
  Object.assign(a, own);
}
for (const c of SG.CLASSES) {
  let spot = c.spot, tc1 = c.tc1, nb = c.nb;
  if (spot === 'LNG') {
    const tm = SG.LNG_TECH[c.tech];
    spot = SG.LNG.spot.map((v, i) => v * tm[i]); tc1 = SG.LNG.tc1.map((v, i) => v * tm[i]); nb = SG.LNG.nb.map(v => v * SG.LNG_TECH.nb[c.tech]);
  }
  if (!spot) spot = tc1; // containers: charter market only
  const shapes = SG.SHAPES[c.seg] || null, season = SG.SEASON[c.seg] || null;
  const spotM = toMonthly(spot, shapes, season, SG.AMP[c.id]);
  MH.cls[c.id] = { spot: spotM, tc1: c.seg === 'box' ? toMonthly(tc1, shapes, null, SG.AMP[c.id]) : tcMonthly(tc1, spot, spotM, shapes, SG.TC_FOLLOW[c.seg]), nb: toMonthly(nb, null, null) };
  // long-run (real, 2020 $) mean of the 1-year TC and newbuild price
  const realTc = tc1.map((v, i) => v / SG.HIST.opexIdx[i]).sort((a, b) => a - b);
  const realNb = nb.map((v, i) => v / SG.HIST.opexIdx[i]).sort((a, b) => a - b);
  c.lrBase = SG.LR[c.id] || realTc[Math.floor(realTc.length / 2)];
  c.nbBase = realNb[Math.floor(realNb.length / 2)];
  c.run = SG.runDay(c, c.nbBase);
}
const vl = SG.HIST.vlsfo.map((v, i) => v == null ? SG.HIST.hsfo[i] : v);
MH.hsfo = toMonthly(SG.HIST.hsfo, SG.SHAPES.hsfo, null);
MH.vlsfo = toMonthly(vl, Object.assign({}, SG.SHAPES.hsfo, SG.SHAPES.vlsfo), null);
MH.scrap = toMonthly(SG.HIST.scrap, null, null);
MH.libor = linMonthly(SG.HIST.libor);
for (const [y, sh] of Object.entries(SG.SHAPES.libor)) { const i = y - SG.Y0, mu = mean(sh); for (let k = 0; k < 12; k++) MH.libor[i * 12 + k] = SG.HIST.libor[i] * sh[k] / mu; }
MH.margin = linMonthly(SG.HIST.margin); MH.opexIdx = linMonthly(SG.HIST.opexIdx); MH.maxLtv = linMonthly(SG.HIST.maxLtv); MH.eua = linMonthly(SG.HIST.eua);
MH.ob = {};
for (const [seg, pts] of Object.entries(SG.ORDERBOOK)) {
  const ys = Object.keys(pts).map(Number).sort((a, b) => a - b);
  MH.ob[seg] = new Float64Array(NM).map((_, m) => { const y = SG.Y0 + m / 12; let a = ys[0]; for (const k of ys) if (k <= y) a = k; const b = ys.find(k => k > y) ?? a; const f = b === a ? 0 : (y - a) / (b - a); return pts[a] + (pts[b] - pts[a]) * f; });
}
SG.MH = MH;

// ---- market state ----
const M = SG.Market = {};
// (what differs from segment to segment is in SG.DYN and SG.SVOL)
M.P = { cap: 10, scrExp: 0.8, scrCap: 2.0, speed: 0.1, lead0: 20, leadK: 26 };
const GLOBALS = ['hsfo', 'vlsfo', 'scrap', 'libor', 'margin', 'opexIdx', 'maxLtv', 'eua'];

M.init = (G, startDay, mode) => {
  const sm = mode === 'hist' ? Math.max(NM, SG.monthIdx(startDay)) : SG.monthIdx(startDay);
  G.mk = { simStart: sm, sim: { cls: {}, g: {} }, fund: {}, macro: 0, segShock: {}, events: [], noise: {}, gx: { b: 0, s: 0, sp: 0 }, cur: {}, evLog: [], seen: [] };
  for (const c of SG.CLASSES) { G.mk.sim.cls[c.id] = { spot: [], tc1: [], nb: [], u: [], fleet: [], ob: [], v: [], t: [] }; G.mk.noise[c.id] = { s: 0, t: 0 }; }
  for (const k of GLOBALS) G.mk.sim.g[k] = [];
  for (const s of Object.keys(SG.SEGMENTS)) G.mk.segShock[s] = 0;
  M.ensure(G, SG.monthIdx(startDay) + 1);
  M.daily(G, startDay);
};

// a class added to the game after a save was made: its market takes the course of the next smaller one of its segment
M.adopt = G => {
  for (const c of SG.CLASSES) {
    if (G.mk.sim.cls[c.id]) continue;
    const o = SG.CLASSES.filter(x => x.seg === c.seg && G.mk.sim.cls[x.id]).pop(), a = G.mk.sim.cls[o.id], kr = c.lrBase / o.lrBase, kn = c.nbBase / o.nbBase, cp = x => JSON.parse(JSON.stringify(x));
    const n = G.mk.sim.cls[c.id] = cp(a); for (const k of ['spot', 'tc1']) n[k] = a[k].map(v => v * kr); n.nb = a.nb.map(v => v * kn); G.mk.noise[c.id] = { s: 0, t: 0 };
    if (G.mk.fund[o.id]) { const f = G.mk.fund[c.id] = cp(G.mk.fund[o.id]); f.nb *= kn; if (f.w0) { const m = G.mk.cur.m; f.w0 *= SG.Miles.days(G, c.id, m) / SG.Miles.days(G, o.id, m); } }
    const q = cp(G.mk.cur[o.id]); delete q._p; q.spot *= kr; q.tc1 *= kr; q.nb *= kn; q.lr *= kr; q.be = (q.nb * 0.0897 * 1000) / 365 + c.run * G.mk.cur.opexIdx / 1000; G.mk.cur[c.id] = q;
  }
};

// month value getters (history for months before simStart, simulation after)
const histG = (k, m) => MH[k][clamp(m, 0, NM - 1)];
M.g = (G, k, m) => m < G.mk.simStart ? histG(k, m) : G.mk.sim.g[k][m - G.mk.simStart];
M.c = (G, id, k, m) => m < G.mk.simStart ? MH.cls[id][k][clamp(m, 0, NM - 1)] : G.mk.sim.cls[id][k][m - G.mk.simStart];
M.obRatio = (G, seg, m) => m < G.mk.simStart ? MH.ob[seg][clamp(m, 0, NM - 1)] : mean(SG.CLASSES.filter(c => c.seg === seg).map(c => G.mk.sim.cls[c.id].ob[m - G.mk.simStart]));
// long-run rate in 2020 money. LNG carriers: that of the best design of the day x how the older design compares in that year
const LNGB = SG.LNG_TECH.x2.map(v => SG.LR.LNG174 / v);
M.lrBase = (id, m) => {
  const c = SG.CLASS[id]; if (c.seg !== 'lng' || c.tech === 'x2') return c.lrBase;
  const p = clamp((m - 5.5) / 12, 0, LNGB.length - 1), i = Math.floor(p), f = p - i, at = k => LNGB[k] * SG.LNG_TECH[c.tech][k];
  return Math.max(c.lrBase, at(i) * (1 - f) + at(Math.min(i + 1, LNGB.length - 1)) * f);
};
M.lr = (G, id, m) => M.lrBase(id, m) * M.g(G, 'opexIdx', m);

// ---------- seasonality of the simulated market ----------
// The same monthly patterns as the replayed history (SG.SEASON, normalised to mean 1). They act on the steep part of the
// rate curve: the full pattern at the long-run rate, stronger in a tight market, fading out near the lay-up floor.
// The yearly average and the cycle behind it are unchanged: scrapping, ordering and 1-year rates look through the season.
// fl: the lay-up floor of a class, as a multiple of its long-run rate (small ships earn little more than their running costs, so they have less far to fall)
const DY = c => SG.DYN[c.seg], steep = c => SG.DYN[c.seg].k * SG.AMP[c.id];
for (const c of SG.CLASSES) c.floor = clamp(DY(c).fl * c.run / 1000 / c.lrBase, 0.08, 0.7);
const SEA = {}; for (const c of SG.CLASSES) { const a = SG.SEASON[c.seg]; if (a) SEA[c.id] = a.map(x => 1 + (x / mean(a) - 1) / (1 - c.floor)); }
// seasonal multiplier on the spot rate in month m, when the rate without season is r times the long-run rate
const moy = m => ((m % 12) + 12) % 12; // month of the year, also for months before January 2000
const seaOf = (c, m, r) => { const a = SEA[c.id]; return !a || r <= c.floor ? 1 : Math.min(M.P.cap, c.floor + a[moy(m)] * (r - c.floor)) / Math.min(M.P.cap, r); };
// the rate without season, from an observed one (hand-over from history)
const unSea = (c, m, r) => { const a = SEA[c.id]; return !a || r <= c.floor ? r : c.floor + (r - c.floor) / a[moy(m)]; };
// first month simulated with seasons (saves from before seasonality pick them up from their next simulated month)
const seaFrom = G => G.mk.seaFrom ?? G.mk.simStart + G.mk.sim.g.hsfo.length;
// spot rate, as a multiple of the long-run rate, at a given use of the fleet; and the use of the fleet a rate implies
const rateOf = (c, u) => c.floor + (1 - c.floor) * Math.exp(steep(c) * (u - 0.88));
const useOf = (c, r) => 0.88 + Math.log(Math.max(Math.min(M.P.cap - 0.05, r) - c.floor, 0.03) / (1 - c.floor)) / steep(c);
// a month simulated before each segment had its own market (saves from before that): one curve for all ships
const ratioIn = (G, c, m) => { const u = G.mk.sim.cls[c.id].u[m - G.mk.simStart]; return m < (G.mk.calM ?? (G.mk.cal ? 0 : Infinity)) ? 0.25 + 0.75 * Math.exp(20 * (u - 0.88)) : rateOf(c, u); };
// multiplier contained in an already simulated month (1 in replayed history)
const seaIn = (G, c, m) => m < seaFrom(G) ? 1 : seaOf(c, m, ratioIn(G, c, m));
// what the calendar does to a class, for display: [month index, change vs the yearly average] at the long-run rate
M.season = c => { const a = SG.SEASON[c.seg]; if (!a) return null; const mu = mean(a), hi = Math.max(...a), lo = Math.min(...a), at = v => a.map((x, i) => x === v ? i : -1).filter(i => i >= 0); return { hi: hi / mu - 1, lo: lo / mu - 1, hiM: at(hi), loM: at(lo) }; };

// utilisation in month m: simulated, or implied by the replayed rate
M.rateOf = (id, u) => rateOf(SG.CLASS[id], u);
M.uOf = (G, id, m) => { const c = SG.CLASS[id]; return m < G.mk.simStart ? useOf(c, M.c(G, id, 'spot', m) / M.lr(G, id, m)) : m < (G.mk.calM ?? (G.mk.cal ? 0 : Infinity)) ? useOf(c, ratioIn(G, c, m)) : G.mk.sim.cls[id].u[m - G.mk.simStart]; };
M.ensure = (G, m) => { while (G.mk.simStart + G.mk.sim.g.hsfo.length <= m) simStep(G); };

// The Red Sea was closed to most ships when the replayed history ends (and from late 2023): a simulation that starts then inherits the closure,
// with its detours, until it ends some months later. The length depends on the game's seed only.
function inherit(G) {
  const m0 = G.mk.simStart; if (m0 < 288 || G.mk.events.some(e => e.id === 'redsea')) return;
  const rest = clamp(Math.round((m0 < 300 ? 16 : 10) + 5 * SG.Routes.gauss(SG.Routes.seed(G), 'redsea', 0)), 5, 28);
  const e = { id: 'redsea', m: m0 - 2, a: 1, dur: rest + 2, d: SG.dayOf(2023, 10, 19), end: SG.dayOf(SG.Y0 + Math.floor(m0 / 12), m0 % 12, 1) + Math.round(rest * 30.4), on: 1 };
  M.evHist(G).push(past(e)); G.mk.events.push(e); (G.mk.seen || (G.mk.seen = [])).push(e.id);
}
function initFund(G) {
  const m0 = G.mk.simStart, y = SG.Y0 + Math.floor(m0 / 12);
  inherit(G);
  for (const c of SG.CLASSES) {
    const lrAt = m => M.lrBase(c.id, m) * histG('opexIdx', m), prevSpot = M.c(G, c.id, 'spot', m0 - 1);
    const r = Math.min(unSea(c, m0 - 1, prevSpot / lrAt(m0 - 1)), M.P.cap - 0.05), u = useOf(c, r);
    const ob = MH.ob[c.seg][clamp(m0 - 1, 0, NM - 1)];
    // the existing orderbook delivers over ~4.5 years: ramping up through the first year, then tapering
    const wt = k => k < 54 ? Math.min(1, (k + 4) / 16) * (1 - 0.5 * k / 54) : 0;
    const pipe = new Array(60).fill(0); let w = 0; for (let k = 0; k < 60; k++) w += wt(k); for (let k = 0; k < 60; k++) pipe[k] = ob * wt(k) / w;
    const hist = []; for (let k = 12; k >= 1; k--) hist.push(unSea(c, m0 - k, M.c(G, c.id, 'spot', m0 - k) / lrAt(m0 - k)));
    // demand is set so the first simulated month reproduces the implied utilisation after that month's
    // deliveries, scrapping and speed response: otherwise the hand-over from history jumps
    const P = M.P, avg6 = mean(hist.slice(-6)), speedUp = 1 + P.speed * Math.tanh(Math.log(Math.max(avg6, 0.05)));
    const scr0 = (DY(c).scr / 12) * clamp(Math.pow(1 / Math.max(avg6, 0.05), P.scrExp), 0.45, P.scrCap), S1 = 1 + pipe[0] - scr0;
    // w0: ship-days per tonne at the hand-over; from then on longer or shorter hauls move the demand for ships
    const D = u * S1 * speedUp / Math.exp(SG.SEGMENTS[c.seg].g / 12) / (scenF(G, m0, 'd', c) * scenF(G, m0, 'q', c));
    const f = G.mk.fund[c.id] = { D, d0: D, w0: SG.Miles.days(G, c.id, m0), S: 1, pipe, x: 0, hist, nb: M.c(G, c.id, 'nb', m0 - 1) };
    startTc(c, f, r, M.c(G, c.id, 'tc1', m0 - 1) / lrAt(m0 - 1));
  }
  void y; G.mk.cal = 2;
  G.mk.gx = { b: 0, s: 0, sp: 0 };
  G.mk.ltv0 = histG('maxLtv', m0 - 1);
}

// ---------- world-event scenarios (js/scenarios.js) ----------
// Base chance of a new scenario each simulated month, scaled by the game's world-event setting.
M.EV_RATE = 0.06;
// Saves from before the scenario catalogue hold events as { k, segs, amp, dur, m }: they keep working.
const LEGACY = { recession: 1, canal: 1, storage: 1, winter: 1, stimulus: 1, tradewar: 1, sanctions: 1, congestion: 1 };
// product of (1 + effect x size x monthly profile) over active scenarios, for a class-keyed or numeric effect
const scenF = (G, m, key, c) => {
  let f = 1;
  for (const e of G.mk.events) {
    const sc = e.id && SG.SCEN[e.id]; if (!sc) continue;
    const v = sc.eff[key]; if (v == null) continue;
    const x = c ? SG.scenPick(v, c) : v; if (!x) continue;
    const p = SG.scenProf(e, m); if (p) f *= 1 + x * (e.a || 1) * p;
  }
  return Math.max(0.05, f);
};
const scenSum = (G, m, key) => { let s = 0; for (const e of G.mk.events) { const sc = e.id && SG.SCEN[e.id]; if (sc && sc.eff[key]) s += sc.eff[key] * (e.a || 1) * SG.scenProf(e, m); } return s; };
const evMult = (G, c, m) => {
  let f = 1;
  for (const e of G.mk.events) {
    if (e.id || !LEGACY[e.k] || (e.segs !== '*' && !e.segs.includes(c.seg))) continue;
    const t = m - e.m; if (t < 0 || t > e.dur + 3) continue;
    f *= 1 + e.amp * (t < 2 ? (t + 1) / 3 : t <= e.dur ? 1 : (e.dur + 3 - t) / 3);
  }
  return f * scenF(G, m, 'd', c);
};
// a scenario that ends others (a ceasefire, a peace deal) cuts them short: their effects fade out over three months
const endOthers = (G, sc, m, d) => {
  if (!sc.ends) return;
  for (const e of G.mk.events) if (e.id && sc.ends.includes(e.id) && m - e.m <= e.dur + 3) { e.dur = Math.max(0, Math.min(e.dur, m - e.m)); e.end = Math.min(e.end, d); }
  for (const e of M.evHist(G)) if (sc.ends.includes(e.id) && m >= e.m) e.dur = Math.min(e.dur, m - e.m);
};
// every scenario of this game with its start month, size and length, also the ones that are over (regional and cargo markets are worked out from it)
// (games saved before this list existed start it with the events that are still running)
const past = e => ({ id: e.id, d: e.d, m: e.m, a: +(e.a || 1).toFixed(3), dur: e.dur });
M.evHist = G => G.mk.past || (G.mk.past = G.mk.events.filter(e => e.id && SG.SCEN[e.id]).map(past));
// scenarios that may start in month m: not already running, not blocked by a running one of the same group, not a
// one-off that already happened, not before their earliest year (future scenarios), in their season (weather, harvests), and with any prerequisite running
const eligible = (G, m, forced) => {
  const live = G.mk.events.filter(e => e.id && m - e.m <= e.dur + 3), on = new Set(live.filter(e => m - e.m <= e.dur).map(e => e.id));
  const ids = new Set(live.map(e => e.id)), grps = new Set(live.map(e => SG.SCEN[e.id] && SG.SCEN[e.id].grp).filter(Boolean));
  const seen = G.mk.seen || [], yr = SG.Y0 + Math.floor(m / 12);
  return s => !ids.has(s.id) && (forced || !(s.grp && grps.has(s.grp))) && !(s.once && seen.includes(s.id)) && (forced || !s.y0 || yr >= s.y0) && (forced || !s.mo || s.mo.includes(m % 12 + 1)) && (!s.needs || s.needs.some(n => on.has(n)));
};
// pick and start a scenario in simulated month m
const startScenario = (G, m) => {
  const ok = eligible(G, m), pool = SG.SCENARIOS.filter(ok);
  if (!pool.length) return null;
  const sc = SG.wpick(G, pool, s => s.mo ? s.p * 12 / s.mo.length : s.p), seen = G.mk.seen || (G.mk.seen = []);
  const a = 0.75 + 0.5 * SG.rand(G), dur = Math.max(1, Math.round(sc.dur * (0.75 + 0.5 * SG.rand(G))));
  const d = SG.dayOf(SG.Y0 + Math.floor(m / 12), m % 12, 1) + Math.floor(25 * SG.rand(G));
  const e = { id: sc.id, m, a, dur, d, end: d + Math.round(dur * 30.4) };
  endOthers(G, sc, m, d); M.evHist(G).push(past(e));
  G.mk.events.push(e); seen.push(sc.id); G.mk.evLog.push({ d, id: sc.id });
  return e;
};
// sandbox: the player starts a scenario now (scenario library). Operations feel it from today; the market from the
// next month still to be simulated, which is also when its one-off effects apply.
// (the sandbox ignores the earliest year, the season and the group rule, but not prerequisites or one-offs)
M.canForce = (G, id) => G.mk.cur.m >= G.mk.simStart && !!SG.SCEN[id] && eligible(G, G.mk.cur.m, true)(SG.SCEN[id]);
M.forceScenario = (G, id) => {
  const sc = SG.SCEN[id]; if (!sc || !M.canForce(G, id)) return null;
  const m = G.mk.simStart + G.mk.sim.g.hsfo.length;
  const e = { id, m, a: 1, dur: sc.dur, d: G.day, end: G.day + Math.round(sc.dur * 30.4) + 15, forced: true };
  endOthers(G, sc, G.mk.cur.m, G.day); M.evHist(G).push(past(e));
  G.mk.events.push(e); (G.mk.seen || (G.mk.seen = [])).push(id);
  const lg = G.mk.evLog, i = lg.findIndex(x => x.d != null && x.d > G.day); lg.splice(i < 0 ? lg.length : i, 0, { d: G.day, id });
  return e;
};

// the 1-year rate as a multiple of the long-run rate: q is the smoothed state of the market, y the gap of the quoted rate to it, which closes over some months
// (of a spot spike, only the part that is likely to last through the year counts)
const lasts = r => r * (1 - Math.pow(r, 12)) / (12 * (1 - r));
const tcOf = (c, f) => 0.97 * Math.exp(DY(c).tw * f.q + (c.basis === 'tc' ? 0 : lasts(DY(c).rho) * f.x) + f.y);
function startTc(c, f, r, tc) { f.q = Math.log(Math.max(r, c.floor)); f.y = 0; f.y = Math.log(tc / tcOf(c, f)); }
// a save from before each segment had its own market carries on from the rates it has: the demand for ships is restated on the new curve
function restate(G, m) {
  const k = m - G.mk.simStart;
  for (const c of SG.CLASSES) {
    const f = G.mk.fund[c.id], cs = G.mk.sim.cls[c.id], lr = M.lr(G, c.id, m - 1), n = Math.min(2, k); let r = 0;
    for (let i = 1; i <= n; i++) r += cs.spot[k - i] / seaIn(G, c, m - i) / M.lr(G, c.id, m - i) / n;
    r = clamp(r, c.floor + 0.02, M.P.cap - 0.05); const z = useOf(c, r) / cs.u[k - 1];
    f.D *= z; if (f.d0 != null) f.d0 *= z; f.x = 0; startTc(c, f, r, cs.tc1[k - 1] / lr);
  }
  G.mk.calM = m; G.mk.cal = 2;
}
// tankers share their shocks: refined products follow crude in part, and chemical tankers compete with product tankers for easy cargoes
const share = (o, a, b) => { const r = Object.assign({}, o); r.product = o.product + a * o.crude; r.chem = o.chem + b * r.product; return r; };

function simStep(G) {
  const k = G.mk.sim.g.hsfo.length, m = G.mk.simStart + k;
  if (k === 0) initFund(G); else if (G.mk.cal !== 2) restate(G, m);
  if (G.mk.mi0 == null) G.mk.mi0 = m; // first month with stored cargo volumes (later than simStart in saves from before tonne-miles)
  if (G.mk.seaFrom == null) G.mk.seaFrom = m;
  const S = G.mk.sim, rn = () => SG.randn(G);
  const prev = key => M.g(G, key, m - 1);
  // globals
  // world-event scenarios: a new one may start this month; one-off effects apply at once
  if (SG.rand(G) < M.EV_RATE * (G.evRate ?? 1)) startScenario(G, m);
  const starting = G.mk.events.filter(e => e.id && e.m === m && !e.on && SG.SCEN[e.id]);
  let opexM = 1, rateA = 0, marginA = 0, euaM = 1;
  for (const e of starting) {
    const f = SG.SCEN[e.id].eff, a = e.a || 1; e.on = 1;
    if (f.mac) G.mk.macro += f.mac * a;
    if (f.opex) opexM *= 1 + f.opex * a;
    if (f.rate) rateA += f.rate * a;
    if (f.margin) marginA += f.margin * a;
    if (f.eua) euaM *= 1 + f.eua * a;
  }
  const opexIdx = prev('opexIdx') * Math.pow(1.025, 1 / 12) * opexM;
  const gx = G.mk.gx;
  gx.b = 0.94 * gx.b + 0.065 * rn(); gx.s = 0.9 * gx.s + 0.06 * rn(); gx.sp = 0.85 * gx.sp + 0.12 * rn();
  const vls = 520 * opexIdx / 1.2 * Math.exp(gx.b) * scenF(G, m, 'fuel'), spread = clamp(clamp(110 * Math.exp(gx.sp), 40, 300) * scenF(G, m, 'spread'), 20, 480);
  S.g.opexIdx.push(opexIdx); S.g.vlsfo.push(vls); S.g.hsfo.push(Math.max(vls - spread, vls * 0.45));
  S.g.scrap.push(460 * opexIdx / 1.2 * Math.exp(gx.s + 0.15 * G.mk.macro * 10) * scenF(G, m, 'scrap'));
  S.g.libor.push(Math.max(0, prev('libor') + 0.04 * (3.2 - prev('libor')) + 0.1 * rn() + rateA));
  S.g.margin.push(clamp(prev('margin') + 0.02 * (2.4 - prev('margin')) + 0.03 * rn() + marginA, 1.2, 4.2));
  if (G.mk.ltv0 == null) G.mk.ltv0 = prev('maxLtv');
  S.g.maxLtv.push(clamp(G.mk.ltv0 + scenSum(G, m, 'ltv'), 0.35, 0.8));
  S.g.eua.push(Math.max(20, prev('eua') * Math.exp(0.004 + 0.05 * rn()) * euaM));
  G.mk.events = G.mk.events.filter(e => m - e.m <= e.dur + 3);
  G.mk.macro = 0.88 * G.mk.macro + 0.005 * rn();
  const sw = G.mk.segSwing || (G.mk.segSwing = {}), pulse = {}, qtr = Math.floor(moy(m) / 3), yardN = rn();
  for (const s of Object.keys(SG.SEGMENTS)) {
    const y = SG.DYN[s]; G.mk.segShock[s] = 0.5 * (G.mk.segShock[s] || 0) + y.sh * rn();
    sw[s] = y.sw[0] * (sw[s] || 0) + y.sw[1] * rn(); pulse[s] = rn();
  }
  const shocks = share(G.mk.segShock, 0.5, 0.3), swings = share(sw, 0.5, 0.3), pulses = share(pulse, 0.75, 0.5);
  pulses.product /= 1.25; pulses.chem /= Math.sqrt(1 + 0.25 * 1.5625);
  const globalOb = mean(SG.CLASSES.map(c => sum(G.mk.fund[c.id].pipe) / G.mk.fund[c.id].S));
  const P = M.P;
  for (const c of SG.CLASSES) {
    const f = G.mk.fund[c.id], sg = SG.SEGMENTS[c.seg], y = DY(c), cs = S.cls[c.id];
    const lr = M.lrBase(c.id, m) * opexIdx;
    for (const e of starting) {
      // one-off supply effects: ships leave (or rejoin) the trading fleet, orders are cancelled or slip
      const one = SG.SCEN[e.id].eff, fa = e.a || 1;
      const fl = SG.scenPick(one.fleet, c), cn = SG.scenPick(one.cancel, c), dl = Math.round(SG.scenPick(one.delay, c) * fa);
      if (fl) f.S *= 1 + fl * fa;
      if (cn) f.pipe = f.pipe.map(x => x * (1 - Math.min(0.9, cn * fa)));
      if (dl > 0) { const tail = sum(f.pipe.slice(60 - dl)); f.pipe = new Array(dl).fill(0).concat(f.pipe.slice(0, 60 - dl)); f.pipe[59] += tail; }
    }
    f.D *= Math.exp(sg.g / 12 + sg.beta * G.mk.macro * 0.35 + shocks[c.seg] + 0.003 * rn());
    const avg6 = mean(f.hist.slice(-6)), avg12 = mean(f.hist);
    const del = f.pipe.shift(); f.pipe.push(0);
    const ob = sum(f.pipe) / f.S;
    const scr = f.S * (y.scr / 12) * clamp(Math.pow(1 / Math.max(avg6, 0.05), P.scrExp), 0.45, P.scrCap) * scenF(G, m, 'demo', c);
    f.S = f.S + del - scr;
    // the more ships of the kind are on order against a normal order book, the more owners and yards hold back
    const norm = (sg.g + y.scr) * (P.lead0 + y.lead) / 12, yardBrake = clamp(1.1 - 1.8 * Math.max(0, ob - norm * 1.1), 0.15, 1.1);
    const orderRate = (sg.g + y.scr) / 12 * clamp(Math.pow(avg12, y.oe), 0.15, y.oc) * yardBrake * scenF(G, m, 'ord', c);
    const lead = Math.round(P.lead0 + y.lead + P.leadK * clamp(globalOb - 0.1, 0, 0.6));
    for (let j = -3; j <= 3; j++) f.pipe[clamp(lead + j, 1, 59)] += f.S * orderRate / 7;
    const speedUp = 1 + P.speed * Math.tanh(Math.log(Math.max(avg6, 0.05)));
    // demand for ships: cargo (its trend and cycle x events) x ship-days per tonne against the reference x ships tied up
    if (f.w0 == null) { f.w0 = SG.Miles.days(G, c.id, m, true); f.d0 = f.D; } // saves from before tonne-miles: today's hauls without events are the reference
    const vol = evMult(G, c, m), u = f.D * vol * scenF(G, m, 'q', c) * SG.Miles.days(G, c.id, m) / f.w0 / (f.S * speedUp) * Math.exp(swings[c.seg]);
    (cs.v || (cs.v = [])).push(+(f.D / f.d0 * vol).toFixed(5)); (cs.t || (cs.t = [])).push(+(f.D / f.d0).toFixed(5));
    const ratio = Math.min(P.cap, rateOf(c, u)), target = lr * ratio, sv = SG.SVOL[c.id];
    // surprises are larger when ships are short; most of one is shared by the whole segment
    f.x = y.rho * f.x + sv * y.qv[qtr] * clamp(0.8 + 0.2 * ratio, 0.8, 1.4) * (0.85 * pulses[c.seg] + 0.527 * rn());
    let spot = target * Math.exp(f.x - 0.5 * sv * sv / (1 - y.rho * y.rho));
    f.hist.push(spot / lr); if (f.hist.length > 12) f.hist.shift();
    f.q += y.ta * (Math.log(ratio) - f.q); f.y = 0.85 * f.y + y.ts * rn();
    const tc1 = lr * tcOf(c, f);
    if (c.basis === 'tc') spot = tc1;
    else spot *= seaOf(c, m, ratio);
    const nbT = c.nbBase * opexIdx * Math.pow(clamp(avg12, 0.3, 4), 0.22) * (1 + 0.6 * (globalOb - 0.2));
    f.nb = f.nb * Math.exp(0.08 * Math.log(nbT / f.nb) + 0.018 * yardN + 0.012 * rn());
    cs.spot.push(spot); cs.tc1.push(tc1); cs.nb.push(f.nb * scenF(G, m, 'nb', c)); cs.u.push(u); cs.fleet.push(f.S); cs.ob.push(sum(f.pipe) / f.S);
  }
}
function sum(a) { let s = 0; for (const x of a) s += x; return s; }

// ---- daily values ----
const interpM = (get, d) => { const t = SG.ymd(d); const dim = new Date(Date.UTC(t.y, t.m + 1, 0)).getUTCDate(); const pm = SG.monthIdx(d) + (t.day - 0.5) / dim - 0.5; const a = Math.floor(pm), f = pm - a; return get(a) * (1 - f) + get(a + 1) * f; };

M.daily = (G, d) => {
  const m = SG.monthIdx(d);
  M.ensure(G, m + 1);
  const cur = G.mk.cur;
  cur.d = d; cur.m = m;
  for (const k of GLOBALS) cur[k] = interpM(mm => M.g(G, k, mm), d);
  cur.comp = m < 240 ? cur.hsfo : cur.vlsfo; // compliant fuel: 3.5% S before 2020, 0.5% S from 2020
  cur.mgo = m < 240 ? cur.hsfo * 1.65 : cur.vlsfo * 1.4;
  // buyers and sellers of ships have moods of their own: prices drift up to a tenth or so away from what earnings and yards suggest
  for (const s of Object.keys(SG.SEGMENTS)) { const n = G.mk.noise['$' + s] || (G.mk.noise['$' + s] = { v: 0 }); n.v += -0.0025 * n.v + 0.0042 * SG.randn(G); }
  for (const c of SG.CLASSES) {
    const n = G.mk.noise[c.id], sd = SG.SVOL[c.id] * 0.4;
    n.s += -0.1 * n.s + sd * Math.sqrt(0.2) * SG.randn(G);
    n.t += -0.06 * n.t + 0.02 * Math.sqrt(0.12) * SG.randn(G);
    const spot = interpM(mm => M.c(G, c.id, 'spot', mm), d) * Math.exp(n.s);
    const tc1 = interpM(mm => M.c(G, c.id, 'tc1', mm), d) * Math.exp(n.t);
    const nb = interpM(mm => M.c(G, c.id, 'nb', mm), d);
    const lr = M.lrBase(c.id, m) * cur.opexIdx;
    const be = (nb * 0.0897 * 1000) / 365 + c.run * cur.opexIdx / 1000;
    cur[c.id] = { spot: c.basis === 'tc' ? tc1 : spot, tc1, nb, lr, be, sea: c.basis === 'tc' ? 1 : interpM(mm => seaIn(G, c, mm), d), day: c.basis === 'tc' ? 1 : Math.exp(n.s) };
  }
};

// Expected monthly earnings path ($000/day, k months ahead). Spot pulls the first few months; beyond that
// earnings revert towards a long-term anchor (blend of long-run rate and newbuild breakeven) over ~2 years.
// The starting level is solved so the 12-month average equals the quoted 1-year time-charter rate, which keeps
// period rates and FFA prices consistent with each other. The path is free of seasons; M.tc and M.forward add them.
const TAU = id => SG.DYN[SG.CLASS[id].seg].tau, SPOTK = id => -1 / Math.log(SG.DYN[SG.CLASS[id].seg].rho);
const pathOf = (G, id) => {
  const q = G.mk.cur[id]; if (q._p) return q._p;
  const c = SG.CLASS[id], longW = (c.seg === 'lng' || c.seg === 'box') ? 0.55 : 0.4;
  const la = (1 - longW) * Math.log(q.lr) + longW * Math.log(q.be), ls = q.spot / (q.sea || 1) / (q.day || 1), lt = Math.log(q.tc1);
  const tau = TAU(id), sk = SPOTK(id), avg12 = lx => { let s = 0; for (let k = 0; k < 12; k++) { const t = k + 0.5, v = Math.exp(la + (lx - la) * Math.exp(-t / tau)); s += v + (ls - v) * Math.exp(-t / sk); } return s / 12; };
  let lo = lt - 2.5, hi = lt + 2.5;
  for (let i = 0; i < 28; i++) { const mid = (lo + hi) / 2; if (avg12(mid) < q.tc1) lo = mid; else hi = mid; }
  return (q._p = { la, lx: (lo + hi) / 2, ls });
};
M.expect = (G, id, t) => { const p = pathOf(G, id), v = Math.exp(p.la + (p.lx - p.la) * Math.exp(-t / TAU(id))); return v + (p.ls - v) * Math.exp(-t / SPOTK(id)); };

// expected seasonal multiplier in calendar month m, given the expected rate without season
const seaExp = (G, id, m, v) => m < seaFrom(G) ? 1 : seaOf(SG.CLASS[id], m, v / G.mk.cur[id].lr);

// Time-charter rate for a period in years ($000/day): average expected earnings less a small term discount.
// Over whole years the seasons cancel out; a short charter is dearer when it covers the busy months.
M.tc = (G, id, years) => {
  const q = G.mk.cur[id], cur = G.mk.cur, sea = cur.m >= seaFrom(G) && !!SEA[id];
  const day = SG.ymd(cur.d).day / 30.4; // share of the current month gone: month k of the charter straddles two calendar months
  const at = (k, v) => sea ? (1 - day) * seaExp(G, id, cur.m + k, v) + day * seaExp(G, id, cur.m + k + 1, v) : 1;
  const n = Math.max(1, Math.round(years * 12)); let s = 0;
  for (let k = 0; k < n; k++) { const v = M.expect(G, id, k + 0.5); s += v * at(k, v); }
  return s / n * (1 - 0.012 * Math.max(0, years - 1));
};

// Ship valuation ($m): blend of earnings DCF and depreciated replacement cost, floored at scrap
M.value = (G, id, age, cond = 85, extra = {}) => {
  const c = SG.CLASS[id], q = G.mk.cur[id], cur = G.mk.cur;
  const scrapV = c.ldt * cur.scrap / 1e6;
  // buyers credit most, not all, of the years a life-extension refit added; the refit also winds back running costs
  const life = c.life + (extra.ext || 0) * 0.7, young = extra.rejuv || 0;
  const rem = life - age;
  if (rem <= 0.3) return scrapV;
  const r = 0.08 + Math.max(0, cur.libor - 3) * 0.005;
  const tc3 = M.tc(G, id, 3);
  const lrExp = Math.exp(0.55 * Math.log(q.lr) + 0.45 * Math.log(tc3));
  let dcf = 0, k = 1;
  for (; k <= Math.ceil(rem); k++) {
    const frac = Math.min(1, rem - (k - 1));
    const e = lrExp + (q.tc1 - lrExp) * Math.pow(DY(c).vp, k - 1);
    const opex = c.run * cur.opexIdx / 1000 * (1 + 0.012 * (age - young + k));
    dcf += Math.max(e - opex, -0.3 * opex) * 355 * frac / 1000 / Math.pow(1 + r, k);
  }
  dcf += scrapV / Math.pow(1 + r, rem);
  const repl = q.nb * Math.pow(Math.max(0, 1 - age / life), 1.15) + scrapV * age / life;
  let v = Math.max(scrapV, 0.55 * dcf + 0.45 * repl);
  v *= clamp(0.86 + 0.14 * cond / 85, 0.8, 1.03);
  if (extra.eco === false && SG.yearOf(cur.d) >= 2013) v *= 0.95;
  if (extra.scrubber && cur.m >= 228) v *= 1.02;
  v *= M.valMult(G, c) * Math.exp((G.mk.noise['$' + c.seg] || { v: 0 }).v);
  // an owner close to the end of a ship's life can refit her and trade on, and buyers pay for most of that chance
  if (rem < 4 && !extra.raw && (extra.ext || 0) <= 7 && SG.E.lifexCost) {
    const w = M.value(G, id, age, Math.max(cond, 85), Object.assign({}, extra, { raw: true, ext: (extra.ext || 0) + 3, rejuv: young + 3 }));
    v = Math.max(v, w - (1.3 * SG.E.lifexCost(G, { cls: id }, 'light', 'CN').total / 1e6 + 1.5 * c.dd * cur.opexIdx));
  }
  return Math.max(scrapV, v);
};

// Forward (FFA) price for the average spot over months [m1, m2] ahead
// How far the spot index has moved over h months in the 2000-2025 record: the standard deviation of the log change.
// Charter terms use it to price floors, ceilings, profit shares and extension options. M.volAt is the spread
// expected h months ahead from today: part of a move is predictable (rates revert), so it is less than the raw record.
const VOLH = [1, 2, 3, 6, 9, 12, 18, 24, 36, 48, 60, 84, 120], volC = {};
const volCurve = id => volC[id] || (volC[id] = (() => {
  const a = MH.cls[id].spot.map(v => v > 0 && isFinite(v) ? Math.log(v) : null); let last = 0.1;
  return VOLH.map(h => { let s = 0, n = 0; for (let i = 0; i + h < a.length; i++) if (a[i] != null && a[i + h] != null) { const d = a[i + h] - a[i]; s += d * d; n++; } if (n > 10) last = Math.sqrt(s / n); return last; });
})());
M.volAt = (id, h) => {
  const v = volCurve(id); h = clamp(h, 0.25, VOLH[VOLH.length - 1]);
  let i = 0; while (i < VOLH.length - 2 && VOLH[i + 1] < h) i++;
  const f = clamp((h - VOLH[i]) / (VOLH[i + 1] - VOLH[i]), 0, 1), sd = h < VOLH[0] ? v[0] * Math.sqrt(h) : v[i] + (v[i + 1] - v[i]) * f;
  return sd * Math.sqrt(0.5 + 0.5 * Math.exp(-h / 12));
};
M.forward = (G, id, mFrom, mTo) => {
  let s = 0, n = 0;
  for (let k = mFrom; k <= mTo; k++) { const v = M.expect(G, id, k + 0.5); s += v * seaExp(G, id, G.mk.cur.m + k, v); n++; }
  return s / n * 1.01;
};

// ---------- scenario effects on operations (charters, ports, insurance, finance) ----------
// Recomputed when the day or the event list changes. Operational effects run from the event's start day to its end day;
// value effects follow the monthly market profile.
let fxC = { G: null, k: '' };
M.fx = G => {
  const ev = G.mk.events, d = G.mk.cur.d, m = G.mk.cur.m, last = ev[ev.length - 1];
  const key = d + ':' + ev.length + ':' + (last ? last.m + (last.id || last.k) : '');
  if (fxC.G === G && fxC.k === key) return fxC.v;
  const v = { def: 1, psc: 1, ins: 1, crew: 1, toll: 1, bond: 0, pnav: 0, port: {}, wait: {}, risk: {}, lanes: [], val: [], live: [] };
  for (const e of ev) {
    const sc = e.id && SG.SCEN[e.id];
    if (!sc) { if (e.k === 'canal' && m - e.m >= 0 && m - e.m <= e.dur) v.risk.red = v.risk.hra = 2; continue; }
    const f = sc.eff, a = e.a || 1, pr = SG.scenProf(e, m);
    if (f.val && pr) v.val.push([f.val, a * pr]);
    if (d < e.d || d > e.end) continue;
    v.live.push(e);
    for (const k of ['def', 'psc', 'ins', 'crew', 'toll']) if (f[k]) v[k] *= Math.max(0.1, 1 + f[k] * a);
    if (f.bond) v.bond += f.bond * a;
    if (f.pnav) v.pnav += f.pnav * a;
    if (f.port) for (const [r, x] of Object.entries(f.port)) v.port[r] = (v.port[r] || 1) * (1 + x * a);
    if (f.wait) for (const [r, x] of Object.entries(f.wait)) v.wait[r] = (v.wait[r] || 0) + x * a;
    if (f.risk) for (const [t, l] of Object.entries(f.risk)) v.risk[t] = Math.max(v.risk[t] || 0, l);
    if (f.lanes) v.lanes.push(...f.lanes);
  }
  fxC = { G, k: key, v };
  return v;
};
M.valMult = (G, c) => { const L = M.fx(G).val; let f = 1; for (const [mp, x] of L) f *= 1 + SG.scenPick(mp, c) * x; return Math.max(0.3, f); };
M.wait = (G, port) => { const w = M.fx(G).wait, r = SG.PORTS[port] && SG.PORTS[port].region; return (w['*'] || 0) + (w[r] || 0); };
M.portMult = (G, port) => { const p = M.fx(G).port, r = SG.PORTS[port] && SG.PORTS[port].region; return (p['*'] || 1) * (p[r] || 1); };
// cargo-lane weight after scenario shifts in where cargoes come from and go to
M.laneW = (G, l) => {
  const L = M.fx(G).lanes; if (!L.length) return l[2];
  const a = SG.PORTS[l[0]].region, b = SG.PORTS[l[1]].region; let w = l[2];
  for (const [ra, rb, cg, x] of L) if ((ra === '*' || ra === a) && (rb === '*' || rb === b) && (cg === '*' || cg === l[3])) w *= x;
  return w;
};
// scenarios still shaping the market (operational, or fading out of the monthly profile)
M.liveScenarios = G => G.mk.events.filter(e => e.id && SG.SCEN[e.id] && G.day >= e.d && (G.day <= e.end || SG.scenProf(e, G.mk.cur.m) > 0));

M.histNews = (y0, y1) => SG.EVENTS.filter(e => { const y = +e[0].slice(0, 4); return y >= y0 && y <= y1; });
})();
