// Regional freight markets and main routes.
// A class has one world-average rate (js/market.js). Every loading region pays more or less than that, because ships and cargoes are never
// spread evenly: the premium drifts from week to week, follows the region's seasons and reacts to world events. The cargo-weighted average
// of all routes of a class is always the world rate, so regions shift earnings between routes but do not change the market as a whole.
// Nothing is stored: premiums are worked out from the game's seed, the calendar and the event log.
(function () {
const SG = window.SG, M = SG.Market, E = SG.E, X = SG.Routes = {}, K = 1000, clamp = SG.clamp;

// ---------- repeatable noise ----------
const mix = n => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
const keys = new Map();
const keyN = k => { let n = keys.get(k); if (n === undefined) { n = 2166136261; for (let i = 0; i < k.length; i++) n = Math.imul(n ^ k.charCodeAt(i), 16777619); keys.set(k, n); } return n; };
// a standard normal number that is always the same for a seed, a name and a step
X.gauss = (seed, key, i) => { const b = (Math.imul(seed, 0x9e3779b1) ^ keyN(key)) + Math.imul(i, 0x6d2b79f5); return (mix(b) + mix(b ^ 0x55555555) + mix(b + 0x3c6ef372) + mix(b ^ 0x1b873593) - 2) * 1.7320508; };
X.seed = G => { if (G.seed != null) return G.seed; return keyN(G.name + G.startDay + '/' + G.co.capital) >>> 0; };
// a slowly drifting value with standard deviation 1: rho is the share that survives one step
const N = 34; X.drift = (seed, key, i, rho) => { let s = 0, w = 1; for (let j = 0; j < N; j++) { s += w * X.gauss(seed, key, i - j); w *= rho; } return s * Math.sqrt(1 - rho * rho); };

// ---------- regions ----------
X.BASIN = { atl: 'Atlantic', ind: 'Indian Ocean and Middle East', pac: 'Pacific' };
X.REG = [
  ['usg', 'US Gulf and Caribbean', 'atl', ['US Gulf', 'Caribbean']], ['use', 'US East Coast', 'atl', ['US East Coast']], ['sam', 'South America East Coast', 'atl', ['Brazil']],
  ['nwe', 'North-West Europe and Baltic', 'atl', ['Northwest Europe', 'Baltic', 'North Sea']], ['med', 'Mediterranean and Black Sea', 'atl', ['Mediterranean', 'Black Sea']], ['waf', 'West Africa', 'atl', ['West Africa']],
  ['saf', 'South and East Africa', 'ind', ['South Africa', 'East Africa']], ['meg', 'Middle East Gulf and Red Sea', 'ind', ['Arabian Gulf', 'Red Sea']], ['ind', 'India', 'ind', ['West India', 'East India']],
  ['sea', 'South-East Asia', 'pac', ['Southeast Asia', 'Indonesia']], ['nea', 'China, Korea and Japan', 'pac', ['China', 'Korea', 'Japan']], ['aus', 'Australia', 'pac', ['West Australia', 'East Australia']], ['naw', 'North America West Coast', 'pac', ['US West Coast', 'Canada West Coast']],
].map(([id, name, basin, areas]) => ({ id, name, basin, areas }));
X.R = Object.fromEntries(X.REG.map(r => [r.id, r]));
const ofArea = {}; for (const r of X.REG) for (const a of r.areas) ofArea[a] = r.id;
X.regOf = port => ofArea[(SG.PORTS[port] || {}).region];

// ---------- main routes ----------
// the freight-index route that comes closest, where the industry has one
const CODE = { 'CAPE:PHE-QDO': 'C5', 'CAPE:TUB-QDO': 'C3', 'CAPE:PBV-RTM': 'C7', 'CAPE:TUB-RTM': 'C2', 'KMAX:NOL-QDO': 'P7', 'KMAX:SSZ-QDO': 'P8', 'VLCC:RTA-NGB': 'TD3C', 'VLCC:BNY-NGB': 'TD15', 'VLCC:CCH-NGB': 'TD22', 'VLCC:RTA-HOU': 'TD1',
  'SUEZ:BNY-RTM': 'TD20', 'SUEZ:NOV-AUG': 'TD6', 'AFRA:PRI-RTM': 'TD17', 'AFRA:NOV-AUG': 'TD19', 'AFRA:SUL-RTM': 'TD7', 'AFRA:PLC-HOU': 'TD9', 'AFRA:HOU-RTM': 'TD25', 'LR2:RTA-TYO': 'TC1', 'LR2:JUB-RTM': 'TC20', 'LR1:RTA-TYO': 'TC5',
  'MR:RTM-NYC': 'TC2', 'MR:HOU-RTM': 'TC14', 'MR:SIN-SYD': 'TC7', 'MR:ULS-SIN': 'TC11', 'MR:JUB-MBA': 'TC17', 'MR:HOU-SSZ': 'TC18', 'VLGC:RTA-TYO': 'BLPG1', 'VLGC:HOU-RTM': 'BLPG2', 'VLGC:HOU-TYO': 'BLPG3', 'LNG:GLD-TYO': 'BLNG1', 'LNG:SAB-RTM': 'BLNG2', 'LNG:SAB-TYO': 'BLNG3' };
// container trades: freight in $ per 40-foot box in a normal market (2020 money); the ship type that usually serves them
const BOX = [['SHA', 'RTM', 'Asia – North Europe', 'NPMX', 1750], ['SHA', 'ALG', 'Asia – Mediterranean', 'NPMX', 1950], ['SHA', 'LAX', 'Transpacific to the US West Coast', 'NPMX', 1850], ['SHA', 'NYC', 'Asia – US East Coast', 'NPMX', 3000], ['SHA', 'SSZ', 'Asia – South America East Coast', 'NPMX', 2300], ['SHA', 'JUB', 'Asia – Middle East Gulf', 'NPMX', 1300],
  ['RTM', 'NYC', 'Transatlantic westbound', 'PMAX', 2000], ['RTM', 'SSZ', 'North Europe – South America East Coast', 'PMAX', 1150], ['SHA', 'SYD', 'Asia – Australia', 'PMAX', 1350], ['SHA', 'SIN', 'Intra-Asia', 'FEED', 500], ['RTM', 'BNY', 'North Europe – West Africa', 'FEED', 1900], ['JED', 'MBA', 'Red Sea – East Africa', 'FEED', 1250]];
const lngCls = G => { const y = E.year(G); return y >= 2016 ? 'LNG174' : y >= 2006 ? 'LNG160' : 'LNG145'; };
const mkRoute = (G, key, cls, l) => ({ id: `${key}:${l[0]}-${l[1]}`, key, cls, seg: SG.CLASS[cls].seg, load: l[0], disch: l[1], cargo: l[3], w: l[2], code: CODE[`${key}:${l[0]}-${l[1]}`] || '', from: X.regOf(l[0]), to: X.regOf(l[1]) });
// all main routes that trade today, per segment
let lc = { k: '' };
X.list = (G, seg) => {
  const k = E.year(G) + '/' + lngCls(G); if (lc.k !== k) lc = { k };
  if (!lc.all) {
    lc.all = []; for (const c of SG.CLASSES) { if (c.seg === 'box' || (c.seg === 'lng' && c.id !== lngCls(G))) continue; for (const l of E.lanes(G, c.id)) lc.all.push(mkRoute(G, c.seg === 'lng' ? 'LNG' : c.id, c.id, l)); }
    for (const b of BOX) lc.all.push({ id: `BOX:${b[0]}-${b[1]}`, key: 'BOX', cls: b[3], seg: 'box', load: b[0], disch: b[1], cargo: 'containers', name: b[2], base: b[4], w: 1, code: '', from: X.regOf(b[0]), to: X.regOf(b[1]) });
    lc.by = Object.fromEntries(lc.all.map(r => [r.id, r]));
  }
  return seg && seg !== 'all' ? (lc[seg] = lc[seg] || lc.all.filter(r => r.seg === seg)) : lc.all;
};
X.get = (G, id) => { X.list(G); return lc.by[id] || null; };
X.regions = (G, seg) => { const on = new Set(X.list(G, seg).flatMap(r => [r.from, r.to])); return X.REG.filter(r => on.has(r.id)); };
X.touches = (r, reg) => !reg || r.from === reg || r.to === reg;

// ---------- regional premium ----------
// standard deviation of a region's premium, per segment
const SD = { dry: 0.17, crude: 0.14, product: 0.16, chem: 0.08, lpg: 0.09, lng: 0.13, box: 0.06 };
// regional seasons (Jan-Dec, %): harvests, rains and cyclones, winter demand
const SEAS = {
  dry: { sam: [-6, -2, 7, 10, 9, 7, 5, 2, -4, -8, -10, -10], usg: [2, 0, -3, -6, -7, -7, -5, 0, 7, 10, 8, 3], med: [-4, -5, -4, -5, -5, 0, 7, 10, 9, 4, 0, -5], aus: [-6, -8, -3, 0, 2, 4, 3, 1, 2, 2, 2, 1], sea: [-5, -4, 0, 2, 3, 3, 2, 2, 1, 0, -1, -3], naw: [2, 0, -2, -4, -5, -5, -4, 1, 6, 7, 4, 2] },
  crude: { meg: [3, 1, -1, -2, -3, -2, 0, 1, 1, 1, 2, 3], nwe: [8, 7, 2, -3, -6, -7, -6, -4, -2, 2, 5, 7], med: [5, 4, 0, -2, -3, -4, -3, -2, 0, 1, 3, 5], usg: [-2, -1, 1, 2, 2, 1, 0, -2, -2, 0, 1, 1] },
  product: { nwe: [1, 0, 2, 5, 6, 5, 2, -2, -5, -5, -4, -2], usg: [2, 1, -2, -4, -4, -3, 0, 2, 3, 3, 2, 2] },
  lng: { usg: [2, -3, -5, -4, -2, 0, 2, 4, 5, 4, 1, -2], aus: [4, 0, -3, -4, -3, 0, 2, 1, -1, 0, 2, 4], meg: [2, 0, -2, -2, 0, 2, 2, 0, -1, -1, 0, 2] },
};
const RISKREG = { red: { meg: 0.08, ind: 0.04 }, hra: { meg: 0.05, saf: 0.05 }, gog: { waf: 0.06 }, bsea: { med: 0.12 } };
// conflicts at a loading or discharging coast: fewer cargoes, but owners who still go there are paid for the danger
const DANGER = { hormuz: ['Arabian Gulf', 0.85], tankerwar: ['Arabian Gulf', 0.2], ukraine: ['Black Sea', 0.65], balticstandoff: ['Baltic', 0.35], islandblockade: ['China', 0.35] };
// what events did to a route in month m: more cargo from a region, port delays and war risk all lift its rates
const events = G => M.evHist(G);
X.events = events;
const evShift = (G, load, disch, cargo, m) => {
  let x = 0; const a = SG.PORTS[load].region, b = SG.PORTS[disch].region, reg = ofArea[a];
  for (const e of events(G)) {
    const p = SG.scenProf(e, m); if (!p) continue; const f = SG.SCEN[e.id].eff;
    if (f.lanes) for (const [ra, rb, cg, w] of f.lanes) if ((ra === '*' || ra === a) && (rb === '*' || rb === b) && (cg === '*' || cg === cargo)) x += 0.22 * p * Math.log(w);
    const dg = DANGER[e.id]; if (dg && (dg[0] === a || dg[0] === b)) x += dg[1] * p * (dg[0] === a ? 1 : 0.6);
    if (f.wait) x += 0.015 * p * Math.min(8, f.wait[a] || 0);
    if (f.risk) for (const t in f.risk) if (RISKREG[t]) x += p * f.risk[t] / 2 * (RISKREG[t][reg] || 0);
  }
  return clamp(x, -0.4, 0.6);
};
const RHO = 0.9; // half of a premium is gone after about six weeks
const wk = new Map(), weekly = (seed, key, w) => { const k = key + w; let v = wk.get(k); if (v === undefined) wk.set(k, v = X.drift(seed, key, w, RHO)); return v; };
const raw = (seed, seg, cls, load, w) => { const reg = X.regOf(load), sd = SD[seg]; return sd * (0.6 * weekly(seed, seg + X.R[reg].basin, w) + 0.7 * weekly(seed, seg + reg, w) + 0.38 * weekly(seed, cls + reg, w)); };
const season = (seg, reg, d) => { const a = SEAS[seg] && SEAS[seg][reg]; if (!a) return 0; const t = SG.ymd(d), p = t.m + (t.day - 15) / 30.4, i = Math.floor(p), f = p - i; return (a[(i + 12) % 12] * (1 - f) + a[(i + 13) % 12] * f) / 100; };
const memo = new Map(); let memoG = null, memoK = '';
// premium factor of every lane of a class on day d (1 = the world rate)
const lanesOf = (G, key) => key === 'BOX' ? BOX.map(b => [b[0], b[1], 1, 'containers']) : E.lanes(G, key === 'LNG' ? 'LNG174' : key);
const devs = (G, key, d) => {
  const seed = X.seed(G), sig = seed + ':' + G.startDay + ':' + events(G).length; if (memoG !== G || memoK !== sig) { memo.clear(); wk.clear(); memoG = G; memoK = sig; }
  const mk = key + ':' + d; let r = memo.get(mk); if (r) return r;
  const seg = key === 'BOX' ? 'box' : key === 'LNG' ? 'lng' : SG.CLASS[key].seg, lanes = lanesOf(G, key), w = Math.floor(d / 7), f = d / 7 - w, t = SG.ymd(d), pm = SG.monthIdx(d) + (t.day - 15) / 30.4, m = Math.floor(pm), g = pm - m, one = {};
  r = {}; let sw = 0, sx = 0;
  for (const l of lanes) {
    const rg = X.regOf(l[0]); one[rg] = one[rg] ?? raw(seed, seg, key, l[0], w) * (1 - f) + raw(seed, seg, key, l[0], w + 1) * f + season(seg, rg, d);
    const x = one[rg] + evShift(G, l[0], l[1], l[3], m) * (1 - g) + evShift(G, l[0], l[1], l[3], m + 1) * g + 0.035 * weekly(seed, key + l[0] + l[1], w), v = Math.exp(clamp(x, -0.6, 0.6));
    r[l[0] + l[1]] = v; sw += l[2]; sx += l[2] * v;
  }
  for (const k in r) r[k] = clamp(r[k] * sw / sx, 0.5, 1.9);
  if (memo.size > 4000) memo.clear(); if (wk.size > 60000) wk.clear(); memo.set(mk, r); return r;
};
const keyOf = cls => SG.CLASS[cls].seg === 'lng' ? 'LNG' : SG.CLASS[cls].seg === 'box' ? 'BOX' : cls;
// the premium factor for a cargo; lanes outside the main routes use the loading region's average
X.dev = (G, cls, load, disch, d = G.day) => { const r = devs(G, keyOf(cls), Math.floor(d)), v = r[load + disch]; if (v) return v; const reg = X.regOf(load), a = Object.entries(r).filter(([k]) => X.regOf(k.slice(0, 3)) === reg).map(e => e[1]); return a.length ? a.reduce((p, q) => p + q, 0) / a.length : 1; };
// the premium of a loading region for a segment: average of its routes, weighted by cargo
X.regDev = (G, seg, reg, d = G.day) => { let s = 0, w = 0; for (const r of X.list(G, seg)) if (r.from === reg) { const q = r.w * (SG.CLASS[r.cls].dwt || 1); s += q * X.dev(G, r.cls, r.load, r.disch, d); w += q; } return w ? s / w : null; };

// ---------- rates ----------
// the state of the world on a past or present day, as far as voyage costs need it
const past = (G, m) => {
  const day = SG.dayOf(SG.Y0 + Math.floor(m / 12), m % 12, 15), g = k => M.g(G, k, m), cur = { d: day, m, hsfo: g('hsfo'), vlsfo: g('vlsfo'), opexIdx: g('opexIdx'), eua: g('eua') }; cur.comp = m < 240 ? cur.hsfo : cur.vlsfo;
  return { day, mode: G.mode, mk: { simStart: G.mk.simStart, cur, events: events(G).filter(e => m >= e.m && m <= e.m + e.dur + 3).map(e => Object.assign({ end: e.d + e.dur * 30.4 }, e)) } };
};
const boxRate = (G, r, tc, idx, dv) => { const z = Math.min(3.6, tc / (SG.CLASS.NPMX.lrBase * idx)); return r.base * idx * (0.35 + 0.65 * Math.pow(z, 1.9)) * dv; };
const COMM = { ws: 0.0375, pt: 0.05, trip: 0.025 };
// voyage result of the average ship at earnings of tce $/day: total freight, $/t and the quoted rate
const price = (W, r, tce) => {
  const c = SG.CLASS[r.cls], mv = E.marketVoyage(W, r.cls, r.load, r.disch), qty = c.basis === 'ws' ? c.cap : Math.round(c.cap * 0.95), cm = COMM[c.basis] || 0.0375;
  const freight = (tce * mv.days + mv.costs) / (1 - cm), t = c.unit === 'cbm' ? qty * 0.45 : qty, perT = freight / t;
  return { mv, qty, t, freight, perT, rate: c.basis === 'ws' ? 100 * freight / qty / E.flatRate(W, mv.L) : c.basis === 'pt' ? freight / qty : tce, basis: c.basis, comm: freight * cm };
};
X.quote = (G, r) => {
  const dv = X.dev(G, r.cls, r.load, r.disch), q = G.mk.cur[r.cls];
  if (r.seg === 'box') { const rt = SG.route(r.load, r.disch, { suez: true, panama: E.panamaOk(G, SG.CLASS[r.cls]), avoid: new Set(E.defaultAvoid(G)) }) || SG.route(r.load, r.disch, { suez: true, panama: true }); return { dev: dv, tce: q.tc1 * K, rate: boxRate(G, r, G.mk.cur.NPMX.tc1, E.idx(G), dv), basis: 'box', nm: rt.nm, days: rt.nm / (SG.CLASS[r.cls].speed * 24 * 0.85), tags: rt.tags }; }
  const tce = q.spot * K * dv, p = price(G, r, tce); return Object.assign(p, { dev: dv, tce, nm: p.mv.L, days: p.mv.days, tags: p.mv.rt.tags });
};
X.fmt = (basis, v) => basis === 'box' ? '$' + Math.round(v / 10) * 10 + '/40 ft box' : E.fmtRate(basis, v);
// monthly history of a route: [earnings $/day, quoted rate]
X.month = (G, r, m) => {
  const d = SG.dayOf(SG.Y0 + Math.floor(m / 12), m % 12, 15), dv = X.dev(G, r.cls, r.load, r.disch, d);
  if (r.seg === 'box') return [M.c(G, r.cls, 'tc1', m) * K, boxRate(G, r, M.c(G, 'NPMX', 'tc1', m), M.g(G, 'opexIdx', m), dv)];
  const tce = M.c(G, r.cls, 'spot', m) * K * dv; return [tce, price(past(G, m), r, tce).rate];
};
// change of a route's earnings against the same day a month ago
X.change = (G, r) => { const m = G.mk.cur.m, a = X.quote(G, r), b = X.month(G, r, Math.max(0, m - 1)); return r.seg === 'box' ? a.rate / b[1] - 1 : a.tce / b[0] - 1; };

// ---------- ships on the routes ----------
// Counts competitors' and your own ships per region and route. Worked out once a day.
let sc = { k: '' };
X.ships = G => {
  const T = SG.Traffic, k = X.seed(G) + ':' + G.day + ':' + (G.rv && G.rv.cos ? G.rv.cos.length : 0) + G.ships.length; if (sc.k === k && sc.G === G) return sc;
  sc = { k, G, rt: {}, reg: {} }; if (!T) return sc; const S = T.S, add = (o, key, f) => { const x = o[key] || (o[key] = { load: 0, laden: 0, bal: 0, due: 0, open: 0 }); x[f]++; };
  const at = (seg, port, f) => { const g = X.regOf(port); if (g) add(sc.reg, seg + ':' + g, f); };
  for (const s of T.get(G).all) {
    if (s.hid) continue; const seg = SG.CLASS[s.c].seg, box = seg === 'box', f = s.st === S.LADEN || s.st === S.DISCH || s.st === S.LINER || s.st === S.CALL ? 'laden' : s.st === S.LOAD ? 'load' : s.st === S.BAL ? 'bal' : null;
    if (box) { if (s.sv) { const p = T.SERVICES[s.sv - 1][1]; for (const b of BOX) if (p.includes(b[0]) && p.includes(b[1])) add(sc.rt, `BOX:${b[0]}-${b[1]}`, 'laden'); } if (s.st === S.CALL) at(seg, s.a, 'load'); else if (s.st === S.LINER) at(seg, s.d, 'due'); continue; }
    if (f) add(sc.rt, `${seg === 'lng' ? 'LNG' : s.c}:${s.l}-${s.d}`, f);
    if (s.st === S.LOAD) at(seg, s.l, 'load'); else if (s.st === S.BAL) at(seg, s.l, 'bal'); else if (s.st === S.OPEN) at(seg, s.a, 'open'); else if (s.st === S.LADEN || s.st === S.DISCH) at(seg, s.d, 'due');
  }
  return sc;
};
// does a competitor's ship belong to the chosen region or route? (filter for the map)
X.match = (s, reg, r) => {
  const T = SG.Traffic, S = T.S, box = SG.CLASS[s.c].seg === 'box';
  if (r) { if (box) { if (r.key !== 'BOX' || !s.sv) return false; const p = T.SERVICES[s.sv - 1][1]; return p.includes(r.load) && p.includes(r.disch); } return s.l === r.load && s.d === r.disch && (r.key === 'LNG' ? SG.CLASS[s.c].seg === 'lng' : s.c === r.cls) && s.st !== S.OPEN && s.st !== S.DOCK; }
  if (s.st === S.OPEN || s.st === S.DOCK || s.st === S.CALL) return X.regOf(s.a) === reg;
  return X.regOf(s.l) === reg || X.regOf(s.d) === reg;
};
})();
