// Competitors: about two hundred simulated shipping companies that own fleets, earn money, order, trade, merge and fail,
// and that bid against the player for cargoes, charters, second-hand ships and yard slots.
// Freight markets stay top-down: the companies share out the fleet and orderbook of the simulated market, they do not
// move its rates. All their dice come from their own stream (G.rv.rng), so the market cycle of a seed is unchanged.
(function () {
const SG = window.SG, E = SG.E, M = SG.Market, clamp = SG.clamp;
const R = SG.Rivals = {};
const K = 1000, MIL = 1e6, DAYS = 30.4;
const BY = Object.fromEntries(SG.RIVALS.map(d => [d.id, d]));
const sumF = f => { let n = 0; for (const y in f) n += f[y]; return n; };
const r2 = v => Math.round(v * 100) / 100;

// ---------- lookups ----------
R.get = G => { if (!G.rv) R.init(G); else if ((G.rv.v || 1) < 2) widen(G); return G.rv; };
// saves from before the list grew to about 200 companies take in the newer ones that already exist in their year
const widen = G => {
  const rv = G.rv, y = SG.yearOf(G.day); rv.v = 2;
  for (const d of SG.RIVALS.slice(114)) if (d.fy <= y && !rv.cos.some(c => c.id === d.id) && !rv.gone.some(g => g.id === d.id)) rv.cos.push(mkCo(G, d));
  R.rev++;
};
R.def = (G, id) => BY[id] || (G.rv.en || {})[id];
R.co = (G, id) => R.get(G).cos.find(c => c.id === id);
R.name = (G, id) => { const d = R.def(G, id); return d ? d.n : null; };
R.byName = (G, n) => R.get(G).cos.find(c => R.def(G, c.id).n === n);
R.gone = (G, n) => !!G.rv && G.rv.gone.some(g => g.n === n);
// "an Aframax", "a VLCC"
R.an = cls => (/^([AU]|LNG|LR|M[RG])/.test(SG.CLASS[cls].name) ? 'an ' : 'a ') + SG.CLASS[cls].name;
// segment names inside a sentence
R.segWord = s => ({ dry: 'dry bulk', crude: 'crude tanker', product: 'product tanker', chem: 'chemical tanker', lpg: 'LPG', lng: 'LNG', box: 'container' })[s];
R.segName = s => /^L[PN]G/.test(SG.SEGMENTS[s].name) ? SG.SEGMENTS[s].name : SG.SEGMENTS[s].name.toLowerCase();
const strat = (G, co) => SG.STRATS[R.def(G, co.id).st];
const seg = cls => SG.CLASS[cls].seg;

// ---------- world fleet ----------
const tab = (cls, y) => { const p = SG.WORLD[cls]; if (y <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (y <= p[i][0]) { const [a, b] = [p[i - 1], p[i]]; return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]); } return p[p.length - 1][1]; };
// ships in the world by class: the table while history replays, then the simulated fleet index
R.world = (G, cls, m = G.mk.cur.m) => {
  const y = SG.Y0 + m / 12, s0 = G.mk.simStart, c = SG.CLASS[cls];
  if (m < s0 || c.nbTo) return tab(cls, y);
  const f = G.mk.sim.cls[cls].fleet, S = k => f.length ? f[clamp(k - s0, 0, f.length - 1)] : 1;
  // designs that came in during the period follow their introduction curve first
  if (c.nbFrom || cls === 'NPMX') return tab(cls, y) * (y > 2025 ? S(m) / S(Math.max(s0, (2025 - SG.Y0) * 12)) : 1);
  return tab(cls, SG.Y0 + s0 / 12) * S(m);
};
const scale = (G, cls) => R.world(G, cls) / tab(cls, 2025);

// ---------- monthly tables (not saved) ----------
const cache = new WeakMap();
const tables = G => {
  const m = G.mk.cur.m; let t = cache.get(G);
  if (t && t.m === m) return t;
  const y = SG.yearOf(G.day), val = {};
  for (const c of SG.CLASSES) { const a = val[c.id] = []; for (let k = 0; k <= 36; k++) a.push(M.value(G, c.id, k + 0.4, clamp(91 - 1.2 * k, 45, 91), { eco: y - k >= 2013 })); }
  t = { m, y, val, cand: {}, world: {} };
  cache.set(G, t); return t;
};
const val = (t, cls, built) => t.val[cls][clamp(t.y - built, 0, 36)];
const fleetVal = (t, co) => { let v = 0; for (const c in co.f) for (const y in co.f[c]) v += co.f[c][y] * val(t, c, +y); return v; };
const nbVal = (G, co) => co.ob.reduce((a, o) => a + o.n * o.p * 0.1 + o.n * (G.mk.cur[o.c].nb - o.p) * 0.9, 0);
const tight = (G, cls, k = 'spot') => G.mk.cur[cls][k] / G.mk.cur[cls].lr;

// ---------- creation ----------
const sr = (rv, x) => Math.floor(x + SG.rand(rv)); // rounds up or down at random so that the average is right
R.rev = 0; // counts every change in any fleet, so that js/traffic.js knows when to look
const addShip = (co, cls, built, n = 1) => { R.rev++; const f = co.f[cls] || (co.f[cls] = {}); f[built] = (f[built] || 0) + n; };
const takeShip = (co, cls, built) => { const f = co.f[cls]; if (!f || !f[built]) return false; R.rev++; if (--f[built] === 0) delete f[built]; if (!Object.keys(f).length) delete co.f[cls]; return true; };
// years in which a class could be built
const yearsOf = (c, y) => [c.nbFrom ? c.nbFrom + 1 : c.id === 'NPMX' ? 1998 : 0, c.nbTo ? Math.min(y, c.nbTo + 2) : y];
const mkCo = (G, def, amb) => {
  const rv = G.rv, t = tables(G), S = SG.STRATS[def.st], y = t.y, m = t.m;
  const co = { id: def.id, f: {}, ci: {}, ob: [], cash: 0, debt: 0, rep: Math.round(clamp(S.rep + 6 * SG.randn(rv), 25, 92)), amb: r2(amb ?? clamp(1 + 0.16 * SG.randn(rv), 0.6, 1.5)), tr: {}, q: [], h: [], ev: [], x: 0 };
  for (const cls in def.p) {
    const c = SG.CLASS[cls], [own, cin] = def.p[cls], w = scale(G, cls), [y0, y1] = yearsOf(c, y), n = sr(rv, own * w * co.amb);
    for (let i = 0; i < n; i++) {
      let a = 0, k = 0; do { a = Math.abs(S.age + 5.5 * SG.randn(rv)); k++; } while ((a > c.life - 1 || y - a < y0 || y - a > y1 + 0.99) && k < 25);
      addShip(co, cls, clamp(Math.floor(y - a), y0 || y - c.life, Math.max(y0, y1)));
    }
    const k = sr(rv, cin * w * co.amb); if (k > 0) co.ci[cls] = k;
    // the charter book opens at the average of recent years
    const lag = S.lag, av = (L, key) => { let s = 0, q = 0; for (let i = 1; i <= L; i += 3) { s += M.c(G, cls, key, m - i); q++; } return s / q; };
    co.tr[cls] = [r2(av(lag, 'tc1')), r2(av(12, 'tc1'))];
  }
  const fv = fleetVal(t, co), units = R.owned(co) + Object.values(co.ci).reduce((a, b) => a + b, 0);
  for (let i = 12; i >= 1; i--) co.q.push(earn(G, co, t, m - i, fv, true));
  co.debt = r2(fv * S.ltv * clamp(0.95 + 0.12 * SG.randn(rv), 0.6, 1.25));
  co.cash = r2(fv * (0.07 + 0.05 * SG.rand(rv)) + units * 0.3 + rev12(co) * 0.02);
  // orders already at the yards
  for (const cls in def.p) if (!E.nbAvail(G, cls)) {
    let n = sr(rv, M.obRatio(G, seg(cls), m) * count(co, cls) * S.ord * 0.9);
    while (n > 0) { const k = Math.min(n, 1 + Math.floor(SG.rand(rv) * 5)); co.ob.push({ c: cls, n: k, m: m + 2 + Math.floor(30 * SG.rand(rv)), p: r2(G.mk.cur[cls].nb * (0.94 + 0.12 * SG.rand(rv))), y: yardFor(G, def, cls) }); n -= k; }
  }
  return co;
};
const count = (co, cls) => co.f[cls] ? sumF(co.f[cls]) : 0;
const onOrder = (co, cls) => co.ob.reduce((a, o) => a + (o.c === cls ? o.n : 0), 0);
R.owned = co => { let n = 0; for (const c in co.f) n += sumF(co.f[c]); return n; };
const rev12 = co => co.q.reduce((a, q) => a + q[0], 0);
const yardFor = (G, def, cls) => { const s = seg(cls), w = s === 'lng' ? { KR: 0.7, CN: 0.27, JP: 0.03 } : s === 'dry' ? { CN: 0.62, JP: 0.32, KR: 0.06 } : { CN: 0.5, KR: 0.4, JP: 0.1 }; if (/Japan/.test(def.hq)) w.JP += 1; if (/Korea/.test(def.hq)) w.KR += 0.8; if (/China/.test(def.hq)) w.CN += 1.5; return SG.wpick(G.rv, Object.keys(w), k => w[k]); };

R.init = G => {
  const y = SG.yearOf(G.day);
  G.rv = { v: 2, rng: (Math.imul((G.rng | 0) ^ 0x2f6e2b1, 2654435761) ^ 0x5bd1e995) >>> 0, m: G.mk.cur.m, y0: y, cos: [], gone: [], en: {}, ne: 0, nn: 0, log: { fx: [], sp: [], nb: [] }, yq: [] };
  for (const d of SG.RIVALS) if (d.fy <= y) G.rv.cos.push(mkCo(G, d));
};

// ---------- earnings of one month, $m: [revenue, EBITDA, net result] ----------
const earn = (G, co, t, m, fv, past) => {
  const S = strat(G, co), idx = M.g(G, 'opexIdx', m), fuel = G.mk.cur.comp, perf = 0.99 + (co.rep - 60) * 0.0012, U = 0.96;
  let rev = 0, eb = 0, dd = 0, teu = 0, ratio = 0;
  const liner = S === SG.STRATS.liner;
  for (const cls of new Set([...Object.keys(co.f), ...Object.keys(co.ci)])) {
    const c = SG.CLASS[cls], n = count(co, cls), k = co.ci[cls] || 0, spot = M.c(G, cls, 'spot', m), tc1 = M.c(G, cls, 'tc1', m);
    const tr = co.tr[cls] || (co.tr[cls] = [tc1, tc1]);
    if (!past) { tr[0] = r2(tr[0] + (tc1 - tr[0]) / S.lag); tr[1] = r2(tr[1] + (tc1 - tr[1]) / 10); }
    let age = 0; for (const y in co.f[cls] || {}) age += (t.y - y) * co.f[cls][y]; age = n ? age / n : 0;
    const opex = c.run * idx * (1 + 0.012 * age) / K;
    dd += n * c.dd * (0.55 + 0.07 * age) * 0.7 * idx / 60;
    if (liner) { teu += (n + k) * c.cap; ratio += (n + k) * c.cap * spot / M.lr(G, cls, m); continue; }
    const vc = c.basis === 'tc' ? 0 : (c.cons * 0.72 * fuel + c.port * 0.05) / K, cov = c.basis === 'tc' ? 0.92 : S.cov; // voyage costs earned back in the freight
    // ships that cannot earn most of their running costs are laid up, which caps the loss
    const day = Math.max((1 - cov) * spot * perf + cov * tr[0], 0.6 * opex / U);
    rev += (n * (day + (1 - cov) * vc) + k * (spot * perf + vc)) * DAYS * U / K;
    eb += (n * (U * day - opex) + k * (0.7 * 1.0 + 0.3 * (U * 1.04 * spot * perf - tr[1]))) * DAYS / K;
    eb -= (n + 0.25 * k) * 0.45 * idx * DAYS / K;
  }
  if (liner && teu) {
    // liner revenue per slot and margin follow the box market with a lag (contract freight)
    ratio /= teu; if (!past || !co.tr.L) co.tr.L = r2((co.tr.L || ratio) + (ratio - (co.tr.L || ratio)) / 5);
    const x = Math.max(0.2, past ? ratio : co.tr.L);
    rev = teu * 0.0063 / 12 * idx * Math.sqrt(x);
    eb = rev * clamp(0.05 + 0.25 * Math.log(x), -0.035, 0.45) + fv * 0.055 / 12 + dd;
  }
  const dep = fv * (liner ? 0.055 : 0.042) / 12, int = co.debt * (G.mk.cur.libor + G.mk.cur.margin) / 1200;
  return [r2(rev), r2(eb), r2(eb - dd - dep - int)];
};

// ---------- what happened ----------
const ev = (G, co, text, d) => { co.ev.unshift([d ?? G.day, text]); if (co.ev.length > 8) co.ev.length = 8; };
const log = (G, k, e) => { const a = G.rv.log[k]; a.unshift(e); if (a.length > 60) a.length = 60; };
const mny = v => v >= 1000 ? '$' + (v / 1000).toFixed(1) + 'bn' : '$' + (v < 100 ? v.toFixed(1) : Math.round(v)) + 'm';
R.mny = mny;
const news = (G, t, x) => E.news(G, t, x, 'riv');
const back = G => G.day - Math.floor(SG.rand(G.rv) * 27);

// moves a ship between companies (null = an owner outside the list) at price $m
const deal = (G, t, cls, built, buyer, seller, price, d) => {
  if (seller) {
    const fv = Math.max(price, fleetVal(t, seller));
    if (!takeShip(seller, cls, built)) return false;
    const pay = Math.min(seller.debt, seller.debt * price / fv); seller.debt = r2(seller.debt - pay); seller.cash = r2(seller.cash + price * 0.99 - pay);
  }
  if (buyer) { const loan = price * Math.min(0.6, strat(G, buyer).ltv); buyer.debt = r2(buyer.debt + loan); buyer.cash = r2(buyer.cash - price + loan); addShip(buyer, cls, built); }
  log(G, 'sp', { d, c: cls, y: built, b: buyer ? buyer.id : null, s: seller ? seller.id : null, p: r2(price) });
  return true;
};

// ---------- one month ----------
R.month = G => {
  const rv = G.rv, t = tables(G), m = t.m, cur = G.mk.cur;
  rv.m = m;
  for (const co of rv.cos.slice()) {
    const S = strat(G, co), def = R.def(G, co.id), fv = fleetVal(t, co);
    // results
    const q = earn(G, co, t, m - 1, fv, false); co.q.push(q); if (co.q.length > 12) co.q.shift();
    const am = co.cash < 0.03 * fv ? 0 : co.debt / 170; // banks suspend repayments for a company short of cash
    co.debt = r2(co.debt - am);
    co.cash = r2(co.cash + q[2] + fv * (S === SG.STRATS.liner ? 0.055 : 0.042) / 12 - am);
    co.amb = clamp(co.amb + (1 - co.amb) * (co.amb < 0.75 ? 0.02 : 0.006) + 0.028 * co.amb * SG.randn(rv), 0.12, 2.2); co.amb = Math.round(co.amb * 1000) / 1000;
    co.rep = Math.round(clamp(co.rep + (S.rep - co.rep) * 0.01 + 0.5 * SG.randn(rv) - (co.x > 1 ? 0.6 : 0), 20, 95) * 10) / 10;
    deliveries(G, co, t);
    recycle(G, co, t);
    trade(G, co, t, S, def);
    order(G, co, t, S, def);
    charterIn(G, co, def);
    money(G, co, t, S, def);
    if (m % 12 === 0) { const st = R.sum(G, co); co.h.push([t.y, st.n, Math.round(st.nav), Math.round(st.rev)]); if (co.h.length > 45) co.h.shift(); }
  }
  for (const co of rv.cos.slice()) if (co.x >= 6) { if (!restructure(G, co, t)) R.fail(G, co, 'insolvent'); }
  merge(G, t); founders(G, t);
  rv.yq = rv.yq.filter(e => e[0] > G.day - 130);
  t.cand = {};
  void cur;
};

const deliveries = (G, co, t) => {
  for (const o of co.ob) if (t.m >= o.m) {
    const k = Math.max(1, Math.ceil(o.n / 5)), due = k * o.p * 0.9, loan = Math.min(due, k * G.mk.cur[o.c].nb * 0.65);
    o.n -= k; co.debt = r2(co.debt + loan); co.cash = r2(co.cash - due + loan); addShip(co, o.c, t.y, k);
    if (SG.Traffic) for (let i = 0; i < k; i++) SG.Traffic.hint(G, { co: co.id, c: o.c, y: t.y, yd: o.y, port: { CN: 'SHA', KR: 'ULS', JP: 'TYO' }[o.y] });
  }
  co.ob = co.ob.filter(o => o.n > 0);
};
const recycle = (G, co, t) => {
  for (const cls of Object.keys(co.f)) {
    const c = SG.CLASS[cls], weak = clamp(1 / Math.max(0.1, tight(G, cls, 'tc1')), 0.3, 2.5);
    for (const y of Object.keys(co.f[cls])) {
      const a = t.y - y; if (a < c.life * 0.7) continue;
      const h = a >= c.life + 6 ? 0.5 : Math.pow((a - c.life * 0.68) / (c.life * 0.32), 2.5) * 0.5 * weak / 12;
      let k = Math.min(co.f[cls][y], sr(G.rv, co.f[cls][y] * h));
      while (k-- > 0) { const p = c.ldt * G.mk.cur.scrap / MIL; takeShip(co, cls, +y); co.cash = r2(co.cash + p); if (SG.rand(G.rv) < 0.25) ev(G, co, `Sold ${[8, 11, 18].includes(a) ? 'an' : 'a'} ${a}-year-old ${c.name} for recycling`, back(G)); if (!co.f[cls]) break; }
      if (!co.f[cls]) break;
    }
  }
};
// second-hand purchases and sales
const pickAge = (G, co, S, cls, t) => { const c = SG.CLASS[cls], [y0, y1] = yearsOf(c, t.y); const a = clamp(Math.abs((S.age - 1) + 4 * SG.randn(G.rv)), 0, c.life - 4); return clamp(Math.floor(t.y - a), y0 || 1970, Math.max(y0, y1)); };
const someOwner = (G, cls, not, want) => { const a = cands(G, cls, 'own').filter(x => x[0] !== not && !x[0].dead && want(x[0])); return a.length ? SG.wpick(G.rv, a, x => x[1])[0] : null; };
const trade = (G, co, t, S, def) => {
  for (const cls of new Set([...Object.keys(def.p), ...Object.keys(co.f)])) {
    const prof = def.p[cls] ? def.p[cls][0] : 0, want = prof * scale(G, cls) * co.amb, n = count(co, cls), ob = onOrder(co, cls);
    if (!prof && !n) continue;
    const gap = (want - n - 0.6 * ob) / Math.max(2, want), x = tight(G, cls, 'tc1'), cyc = Math.exp(S.cyc * 0.7 * Math.log(clamp(x, 0.3, 4)));
    // buy
    if (want >= 1 && (co.cash > 0 || gap > 0.3)) {
      let k = sr(G.rv, Math.max(n, want * 0.3) * 0.0035 * S.sp * cyc * (1 + 12 * Math.max(0, gap)) * (gap < -0.1 ? 0.2 : 1));
      while (k-- > 0) {
        let y = pickAge(G, co, S, cls, t); const seller = someOwner(G, cls, co, o => o.f[cls] && (o.f[cls][y] || o.f[cls][y - 1] || o.f[cls][y + 1]));
        if (seller) y = [y, y - 1, y + 1].find(v => seller.f[cls][v]);
        const p = val(t, cls, y) * (0.97 + 0.06 * SG.rand(G.rv));
        if (co.cash < p * 0.45 + 0.01 * co.debt) break;
        const d = back(G); if (!deal(G, t, cls, y, co, seller, p, d)) break;
        if (p > 40 || SG.rand(G.rv) < 0.3) ev(G, co, `Bought ${R.an(cls)} built ${y}${seller ? ' from ' + R.name(G, seller.id) : ''} for ${mny(p)}`, d);
      }
    }
    // sell
    if (n) {
      let k = Math.min(n, sr(G.rv, n * 0.0035 * S.sp / Math.max(0.3, cyc) * (1 + 6 * Math.max(0, -gap)) * (gap > 0.15 ? 0.2 : 1)));
      while (k-- > 0 && co.f[cls]) { const y = +SG.wpick(G.rv, Object.keys(co.f[cls]), q => co.f[cls][q] * (0.5 + (t.y - q) / 12)), p = val(t, cls, y) * (0.95 + 0.05 * SG.rand(G.rv)), d = back(G); deal(G, t, cls, y, null, co, p, d); if (p > 40 || SG.rand(G.rv) < 0.3) ev(G, co, `Sold ${R.an(cls)} built ${y} for ${mny(p)}`, d); }
    }
  }
};
// newbuilding orders: each company carries its share of the market's orderbook, tilted by strategy and need
const order = (G, co, t, S, def) => {
  if (!S.ord) return;
  for (const cls in def.p) {
    if (E.nbAvail(G, cls) || SG.rand(G.rv) > 0.11) continue;
    const want = def.p[cls][0] * scale(G, cls) * co.amb, n = count(co, cls), ob = onOrder(co, cls); if (want < 1) continue;
    const old = seg(cls) === 'lng' ? count(co, 'LNG145') + count(co, 'LNG160') * (cls === 'LNG160' ? 0 : 1) : 0; // the segment's orderbook is all in the current design
    const gap = (want - n) / want, x = clamp(tight(G, cls, 'tc1'), 0.3, 4);
    const target = M.obRatio(G, seg(cls), t.m) * Math.max(n + old, want * 0.4) * S.ord * clamp(1 + (gap > 0 ? 5 : 2) * gap, 0.15, 4) * Math.exp(S.cyc * 0.4 * Math.log(x));
    let k = Math.min(Math.max(S === SG.STRATS.liner ? 20 : 10, Math.round(n * 0.06)), Math.round((target - ob) * (0.7 + 0.6 * SG.rand(G.rv))));
    if (k < 1) continue;
    const y = yardFor(G, def, cls), p = G.mk.cur[cls].nb * SG.YARDS[y].price, fv = fleetVal(t, co), due = co.ob.reduce((a, o) => a + o.n * o.p * 0.9, 0);
    while (k > 0 && (co.cash - k * p * 0.1 < 0.02 * fv || (co.debt + (due + k * p * 0.9) * 0.65 - co.cash * 0.5) / (fv + due + k * p) > Math.min(0.8, S.ltv + 0.22))) k = Math.floor(k / 2);
    if (k < 1) continue;
    const lead = M.P.lead0 + M.P.leadK * clamp(E.globalOb(G) - 0.1, 0, 0.6) + SG.YARDS[y].lead + SG.DYN[seg(cls)].lead + R.yardLag(G, y), d = back(G);
    co.cash = r2(co.cash - k * p * 0.1); co.ob.push({ c: cls, n: k, m: t.m + Math.round(lead + 4 * SG.rand(G.rv)), p: r2(p), y });
    G.rv.yq.push([d, y, k]);
    log(G, 'nb', { d, co: co.id, c: cls, n: k, y, p: r2(p), m: co.ob[co.ob.length - 1].m });
    const tx = `${k === 1 ? 'one ' + SG.CLASS[cls].name : k + ' × ' + SG.CLASS[cls].name} at a yard in ${SG.YARDS[y].name} for ${mny(p * k)}`;
    ev(G, co, 'Ordered ' + tx, d);
    if (p * k > 700 && SG.rand(G.rv) < 0.5) news(G, `${def.n} places a large order`, `${tx[0].toUpperCase() + tx.slice(1)}, first delivery ${SG.fmtMonth(co.ob[co.ob.length - 1].m)}.`);
  }
};
const charterIn = (G, co, def) => {
  // single charters run out; regular users of chartered ships hold a level that follows the market
  for (const cls in co.ci) if (!def.p[cls] || !def.p[cls][1]) { const n = Math.max(0, co.ci[cls] - sr(G.rv, co.ci[cls] * 0.07)); if (n) co.ci[cls] = n; else delete co.ci[cls]; }
  for (const cls in def.p) { const [, c] = def.p[cls]; if (!c) continue; const want = c * scale(G, cls) * co.amb * clamp(Math.pow(tight(G, cls), 0.3), 0.7, 1.3), k = co.ci[cls] || 0, n = Math.max(0, k + sr(G.rv, (want - k) * 0.1)); if (n) co.ci[cls] = n; else delete co.ci[cls]; }
};
// liquidity, dividends and distress
const money = (G, co, t, S, def) => {
  const fv = fleetVal(t, co), assets = fv + Math.max(0, nbVal(G, co)) + Math.max(0, co.cash), need = 0.02 * assets + 0.05 * rev12(co) / 12, aim = 0.08 * assets + rev12(co) * 0.03;
  if (co.cash < need) { const draw = clamp(0.74 * fv - co.debt, 0, aim - co.cash); co.cash = r2(co.cash + draw); co.debt = r2(co.debt + draw); }
  if (co.cash < 0 && co.ob.length) { const o = co.ob.pop(); ev(G, co, `Cancelled ${o.n} newbuilding${o.n > 1 ? 's' : ''} (${SG.CLASS[o.c].name})`); }
  if (co.cash < 0 && fv) {
    // forced sales at a discount, oldest ships last
    let k = Math.max(1, Math.round(R.owned(co) * 0.06)), sold = 0;
    while (k-- > 0 && co.cash < need) { const cls = SG.wpick(G.rv, Object.keys(co.f), c => count(co, c)); if (!cls || !co.f[cls]) break; const y = +Object.keys(co.f[cls])[Math.floor(SG.rand(G.rv) * Object.keys(co.f[cls]).length)]; const b = SG.rand(G.rv) < 0.5 ? someOwner(G, cls, co, o => o.cash > val(t, cls, y) * 0.6 && room(G, o, cls)) : null; deal(G, t, cls, y, b, co, val(t, cls, y) * 0.93, back(G)); sold++; }
    if (sold) ev(G, co, `Raised cash by selling ${sold} ship${sold > 1 ? 's' : ''}`);
  }
  if (co.cash < need * 0.5 && t.m - (co.eq || -99) > (S === SG.STRATS.state ? 6 : 24) && (def.ls || S === SG.STRATS.state || SG.rand(G.rv) < 0.3)) {
    const amt = Math.max((def.st === 'trad' ? 0.12 : 0.07) * assets, 1.3 * need - co.cash); co.eq = t.m; co.cash = r2(co.cash + amt); if (def.ls && SG.SK) SG.SK.issue(G, co, amt);
    ev(G, co, S === SG.STRATS.state ? `Received ${mny(amt)} of state support` : def.ls ? `Raised ${mny(amt)} of new equity` : `Owners put in ${mny(amt)}`);
  }
  // companies that have fallen behind their plans raise money to grow when markets allow it
  const short = Object.keys(def.p).reduce((a, c) => { const w = def.p[c][0] * scale(G, c) * co.amb, v = SG.CLASS[c].nb[25]; return [a[0] + w * v, a[1] + (count(co, c) + onOrder(co, c)) * v]; }, [0, 0]);
  if (!(SG.SK && SG.SK.ctl(G, co.id)) && short[1] < 0.8 * short[0] && co.x === 0 && t.m - (co.eq || -99) > 15 && co.cash < aim * 1.2 && E.sentiment(G) > 0.85 && SG.rand(G.rv) < 0.12) {
    const amt = 0.05 * assets + 0.08 * Math.min(assets, (1 - short[1] / short[0]) * assets); co.eq = t.m; co.cash = r2(co.cash + amt); if (def.ls && SG.SK) SG.SK.issue(G, co, amt);
    ev(G, co, def.ls ? `Raised ${mny(amt)} of new equity for growth` : `Owners put in ${mny(amt)} for growth`);
  }
  const ctl = SG.SK && SG.SK.ctl(G, co.id);
  if (ctl) SG.MA.payout(G, co, need);
  else if (co.cash > aim * 1.4) {
    const ex = co.cash - aim * 1.2, lt = fv ? co.debt / fv : 1, pre = lt > S.ltv ? Math.min(ex * 0.2, (lt - S.ltv) * fv, co.debt) : 0, div = ex * S.pay * 0.16;
    co.debt = r2(co.debt - pre); co.cash = r2(co.cash - pre - div); co.dv = r2((co.dv || 0) + div); if (def.ls && SG.SK) SG.SK.dividend(G, co, div);
  }
  // distress builds while the company cannot pay, or owes clearly more than it owns
  const lt = fv ? co.debt / fv : co.debt > 1 ? 2 : 0;
  co.x = clamp(r2(co.x + (co.cash < 0 ? 0.8 : lt > 1.1 ? 0.2 : -0.5)), 0, 6);
  if (!R.owned(co) && !Object.keys(co.ci).length && !co.ob.length) co.x = 6;
  if (S === SG.STRATS.state || protectedCo(G, co)) co.x = Math.min(co.x, 2);
};
// the replayed history has its own date for this failure
const protectedCo = (G, co) => G.mode === 'hist' && R.def(G, co.id).n === 'Hanseo Shipping' && G.day < SG.dayOf(2016, 7, 31) && G.startDay < SG.dayOf(2016, 7, 31);
R.health = (G, co) => { const t = tables(G), fv = fleetVal(t, co), lt = fv ? co.debt / fv : co.cash > 0 ? 0 : 1; return co.x >= 2 || lt > 0.95 ? 3 : lt > 0.72 || co.cash < 0.01 * fv ? 2 : lt < 0.42 ? 0 : 1; };
R.HEALTH = ['Strong', 'Sound', 'Stretched', 'Distressed'];
// charterers the player can work for: those still in business, plus container lines founded during the game
const lineClient = d => ({ id: d.id, name: d.n, rating: 'BB', kind: 'liner', segs: ['box'] });
R.clients = (G, s) => { const a = SG.CHARTERERS.filter(x => x.segs.includes(s)), b = a.filter(x => !R.gone(G, x.name)); if (s === 'box' && G.rv) for (const co of G.rv.cos) if (co.id[0] === 'e' && R.def(G, co.id).st === 'liner') b.push(lineClient(R.def(G, co.id))); return b.length ? b : a; };
R.client = (G, name) => SG.CHARTERERS.find(c => c.name === name) || (d => d && d.st === 'liner' ? lineClient(d) : undefined)(G.rv && Object.values(G.rv.en).find(d => d.n === name));
// multiplier on the default risk of a charterer that is one of these companies
R.credit = (G, name) => { const co = G.rv && R.byName(G, name); return co ? [0.6, 1, 2, 5][R.health(G, co)] : 1; };

// ---------- failures, mergers, newcomers ----------
// lenders often prefer shares in a working company to a fleet of arrested ships, above all in large ones
const liners = G => G.rv.cos.filter(c => R.def(G, c.id).st === 'liner');
const restructure = (G, co, t) => {
  // world trade needs its liner services: the largest and the last few container lines are always rescued
  const n = R.owned(co), fv = fleetVal(t, co), ln = liners(G), vital = ln.includes(co) && (ln.length <= 9 || ln.filter(c => R.owned(c) > n).length < 4);
  if (!vital && (n < 4 || t.m - (co.rs ?? -99) < 60 || (n < 80 && SG.rand(G.rv) < 0.5))) return false;
  const cut = Math.max(0, co.debt - 0.5 * fv); co.debt = r2(co.debt - cut); co.cash = r2(Math.max(co.cash, 0) + 0.05 * fv + rev12(co) * 0.02); co.x = 0; co.rs = t.m; co.rep = Math.max(25, co.rep - 8);
  if (SG.SK) SG.SK.swap(G, co, cut);
  ev(G, co, `Restructured: lenders turned ${mny(cut)} of debt into shares`);
  news(G, `${R.name(G, co.id)} restructures its debt`, `Lenders swap ${mny(cut)} of loans for shares. The company keeps its ${n} ships.`);
  return true;
};
const leave = (G, co, why, by) => { co.dead = true; R.rev++; G.rv.cos = G.rv.cos.filter(c => c !== co); G.rv.gone.unshift({ id: co.id, n: R.name(G, co.id), d: G.day, w: why, by: by ? (typeof by === 'string' ? by : R.name(G, by.id)) : null, s: R.owned(co) }); if (G.rv.gone.length > 60) G.rv.gone.length = 60; };
R.leave = leave;
R.fail = (G, co, why) => {
  const t = tables(G), name = R.name(G, co.id), n = R.owned(co), sgm = R.main(G, co), all = [];
  for (const c in co.f) for (const y in co.f[c]) for (let i = 0; i < co.f[c][y]; i++) all.push([c, +y]);
  if (SG.SK) SG.SK.fail(G, co);
  leave(G, co, why);
  // the ships go to the banks: a few reach the player's brokers, rivals take others, the rest go to smaller owners
  const pick = all.slice(); let offered = 0;
  while (offered < 2 && pick.length) { const [c, y] = pick.splice(Math.floor(SG.rand(G.rv) * pick.length), 1)[0]; const o = listing(G, c, t.y - y + 0.4, 0.88, `banks, formerly ${name}`); if (o) { G.snp.push(o); offered++; } }
  for (const [c, y] of pick) if (SG.rand(G.rv) < 0.45) { const p = val(t, c, y) * 0.85, b = someOwner(G, c, co, o => o.cash > p * 0.5 && room(G, o, c)); if (b) deal(G, t, c, y, b, null, p, back(G)); }
  news(G, `${name} files for insolvency`, n ? `The ${R.segWord(sgm)} company owned ${n} ship${n === 1 ? '' : 's'}. Banks are selling the fleet; some of the ships are offered through S&P brokers.` : `The ${R.segWord(sgm)} company had already lost its last ships.`);
  if (R.client(G, name)) E.charterDefault(G, name);
};
R.failNamed = (G, name) => { const co = R.byName(G, name); if (!co) return false; R.fail(G, co, 'insolvent'); return true; };
// a world event brings down a container line or an operator: the weakest one outside the biggest
R.failKind = (G, kind) => {
  const k = kind === 'liner' ? 'liner' : kind === 'operator' ? 'oper' : null; if (!k) return false;
  const a = R.get(G).cos.filter(c => R.def(G, c.id).st === k && !protectedCo(G, c)).map(c => ({ c, s: R.sum(G, c) })).sort((x, y) => y.s.dwt - x.s.dwt).slice(k === 'liner' ? 4 : 1);
  if (!a.length) return false;
  a.sort((x, y) => y.s.ltv + y.c.x - x.s.ltv - x.c.x); R.fail(G, a[0].c, 'insolvent'); return true;
};
// a ship offered to the player, built with the competitors' own dice
const listing = (G, cls, age, disc, seller) => {
  const P = Object.create(G); P.rng = G.rv.rng; const o = E.mkSnp(P, cls, age); G.rv.rng = P.rng; G.nextId = P.nextId;
  if (!o) return null; o.lim = Math.min(o.lim, o.ask) * disc; o.ask *= disc; o.seller = seller; o.rv = []; return o;
};
const merge = (G, t) => {
  const rv = G.rv; if (rv.cos.length < 40 || SG.rand(rv) > 0.022) return;
  const rows = rv.cos.map(c => ({ c, s: R.sum(G, c), g: R.main(G, c), st: R.def(G, c.id).st })).filter(x => x.st !== 'state' && !protectedCo(G, x.c) && !(SG.SK && SG.SK.ctl(G, x.c.id)));
  const a = SG.wpick(rv, rows, x => (x.s.ltv > 0.6 ? 3 : 1) * (x.st === 'fund' ? 2 : 1) * (x.s.n < 60 ? 2 : 0.5) / (x.st === 'trad' ? 3 : 1));
  if (a.st === 'liner' && rows.filter(x => x.st === 'liner').length <= 9) return;
  const b = rows.filter(x => x !== a && x.g === a.g && (x.st === 'liner') === (a.st === 'liner') && x.st !== 'shadow' && x.s.nav > a.s.nav * 1.3 && x.c.amb < 1.35 && x.s.ltv < 0.68);
  if (!b.length) return;
  const to = SG.wpick(rv, b, x => x.s.nav).c;
  R.absorb(G, a.c, to, Math.max(0.2 * a.s.assets, a.s.nav) * 0.5); // half cash and debt, half new shares
  void t;
};
// one company takes over another for price $m in cash and debt and as much again in shares (perShare: the offer for
// each share, which then sets what the player is paid for a stake)
R.absorb = (G, co, to, price, perShare) => {
  const a = R.sum(G, co), nt = R.name(G, to.id), na = R.name(G, co.id);
  if (SG.SK) SG.SK.takeover(G, co, to, price, perShare);
  leave(G, co, 'taken over', to);
  for (const c in co.f) for (const y in co.f[c]) addShip(to, c, +y, co.f[c][y]);
  for (const c in co.ci) to.ci[c] = (to.ci[c] || 0) + co.ci[c];
  for (const c in co.tr) if (!to.tr[c]) to.tr[c] = co.tr[c];
  for (let i = 0; i < to.q.length; i++) { const q = co.q[i - to.q.length + co.q.length]; if (q) to.q[i] = to.q[i].map((v, j) => r2(v + q[j])); }
  to.ob.push(...co.ob); to.cash = r2(to.cash + co.cash); to.debt = r2(to.debt + co.debt + price); to.amb = Math.min(1.8, r2(to.amb * (1 + 0.7 * a.dwt / Math.max(1, R.sum(G, to).dwt - a.dwt))));
  ev(G, to, `Took over ${na} (${a.n} ships)`);
  news(G, `${nt} takes over ${na}`, `${a.n} ships change hands; the combined fleet counts ${R.owned(to)}.`);
  // charters held with the old name continue with the new owner
  for (const s of G.ships) if (s.emp && s.emp.ch === na) s.emp.ch = nt;
};
const usual = cls => { const a = SG.RIVALS.filter(d => d.p[cls] && d.st !== 'liner' && d.p[cls][0]).map(d => d.p[cls][0]); return a.reduce((x, y) => x + y, 0) / a.length; }; // typical fleet in a class
const founders = (G, t) => {
  const rv = G.rv, add = (def, amb) => { const co = mkCo(G, def, amb); co.ob = []; if (!R.owned(co)) return; rv.cos.push(co); ev(G, co, 'Company founded'); news(G, `New competitor: ${def.n}`, `${SG.STRATS[def.st].name} in ${R.segName(R.main(G, co))}, based in ${def.hq}, starting with ${R.owned(co)} ship${R.owned(co) === 1 ? '' : 's'}.`); };
  if (!rv.fd) rv.fd = SG.RIVALS.filter(d => d.fy > rv.y0 && (rv.cos.some(c => c.id === d.id) || rv.gone.some(g => g.id === d.id) || d.fy < t.y - 1)).map(d => d.id); // founded once only, also when they left long ago
  for (const d of SG.RIVALS) if (d.fy > rv.y0 && d.fy <= t.y && !rv.fd.includes(d.id) && (d.fy < t.y || SG.rand(rv) < 0.15)) { rv.fd.push(d.id); add(d, 0.4); }
  // later newcomers replace companies that left, sooner when markets are strong
  const target = SG.RIVALS.filter(d => d.fy <= t.y).length, gap = target - rv.cos.length;
  // (about one in thirty of the gap a month, so that the list stays near its size over decades)
  for (let k = gap > 0 ? Math.min(4, sr(rv, 0.03 * gap * E.sentiment(G))) : 0; k > 0; k--) {
    const list = Object.keys(SG.SEGMENTS).map(s => { const cl = SG.CLASSES.filter(c => c.seg === s && !E.nbAvail(G, c.id)), here = rv.cos.filter(c => R.main(G, c) === s).length, was = SG.RIVALS.filter(d => d.fy <= t.y && seg(Object.keys(d.p)[0]) === s).length; return { s, cl, w: cl.length ? clamp((was - here + 1) / 2, 0.2, 5) * clamp(tight(G, cl[0].id, 'tc1'), 0.4, 2) : 0 }; });
    const g = SG.wpick(rv, list, x => x.w); if (!g.cl.length) return;
    const used = n => rv.cos.some(c => R.name(G, c.id) === n) || rv.gone.some(c => c.n === n), call = () => rv.nn < SG.NEWCOMERS.length ? SG.NEWCOMERS[rv.nn] : [`${SG.SHIP_NAMES[(rv.nn * 7) % SG.SHIP_NAMES.length]} ${['Bay', 'Sound', 'Cape', 'Harbour'][Math.floor(rv.nn / 7) % 4]} Shipping`, SG.NEWCOMERS[rv.nn % SG.NEWCOMERS.length][1]];
    let nm = call(); for (let i = 0; i < 200 && used(nm[0]); i++) { rv.nn++; nm = call(); }
    rv.nn++;
    const p = {}; for (const c of g.cl.slice().sort(() => SG.rand(rv) - 0.5).slice(0, 1 + Math.floor(2 * SG.rand(rv)))) p[c.id] = [Math.round(usual(c.id) * (0.5 + 1 * SG.rand(rv)) + 2), 0];
    const line = g.s === 'box' && liners(G).length < 13; if (line) for (const c in p) p[c] = [Math.round(tab(c, 2025) * 0.012), Math.round(tab(c, 2025) * 0.012)];
    const id = 'e' + rv.ne++; rv.en[id] = { id, n: nm[0], hq: nm[1], fy: t.y, st: line ? 'liner' : g.s === 'lng' ? SG.pick(rv, ['contract', 'growth', 'yield']) : SG.pick(rv, ['growth', 'growth', 'asset', 'yield', 'fund', 'cons']), ls: SG.rand(rv) < 0.4 ? 1 : 0, p };
    add(rv.en[id], 0.45);
  }
};

// ---------- competition on the player's markets ----------
// companies active in a class with a weight: 'own' offering ships, 'in' looking for ships to charter
const cands = (G, cls, kind) => {
  const t = tables(G), key = cls + kind; if (t.cand[key]) return t.cand[key];
  const out = [];
  for (const co of R.get(G).cos) {
    if (SG.SK && SG.SK.ctl(G, co.id)) continue; // the player's subsidiaries do not compete with it
    const n = count(co, cls), st = R.def(G, co.id).st;
    const w = kind === 'own' ? (n && st !== 'liner' ? Math.sqrt(n) * (st === 'contract' ? 0.5 : 1) : kind === 'own' && n ? Math.sqrt(n) * 0.4 : 0) : (co.ci[cls] || 0) + (n && st !== 'contract' ? 0.15 * n : 0);
    if (w > 0) out.push([co, w]);
  }
  return (t.cand[key] = out);
};
const draw = (rv, list, k) => { const a = list.slice(), out = []; while (out.length < k && a.length) { const x = SG.wpick(rv, a, q => q[1]); out.push(x[0]); a.splice(a.indexOf(x), 1); } return out; };
const howMany = (rv, l) => { let k = 0, p = Math.exp(-l), s = p; const u = SG.rand(rv); while (u > s && k < 3) { k++; p *= l / k; s += p; } return k; };
// the player offers a ship: other owners quote too, and the charterer will not pay more than the best alternative
const contestOwner = (G, o, key) => {
  const rv = G.rv, c = SG.CLASS[o.cls], x = tight(G, o.cls, key);
  const picky = ['major', 'utility', 'portfolio', 'chemco', 'noc'].includes(o.kind);
  const list = cands(G, o.cls, 'own').filter(([co]) => !co.dead && R.def(G, co.id).st !== 'liner' && !(picky && co.rep < 45));
  const cos = draw(rv, list, howMany(rv, clamp(1.1 / Math.pow(Math.max(0.1, x), 0.8), 0.3, 2.4)));
  o.rv = cos.map(co => [co.id, Math.round(o.mkt * clamp(1.045 + 0.035 * SG.randn(rv), 0.95, 1.16) * 100) / 100]);
  if (!cos.length) { o.lim *= 1.025; return; }
  // a better reputation is worth a little more freight
  for (const [i, [id, p]] of o.rv.entries()) { const e = p * (1 + (G.co.rep - cos[i].rep) / 1500); if (e < o.lim) { o.lim = Math.max(e, o.mkt * 0.94); o.rb = id; } }
  void c;
};
// the player wants a ship: others bid as well
const contestBuyer = (G, o, base, list, lam) => {
  const rv = G.rv, cos = draw(rv, list.filter(([co]) => !co.dead && co.id !== o.co), howMany(rv, lam));
  o.rv = cos.map(co => [co.id, Math.round(base * clamp(0.965 + 0.03 * SG.randn(rv), 0.88, 1.05))]);
  o.lim = Math.min(o.lim, o.ask); // nobody holds out for more than they ask
  if (!cos.length) { o.lim *= 0.988; return; }
  for (const [id, p] of o.rv) if (p > o.lim) { o.lim = Math.min(p, o.ask); o.rb = id; }
};
// called after the lists are refreshed: names the owners, sellers and competing bidders of new entries
R.tag = G => {
  const rv = R.get(G), t = tables(G);
  for (const o of G.orders) if (!o.rv && !o.coa) contestOwner(G, o, 'spot');
  for (const o of G.tcEnq) if (!o.rv) contestOwner(G, o, 'tc1');
  for (const o of G.cin) if (!o.rv) {
    const own = cands(G, o.cls, 'own').filter(([co]) => !co.dead && R.def(G, co.id).st !== 'liner' && count(co, o.cls) > 1);
    if (own.length && SG.rand(rv) < 0.85) { const co = SG.wpick(rv, own, x => x[1])[0]; o.co = co.id; o.owner = R.name(G, co.id); } else { o.co = null; o.owner = 'Private owner'; }
    contestBuyer(G, o, o.mkt, cands(G, o.cls, 'in'), clamp(0.9 * Math.pow(Math.max(0.1, tight(G, o.cls, 'tc1')), 0.7), 0.2, 2.2));
  }
  for (const o of G.snp) if (!o.rv) {
    const y = SG.yearOf(o.built), own = cands(G, o.cls, 'own').filter(([co]) => !co.dead && co.f[o.cls] && co.f[o.cls][y] && !G.snp.some(z => z !== o && z.co === co.id && z.cls === o.cls && SG.yearOf(z.built) === y));
    if (own.length && SG.rand(rv) < 0.6) { const co = SG.wpick(rv, own, ([c]) => c.f[o.cls][y] * strat(G, c).sp)[0]; o.co = co.id; o.seller = R.name(G, co.id); }
    contestBuyer(G, o, o.val, buyers(G, o.cls, o.val / MIL), clamp(0.8 * Math.pow(Math.max(0.1, tight(G, o.cls, 'tc1')), 0.7), 0.2, 2.2));
  }
  void t;
};
const room = (G, co, cls) => { const p = R.def(G, co.id).p[cls]; return !!p && count(co, cls) + onOrder(co, cls) < 1.2 * p[0] * scale(G, cls) * co.amb + 1; };
const buyers = (G, cls, price) => cands(G, cls, 'own').filter(([co]) => !co.dead && room(G, co, cls) && co.cash > price * 0.45 && co.x < 1 && strat(G, co).sp > 0.4).map(([co, w]) => [co, w * strat(G, co).sp]);
// the winner among the competing companies takes the business away from the player
const best = (o, owner) => o.rv && o.rv.length ? o.rv.slice().sort((a, b) => owner ? a[1] - b[1] : b[1] - a[1]).find(x => x) : null;
const win = (G, o, kind) => {
  const b = best(o, kind === 'voy' || kind === 'tc'), co = b && R.co(G, b[0]); if (!co) return null;
  if (kind === 'snp') {
    const s = o.co ? R.co(G, o.co) : null, t = tables(G), y = SG.yearOf(o.built);
    deal(G, t, o.cls, y, co, s && s.f[o.cls] && s.f[o.cls][y] ? s : null, b[1] / MIL, G.day); ev(G, co, `Bought ${R.an(o.cls)} built ${y}${s ? ' from ' + R.name(G, s.id) : ''} for ${mny(b[1] / MIL)}`);
  } else {
    if (kind === 'cin') co.ci[o.cls] = (co.ci[o.cls] || 0) + 1;
    if (SG.Traffic) SG.Traffic.fixed(G, kind, co, o, b[1]);
    log(G, 'fx', { d: G.day, k: kind, co: co.id, c: o.cls, r: b[1], b: o.basis || null, x: kind === 'voy' ? [o.qty, o.cargo, o.load, o.disch] : [o.yrs], w: kind === 'cin' ? o.owner : o.ch });
  }
  return co;
};
const kindOf = o => o.seller ? 'snp' : o.owner ? 'cin' : o.yrs ? 'tc' : 'voy';
// the player's talks broke down: returns who got the business, if a competitor did
R.lost = (G, o) => { const co = win(G, o, kindOf(o)); return co ? R.name(G, co.id) : null; };
R.rivalNames = (G, o) => (o.rv || []).map(([id]) => R.co(G, id)).filter(Boolean).map(c => R.name(G, c.id));
// daily: competitors close deals on the open lists
R.day = G => {
  const rv = R.get(G);
  if (G.mk.cur.m !== rv.m) R.month(G);
  const sweep = (key, kind, a, b) => { const out = []; for (const o of G[key]) { const k = o.rv ? o.rv.length : 0; if (k && !o.coa && SG.rand(rv) < a + b * k && win(G, o, kind)) out.push(o); } if (out.length) G[key] = G[key].filter(o => !out.includes(o)); };
  sweep('orders', 'voy', 0.015, 0.025); sweep('tcEnq', 'tc', 0.01, 0.02); sweep('cin', 'cin', 0.01, 0.02); sweep('snp', 'snp', 0.004, 0.009);
  if (SG.Traffic) SG.Traffic.day(G);
};

// ---------- deals with the player ----------
R.soldToPlayer = (G, o, price) => { const s = o.co && R.co(G, o.co); if (!s) return; deal(G, tables(G), o.cls, SG.yearOf(o.built), null, s, price / MIL, G.day); G.rv.log.sp[0].b = 'me'; ev(G, s, `Sold ${R.an(o.cls)} built ${SG.yearOf(o.built)} to ${G.name} for ${mny(price / MIL)}`); };
R.hiredToPlayer = (G, o, rate, ship) => { const s = o.co && R.co(G, o.co); if (s && SG.Traffic) SG.Traffic.hired(G, o, ship); if (s) ev(G, s, `Chartered ${R.an(o.cls)} out to ${G.name} at $${Math.round(rate).toLocaleString('en-US')}/day`); };
// who buys a ship from the player
R.buyerFor = (G, s) => { const rv = R.get(G), v = E.value(G, s) / MIL, a = buyers(G, s.cls, v); return a.length && SG.rand(rv) < 0.75 ? SG.wpick(rv, a, x => x[1])[0].id : null; };
R.boughtFromPlayer = (G, s) => {
  const co = s.buyer && R.co(G, s.buyer), y = SG.yearOf(s.built), p = s.salePrice / MIL; R.get(G);
  if (co) { if (SG.Traffic) SG.Traffic.hint(G, { co: co.id, c: s.cls, y, yd: s.yard, port: s.port }); deal(G, tables(G), s.cls, y, co, null, p, G.day); ev(G, co, `Bought ${s.name} (${SG.CLASS[s.cls].name}, built ${y}) from ${G.name} for ${mny(p)}`); } else log(G, 'sp', { d: G.day, c: s.cls, y, b: null, s: null, p: r2(p) });
  G.rv.log.sp[0].s = 'me';
};
// a yard that rivals have just filled with orders delivers later than one they have left alone
R.yardLag = (G, yard) => {
  if (!G.rv) return 0; const q = G.rv.yq, n = q.reduce((a, e) => a + e[2], 0); if (n < 20) return 0;
  const usual = { CN: 0.62, KR: 0.22, JP: 0.16 }[yard], share = q.reduce((a, e) => a + (e[1] === yard ? e[2] : 0), 0) / n;
  return Math.round(clamp((share - usual) * 14, -2, 4));
};

// ---------- figures for the ranking and the company pages ----------
R.main = (G, co) => { const v = {}; for (const c in co.f) v[seg(c)] = (v[seg(c)] || 0) + sumF(co.f[c]) * SG.CLASS[c].nb[25]; for (const c in co.ci) v[seg(c)] = (v[seg(c)] || 0) + co.ci[c] * SG.CLASS[c].nb[25] * 0.3; const k = Object.keys(v); return k.length ? k.reduce((a, b) => v[b] > v[a] ? b : a) : seg(Object.keys(R.def(G, co.id).p)[0]); };
const blank = () => ({ n: 0, cin: 0, dwt: 0, cap: 0, age: 0, eco: 0, ob: 0, obDwt: 0 });
const close = a => { a.op = a.n + a.cin; a.age = a.n ? a.age / a.n : null; a.eco = a.n ? a.eco / a.n : null; return a; };
// fleet figures of a competitor, in total or for one segment, plus company accounts in $m
R.sum = (G, co, only) => {
  const t = tables(G), a = blank();
  for (const c in co.f) if (!only || seg(c) === only) for (const y in co.f[c]) { const n = co.f[c][y]; a.n += n; a.dwt += n * SG.CLASS[c].dwt; a.cap += n * SG.CLASS[c].cap; a.age += n * (t.y - y); if (y >= 2013) a.eco += n; }
  for (const c in co.ci) if (!only || seg(c) === only) a.cin += co.ci[c];
  for (const o of co.ob) if (!only || seg(o.c) === only) { a.ob += o.n; a.obDwt += o.n * SG.CLASS[o.c].dwt; }
  close(a);
  const fv = fleetVal(t, co), nb = nbVal(G, co);
  a.fv = fv; a.assets = fv + Math.max(0, nb) + Math.max(0, co.cash); a.debt = co.debt; a.cash = co.cash; a.nav = fv + nb + co.cash - co.debt; a.ltv = fv ? co.debt / fv : 0;
  a.rev = rev12(co); a.eb = co.q.reduce((s, q) => s + q[1], 0); a.net = co.q.reduce((s, q) => s + q[2], 0);
  return a;
};
// Assets and debt today, $m, for the share price. The accounts above step once a month and a whole year on 1 January;
// here ships follow today's prices and age day by day, and this month's result builds up over the month.
R.factors = G => { const t = tables(G), y = t.y, d = SG.ymd(G.day), f = {}; for (const c of SG.CLASSES) f[c.id] = M.value(G, c.id, 8.4, 81.4, { eco: y - 8 >= 2013 }) / t.val[c.id][8]; return { f, yr: (d.m + (d.day - 1) / 30.5) / 12, mo: (d.day - 1) / 30.5 }; };
R.live = (G, co, x) => {
  const t = tables(G), S = strat(G, co); let fv = 0;
  for (const c in co.f) { const v = t.val[c]; let s = 0; for (const y in co.f[c]) { const a = clamp(t.y - y - 0.5 + x.yr, 0, 36), i = Math.min(35, Math.floor(a)); s += co.f[c][y] * (v[i] + (v[i + 1] - v[i]) * (a - i)); } fv += s * x.f[c]; }
  const q = co.q[co.q.length - 1], run = q ? x.mo * (q[2] + fv * (S === SG.STRATS.liner ? 0.055 : 0.042) / 12) : 0;
  return { assets: fv + nbVal(G, co) + co.cash + run, debt: co.debt };
};
// the same figures for the player
R.me = (G, only) => {
  const a = blank(), ships = G.ships.filter(s => s.st !== 'sold' && s.st !== 'scrapping' && (!only || seg(s.cls) === only));
  for (const s of ships) { if (s.own === 'tcin') { a.cin++; continue; } const c = SG.CLASS[s.cls]; a.n++; a.dwt += c.dwt; a.cap += c.cap; a.age += E.age(G, s); if (s.eco) a.eco++; }
  for (const n of G.nbs) if (!only || seg(n.cls) === only) { a.ob++; a.obDwt += SG.CLASS[n.cls].dwt; }
  close(a);
  const fv = E.fleetValue(G), debt = E.debt(G), nbv = E.nbValue(G), hm = E.hedgeMtm(G), L = {};
  for (const r of G.ledHist.slice(-12)) for (const k in r) L[k] = (L[k] || 0) + r[k];
  const g = k => L[k] || 0;
  a.fv = fv / MIL; a.assets = (fv + Math.max(0, nbv) + Math.max(0, hm) + Math.max(0, G.co.cash) + (SG.Inv ? SG.Inv.total(G) : 0)) / MIL; a.debt = debt / MIL; a.cash = G.co.cash / MIL; a.nav = E.nav(G) / MIL; a.ltv = fv ? debt / fv : 0;
  a.rev = (g('freight') + g('dem') + g('hire') + g('pool') + g('box')) / MIL; a.net = 0; a.eb = 0;
  for (const k in L) if (k !== 'm' && !k.startsWith('cf_')) { a.net += L[k] / MIL; if (!['dep', 'interest', 'prefdiv', 'fin', 'gain', 'hedge', 'dd', 'invinc', 'invgain'].includes(k)) a.eb += L[k] / MIL; }
  return a;
};
// every company active in a segment (or all), the player included
R.table = (G, only) => {
  const rv = R.get(G), rows = [];
  for (const co of rv.cos) { const s = R.sum(G, co, only); if (!s.op && !s.ob) continue; rows.push(Object.assign(s, { id: co.id, name: R.name(G, co.id), def: R.def(G, co.id), seg: R.main(G, co), rep: co.rep })); }
  const me = R.me(G, only); if (!only || me.op || me.ob) { const v = {}; for (const s of G.ships) v[seg(s.cls)] = (v[seg(s.cls)] || 0) + 1; const k = Object.keys(v); rows.push(Object.assign(me, { id: 'me', name: G.name, me: true, seg: k.length ? k.reduce((a, b) => v[b] > v[a] ? b : a) : null, rep: G.co.rep })); }
  return rows;
};
// ships of a company by class: owned, average age, chartered in, on order, share of the world fleet, value $m
R.classes = (G, co) => {
  const t = tables(G), out = [];
  for (const c of SG.CLASSES) { const f = co.f[c.id] || {}, n = sumF(f), k = co.ci[c.id] || 0, ob = onOrder(co, c.id); if (!n && !k && !ob) continue; let age = 0, v = 0; for (const y in f) { age += (t.y - y) * f[y]; v += f[y] * val(t, c.id, +y); } out.push({ c, n, k, ob, age: n ? age / n : null, v, share: n / Math.max(1, R.world(G, c.id)) }); }
  return out;
};
})();
