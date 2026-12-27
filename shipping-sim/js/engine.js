// Game engine core: state, daily loop, ship operations, costs, incidents, KPIs and accounts.
(function () {
const SG = window.SG, M = SG.Market, clamp = SG.clamp;
const E = SG.E = {};
const K = 1000, MIL = 1e6, YR = 365.25;
const r = G => SG.rand(G), rn = G => SG.randn(G);
E.K = K; E.MIL = MIL;

// ---------- game creation ----------
E.newGame = ({ name, year, mode, capital, seed, evRate, hq }) => {
  const startDay = SG.dayOf(year, 0, 1);
  const G = { v: 3, rng: (seed >>> 0) || 1, seed: (seed >>> 0) || 1, name, mode, evRate: evRate ?? 1, startDay, day: startDay, nextId: 1, nameIdx: Math.floor(Math.abs(seed) % 37),
    co: { cash: capital, capital, shares: 100, playerShares: 100, playerCash: 0, listed: false, listDay: null, founded: startDay,
      flag: 'MHL', soc: 'iacs', mgmt: 'standard', maint: 'standard',
      crew: { src: 'asia', wage: 0, training: 3, cadets: 1, scheme: 'full' }, seemp: 'basic', tmsa: 1, tmsaUntil: null,
      depts: { chartering: 1, operations: 1, technical: 1, crewing: 0, hsqe: 1, finance: 1 },
      ins: { ded: 300, pandi: 'ig', loh: false, kr: false },
      hq: SG.HQ[hq] ? hq : null, autoDock: 'CN', rep: 60, spi: {}, kpi: E.kpi0(), kpiHist: [], margin: 0 },
    ships: [], nbs: [], loans: [], prefs: [], hedges: [], coas: [], pool: {},
    orders: [], tcEnq: [], snp: [], cin: [], snpDeals: [], decisions: [], news: [], alerts: [],
    led: { m: SG.monthIdx(startDay), cur: {} }, ledHist: [], navHist: [], flags: {}, histIdx: 0, lastNews: {} };
  M.init(G, startDay, mode);
  E.refreshMarkets(G, true);
  E.news(G, 'Company founded', `${name} opens its doors${SG.HQ[hq] ? ' in ' + SG.HQ[hq].name : ''} with $${(capital / MIL).toFixed(0)}m of founders' capital.`, 'co');
  for (const e of SG.EVENTS) if (SG.dayOf(+e[0].slice(0, 4), +e[0].slice(5, 7) - 1, +e[0].slice(8, 10)) < startDay) G.histIdx++; else break;
  E.recordNav(G);
  return G;
};
E.kpi0 = () => ({ shipDays: 0, offhire: 0, ltis: 0, psc: 0, pscClean: 0, det: 0, spills: 0, brk: 0, coll: 0, piracy: 0, claims: 0, mlc: 0, crewLate: 0 });

// ---------- helpers ----------
E.cls = s => SG.CLASS[s.cls];
E.age = (G, s) => Math.max(0, (G.day - s.built) / YR);
// useful life in years, with any life-extension refits; wear and running costs follow the effective age, which a refit winds back
E.lifeOf = s => SG.CLASS[s.cls].life + (s.ext || 0);
E.effAge = (G, s) => Math.max(0, E.age(G, s) - (s.rejuv || 0));
E.pastLife = (G, s) => Math.max(0, E.age(G, s) - E.lifeOf(s));
E.ship = (G, id) => G.ships.find(s => s.id === id);
E.idx = G => G.mk.cur.opexIdx;
E.uid = G => G.nextId++;
E.shipName = G => { const n = SG.SHIP_NAMES[G.nameIdx % SG.SHIP_NAMES.length]; const k = Math.floor(G.nameIdx / SG.SHIP_NAMES.length); G.nameIdx += 7; return (G.name.split(' ')[0] + ' ' + n + (k ? ' ' + 'I'.repeat(k + 1) : '')).slice(0, 28); };
E.news = (G, t, x, kind = 'mkt', shipId) => { G.news.unshift({ d: G.day, t, x, kind, ship: shipId }); if (G.news.length > 250) G.news.pop(); };
E.alert = (G, t, x, shipId, pause, k) => { if (k) G.alerts = G.alerts.filter(a => !(a.k === k && a.ship === shipId)); G.alerts.unshift({ d: G.day, t, x, ship: shipId, id: E.uid(G), k }); if (G.alerts.length > 60) G.alerts.pop(); if (pause) G.pauseReq = true; };
// money: pl = P&L only (non-cash), cash = cash only (cash-flow bucket), book = both
E.pl = (G, k, v) => { G.led.cur[k] = (G.led.cur[k] || 0) + v; };
// Cash that moves on the balance sheet, not through profit and loss. Loans, shares, preferred equity and investments
// are kept apart by direction, so the cash flow statement can show money raised and money repaid gross.
const SPLIT = { debt: 1, equity: 1, pref: 1, inv: 1 };
E.cash = (G, k, v) => { G.co.cash += v; const key = 'cf_' + k + (SPLIT[k] ? (v >= 0 ? '_in' : '_out') : ''); G.led.cur[key] = (G.led.cur[key] || 0) + v; };
// a balance-sheet change paid without cash (a note instead of money), disclosed below the cash flow statement
E.noncash = (G, k, v) => { const key = 'cf_nc_' + k; G.led.cur[key] = (G.led.cur[key] || 0) + v; };
E.book = (G, k, v) => { G.co.cash += v; G.led.cur[k] = (G.led.cur[k] || 0) + v; };
E.year = G => SG.yearOf(G.day);
E.vc = (G, s, k, v) => { if (s.emp && s.emp.type === 'line') SG.LN.cost(G, s, k, v); E.book(G, k, -v); s.pnl.cost += v; E.sl(G, s, k, -v); if (s.voy && s.voy.fix) s.voy.fix.vc = (s.voy.fix.vc || 0) + v; };
// Ship ledger: each ship's own share of the company ledger, with the same keys and signs (freight, opex, dep, interest,
// cf_ships, cf_debt_out ...), closed monthly like the company ledger. Shore overheads, hedges, investments and unsecured
// debt stay with the company. Games saved before it existed start it when it is first needed.
E.SL_KEEP = 60; // months kept one by one; older months are summed
E.sl = (G, s, k, v) => { if (!s || !v) return; if (G.slStart == null) G.slStart = G.led.m; const L = s.sl || (s.sl = { from: G.led.m, cur: {}, hist: [] }); L.cur[k] = (L.cur[k] || 0) + v; };
// a loan's interest, fees and principal, split over the ships it is secured on by their value
E.slLoan = (G, l, k, v) => {
  const ss = (l.ships || []).map(id => E.ship(G, id)).filter(Boolean); if (!ss.length || !v) return;
  const w = ss.map(s => Math.max(1, E.value(G, s))), t = w.reduce((a, b) => a + b, 0);
  ss.forEach((s, i) => E.sl(G, s, k, v * w[i] / t));
};
const slRow = (L, m) => { const row = { m }; for (const k in L.cur) row[k] = Math.round(L.cur[k]); L.cur = {}; return row; };
E.slClose = (G, L, m) => {
  if (!L) return; L.hist.push(slRow(L, m));
  while (L.hist.length > E.SL_KEEP) { const o = L.hist.shift(), t = L.old || (L.old = {}); for (const k in o) if (k !== 'm') t[k] = (t[k] || 0) + o[k]; }
};
// a ship leaves the fleet (sold, recycled, redelivered): its ledger is kept for the company's figures
E.retire = (G, s) => {
  const L = s.sl; if (!L) return;
  if (Object.keys(L.cur).length) L.hist.push(slRow(L, G.led.m));
  const t = Object.assign({}, L.old || {}); for (const r of L.hist.slice(0, -24)) for (const k in r) if (k !== 'm') t[k] = (t[k] || 0) + r[k];
  const gone = G.slGone || (G.slGone = []);
  gone.unshift({ id: s.id, name: s.name, cls: s.cls, own: s.own, acq: s.acq, left: G.day, sl: { from: L.from, cur: {}, hist: L.hist.slice(-24), old: t } });
  if (gone.length > 40) { const o = gone.pop(), x = G.slGoneOld || (G.slGoneOld = {}); for (const r of [o.sl.old, ...o.sl.hist]) for (const k in r) if (k !== 'm') x[k] = (x[k] || 0) + r[k]; }
};
E.mi = G => SG.monthIdx(G.day);
E.after = (G, iso) => G.day >= SG.dayOf(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +(iso.slice(8, 10) || 1));
E.panamaOk = (G, c) => c.panama === 'old' || (c.panama === 'neo' && E.after(G, '2016-06-26'));

// Risk regimes (history dates, or simulated events after the history ends)
E.risk = (G, tag) => {
  const a = iso => E.after(G, iso), sim = G.mk.cur.m >= G.mk.simStart;
  // in the simulated market, risks come from active world-event scenarios
  const sc = sim ? (M.fx(G).risk[tag] || 0) : 0;
  if (tag === 'hra') return sim ? sc : (a('2008-06-01') && !a('2013-01-01') ? 2 : a('2013-01-01') && !a('2017-01-01') ? 1 : 0);
  if (tag === 'red') return sim ? sc : (a('2023-11-19') ? 2 : 0);
  if (tag === 'bsea') return Math.max(sc, a('2022-02-24') && G.mode === 'hist' && (!sim || G.mk.cur.m < G.mk.simStart + 36) ? 2 : 0);
  if (tag === 'gog') return sim ? sc : (a('2010-01-01') && !a('2022-01-01') ? 1 : 0);
  if (tag === 'covid') return sim ? sc > 0 : a('2020-03-15') && !a('2021-12-15');
  if (tag === 'panamaDry') return sim ? sc > 0 : a('2023-08-01') && !a('2024-06-01');
  return 0;
};
E.warPremium = (G, tag) => ({ hra: [0, 0.0005, 0.001], red: [0, 0.002, 0.007], bsea: [0, 0.004, 0.01], gog: [0, 0.0003, 0.0006] }[tag] || [0, 0, 0])[E.risk(G, tag)] || 0;

// ---------- organisation, crew, quality ----------
E.required = G => {
  const sh = G.ships.filter(s => s.st !== 'sold');
  const n = sh.length, inh = sh.filter(s => s.own !== 'tcin' && s.mgmt === 'inhouse').length;
  const tpm = sh.filter(s => s.own !== 'tcin' && s.mgmt !== 'inhouse').length;
  const spot = sh.filter(s => !s.emp || ['spot', 'coa'].includes(s.emp.type) || s.st === 'idle').length;
  const tc = n - spot;
  const crewIn = G.co.crew.scheme === 'inhouse' ? inh : inh * 0.25;
  return {
    chartering: spot ? Math.max(1, spot / 8 + tc / 25) : (n ? 0.5 : 0),
    operations: n ? Math.max(1, spot / 6 + tc / 15 + sh.filter(s => s.emp && s.emp.type === 'line').length / 12) : 0,
    technical: n ? Math.max(inh ? 1 : 0.5, inh / 4 + tpm / 12 + G.nbs.length / 6) : 0,
    crewing: crewIn / 8,
    hsqe: n ? Math.max(1, n / 10) : 0,
    finance: Math.max(1, (n + G.loans.length) / 14),
  };
};
// headquarters: companies from older saves have none, which changes nothing
E.hq = G => SG.HQ[G.co.hq] || null;
E.hqCost = G => { const h = E.hq(G); return h ? h.cost : 1; };
E.hqGood = (G, k) => { const h = E.hq(G); return !!h && h.good.includes(k); };
E.coverage = G => { const req = E.required(G), out = {}; for (const k of Object.keys(SG.DEPTS)) out[k] = req[k] <= 0.01 ? 1.2 : clamp((G.co.depts[k] * (E.hqGood(G, k) ? 1.15 : 1) + SG.BR.staff(G, k)) / req[k], 0, 1.3); return out; };
E.cov = (G, k) => { if (!G._cov || G._covDay !== G.day) { G._cov = E.coverage(G); G._covDay = G.day; } return G._cov[k]; };
E.crewComp = (G, s) => {
  if (s.own === 'tcin') return 1;
  if (s.mgmt !== 'inhouse') return { budget: 0.86, standard: 1.0, premium: 1.1 }[s.mgmt];
  const c = G.co.crew;
  const scheme = c.scheme === 'inhouse' ? 0.93 + 0.1 * Math.min(1, E.cov(G, 'crewing')) : c.scheme === 'full' ? 1.02 : 0.95;
  return SG.CREW_SRC[c.src].comp * (E.hqGood(G, 'crewing') ? 1.02 : 1) * scheme * (1 + c.wage * 0.4) * (0.95 + 0.011 * c.training) * (1 + 0.012 * Math.min(3, c.cadets));
};
E.mgmtQ = (G, s) => s.mgmt === 'inhouse' ? clamp(0.8 + 0.22 * Math.min(1.1, E.cov(G, 'technical')), 0.7, 1.08) : SG.MGMT[s.mgmt].q;
E.retention = G => clamp(0.86 + G.co.crew.wage * 0.8 + (G.co.crew.scheme === 'inhouse' ? 0.02 : 0) + 0.01 * Math.min(3, G.co.crew.cadets) + (G.co.crew.src === 'budget' ? -0.08 : 0), 0.55, 0.98);

// ---------- costs ----------
// a day's crew, maintenance and stores; opexDay, what the company pays each day, is their sum
E.opexParts = (G, s) => {
  if (s.own === 'tcin' || (s.emp && s.emp.type === 'bb')) return { crew: 0, maint: 0, stores: 0 };
  // an ageing ship needs more repairs, spares and lubricants; her crew costs the same
  const c = E.cls(s), old = c.opex * ((1 + 0.012 * E.effAge(G, s)) * (1 + 0.04 * E.pastLife(G, s)) - 1);
  let crewM;
  if (s.mgmt === 'inhouse') { const cr = G.co.crew; crewM = SG.CREW_SRC[cr.src].cost * (1 + cr.wage) * SG.FLAG[s.flag].crew; }
  else crewM = { budget: 0.9, standard: 1.0, premium: 1.08 }[s.mgmt] * SG.FLAG[s.flag].crew;
  crewM *= M.fx(G).crew;
  const v = E.idx(G) * (s.st === 'layup' ? (s.layup === 'cold' ? 0.22 : 0.55) : 1);
  return { crew: v * c.parts[0] * crewM, maint: v * (c.parts[1] + 0.7 * old) * SG.MAINT[s.maint].cost * (s.soc === 'non' ? 0.95 : 1), stores: v * (c.parts[2] + 0.3 * old) };
};
E.opexDay = (G, s) => { const p = E.opexParts(G, s); return p.crew + p.maint + p.stores; };
E.mgmtFeeDay = (G, s) => s.own === 'tcin' || (s.emp && s.emp.type === 'bb') ? 0 : (SG.MGMT[s.mgmt].fee + (s.mgmt === 'inhouse' ? SG.CREW_SCHEME[G.co.crew.scheme].fee : 0)) * E.idx(G);
E.crewExtraShip = G => (G.co.crew.training * 15 * 350 + G.co.crew.cadets * 15000) * E.idx(G); // training and cadets, a year for each ship managed in-house
E.crewExtraYear = G => G.ships.filter(s => s.own !== 'tcin' && s.mgmt === 'inhouse').length * E.crewExtraShip(G);
// a ship's insurance and flag costs for a year at today's values: monthEnd pays a twelfth
E.insYear = (G, s) => {
  const co = G.co, kr = s.own !== 'tcin' && co.ins.kr ? 15 * K : 0;
  if (s.own === 'tcin' || (s.emp && s.emp.type === 'bb')) return { ins: kr, flag: 0 };
  const own = G.ships.filter(x => x.own !== 'tcin').length, c = E.cls(s), fl = SG.FLAG[s.flag], idx = E.idx(G), mkt = M.fx(G).ins;
  const claimsLoad = 1 + Math.max(0, (co.kpi.brk + co.kpi.coll * 3) / Math.max(1, own) - 0.3) * 0.5;
  const hm = E.value(G, s) * SG.DEDUCT[co.ins.ded] * fl.ins * (s.soc === 'non' ? 1.15 : 1) * claimsLoad * mkt;
  const pi = SG.piYear(c, co.ins.pandi) * idx * fl.ins * mkt * (E.pastLife(G, s) > 0 ? 1.2 : 1);
  const loh = co.ins.loh ? (s.emp && s.emp.rate ? s.emp.rate : G.mk.cur[s.cls].tc1 * K) * 90 * 0.035 : 0;
  return { ins: hm + pi + loh + kr, flag: fl.fee * K * idx };
};
// all running costs of a ship at today's level, $ a day by item. dock: her dry docks spread over the years between them,
// not part of the total. open: as if she were in service without a charter
E.runCosts = (G, s, open) => {
  const x = open ? Object.assign({}, s, { emp: null, st: 'idle' }) : s, p = E.opexParts(G, x), q = E.insYear(G, x);
  const r = { crew: p.crew + (x.own !== 'tcin' && x.mgmt === 'inhouse' ? E.crewExtraShip(G) / 365 : 0), maint: p.maint, stores: p.stores, mgmt: E.mgmtFeeDay(G, x), ins: q.ins / 365, flag: q.flag / 365 };
  r.total = r.crew + r.maint + r.stores + r.mgmt + r.ins + r.flag;
  r.dock = x.own === 'tcin' ? 0 : E.ddCost(G, x, G.co.autoDock || 'CN') / ((E.age(G, x) >= 15 ? 2.5 : 5) * 365);
  return r;
};
E.fuelFactor = (G, s) => { let f = s.eco ? 1 : 1.12; if (s.esd) f *= 0.95; f *= 1 - SG.SEEMP[G.co.seemp].save; f *= 1 + Math.max(0, 70 - s.cond) / 250; f /= Math.pow(E.crewComp(G, s), 0.25); return f; };
E.speeds = (G, s) => { const c = E.cls(s), box = c.seg === 'box', max = c.speed + (box ? 2 : 1) - (s.epl ? 1.5 : 0); return { eco: c.speed - (box ? 4 : 1.5), service: Math.min(c.speed, max), full: max }; };
E.consAt = (G, s, v, laden) => { const c = E.cls(s); return c.cons * Math.pow(v / c.speed, 3) * (laden ? 1 : 0.82) * E.fuelFactor(G, s); };
E.fuelPrice = (G, s) => { const q = G.mk.cur; if (s.df) return q.comp * 0.85; if (s.scrubber && q.m >= 240) return q.hsfo + 4; return q.comp; };
E.portCost = (G, s, port) => E.cls(s).port * (SG.PORT_COST[SG.PORTS[port].region] || 1) * E.idx(G) * (1.08 - 0.08 * Math.min(1, E.cov(G, 'operations'))) * M.portMult(G, port);
E.canalToll = (G, c, tag, laden) => { const box = c.seg === 'box'; let v = tag === 'suez' ? (box ? c.cap * 80 : c.gt * 4.0) : (box ? c.cap * 100 : c.gt * 3.6); if (!laden) v *= 0.8; v *= E.idx(G) * M.fx(G).toll; if (tag === 'panama' && E.risk(G, 'panamaDry')) v += 400000; return v; };
E.EU = new Set(['RTM', 'HAM', 'AUG', 'ALG', 'ANR', 'GDN', 'GOT', 'HEL', 'PIR', 'GOA', 'VLC']);
E.etsShare = (G, a, b) => { const y = E.year(G); if (y < 2024) return 0; const ph = y === 2024 ? 0.4 : y === 2025 ? 0.7 : 1; const n = (E.EU.has(a) ? 1 : 0) + (E.EU.has(b) ? 1 : 0); return ph * (n === 2 ? 1 : n === 1 ? 0.5 : 0); };

// ---------- valuation ----------
E.value = (G, s) => {
  if (s.own === 'tcin') return 0;
  let v = M.value(G, s.cls, E.age(G, s), s.cond, { eco: s.eco, scrubber: s.scrubber, ext: s.ext, rejuv: s.rejuv }) * MIL;
  // a period charter adds or subtracts what its hire is worth against today's market for the rest of the period
  if (s.emp && (s.emp.type === 'tc' || s.emp.type === 'bb') && s.emp.end > G.day) v += SG.CP.mtm(G, s);
  return Math.max(E.cls(s).ldt * G.mk.cur.scrap * 0.9, v);
};
E.fleetValue = G => G.ships.reduce((a, s) => a + E.value(G, s), 0);
E.debt = G => G.loans.reduce((a, l) => a + l.bal, 0);
E.nbValue = G => G.nbs.reduce((a, n) => a + Math.max(-n.paid, (M.value(G, n.cls, 0, 92) * MIL - n.price) * 0.9) + n.paid, 0);
E.hedgeMtm = G => G.hedges.reduce((a, h) => a + (h.mtm || 0), 0);
E.nav = G => G.co.cash + (SG.Inv ? SG.Inv.total(G) : 0) + E.fleetValue(G) + E.nbValue(G) + E.hedgeMtm(G) - E.debt(G) - G.prefs.reduce((a, p) => a + p.amt, 0);
// a listed company's stake counts at the share price, a private one at its share of net asset value
E.wealth = G => (G.co.listed && E.sharePrice ? E.sharePrice(G) * G.co.playerShares : E.nav(G) * G.co.playerShares / G.co.shares) + G.co.playerCash;
E.recordNav = G => { const b = E.bookBal ? E.bookBal(G) : null; G.navHist.push({ d: G.day, nav: E.nav(G), w: E.wealth(G), fv: E.fleetValue(G), debt: E.debt(G), cash: G.co.cash, inv: SG.Inv ? SG.Inv.total(G) : 0, px: G.co.listed && E.sharePrice ? E.sharePrice(G) : null, sh: G.co.listed ? G.co.shares : null, be: b ? b.eq : null, ba: b ? b.assets : null }); if (G.navHist.length > 600) G.navHist.splice(0, G.navHist.length - 600); };

// ---------- ship creation ----------
E.makeShip = (G, o) => {
  const c = SG.CLASS[o.cls];
  const s = Object.assign({ id: E.uid(G), name: E.shipName(G), cls: o.cls, built: G.day, yard: 'KR', eco: SG.yearOf(o.built ?? G.day) >= 2013,
    scrubber: false, bwts: SG.yearOf(o.built ?? G.day) >= 2017, esd: false, epl: false, df: false, cond: 92,
    flag: G.co.flag, soc: G.co.soc, mgmt: G.co.mgmt, maint: G.co.maint, own: 'owned', cost: 0, bv: 0,
    port: 'SIN', pos: [SG.PORTS.SIN.lat, SG.PORTS.SIN.lon, 0], st: 'idle', voy: null, emp: null, auto: false, speed: 'service',
    lastDock: o.built ?? G.day, retro: [], cii: { fuel: 0, nm: 0, rating: '-', hist: [] }, lastDet: -9999, inc: [], acq: G.day, pnl: { rev: 0, cost: 0 } }, o);
  if (s.port) s.pos = [SG.PORTS[s.port].lat, SG.PORTS[s.port].lon, 0];
  void c;
  return s;
};
E.nextDock = (G, s) => s.lastDock + ((E.age(G, s) >= 15 ? 2.5 : 5) * YR);

// ---------- voyages ----------
// A voyage is a list of legs: {k:'sea', from,to, nm, v, laden, d0, days, route} or {k:'port', at, op, d0, days}
// The way a ship of class c sails: the canals her trade uses, the risks avoided, and what fits through the narrow waters (SG.passage).
// f: share of a full cargo on board; laden without f, she loads less where that is cheaper than the long way round.
E.passage = (G, c, from, to, laden, avoid, f) => SG.passage(c, from, to, { suez: laden ? c.suez : true, panama: E.panamaOk(G, c), avoid: avoid || [], m: G.mk.cur.m, dry: E.risk(G, 'panamaDry') > 0, laden, f: laden ? f : null });
// a port the ship can reach in ballast without passing waters she is too big for
E.canReach = (G, s, port) => s.port === port || E.passage(G, E.cls(s), s.port, port, false, []).ok;
E.routeFor = (G, s, from, to, laden, avoid, f) => E.passage(G, E.cls(s), from, to, laden, avoid, f).rt;
E.defaultAvoid = G => { const a = []; if (E.risk(G, 'red') >= 2) a.push('red', 'suez'); if (E.risk(G, 'bsea') >= 2) a.push('bsea'); return a; };
E.seaLeg = (G, s, from, to, laden, speedKey, avoid, f) => {
  const rt = E.routeFor(G, s, from, to, laden, avoid, f);
  const v = E.speeds(G, s)[speedKey || s.speed] + (laden ? 0 : 0.5);
  let days = rt.nm / (v * 24) * 1.04;
  for (const t of rt.tags) if (t === 'suez' || t === 'panama') days += 1 + (t === 'panama' && E.risk(G, 'panamaDry') ? 4 : 0.3);
  return { k: 'sea', from, to, nm: rt.nm, v, laden, days, rt, tags: rt.tags };
};
E.startVoyage = (G, s, voy, t0 = G.day) => {
  s.voy = voy; voy.i = -1; E.nextLeg(G, s, t0);
};
// a ship that has been sold keeps that status until she is handed over, whatever her last voyage does
const setSt = (s, st) => { if (s.st !== 'sold' && s.st !== 'scrapping') s.st = st; };
E.nextLeg = (G, s, t0) => {
  const voy = s.voy; voy.i++;
  if (voy.i >= voy.legs.length) { voy.end = t0; return E.endVoyage(G, s); }
  const L = voy.legs[voy.i]; L.d0 = t0 ?? G.day;
  const ownerPays = voy.ownerCosts !== false && !L.chCost;
  if (L.k === 'sea') {
    setSt(s, L.laden ? 'laden' : 'ballast'); s.port = null;
    L.route = L.rt;
    // canal tolls and war-risk premiums at leg start
    for (const t of L.tags) {
      if ((t === 'suez' || t === 'panama') && ownerPays) { E.vc(G, s, 'canal', E.canalToll(G, E.cls(s), t, L.laden)); }
      if (['hra', 'red', 'bsea', 'gog'].includes(t)) E.transitRisk(G, s, t, !ownerPays);
    }
  } else {
    setSt(s, L.op === 'load' ? 'load' : L.op === 'disch' ? 'disch' : L.op === 'dock' ? 'dock' : 'port'); s.port = L.at;
    s.pos = [SG.PORTS[L.at].lat, SG.PORTS[L.at].lon, 0];
    if (L.op === 'load' && voy.fix && G.day > voy.fix.lc1) voy.fix.lateD = G.day - voy.fix.lc1;
    if (L.op === 'load' && voy.fix && G.day > voy.fix.lc1 + 1) {
      // missed cancelling date (Ch.3 laycan / cancelling clause)
      const f = voy.fix, q = G.mk.cur[s.cls];
      const mktNow = f.basis === 'trip' ? q.spot * K : null;
      const p = (mktNow ? (mktNow < f.rate ? 0.6 : 0.2) : (q.spot < (f.est ? f.est.tce / K : q.spot) ? 0.55 : 0.25));
      if (r(G) < p) {
        SG.BR.mark(G, f.ch, 12, 0.4, 'Voyage cancelled', s, [[-60, 'arrived after the cancelling date']]);
        E.news(G, `${s.name}: charterers cancel`, `She arrived at ${SG.PORTS[L.at].name} after the cancelling date (${SG.fmtDate(f.lc1)}). ${f.ch} declared the charter cancelled.`, 'bad', s.id);
        if (f.coa) { const o = E.mkOrder(G, s.cls, { lane: [f.load, f.disch, 1, f.cargo], lcIn: 3, exp: 3, coa: f.coa }); if (o) { o.fixedRate = f.rate; G.orders.push(o); } }
        s.voy = null; s.emp = null; return E.open(G, s);
      }
    }
    if (L.op === 'line') return SG.LN.arrive(G, s, L);
    if (L.op === 'load' || L.op === 'disch') {
      const rw = r(G), wait = Math.max(0, (SG.CONGESTION[L.at] || 0.6) * (0.4 + 1.2 * rw) + M.wait(G, L.at) * (0.6 + 0.8 * rw));
      const ops = L.ops * (0.85 + 0.5 * r(G));
      // arriving before laycan: the ship waits for the laycan to open (time does not count)
      L.early = L.op === 'load' && voy.fix ? Math.max(0, voy.fix.lc0 - L.d0) : 0;
      L.wait = wait; L.opsDays = ops; L.days = L.early + wait + ops + 0.35;
      if (ownerPays) E.vc(G, s, 'ports', E.portCost(G, s, L.at));
      if (L.op === 'load' && voy.fix && voy.fix.trip) voy.fix.deliv = G.day;
      E.portCall(G, s, L.at);
    }
  }
};
E.legDone = (G, s, L) => {
  const voy = s.voy;
  if (L.k === 'port' && voy.fix && (L.op === 'load' || L.op === 'disch')) {
    const f = voy.fix;
    f.used = (f.used || 0) + L.opsDays * 24 + (f.wibon ? L.wait * 24 : 0);
    if (L.op === 'load' && f.freight) { const amt = f.freight * 0.95; f.paid = amt; E.book(G, 'freight', amt); s.pnl.rev += amt; E.sl(G, s, 'freight', amt); }
    if (L.op === 'load' && f.trip && f.bb) { E.book(G, 'hire', f.bb); s.pnl.rev += f.bb; E.sl(G, s, 'hire', f.bb); }
    if (L.op === 'disch') E.settleVoyage(G, s);
  }
  if (L.k === 'port' && L.op === 'dock') E.finishDock(G, s);
};
E.settleVoyage = (G, s) => {
  const f = s.voy.fix; if (!f || f.settled) return; f.settled = true;
  if (f.freight) { const bal = f.freight - (f.paid || 0); E.book(G, 'freight', bal); s.pnl.rev += bal; E.sl(G, s, 'freight', bal); }
  if (f.trip) { const hire = f.rate * Math.max(1, G.day - (f.deliv || f.d0)); f.freightGross = hire + (f.bb || 0); E.book(G, 'hire', hire); s.pnl.rev += hire; E.sl(G, s, 'hire', hire); }
  const comm = (f.freightGross || 0) * f.comm; if (comm) E.vc(G, s, 'comm', comm);
  if (f.layHours) {
    const over = f.used - f.layHours;
    let dem = over > 0 ? over / 24 * f.dem : (f.despatch ? over / 24 * f.dem / 2 : 0);
    if (dem > 0 && r(G) < 0.35 * Math.max(0, 1 - E.cov(G, 'operations'))) { E.news(G, 'Demurrage claim time-barred', `${s.name}: $${(dem / K).toFixed(0)}k demurrage lost — documents not submitted in time (operations understaffed).`, 'co', s.id); dem = 0; }
    if (dem) { E.book(G, 'dem', dem); s.pnl.rev += dem; E.sl(G, s, 'dem', dem); f.demAmt = dem; }
  }
  if (f.etsCost) E.vc(G, s, 'ets', f.etsCost);
  if (f.coa) { const coa = G.coas.find(c => c.id === f.coa); if (coa) coa.done++; }
  // cargo claims (Ch.3 post-fixture: shortage / contamination)
  if (r(G) < 0.025 / E.crewComp(G, s) / E.mgmtQ(G, s)) { f.claim = 1; E.decide(G, s, 'cargoClaim', { ch: f.ch, amt: Math.round((40 + 200 * r(G)) * K * E.idx(G)) }); }
  else if (r(G) < (f.trader ? 0.07 : 0.03)) E.decide(G, s, 'loi', { ch: f.ch });
  f.tce = (s.pnl.rev - (f.rev0 || 0) - (f.vc || 0)) / Math.max(1, (G.day - f.d0));
};
E.endVoyage = (G, s) => {
  const voy = s.voy; s.voy = null;
  if (voy.kind === 'ballast') E.news(G, `${s.name} arrived ${SG.PORTS[s.port].name}`, 'Repositioned in ballast and waiting for orders.', 'co', s.id);
  if (voy.kind === 'spot' || voy.kind === 'coa') {
    const f = voy.fix; if (!f.settled) E.settleVoyage(G, s);
    E.news(G, `${s.name} completed discharge`, `${f.cargo} at ${SG.PORTS[voy.legs[voy.legs.length - 1].at].name}. Voyage result ${f.tce ? '$' + Math.round(f.tce).toLocaleString() + '/day TCE' : ''}${f.demAmt ? ', demurrage $' + Math.round(f.demAmt / K) + 'k' : ''}.`, 'co', s.id);
    SG.BR.voyage(G, s, f);
    s.emp = null;
  }
  if (s.emp && s.emp.type === 'line') return SG.LN.next(G, s, voy.end);
  if (s.emp && ['tc', 'pool', 'bb'].includes(s.emp.type)) { if (s.emp.end && G.day >= s.emp.end) return E.redeliver(G, s); return E.tradeLoop(G, s); }
  if (s.st === 'sold' || s.st === 'scrapping') { s.pendingDock = s.nextFix = null; return; }
  s.st = 'idle';
  if (s.own === 'tcin' && G.day >= s.hire.end) return E.redeliverIn(G, s);
  if (s.pendingDock) return E.goDock(G, s, s.pendingDock);
  if (s.nextFix) { const p = s.nextFix; s.nextFix = null; return E.startFixture(G, s, p); }
  if (s.back && SG.LN.back(G, s)) return; // out of dry dock and back to her line
  E.open(G, s);
};
E.open = (G, s) => {
  if (s.st === 'sold' || s.st === 'scrapping') { s.voy = null; return; }
  s.st = 'idle'; s.emp = null;
  if (s.own === 'tcin' && G.day >= s.hire.end) return E.redeliverIn(G, s);
  if (s.auto && E.autoFix) { if (E.autoFix(G, s)) return; }
  E.alert(G, `${s.name} is open`, `Open at ${SG.PORTS[s.port].name}. Fix her on the spot market, a time charter or a pool.`, s.id, true, 'open');
};
// 'open' alerts lapse once the ship is fixed, sold or otherwise employed
E.pruneAlerts = G => { if (G.alerts.some(a => a.k === 'open')) G.alerts = G.alerts.filter(a => { if (a.k !== 'open') return true; const s = E.ship(G, a.ship); return s && s.st === 'idle' && !s.pendingFix && !s.voy; }); };
// Charterer-directed trading (time charter, pool, bareboat): synthetic voyages for movement and CII
E.tradeLoop = (G, s) => {
  const c = E.cls(s);
  let legs;
  if (c.seg === 'box') {
    const to = SG.pick(G, SG.BOX_HUBS.filter(h => h !== s.port));
    legs = [E.seaLeg(G, s, s.port, to, true, 'service', E.defaultAvoid(G)), { k: 'port', at: to, op: 'call', days: 1.5 }];
  } else {
    const lanes = E.lanes(G, s.cls); const ln = SG.wpick(G, lanes, l => l[2]);
    legs = [];
    if (s.port !== ln[0]) legs.push(E.seaLeg(G, s, s.port, ln[0], false, 'service', E.defaultAvoid(G)));
    legs.push({ k: 'port', at: ln[0], op: 'call', days: 1.5 + 2 * r(G) }, E.seaLeg(G, s, ln[0], ln[1], true, 'service', E.defaultAvoid(G)), { k: 'port', at: ln[1], op: 'call', days: 1.5 + 2 * r(G) });
  }
  E.startVoyage(G, s, { kind: 'trade', legs, ownerCosts: false, ownerFuel: false });
};
E.lanes = (G, cls) => { const c = SG.CLASS[cls]; const key = c.seg === 'lng' ? 'LNG' : cls; const y = E.year(G); return (SG.LANES[key] || []).filter(l => (!l[4] || y >= l[4]) && (!l[5] || y <= l[5])); };

// ---------- daily loop ----------
E.step = G => {
  G.day++;
  const d = G.day, t = SG.ymd(d);
  M.daily(G, d);
  if (SG.SM) SG.SM.day(G);
  E.histEvents(G);
  for (const s of G.ships.slice()) E.shipDay(G, s);
  E.contractsDay(G);
  E.nbDay(G);
  SG.BR.day(G);
  SG.LN.day(G);
  SG.Rivals.day(G);
  if (E.marketsDay) E.marketsDay(G);
  if (E.financeDay) E.financeDay(G);
  E.decisionsDay(G);
  E.pruneAlerts(G);
  if (t.day === 1) E.monthEnd(G);
  if (t.day === 1 && t.m === 0) E.yearEnd(G);
  if (d % 7 === 0) E.recordNav(G);
  if (SG.Inv) SG.Inv.day(G);
  E.solvency(G);
};

E.histEvents = G => {
  while (G.histIdx < SG.EVENTS.length) {
    const e = SG.EVENTS[G.histIdx]; const ed = SG.dayOf(+e[0].slice(0, 4), +e[0].slice(5, 7) - 1, +e[0].slice(8, 10));
    if (ed > G.day) break;
    G.histIdx++;
    if (G.mk.cur.m >= G.mk.simStart) continue;
    E.news(G, e[1], e[2], 'world');
    if (e[3] === 'linerbust' && !SG.Rivals.failNamed(G, 'Hanseo Shipping')) E.charterDefault(G, 'Hanseo Shipping');
    if (e[3] === 'covid') E.alert(G, 'Crew change crisis', 'Port restrictions halt crew rotations. Seafarers stuck aboard past contract end breach MLC 2006 limits.', null, false);
  }
  const lg = G.mk.evLog;
  while (lg.length && (lg[0].d != null ? lg[0].d <= G.day : lg[0].m <= G.mk.cur.m)) {
    const e = lg.shift(), sc = e.id && SG.SCEN[e.id];
    if (!sc) { E.news(G, e.t, e.x, 'world'); continue; }
    E.news(G, sc.t, sc.x, 'world'); G.news[0].ref = sc.ref; G.news[0].sid = sc.id; if (sc.fut) G.news[0].fut = 1;
    E.scenarioStart(G, sc);
  }
};
// immediate consequences of a world-event scenario for the player's company
E.scenarioStart = (G, sc) => {
  const act = sc.act || '';
  if (act.startsWith('default:')) {
    // a charterer of that kind fails: if it is one of yours, the charter ends unpaid
    const kind = act.slice(8), names = [...new Set(G.ships.filter(s => s.emp && s.emp.ch && !s.emp.def && G.day < s.emp.end).map(s => s.emp.ch))]
      .filter(n => { const c = SG.Rivals.client(G, n); return c && c.kind === kind; });
    // a company from the ranking goes under; its charters with you end with it
    if (names.length) { const n = names[Math.floor(r(G) * names.length)]; if (!SG.Rivals.failNamed(G, n)) E.charterDefault(G, n); } else SG.Rivals.failKind(G, kind);
  }
  if (act === 'suezq') for (const s of G.ships) {
    const L = s.voy && s.voy.legs[s.voy.i];
    if (L && L.k === 'sea' && L.tags.includes('suez')) { const days = 3 + Math.round(4 * r(G)); E.delay(G, s, days, 'weather'); E.news(G, `${s.name} held in the canal queue`, `${days} days lost waiting for the canal to reopen.`, 'bad', s.id); }
  }
  if (act === 'yard') {
    const n = G.nbs.filter(x => !x.delayChecked);
    if (n.length) { const x = n[Math.floor(r(G) * n.length)]; x.delayChecked = true; E.decide(G, null, 'yardDelay', { nb: x.id, cls: SG.CLASS[x.cls].name, yard: x.yard, months: 3 + Math.round(8 * r(G)) }); }
  }
  const dc = sc.dec; if (!dc) return;
  if (dc.need === 'loans' && !G.loans.some(l => l.coupon == null)) return;
  let ship = null;
  if (dc.need === 'ship') {
    const segs = dc.segs ? dc.segs.split(' ') : null;
    const pool = G.ships.filter(s => s.own !== 'tcin' && s.st !== 'sold' && (!segs || segs.includes(E.cls(s).seg)));
    if (!pool.length) return;
    ship = pool[Math.floor(r(G) * pool.length)];
  }
  if ((dc.need === 'co' || dc.need === 'loans') && !G.ships.length) return;
  E.decide(G, ship, 'scen', { sid: sc.id });
};
// money for a scenario decision option, $
E.scenCost = (G, s, o, k) => {
  const own = G.ships.filter(x => x.own !== 'tcin').length;
  let v = (k === 'gcost' ? (o.gamble ? o.gamble[1] : 0) : k === 'gain' ? (o.gain || 0) : (o.cost || 0) + (o.costPer || 0) * own) * K * E.idx(G);
  if (o.sz && s) v *= E.cls(s).dd;
  return v;
};

E.shipDay = (G, s) => {
  const c = E.cls(s);
  // running costs
  const ox = E.opexDay(G, s), mf = E.mgmtFeeDay(G, s);
  if (ox) { E.book(G, 'opex', -ox); s.pnl.cost += ox; E.sl(G, s, 'opex', -ox); }
  if (mf) { E.book(G, 'mgmt', -mf); s.pnl.cost += mf; E.sl(G, s, 'mgmt', -mf); }
  G.co.kpi.shipDays++;
  // condition decay
  if (s.own !== 'tcin') {
    const lessee = s.emp && s.emp.type === 'bb' ? 1.3 : 1;
    const dec = 0.007 * (1 + E.effAge(G, s) / 15) * (E.pastLife(G, s) > 0 ? 1.5 : 1) * SG.MAINT[s.maint].decay / E.mgmtQ(G, s) * (s.st === 'layup' ? (s.layup === 'cold' ? 0.8 : 0.4) : 1) * lessee;
    s.cond = Math.max(5, s.cond - dec);
  }
  // movement
  if (s.voy) {
    const L = s.voy.legs[s.voy.i];
    if (L && L.k === 'sea') {
      const frac = Math.min(1, (G.day - L.d0) / L.days);
      const p = SG.pointAt(L.route, frac * L.route.cum[L.route.cum.length - 1]); if (p) s.pos = p;
      // fuel at sea (owner pays on own voyages)
      const t = E.consAt(G, s, L.v, L.laden);
      s.cii.fuel += t; s.cii.nm += L.v * 24;
      if (s.voy.ownerFuel !== false && !L.chFuel) { E.vc(G, s, 'bunkers', t * E.fuelPrice(G, s)); if (s.voy.fix) s.voy.fix.fuelT = (s.voy.fix.fuelT || 0) + t; }
      if (!s.inBreak) E.seaIncidents(G, s);
    } else if (L) { const t = c.cons * 0.12 * (L.op === 'disch' && ['crude', 'product'].includes(c.seg) ? 2 : 1); s.cii.fuel += t; if (s.voy.ownerFuel !== false && !L.chFuel && L.op !== 'dock') E.vc(G, s, 'bunkers', t * E.fuelPrice(G, s)); }
    // legs end at fractional times; several short legs can complete within one day
    let LL = L, guard = 0;
    while (s.voy && LL && G.day >= LL.d0 + LL.days && guard++ < 6) { const end = LL.d0 + LL.days, v0 = s.voy; E.legDone(G, s, LL); if (s.voy !== v0) break; E.nextLeg(G, s, end); LL = s.voy && s.voy.legs[s.voy.i]; }
  } else if (s.st === 'layup' || s.st === 'idle') { s.cii.fuel += c.cons * (s.st === 'layup' ? 0.02 : 0.08); }
  if (s.st !== 'layup' && s.st !== 'idle') { if (s.offUntil && G.day < s.offUntil) G.co.kpi.offhire++; }
  // class / survey deadlines
  if (s.own !== 'tcin' && s.st !== 'dock') {
    const due = E.nextDock(G, s);
    if (G.day === Math.round(due - 90)) E.alert(G, `${s.name}: dry dock due`, `Special survey due ${SG.fmtDate(due)}. Schedule a dry dock (Technical) to keep class.`, s.id, false);
    if (G.day > due + 60 && !s.classSusp) { s.classSusp = true; E.alert(G, `${s.name}: class suspended`, 'Survey overdue. Insurance cover lapses and charterers will not fix her until she is dry-docked.', s.id, true); }
  }
  if (s.emp && s.emp.type === 'pool') { const q = G.mk.cur[s.cls]; const pr = q.spot * K * (0.985 + 0.02 * (E.crewComp(G, s) - 1)) * (s.eco ? 1 : 0.95) * SG.BR.pool(G, s.cls) * (1 - 0.0125) - 300 * E.idx(G); if (!s.offUntil || G.day >= s.offUntil) { s.emp.acc = (s.emp.acc || 0) + pr; } }
};

E.portCall = (G, s, port) => {
  // Port State Control (Ch.1 KPIs, Ch.6 MLC & PSC)
  if (s.own === 'tcin' || r(G) > 0.16) return;
  const k = G.co.kpi; k.psc++;
  const f = SG.FLAG[s.flag].psc * SG.CLASS_SOC[s.soc].psc * (1 + Math.max(0, E.age(G, s) - 12) / 15) * (1 + Math.max(0, 75 - s.cond) / 25) / E.crewComp(G, s) / Math.min(1.1, 0.6 + 0.45 * E.cov(G, 'hsqe'));
  const defs = Math.max(0, Math.round(rn(G) * 1.2 + 1.6 * f - 1.4));
  if (defs === 0) { k.pscClean++; return; }
  if (r(G) < Math.min(0.35, 0.025 * f * f) * M.fx(G).psc + (s.mlcBreach ? 0.25 : 0)) {
    k.det++; s.lastDet = G.day; const days = 2 + Math.round(5 * r(G));
    const cost = (60 + 120 * r(G)) * K * E.idx(G);
    E.book(G, 'claims', -cost); s.pnl.cost += cost; E.sl(G, s, 'claims', -cost); E.delay(G, s, days, 'detention');
    E.news(G, `${s.name} detained by Port State Control`, `${defs} deficiencies at ${SG.PORTS[port].name}${s.mlcBreach ? ' including MLC crew contract breaches' : ''}. ${days} days lost and $${Math.round(cost / K)}k in rectification.`, 'bad', s.id);
  }
};
E.delay = (G, s, days, why) => {
  SG.BR.lost(G, s, days, why);
  if (s.voy) { const L = s.voy.legs[s.voy.i]; if (L) L.days += days; }
  s.offUntil = Math.max(s.offUntil || 0, G.day) + days;
  // time-charter off-hire (none under a hell-and-high-water clause: hire runs whatever happens)
  if (s.emp && s.emp.type === 'tc' && why !== 'weather' && !(s.emp.t && s.emp.t.hhw)) { const ded = s.emp.rate * days; E.book(G, 'hire', -ded); s.pnl.rev -= ded; E.sl(G, s, 'hire', -ded); E.lohClaim(G, s, days, s.emp.rate); }
  else if (s.emp && s.emp.type === 'pool') { s.emp.acc = (s.emp.acc || 0) - G.mk.cur[s.cls].spot * K * days; }
};
E.lohClaim = (G, s, days, rate) => {
  if (!G.co.ins.loh) return;
  s.lohDays = (s.lohDays || 0) + days;
  if (s.lohDays > 14) { const pay = Math.min(s.lohDays - 14, days) * rate; if (pay > 0) { E.book(G, 'claims', pay); E.sl(G, s, 'claims', pay); E.news(G, 'Loss-of-hire claim paid', `${s.name}: underwriters pay $${Math.round(pay / K)}k for off-hire beyond the 14-day deductible.`, 'co', s.id); } }
};
E.seaIncidents = (G, s) => {
  if (s.own === 'tcin') return;
  const q = E.mgmtQ(G, s), cc = E.crewComp(G, s), age = E.effAge(G, s);
  const pBrk = 1 / (YR * 6) * Math.pow(1 + Math.max(0, 80 - s.cond) / 33, 1.5) / q * (1 + age / 30) * (s.classSusp ? 2 : 1);
  if (r(G) < pBrk) {
    G.co.kpi.brk++;
    const cost = E.cls(s).dd * (150 + 650 * r(G)) * K * E.idx(G), days = 2 + Math.round(10 * r(G));
    E.decide(G, s, 'breakdown', { cost, days });
  }
  if (r(G) < 1 / (YR * 45) / Math.pow(cc, 2)) { G.co.kpi.coll++; E.decide(G, s, 'collision', { cost: E.cls(s).dd * (1 + 4 * r(G)) * MIL * E.idx(G), days: 10 + Math.round(25 * r(G)), spill: ['crude', 'product', 'chem'].includes(E.cls(s).seg) && r(G) < 0.25 }); }
  if (r(G) < 0.3 / YR / cc) { G.co.kpi.ltis++; if (r(G) < 0.5) E.decide(G, s, 'medevac', {}); }
  if (E.risk(G, 'covid') && s.own !== 'tcin' && G.day - (s.lastCrewChange || G.day - 1) > 120 && !s.pendingCrew) { s.pendingCrew = true; E.decide(G, s, 'crewChange', {}); }
  if (s.emp && s.emp.type === 'tc' && r(G) < 0.0008 * (s.cond < 70 ? 3 : 1)) E.decide(G, s, 'speedClaim', { amt: s.emp.rate * 30 * 0.04 });
};
E.transitRisk = (G, s, tag, chartererPays) => {
  const lvl = E.risk(G, tag); if (!lvl) return;
  const prem = E.warPremium(G, tag) * E.value(G, s);
  if (prem && !chartererPays) E.vc(G, s, 'war', prem);
  if (tag === 'hra' || tag === 'gog') { s.pendingTransit = tag; E.decide(G, s, 'piracy', { tag, lvl }); }
  if (tag === 'red' && lvl >= 2 && r(G) < 0.02) { const dmg = (1 + 4 * r(G)) * MIL; E.decide(G, s, 'attack', { cost: dmg, days: 8 + Math.round(20 * r(G)) }); }
};

// ---------- decisions (book scenarios) ----------
const fmtUsd = v => v >= MIL ? '$' + (v / MIL).toFixed(1) + 'm' : '$' + Math.round(v / K) + 'k';
const DEC = {
  // decisions raised by world-event scenarios (js/scenarios.js)
  scen: (G, s, p) => {
    const d = SG.SCEN[p.sid].dec, fill = (txt, o) => txt.replace('{ship}', s ? s.name : 'your ship').replace('{cost}', fmtUsd(E.scenCost(G, s, o || {}, 'cost'))).replace('{gcost}', fmtUsd(E.scenCost(G, s, o || {}, 'gcost'))).replace('{gain}', fmtUsd(E.scenCost(G, s, o || {}, 'gain')));
    return { t: (s ? s.name + ': ' : '') + d.t, x: fill(d.x) + ' (World event: ' + SG.SCEN[p.sid].t + '.)', o: d.o.map(o => [o[0], o[1], fill(o[2], o[3])]) };
  },
  breakdown: (G, s, p) => ({ t: `${s.name}: main engine failure`, x: `Engine damage at sea. Estimated repair $${Math.round(p.cost / K)}k and ${p.days} days off-hire.${G.co.ins.ded ? ` H&M deductible $${G.co.ins.ded}k.` : ''}`, o: [
    ['tow', 'Tow to nearest port and repair properly', 'Full cost, H&M claim above deductible'],
    ['fix', 'Crew repairs at sea, permanent repair at next dock', 'Half the days, cheaper now, condition suffers'] ] }),
  collision: (G, s, p) => ({ t: `${s.name}: collision`, x: `Collision in congested waters. Hull damage ~$${(p.cost / MIL).toFixed(1)}m${p.spill ? ' and an oil spill' : ''}. ${p.days} days lost. Activate the office emergency response team.`, o: [
    ['ert', 'Full emergency response, notify P&I and class', 'Costs contained by preparedness and insurance'],
    ['min', 'Minimal response, handle quietly', 'Saves fees now; risks fines and reputation'] ] }),
  medevac: (G, s) => ({ t: `${s.name}: crew injury`, x: 'A seafarer is seriously injured (lost-time injury). The master requests a medical evacuation.', o: [
    ['dev', 'Deviate to nearest port for medevac', 'About 1.5 days and $40k; P&I covers medical costs'],
    ['heli', 'Arrange helicopter evacuation', 'Faster, $90k'] ] }),
  crewChange: (G, s) => ({ t: `${s.name}: crew overdue for relief`, x: 'COVID-19 restrictions: crew members have passed 11 months aboard. MLC 2006 limits service to 11 months.', o: [
    ['dev', 'Deviate to Singapore for a crew change', '$85k and 3 days; seafarers repatriated'],
    ['extend', 'Extend contracts', 'No cost now; fatigue, MLC breach and PSC detention risk'] ] }),
  piracy: (G, s, p) => ({ t: `${s.name}: entering ${p.tag === 'hra' ? 'the High Risk Area (Gulf of Aden)' : 'the Gulf of Guinea'}`, x: `Piracy risk is ${p.lvl >= 2 ? 'high' : 'elevated'}. Best Management Practices apply. Choose protection for this transit.`, o: [
    ['guards', 'Embark armed security team', `$${p.tag === 'hra' ? 45 : 30}k; hijack risk minimal`],
    ['bmp', 'BMP measures only (razor wire, citadel)', '$8k; some residual risk'],
    ['none', 'Proceed without extra measures', 'No cost; highest risk'] ] }),
  attack: (G, s, p) => ({ t: `${s.name}: struck in the Red Sea`, x: `A missile hit causes damage of ~$${(p.cost / MIL).toFixed(1)}m. Crew are safe. War-risk underwriters respond.`, o: [['ok', 'Divert to nearest safe port for repairs', `${p.days} days`]] }),
  cargoClaim: (G, s, p) => ({ t: `${s.name}: cargo claim`, x: `Receivers claim $${Math.round(p.amt / K)}k for shortage/contamination at discharge.`, o: [
    ['pandi', 'Refer to P&I club and defend', 'Club handles; you pay the $25k deductible'],
    ['settle', 'Settle commercially now', 'Pay 60% of the claim; protects the relationship'] ] }),
  loi: (G, s) => ({ t: `${s.name}: discharge without bills of lading?`, x: 'The original bills of lading have not reached the discharge port. Charterers request delivery against their Letter of Indemnity (misdelivery is excluded from P&I cover).', o: [
    ['accept', 'Discharge against the LOI', 'No delay; small risk of a misdelivery claim'],
    ['wait', 'Wait for the original bills', '2-5 days waiting, at charterers\' time'] ] }),
  speedClaim: (G, s, p) => ({ t: `${s.name}: under-performance claim`, x: `Time charterers deduct $${Math.round(p.amt / K)}k for failing the warranted speed and consumption (hull fouling).`, o: [
    ['clean', 'Underwater hull cleaning and propeller polish', '$60k; restores performance'],
    ['accept', 'Accept the deduction', 'Pay the deduction'] ] }),
  offspec: (G, s) => ({ t: `${s.name}: off-specification bunkers`, x: 'Lab analysis of the MARPOL sample shows the stem exceeds catalytic fines limits.', o: [
    ['debunker', 'De-bunker and re-stem', '$120k and 2 days'],
    ['use', 'Burn it with extra purifier care', 'No cost now; engine damage risk'] ] }),
  complaint: (G, s, p) => ({ t: `${p.ch} complains`, x: `${s ? s.name + ': t' : 'T'}he charterer is unhappy with your service (${p.why}). Customers who feel ignored take their business elsewhere.`, o: [
    ['pay', `Offer ${fmtUsd(p.amt)} as compensation`, 'Repairs most of the damage'],
    ['meet', 'Visit them, explain and apologise', `About ${fmtUsd(12 * K * E.idx(G))}; repairs some of it`],
    ['refuse', 'Reject the complaint', 'No cost; the relationship suffers further'] ] }),
  renew: (G, s, p) => ({ t: `${s.name}: ${p.ch} wants to keep her`, x: `Her charter ends on ${SG.fmtDate(p.end)}. ${p.ch} is happy with your service and offers to renew directly for ${p.yrs >= 1 ? p.yrs + ' year' + (p.yrs > 1 ? 's' : '') : Math.round(p.yrs * 12) + ' months'} at $${Math.round(p.rate).toLocaleString('en-US')}/day. Market hire for that period is about $${Math.round(p.mkt).toLocaleString('en-US')}/day.`, o: [
    ['take', `Renew at $${Math.round(p.rate).toLocaleString('en-US')}/day`, 'No idle days, no broker commission'],
    ['no', 'Let the charter end', 'She is free on the day it ends'] ] }),
  unpaid: (G, s, p) => ({ t: `${s.name}: hire not received`, x: `${p.ch} has missed a hire payment. The charter party allows suspension of service or withdrawal of the vessel.`, o: [
    ['withdraw', 'Serve notice and withdraw the vessel', `Ship returns to you; market TC is $${Math.round(p.mkt).toLocaleString()}/day`],
    ['wait', 'Give them time to pay', 'Keep the charter; payment may still fail'] ] }),
  reneg: (G, s, p) => ({ t: `${s.name}: ${p.ch} asks for a hire cut`, x: `The charter pays $${Math.round(p.rate).toLocaleString('en-US')}/day; today's market for the remaining ${p.months} months is about $${Math.round(p.mkt).toLocaleString('en-US')}/day. ${p.ch} says the charter is no longer viable and asks for $${Math.round(p.cut).toLocaleString('en-US')}/day.${p.hhw ? ' Your hell-and-high-water clause makes the hire payable whatever happens: only insolvency stops it.' : ' If you refuse it may redeliver the ship early and leave you to claim damages in arbitration.'}`, o: [
    ['cut', `Agree to $${Math.round(p.cut).toLocaleString('en-US')}/day`, 'Keeps the ship employed and the charterer on side'],
    ['refuse', 'Insist on the charter party', p.hhw ? 'They are bound to pay; a small risk they cannot' : 'They may keep paying, or walk away'] ] }),
  cinOpt: (G, s, p) => ({ t: `${s.name}: declare your option?`, x: `Your charter from ${p.owner} ends on ${SG.fmtDate(p.end)}. You hold an option to keep her ${p.yrs >= 1 ? p.yrs + ' year(s)' : Math.round(p.yrs * 12) + ' months'} more at $${Math.round(p.rate).toLocaleString('en-US')}/day; hire for that period is about $${Math.round(p.mkt).toLocaleString('en-US')}/day in today's market.`, o: [
    ['declare', `Declare the option at $${Math.round(p.rate).toLocaleString('en-US')}/day`, 'She stays in your fleet'],
    ['lapse', 'Let it lapse', 'She goes back to her owners at the end of the charter'] ] }),
  covenant: (G, s, p) => ({ t: `Loan covenant breach: ${p.lender}`, x: `Collateral value is ${Math.round(p.ratio * 100)}% of the outstanding loan; the minimum value clause requires ${Math.round(p.req * 100)}%. Cure within 30 days.`, o: [
    ['prepay', `Prepay $${(p.cure / MIL).toFixed(1)}m to restore the ratio`, 'Uses cash'],
    ['waiver', 'Request a waiver', `Fee 0.5% and margin +0.5%; with your credit profile the bank agrees in about ${Math.round(SG.CR.waiverP(G) * 10)} of 10 cases`],
    ['ignore', 'Do nothing', 'Event of default after 30 days: the bank may force a sale'] ] }),
  peExit: G => SG.PE.decision(G),
  yardDelay: (G, s, p) => ({ t: `Newbuilding delay: ${p.cls} at ${SG.YARDS[p.yard].name}`, x: `The yard advises a ${p.months}-month delivery delay.${p.months >= 6 ? ' The refund guarantee lets you cancel and recover installments with interest.' : ''}`, o: p.months >= 6 ? [['keep', 'Accept the delay', 'Yard pays liquidated damages'], ['cancel', 'Cancel the contract', 'Installments refunded with 5% interest']] : [['keep', 'Accept the delay', 'Yard pays liquidated damages']] }),
};
E.decide = (G, s, type, p) => {
  const key = type + ':' + (s ? s.id : '') + ':' + (p.loan || p.nb || p.sid || '');
  if (G.decisions.some(d => d.key === key)) return;
  const def = DEC[type](G, s, p);
  G.decisions.push({ id: E.uid(G), key, type, ship: s ? s.id : null, p, t: def.t, x: def.x, o: def.o, d: G.day, due: G.day + (p.due || (type === 'covenant' ? 30 : 5)) });
  G.pauseReq = true;
};
// a decision about a ship lapses when the ship leaves the fleet (sold, scrapped, redelivered)
const lapsed = (G, d) => d.ship != null && !E.ship(G, d.ship);
E.decisionsDay = G => { G.decisions = G.decisions.filter(d => !lapsed(G, d)); for (const dec of G.decisions.slice()) if (G.day >= dec.due) E.resolve(G, dec.id, dec.o[dec.o.length - 1][0], true); };
E.resolve = (G, id, opt, auto) => {
  const dec = G.decisions.find(x => x.id === id); if (!dec) return;
  G.decisions = G.decisions.filter(x => x.id !== id);
  if (lapsed(G, dec)) return;
  const s = E.ship(G, dec.ship), p = dec.p, ded = G.co.ins.ded * K, idx = E.idx(G);
  const say = (t, x, kind = 'co') => E.news(G, t, x, kind, s && s.id);
  switch (dec.type) {
    case 'breakdown': {
      let cost = p.cost, days = p.days;
      if (opt === 'fix') { cost *= 0.45; days = Math.ceil(days / 2); s.cond = Math.max(5, s.cond - 6); }
      const rec = s.classSusp ? 0 : Math.max(0, cost - ded); E.book(G, 'claims', -(cost - rec)); s.pnl.cost += cost - rec; E.sl(G, s, 'claims', -(cost - rec));
      E.delay(G, s, days, 'breakdown'); G.co.kpi.offhire += days;
      say(`${s.name} repaired`, `${days} days off-hire; net cost after H&M $${Math.round((cost - rec) / K)}k.`); break; }
    case 'collision': {
      const net = opt === 'ert' ? Math.min(p.cost, ded) + 60 * K * idx : p.cost * 0.35 + (p.spill ? 2 * MIL : 0);
      E.book(G, 'claims', -net); s.pnl.cost += net; E.sl(G, s, 'claims', -net); E.delay(G, s, p.days, 'collision');
      if (p.spill) { G.co.kpi.spills++; G.co.rep -= opt === 'ert' ? 4 : 12; }
      if (opt !== 'ert') G.co.rep -= 4;
      if (G.co.ins.pandi === 'fixed' && p.spill) { const x = 3 * MIL * r(G); E.book(G, 'claims', -x); E.sl(G, s, 'claims', -x); say('Fixed-premium P&I limit exceeded', `Spill liabilities above the policy limit cost an extra $${(x / MIL).toFixed(1)}m.`, 'bad'); }
      say(`${s.name}: casualty handled`, `Net cost $${(net / MIL).toFixed(2)}m after insurance.`, 'bad'); break; }
    case 'medevac': { const c = (opt === 'dev' ? 40 : 90) * K * idx; E.book(G, 'claims', -c); E.sl(G, s, 'claims', -c); if (opt === 'dev') E.delay(G, s, 1.5, 'deviation'); break; }
    case 'crewChange': s.pendingCrew = false;
      if (opt === 'dev') { E.book(G, 'claims', -85 * K * idx); E.sl(G, s, 'claims', -85 * K * idx); E.delay(G, s, 3, 'deviation'); s.lastCrewChange = G.day; s.mlcBreach = false; }
      else { s.mlcBreach = true; G.co.kpi.mlc++; G.co.kpi.crewLate++; s.lastCrewChange = G.day - 60; } break;
    case 'piracy': {
      const cost = { guards: (p.tag === 'hra' ? 45 : 30) * K, bmp: 8 * K, none: 0 }[opt];
      if (cost) { E.book(G, 'war', -cost); E.sl(G, s, 'war', -cost); }
      const base = (p.tag === 'hra' ? 0.012 : 0.006) * (p.lvl >= 2 ? 1 : 0.35);
      const pr = base * { guards: 0.02, bmp: 0.35, none: 1 }[opt];
      if (r(G) < pr) {
        G.co.kpi.piracy++; const days = 60 + Math.round(150 * r(G)); const ransom = (3 + 6 * r(G)) * MIL;
        const paid = G.co.ins.kr ? ransom * 0.1 : ransom; E.book(G, 'claims', -paid); E.sl(G, s, 'claims', -paid); E.delay(G, s, days, 'piracy'); G.co.rep -= 6;
        say(`${s.name} HIJACKED`, `Pirates hold the ship and crew for ${days} days. Ransom $${(ransom / MIL).toFixed(1)}m${G.co.ins.kr ? ', mostly covered by K&R insurance' : ''}.`, 'bad');
      } break; }
    case 'attack': { const net = Math.min(p.cost, 0.2 * p.cost + ded); E.book(G, 'claims', -net); E.sl(G, s, 'claims', -net); E.delay(G, s, p.days, 'attack'); G.co.kpi.coll++; break; }
    case 'cargoClaim': { const c = opt === 'settle' ? p.amt * 0.6 : Math.min(p.amt, 25 * K) + (r(G) < 0.3 ? p.amt * 0.2 : 0); E.book(G, 'claims', -c); E.sl(G, s, 'claims', -c); G.co.kpi.claims++; SG.BR.shift(G, p.ch, opt === 'settle' ? 6 : -3, opt === 'settle' ? 'Cargo claim settled quickly' : 'Cargo claim disputed', s); break; }
    case 'loi': SG.BR.shift(G, p.ch, opt === 'wait' ? -4 : 2, opt === 'wait' ? 'Cargo held until the bills arrived' : 'Cargo released without waiting', s); if (opt === 'wait') { E.delay(G, s, 2 + 3 * r(G), 'weather'); } else if (r(G) < 0.04) { const c = (1 + 3 * r(G)) * MIL; E.book(G, 'claims', -c); E.sl(G, s, 'claims', -c); say(`${s.name}: misdelivery claim`, `The cargo was delivered to the wrong party; the LOI only partly responds. Cost $${(c / MIL).toFixed(1)}m.`, 'bad'); } break;
    case 'speedClaim': if (s.emp) { s.emp.clm = (s.emp.clm || 0) + 1; SG.BR.shift(G, s.emp.ch, opt === 'clean' ? 4 : 0, 'Hull cleaned after a speed claim', s); } if (opt === 'clean') { E.book(G, 'opex', -60 * K * idx); E.sl(G, s, 'opex', -60 * K * idx); s.cond = Math.min(100, s.cond + 3); } else { E.book(G, 'hire', -p.amt); E.sl(G, s, 'hire', -p.amt); } break;
    case 'offspec': if (opt === 'debunker') { E.book(G, 'bunkers', -120 * K * idx); E.sl(G, s, 'bunkers', -120 * K * idx); E.delay(G, s, 2, 'weather'); } else if (r(G) < 0.3) E.decide(G, s, 'breakdown', { cost: E.cls(s).dd * 500 * K * idx, days: 8 }); break;
    case 'unpaid': if (E.unpaidResolve) E.unpaidResolve(G, s, p, opt); break;
    case 'complaint': SG.BR.complaint(G, s, p, opt); break;
    case 'renew': SG.BR.renew(G, s, p, opt); break;
    case 'reneg': E.renegResolve(G, s, p, opt); break;
    case 'cinOpt': E.cinOptResolve(G, s, p, opt); break;
    case 'covenant': if (E.covenantResolve) E.covenantResolve(G, p, opt); break;
    case 'peExit': if (SG.PE && SG.PE.resolve(G, p, opt) === false && !auto) G.decisions.push(dec); break;
    case 'yardDelay': if (E.yardResolve) E.yardResolve(G, p, opt); break;
    case 'scen': {
      const sc = SG.SCEN[p.sid], o = sc && (sc.dec.o.find(x => x[0] === opt) || sc.dec.o[sc.dec.o.length - 1]); if (!o) break;
      const f = o[3], cost = E.scenCost(G, s, f, 'cost'), gain = E.scenCost(G, s, f, 'gain'); let txt = o[1] + '.';
      if (cost) { E.book(G, 'claims', -cost); if (s) s.pnl.cost += cost; E.sl(G, s, 'claims', -cost); }
      if (gain) { E.book(G, 'freight', gain); if (s) s.pnl.rev += gain; E.sl(G, s, 'freight', gain); }
      if (f.rep) G.co.rep = clamp(G.co.rep + f.rep, 0, 100);
      if (f.off && s) E.delay(G, s, f.off, 'deviation');
      if (f.margin) for (const l of G.loans) if (l.coupon == null) l.margin = Math.max(0.5, l.margin + f.margin);
      if (f.gamble && r(G) < f.gamble[0]) {
        const [, gc, grep, gdays] = f.gamble, c2 = E.scenCost(G, s, f, 'gcost');
        if (c2) { E.book(G, 'claims', -c2); if (s) s.pnl.cost += c2; E.sl(G, s, 'claims', -c2); }
        if (grep) G.co.rep = clamp(G.co.rep + grep, 0, 100);
        if (gdays && s) E.delay(G, s, gdays, 'deviation');
        void gc; say(`${sc.dec.t}: it went wrong`, `${o[1]}: ${c2 ? fmtUsd(c2) + ' lost' : 'no direct cost'}${gdays ? `, ${gdays} days lost` : ''}${grep ? `, reputation ${grep}` : ''}.`, 'bad');
      } else say(sc.dec.t, txt + (cost ? ` Cost ${fmtUsd(cost)}.` : '') + (gain ? ` Extra earnings ${fmtUsd(gain)}.` : '') + (f.margin ? ` Loan margins ${f.margin} points.` : ''));
      break; }
  }
  if (auto) E.news(G, 'Decision taken by default', `${dec.t}: ${dec.o.find(o => o[0] === opt)[1]}.`, 'co', s && s.id);
};

// ---------- contracts (hire) ----------
E.contractsDay = G => {
  const day = G.day;
  for (const s of G.ships) {
    const e = s.emp;
    if (e && (e.type === 'tc' || e.type === 'bb')) {
      SG.CP.day(G, s, e); if (s.emp !== e) continue; // option declared or lapsing, requests to cut hire
      if (day >= e.nextPay && day < e.end) {
        e.rate = SG.CP.hireNow(G, s.cls, e); // fixed, index-linked, floor/ceiling or profit share; running costs indexed yearly
        const days = Math.min(15, e.end - day), gross = e.rate * days, comm = gross * (e.comm || 0);
        if (e.def) continue;
        E.book(G, 'hire', gross); E.book(G, 'comm', -comm); s.pnl.rev += gross - comm; E.sl(G, s, 'hire', gross); E.sl(G, s, 'comm', -comm); e.nextPay = day + 15;
        // counterparty risk (Ch.3 collection of hire)
        const ch = SG.Rivals.client(G, e.ch);
        const stress = (G.mk.cur[s.cls].spot < 0.6 * G.mk.cur[s.cls].lr ? 1.6 : 1) * M.fx(G).def * SG.Rivals.credit(G, e.ch) * SG.CP.strain(G, s, e);
        if (ch && r(G) < SG.RATING_PD[ch.rating] * stress * 15 / 365) { e.def = true; E.book(G, 'hire', -gross * 0.5); E.sl(G, s, 'hire', -gross * 0.5); E.decide(G, s, 'unpaid', { ch: e.ch, mkt: M.tc(G, s.cls, 1) * K }); }
      }
      if (day >= e.end && (!s.voy || s.voy.kind === 'trade')) E.redeliver(G, s);
    }
    if (e && e.type === 'pool' && SG.ymd(day).day === 1 && e.acc) { const v = e.acc; e.acc = 0; E.book(G, 'pool', v); s.pnl.rev += v; E.sl(G, s, 'pool', v); }
    if (e && e.type === 'pool' && e.end && day >= e.end && (!s.voy || s.voy.kind === 'trade')) { if (e.acc) { E.book(G, 'pool', e.acc); s.pnl.rev += e.acc; E.sl(G, s, 'pool', e.acc); } E.redeliver(G, s); }
    if (s.own === 'tcin') {
      SG.CP.inDay(G, s);
      if (day >= s.hire.nextPay && day < s.hire.end + 30) { s.hire.rate = SG.CP.hireNow(G, s.cls, s.hire); const v = s.hire.rate * 15; E.book(G, 'tcin', -v); s.pnl.cost += v; E.sl(G, s, 'tcin', -v); s.hire.nextPay = day + 15; }
      if (day >= s.hire.end && s.st === 'idle') E.redeliverIn(G, s);
    }
  }
};
E.redeliver = (G, s) => {
  const e = s.emp; SG.BR.ended(G, s, e); s.emp = null; if (s.voy) { s.voy = null; }
  if (s.port == null) s.port = SG.nearestPort(s.pos[0], s.pos[1]);
  s.pos = [SG.PORTS[s.port].lat, SG.PORTS[s.port].lon, 0];
  E.news(G, `${s.name} redelivered`, `${e.type === 'pool' ? 'Left the pool' : 'Charter with ' + e.ch + ' ended'} at ${SG.PORTS[s.port].name}.`, 'co', s.id);
  if (e.type === 'bb') s.cond = Math.max(5, s.cond - 3);
  E.open(G, s);
};
E.redeliverIn = (G, s) => { E.retire(G, s); G.ships = G.ships.filter(x => x !== s); if (SG.Traffic) SG.Traffic.returned(G, s); E.news(G, `${s.name} redelivered to owners`, 'Chartered-in vessel returned at the end of the period.', 'co'); };
E.charterDefault = (G, chName) => {
  for (const s of G.ships) if (s.emp && s.emp.ch === chName) {
    E.book(G, 'hire', -s.emp.rate * 45); E.sl(G, s, 'hire', -s.emp.rate * 45); E.news(G, `${chName} collapses`, `${s.name}'s charter is terminated; two months' hire is unrecoverable.`, 'bad', s.id);
    s.emp.end = G.day; s.emp.def = true;
  }
};

// ---------- newbuilding progress ----------
E.nbDay = G => {
  for (const n of G.nbs.slice()) {
    for (const ins of n.sched) if (!ins.paid && G.day >= ins.d) {
      ins.paid = true; const v = n.price * ins.pct; E.cash(G, 'nb', -v); E.sl(G, n, 'cf_nb', -v); n.paid += v;
      if (ins.label !== 'Delivery') E.news(G, `${n.cls} newbuilding: ${ins.label}`, `Installment of $${(v / MIL).toFixed(1)}m paid to the ${SG.YARDS[n.yard].name} yard.`, 'co');
    }
    if (!n.delayChecked && G.day > n.sched[1].d) {
      n.delayChecked = true;
      const boom = G.mk.cur[n.cls].spot > 1.8 * G.mk.cur[n.cls].lr, p = (n.yard === 'CN' ? 0.18 : 0.08) + (boom ? 0.1 : 0);
      if (r(G) < p) { const months = 2 + Math.round(9 * r(G)); E.decide(G, null, 'yardDelay', { nb: n.id, cls: SG.CLASS[n.cls].name, yard: n.yard, months }); }
    }
    if (G.day >= n.deliv) E.deliverNb(G, n);
  }
};
E.yardResolve = (G, p, opt) => {
  const n = G.nbs.find(x => x.id === p.nb); if (!n) return;
  if (opt === 'cancel') { E.cash(G, 'nb', n.paid); E.sl(G, n, 'cf_nb', n.paid); E.sl(G, n, 'invinc', n.paid * 0.05); E.retire(G, Object.assign(n, { name: (n.name || SG.CLASS[n.cls].name + ' newbuilding') + ' (cancelled)' })); E.book(G, 'invinc', n.paid * 0.05); /* the refund guarantee repays the instalments with interest */ G.nbs = G.nbs.filter(x => x !== n); E.news(G, 'Newbuilding contract cancelled', `Refund guarantee called: $${(n.paid * 1.05 / MIL).toFixed(1)}m returned.`, 'co'); return; }
  const add = p.months * 30; n.deliv += add; n.sched.forEach(x => { if (!x.paid) x.d += add; }); n.ld = (n.ld || 0) + p.months * 30 * 8 * K;
};
E.deliverNb = (G, n) => {
  G.nbs = G.nbs.filter(x => x !== n);
  const yard = SG.YARDS[n.yard];
  const port = n.yard === 'CN' ? 'SHA' : n.yard === 'KR' ? 'ULS' : 'TYO';
  const s = E.makeShip(G, { cls: n.cls, built: G.day, yard: n.yard, eco: E.year(G) >= 2013, scrubber: n.scrubber, df: n.df, bwts: E.year(G) >= 2012, cond: 90 + 6 * yard.quality * (n.supervision === 'premium' ? 1 : 0.6), port, cost: n.price, bv: n.price, name: n.name || undefined });
  if (!s.name) s.name = E.shipName(G);
  G.ships.push(s);
  if (n.sl) { s.sl = n.sl; s.sl.from = n.sl.from; } // the instalments paid to the yard become the ship's first cash flows
  if (n.ld) { E.book(G, 'claims', n.ld); E.sl(G, s, 'claims', n.ld); }
  if (E.deliveryFinance) E.deliveryFinance(G, n, s);
  E.alert(G, `${s.name} delivered`, `${SG.CLASS[n.cls].name} newbuilding delivered at ${SG.PORTS[port].name}.`, s.id, true);
  E.news(G, `${s.name} delivered`, `New ${SG.CLASS[n.cls].name} (${SG.CLASS[n.cls].size}) joins the fleet.`, 'co', s.id);
  E.open(G, s);
};

// ---------- dry docking, retrofits, lay-up ----------
E.DOCKS = { CN: { port: 'NGB', name: 'China (Zhoushan)', cost: 0.8, days: 1.15 }, SG: { port: 'SIN', name: 'Singapore', cost: 1.0, days: 1.0 }, ME: { port: 'FUJ', name: 'Middle East (Dubai)', cost: 0.95, days: 1.0 }, EU: { port: 'ALG', name: 'Europe (Spain)', cost: 1.25, days: 0.9 } };
E.RETRO = {
  scrubber: { name: 'Exhaust gas scrubber', from: 2015, cost: c => (0.6 + c.dd * 1.6) * MIL, days: 18, desc: 'Burn cheaper high-sulphur fuel after IMO 2020' },
  bwts: { name: 'Ballast water treatment system', from: 2012, cost: c => (0.3 + c.dd * 0.5) * MIL, days: 6, desc: 'Mandatory under the BWM Convention by the first IOPP renewal after Sep 2019' },
  esd: { name: 'Energy-saving devices and silicone hull coating', from: 2005, cost: c => (0.25 + c.dd * 0.4) * MIL, days: 3, desc: '-5% fuel consumption' },
  epl: { name: 'Engine power limitation (EEXI)', from: 2022, cost: () => 0.12 * MIL, days: 1, desc: 'EEXI compliance for older designs; caps speed' },
};
// ---------- life extension ----------
// From eight years before the end of her useful life a ship can be refitted at a dry dock instead of being recycled.
// Costs are built up from the work itself, in 2020 money at Singapore prices, then scaled by the yard and the cost index:
// steel renewal per tonne fitted, ballast tank coatings, main and auxiliary machinery, the cargo systems, electrics and
// automation, and the class condition survey with design work and owner's supervision.
E.STEEL = 2400; // $ per tonne of hull steel renewed, fitted (about $2.5/kg in Singapore; China cheaper, Europe dearer)
E.LIFEX = {
  light: { name: 'Survey-plus refit', yrs: 3, rejuv: 3, cond: 85, base: 10, f: { steel: 0.025, coat: 0.35, mach: 0.5, cargo: 0.35, elec: 0.3, cls: 0.6 },
    desc: 'Renews the worst steel and coatings and overhauls the main engine at her special survey. Three more years of trading.' },
  full: { name: 'Full life-extension programme', yrs: 5, rejuv: 6, cond: 93, base: 25, cap: true, f: { steel: 0.06, coat: 1, mach: 1, cargo: 1, elec: 1, cls: 1 },
    desc: 'Major steel renewal, ballast tanks blasted and recoated, machinery and cargo systems overhauled, automation renewed, and a class condition assessment that reassures charterers for five years.' },
};
E.LIFEX_MAX = 10; // years of extra life at most
// cargo systems by trade, $m: hatch covers and cranes; pumps, inert gas and pipes; tank coatings; stainless tanks;
// reliquefaction and insulation; LNG containment, pumps and boil-off handling; hatch covers, lashings and reefer plugs
const cargoSys = c => ({ dry: 0.3 + c.dwt * 4e-6 + (c.dwt < 70000 ? 0.35 : 0), crude: 0.6 + c.dwt * 4e-6, product: 0.6 + c.dwt * 4e-6 + c.dwt * 2e-5, chem: 1.2 + c.dwt * 1e-5, lpg: 1.5 + c.cap * 4e-5, lng: 3 + c.cap * 2e-5, box: 0.4 + c.cap * 3e-4 })[c.seg];
E.lifexCost = (G, s, k, dock = 'SG') => {
  const c = E.cls(s), L = E.LIFEX[k], f = L.f, y = E.DOCKS[dock].cost * E.idx(G), gas = c.seg === 'lpg' || c.seg === 'lng';
  const t = Math.round(c.ldt * f.steel / 10) * 10, price = E.STEEL * y;
  const items = [
    ['steel', `Hull steel renewal, ${Math.round(t).toLocaleString('en-US')} t at $${Math.round(price).toLocaleString('en-US')}/t`, t * price],
    ['coat', k === 'full' ? 'Ballast tanks blasted and recoated' : 'Coating repairs in the ballast tanks', (0.25 + c.dwt * 1.2e-5) * f.coat * MIL * y],
    ['mach', k === 'full' ? 'Main engine, auxiliaries and shafting overhauled' : 'Main engine overhaul', (0.4 + c.cons * 0.025) * f.mach * MIL * y],
    ['cargo', { dry: 'Hatch covers and cargo gear', crude: 'Cargo pumps, inert gas and pipework', product: 'Cargo tank coatings, pumps and pipework', chem: 'Stainless tanks, pumps and pipework', lpg: 'Reliquefaction plant and tank insulation', lng: 'Containment system, cargo pumps and boil-off handling', box: 'Hatch covers, lashing gear and reefer plugs' }[c.seg], cargoSys(c) * f.cargo * MIL * y],
    ['elec', 'Electrics, automation and navigation', (0.35 + (gas ? 0.3 : 0)) * f.elec * MIL * y],
    ['cls', k === 'full' ? 'Class condition assessment, design and supervision' : 'Class survey and supervision', 0.25 * f.cls * MIL * E.idx(G)],
  ];
  return { items, t, total: items.reduce((a, i) => a + i[2], 0), days: Math.round(L.base + t / 60) };
};
// condition after a dry dock, with or without a life-extension refit (L)
E.dockCond = (G, s, L) => {
  let c = Math.min(96, Math.max(s.cond, 0) + 28 * E.mgmtQ(G, s) * (s.maint === 'enhanced' ? 1.1 : 1));
  c = Math.min(c, 98 - E.effAge(G, s) * 0.9);
  return L ? Math.max(c, Math.min(L.cond, 100 - E.effAge(G, s) * 0.6)) : c;
};
// what she would be like after her next dry dock with refit k (or none): condition and market value today
E.lifexAfter = (G, s, k) => {
  const L = k ? E.LIFEX[k] : null, t = Object.assign({}, s, L ? { ext: (s.ext || 0) + L.yrs, rejuv: (s.rejuv || 0) + L.rejuv } : {});
  t.cond = E.dockCond(G, t, L);
  return { cond: t.cond, value: E.value(G, t), life: E.lifeOf(t) };
};
// why a refit cannot be booked now, or null
E.lifexBlock = (G, s) => {
  if (s.own === 'tcin') return 'Only owned ships can be refitted';
  const left = E.lifeOf(s) - E.age(G, s);
  if ((s.ext || 0) >= E.LIFEX_MAX) return `Her life has already been extended by ${s.ext} years, as far as class and charterers will go`;
  if (left > 8) return `Possible from ${SG.yearOf(s.built) + E.lifeOf(s) - 8}, eight years before the end of her useful life`;
  return null;
};
E.ddCost = (G, s, dock) => E.cls(s).dd * MIL * (0.55 + 0.07 * E.effAge(G, s)) * E.idx(G) * E.DOCKS[dock].cost * (s.soc === 'non' ? 0.85 : 1);
E.ddDays = (G, s, dock) => (12 + 0.8 * E.effAge(G, s)) * E.DOCKS[dock].days + (s.retro.reduce((a, k) => a + E.RETRO[k].days, 0) + (s.lifex ? E.lifexCost(G, s, s.lifex, dock).days : 0)) * 0.6;
E.goDock = (G, s, dock) => {
  if (s.voy && s.voy.kind !== 'trade') { s.pendingDock = dock; E.alert(G, `${s.name}: dry dock booked`, `She will proceed to ${E.DOCKS[dock].name} after ${s.emp && s.emp.type === 'line' ? 'this round trip, and then return to her line' : 'the current voyage'}.`, s.id, false); return; }
  s.pendingDock = null; const port = E.DOCKS[dock].port;
  const cur = s.port || SG.nearestPort(s.pos[0], s.pos[1]); s.port = cur;
  const legs = [];
  if (cur !== port) legs.push(E.seaLeg(G, s, cur, port, false, 'service', E.defaultAvoid(G)));
  legs.push({ k: 'port', at: port, op: 'dock', days: E.ddDays(G, s, dock) });
  s.dockAt = dock;
  if (s.emp && s.emp.type === 'tc') { const days = legs.reduce((a, l) => a + l.days, 0); E.delay(G, s, days, 'dock'); }
  E.startVoyage(G, s, { kind: 'dock', legs, ownerCosts: true });
};
E.finishDock = (G, s) => {
  const dock = s.dockAt || 'SG', cost = E.ddCost(G, s, dock);
  let rc = 0; for (const k of s.retro) { rc += E.RETRO[k].cost(E.cls(s)) * E.idx(G); s[k] = true; }
  // a life-extension refit is capitalised and adds years of useful life
  const L = s.lifex && E.LIFEX[s.lifex] && !E.lifexBlock(G, s) ? E.LIFEX[s.lifex] : null, lx = L ? E.lifexCost(G, s, s.lifex, dock) : null;
  if (L) { rc += lx.total; s.ext = (s.ext || 0) + L.yrs; s.rejuv = (s.rejuv || 0) + L.rejuv; s.lifexDay = G.day; s.cap = L.cap || s.cap; (s.lifexHist = s.lifexHist || []).push({ d: G.day, k: s.lifex, cost: lx.total }); }
  E.book(G, 'dd', -cost); s.pnl.cost += cost; E.sl(G, s, 'dd', -cost); if (rc) { E.cash(G, 'upgr', -rc); E.sl(G, s, 'cf_upgr', -rc); s.bv += rc; }
  s.cond = E.dockCond(G, s, L);
  s.lifex = null;
  s.lastDock = G.day; s.classSusp = false; s.retro = []; s.lohDays = 0;
  E.news(G, `${s.name} leaves dry dock`, `Special survey passed at ${E.DOCKS[dock].name}. Cost $${(cost / MIL).toFixed(2)}m${rc ? ' plus $' + (rc / MIL).toFixed(1) + 'm retrofits' : ''}.${L ? ` ${L.name} completed: useful life extended by ${L.yrs} years to ${E.lifeOf(s)} years.` : ''}`, 'co', s.id);
};
E.layup = (G, s, kind) => { s.st = 'layup'; s.layup = kind; s.emp = null; E.news(G, `${s.name} laid up`, `${kind === 'cold' ? 'Cold' : 'Warm'} lay-up at ${SG.PORTS[s.port].name}.`, 'co', s.id); };
E.reactivate = (G, s) => { const c = (s.layup === 'cold' ? 1.2 : 0.2) * E.cls(s).dd * MIL * E.idx(G); E.book(G, 'dd', -c); E.sl(G, s, 'dd', -c); s.cond = Math.max(5, s.cond - (s.layup === 'cold' ? 4 : 0)); s.st = 'idle'; s.offUntil = G.day + (s.layup === 'cold' ? 60 : 14); s.layup = null; E.news(G, `${s.name} reactivated`, `Reactivation cost $${(c / MIL).toFixed(2)}m.`, 'co', s.id); };

// ---------- month and year end ----------
E.monthEnd = G => {
  const co = G.co, idx = E.idx(G);
  // shore organisation (Ch.2, Ch.5)
  let staff = 0; for (const [k, v] of Object.entries(co.depts)) staff += v * SG.DEPTS[k].salary * K;
  E.book(G, 'ga', -(staff * 1.25 + 300 * K) * E.hqCost(G) * idx / 12);
  const cx = E.crewExtraYear(G) / 12; E.book(G, 'opex', -cx);
  { const ih = G.ships.filter(s => s.own !== 'tcin' && s.mgmt === 'inhouse'); for (const s of ih) E.sl(G, s, 'opex', -cx / ih.length); }
  // SEEMP programme, TMSA programme
  const own = G.ships.filter(s => s.own !== 'tcin');
  E.book(G, 'ga', -SG.SEEMP[co.seemp].cost * K * own.length * idx / 12);
  SG.LN.month(G); // liner services
  SG.BR.month(G); // offices abroad, marketing and memberships
  // insurance (Ch.10)
  let ins = 0, flag = 0;
  for (const s of own) { const q = E.insYear(G, s); ins += q.ins / 12; flag += q.flag / 12; E.sl(G, s, 'ins', -q.ins / 12); E.sl(G, s, 'flag', -q.flag / 12); }
  E.book(G, 'ins', -ins); E.book(G, 'flag', -flag);
  if (co.insNext) { Object.assign(co.ins, co.insNext); co.insNext = null; } // cover changes with the next premium, not in between
  // depreciation (straight line to scrap value)
  for (const s of own) {
    const life = E.lifeOf(s), left = life - E.age(G, s);
    if (left < 2 && (s.lifeWarn || 0) < life && s.st !== 'sold' && s.st !== 'scrapping') { s.lifeWarn = life; E.alert(G, `${s.name}: ${left > 0 ? 'nearing the end of her useful life' : 'past her useful life'}`, `${left > 0 ? `She reaches ${life} years in ${SG.fmtMonth(SG.monthIdx(s.built + life * YR))}` : `She is ${E.age(G, s).toFixed(0)} years old`}. Older ships wear faster, cost more to run and charterers pay less for them. Sell or recycle her, or book a life-extension refit with her next dry dock (ship window, Technical management).`, s.id, false, 'life'); }
  }
  for (const s of own) { const c = E.cls(s), rem = Math.max(1, (E.lifeOf(s) - E.age(G, s)) * 12), sv = c.ldt * 300; const dep = Math.max(0, (s.bv - sv) / rem); s.bv -= dep; E.pl(G, 'dep', -dep); E.sl(G, s, 'dep', -dep); }
  // reputation from SPIs (Ch.1 KPI framework)
  E.updateSpi(G);
  if (co.tmsaUntil && G.day >= co.tmsaUntil) { co.tmsa++; co.tmsaUntil = null; E.news(G, `TMSA stage ${co.tmsa} achieved`, 'Oil major vetting departments recognise the improved safety management system.', 'co'); }
  // close ledger
  const row = Object.assign({ m: G.led.m }, G.led.cur);
  G.ledHist.push(row);
  if (G.ledHist.length > 360) { const old = G.ledHist.shift(), t = G.ledOld = G.ledOld || {}; for (const k in old) if (k !== 'm') t[k] = (t[k] || 0) + old[k]; }
  for (const s of G.ships) if (s.sl) E.slClose(G, s.sl, G.led.m);
  for (const n of G.nbs) if (n.sl) E.slClose(G, n.sl, G.led.m);
  G.led = { m: E.mi(G), cur: {} };
  if (E.financeMonth) E.financeMonth(G);
  E.recordNav(G);
};
E.yearEnd = G => {
  // CII ratings (from 2023) on last year's operation
  const y = E.year(G) - 1;
  for (const s of G.ships) {
    if (s.own === 'tcin') { s.cii = { fuel: 0, nm: 0, rating: '-', hist: s.cii.hist }; continue; }
    const c = E.cls(s);
    const aer = s.cii.nm > 1000 ? s.cii.fuel * 3.114 * 1e6 / (c.dwt * s.cii.nm) : null;
    const ref = c.cons * 0.95 * 3.114 * 1e6 / (c.dwt * c.speed * 24) * 0.86;
    let rating = '-';
    if (aer && y >= 2023) { const req = ref * (1 - (0.05 + 0.02 * (y - 2023))); const q = aer / req; rating = q < 0.86 ? 'A' : q < 0.94 ? 'B' : q < 1.06 ? 'C' : q < 1.18 ? 'D' : 'E'; }
    s.cii.hist.push({ y, rating, aer }); s.cii.rating = rating; s.cii.fuel = 0; s.cii.nm = 0;
    if (rating === 'E' || (rating === 'D' && s.cii.hist.slice(-3).filter(h => h.rating === 'D').length >= 3)) E.alert(G, `${s.name}: CII rating ${rating}`, 'A corrective action plan is required in the SEEMP. Slow steaming, ESDs or retrofits improve the rating; charterers discount poor ratings.', s.id, false);
  }
  G.co.kpiHist.push(Object.assign({ y }, G.co.kpi)); G.co.kpi = E.kpi0();
};
E.updateSpi = G => {
  const k = G.co.kpi, n = Math.max(1, k.shipDays / YR), co = G.co, own = G.ships.filter(s => s.own !== 'tcin');
  const avgCond = own.length ? own.reduce((a, s) => a + s.cond, 0) / own.length : 85;
  const ciiBad = own.filter(s => 'DE'.includes(s.cii.rating) && s.cii.rating !== '-').length / Math.max(1, own.length);
  const score = (v, min, tgt) => clamp(100 * (v - min) / (tgt - min), 0, 100); // KPI rating formula (Ch.1 1.9.3)
  co.spi = {
    environmental: score(-(k.spills * 3 + ciiBad * 2), -3, 0),
    safety: score(-k.ltis / n, -1.5, 0),
    hr: score(E.retention(G), 0.6, 0.95) * 0.7 + score(co.crew.training, 0, 8) * 0.15 + score(co.crew.cadets, 0, 2) * 0.15 - k.mlc * 5,
    navigation: score(-k.coll / n, -0.4, 0),
    operational: score(-(k.offhire / Math.max(1, k.shipDays)) - k.det / n * 0.05, -0.06, 0),
    security: score(-k.piracy / n, -0.3, 0),
    technical: score(avgCond, 50, 90) * 0.7 + score(-k.brk / n, -1, 0) * 0.3,
  };
  const avg = Object.values(co.spi).reduce((a, b) => a + b, 0) / 7;
  co.rep = clamp(0.85 * co.rep + 0.15 * avg, 0, 100);
};
E.solvency = G => {
  if (G.co.cash < 0) {
    G.overdue = (G.overdue || 0) + 1;
    if (G.overdue === 30) SG.CR.note(G, 'broke'); if (G.overdue === 1) E.alert(G, 'Cash is negative', 'Bills and crew wages are going unpaid (MLC 2006). Sell ships, raise capital or borrow within 60 days or the company fails.', null, true);
    if (G.overdue > 20) { for (const s of G.ships) if (s.own !== 'tcin' && r(G) < 0.01) s.mlcBreach = true; }
    // creditors wait up to two months longer for the money from a ship that is already sold, if it pays all the bills
    const sold = G.overdue > 60 && G.overdue <= 120 ? G.ships.filter(s => s.st === 'sold' || s.st === 'scrapping') : [];
    if (sold.length && sold.reduce((a, s) => a + E.saleNet(G, s), 0) >= -G.co.cash) {
      if (G.overdue === 61) E.alert(G, 'Creditors grant a delay', `They wait for the money from ${sold.map(s => s.name).join(', ')}, expected about ${SG.fmtDate(Math.max(...sold.map(s => E.saleDue(G, s))))}. If it does not pay the bills, the company fails.`, null, true);
    } else if (G.overdue > 60 && !G.over) { G.over = { reason: 'Insolvency: the company could not meet its obligations for 60 days.' }; }
  } else G.overdue = 0;
  if (!G.over && E.nav(G) < -5 * MIL && G.co.cash < 0) G.over = { reason: 'Insolvency: liabilities exceed assets and cash is exhausted.' };
};
})();
