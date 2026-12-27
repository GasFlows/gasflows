// Competitors' ships at sea. Every ship in a competitor's fleet (js/rivals.js keeps the counts by type and building year)
// gets a name and a history of real voyages: ballast, loading, laden, discharging, docking, waiting, or a liner rotation.
// Cargo lanes follow the same weights as the player's market, including world events, canal limits and war-risk detours.
// The voyages follow the market and never move it; their dice come from their own stream (G.rv.sh.rng).
(function () {
const SG = window.SG, E = SG.E, M = SG.Market, R = SG.Rivals, clamp = SG.clamp;
const T = SG.Traffic = {};
const CLS = SG.CLASSES.map(c => c.id), CI = Object.fromEntries(CLS.map((id, i) => [id, i]));
const PORTS = Object.keys(SG.PORTS), PI = Object.fromEntries(PORTS.map((id, i) => [id, i]));
const HUB = { CN: 'SHA', KR: 'ULS', JP: 'TYO' }, YARD = Object.keys(HUB);
// ship states
const S = T.S = { BAL: 0, LOAD: 1, LADEN: 2, DISCH: 3, DOCK: 4, OPEN: 5, LINER: 6, CALL: 7 };
const mix = n => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
T.hash = (s, k) => mix(s.h * 131 + k * 7919 + 17); // a fixed random number per ship and purpose
const rd = sh => SG.rand(sh), seg = c => SG.CLASS[c].seg;

// ---------- names, owners, details ----------
const POOL = SG.SHIP_NAMES.concat('Amity,Ascent,Aspire,Bravery,Brilliance,Concord,Constancy,Courage,Dignity,Diligence,Endeavour,Endurance,Enterprise,Esteem,Excellence,Faith,Fidelity,Fortitude,Fortune,Freedom,Friendship,Glory,Grace,Harmony,Honour,Hope,Integrity,Jubilee,Justice,Legacy,Liberty,Loyalty,Majesty,Merit,Nobility,Patience,Pioneer,Pride,Progress,Prosperity,Prudence,Resolve,Respect,Serenity,Spirit,Splendour,Tranquility,Triumph,Trust,Unity,Valour,Venture,Victory,Vigour,Virtue,Vision,Wisdom,Zeal,Amber,Amethyst,Aquamarine,Beryl,Coral,Diamond,Emerald,Garnet,Jasper,Lapis,Onyx,Opal,Pearl,Peridot,Quartz,Ruby,Sapphire,Topaz,Tourmaline,Turquoise,Aster,Camellia,Cedar,Dahlia,Gardenia,Hibiscus,Iris,Jasmine,Laurel,Lotus,Magnolia,Maple,Orchid,Peony,Primrose,Protea,Willow,Antares,Arcturus,Capella,Castor,Deneb,Mimosa,Pollux,Procyon,Rigel,Spica,Borealis,Equinox,Horizon,Meridian,Solstice,Sunrise,Aurora,Breeze,Cascade,Current,Monsoon,Passat,Tide,Trade Wind,Zenith'.split(',').filter(n => !SG.SHIP_NAMES.includes(n)));
const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
const prefix = (G, id) => { const w = R.name(G, id).split(' '); return ['Cat', 'Blue', 'Jade', 'Cabo', 'Gulf', 'Pacific', 'Lion', 'Han', 'Bass'].includes(w[0]) && w.length > 2 ? w[0] + ' ' + w[1] : w[0]; };
T.name = (G, s) => { if (s.nm) return s.nm; const n = POOL.length, off = Math.floor(mix(+s.co.slice(1) * 37 + (s.co[0] === 'e' ? 5000 : 0)) * n); return (prefix(G, s.co) + ' ' + POOL[(s.k * 47 + off) % n] + (ROMAN[Math.floor(s.k / n)] ?? ' ' + (Math.floor(s.k / n) + 1))); };
const FLAGS = { Greece: 'GRC GRC MLT LBR LBR MHL MHL CYP', Norway: 'NIS NIS NIS MHL LBR', Cyprus: 'CYP CYP MLT LBR', Singapore: 'SGP SGP SGP LBR PAN', 'Hong Kong': 'HKG HKG HKG PAN', China: 'HKG HKG PAN PAN LBR', Taiwan: 'PAN PAN LBR SGP', Japan: 'PAN PAN PAN LBR SGP', 'South Korea': 'PAN PAN MHL LBR', Germany: 'LBR LBR LBR MLT CYP', Malaysia: 'SGP MHL LBR', USA: 'MHL MHL LBR', Italy: 'MLT MLT LBR', Türkiye: 'MLT PAN MHL' };
T.flag = (G, s) => { const d = R.def(G, s.co), a = (d.st === 'shadow' ? 'PAN PAN TGO' : FLAGS[d.hq.split(', ').pop()] || 'MHL MHL LBR LBR PAN MLT').split(' '); return a[Math.floor(T.hash(s, 1) * a.length)]; };
const yardOf = (sh, c, y) => { const r = rd(sh), g = seg(c); const w = g === 'lng' ? (y < 2000 ? [0, 0.3] : [0.08, 0.8]) : y < 1995 ? [0.08, 0.35] : y < 2005 ? [0.18, 0.42] : g === 'dry' ? [0.55, 0.1] : g === 'box' || g === 'crude' || g === 'lpg' ? [0.33, 0.52] : [0.4, 0.4]; return r < w[0] ? 0 : r < w[0] + w[1] ? 1 : 2; };
T.SIZE = { CAPE: '292 × 45', KMAX: '229 × 32', UMAX: '200 × 32', HANDY: '180 × 30', VLCC: '333 × 60', SUEZ: '274 × 48', AFRA: '250 × 44', LR2: '250 × 44', LR1: '228 × 32', MR: '183 × 32', CH38: '183 × 32', CH19: '145 × 24', VLGC: '230 × 37', MGC: '180 × 30', LNG174: '295 × 46', LNG160: '290 × 45', LNG145: '285 × 43', FEED: '170 × 27', PMAX: '260 × 32', NPMX: '335 × 43', ULCV: '400 × 59' };
// counterparties are kept as short references: a charterer (C12) or one of the companies (r45, e3)
T.ref = (G, name) => { const co = R.byName(G, name); if (co) return co.id; const c = SG.CHARTERERS.find(x => x.name === name); return c ? c.id : null; };
T.who = (G, ref) => !ref ? null : ref[0] === 'C' ? (SG.CHARTERERS[+ref.slice(1)] || {}).name : R.name(G, ref);
const alive = (G, ref) => !ref || ref[0] === 'C' || !!R.co(G, ref);
const laneOf = (c, a, b) => (SG.LANES[seg(c) === 'lng' ? 'LNG' : c] || []).find(l => l[0] === a && l[1] === b);
T.cargo = (c, a, b) => { const l = laneOf(c, a, b); return l ? l[3] : { dry: 'bulk cargo', crude: 'crude', product: 'products', chem: 'chemicals', lpg: 'LPG', lng: 'LNG', box: 'containers' }[seg(c)]; };
T.qty = s => { const c = SG.CLASS[s.c], q = c.cap * s.q / 63, u = c.cap > 50000 ? 1000 : c.cap > 5000 ? 500 : 50; return Math.round(q / u) * u; };

// ---------- the list of ships ----------
// A packed string per company when saved (about 26 characters per ship), objects in memory.
const AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', AI = Object.fromEntries([...AB].map((c, i) => [c, i]));
const enc = (v, n) => { v = clamp(Math.round(v) || 0, 0, 64 ** n - 1); let o = ''; while (n--) { o = AB[v % 64] + o; v = Math.floor(v / 64); } return o; };
const refN = r => !r ? 0 : r[0] === 'C' ? 1 + +r.slice(1) : r[0] === 'r' ? 1000 + +r.slice(1) : 2000 + +r.slice(1), nRef = n => !n ? null : n < 1000 ? 'C' + (n - 1) : n < 2000 ? 'r' + (n - 1000) : 'e' + (n - 2000);
class Fleet {
  constructor(o) { Object.assign(this, { rng: 1, nid: 1, nk: {}, f: {}, hints: [], all: [], rev: -1, day: 0 }, o); }
  toJSON() {
    const base = Math.floor(this.day), p = {}, x = {};
    for (const co in this.f) {
      let o = '';
      this.f[co].forEach((s, i) => {
        o += enc(CI[s.c], 1) + enc(s.y - 1900, 2) + enc(s.yd, 1) + enc(s.k, 2) + enc(s.h, 2) + enc(s.st, 1) + enc(PI[s.a] ?? 0, 1) + enc(PI[s.l] ?? 0, 1) + enc(PI[s.d] ?? 0, 1) + enc((s.d0 - base + 1000) * 8, 3) + enc((s.d1 - base + 1000) * 8, 3) + enc(s.q, 1) + enc(refN(s.w), 2) + enc(s.fl | (s.tc ? 32 : 0), 1) + enc(s.sv * 8 + (s.i || 0), 2);
        if (s.tc) o += enc(refN(s.tc.w), 2) + enc(s.tc.e - base + 50, 2) + enc(s.tc.r / 100, 2);
        if (s.nx || s.fr || s.hid || s.nm) x[co + ':' + i] = { nx: s.nx, fr: s.fr, hid: s.hid, nm: s.nm };
      });
      p[co] = o;
    }
    return { rng: this.rng, nk: this.nk, base, p, x };
  }
}
const unpack = j => {
  const f = new Fleet({ rng: j.rng, nk: j.nk || {}, day: j.base });
  for (const co in j.p) {
    const t = j.p[co], a = f.f[co] = []; let i = 0; const g = n => { let v = 0; while (n--) v = v * 64 + AI[t[i++]]; return v; };
    while (i < t.length) {
      const s = { id: 'v' + f.nid++, co, c: CLS[g(1)], y: 1900 + g(2), yd: g(1), k: g(2), h: g(2), st: g(1), a: PORTS[g(1)], l: PORTS[g(1)], d: PORTS[g(1)], d0: g(3) / 8 + j.base - 1000, d1: g(3) / 8 + j.base - 1000, q: g(1), w: nRef(g(2)), fl: g(1), sv: 0, i: 0, tc: null };
      const v = g(2); s.sv = v >> 3; s.i = v & 7; if (s.fl & 32) { s.fl &= 31; s.tc = { w: nRef(g(2)), e: g(2) + j.base - 50, r: g(2) * 100 }; }
      const x = j.x[co + ':' + a.length]; if (x) for (const k in x) if (x[k]) s[k] = x[k];
      a.push(s);
    }
  }
  return f;
};
T.get = G => {
  const rv = R.get(G); let sh = rv.sh;
  if (!(sh instanceof Fleet)) {
    if (sh && sh.f) sh = rv.sh = new Fleet(Object.assign({}, sh, { rev: -1 })); // a live copy
    else if (sh && sh.p) sh = rv.sh = unpack(sh);
    else { sh = rv.sh = new Fleet({ rng: (rv.rng ^ 0x5f356495) | 0, fresh: true }); }
    sh.day = Math.max(sh.day, G.day);
  }
  if (sh.rev !== R.rev) reconcile(G, sh);
  return sh;
};
T.find = (G, id) => T.get(G).all.find(s => s.id === id);

// ---------- routes ----------
// which canals and detours are open today, as bits kept with each passage: 1 Suez, 2 Panama, 4 avoid the Red Sea, 8 avoid the Black Sea
const AV = [0, 1, 2, 3].map(k => [...(k & 1 ? ['red', 'suez'] : []), ...(k & 2 ? ['bsea'] : [])]);
// (when the Red Sea is under attack, the same share of each segment goes round the Cape as in the tonne-mile model; the others still take the risk)
const rk = { G: null, d: -1 }, risks = G => { if (rk.G !== G || rk.d !== G.day) { rk.G = G; rk.d = G.day; rk.red = E.risk(G, 'red') >= 2; rk.bsea = E.risk(G, 'bsea') >= 2; rk.dry = E.risk(G, 'panamaDry') > 0; } return rk; }; // risks change at most daily
const shunsRed = (G, c, s) => risks(G).red && (!s || !SG.Miles || G.mk.events.some(e => e.id && SG.SCEN[e.id] && SG.SCEN[e.id].eff.shut && G.day >= e.d && G.day <= e.end) || T.hash(s, 11) < SG.Miles.AVOID[c.seg]);
// narrow waters the ship is too big or too deep for (SG.WAYS) close the canal bits, or set a bit from 16 up. Laden from a to b, she loads less where
// a shallow passage is cheaper than going round, as the market ships do, and her cargo (s.q) shrinks to what fits.
const WB = ['torres', 'belt', 'bosp', 'sing'], avoidOf = fl => [...AV[(fl >> 2) & 3], ...WB.filter((t, i) => fl & (16 << i))];
const fmemo = new Map();
const flagsFor = (G, c, laden, s, a, b) => {
  const k = risks(G), m = G.mk.cur.m, lane = laden && a && b && a !== b, fl = (!laden || c.suez ? 1 : 0) | (E.panamaOk(G, c) ? 2 : 0) | (shunsRed(G, c, s) ? 4 : 0) | (k.bsea ? 8 : 0);
  const key = c.id + (lane ? a + b : laden ? '+' : '-') + fl + '|' + m + (k.dry ? 'd' : ''); let x = fmemo.get(key);
  if (!x) {
    const f = lane ? SG.passage(c, a, b, { suez: !!(fl & 1), panama: !!(fl & 2), avoid: avoidOf(fl), m, dry: k.dry, laden: true }).f : laden ? 1 : null; let g = fl;
    for (const t of SG.shut(c, m, SG.draftOf(c, f), k.dry)) { if (t === 'suez') g &= ~1; else if (t === 'panama') g &= ~2; else g |= 16 << WB.indexOf(t); }
    if (fmemo.size > 20000) fmemo.clear(); fmemo.set(key, x = { f, fl: g });
  }
  if (s && lane && x.f < 1) s.q = Math.min(s.q, Math.floor(63 * x.f));
  return x.fl;
};
T.flags = flagsFor;
const rtc = new Map();
T.route = (a, b, fl) => { const k = a + b + fl; let r = rtc.get(k); if (r === undefined) { r = a === b ? null : SG.route(a, b, { suez: !!(fl & 1), panama: !!(fl & 2), avoid: new Set(avoidOf(fl)) }) || SG.route(a, b, { suez: !!(fl & 1), panama: !!(fl & 2), avoid: new Set(avoidOf(fl & ~12)) }) || SG.route(a, b, { suez: true, panama: true }); rtc.set(k, r); } return r; };
const days = (G, s, rt, laden) => { let d = rt.nm / (T.speed(G, s, laden) * 24) * 1.04; for (const t of rt.tags) if (t === 'suez' || t === 'panama') d += 1 + (t === 'panama' && E.risk(G, 'panamaDry') ? 4 : 0.3); return d; };
// ships sail faster in strong markets; container lines have steamed slowly since 2009
T.speed = (G, s, laden) => { const c = SG.CLASS[s.c], q = G.mk.cur[s.c], x = clamp(q.spot / q.lr, 0.4, 2.5); return c.speed * clamp(0.95 + 0.06 * Math.log(x), 0.86, 1.01) * (c.seg === 'box' ? (SG.yearOf(G.day) < 2009 ? 1 : 0.83) : c.seg === 'lng' ? 0.94 : 1) * (0.97 + 0.06 * T.hash(s, 2)) + (laden ? 0 : 0.4); };
const portDays = (G, s, port, load) => {
  const c = SG.CLASS[s.c], o = E.cargoOps(c, c.cap * s.q / 63), sh = G.rv.sh, u = rd(sh);
  return (load ? o.load : o.disch) * (0.85 + 0.5 * rd(sh)) + Math.max(0, (SG.CONGESTION[port] || 0.6) * (0.4 + 1.2 * u) + M.wait(G, port) * (0.6 + 0.8 * u)) + 0.35;
};

// ---------- choosing the next employment ----------
// [name, rotation of ports, share by ship size: feeder, Panamax, Neo-Panamax]
const SERVICES = T.SERVICES = [
  ['Asia – North Europe', ['SHA', 'NGB', 'SIN', 'RTM', 'HAM', 'ALG', 'SIN'], 0, 0.5, 4.5], ['Asia – Mediterranean', ['QDO', 'NGB', 'SIN', 'JED', 'AUG', 'ALX', 'SIN'], 0, 0.7, 2],
  ['Transpacific', ['NGB', 'SHA', 'ULS', 'LAX', 'TYO'], 0, 1.2, 3], ['Transpacific north', ['QDO', 'ULS', 'TYO', 'VAN'], 0, 0.8, 1], ['Asia – US East Coast', ['SHA', 'NGB', 'ULS', 'NYC', 'HOU'], 0, 1.2, 1.5],
  ['Transatlantic', ['RTM', 'HAM', 'NYC', 'HOU'], 0, 2, 0.3], ['Asia – South America', ['SHA', 'NGB', 'SIN', 'SSZ', 'PNG', 'SIN'], 0, 1, 1.2], ['Europe – South America', ['HAM', 'RTM', 'ALG', 'SSZ', 'PNG'], 0, 1.3, 0.4],
  ['Asia – Middle East', ['SHA', 'NGB', 'SIN', 'JUB', 'FUJ', 'SIN'], 0, 1.6, 0.8], ['Asia – Australia', ['NGB', 'SHA', 'TYO', 'SYD', 'SIN'], 0.1, 1.4, 0.1], ['Intra-Asia', ['SHA', 'ULS', 'TYO', 'NGB', 'SIN'], 3, 1, 0],
  ['Yellow Sea feeder', ['QDO', 'ULS', 'TYO', 'SHA'], 1.8, 0, 0], ['North Europe feeder', ['RTM', 'HAM', 'PRI', 'HAM'], 1.8, 0, 0], ['Mediterranean feeder', ['ALG', 'AUG', 'ALX', 'NOV', 'ALX'], 1.8, 0.1, 0],
  ['Red Sea – East Africa', ['JED', 'MBA', 'FUJ'], 1, 0.2, 0], ['Caribbean feeder', ['HOU', 'PBV', 'PLC'], 1, 0.1, 0], ['Europe – West Africa', ['RTM', 'ALG', 'BNY', 'ALG'], 0.8, 0.6, 0], ['South-East Asia feeder', ['SIN', 'BTU', 'SIN', 'SMD'], 1.2, 0, 0],
];
for (const v of SERVICES) v[5] = { 'Asia – North Europe': 4, 'Asia – Mediterranean': 1.5 }[v[0]] || 0; // ultra-large ships
const SVC = { FEED: 2, PMAX: 3, NPMX: 4, ULCV: 5 }, FAR = new Set(['SHA', 'NGB', 'QDO', 'ULS', 'TYO', 'SIN']);
const FIT = { miner: /iron ore|bauxite|coal/, agri: /grain|soy|wheat|corn|sugar|fert/, utility: /coal|LNG|LPG/, steel: /iron ore|coal|steel/ };
const ONLY = { C10: 'PHE', C11: 'TUB', C12: 'KMS', C15: 'SMD', C4: 'PLC' };
// who charters a ship: only shippers that deal in the cargo, and the local miner only at its own port
const shipper = (G, sh, s, lane, period) => {
  const g = seg(s.c); if (R.def(G, s.co).st === 'shadow') return null;
  const key = g + (lane ? lane[3] + lane[0] : '') + period; let a = sh.pool[key];
  if (!a) { a = R.clients(G, g).filter(c => !lane || ((!FIT[c.kind] || FIT[c.kind].test(lane[3])) && (!ONLY[c.id] || ONLY[c.id] === lane[0]))); if (!a.length) a = R.clients(G, g); sh.pool[key] = a; }
  const c = SG.wpick(sh, a, x => g === 'box' ? sh.box[x.name] || 0.2 : ONLY[x.id] && lane ? 3 : x.kind === 'major' ? 1.2 : x.kind === 'trader' ? (period ? 0.8 : 1.4) : 1);
  return g === 'box' ? T.ref(G, c.name) : c.id;
};
const period = (G, sh, s, t, init) => {
  const g = seg(s.c), yrs = SG.pick(sh, g === 'lng' ? [1, 3, 5, 7, 10] : g === 'box' ? [0.5, 1, 2, 3, 5] : [0.5, 1, 1, 2, 3]), q = G.mk.cur[s.c], past = init ? rd(sh) : 0;
  return { w: shipper(G, sh, s, null, 1), e: Math.round(t + yrs * 365.25 * (1 - past)), r: Math.round(M.tc(G, s.c, yrs) * 10 * (init ? 0.8 + 0.4 * rd(sh) : 0.96 + 0.08 * rd(sh))) * 100 || Math.round(q.tc1 * 10) * 100 };
};
const lanes = (G, sh, c) => { let a = sh.ln[c]; if (!a) a = sh.ln[c] = E.lanes(G, c).map(l => [l, M.laneW(G, l)]); return a; };
// the next cargo: the busier the lane and the nearer its loading port, the more likely
const nextLane = (G, sh, s, from) => { const fl = flagsFor(G, SG.CLASS[s.c], false, s); return SG.wpick(sh, lanes(G, sh, s.c), ([l, w]) => { const dv = SG.Routes ? SG.Routes.dev(G, s.c, l[0], l[1]) : 1; const rt = from === l[0] ? null : T.route(from, l[0], fl); return w * dv * dv * Math.exp(-(rt ? rt.nm : 0) / 16000); })[0]; };
const DOCKS = new Set(['SHA', 'NGB', 'QDO', 'ULS', 'TYO', 'SIN', 'ALG', 'HAM', 'RTM', 'DAH', 'JUB', 'AUG', 'HOU']);
const go = (s, st, t, d) => { s.st = st; s.pt = null; s.d0 = t; s.d1 = t + Math.max(0.05, d); };
// the ship is free at port s.a on day t
const employ = (G, sh, s, t) => {
  const c = SG.CLASS[s.c], box = c.seg === 'box', def = R.def(G, s.co), st = SG.STRATS[def.st], q = G.mk.cur[s.c];
  s.fr = null;
  if (s.tc && (s.tc.e <= t || !alive(G, s.tc.w))) s.tc = null;
  const x = q.tc1 / q.lr;
  if (!s.tc && !s.nx) {
    if (box ? def.st !== 'liner' : rd(sh) < clamp(st.cov / Math.max(0.1, 1 - st.cov) / 12, 0, 0.4)) s.tc = period(G, sh, s, t);
    // in a weak market a ship without employment waits; in the worst one some are laid up for a while
    else if (!box && s.st !== S.OPEN && rd(sh) < clamp(0.45 - 0.35 * x, 0.04, 0.35)) return go(s, S.OPEN, t, x < 0.45 && rd(sh) < 0.3 ? 30 + 50 * rd(sh) : 1 + 9 * rd(sh));
  }
  if (s.st !== S.DOCK && DOCKS.has(s.a) && rd(sh) < (t / 365.25 + 2000 - s.y > 15 ? 0.06 : 0.035) * (box ? 0.3 : 1)) return go(s, S.DOCK, t, 10 + 14 * rd(sh));
  if (box) return liner(G, sh, s, t);
  const n = s.nx, lane = n ? null : nextLane(G, sh, s, s.a);
  s.l = n ? n.l : lane[0]; s.d = n ? n.d : lane[1]; s.q = n ? n.q : 56 + Math.floor(8 * rd(sh)); s.w = n ? n.w : s.tc ? s.tc.w : shipper(G, sh, s, lane, 0); if (n && n.r) s.fr = { r: n.r, b: n.b }; s.nx = null;
  if (s.a === s.l) return go(s, S.LOAD, t, portDays(G, s, s.l, true));
  s.fl = flagsFor(G, c, false, s); go(s, S.BAL, t, days(G, s, T.route(s.a, s.l, s.fl), false));
};
// container ships follow the rotation of a liner service
const liner = (G, sh, s, t) => {
  const c = SG.CLASS[s.c], k = SVC[s.c];
  if (!s.sv || rd(sh) < 0.015 || !SERVICES[s.sv - 1]) { s.sv = 1 + SERVICES.indexOf(SG.wpick(sh, SERVICES, v => v[k] * (v[1].includes(s.a) ? 3 : 1))); const p = SERVICES[s.sv - 1][1]; s.i = p.includes(s.a) ? p.indexOf(s.a) : 0; if (p[s.i] === s.a) s.i = (s.i + 1) % p.length; } else s.i = (s.i + 1) % SERVICES[s.sv - 1][1].length;
  const p = SERVICES[s.sv - 1][1]; if (p[s.i] === s.a) s.i = (s.i + 1) % p.length;
  s.l = s.a; s.d = p[s.i]; s.q = Math.floor(63 * (!FAR.has(s.a) && FAR.has(s.d) ? 0.42 + 0.25 * rd(sh) : 0.68 + 0.28 * rd(sh)));
  s.fl = flagsFor(G, c, true, s, s.a, s.d); go(s, S.LINER, t, days(G, s, T.route(s.a, s.d, s.fl), true));
};
const advance = (G, sh, s) => {
  const t = s.d1;
  switch (s.st) {
    case S.BAL: s.a = s.l; return go(s, S.LOAD, t, portDays(G, s, s.l, true));
    case S.LOAD: s.a = s.l; s.fl = flagsFor(G, SG.CLASS[s.c], true, s, s.l, s.d); return go(s, S.LADEN, t, days(G, s, T.route(s.l, s.d, s.fl), true));
    case S.LADEN: s.a = s.d; return go(s, S.DISCH, t, portDays(G, s, s.d, false));
    case S.LINER: s.a = s.d; return go(s, S.CALL, t, 0.8 + 1.4 * rd(sh) + M.wait(G, s.d) * rd(sh));
    default: return employ(G, sh, s, t);
  }
};
// puts a ship somewhere in the middle of a voyage (start of a game, or a ship bought from an owner outside the list)
const midway = (G, sh, s) => {
  const c = SG.CLASS[s.c], t = sh.day, def = R.def(G, s.co), st = SG.STRATS[def.st];
  if (c.seg === 'box') {
    if (def.st !== 'liner') s.tc = period(G, sh, s, t, true);
    const v = SG.wpick(sh, SERVICES, x => x[SVC[s.c]]), p = v[1]; s.sv = 1 + SERVICES.indexOf(v); s.i = Math.floor(rd(sh) * p.length); s.a = p[s.i]; if (rd(sh) < 0.18) { s.l = s.d = s.a; go(s, S.CALL, t, 1.5); } else liner(G, sh, s, t);
  } else {
    if (rd(sh) < st.cov) s.tc = period(G, sh, s, t, true);
    const from = SG.wpick(sh, lanes(G, sh, s.c), x => x[1])[0][1], l = nextLane(G, sh, s, from); s.a = from; s.l = l[0]; s.d = l[1]; s.q = 56 + Math.floor(8 * rd(sh)); s.w = s.tc ? s.tc.w : shipper(G, sh, s, l, 0);
    const legs = []; if (from !== l[0]) { const fl = flagsFor(G, c, false, s); legs.push([S.BAL, days(G, s, T.route(from, l[0], fl), false), from, fl]); }
    const fl = flagsFor(G, c, true, s, l[0], l[1]); legs.push([S.LOAD, portDays(G, s, l[0], true), l[0], fl], [S.LADEN, days(G, s, T.route(l[0], l[1], fl), true), l[0], fl], [S.DISCH, portDays(G, s, l[1], false), l[1], fl]);
    let u = rd(sh) * legs.reduce((a, b) => a + b[1], 0); for (const g of legs) { if (u <= g[1] || g === legs[legs.length - 1]) { s.pt = null; s.st = g[0]; s.a = g[2]; s.fl = g[3]; s.d0 = t - Math.min(u, g[1] - 0.05); s.d1 = s.d0 + g[1]; return; } u -= g[1]; }
  }
  const len = s.d1 - s.d0, f = rd(sh); s.d0 = t - f * len; s.d1 = s.d0 + len;
};

// ---------- keeping the list in step with the companies' fleets ----------
const today = (G, sh) => { sh.day = G.day; sh.ln = {}; sh.pool = {}; sh.box = {}; for (const co of G.rv.cos) if (R.def(G, co.id).st === 'liner') sh.box[R.name(G, co.id)] = 0.2 + Object.values(co.ci).reduce((a, b) => a + b, 0); };
const reconcile = (G, sh) => {
  sh.rev = R.rev; today(G, sh); const f = {}, pool = new Map(), need = [], year = SG.yearOf(G.day);
  const free = s => { const k = s.c + s.y; pool.has(k) ? pool.get(k).push(s) : pool.set(k, [s]); };
  const here = new Set(G.rv.cos.map(c => c.id)); for (const id in sh.f) if (!here.has(id)) sh.f[id].forEach(free);
  for (const co of G.rv.cos) {
    const keep = f[co.id] = [], have = {}; for (const s of sh.f[co.id] || []) (have[s.c + s.y] = have[s.c + s.y] || []).push(s);
    for (const c in co.f) for (const y in co.f[c]) { const a = have[c + y] || []; let n = co.f[c][y]; if (a.length > n) a.sort((p, q) => (q.hid ? 2 : 0) + (q.st === S.LADEN) - (p.hid ? 2 : 0) - (p.st === S.LADEN)); for (const s of a.splice(0, n)) { keep.push(s); n--; } while (n-- > 0) need.push([co.id, c, +y]); }
    for (const k in have) have[k].forEach(free);
  }
  for (const [co, c, y] of need) {
    const hi = sh.hints.findIndex(h => h.co === co && h.c === c && h.y === y), hint = hi >= 0 ? sh.hints.splice(hi, 1)[0] : null, old = !hint && pool.get(c + y);
    const k = sh.nk[co] = (sh.nk[co] ?? -1) + 1;
    if (old && old.length) { const s = old.pop(); s.co = co; s.k = k; s.nm = null; f[co].push(s); if (R.def(G, co).st === 'liner') s.tc = null; continue; } // sold between competitors: she sails on under a new name
    const s = { id: 'v' + sh.nid++, co, c, y, yd: hint && hint.yd != null ? YARD.indexOf(hint.yd) : yardOf(sh, c, y), k, h: Math.floor(rd(sh) * 4096), st: S.OPEN, a: 'SIN', l: 'SIN', d: 'SIN', d0: sh.day, d1: sh.day + 1, q: 60, w: null, fl: 3, sv: 0, i: 0, tc: null };
    if (hint && hint.port) { s.a = SG.PORTS[hint.port].box ? SG.nearestPort(...SG.PTS[hint.port]) : hint.port; s.d1 = sh.day + 1 + 4 * rd(sh); } else if (y === year && !sh.fresh) { s.a = HUB[YARD[s.yd]]; s.d1 = sh.day + 2 + 6 * rd(sh); } else midway(G, sh, s);
    f[co].push(s);
  }
  sh.f = f; sh.hints = []; sh.fresh = false; sh.all = [].concat(...Object.values(f)); sh.stamp = (sh.stamp || 0) + 1;
};
T.day = G => { const sh = T.get(G); today(G, sh); for (const s of sh.all) { if (s.hid && !G.ships.some(p => p.id === s.hid)) s.hid = null; if (s.d1 > G.day) continue; let n = 0; while (s.d1 <= G.day && n++ < 60) advance(G, sh, s); } };
// the player hands a hired ship back: her owner takes her over in that port
T.returned = (G, p) => { if (!G.rv || !G.rv.sh) return; const sh = T.get(G), s = sh.all.find(x => x.hid === p.id); if (!s) return; s.hid = null; if (p.port) { s.a = s.l = s.d = SG.PORTS[p.port].box ? SG.nearestPort(...SG.PTS[p.port]) : p.port; s.tc = s.nx = s.fr = null; go(s, S.OPEN, G.day, 1 + 3 * rd(sh)); } };
// where a ship that joins a fleet comes from: the yard that built her, or the port where the player handed her over
T.hint = (G, h) => { if (G.rv && G.rv.sh instanceof Fleet) G.rv.sh.hints.push(h); };

// ---------- deals made on the open lists ----------
// The fixture goes to the ship of the company that can best be there in time.
T.fixed = (G, kind, co, o, rate) => {
  if (!G.rv.sh) return null; const sh = T.get(G), ow = kind === 'cin' ? o.co : co.id, a = ((ow && sh.f[ow]) || []).filter(s => s.c === o.cls && !s.nx && !s.hid && (kind === 'voy' || !s.tc)); if (!a.length) return null;
  if (kind === 'voy') {
    let best = null, bd = 25; const fl = flagsFor(G, SG.CLASS[o.cls], false);
    for (const s of a) { if (s.st !== S.LADEN && s.st !== S.DISCH && s.st !== S.OPEN) continue; const p = s.st === S.OPEN ? s.a : s.d, rt = p === o.load ? null : T.route(p, o.load, fl), eta = s.d1 + (s.st === S.LADEN ? 3 : 0) + (rt ? rt.nm / 320 : 0), off = Math.abs(eta - o.lc0) + (rt ? rt.nm / 800 : 0); if (off < bd) { bd = off; best = s; } }
    if (best) best.nx = { l: o.load, d: o.disch, q: clamp(Math.round(o.qty / SG.CLASS[o.cls].cap * 63), 1, 63), w: T.ref(G, o.ch), r: Math.round(rate * 100) / 100, b: o.basis };
    return best;
  }
  const s = a.reduce((p, q) => q.d1 < p.d1 ? q : p); s.tc = { w: kind === 'cin' ? co.id : T.ref(G, o.ch), e: Math.round(G.day + o.yrs * 365.25), r: Math.round(rate / 100) * 100 }; return s;
};
// the player charters in a competitor's ship: she sails in the player's fleet until she is handed back
T.hired = (G, o, p) => { const sh = o.co && T.get(G), a = sh && (sh.f[o.co] || []).filter(s => s.c === o.cls && !s.hid); if (!a || !a.length) return; const y = SG.yearOf(p.built), s = a.reduce((u, v) => Math.abs(v.y - y) < Math.abs(u.y - y) ? v : u); s.hid = p.id; s.tc = null; s.nx = null; p.name = T.name(G, s); p.yard = YARD[s.yd]; };

// ---------- positions ----------
// Tracks run along great circles. Every ship keeps her own distance from the line, mostly to starboard: lanes are wide in open water
// and narrow in straits, because the width is limited by the land on either side.
let rings = null;
const onLand = (la, lo) => {
  if (!rings) rings = (SG.LAND || []).map(p => { let a = 999, b = -999, c = 99, d = -99; for (const [x, y] of p) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return { p, a, b, c, d }; });
  lo = ((lo + 540) % 360) - 180;
  for (const r of rings) { if (lo < r.a || lo > r.b || la < r.c || la > r.d) continue; let k = false; const p = r.p; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > la) !== (p[j][1] > la) && lo < (p[j][0] - p[i][0]) * (la - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) k = !k; if (k) return true; }
  return false;
};
T.onLand = onLand;
const widths = new Map(), tracks = new Map();
const side = (a, b) => { let dx = b[1] - a[1]; if (dx > 180) dx -= 360; if (dx < -180) dx += 360; const dy = b[0] - a[0], n = Math.hypot(dx, dy) || 1; return [-dx / n, dy / n]; }; // starboard of the heading as [lat, lon]
// points along one link of the network, each with the width (degrees) that is free of land on both sides
const link = (a, b) => {
  const k = a + '>' + b; let v = widths.get(k); if (v) return v; const back = widths.get(b + '>' + a);
  if (back) v = back.map(([p, w]) => [p, w]).reverse();
  else {
    const A = SG.PTS[a], B = SG.PTS[b], n = Math.max(2, Math.ceil(SG.gc(A, B) / 90)); v = [];
    for (let j = 0; j <= n; j++) { const f = j / n, p = SG.slerp(A, B, f), o = side(SG.slerp(A, B, Math.max(0, f - 0.02)), SG.slerp(A, B, Math.min(1, f + 0.02))); let w = 2.8; const clear = x => !onLand(p[0] + o[0] * x, p[1] + o[1] * x) && !onLand(p[0] - o[0] * x, p[1] - o[1] * x); while (w > 0.06 && !(clear(w) && clear(w * 0.75) && clear(w * 0.5) && clear(w * 0.25))) w *= 0.7; v.push([p, w > 0.06 ? w * 0.85 : 0.02]); }
  }
  widths.set(k, v); return v;
};
T.track = rt => {
  const k = rt.nodes.join(); let r = tracks.get(k); if (r) return r;
  const la = [], lo = [], w = [], cum = []; let prev = null;
  for (let i = 1; i < rt.nodes.length; i++) {
    const v = link(rt.nodes[i - 1], rt.nodes[i]), d = rt.cum[i] - rt.cum[i - 1], n = v.length - 1;
    for (let j = 0; j <= n; j++) { if (j === 0 && i > 1) { w[w.length - 1] = Math.min(w[w.length - 1], v[0][1]); continue; } const p = v[j][0]; let x = p[1]; if (prev !== null) { while (x - prev > 180) x -= 360; while (x - prev < -180) x += 360; } prev = x; la.push(p[0]); lo.push(x); w.push(v[j][1]); cum.push(rt.cum[i - 1] + d * j / n); }
  }
  const n = la.length, oy = [], ox = [], lim = (i, j) => { w[i] = Math.min(w[i], w[j] + 0.3 * Math.abs(cum[i] - cum[j]) / 60); }; // lanes widen gradually
  w[0] = w[n - 1] = 0; for (let i = 1; i < n; i++) lim(i, i - 1); for (let i = n - 2; i >= 0; i--) lim(i, i + 1);
  for (let i = 0; i < n; i++) { const p = Math.max(0, i - 2), q = Math.min(n - 1, i + 2), o = side([la[p], lo[p]], [la[q], lo[q]]); oy.push(o[0] * w[i]); ox.push(o[1] * w[i]); }
  r = { la, lo, oy, ox, cum, n, len: cum[n - 1] }; tracks.set(k, r); return r;
};
// berths and anchorage off a port: points on the seaward side that are not on land
const slots = {};
const anch = port => {
  if (slots[port]) return slots[port]; const p = SG.PORTS[port]; let y = 0, x = 0; for (const e of SG.ADJ[port] || []) { const q = SG.PTS[e.to]; let dx = q[1] - p.lon; if (dx > 180) dx -= 360; if (dx < -180) dx += 360; const n = Math.hypot(dx, q[0] - p.lat) || 1; y += (q[0] - p.lat) / n; x += dx / n; }
  const n = Math.hypot(x, y) || 1, out = []; y /= n; x /= n;
  for (let i = 0; i < 110; i++) { const r = 0.95 * Math.sqrt((i + 0.5) / 110), a = i * 2.39996, dy = y * 0.5 + r * Math.cos(a), dx = x * 0.5 + r * Math.sin(a); if (!onLand(p.lat + dy, p.lon + dx)) out.push([dy, dx]); }
  if (out.length < 8) for (let i = out.length; i < 8; i++) out.push([y * 0.12 * i, x * 0.12 * i]);
  return (slots[port] = out);
};
const slot = (s, port) => { const a = anch(port); return a[Math.floor(T.hash(s, 10 + PI[port]) * a.length)]; };
T.atSea = s => s.st === S.BAL || s.st === S.LADEN || s.st === S.LINER;
T.leg = s => s.st === S.BAL ? [s.a, s.l] : s.st === S.LADEN ? [s.l, s.d] : s.st === S.LINER ? [s.a, s.d] : null;
T.rt = s => { const g = T.leg(s); return g && T.route(g[0], g[1], s.fl); };
// writes [lat, lon, north, east, moving] for time t; what stays the same during a passage is kept in s.pt (not saved)
T.pos = (s, t, o) => {
  let c = s.pt;
  if (!c) {
    const g = T.leg(s), rt = g && T.route(g[0], g[1], s.fl);
    if (rt) c = { k: T.track(rt), j: -0.5 + 1.5 * T.hash(s, 4), p: slot(s, g[0]), q: slot(s, g[1]) }; else { const p = SG.PORTS[s.a], q = slot(s, s.a), an = T.hash(s, 3) * 6.283; c = { y: p.lat + q[0], x: p.lon + q[1], n: Math.cos(an), e: Math.sin(an) }; }
    s.pt = c;
  }
  if (!c.k) { o[0] = c.y; o[1] = c.x; o[2] = c.n; o[3] = c.e; o[4] = 0; return o; }
  const k = c.k, j = c.j, f = clamp((t - s.d0) / (s.d1 - s.d0), 0, 1), x = f * k.len; let a = 0, b = k.n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (k.cum[m] <= x) a = m; else b = m; }
  const u = (x - k.cum[a]) / Math.max(1e-6, k.cum[b] - k.cum[a]); let la = k.la[a] + (k.la[b] - k.la[a]) * u + j * (k.oy[a] + (k.oy[b] - k.oy[a]) * u), lo = k.lo[a] + (k.lo[b] - k.lo[a]) * u + j * (k.ox[a] + (k.ox[b] - k.ox[a]) * u);
  const near = Math.min(130, k.len / 3), e0 = x < near ? 1 - x / near : 0, e1 = k.len - x < near ? 1 - (k.len - x) / near : 0; // leaves from and arrives at its own berth
  if (e0) { la += c.p[0] * e0; lo += c.p[1] * e0; } if (e1) { la += c.q[0] * e1; lo += c.q[1] * e1; }
  const dy = k.la[b] - k.la[a], dx = k.lo[b] - k.lo[a], n = Math.hypot(dx, dy) || 1; o[0] = la; o[1] = lo; o[2] = dy / n; o[3] = dx / n; o[4] = 1; return o;
};

// ---------- what the ship overview shows ----------
T.where = (s, t) => { const rt = T.rt(s), f = rt ? clamp((t - s.d0) / (s.d1 - s.d0), 0, 1) : null; return { rt, f, nm: rt ? rt.nm : 0, left: rt ? rt.nm * (1 - f) : 0 }; };
// expected dates of the rest of the voyage
T.plan = (G, s) => {
  const c = SG.CLASS[s.c], o = E.cargoOps(c, c.cap * s.q / 63), fl = flagsFor(G, c, true, s, s.l, s.d), sea = () => days(G, s, T.route(s.l, s.d, s.st === S.LADEN ? s.fl : fl), true); let t = s.d1; const out = [];
  if (s.st === S.BAL) { out.push(['load', s.l, t]); t += o.load + 1.5; } else if (s.st === S.LOAD) out.push(['sail', s.l, t]);
  if (s.st === S.BAL || s.st === S.LOAD) { t += sea(); out.push(['disch', s.d, t]); } else if (s.st === S.LADEN) out.push(['disch', s.d, t]); else if (s.st === S.DISCH) out.push(['done', s.d, t]);
  return out;
};
})();
