// Commercial and financial operations: chartering market, voyage estimating, negotiation,
// sale & purchase, newbuilding, finance (debt, equity, leasing) and hedging.
(function () {
const SG = window.SG, M = SG.Market, E = SG.E, clamp = SG.clamp, K = 1000, MIL = 1e6, YR = 365.25;
const r = G => SG.rand(G), rn = G => SG.randn(G);
const BALLAST = { dry: 0.55, crude: 0.9, product: 0.6, chem: 0.45, lpg: 0.85, lng: 0.95, box: 0.3 };
const COMM = { ws: 0.025 + 0.0125, pt: 0.0375 + 0.0125, trip: 0.0125 + 0.0125, tc: 0.0375 + 0.0125 };
E.BALLAST = BALLAST;

// ---------- cargo specifics ----------
E.cargoOps = (c, qty) => {
  if (c.seg === 'dry') { const big = c.dwt > 100000; return { load: qty / (big ? 75000 : 22000), disch: qty / (big ? 32000 : 14000), lay: qty / (big ? 80000 : 24000) + qty / (big ? 35000 : 15000), despatch: true, terms: big ? 'SHINC' : 'SHEX' }; }
  if (c.seg === 'lng') return { load: 1.1, disch: 1.1, lay: 2.4, terms: 'SHINC' };
  if (c.seg === 'chem') return { load: 1.6, disch: 1.8, lay: 3.5, terms: 'SHINC' };
  return { load: c.dwt > 200000 ? 1.4 : 1.2, disch: c.dwt > 200000 ? 1.7 : 1.3, lay: 3.0, terms: 'SHINC' };
};
// fleet-average fuel efficiency of the "market ship" used to price freight (eco designs spread after 2013)
E.mktFuel = G => { const y = E.year(G) + (G.day % 365) / 365; return y < 2013 ? 1.12 : y > 2028 ? 1.0 : 1.12 - 0.12 * (y - 2013) / 15; };
E.flatRate = (G, nm) => (3.5 + 0.0028 * nm) * (0.55 + 0.45 * G.mk.cur.hsfo / 400);
E.rateUnit = basis => basis === 'ws' ? 'WS' : basis === 'pt' ? '$/t' : '$/day';

// Average ballast/laden distance ratio implied by the class's trade network (owners triangulate where they can)
const BR = {};
E.ballastRatio = (G, cls) => {
  const key = cls + E.year(G); if (BR[key]) return BR[key];
  const lanes = E.lanes(G, cls); if (!lanes.length) return 0.5;
  const d = (a, b) => a === b ? 0 : (SG.route(a, b, { suez: true, panama: true }) || { nm: 8000 }).nm;
  let num = 0, den = 0;
  for (const li of lanes) {
    let bw = 0, bs = 0;
    for (const lj of lanes) { const x = d(li[1], lj[0]), w = lj[2] / (1 + x / 2500); bw += w; bs += w * x; }
    num += li[2] * bs / bw; den += li[2] * d(li[0], li[1]);
  }
  return (BR[key] = clamp(0.92 * num / den, 0.2, 1.1));
};
// Standard "market ship" voyage economics used to price cargoes
E.marketVoyage = (G, cls, load, disch) => {
  // a market ship loads less where a canal or strait is too shallow for a full cargo and that is cheaper than going round (f < 1)
  const c = SG.CLASS[cls], av = E.defaultAvoid(G), ps = E.passage(G, c, load, disch, true, av), rt = ps.rt;
  const br = E.ballastRatio(G, cls), L = rt.nm, B = L * br, v = c.speed;
  const ops = E.cargoOps(c, c.cap * 0.95 * ps.f);
  let canalD = 0, canal = 0;
  for (const t of rt.tags) if (t === 'suez' || t === 'panama') { canalD += 1.3; canal += E.canalToll(G, c, t, true) * (1 + br * 0.8); }
  const seaL = L / (v * 24) * 1.04, seaB = B / ((v + 0.5) * 24) * 1.04;
  const port = ops.load + ops.disch + 2 * (0.6 + (SG.CONGESTION[load] || 0.6) * 0.5) + 0.7 + 2 * M.wait(G, load);
  const days = seaL + seaB + port + canalD;
  const fuelT = (c.cons * (seaL + seaB * 0.82) * E.mktFuel(G) + c.cons * 0.12 * port) * (c.seg === 'lng' ? 0.75 : 1);
  const fuel = fuelT * G.mk.cur.comp;
  const pc = c.port * E.idx(G) * ((SG.PORT_COST[SG.PORTS[load].region] || 1) + (SG.PORT_COST[SG.PORTS[disch].region] || 1));
  const ets = fuelT * 3.114 * G.mk.cur.eua * E.etsShare(G, load, disch) * (seaL / (seaL + seaB));
  return { rt, L, B, days, seaL, seaB, port, fuelT, costs: fuel + pc + canal + ets, ballastDays: seaB, f: ps.f, by: ps.by, lim: ps.lim };
};

// ---------- market lists ----------
E.myClasses = G => { const set = new Set(); for (const s of G.ships) set.add(s.cls); for (const n of G.nbs) if (n.deliv - G.day < 75) set.add(n.cls); return [...set]; };
E.chartererFor = (G, c, period) => {
  const pool = SG.Rivals.clients(G, c.seg);
  const w = pool.map(x => SG.BR.weight(G, x, period) * (x.kind === 'major' ? 1.2 : x.kind === 'trader' ? 1.4 : 1) * (period && x.kind === 'trader' ? 0.6 : 1));
  return SG.wpick(G, pool, x => w[pool.indexOf(x)]);
};
E.mkOrder = (G, cls, opts = {}) => {
  const c = SG.CLASS[cls]; if (c.basis === 'tc') return null;
  const lanes = E.lanes(G, cls); if (!lanes.length) return null;
  const ln = opts.lane || SG.wpick(G, lanes, l => M.laneW(G, l));
  const ch = opts.ch || E.chartererFor(G, c);
  const mv = E.marketVoyage(G, cls, ln[0], ln[1]);
  const qty = Math.min(Math.round(c.cap * (c.basis === 'ws' ? 1 : 0.9 + 0.1 * r(G)) / 1000), Math.floor(c.cap * mv.f / 1000)) * 1000;
  const q = G.mk.cur[cls], ops = E.cargoOps(c, qty), comm = COMM[c.basis];
  let mkt, bb = 0; const tce = q.spot * K * SG.Routes.dev(G, cls, ln[0], ln[1]); // the world rate, with the premium or discount of the loading region
  if (c.basis === 'trip') { mkt = tce; bb = Math.round(mv.ballastDays * (mkt + c.cons * 0.82 * G.mk.cur.comp * 0.75) * 0.9 / 1000) * 1000; }
  else {
    const freight = (tce * mv.days + mv.costs) / (1 - comm);
    mkt = freight / qty;
    if (c.basis === 'ws') mkt = 100 * mkt / E.flatRate(G, mv.L);
  }
  const lc0 = G.day + Math.round(opts.lcIn ?? (4 + 26 * r(G))), lc1 = lc0 + (c.seg === 'dry' ? 7 : 3);
  const dem = Math.round(q.spot * K * (c.seg === 'dry' ? 1.0 : 1.05) / 500) * 500;
  const o = { id: E.uid(G), cls, ch: ch.name, rating: ch.rating, kind: ch.kind, load: ln[0], disch: ln[1], cargo: ln[3], qty, basis: c.basis, mkt, bb,
    lc0, lc1, exp: G.day + Math.round(opts.exp ?? (3 + 8 * r(G))), lay: ops.lay * 24, dem, despatch: !!ops.despatch, terms: ops.terms, wibon: true, comm,
    ask: mkt * (0.9 + 0.05 * r(G)), lim: mkt * clamp(1.03 + 0.045 * rn(G), 0.94, 1.16), rounds: 0, counter: null, coa: opts.coa || null, nm: mv.L, dl: mv.f < 1 ? mv.by : null };
  if (c.basis === 'ws') { o.flat = E.flatRate(G, mv.L); }
  return o;
};
E.mkCin = (G, cls) => {
  if (E.year(G) < (SG.CLASS[cls].nbFrom || 0) + 1) return E.mkCin(G, SG.pick(G, SG.CLASSES).id); // no such ships yet
  const c = SG.CLASS[cls]; const yrs = SG.pick(G, c.seg === 'lng' ? [0.5, 1, 2, 3] : [0.25, 0.5, 1, 2, 3]);
  const mkt = M.tc(G, cls, yrs) * K; const age = Math.round(2 + 15 * r(G));
  const lanes = E.lanes(G, cls); const port = lanes.length ? SG.pick(G, lanes)[1] : SG.pick(G, SG.BOX_HUBS);
  return SG.CP.inTerms(G, { id: E.uid(G), cls, yrs, mkt, ask: mkt * (1.03 + 0.05 * r(G)), lim: mkt * clamp(0.98 + 0.03 * rn(G), 0.92, 1.05), age, eco: SG.yearOf(G.day) - age >= 2013, port,
    owner: SG.pick(G, ['Hellenic Star Maritime', 'Nordfjord Shipowning', 'Kobe Kisen', 'Lion City Tankers', 'Aegis Bulk', 'Han River Shipping', 'Tagus Ship Investors', 'Baltic Hansa Reederei']),
    exp: G.day + Math.round(6 + 12 * r(G)), rounds: 0, counter: null });
};
E.mkSnp = (G, cls, atAge) => {
  const c = SG.CLASS[cls];
  let age = atAge ?? Math.round((0.5 + 20 * Math.pow(r(G), 1.2)) * 10) / 10; age = Math.min(age, c.life - 2);
  if (c.id === 'LNG174') age = Math.min(age, Math.max(0.5, E.year(G) - 2014));
  if (c.id === 'ULCV') { if (E.year(G) < 2008) return null; age = Math.min(age, E.year(G) - 2007); }
  if (c.id === 'LNG145') age = Math.max(age, E.year(G) - 2008);
  if (c.id === 'LNG160') age = clamp(age, E.year(G) - 2016, E.year(G) - 2003);
  if (age < 0.3 || age > c.life - 1) return null;
  const builtY = E.year(G) - age;
  const cond = clamp(92 - age * 1.3 + 9 * rn(G), 35, 96);
  const ext = { eco: builtY >= 2013, scrubber: builtY >= 2015 && r(G) < 0.35, bwts: builtY >= 2017 || r(G) < 0.3 };
  const val = M.value(G, cls, age, cond, ext) * MIL;
  const lanes = E.lanes(G, cls); const port = lanes.length ? SG.pick(G, lanes)[1] : SG.pick(G, SG.BOX_HUBS);
  const lim = Math.max(val * clamp(1 + 0.025 * rn(G), 0.94, 1.05), c.ldt * G.mk.cur.scrap); // no owner sells below what a recycler pays
  return { id: E.uid(G), cls, age, built: Math.round(G.day - age * YR), cond, condShown: clamp(cond + 10 * rn(G) + 4, 30, 98), inspected: false, ext, val,
    ask: Math.max(val * (1.03 + 0.06 * r(G)), lim * 1.02), lim, port, flag: SG.pick(G, ['MHL', 'LBR', 'PAN', 'MLT', 'SGP', 'HKG', 'GRC', 'CYP']),
    yard: builtY < 2008 ? SG.pick(G, ['JP', 'KR']) : SG.pick(G, ['CN', 'KR', 'JP']), exp: G.day + Math.round(12 + 30 * r(G)), rounds: 0, counter: null,
    seller: SG.pick(G, ['a Greek owner', 'a Norwegian owner', 'a Japanese owner', 'a Chinese leasing company', 'a German KG fund', 'a Singaporean owner', 'a US private equity fund', 'a Korean owner']) };
};
E.refreshMarkets = (G, init) => {
  const mine = E.myClasses(G), cov = Math.min(1.2, E.cov(G, 'chartering'));
  G.orders = G.orders.filter(o => o.exp > G.day || o.coa); // cargoes under contract are relet when their time is up (marketsDay)
  G.tcEnq = G.tcEnq.filter(o => o.exp > G.day);
  G.cin = G.cin.filter(o => o.exp > G.day);
  G.snp = G.snp.filter(o => o.exp > G.day);
  for (const cls of mine) {
    const c = SG.CLASS[cls], vol = SG.BR.vol(G, cls); // satisfied customers and a good name bring more offers
    const nOrd = c.basis === 'tc' ? 0 : Math.round(clamp(5 * cov * vol, 2, 9));
    let have = G.orders.filter(o => o.cls === cls && !o.coa && !o.for).length;
    while (have < nOrd && (init || r(G) < 0.5 * vol)) { const o = E.mkOrder(G, cls, init ? { lcIn: 2 + 18 * r(G) } : {}); if (!o) break; G.orders.push(SG.BR.direct(G, o)); have++; }
    // brokers circulate cargoes that suit each open ship's position and date
    if (c.basis !== 'tc') for (const s of G.ships.filter(x => x.cls === cls)) {
      const pos = E.openPos(G, s); if (!pos || pos.day > G.day + 20 || s.st === 'layup' || s.st === 'sold' || s.forSale) continue;
      const mineN = G.orders.filter(o => o.for === s.id).length, want = Math.round(clamp(3 * cov * vol, 1, 5));
      for (let k = mineN; k < want && (init || r(G) < 0.6 * vol); k++) {
        const lanes = E.lanes(G, cls); if (!lanes.length) break;
        const dist = l => l[0] === pos.port ? 0 : (SG.route(pos.port, l[0], { suez: true, panama: true }) || { nm: 9000 }).nm;
        const ln = SG.wpick(G, lanes, l => M.laneW(G, l) * Math.exp(-dist(l) / 2200));
        const eta = pos.day - G.day + dist(ln) / ((c.speed + 0.5) * 24) * 1.05;
        const o = E.mkOrder(G, cls, { lane: ln, lcIn: Math.max(1, eta + 3 * rn(G) + 1.5), exp: 3 + 6 * r(G) });
        if (o) { o.for = s.id; G.orders.push(SG.BR.direct(G, o)); }
      }
    }
    const nTc = c.basis === 'tc' ? Math.round(clamp(5 * cov * vol, 2, 8)) : Math.round(clamp(3 * cov * vol, 1, 5));
    let haveT = G.tcEnq.filter(o => o.cls === cls).length;
    while (haveT < nTc && (init || r(G) < 0.25 * vol)) { G.tcEnq.push(SG.BR.direct(G, E.mkTcEnq(G, cls))); haveT++; }
  }
  while (G.cin.length < 14 && (init || r(G) < 0.3)) G.cin.push(E.mkCin(G, SG.pick(G, SG.CLASSES).id));
  for (const id of SG.LN.wanted(G)) if (G.cin.filter(o => o.cls === id).length < 4 && r(G) < 0.4) G.cin.push(E.mkCin(G, id)); // brokers look for ships for your lines
  let tries = 0; while (G.snp.length < 28 && (init || r(G) < 0.35) && tries++ < 60) { const x = E.mkSnp(G, SG.pick(G, SG.CLASSES).id); if (x) G.snp.push(x); }
  SG.Rivals.tag(G); // name the owners and sellers, and the competitors who quote for the same business
  G.cin.sort((a, b) => a.cls.localeCompare(b.cls)); G.snp.sort((a, b) => a.cls.localeCompare(b.cls) || a.age - b.age);
};
E.marketsDay = G => {
  E.refreshMarkets(G, false);
  // ship-specific pending actions
  for (const s of G.ships.slice()) {
    if (s.pendingFix && G.day >= s.pendingFix.subsDay) E.liftSubs(G, s);
    if (s.forSale && s.st !== 'sold') E.saleDay(G, s);
    if (s.st === 'sold' && G.day >= s.saleDay) E.completeSale(G, s);
    if (s.st === 'scrapping' && G.day >= s.saleDay) E.completeScrap(G, s);
    // technical department books special surveys; chartering department re-tries auto-employment
    if (G.co.autoDock && s.own !== 'tcin' && !s.pendingDock && s.st !== 'dock' && s.st !== 'sold' && s.st !== 'scrapping' && !(s.voy && s.voy.kind === 'dock') && E.nextDock(G, s) - G.day < SG.LN.dockAhead(G, s)) E.goDock(G, s, G.co.autoDock);
    if (s.auto && s.st === 'idle' && !s.voy && !s.pendingFix && (G.day + s.id) % 2 === 0) E.autoFix(G, s);
  }
  for (const d of G.snpDeals || []) if (G.day >= d.deliv && !d.done) E.snpDeliver(G, d);
  if (G.snpDeals) G.snpDeals = G.snpDeals.filter(d => !d.done);
  // COA nominations
  for (const coa of G.coas) {
    if (coa.issued < coa.n && G.day >= coa.next) {
      const lane = [coa.load, coa.disch, 1, coa.cargo];
      const o = E.mkOrder(G, coa.cls, { lane, ch: SG.CHARTERERS.find(x => x.name === coa.ch), lcIn: 12, exp: 12, coa: coa.id });
      if (o) { o.ask = o.lim = o.mkt; o.fixedRate = coa.rate; o.qty = coa.qty; G.orders.push(o); coa.issued++; coa.next = G.day + coa.every;
        E.alert(G, `COA nomination: ${coa.ch}`, `Cargo ${coa.issued}/${coa.n} (${coa.cargo}, ${SG.PORTS[coa.load].name} → ${SG.PORTS[coa.disch].name}) must be covered within 12 days, by one of your ships or relet to the market.`, null, true); }
    }
  }
  for (const o of G.orders.filter(o => o.coa && o.exp <= G.day + 0)) E.coaRelet(G, o);
  G.coas = G.coas.filter(c => c.issued < c.n || G.orders.some(o => o.coa === c.id) || G.ships.some(s => s.voy && s.voy.fix && s.voy.fix.coa === c.id));
};

// ---------- voyage estimating (Ch.3 voyage estimation and TCE) ----------
E.openPos = (G, s) => {
  if (s.pendingFix) return null;
  if (!s.voy || s.voy.kind === 'trade') return { port: s.port || SG.nearestPort(s.pos[0], s.pos[1]), day: Math.max(G.day, s.offUntil || 0) };
  if (s.voy.kind === 'ballast' && !s.nextFix) { const L = s.voy.legs[s.voy.i]; return { port: s.voy.legs[s.voy.legs.length - 1].at, day: L.k === 'sea' ? L.d0 + L.days : G.day }; }
  if (s.nextFix || s.pendingDock) return null;
  let d = G.day; const v = s.voy;
  for (let i = v.i; i < v.legs.length; i++) { const L = v.legs[i]; d += i === v.i ? Math.max(0, L.d0 + (L.days ?? (L.ops || 1) * 1.1 + 1) - G.day) : (L.days ?? (L.ops || 1) * 1.1 + (SG.CONGESTION[L.at] || 0.6) * 0.8 + 0.35); }
  return { port: v.legs[v.legs.length - 1].at, day: d };
};
E.estimate = (G, s, o, speedKey, opts = {}) => {
  const c = E.cls(s), pos = E.openPos(G, s); if (!pos) return null;
  const avoid = opts.avoid ?? E.defaultAvoid(G);
  const ops = E.cargoOps(c, o.qty);
  const bal = pos.port === o.load ? null : E.seaLeg(G, s, pos.port, o.load, false, speedKey, avoid);
  const lad = E.seaLeg(G, s, o.load, o.disch, true, speedKey, avoid, o.qty / c.cap);
  const eta = pos.day + (bal ? bal.days : 0);
  const wait = (SG.CONGESTION[o.load] || 0.6) * 0.8 + (SG.CONGESTION[o.disch] || 0.6) * 0.8 + M.wait(G, o.load) + M.wait(G, o.disch);
  const portDays = ops.load * 1.1 + ops.disch * 1.1 + wait + 0.7;
  const startDay = Math.max(eta, o.lc0);
  const idleDays = Math.max(0, o.lc0 - eta);
  const days = (pos.day - G.day) * 0 + (bal ? bal.days : 0) + idleDays + lad.days + portDays;
  const fp = E.fuelPrice(G, s);
  const fuelB = bal ? E.consAt(G, s, bal.v, false) * bal.days : 0, fuelL = E.consAt(G, s, lad.v, true) * lad.days;
  const fuelP = c.cons * 0.12 * portDays * (['crude', 'product'].includes(c.seg) ? 1.4 : 1) + c.cons * 0.08 * idleDays;
  let canal = 0; for (const L of [bal, lad]) if (L) for (const t of L.tags) if (t === 'suez' || t === 'panama') canal += E.canalToll(G, c, t, L === lad);
  let war = 0; for (const L of [bal, lad]) if (L) for (const t of L.tags) war += E.warPremium(G, t) * E.value(G, s) + (t === 'hra' && E.risk(G, 'hra') ? 45 * K : 0) + (t === 'gog' && E.risk(G, 'gog') ? 30 * K : 0);
  const ports = E.portCost(G, s, o.load) + E.portCost(G, s, o.disch);
  const ets = (fuelL + fuelP / 2) * 3.114 * G.mk.cur.eua * E.etsShare(G, o.load, o.disch) + fuelB * 3.114 * G.mk.cur.eua * E.etsShare(G, pos.port, o.load) * 0.5;
  const rate = opts.rate ?? (o.fixedRate ?? o.counter ?? o.mkt);
  let gross, comm, fuelCost, rev, expDem = 0;
  if (o.basis === 'trip') {
    const hireDays = lad.days + portDays;
    gross = rate * hireDays + o.bb; comm = gross * o.comm;
    fuelCost = (fuelB + c.cons * 0.08 * idleDays) * fp; // charterer pays bunkers on hire
    rev = gross - comm;
    const tce = (rev - fuelCost - war) / days;
    return { pos, bal, lad, eta, late: eta > o.lc1, idleDays, days, fuelT: fuelB, fuelCost, canal: 0, ports: 0, ets: 0, war, gross, comm, rev, tce, startDay, hireDays };
  }
  gross = o.basis === 'ws' ? rate / 100 * o.flat * o.qty : rate * o.qty;
  comm = gross * o.comm;
  const overH = (ops.load * 1.1 + ops.disch * 1.1 + wait) * 24 - o.lay;
  expDem = overH > 0 ? overH / 24 * o.dem * 0.8 : (o.despatch ? overH / 24 * o.dem / 2 : 0);
  fuelCost = (fuelB + fuelL + fuelP) * fp;
  rev = gross - comm + expDem;
  const costs = fuelCost + canal + ports + ets + war;
  const tce = (rev - costs) / days;
  return { pos, bal, lad, eta, late: eta > o.lc1, idleDays, days, fuelT: fuelB + fuelL + fuelP, fuelCost, canal, ports, ets, war, gross, comm, expDem, rev, costs, tce, startDay };
};
// Freight needed for a target TCE (break-even helper for offers)
E.rateForTce = (G, s, o, tce, speedKey, opts) => {
  const e1 = E.estimate(G, s, o, speedKey, Object.assign({}, opts, { rate: o.mkt })), e2 = E.estimate(G, s, o, speedKey, Object.assign({}, opts, { rate: o.mkt * 1.1 }));
  if (!e1 || !e2) return null; const slope = (e2.tce - e1.tce) / (o.mkt * 0.1);
  return o.mkt + (tce - e1.tce) / slope;
};

// ---------- negotiation (Ch.3 3.7: offers, counter-offers, firm fixtures, subjects) ----------
E.ownerQuality = (G, s) => {
  let f = 1 + (G.co.rep - 60) / 900;
  const age = s ? E.age(G, s) : 8, c = s ? E.cls(s) : null;
  // a class condition assessment from a life-extension refit counts for five years; past her useful life she is a hard sell
  const cap = s && s.cap && G.day - s.lifexDay < 5 * YR, a = cap ? age - 5 : age;
  if (s) { if (a > 15) f *= 0.96; if (a > 20) f *= 0.92; if (E.pastLife(G, s) > 0) f *= 0.9; if (!s.eco && E.year(G) >= 2013) f *= 0.98; if ('DE'.includes(s.cii.rating) && s.cii.rating !== '-') f *= 0.97; if (c && c.seg === 'lng' && c.tech === 'steam' && E.year(G) >= 2016) f *= 0.95; }
  return f;
};
E.vettingRisk = (G, s, kind, seg) => {
  if (!['crude', 'product', 'chem', 'lpg', 'lng'].includes(seg)) return s.classSusp ? 1 : (SG.FLAG[s.flag].black ? 0.15 : 0);
  let p = 0.02;
  const strict = kind === 'major' || kind === 'utility' || kind === 'portfolio' || kind === 'chemco';
  const cap = s.cap && G.day - s.lifexDay < 5 * YR;
  if (strict) { p += E.age(G, s) > 15 ? (cap ? 0.15 : 0.35) : E.age(G, s) > 10 ? 0.06 : 0; if (E.pastLife(G, s) > 0) p += 0.3; p += G.co.tmsa < 2 ? 0.12 : G.co.tmsa < 3 ? 0.04 : 0; }
  if (SG.FLAG[s.flag].black) p += strict ? 0.95 : 0.4;
  if (s.soc === 'non') p += strict ? 0.5 : 0.15;
  if (G.day - s.lastDet < 365) p += strict ? 0.25 : 0.05;
  if (G.co.rep < 45) p += 0.15;
  p += Math.max(0, 70 - s.cond) / 100;
  if (s.classSusp) p = 1;
  return clamp(p, 0, 1);
};
// side: 'owner' means the player is the owner offering a ship (cargo order, TC enquiry, sale);
// 'buyer' means the player is buying (charter-in, S&P purchase). Returns {res, rate, msg}.
E.negotiate = (G, o, x, side, s) => {
  const qual = side === 'owner' ? E.ownerQuality(G, s) * (0.97 + 0.03 * Math.min(1.2, E.cov(G, 'chartering'))) * (o.ch ? SG.BR.terms(G, o.ch) : 1) : 1;
  const lim = side === 'owner' ? o.lim * qual : o.lim / (0.99 + 0.01 * Math.min(1.2, E.cov(G, 'chartering')));
  const better = side === 'owner' ? (a, b) => a <= b : (a, b) => a >= b; // is player's price acceptable to them
  o.rounds++;
  if (better(x, lim)) { o.counter = x; return { res: 'accept', rate: x, msg: 'Accepted.' }; }
  const gap = side === 'owner' ? x / lim - 1 : lim / x - 1;
  const nRiv = o.rv ? o.rv.length : 1; // the longer the talks, the likelier a competitor closes the deal first
  if (o.rounds >= 4 || gap > 0.25 || r(G) < (nRiv ? 0.05 + 0.025 * nRiv : 0.04) * o.rounds * (side === 'owner' && o.ch ? SG.BR.patience(G, o.ch) : 1)) {
    o.dead = true; const won = SG.Rivals.lost(G, o);
    return { res: 'reject', won, msg: side === 'owner' ? `${o.ch || 'They'} fixed ${won ? 'with ' + won : 'elsewhere'}.` : won ? `${o.seller ? 'Sold' : 'Fixed'} to ${won}.` : o.seller ? 'Seller withdrew from negotiations.' : 'Owners fixed the ship elsewhere.' };
  }
  const prev = o.counter ?? o.ask;
  const step = clamp(0.35 + 0.15 * o.rounds, 0.35, 0.9);
  let ctr = prev + (lim - prev) * step;
  if (side === 'owner') ctr = Math.min(ctr, lim); else ctr = Math.max(ctr, lim);
  o.counter = ctr;
  return { res: 'counter', rate: ctr, msg: 'Countered.' };
};

// ---------- fixing ----------
E.canFix = (G, s, o) => {
  if (s.st === 'sold' || s.st === 'scrapping' || s.forSale) return 'Ship is being sold';
  if (s.st === 'layup') return 'Ship is laid up';
  if (s.classSusp) return 'Class suspended: dry-dock first';
  if (s.emp && s.emp.type === 'line') return 'Ship sails on your liner service';
  if (s.emp && s.emp.type !== 'spot') return 'Ship is on period employment';
  if (s.pendingFix || s.nextFix) return 'Ship already has a next fixture';
  if (s.cls !== o.cls) return 'Wrong ship type';
  const pos = E.openPos(G, s); if (!pos) return 'Ship has a dry dock or fixture lined up';
  if (pos.day > G.day + 25) return 'Opens too late';
  return null;
};
E.fixVoyage = (G, s, o, rate, speedKey, avoid) => {
  const est = E.estimate(G, s, o, speedKey, { rate, avoid });
  if (!est) return { err: 'Ship not available' };
  G.orders = G.orders.filter(x => x !== o);
  const ch = SG.Rivals.client(G, o.ch) || { kind: 'trader', rating: 'BBB' };
  const vr = SG.BR.vet(G, s, o.ch, E.vettingRisk(G, s, ch.kind, E.cls(s).seg));
  s.pendingFix = { o, rate, speedKey: speedKey || s.speed, avoid, est: { tce: est.tce, days: est.days }, subsDay: G.day + 1, vr, kind: 'voy' };
  s.speed = speedKey || s.speed;
  E.news(G, `${s.name} fixed on subjects`, `${o.cargo}, ${SG.PORTS[o.load].name} → ${SG.PORTS[o.disch].name} for ${o.ch} at ${E.fmtRate(o.basis, rate)}. ${vr > 0.05 ? 'Subject to charterers\' vetting approval.' : 'Subjects: stem/receivers\' approval.'}`, 'co', s.id);
  return { ok: true };
};
E.fmtRate = (basis, v) => basis === 'ws' ? 'WS ' + v.toFixed(1) : basis === 'pt' ? '$' + v.toFixed(2) + '/t' : '$' + Math.round(v).toLocaleString('en-US') + '/day';
E.liftSubs = (G, s) => {
  const p = s.pendingFix; s.pendingFix = null;
  if (r(G) < p.vr) {
    E.news(G, `${s.name}: subjects failed`, `${p.o.ch} ${p.kind === 'tc' ? '' : ''}declined the ship on vetting/inspection. The fixture fails.`, 'bad', s.id);
    if (p.o.coa) G.orders.push(p.o);
    if (p.kind !== 'pool') SG.BR.shift(G, p.o.ch, -3, 'Ship declined at vetting', s);
    if (!s.voy && s.st === 'idle') E.alert(G, `${s.name} is open again`, 'Subjects failed. Look for another employment.', s.id, true);
    return;
  }
  if (p.kind === 'tc') return E.startTC(G, s, p.o, p.rate, p.bb, p.t);
  if (p.kind === 'pool') return E.joinPoolNow(G, s);
  if (s.voy && s.voy.kind !== 'trade') { s.nextFix = p; E.news(G, `${s.name}: subjects lifted`, 'Fixture is firm. She will proceed after the current voyage.', 'co', s.id); return; }
  E.startFixture(G, s, p);
};
E.startFixture = (G, s, p) => {
  const o = p.o, c = E.cls(s), ops = E.cargoOps(c, o.qty), avoid = p.avoid ?? E.defaultAvoid(G);
  s.voy = null; s.emp = { type: o.coa ? 'coa' : 'spot' };
  const pos = s.port || SG.nearestPort(s.pos[0], s.pos[1]); s.port = pos;
  const legs = [];
  if (pos !== o.load) legs.push(E.seaLeg(G, s, pos, o.load, false, p.speedKey, avoid));
  const trip = o.basis === 'trip';
  legs.push({ k: 'port', at: o.load, op: 'load', ops: ops.load, chCost: trip });
  const lad = E.seaLeg(G, s, o.load, o.disch, true, p.speedKey, avoid, o.qty / c.cap); lad.chCost = trip; lad.chFuel = trip; legs.push(lad);
  legs.push({ k: 'port', at: o.disch, op: 'disch', ops: ops.disch, chCost: trip, chFuel: trip });
  if (trip) legs[legs.length - 3].chFuel = true;
  const freight = trip ? 0 : (o.basis === 'ws' ? p.rate / 100 * o.flat * o.qty : p.rate * o.qty);
  const fix = { ch: o.ch, cargo: o.cargo, qty: o.qty, basis: o.basis, rate: p.rate, freight, freightGross: freight, comm: o.comm, layHours: trip ? 0 : o.lay, dem: o.dem, despatch: o.despatch, wibon: o.wibon,
    lc0: o.lc0, lc1: o.lc1, d0: G.day, rev0: s.pnl.rev, cost0: s.pnl.cost, trader: o.kind === 'trader', coa: o.coa, trip, bb: o.bb, est: p.est, load: o.load, disch: o.disch };
  const fuelEU = c.cons * lad.days * 3.114 * E.etsShare(G, o.load, o.disch);
  fix.etsCost = trip ? 0 : fuelEU * G.mk.cur.eua;
  E.startVoyage(G, s, { kind: o.coa ? 'coa' : 'spot', legs, fix });
};
E.canFixTC = (G, s) => {
  if (s.st === 'sold' || s.st === 'scrapping' || s.forSale) return 'Ship is being sold';
  if (s.st === 'layup') return 'Ship is laid up';
  if (s.classSusp) return 'Class suspended';
  if (s.pendingFix || s.nextFix) return 'Ship already has a next fixture';
  if (s.emp && s.emp.type === 'line') return 'Sails on your liner service';
  if (s.emp && ['tc', 'bb', 'pool'].includes(s.emp.type)) return 'Already on period employment';
  if (s.voy || s.st !== 'idle') return 'Must be open (idle) to deliver';
  return null;
};
E.joinPool = (G, s) => { s.pendingFix = { o: { ch: 'pool' }, kind: 'pool', subsDay: G.day + 1, vr: E.vettingRisk(G, s, 'major', E.cls(s).seg) * 0.4 }; };
E.joinPoolNow = (G, s) => { s.emp = { type: 'pool', start: G.day, end: null, acc: 0, minEnd: G.day + 90 }; E.news(G, `${s.name} joins the ${E.cls(s).name} pool`, 'Earnings are pooled with similar ships and paid monthly (1.25% pool commission plus a $300/day fee).', 'co', s.id); E.tradeLoop(G, s); };
E.leavePool = (G, s) => { if (!s.emp || s.emp.type !== 'pool') return; s.emp.end = Math.max(G.day + 30, s.emp.minEnd); E.news(G, `${s.name}: pool notice served`, `She will leave the pool on ${SG.fmtDate(s.emp.end)}.`, 'co', s.id); };

// Auto-employment by the chartering department
E.autoFix = (G, s) => {
  if (E.canFixTC(G, s) && E.canFix(G, s, { cls: s.cls })) return false;
  const c = E.cls(s);
  if (c.basis === 'tc') {
    // the department takes time charters on the charterer's own terms at about market hire; bareboat is the owner's decision
    const enq = G.tcEnq.filter(o => o.cls === s.cls && !o.dead && (o.type || 'tc') === 'tc' && o.yrs <= (s.autoMaxYrs || 1)).sort((a, b) => b.mkt - a.mkt)[0];
    if (!enq) return false;
    SG.CP.upgrade(enq); E.fixTC(G, s, enq, SG.CP.solve(G, enq, enq.want, enq.mkt * 0.99)); return true;
  }
  let best = null;
  for (const o of G.orders.filter(o => o.cls === s.cls && !o.dead && !o.coa)) { const e = E.estimate(G, s, o, s.speed); if (e && !e.late && (!best || e.tce > best.e.tce)) best = { o, e }; }
  const coa = G.orders.find(o => o.cls === s.cls && o.coa);
  if (coa) { const e = E.estimate(G, s, coa, s.speed); if (e && !e.late) best = { o: coa, e }; }
  if (!best || best.e.tce < -0.3 * G.mk.cur[s.cls].spot * K) {
    if (s.voy) return !!best && (E.fixVoyage(G, s, best.o, best.o.fixedRate ?? best.o.mkt * 0.985, s.speed), true);
    // nothing reachable: ballast speculatively towards the main loading area
    const pos = s.port; const lanes = E.lanes(G, s.cls);
    const tgt = SG.wpick(G, lanes, l => l[2] / (1 + (SG.route(pos, l[0], { suez: true, panama: true }) || { nm: 5000 }).nm / 2500));
    if (best && best.e.tce > -0.6 * G.mk.cur[s.cls].spot * K) { E.fixVoyage(G, s, best.o, best.o.fixedRate ?? best.o.mkt * 0.985, s.speed); return true; }
    if (tgt && tgt[0] !== pos) { E.reposition(G, s, tgt[0], 'eco'); return true; }
    return false;
  }
  E.fixVoyage(G, s, best.o, best.o.fixedRate ?? best.o.mkt * (best.o.direct ? 1 : 0.985) * SG.BR.terms(G, best.o.ch), s.speed); return true;
};

E.reposition = (G, s, port, speedKey) => {
  if (s.voy || s.st !== 'idle' || s.port === port || !E.canReach(G, s, port)) return false;
  const L = E.seaLeg(G, s, s.port, port, false, speedKey || 'eco', E.defaultAvoid(G));
  E.startVoyage(G, s, { kind: 'ballast', legs: [L, { k: 'port', at: port, op: 'wait', days: 0.2 }] });
  s.emp = null; E.news(G, `${s.name} ballasting to ${SG.PORTS[port].name}`, `Repositioning ${Math.round(L.nm).toLocaleString('en-US')} nm (${L.days.toFixed(0)} days) to be closer to cargoes.`, 'co', s.id);
  return true;
};
// COA (Ch.3 contracts of affreightment)
// cargoes a year under contract in a class, and how many its ships can carry; charterers do not rely on owners who
// would have to relet most of the cargoes
E.coaLoad = (G, cls) => {
  const lanes = E.lanes(G, cls), n = G.ships.filter(s => s.cls === cls && s.st !== 'sold' && s.st !== 'scrapping').length + G.nbs.filter(b => b.cls === cls && b.deliv - G.day < 180).length;
  const d = lanes.length ? lanes.reduce((a, l) => a + l[2] * E.marketVoyage(G, cls, l[0], l[1]).days, 0) / lanes.reduce((a, l) => a + l[2], 0) : 60;
  return { ships: n, can: Math.floor(n * 350 / d), has: G.coas.filter(k => k.cls === cls && k.done < k.n).reduce((a, k) => a + k.n / k.yrs, 0) };
};
E.coaQuote = (G, cls, opts = {}) => {
  const c = SG.CLASS[cls]; if (c.basis !== 'pt' && c.basis !== 'ws') return null;
  const load = E.coaLoad(G, cls), py = c.seg === 'dry' ? 6 : 5;
  if (!load.ships) return { err: `Charterers sign with owners who control a ship of this type. Buy or charter in ${SG.Rivals.an(cls)} first.` };
  if (load.has + py > Math.max(py, load.can)) return { err: `Your ships of this type can carry about ${load.can} cargoes a year, and ${Math.round(load.has)} are already under contract. Charterers want to see free ships.` };
  const lanes = E.lanes(G, cls); const ln = SG.pick(G, lanes);
  const o = E.mkOrder(G, cls, { lane: ln, ch: opts.ch || E.chartererFor(G, c, true) });
  if (!opts.ch && SG.BR.v(G, o.ch) < 40) return { err: `${o.ch} is the only charterer looking for a contract today, and it is not happy with your service. Try again later, or win it back first (Company, Customers).` };
  const yrs = SG.pick(G, opts.yrs || [1, 2]), n = yrs * py;
  // the freight that pays the forward earnings of the contract period, not today's
  const mv = E.marketVoyage(G, cls, ln[0], ln[1]), sp = G.mk.cur[cls].spot * K * mv.days, fwd = (M.forward(G, cls, 1, yrs * 12) * K * mv.days + mv.costs) / (sp + mv.costs);
  return { id: E.uid(G), cls, ch: o.ch, load: ln[0], disch: ln[1], cargo: ln[3], qty: o.qty, n, yrs, every: Math.round(yrs * 365 / n), basis: o.basis, flat: o.flat, rate: o.mkt * fwd * (0.96 + 0.04 * r(G)), comm: o.comm };
};
// today's spot freight for the voyage of a contract
E.mkRateNow = (G, q) => { const mv = E.marketVoyage(G, q.cls, q.load, q.disch); if (!mv) return null; const v = (G.mk.cur[q.cls].spot * K * SG.Routes.dev(G, q.cls, q.load, q.disch) * mv.days + mv.costs) / (1 - COMM[q.basis]) / q.qty; return q.basis === 'ws' ? 100 * v / q.flat : v; };
E.acceptCoa = (G, q) => { G.coas.push(Object.assign({}, q, { issued: 0, done: 0, next: G.day + 10, start: G.day })); E.news(G, `COA signed with ${q.ch}`, `${q.n} cargoes of ${q.cargo} over ${q.yrs} year(s) at ${E.fmtRate(q.basis, q.rate)}.`, 'co'); };
E.coaRelet = (G, o) => {
  G.orders = G.orders.filter(x => x !== o);
  const q = E.mkOrder(G, o.cls, { lane: [o.load, o.disch, 1, o.cargo] }); if (q) o.mkt = q.mkt; // at today's rate, not the one of the nomination
  const gross = v => (o.basis === 'ws' ? v / 100 * o.flat : v) * o.qty;
  const diff = gross(o.mkt) * 1.02 - gross(o.fixedRate);
  E.book(G, 'freight', -diff);
  E.news(G, 'COA cargo relet to the market', `No ship nominated: the cargo was sub-let to a third-party owner at ${E.fmtRate(o.basis, o.mkt * 1.02)} against the COA rate of ${E.fmtRate(o.basis, o.fixedRate)}. ${diff > 0 ? 'Cost' : 'Gain'} $${Math.abs(diff / K).toFixed(0)}k.`, diff > 0 ? 'bad' : 'co');
  const coa = G.coas.find(c => c.id === o.coa); if (coa) { coa.done++; SG.BR.relet(G, coa); }
};

// Charter-in (operator model)
E.charterIn = (G, o, rate, t) => {
  G.cin = G.cin.filter(x => x !== o);
  const s = E.makeShip(G, { cls: o.cls, built: Math.round(G.day - o.age * YR), eco: o.eco, cond: 80, own: 'tcin', port: o.port, mgmt: 'standard', name: (o.co || !o.owner.startsWith('Private') ? o.owner.split(' ')[0] : 'Ocean') + ' ' + SG.pick(G, SG.SHIP_NAMES) });
  SG.Rivals.hiredToPlayer(G, o, rate, s);
  t = t ? JSON.parse(JSON.stringify(t)) : { h: 'fixed', rate };
  s.hire = { rate: SG.CP.hireAt(t, G.mk.cur[o.cls].spot * K), t, start: G.day, end: Math.round(G.day + o.yrs * YR), nextPay: G.day, owner: o.owner };
  G.ships.push(s);
  E.news(G, `${s.name} chartered in`, `${o.yrs >= 1 ? o.yrs + ' year(s)' : Math.round(o.yrs * 12) + ' months'} from ${o.owner}: ${SG.CP.describe(t)}.`, 'co', s.id);
  E.open(G, s);
  return s;
};

// ---------- sale & purchase (Ch.3, Ch.7) ----------
E.inspect = (G, o) => { const c = 15 * K * E.idx(G); E.book(G, 'ga', -c); o.inspected = true; o.condShown = o.cond; return c; };
// what the company can pay at delivery: cash, funds, and what banks usually lend on its ships without a mortgage
E.canPay = (G, extra = 0) => {
  const free = G.ships.filter(s => s.own !== 'tcin' && s.st !== 'sold' && s.st !== 'scrapping' && E.age(G, s) < 18 && !G.loans.some(l => l.ships && l.ships.includes(s.id)));
  return E.liquidity(G) + (free.reduce((a, s) => a + E.value(G, s), 0) + extra) * SG.CR.credit(G).ltv;
};
// why the company cannot sign for a ship at this price, or null
E.buyBlock = (G, price) => E.liquidity(G) < price * 0.1 ? `The 10% deposit of $${(price * 0.1 / MIL).toFixed(1)}m is due at signing, and the company has $${(Math.max(0, E.liquidity(G)) / MIL).toFixed(1)}m of cash and funds.` : null;
E.buyShip = (G, o, price) => {
  if (E.buyBlock(G, price)) return null;
  G.snp = G.snp.filter(x => x !== o);
  const dep = price * 0.1; E.ensureCash(G, dep); E.cash(G, 'ships', -dep);
  const deal = { id: E.uid(G), o, price, dep, depM: G.led.m, deliv: G.day + Math.round(20 + 25 * r(G)) };
  (G.snpDeals = G.snpDeals || []).push(deal); SG.Rivals.soldToPlayer(G, o, price);
  E.news(G, 'Memorandum of Agreement signed', `${SG.CLASS[o.cls].name}, built ${SG.yearOf(o.built)} (${o.yard}), bought from ${o.seller} for $${(price / MIL).toFixed(1)}m. 10% deposit paid; delivery around ${SG.fmtDate(deal.deliv)}.`, 'co');
  return deal;
};
E.snpDeliver = (G, d) => {
  d.done = true; const o = d.o;
  // the seller hands her over only against the money: a balance that neither cash nor a mortgage covers ends the deal
  const bal = d.price - d.dep, val = M.value(G, o.cls, o.age, o.cond, o.ext) * MIL;
  if (E.canPay(G, val) < bal) {
    E.pl(G, 'gain', -d.dep);
    E.alert(G, `${SG.CLASS[o.cls].name} purchase cancelled`, `The balance of $${(bal / MIL).toFixed(1)}m fell due and the company had $${(Math.max(0, E.liquidity(G)) / MIL).toFixed(1)}m of cash and funds, too little even with a mortgage on the ship. The seller keeps the deposit of $${(d.dep / MIL).toFixed(1)}m.`, null, true);
    return;
  }
  E.ensureCash(G, bal); E.cash(G, 'ships', -(d.price - d.dep)); if (SG.Inv) SG.Inv.cover(G);
  const s = E.makeShip(G, { cls: o.cls, built: o.built, yard: o.yard, eco: o.ext.eco, scrubber: o.ext.scrubber, bwts: o.ext.bwts, cond: o.cond, flag: G.co.flag, port: o.port, cost: d.price, bv: d.price, lastDock: o.built + Math.floor(o.age / 5) * 5 * YR });
  if (E.age(G, s) >= 15) s.lastDock = G.day - YR * (r(G) * 2);
  s.sl = { from: d.depM ?? G.led.m, cur: { cf_ships: -(d.price - d.dep) }, hist: [] };
  if (d.depM != null && d.depM < G.led.m) s.sl.hist.push({ m: d.depM, cf_ships: -Math.round(d.dep) }); else s.sl.cur.cf_ships -= d.dep; // the deposit was paid in an earlier month
  G.ships.push(s);
  E.alert(G, `${s.name} delivered`, `Second-hand ${SG.CLASS[o.cls].name} taken over at ${SG.PORTS[o.port].name}, renamed and reflagged to ${SG.FLAG[G.co.flag].name}. Condition ${Math.round(o.cond)}%.`, s.id, true);
  if (G.co.cash < 0) E.alert(G, 'Cash overdrawn after delivery', 'Arrange financing (Finance tab, Debt and financing) against the new ship.', null, true);
  E.open(G, s);
};
E.saleTerms = (G, s) => {
  const v = E.value(G, s);
  return { prompt: v * 0.95, list: v * 1.02, scrap: E.cls(s).ldt * G.mk.cur.scrap, v };
};
const toBuyer = (G, s) => s.buyer ? ' to ' + SG.Rivals.name(G, s.buyer) : '';
E.sellShip = (G, s, mode) => {
  const t = E.saleTerms(G, s);
  if (mode === 'prompt') { s.salePrice = t.prompt; s.st = 'sold'; s.saleDay = G.day + 10; if (s.voy && s.voy.kind === 'trade' && (!s.emp || s.emp.type === 'pool')) { s.voy = null; } if (s.emp && s.emp.type === 'pool') s.emp = null; s.buyer = SG.Rivals.buyerFor(G, s); E.news(G, `${s.name} sold`, `Sold${toBuyer(G, s)} for $${(t.prompt / MIL).toFixed(1)}m. Handover and payment about ${SG.fmtDate(E.saleDue(G, s))}${s.voy && s.voy.kind !== 'trade' ? ', after her present voyage' : ''}.`, 'co', s.id); }
  else { s.forSale = { ask: t.list, since: G.day }; E.news(G, `${s.name} listed for sale`, `Asking $${(t.list / MIL).toFixed(1)}m through S&P brokers.`, 'co', s.id); }
};
// when a sold ship is handed over (after her voyage, except on period charter) and what is left of the price once her loan is repaid
E.saleDue = (G, s) => { const p = s.voy && s.voy.kind !== 'trade' ? E.openPos(G, s) : null; return Math.max(s.saleDay, G.day + 1, p ? Math.ceil(p.day) : s.voy && s.voy.kind !== 'trade' ? G.day + 30 : 0); };
E.saleNet = (G, s) => {
  let v = s.salePrice * (s.st === 'scrapping' ? 1 : 0.99);
  for (const l of G.loans) if (l.ships && l.ships.includes(s.id)) {
    const pay = l.ships.length === 1 ? l.bal : l.bal * E.value(G, s) / Math.max(1, l.ships.reduce((a, id) => { const x = E.ship(G, id); return a + (x ? E.value(G, x) : 0); }, 0)), c = E.exitCost(G, l, pay, true);
    v -= pay + (c.int || 0) + (c.fee || 0);
  }
  return v;
};
E.saleDay = (G, s) => {
  const v = E.value(G, s), ask = s.forSale.ask;
  const p = 0.035 * clamp(Math.pow(v / ask, 8), 0.05, 2);
  if (r(G) < p) { s.salePrice = ask * (0.97 + 0.03 * r(G)); s.forSale = null; s.st = 'sold'; s.saleDay = G.day + 12; if (s.emp && s.emp.type === 'pool') s.emp = null; s.buyer = SG.Rivals.buyerFor(G, s);
    E.alert(G, `${s.name}: buyer found`, `Sold${toBuyer(G, s)} for $${(s.salePrice / MIL).toFixed(1)}m; handover and payment about ${SG.fmtDate(E.saleDue(G, s))}.`, s.id, false); }
};
E.completeSale = (G, s) => {
  if (s.voy && s.voy.kind !== 'trade') { s.saleDay = G.day + 3; return; }
  const price = s.salePrice, comm = price * 0.01;
  E.cash(G, 'sales', price - comm); E.sl(G, s, 'cf_sales', price - comm);
  E.pl(G, 'gain', price - comm - s.bv); E.sl(G, s, 'gain', price - comm - s.bv);
  E.releaseCollateral(G, s);
  E.retire(G, s); G.ships = G.ships.filter(x => x !== s);
  SG.Rivals.boughtFromPlayer(G, s);
  E.news(G, `${s.name} delivered to ${s.buyer ? SG.Rivals.name(G, s.buyer) : 'buyers'}`, `Proceeds $${(price / MIL).toFixed(1)}m; book ${price - comm - s.bv >= 0 ? 'gain' : 'loss'} $${(Math.abs(price - comm - s.bv) / MIL).toFixed(1)}m.`, 'co');
};
E.scrapShip = (G, s, green) => {
  if (s.emp && s.emp.type === 'line') return 'She sails on one of your lines. Take her off the line first.';
  if (!green && SG.FLAG[s.flag].eu && E.year(G) >= 2019) return 'EU Ship Recycling Regulation: EU-flagged ships must use an approved (green) yard';
  s.st = 'scrapping'; s.green = green; s.saleDay = G.day + 25; s.voy = null; s.emp = null;
  s.salePrice = E.cls(s).ldt * G.mk.cur.scrap * (green ? 0.8 : 1);
  E.news(G, `${s.name} sold for recycling`, `${green ? 'Hong Kong Convention-compliant yard in Turkey/India (green recycling)' : 'Beaching yard in South Asia'} at $${Math.round(s.salePrice / E.cls(s).ldt)}/LDT.`, 'co', s.id);
  return null;
};
E.completeScrap = (G, s) => {
  E.cash(G, 'sales', s.salePrice); E.pl(G, 'gain', s.salePrice - s.bv); E.sl(G, s, 'cf_sales', s.salePrice); E.sl(G, s, 'gain', s.salePrice - s.bv);
  G.co.rep = clamp(G.co.rep + (s.green ? 1.5 : -4), 0, 100);
  E.releaseCollateral(G, s);
  E.retire(G, s); G.ships = G.ships.filter(x => x !== s);
  E.news(G, `${s.name} recycled`, s.green ? 'Responsible recycling noted by charterers and banks.' : 'NGOs criticise beaching practices; reputation suffers.', s.green ? 'co' : 'bad');
};
E.releaseCollateral = (G, s) => {
  for (const l of G.loans.filter(l => l.ships && l.ships.includes(s.id))) {
    const share = l.ships.length === 1 ? 1 : (E.value(G, s) / Math.max(1, l.ships.reduce((a, id) => { const x = E.ship(G, id); return a + (x ? E.value(G, x) : 0); }, 0)));
    const pay = Math.min(l.bal, l.bal * share * 1.0);
    const c = E.exitCost(G, l, pay, true);
    E.cash(G, 'debt', -pay); E.sl(G, s, 'cf_debt_out', -pay); if (c.int) { E.book(G, 'interest', -c.int); E.sl(G, s, 'interest', -c.int); } if (c.fee) { E.book(G, 'fin', -c.fee); E.sl(G, s, 'fin', -c.fee); }
    l.bal -= pay; l.amortQ *= (1 - share); l.ships = l.ships.filter(id => id !== s.id);
    if (l.bal < 1000) G.loans = G.loans.filter(x => x !== l);
    E.news(G, `${l.lender}: loan prepaid`, `$${(pay / MIL).toFixed(1)}m mandatory prepayment on sale of ${s.name}.`, 'co');
  }
};

// ---------- newbuilding (Ch.5 newbuilding supervision, Ch.7 ECA finance) ----------
E.globalOb = G => { const segs = Object.keys(SG.SEGMENTS); return segs.reduce((a, s) => a + M.obRatio(G, s, G.mk.cur.m), 0) / segs.length; };
E.nbAvail = (G, cls) => { const c = SG.CLASS[cls], y = E.year(G); if (c.nbFrom && y < c.nbFrom) return `Design available from ${c.nbFrom}`; if (c.nbTo && y > c.nbTo) return 'No longer built'; return null; };
E.nbQuote = (G, cls, yard, o = {}) => {
  const c = SG.CLASS[cls], Y = SG.YARDS[yard], q = G.mk.cur[cls];
  const leadM = Math.round(M.P.lead0 + M.P.leadK * clamp(E.globalOb(G) - 0.1, 0, 0.6) + Y.lead + SG.DYN[c.seg].lead) + SG.Rivals.yardLag(G, yard);
  let price = q.nb * MIL * Y.price;
  const y = E.year(G);
  const scrubber = o.scrubber ? E.RETRO.scrubber.cost(c) * 0.8 : 0;
  const df = o.df && c.seg !== 'lng' ? price * (c.seg === 'box' ? 0.12 : 0.15) : 0;
  const sup = o.supervision === 'premium' ? (0.4 + c.dd * 0.3) * MIL : 0;
  if (o.sched === 'front') price *= 0.97;
  price += scrubber + df;
  const deliv = G.day + Math.round(leadM * 30.4);
  const span = deliv - G.day;
  const sched = o.sched === 'front' ? [['Contract signing', 0.2, 0], ['Steel cutting', 0.2, 0.35], ['Keel laying', 0.2, 0.55], ['Launching', 0.2, 0.8], ['Delivery', 0.2, 1]]
    : [['Contract signing', 0.1, 0], ['Steel cutting', 0.1, 0.35], ['Keel laying', 0.1, 0.55], ['Launching', 0.1, 0.8], ['Delivery', 0.6, 1]];
  return { cls, yard, price, sup, leadM, deliv, sched: sched.map(([label, pct, f]) => ({ label, pct, d: Math.round(G.day + f * span), paid: false })), scrubber: !!o.scrubber, df: !!o.df && c.seg !== 'lng', supervision: o.supervision || 'standard', fin: o.fin || 'cash', y };
};
E.orderNb = (G, q, name) => {
  const n = Object.assign({ id: E.uid(G), paid: 0, name: name || null, ordered: G.day }, q);
  if (n.fin === 'eca') { const o = SG.TS.eca(G, q); if (o.err) { n.fin = 'cash'; E.alert(G, 'Export credit refused', o.err, null, false); } else n.eca = { lender: o.lender, share: o.share, margin: o.margin, fee: o.fee, day: o.day }; }
  G.nbs.push(n);
  if (q.sup) E.book(G, 'ga', -q.sup);
  E.news(G, 'Newbuilding contract signed', `${SG.CLASS[q.cls].name} at a ${SG.YARDS[q.yard].name} yard for $${(q.price / MIL).toFixed(1)}m, delivery ${SG.fmtMonth(SG.monthIdx(q.deliv))}${q.df ? ', LNG dual-fuel' : ''}${q.scrubber ? ', scrubber-fitted' : ''}.`, 'co');
  E.nbDay(G);
  return n;
};
E.deliveryFinance = (G, n, s) => {
  if (n.fin === 'eca') { // ships ordered before export credit was assessed have no commitment on file and get the old terms
    const no = n.eca && SG.TS.ecaDraw(G, n);
    if (no) E.alert(G, 'Export credit withdrawn', no, s.id, true); else E.takeLoan(G, E.loanOffer(G, 'eca', [s.id], n.price, n.eca));
  }
  else if (n.fin === 'bank') { const off = SG.TS.delivery(G, [s.id]); if (off.err) E.alert(G, 'Delivery financing refused', off.err, s.id, true); else E.takeLoan(G, off); }
};

// ---------- debt finance (Ch.7) ----------
E.sentiment = G => { const cl = SG.CLASSES; let a = 0; for (const c of cl) a += Math.log(G.mk.cur[c.id].tc1 / G.mk.cur[c.id].lr); return clamp(Math.exp(a / cl.length), 0.5, 2); };
// what a lender sees in the ships offered and in the company. refi: debt the new loan would replace
E.credit = (G, ships, refi = 0) => {
  const cur = G.mk.cur, val = ships.reduce((a, s) => a + E.value(G, s), 0), rep = G.co.rep;
  const avgAge = ships.reduce((a, s) => a + E.age(G, s), 0) / ships.length, y = E.year(G);
  const lev = Math.max(0, E.debt(G) - refi) / Math.max(1, E.fleetValue(G));
  return { val, avgAge, lev, crisis: y >= 2009 && y <= 2013, ltv: clamp(cur.maxLtv - (lev > 0.6 ? 0.1 : 0) - (rep < 45 ? 0.05 : 0), 0.4, 0.8),
    margin: cur.margin + Math.max(0, lev - 0.5) * 2 + (rep < 50 ? 0.4 : 0) + (avgAge > 10 ? 0.3 : 0), profileY: clamp(Math.round(18 - avgAge), 8, 15) };
};
// standard terms without negotiation: newbuildings at delivery and the starting fleet. Term sheets are in termsheet.js.
E.loanOffer = (G, kind, shipIds, ecaPrice, com) => {
  const ships = shipIds.map(id => E.ship(G, id)).filter(Boolean);
  if (!ships.length) return { err: 'Select at least one unencumbered ship' };
  const cur = G.mk.cur, y = E.year(G), c = E.credit(G, ships), { val, avgAge, crisis } = c;
  let o;
  if (kind === 'eca') {
    if (!ecaPrice) return { err: 'ECA finance is only available for newbuildings at delivery' };
    o = { kind, lender: SG.YARDS[ships[0].yard].eca + ' / commercial bank', amt: Math.min(ecaPrice * (com ? com.share : 0.8), val * SG.TS.ECA.val), // the lower of contract price and market value counts
      margin: com ? com.margin : Math.max(0.8, cur.margin - 0.7), termY: 12, profileY: 12, vmc: 1.25, fee: com ? com.fee : 0.03 };
  } else if (kind === 'bank') {
    if (avgAge > 15) return { err: 'Banks will not lend against ships older than 15 years. Consider a sale and leaseback.' };
    if (crisis && G.co.rep < 55) return { err: 'Banks are deleveraging and only lend to top-tier owners (reputation 55+).' };
    o = { kind, lender: SG.pick(G, ['Nordic Ship Bank', 'Hanseatic Landesbank', 'Pacific Maritime Bank', 'Banque Méditerranée', 'Hellenic Credit', 'Lion City Bank']), amt: val * c.ltv,
      margin: c.margin, termY: 5, profileY: c.profileY, vmc: 1.3, fee: 0.01 };
  } else if (kind === 'lease') {
    if (y < 2006) return { err: 'Chinese leasing houses enter ship finance from about 2006' };
    if (avgAge > 18) return { err: 'Lessors will not take ships older than 18 years' };
    o = { kind, lender: SG.pick(G, ['Bohai Financial Leasing', 'Huaxia Marine Leasing', 'Eastern Sea Leasing', 'Kobe Operating Lease KK']), amt: val * 0.8,
      margin: cur.margin + 1.4, termY: 8, profileY: clamp(Math.round(15 - avgAge / 2), 8, 14), vmc: 1.1, fee: 0.012, note: 'Sale & leaseback: the lessor owns the ship; purchase obligation at the end of the lease' };
  }
  o.ships = shipIds; o.val = val; o.amt = Math.round(o.amt / 1e5) * 1e5;
  o.rate = cur.libor + o.margin;
  return o;
};
E.takeLoan = (G, o, amt) => {
  if (o.err) return o;
  const a = Math.min(amt || o.amt, o.amt);
  const l = { id: E.uid(G), kind: o.kind, lender: o.lender, amt: a, bal: a, margin: o.margin, start: G.day, end: Math.round(G.day + o.termY * YR), amortQ: a / (o.profileY * 4), nextQ: G.day + 91, ships: o.ships.slice(), vmc: o.vmc, coupon: o.coupon || null };
  if (o.x) Object.assign(l, o.x); // negotiated clauses: cash sweep, minimum liquidity, dividend limit, prepayment fee
  G.loans.push(l);
  E.cash(G, 'debt', a); E.book(G, 'fin', -a * o.fee); E.slLoan(G, l, 'cf_debt_in', a); E.slLoan(G, l, 'fin', -a * o.fee);
  E.news(G, `${o.lender}: ${o.kind === 'lease' ? 'sale & leaseback' : o.kind === 'eca' ? 'ECA-backed loan' : o.kind === 'fund' ? 'private credit loan' : 'term loan'} drawn`, `$${(a / MIL).toFixed(1)}m at ${l.coupon != null ? l.coupon.toFixed(2) + '% fixed' : (SG.TS ? SG.TS.base(G) : 'LIBOR') + ' + ' + o.margin.toFixed(2) + '%'}, ${o.termY}-year term, ${Math.round(o.profileY)}-year profile${o.termY < o.profileY ? ' (balloon at maturity)' : ''}.`, 'co');
  return l;
};
E.bondOffer = G => {
  const y = E.year(G), fv = E.fleetValue(G);
  if (y < 2004) return { err: 'The Nordic high-yield shipping bond market opens up around 2004' };
  if (fv < 200 * MIL) return { err: 'Bond investors require a fleet worth at least $200m' };
  if (G.co.rep < 45) return { err: 'Investors want a reputation of at least 45' };
  const lev = E.debt(G) / Math.max(1, fv), out = G.loans.reduce((a, l) => a + (l.kind === 'bond' ? l.bal : 0), 0);
  // all bonds together stay within a quarter of the fleet's value, and debt within 65% of the company's assets
  const max = Math.floor(Math.min(fv * 0.25 - out, 300 * MIL - out, (0.65 * (fv + Math.max(0, G.co.cash)) - E.debt(G)) / 0.35) / MIL) * MIL;
  if (max < 50 * MIL) return { err: out > 0 ? `Investors hold $${Math.round(out / MIL)}m of your bonds and will not take more: the limit is a quarter of the fleet's value and debt of at most 65% of assets` : 'Debt is too high for bond investors: they want room for an issue of at least $50m with debt of at most 65% of assets' };
  const coupon = Math.max(5, G.mk.cur.libor + 5 + Math.max(0, lev - 0.5) * 6 + (G.co.rep < 55 ? 1 : 0) - (E.sentiment(G) - 1) * 2 + M.fx(G).bond);
  return { kind: 'bond', lender: 'Nordic bond investors', max, min: 50 * MIL, coupon, termY: 5, fee: 0.02 };
};
E.issueBond = (G, o, amt) => {
  const l = { id: E.uid(G), kind: 'bond', lender: o.lender, amt, bal: amt, margin: 0, coupon: o.coupon, start: G.day, end: Math.round(G.day + o.termY * YR), amortQ: 0, nextQ: G.day + 91, ships: [], vmc: null };
  G.loans.push(l); E.cash(G, 'debt', amt); E.book(G, 'fin', -amt * o.fee);
  E.news(G, 'Senior unsecured bond issued', `$${(amt / MIL).toFixed(0)}m, ${o.coupon.toFixed(2)}% fixed coupon, ${o.termY}-year bullet. Covenants: liquidity ≥ $20m or 5% of debt, equity ratio ≥ 30%.`, 'co');
  return l;
};
// cost of repaying part of a loan before its time: interest since the last payment date, the prepayment fee while it
// runs (vol: the owner's choice or a sale, not a covenant cure) and, on a fixed rate, the lender's loss if rates fell
E.exitCost = (G, l, a, vol) => {
  const int = a * E.loanRate(G, l) / 100 * clamp(G.day - (l.nextQ - 91), 0, 91) / 364;
  let fee = 0;
  if (l.kind === 'bond') fee = 0.02 * a;
  else if (vol && l.ppf != null) fee = G.day < (l.ppfTill || 0) ? l.ppf * a : 0;
  else if (vol && l.kind === 'lease') fee = 0.01 * a; // leases signed before term sheets: 1% to end early
  if (l.coupon != null && l.ships.length) { const T = Math.max(0, l.end - G.day) / YR; fee += Math.max(0, l.coupon - l.margin - E.swapRate(G, Math.max(0.25, T))) / 100 * a * T * 0.7; }
  return { int, fee };
};
// repays part of a loan with interest and fees; the company must have the cash
E.settle = (G, l, a, vol) => {
  const c = E.exitCost(G, l, a, vol);
  E.cash(G, 'debt', -a); E.slLoan(G, l, 'cf_debt_out', -a);
  if (c.int) { E.book(G, 'interest', -c.int); E.slLoan(G, l, 'interest', -c.int); }
  if (c.fee) { E.book(G, 'fin', -c.fee); E.slLoan(G, l, 'fin', -c.fee); }
  l.bal -= a; l.amortQ = Math.min(l.amortQ, l.bal);
};
E.prepay = (G, l, amt, vol = true) => {
  let a = Math.min(amt, l.bal), c = E.exitCost(G, l, a, vol); const k = a > 0 ? (a + c.int + c.fee) / a : 1;
  a = Math.min(a, Math.max(0, G.co.cash) / k); if (a <= 0) return 0;
  E.settle(G, l, a, vol);
  if (l.bal < 1000) { G.loans = G.loans.filter(x => x !== l); if (G.day - l.start > YR) SG.CR.note(G, 'repaid', l.lender); }
  return a;
};
E.loanRate = (G, l) => (l.coupon != null ? l.coupon : G.mk.cur.libor + l.margin) + (l.dflt || 0) + (l.late ? 2 : 0);

// ---------- equity (Ch.7 equity finance: private equity, IPO, preferred equity) ----------
// share price and market capitalisation: js/stocks.js
E.pnav = G => clamp(0.55 + 0.4 * E.sentiment(G) + (G.co.rep - 60) / 200 + (G.co.listed ? 0.05 : -0.1) + (G.pnavNoise || 0) + M.fx(G).pnav + (SG.SM ? SG.SM.mood(G) : 0), 0.35, 1.6);
E.equityOffer = (G, kind, t) => {
  const nav = E.nav(G);
  if (kind === 'ipo') {
    if (G.co.listed) return { err: 'Already listed' };
    if (G.ships.filter(s => s.own !== 'tcin').length < 5) return { err: 'An IPO needs at least five owned ships' };
    if (nav < 150 * MIL) return { err: 'An IPO needs equity (NAV) of at least $150m' };
    if (SG.SM && SG.SM.dd(G) > SG.SM.IPO_SHUT) return { err: `The IPO window is shut: the stock market is ${Math.round(SG.SM.dd(G) * 100)}% below its high of the past year and investors are not buying new issues` };
    return { kind, pnav: E.pnav(G) + 0.05, cost: 0.065, max: nav * 0.5, note: `Listing on a stock exchange; ongoing compliance cost $1.5m/yr${SG.SM ? `. The price reflects the stock market, ${Math.round(SG.SM.ret(G, 'mkt', 12) * 100)}% over the past year` : ''}` };
  }
  if (kind === 'pe') return SG.PE.offer(G, t); // terms and exit in pe.js
  if (kind === 'follow') { if (!G.co.listed) return { err: 'Only for listed companies' };
    const wait = 180 - (G.day - (G.co.issued ?? G.co.listDay ?? -999)); if (wait > 0) return { err: `The banks that placed your last shares agreed that no new ones follow for six months: from ${SG.fmtDate(G.day + wait)}` };
    return { kind, pnav: (SG.SM ? SG.SM.pnav(G) : E.pnav(G)) * 0.95, cost: 0.04, max: (E.marketCap ? E.marketCap(G) : nav) * 0.4, note: 'New shares at 5% below the market price' }; }
  if (kind === 'pref') {
    const out = G.prefs.reduce((a, p) => a + p.amt, 0), max = Math.floor((nav * 0.3 - out) / 1e5) * 1e5;
    if (G.prefs.some(p => p.late)) return { err: 'Investors wait until the overdue preferred equity has been redeemed' };
    if (max < 2 * MIL) return { err: out > 0 ? `Preferred equity is limited to 30% of net asset value, and $${(out / MIL).toFixed(0)}m is outstanding` : 'Investors want a net asset value of at least $7m' };
    return { kind, rate: 10 + Math.max(0, G.mk.cur.libor - 2) * 0.5, cost: 0.015, max, note: 'Preferred equity / mezzanine: fixed dividend, redeemable after 5 years' };
  }
};
E.raiseEquity = (G, o, amt) => {
  if (o.kind === 'pref') { G.prefs.push({ id: E.uid(G), amt, rate: o.rate, start: G.day, end: Math.round(G.day + 5 * YR), nextQ: G.day + 91 }); E.cash(G, 'pref', amt); E.book(G, 'fin', -amt * o.cost); E.news(G, 'Preferred equity placed', `$${(amt / MIL).toFixed(0)}m at a ${o.rate.toFixed(1)}% dividend.`, 'co'); return; }
  // a fund already invested sells its stake in the listing before new shares are issued
  if (o.kind === 'ipo' && G.co.peDeal && SG.PE) SG.PE.ipoExit(G, o.pnav);
  const navPS = Math.max(0.01, E.nav(G) / G.co.shares), price = navPS * o.pnav;
  const newSh = amt / price;
  G.co.shares += newSh; E.cash(G, 'equity', amt * (1 - o.cost));
  let pop = 0;
  G.co.issued = G.day;
  if (o.kind === 'ipo') { G.co.listed = true; G.co.listDay = G.day; pop = SG.SM ? SG.SM.pop(G) : 0; G.co.q = Math.log(o.pnav) + pop; }
  if (o.kind === 'pe') { SG.PE.start(G, o, amt, newSh); return; }
  E.news(G, o.kind === 'ipo' ? `${G.name} lists its shares` : o.kind === 'pe' ? 'Private equity investment' : 'Follow-on share offering', `$${(amt / MIL).toFixed(0)}m raised at ${(o.pnav * 100).toFixed(0)}% of NAV. Your stake falls to ${(100 * G.co.playerShares / G.co.shares).toFixed(1)}%.${o.kind === 'ipo' ? ` On the first day of trading the shares close ${Math.abs(Math.round(pop * 100))}% ${pop >= 0 ? 'above' : 'below'} the offer price.` : ''}`, 'co');
};
E.dividend = (G, amt) => {
  amt = Math.min(amt, G.co.cash, SG.TS ? SG.TS.payout(G).cap : Infinity); if (!(amt > 0)) return;
  E.cash(G, 'div', -amt); const mine = amt * G.co.playerShares / G.co.shares; G.co.playerCash += mine;
  E.news(G, 'Dividend paid', `$${(amt / MIL).toFixed(1)}m distributed; $${(mine / MIL).toFixed(1)}m to you.`, 'co');
};
// the exchange allows only so many shares to be bought back in 30 days: BB_MAX of the company
E.BB_MAX = 0.03;
const bbDone = G => { const b = G.co.bb; return b ? b[0] * Math.max(0, 1 - (G.day - b[1]) / 30) : 0; };
E.bbRoom = G => Math.max(0, E.BB_MAX - bbDone(G)) * G.co.shares * E.sharePrice(G) * 1.02;
E.buyback = (G, amt) => { amt = Math.min(amt, G.co.cash, E.bbRoom(G), SG.TS ? SG.TS.payout(G).cap : Infinity); if (!(amt > 0) || !G.co.listed) return; const price = E.sharePrice(G) * 1.02; /* buying pushes the price up */ const sh = Math.min(amt / price, G.co.shares - G.co.playerShares - 1); if (sh <= 0) return; G.co.bb = [bbDone(G) + sh / G.co.shares, G.day]; E.cash(G, 'equity', -sh * price); G.co.shares -= sh; E.news(G, 'Share buyback', `$${(sh * price / MIL).toFixed(1)}m of shares bought back at ${((SG.SM ? SG.SM.pnav(G) : E.pnav(G)) * 102).toFixed(0)}% of NAV.`, 'co'); };

// ---------- hedging (Ch.7 freight derivatives and risk management) ----------
E.ffaQuote = (G, cls, m1, m2) => M.forward(G, cls, m1, m2) * K;
// How much more of a hedge the company can trade: { max, why }. Freight is sold forward against ships whose earnings are open,
// fuel fixed for what they burn, interest swapped on floating-rate debt. Freight bought has no ship behind it: the
// clearing house keeps it to a small share of net asset value.
E.FFA_BUY = 0.05;
E.hedgeRoom = (G, h) => {
  const m0 = G.mk.cur.m + h.from, m1 = G.mk.cur.m + h.to, end = SG.dayOf(SG.Y0 + Math.floor(m1 / 12), m1 % 12, 28), nz = x => Math.max(0, x);
  const live = f => { let top = 0; for (let m = m0; m <= m1; m++) top = Math.max(top, G.hedges.reduce((a, x) => a + (x.kind === h.kind && f(x) && x.m0 <= m && x.m1 >= m ? x.qty : 0), 0)); return top; };
  const fixed = s => s.emp && ['tc', 'bb'].includes(s.emp.type) && s.emp.end >= end, ships = G.ships.filter(s => s.st !== 'sold' && s.st !== 'scrapping');
  if (h.kind === 'ffa' && h.side === 'sell') {
    const n = ships.filter(s => s.cls === h.cls && !fixed(s)).length + G.nbs.filter(b => b.cls === h.cls && b.deliv < end).length, has = live(x => x.cls === h.cls && x.side === 'sell');
    return { max: nz(n * 30 - has), why: n ? `Freight is sold forward against ships whose earnings are still open: ${n * 30} days a month in this class, of which ${has} are sold.` : `Selling freight forward needs ${SG.Rivals.an(h.cls)} whose earnings are still open.` };
  }
  if (h.kind === 'ffa') {
    const px = E.ffaQuote(G, h.cls, h.from, h.to), cur = G.mk.cur.m, has = G.hedges.reduce((a, x) => a + (x.kind === 'ffa' && x.side === 'buy' ? x.price * x.qty * nz(x.m1 - Math.max(cur, x.m0 - 1)) : 0), 0), cap = nz(E.nav(G)) * E.FFA_BUY;
    return { max: Math.floor(nz(cap - has) / (px * (h.to - h.from + 1))), why: `Freight bought forward is limited to ${E.FFA_BUY * 100}% of net asset value, $${(cap / MIL).toFixed(1)}m; $${(has / MIL).toFixed(1)}m is in use.` };
  }
  if (h.kind === 'bunker') {
    const t = Math.round(ships.reduce((a, s) => a + (s.emp && ['tc', 'bb', 'pool'].includes(s.emp.type) ? 0 : E.cls(s).cons * 20), 0) / 100) * 100, has = live(() => true);
    return { max: nz(t - has), why: t ? `Your ships that pay for their own fuel burn about ${t.toLocaleString('en-US')} t a month, of which ${Math.round(has).toLocaleString('en-US')} t are fixed.` : 'No ship of yours pays for her own fuel at the moment.' };
  }
  const fl = G.loans.reduce((a, l) => a + (l.coupon == null ? l.bal : 0), 0), has = live(() => true);
  return { max: nz(fl - has), why: `A swap covers floating-rate debt: you owe $${(fl / MIL).toFixed(1)}m of it, of which $${(has / MIL).toFixed(1)}m is swapped.` };
};
E.addHedge = (G, h) => {
  if (!(h.qty > 0)) return { err: 'Enter an amount above zero.' };
  const room = E.hedgeRoom(G, h); if (h.qty > room.max + 1) return { err: room.why };
  const cur = G.mk.cur.m; const H = Object.assign({ id: E.uid(G), d: G.day, mtm: 0 }, h);
  H.m0 = cur + h.from; H.m1 = cur + h.to;
  if (h.kind === 'ffa') H.price = E.ffaQuote(G, h.cls, h.from, h.to);
  if (h.kind === 'bunker') H.price = SG.Cargo.swap(G, h.from, h.to);
  if (h.kind === 'irs') H.price = E.swapRate(G, (h.to - h.from + 1) / 12);
  E.book(G, 'fin', -(h.kind === 'irs' ? h.qty * 0.0005 : h.kind === 'ffa' ? H.price * h.qty * (h.to - h.from + 1) * 0.0025 : 5 * K));
  G.hedges.push(H); E.hedgeMark(G);
  return H;
};
E.swapRate = (G, yrs) => { const l = G.mk.cur.libor, w = Math.exp(-yrs / 3); return l * w + 3.2 * (1 - w) + 0.15; };
E.hedgeMark = G => {
  const cur = G.mk.cur.m;
  for (const h of G.hedges) {
    const remM = Math.max(0, h.m1 - Math.max(cur, h.m0 - 1));
    if (!remM) { h.mtm = 0; continue; }
    const a = Math.max(0, h.m0 - cur), b = h.m1 - cur;
    if (h.kind === 'ffa') { const f = M.forward(G, h.cls, a, b) * K; h.mtm = (h.side === 'sell' ? h.price - f : f - h.price) * h.qty * remM; }
    if (h.kind === 'bunker') h.mtm = (SG.Cargo.swap(G, Math.max(1, a), Math.max(1, b)) - h.price) * h.qty * remM * (h.side === 'buy' ? 1 : -1);
    if (h.kind === 'irs') h.mtm = (E.swapRate(G, remM / 12) - h.price) / 100 * h.qty * remM / 12 * 0.92;
  }
};
E.hedgeSettle = (G, m) => {
  for (const h of G.hedges) {
    if (m < h.m0 || m > h.m1) continue;
    let v = 0;
    if (h.kind === 'ffa') { const avg = M.c(G, h.cls, 'spot', m) * K; v = (h.side === 'sell' ? h.price - avg : avg - h.price) * h.qty; }
    if (h.kind === 'bunker') { const avg = m < 240 ? M.g(G, 'hsfo', m) : M.g(G, 'vlsfo', m); v = (avg - h.price) * h.qty * (h.side === 'buy' ? 1 : -1); }
    if (h.kind === 'irs') v = (M.g(G, 'libor', m) - h.price) / 100 * h.qty / 12;
    E.book(G, 'hedge', v); h.realised = (h.realised || 0) + v;
  }
  G.hedges = G.hedges.filter(h => h.m1 > m);
};
E.closeHedge = (G, h) => { E.hedgeMark(G); E.book(G, 'hedge', h.mtm - Math.abs(h.mtm) * 0.01); G.hedges = G.hedges.filter(x => x !== h); };

// ---------- finance daily / monthly ----------
E.LATE_RATE = 9; // points over the base rate that suppliers and banks charge on unpaid bills
E.financeDay = G => {
  if (SG.RP) SG.RP.day(G);
  if (G.co.cash < 0) E.book(G, 'interest', G.co.cash * (G.mk.cur.libor + E.LATE_RATE) / 36500);
  for (const l of G.loans.slice()) {
    if (G.day >= l.nextQ) {
      const int = l.bal * E.loanRate(G, l) / 100 / 4, am = l.skipQ === l.nextQ ? 0 : Math.min(l.bal, l.amortQ);
      // funds are sold to pay; what cash cannot cover is a missed payment
      if (!E.ensureCash(G, int + am) && SG.RP) SG.RP.missed(G, l, int + am);
      E.book(G, 'interest', -int); E.slLoan(G, l, 'interest', -int);
      if (am > 0) { E.cash(G, 'debt', -am); E.slLoan(G, l, 'cf_debt_out', -am); l.bal -= am; }
      if (l.sweep && SG.TS) SG.TS.sweep(G, l, int + am);
      if (l.bal < 1) { E.news(G, `${l.lender}: loan repaid`, `The loan is repaid in full${l.end - G.day > 95 ? ', ahead of time' : ''}.`, 'co'); SG.CR.note(G, 'repaid', l.lender); G.loans = G.loans.filter(x => x !== l); continue; }
      l.nextQ += 91;
    }
    if (G.day >= l.end) {
      if (l.bal > 0) {
        if (E.ensureCash(G, l.bal)) { E.cash(G, 'debt', -l.bal); E.slLoan(G, l, 'cf_debt_out', -l.bal); E.news(G, `${l.lender}: ${l.kind === 'bond' ? 'bond redeemed' : 'balloon repaid'}`, `$${(l.bal / MIL).toFixed(1)}m repaid at maturity.`, 'co'); SG.CR.note(G, 'repaid', l.lender); l.bal = 0; }
        else if (!l.warned) { l.warned = true; SG.CR.note(G, 'matur', l.lender); l.end = G.day + 60; E.alert(G, `${l.lender}: maturity`, `$${(l.bal / MIL).toFixed(1)}m falls due and cash is short. Refinance (Finance tab, Debt and financing) or sell assets within 60 days.`, null, true); continue; }
        else { G.over = { reason: `Payment default: the ${l.kind} from ${l.lender} could not be repaid at maturity.` }; return; }
      }
      G.loans = G.loans.filter(x => x !== l);
    }
  }
  for (const p of G.prefs.slice()) {
    if (G.day >= p.nextQ) { E.book(G, 'prefdiv', -p.amt * p.rate / 100 / 4); p.nextQ += 91; }
    if (G.day >= p.end) { if (E.ensureCash(G, p.amt)) { E.cash(G, 'pref', -p.amt); G.prefs = G.prefs.filter(x => x !== p); E.news(G, 'Preferred equity redeemed', `$${(p.amt / MIL).toFixed(0)}m repaid.`, 'co'); } else { p.late = true; p.rate += 4; p.end += 180; E.alert(G, 'Preferred equity not redeemed', 'The dividend rate steps up by 4 points, and shareholders receive nothing until it is redeemed.', null, false); } }
  }
  if (SG.PE) SG.PE.day(G);
  if (G.day % 7 === 0) { G.pnavNoise = clamp((G.pnavNoise || 0) * 0.9 + 0.03 * rn(G), -0.25, 0.25); E.hedgeMark(G); }
};
E.financeMonth = G => {
  E.hedgeSettle(G, G.mk.cur.m - 1);
  if (G.co.listed) E.book(G, 'ga', -1.5 * MIL * E.idx(G) / 12);
  // Value maintenance clauses (Ch.7 loan covenants)
  for (const l of G.loans) {
    if (!l.vmc || !l.ships.length) continue;
    const coll = l.ships.reduce((a, id) => { const s = E.ship(G, id); return a + (s ? E.value(G, s) : 0); }, 0);
    const ratio = coll / Math.max(1, l.bal);
    if (ratio < l.vmc && !G.decisions.some(d => d.type === 'covenant' && d.p.loan === l.id) && !(l.waiverTill > G.day)) {
      const cure = l.bal - coll / l.vmc;
      E.decide(G, null, 'covenant', { loan: l.id, lender: l.lender, ratio, req: l.vmc, cure });
    }
  }
  if (SG.TS) SG.TS.month(G);
  // Bond covenants
  const bonds = G.loans.filter(l => l.kind === 'bond');
  if (bonds.length) {
    const eqR = E.nav(G) / Math.max(1, E.fleetValue(G) + G.co.cash), liq = G.co.cash + (SG.Inv ? SG.Inv.liquid(G) : 0) >= Math.max(20 * MIL, 0.05 * E.debt(G));
    if (eqR < 0.3 || !liq) { G.bondBreach = (G.bondBreach || 0) + 1; if (G.bondBreach === 1) E.alert(G, 'Bond covenant breach', `${eqR < 0.3 ? 'Equity ratio ' + Math.round(eqR * 100) + '% < 30%' : 'Minimum liquidity not met'}. Cure by next month or bondholders can accelerate.`, null, true);
      if (G.bondBreach >= 3) { for (const b of bonds) b.end = G.day; if (G.bondBreach === 3) SG.CR.note(G, 'accel'); E.alert(G, 'Bonds accelerated', 'Bondholders demand immediate repayment.', null, true); } }
    else G.bondBreach = 0;
  }
};
E.covenantResolve = (G, p, opt) => {
  const l = G.loans.find(x => x.id === p.loan); if (!l) return;
  if (opt === 'prepay') { const a = E.prepay(G, l, p.cure, false); if (a < p.cure * 0.99) E.alert(G, 'Covenant cure incomplete', 'Not enough cash to restore the ratio.', null, false); }
  else if (opt === 'waiver') { if (r(G) < SG.CR.waiverP(G)) { SG.CR.note(G, 'waiver', l.lender); E.book(G, 'fin', -l.bal * 0.005); E.slLoan(G, l, 'fin', -l.bal * 0.005); l.margin += 0.5; if (l.coupon != null) l.coupon += 0.5; l.waiverTill = G.day + 365; E.news(G, `${l.lender} grants a waiver`, 'Covenant waived for 12 months; margin increased by 0.5%.', 'co'); } else { E.alert(G, `${l.lender} refuses a waiver`, 'The bank will enforce: cure or sell collateral.', null, true); E.forceSale(G, l); } }
  else E.forceSale(G, l);
};
E.forceSale = (G, l) => {
  const ships = l.ships.map(id => E.ship(G, id)).filter(Boolean).sort((a, b) => E.value(G, a) - E.value(G, b));
  const s = ships[0]; if (!s) return;
  const price = E.value(G, s) * 0.85; SG.CR.note(G, 'forced', l.lender);
  E.cash(G, 'sales', price); E.pl(G, 'gain', price - s.bv); E.sl(G, s, 'cf_sales', price); E.sl(G, s, 'gain', price - s.bv);
  const pay = Math.min(l.bal, price); E.cash(G, 'debt', -pay); E.sl(G, s, 'cf_debt_out', -pay); l.bal -= pay; l.ships = l.ships.filter(id => id !== s.id);
  if (l.bal < 1000) G.loans = G.loans.filter(x => x !== l);
  E.retire(G, s); G.ships = G.ships.filter(x => x !== s); G.co.rep = clamp(G.co.rep - 5, 0, 100);
  E.news(G, `${l.lender} forces the sale of ${s.name}`, `Distressed sale at $${(price / MIL).toFixed(1)}m (15% below market). Reputation with banks suffers.`, 'bad');
};
E.unpaidResolve = (G, s, p, opt) => {
  if (!s || !s.emp) return;
  if (opt === 'withdraw') { SG.BR.shift(G, p.ch, -15, 'Ship withdrawn for unpaid hire', s); E.news(G, `${s.name} withdrawn from ${p.ch}`, 'Notice of withdrawal served; the ship is free to trade.', 'co', s.id); s.emp.end = G.day; E.redeliver(G, s); }
  else { if (r(G) < 0.55) { s.emp.def = false; SG.BR.shift(G, p.ch, 5, 'Patience with a late payment', s); E.book(G, 'hire', s.emp.rate * 7.5); E.sl(G, s, 'hire', s.emp.rate * 7.5); E.news(G, `${p.ch} pays`, 'Outstanding hire received.', 'co', s.id); } else { E.alert(G, `${p.ch} defaults`, 'Charterers are insolvent; the charter is terminated.', s.id, true); s.emp.end = G.day; E.redeliver(G, s); } }
};

// ---------- company policies (Ch.1, 2, 4, 5, 6, 8, 9, 10) ----------
E.setDept = (G, k, n) => { const cur = G.co.depts[k], d = SG.DEPTS[k], idx = E.idx(G) * E.hqCost(G); n = Math.max(0, Math.round(n)); if (n > cur) E.book(G, 'ga', -(n - cur) * d.salary * K * 0.2 * idx); else if (n < cur) E.book(G, 'ga', -(cur - n) * d.salary * K * 0.5 * idx); G.co.depts[k] = n; };
E.reflag = (G, s, flag) => { if (s.flag === flag) return; E.book(G, 'ga', -60 * K * E.idx(G)); s.flag = flag; E.news(G, `${s.name} reflagged`, `Now registered in ${SG.FLAG[flag].name}.`, 'co', s.id); };
E.setSoc = (G, s, soc) => { if (s.soc === soc) return; E.book(G, 'ga', -(soc === 'iacs' ? 150 : 40) * K * E.idx(G)); s.soc = soc; if (soc === 'iacs' && s.cond < 60) s.classSusp = true; };
E.setMgmt = (G, s, m) => { if (s.mgmt === m) return; E.book(G, 'ga', -40 * K * E.idx(G)); s.mgmt = m; };
E.startTmsa = G => { if (G.co.tmsa >= 4 || G.co.tmsaUntil) return 'Programme already running or complete'; if (E.cov(G, 'hsqe') < 0.95) return 'HSQE department is understaffed'; const c = 250 * K * G.co.tmsa * E.idx(G); E.book(G, 'ga', -c); G.co.tmsaUntil = G.day + 300; return null; };
E.applyAll = (G, field, val) => { for (const s of G.ships) if (s.own !== 'tcin') { if (field === 'flag') E.reflag(G, s, val); else if (field === 'mgmt') E.setMgmt(G, s, val); else if (field === 'soc') E.setSoc(G, s, val); else s[field] = val; } };

// ---------- quick-start fleet ----------
E.STARTER = { dry: 'KMAX', crude: 'AFRA', product: 'MR', chem: 'CH38', lpg: 'VLGC', lng: 'LNG160', box: 'PMAX' };
// Starter fleet sized to the founders' capital: the youngest pair whose equity share (after a bank loan
// of ~90% of the market loan-to-value) stays within 60% of capital, else one ship, else nothing.
E.starterPlan = (G, seg, capital = G.co.capital) => {
  const cls = E.starterCls(G, seg), ltv = G.mk.cur.maxLtv * 0.9;
  const cost = ages => ages.reduce((a, age) => a + M.value(G, cls, age, 82, { eco: E.year(G) - age >= 2013 }) * MIL, 0);
  for (const ages of [[6, 11], [9, 14], [12, 17], [8], [14]]) { const c = cost(ages); if (c * (1 - ltv) <= 0.6 * capital) return { cls, ages, cost: c }; }
  return null;
};
E.starterCost = (G, seg) => { const p = E.starterPlan(G, seg); return p ? p.cost : 0; };
E.starterCls = (G, seg) => { let cls = E.STARTER[seg]; if (cls === 'LNG160' && E.year(G) < 2012) cls = 'LNG145'; return cls; };
E.starter = (G, seg) => {
  const plan = E.starterPlan(G, seg); if (!plan) return false;
  const cls = plan.cls, c = SG.CLASS[cls], ids = [];
  const lanes = E.lanes(G, cls); const ports = lanes.length ? lanes.map(l => l[1]) : SG.BOX_HUBS;
  for (const age of plan.ages) {
    const v = M.value(G, cls, age, 82, { eco: E.year(G) - age >= 2013 }) * MIL;
    const built = Math.round(G.day - age * YR);
    const s = E.makeShip(G, { cls, built, cond: 84 - age * 0.6, eco: E.year(G) - age >= 2013, bwts: E.year(G) - age >= 2017, port: SG.pick(G, ports), cost: v, bv: v, lastDock: built + Math.floor(age / 5) * 5 * YR, yard: age > 8 ? 'JP' : 'KR' });
    E.cash(G, 'ships', -v); E.sl(G, s, 'cf_ships', -v); G.ships.push(s); ids.push(s.id);
  }
  void c;
  const off = E.loanOffer(G, 'bank', ids);
  if (!off.err) E.takeLoan(G, off, off.amt * 0.9);
  E.refreshMarkets(G, true);
  for (const id of ids) E.open(G, E.ship(G, id));
  return true;
};
})();
