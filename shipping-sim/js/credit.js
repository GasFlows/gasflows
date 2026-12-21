// The lenders' credit desk. Before a bank, leasing house or fund quotes, it rates the company (its credit profile),
// assesses the freight and ship markets of the ships offered, and forecasts what those ships will earn against the debt
// service, in an expected case and in a downturn. The headings follow the Basel supervisory criteria for object
// finance: financial strength, market conditions, stress analysis, the asset, the sponsor and the terms.
// The weights, the default rates per grade and the price of risk are this game's own estimates.
// CR.company rates the company, CR.market a ship class, CR.credit the credit cycle, CR.deal the ships offered, and
// CR.risk turns a deal and its terms into the yearly margin the lender needs for the risk.
(function () {
const SG = window.SG, E = SG.E, M = SG.Market, clamp = SG.clamp, MIL = 1e6, YR = 365.25;
const CR = SG.CR = {};
const lin = (v, pts) => { // piecewise linear scale: [[value, score], ...] with rising values
  if (v <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (v <= pts[i][0]) { const [a, p] = pts[i - 1], [b, q] = pts[i]; return p + (q - p) * (v - a) / (b - a); }
  return pts[pts.length - 1][1];
};
const own = G => G.ships.filter(s => s.own !== 'tcin' && s.st !== 'sold' && s.st !== 'scrapping');
const pc = v => Math.round(v * 100) + '%', xx = v => v.toFixed(2) + '×', $m = v => (v < 0 ? '−' : '') + '$' + Math.abs(v / MIL).toFixed(1) + 'm';
const onPeriod = (G, s) => s.emp && (s.emp.type === 'tc' || s.emp.type === 'bb') && !s.emp.def && s.emp.end > G.day;

// ---------- grades ----------
// lowest score, grade, yearly default rate in %
CR.GRADES = [[94.5, 'A', 0.07], [92, 'A−', 0.13], [90, 'BBB+', 0.2], [87.5, 'BBB', 0.3], [85, 'BBB−', 0.42], [76, 'BB+', 0.6], [67, 'BB', 1.0], [58, 'BB−', 1.7], [49, 'B+', 3.0], [40, 'B', 5.5], [30, 'B−', 9], [0, 'CCC', 18]];
CR.grade = score => CR.GRADES.find(g => score >= g[0])[1];
CR.pd = score => Math.exp(lin(score, [[15, Math.log(22)], [35, Math.log(9)], [44.5, Math.log(5.5)], [53.5, Math.log(3)], [62.5, Math.log(1.7)], [71.5, Math.log(1)], [80.5, Math.log(0.6)], [86.2, Math.log(0.42)], [88.7, Math.log(0.3)], [91, Math.log(0.2)], [93.2, Math.log(0.13)], [96, Math.log(0.07)]])) / 100;

// AA and AAA are out of reach: ship owning is too cyclical. The A grades also need more than a high score, so that a
// small company with a lot of cash does not get one. Below them a company stops at BBB+.
CR.A_MIN = 92;
const gateA = x => [[x.n >= 12, 'at least 12 ships'], [x.segs >= 2, 'ships in two or more markets'], [x.lev <= 0.3, 'net debt of at most 30% of fleet value'],
  [x.fixed >= 0.5, 'half of the next year on period charter'], [x.yrs >= 5, 'five years in business'], [x.clean, 'five years without a breach']].filter(g => !g[0]).map(g => g[1]);

// ---------- track record with lenders ----------
// events a lender remembers for five years: how many points each costs (or earns) when fresh
const EV = { forced: -45, matur: -20, dflt: -25, accel: -35, broke: -12, waiver: -10, repaid: 6 };
const EVT = { forced: 'forced ship sale', matur: 'loan not repaid on time', dflt: 'default interest', accel: 'bonds accelerated', broke: 'unpaid bills', waiver: 'covenant waiver', repaid: 'loan repaid' };
CR.note = (G, k, lender) => { const L = G.crd || (G.crd = []); L.push({ d: G.day, k, n: lender || null }); if (L.length > 60) L.shift(); };
const record = G => (G.crd || []).filter(e => G.day - e.d < 5 * YR);
CR.hadTrouble = (G, n) => record(G).find(e => e.n === n && (e.k === 'forced' || e.k === 'dflt' || e.k === 'matur'));
CR.relation = (G, n) => record(G).filter(e => e.n === n && e.k === 'repaid').length + G.loans.filter(l => l.lender === n && G.day - l.start > YR && !l.dflt).length;
// a breach in progress, or null: banks and leasing houses do not lend into one
// extra: money about to come in, such as the loan drawn to pay a yard at delivery
CR.breach = (G, extra = 0) => {
  if (G.co.cash + extra < 0) return 'bills are going unpaid';
  if (G.liqBreach) return 'the minimum liquidity covenant is breached';
  if (G.bondBreach) return 'the bond covenants are breached';
  if (G.decisions.some(d => d.type === 'covenant')) return 'a security cover covenant is breached';
  return null;
};

// ---------- the market ----------
// a copy of the game's market in which this class earns its long-run rate and newbuildings cost their five-year average
const midG = (G, id) => {
  const cur = Object.assign({}, G.mk.cur), q = Object.assign({}, cur[id]), m = cur.m; delete q._p;
  let nb = 0, n = 0; for (let k = Math.max(0, m - 59); k <= m; k++) { nb += M.c(G, id, 'nb', k); n++; }
  q.spot = q.tc1 = q.lr; q.sea = 1; q.nb = n ? nb / n : q.nb; cur[id] = q;
  const P = Object.create(G); P.mk = Object.create(G.mk); P.mk.cur = cur; return P;
};
// 0 to 1: how freely lenders lend now, from the loan margins and loan-to-value ratios of the day
CR.credit = G => {
  const c = G.mk.cur, a = clamp(0.5 * (c.maxLtv - 0.5) / 0.25 + 0.5 * (3.2 - c.margin) / 2.2, 0, 1);
  return { a, margin: c.margin, ltv: c.maxLtv, base: c.libor, word: a > 0.75 ? 'Lenders compete for business' : a > 0.5 ? 'Credit is available' : a > 0.28 ? 'Lenders are selective' : 'Lenders are shrinking their loan books' };
};
CR.market = (G, id) => {
  const c = SG.CLASS[id], q = G.mk.cur[id], m = G.mk.cur.m, P = midG(G, id);
  const now = q.tc1 / q.lr, was = M.c(G, id, 'tc1', Math.max(0, m - 6)), trend = q.tc1 / was - 1;
  const fut = (M.expect(G, id, 6) + M.expect(G, id, 18) + M.expect(G, id, 30)) / 3 / q.lr;
  const ob = M.obRatio(G, c.seg, m), vol = M.volAt(id, 12), val = M.value(G, id, 7) / M.value(P, id, 7);
  const part = {
    earn: lin(now, [[0.4, 0], [0.7, 30], [1, 60], [1.5, 90], [2, 100]]), out: lin(fut, [[0.6, 0], [0.85, 35], [1, 60], [1.4, 100]]),
    trend: lin(trend, [[-0.4, 0], [-0.1, 40], [0, 55], [0.3, 100]]), ob: lin(ob, [[0.06, 100], [0.12, 75], [0.2, 45], [0.35, 15], [0.55, 0]]),
    price: lin(val, [[0.8, 90], [1, 65], [1.25, 35], [1.6, 0]]), vol: lin(vol, [[0.2, 100], [0.45, 55], [0.8, 10]]),
  };
  const score = 0.25 * part.earn + 0.2 * part.out + 0.1 * part.trend + 0.2 * part.ob + 0.15 * part.price + 0.1 * part.vol;
  return { id, score, now, trend, fut, ob, val, vol, word: score >= 65 ? 'favourable' : score >= 48 ? 'balanced' : score >= 34 ? 'cautious' : 'weak' };
};

// ---------- forecast of what ships earn ----------
// yearly cash earnings after running costs and overheads, years ahead, expected and in a downturn. Hire that is fixed
// counts as fixed; open days earn the expected market rate, or in the downturn that rate cut by a bad swing.
const overhead = G => { // shore costs per ship and day
  const h = G.ledHist.slice(-12), n = own(G).length; if (h.length < 3 || !n) return 1200;
  return clamp(-h.reduce((a, r) => a + (r.ga || 0), 0) / h.length * 12 / 365 / n, 300, 2500);
};
CR.forecast = (G, ships, years) => {
  const base = Array(years).fill(0), str = Array(years).fill(0), oh = overhead(G), one = {};
  for (const s of ships) {
    const id = s.cls, q = G.mk.cur[id], per = onPeriod(G, s), bb = per && s.emp.type === 'bb', left = per ? (s.emp.end - G.day) / YR : 0, hire = per ? s.emp.rate * (1 - (s.emp.comm || 0)) : 0;
    const open = Object.assign({}, s, { emp: null, st: s.st === 'layup' ? 'idle' : s.st }), run = E.opexDay(G, open) + E.mgmtFeeDay(G, open), age = E.age(G, s);
    const R = one[id] || (one[id] = Array.from({ length: years }, (_, y) => (M.expect(G, id, y * 12 + 3) + M.expect(G, id, y * 12 + 9)) / 2 * 1000));
    const cut = clamp(1 - Math.exp(-0.65 * M.volAt(id, 12)), 0.12, 0.45);
    for (let y = 0; y < years; y++) {
      if (age + y > E.lifeOf(s)) continue;
      const f = clamp(left - y, 0, 1), old = age + y > 15 ? 0.94 : 0.97, mk = R[y] * old;
      const costF = bb ? 0 : run; // the bareboat charterer runs the ship
      const e = (r, w) => (f * ((bb ? hire : hire * 0.98) * w - costF) * 360 + (1 - f) * (r * 350 - run * 365)) - oh * 365;
      base[y] += e(mk, 1); str[y] += e(Math.min(mk, Math.max(mk * (1 - cut), q.lr * 1000 * 0.35)), 0.95);
    }
  }
  return { base, str };
};

// ---------- the company ----------
// refi: debt a new loan would repay; add: the new loan; calm: leave out a breach in progress. Returns score, grade and the factors behind them.
CR.company = (G, o = {}) => {
  const refi = o.refi || 0, add = o.add || 0, S = own(G), fv = S.reduce((a, s) => a + E.value(G, s), 0), nbv = E.nbValue(G);
  const liq = G.co.cash + (SG.Inv ? SG.Inv.liquid(G) : 0) + (add - refi), debt = E.debt(G) - refi + add, pref = G.prefs.reduce((a, p) => a + p.amt, 0);
  const net = Math.max(0, debt + pref - Math.max(0, liq) * 0.8), assets = fv + Math.max(0, nbv);
  const D = SG.FH.due(G), P = SG.FH.period(G), k = E.debt(G) > 0 ? Math.max(0, (E.debt(G) - refi) / E.debt(G)) : 0;
  const serv = (D.int + D.am) * k + D.prefDiv + add * ((G.mk.cur.libor + G.mk.cur.margin) / 100 + 0.09), fall = D.balloon * k + D.prefDue;
  const fc = CR.forecast(G, S, 2), w = clamp(P.n / 12, 0, 1) * 0.5, ebitda = w * P.ebitda * P.ann + (1 - w) * (fc.base[0] + fc.base[1]) / 2;
  const opex = S.reduce((a, s) => a + E.opexDay(G, s) + E.mgmtFeeDay(G, s), 0) * 365, need = opex / 2 + serv + fall * 0.5;
  const capex = G.nbs.reduce((a, n) => a + Math.max(0, n.price - (n.paid || 0)) * (n.fin === 'cash' || !n.fin ? 1 : 0.3), 0);
  const cover = serv > 0 ? ebitda / serv : ebitda >= 0 ? 9 : 0, lev = assets > 0 ? net / assets : net > 0 ? 2 : 0;
  const fixed = fv > 0 ? S.reduce((a, s) => a + (onPeriod(G, s) ? E.value(G, s) * clamp((s.emp.end - G.day) / YR, 0, 1) : 0), 0) / fv : 0;
  const age = S.length ? S.reduce((a, s) => a + E.age(G, s), 0) / S.length : 0, segs = new Set(S.map(s => SG.CLASS[s.cls].seg)).size, yrs = (G.day - (G.co.founded || G.startDay)) / YR;
  const free = liq - capex, spare = Math.max(0, free - opex / 2 - serv * 0.5), cs = v => lin(v, [[0, 0], [0.8, 20], [1, 38], [1.25, 58], [1.75, 78], [3, 100]]); // free cash stands in for half of missing earnings
  const F = [], add1 = (key, name, weight, score, fig, tip) => F.push({ key, name, weight, score: clamp(score, 0, 100), fig, tip });
  add1('lev', 'Leverage', 22, assets > 0 ? lin(lev, [[0, 100], [0.3, 82], [0.5, 60], [0.65, 35], [0.8, 10], [1, 0]]) : 30, `net debt ${pc(lev)} of fleet value`, 'repay debt or raise equity');
  add1('cover', 'Cash flow cover', 24, serv > 0 ? Math.max(cs(cover), 0.5 * cs((ebitda + spare / 3) / serv)) : ebitda > 0 ? 95 : 35, serv > 0 ? `earnings ${ebitda < 0 ? 'negative' : xx(cover) + ' debt service'}` : ebitda > 0 ? 'no debt service, earning cash' : 'no debt service, losing cash', 'lower debt service or better earnings');
  add1('liq', 'Liquidity', 18, need > 0 ? lin(free / need, [[0, 0], [0.4, 30], [0.8, 55], [1.5, 80], [3, 100]]) : free > 0 ? 70 : 0, `${$m(free)} free cash${capex > 0 ? ' after yard instalments' : ''}`, 'more cash, or fewer unfunded newbuildings');
  add1('fix', 'Contracted income', 12, 25 + 75 * Math.min(1, fixed / 0.7), `${pc(fixed)} of the next year on period charter`, 'period charters');
  add1('fleet', 'Fleet', 14, 0.45 * lin(S.length, [[0, 0], [2, 25], [6, 55], [15, 85], [30, 100]]) + 0.35 * lin(age, [[4, 100], [10, 65], [15, 30], [20, 0]]) + 0.2 * lin(segs, [[1, 30], [2, 65], [4, 100]]), S.length ? `${S.length} ship${S.length > 1 ? 's' : ''}, ${age.toFixed(0)} years old on average` : 'no ships', 'more, younger or more varied ships');
  const ev = record(G), hist = ev.reduce((a, e) => a + EV[e.k] * (1 - (G.day - e.d) / (5 * YR)), 0), last = ev.filter(e => e.k !== 'repaid').slice(-1)[0];
  add1('rec', 'Track record', 10, G.co.rep * 0.8 + Math.min(20, yrs * 2.5) + Math.min(hist, 18), last ? `${EVT[last.k]} in ${SG.yearOf(last.d)}` : yrs < 2 ? 'a young company, no arrears' : `${Math.floor(yrs)} years without arrears`, 'time without breaches and good operations');
  let score = F.reduce((a, f) => a + f.weight * f.score, 0) / 100; const breach = o.calm ? null : CR.breach(G, add - refi);
  // one very weak pillar holds the whole rating down, and a breach in progress caps it
  score = Math.min(score, 42 + Math.min(...F.slice(0, 3).map(f => f.score)) * 0.6); if (hist < -30) score = Math.min(score, 45); if (breach) score = Math.min(score, 28);
  const missA = gateA({ n: S.length, segs, lev, fixed, yrs, clean: !last && !breach }); if (missA.length) score = Math.min(score, CR.A_MIN - 0.1);
  return { score, missA, grade: CR.grade(score), pd: CR.pd(score), F, breach, lev, cover, liq, free, need, ebitda, serv, spare, fv };
};

// ---------- the ships offered as one deal ----------
CR.deal = (G, ships, years) => {
  const val = ships.reduce((a, s) => a + E.value(G, s), 0), mk = {}, mid = {}; let tv = 0, score = 0, vol = 0, ch = 0;
  for (const s of ships) { const v = E.value(G, s), id = s.cls; if (!mk[id]) { mk[id] = CR.market(G, id); mid[id] = midG(G, id); } score += mk[id].score * v / val; vol += mk[id].vol * v / val; ch += onPeriod(G, s) && s.emp.end - G.day > YR ? v / val : 0; }
  const ages = ships.map(s => E.age(G, s)), at = y => ships.reduce((a, s, i) => a + M.value(mid[s.cls], s.cls, Math.max(0, ages[i] - (s.rejuv || 0)) + y, s.cond, { eco: s.eco, ext: s.ext }) * MIL, 0);
  const vs = Array.from({ length: years + 1 }, (_, y) => at(y)); tv = vs[0]; M.fx(G);
  const fc = CR.forecast(G, ships, years), lead = ships.slice().sort((a, b) => E.value(G, b) - E.value(G, a))[0].cls;
  return { val, tv, vs, base: fc.base, str: fc.str, mk: score, vol, ch, cls: lead, word: mk[lead].word };
};
// debt service in year y (from 0) of terms t: interest at `rate` percent and even instalments down to the balloon
const service = (t, rate, y) => { const am = t.amt * (1 - t.balloon) / t.termY; return am + (t.amt - am * (y + 0.5)) * rate / 100; };
// cover ratios of terms t. d.sup: yearly support the company can give from free cash. d.rate: rate used for the test.
CR.ratios = (d, t) => {
  const n = Math.min(3, t.termY, d.base.length); let b = 0, s = 0, low = Infinity;
  for (let y = 0; y < n; y++) { const v = service(t, d.rate, y), vs = service(t, d.rate + (t.fix ? 0 : 1.5), y); b += d.base[y] + d.sup; s += v; low = Math.min(low, (d.str[y] + d.sup) / vs); }
  return { base: b / s, str: low };
};
// the yearly margin a lender needs for the risk of these terms, in % points: expected loss, a return on the capital
// held against a severe loss, and the risk that the balloon cannot be refinanced
CR.risk = (d, t) => {
  const R = CR.ratios(d, t), n = t.termY; let el = 0, ul = 0, w = 0;
  const pd = clamp(d.pd * clamp(Math.exp(0.9 * (1.4 - R.base) + 0.5 * (0.9 - R.str)), 0.5, 4), 0.0005, 0.4), bad = Math.min(0.45, 0.2 + 0.35 * Math.max(0, d.vol - 0.2));
  for (let y = 0; y < n; y++) {
    const B = t.amt * (1 - (1 - t.balloon) * (y + 0.5) / n), k = Math.exp(-(y + 0.5) / 2), V = (d.val * k + Math.min(d.vs[Math.min(y, d.vs.length - 1)], d.val * 1.1) * (1 - k)), z = B / t.amt; // today's price drifts back to the long-run value
    el += Math.max(0.08, 1 - V * (1 - bad * 0.8) / B) * z; ul += Math.max(0.1, 1 - V * (1 - bad - 0.18) / B) * z; w += z;
  }
  const ball = t.amt * t.balloon / Math.max(1, 0.75 * d.vs[Math.min(n, d.vs.length - 1)]);
  return { el: pd * el / w * 100, cap: 12 * Math.min(0.7, 1.6 * Math.sqrt(pd)) * ul / w, ball: 1.6 * (1.35 - d.a) * Math.max(0, ball - 0.45) + 0.05 * n, pd, base: R.base, str: R.str };
};
CR.riskSum = (d, t) => { const r = CR.risk(d, t); return r.el + r.cap + r.ball; };

// share of requests for a covenant waiver a lender grants: the credit profile and the state of the credit market decide
CR.waiverP = G => { const c = CR.company(G, { calm: true }); return clamp(0.1 + c.score / 100 + 0.25 * (CR.credit(G).a - 0.4), 0.1, 0.95); };
})();
