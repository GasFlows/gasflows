// Charter-party terms for period charters. A period enquiry is a time charter or a bareboat charter. Hire can be
// fixed, linked to the spot index of the ship type (optionally with a floor, or with a floor and a ceiling), or a
// base plus a share of the market above it. Clauses: indexation of the running-cost element, hell-and-high-water
// (hire payable whatever happens) and the charterer's option to extend. What a charterer asks for, and what it will
// accept, depends on what kind of company it is, its credit and the state of the market. Every set of terms is
// valued as a fixed daily hire with the same worth, so offers of different shapes can be compared and countered.
(function () {
const SG = window.SG, M = SG.Market, E = SG.E, clamp = SG.clamp, K = 1000, YR = 365.25;
const r = G => SG.rand(G), rn = G => SG.randn(G);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const r250 = v => Math.round(v / 250) * 250;
const usd = v => '$' + Math.round(v).toLocaleString('en-US');
const yt = y => y >= 1 ? `${y} year${y > 1 ? 's' : ''}` : `${Math.round(y * 12)} months`;
const CP = SG.CP = {};

CP.H = {
  fixed: { name: 'Fixed hire', tip: 'One daily rate for the whole period: certain income, no share of a rising market.' },
  index: { name: 'Index-linked', tip: 'Hire is a percentage of the spot index for the ship type, reset every hire period: earnings follow the market up and down.' },
  floor: { name: 'Index with a floor', tip: 'Index-linked, but never below the floor: the owner keeps the upside and is protected in a slump.' },
  collar: { name: 'Index with floor and ceiling', tip: 'Index-linked between a floor and a ceiling: the owner gives up the peaks in exchange for protection.' },
  ps: { name: 'Base plus profit share', tip: 'A low guaranteed base hire plus a share of the index above the base.' },
};
CP.KIND = { major: 'oil major', noc: 'national oil company', trader: 'trading house', refiner: 'refiner', miner: 'mining company', agri: 'grain house',
  utility: 'utility', steel: 'steel mill', operator: 'ship operator', chemco: 'chemical producer', portfolio: 'LNG portfolio player', liner: 'container line' };
const INDEX_SEGS = ['dry', 'crude', 'product', 'lpg'];
// how readily each kind of charterer takes ships on index-linked hire (operators and traders match it with cargo sold at index)
const IDXK = { operator: 1, trader: 0.9, miner: 0.8, steel: 0.7, agri: 0.6, major: 0.5, refiner: 0.45, utility: 0.35, noc: 0.25 };
const PSK = ['major', 'refiner', 'trader', 'noc', 'miner', 'steel', 'operator'];
const ESCK = ['utility', 'portfolio', 'noc', 'major', 'liner', 'chemco'];
const HHWK = ['major', 'noc', 'utility', 'portfolio', 'liner', 'chemco', 'miner', 'steel'];
const BBK = { operator: 0.18, liner: 0.18, portfolio: 0.12, noc: 0.12, utility: 0.08, steel: 0.08, refiner: 0.05, miner: 0.04, chemco: 0.04, trader: 0.02, major: 0.02, agri: 0.01 };
const RANK = { AA: 5, A: 4, BBB: 3, BB: 2, B: 1 };
const INFL = 0.025; // expected yearly rise in running costs

// ---------- the market ----------
// strong: one-year hire well above its long-run level; weak: well below. dir < 1: three-year hire below six-month hire (rates expected to fall)
CP.regime = (G, cls) => {
  const q = G.mk.cur[cls], x = q.tc1 / q.lr, dir = M.tc(G, cls, 3) / M.tc(G, cls, 0.5);
  return { x, dir, k: x >= 1.25 ? 'strong' : x <= 0.8 ? 'weak' : 'normal' };
};
CP.mood = (G, cls) => {
  const g = CP.regime(G, cls), idx = INDEX_SEGS.includes(SG.CLASS[cls].seg);
  const lvl = g.k === 'strong' ? 'Strong market' : g.k === 'weak' ? 'Weak market' : 'Balanced market';
  const view = g.dir < 0.9 ? 'three-year hire is below six-month hire, so the market expects rates to fall' : g.dir > 1.1 ? 'three-year hire is above six-month hire, so the market expects rates to rise' : 'short and long period rates are close';
  const what = g.k === 'strong' ? `Charterers avoid locking in fixed hire at these levels and prefer short periods${idx ? '; index-linked hire, often with a ceiling, is common' : ''}. They rarely ask for extension options, and the best names will sign a hell-and-high-water clause to secure a ship.`
    : g.k === 'weak' ? `Charterers hold the cards: they want long periods at low fixed hire and extension options${idx ? ', and some offer a low base plus a profit share' : ''}. Floors and unconditional hire clauses are hard to get.`
    : `Mostly fixed hire${idx ? ', with some index-linked deals' : ''}; extension options are negotiable.`;
  return { k: g.k, lvl, view, what, x: g.x };
};

// ---------- pricing ----------
// standard normal distribution and Black's formula for options on the index (undiscounted)
const N = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
const call = (F, X, v) => { if (X <= 0) return F - X; if (v <= 1e-9 || F <= 0) return Math.max(0, F - X); const s = Math.sqrt(v), d1 = (Math.log(F / X) + v / 2) / s; return F * N(d1) - X * N(d1 - s); };
const put = (F, X, v) => call(F, X, v) - F + X;
const vAt = (cls, t) => { const s = M.volAt(cls, t); return s * s; };
// expected spot index ($/day), month by month
const fwd = (G, cls, k0, n) => { const a = []; for (let k = k0; k < k0 + n; k++) a.push(M.forward(G, cls, k, k) / 1.01 * K); return a; };
const escAvg = yrs => { let s = 0; for (let j = 0; j < Math.ceil(yrs - 1e-9); j++) s += Math.min(1, yrs - j) * (Math.pow(1 + INFL, j) - 1); return s / yrs; };
CP.opex0 = (G, cls) => r250(CP.bbCost(G, cls));
CP.bbCost = (G, cls) => SG.CLASS[cls].run * E.idx(G) * 1.08; // running costs of a ship in mid-life
// fixed market hire for a period: time charter, or bareboat (time-charter hire less running costs, management and a risk margin)
CP.mkt = (G, cls, type, yrs) => { const tc = M.tc(G, cls, yrs) * K; return type === 'bb' ? Math.max(1000, (tc - CP.bbCost(G, cls)) * 0.95) : tc; };

// hire at a given level of the spot index, before cost indexation
CP.hireAt = (t, I) => t.h === 'fixed' ? t.rate : t.h === 'ps' ? t.base + t.share * Math.max(0, I - t.base)
  : Math.min(t.h === 'collar' ? t.cap : Infinity, Math.max(t.h === 'index' ? 0 : t.floor, t.pct * I));
const expHire = (t, F, v) => t.h === 'fixed' ? t.rate : t.h === 'ps' ? t.base + t.share * call(F, t.base, v)
  : t.pct * F + (t.h === 'index' ? 0 : put(t.pct * F, t.floor, v)) - (t.h === 'collar' ? call(t.pct * F, t.cap, v) : 0);

CP.optYrs = yrs => yrs <= 1 ? yrs : yrs <= 3 ? 1 : yrs <= 5 ? 2 : Math.round(yrs / 2);
// what an option to extend at a set rate is worth to the charterer, per day of the firm period
// the period hire the market expects for the option period, which starts when the firm period ends
CP.fwdRate = (G, cls, type, yrs, oy) => {
  const k0 = Math.round(yrs * 12), n = Math.max(1, Math.round(oy * 12));
  const F = mean(fwd(G, cls, k0, n)) * (1 - 0.012 * Math.max(0, oy - 1));
  return Math.max(500, type === 'bb' ? (F - CP.bbCost(G, cls) * Math.pow(1 + INFL, yrs)) * 0.95 : F);
};
CP.optValue = (G, cls, type, yrs, o) => call(CP.fwdRate(G, cls, type, yrs, o.yrs), o.rate, vAt(cls, Math.round(yrs * 12)) * 0.5) * o.yrs / yrs;
// The worth of a set of terms over a period. fe: as a fixed daily hire (risk-adjusted: an owner accepts a little
// less for certainty, as period rates show); mu: expected average hire; lo, hi: average hire if the market
// turns out weak or strong (1 year in 10 each); opt: value of the charterer's extension option; hhw: value of the clause.
CP.price = (G, cls, type, yrs, t) => {
  const n = Math.max(1, Math.round(yrs * 12));
  let fe, mu, lo, hi, ilo, ihi, iavg;
  if (t.h === 'fixed') fe = mu = lo = hi = t.rate;
  else {
    const F = fwd(G, cls, 0, n), avg = mean(F), tf = M.tc(G, cls, yrs) * K / avg;
    let s = 0, u = 0, vb = 0;
    for (let k = 0; k < n; k++) { const v = vAt(cls, k + 0.5); s += expHire(t, F[k] * tf, v); u += expHire(t, F[k], v); vb += v; }
    fe = s / n; mu = u / n;
    const sd = Math.sqrt(vb / n * 0.5); // the average over the period moves less than any single month
    lo = CP.hireAt(t, avg * Math.exp(-1.2816 * sd)); hi = CP.hireAt(t, avg * Math.exp(1.2816 * sd));
    ilo = avg * Math.exp(-1.2816 * sd); ihi = avg * Math.exp(1.2816 * sd); iavg = avg;
  }
  if (t.esc) { const x = (t.opex0 ?? CP.opex0(G, cls)) * escAvg(yrs); fe += x; mu += x; lo += x; hi += x; }
  const opt = t.opt ? CP.optValue(G, cls, type, yrs, t.opt) : 0;
  const hhw = t.hhw ? (type === 'bb' ? 0.02 : 0.035) * fe : 0; // off-hire it removes, and a stronger claim if the charterer wants out
  return { fe, mu, lo, hi, opt, hhw, own: fe - opt + hhw, ilo, ihi, iavg };
};

// ---------- what the counterparty makes of an offer ----------
// Charterer (the player offers a ship): what the deal costs it, as fixed hire, adjusted for the structures it prefers.
CP.score = (G, o, t) => {
  const p = CP.price(G, o.cls, o.type, o.yrs, t);
  let x = p.fe + p.hhw * 1.25 - p.opt;
  x /= (o.pref && o.pref[t.h]) || 1;
  if (o.want && o.want.opt && !t.opt) x /= 0.99;
  return x;
};
// Owner (the player charters a ship in): what the deal is worth to it.
CP.scoreIn = (G, o, t) => { const p = CP.price(G, o.cls, 'tc', o.yrs, t); return (p.fe - p.opt) * ((o.pref && o.pref[t.h]) || 1); };
const KNOB = { fixed: 'rate', index: 'pct', floor: 'pct', collar: 'pct', ps: 'base' };
// the same terms with the main number (hire, share of the index, or base) moved until the counterparty scores them at `target`
CP.solve = (G, o, t, target, fn = CP.score) => {
  const k = KNOB[t.h], u = JSON.parse(JSON.stringify(t));
  let lo = k === 'pct' ? 0.3 : 0, hi = k === 'pct' ? 2 : o.mkt * 4 + 20000;
  for (let i = 0; i < 36; i++) { const mid = (lo + hi) / 2; u[k] = mid; if (fn(G, o, u) < target) lo = mid; else hi = mid; }
  u[k] = k === 'pct' ? Math.round((lo + hi) / 2 * 200) / 200 : r250((lo + hi) / 2);
  return u;
};
// terms of structure h worth the same to the counterparty as `from` (or the market, without `from`)
CP.make = (G, o, h, from, fn = CP.score) => {
  const tc = CP.mkt(G, o.cls, 'tc', o.yrs), op = CP.opex0(G, o.cls), u = { h, hhw: !!(from && from.hhw), esc: false, opt: null };
  if (h === 'fixed') { u.rate = o.mkt; u.esc = !!(from && from.esc); u.opt = from && from.opt ? Object.assign({}, from.opt) : null; }
  else if (h === 'ps') { u.base = r250(tc * 0.7); u.share = 0.5; }
  else { u.pct = 1; if (h !== 'index') u.floor = r250(Math.max(0.55 * tc, 0.8 * op)); if (h === 'collar') u.cap = r250(Math.max(1.6 * tc, u.floor * 1.5)); }
  return CP.solve(G, o, u, from ? fn(G, o, from) : o.mkt, fn);
};
// why a set of terms cannot be offered, or null
CP.check = (o, t) => {
  if (!o.ok[t.h]) return o.no[t.h] || 'Not available';
  if (t.hhw && !o.ok.hhw) return o.no.hhw;
  if (t.esc && (!o.ok.esc || t.h !== 'fixed')) return o.no.esc || 'Cost indexation goes with fixed hire';
  if (t.opt && t.h !== 'fixed') return 'Extension options are agreed with fixed hire';
  if (t.opt && !o.ok.opt) return o.no.opt;
  if (t.h === 'fixed' && !(t.rate > 0)) return 'Enter a hire';
  if (t.pct != null && t.h !== 'fixed' && t.h !== 'ps' && !(t.pct >= 0.5 && t.pct <= 1.5)) return 'The share of the index must be between 50% and 150%';
  if ((t.h === 'floor' || t.h === 'collar') && !(t.floor > 0)) return 'Enter a floor';
  if (t.h === 'collar' && !(t.cap > t.floor * 1.1)) return 'The ceiling must be at least 10% above the floor';
  if (t.h === 'ps' && !(t.base > 0 && t.share >= 0.2 && t.share <= 0.8)) return 'Enter a base hire and an owner\'s share between 20% and 80%';
  if (t.opt && !(t.opt.rate > 0)) return 'Enter the hire for the option period';
  return null;
};
CP.TIP = {
  esc: 'The running-cost part of the hire rises every year with cost inflation, as in long LNG and container charters.',
  hhw: 'Hire is payable whatever happens: no off-hire deductions, and the charterer has no ground to walk away from a high rate.',
  opt: 'The charterer may extend at a set hire. It will if the market is higher by then, so the option costs the owner.',
};
CP.describe = (t, short) => {
  let s = t.h === 'fixed' ? `${usd(t.rate)}/day` : t.h === 'ps' ? `${usd(t.base)}/day base + ${Math.round(t.share * 100)}% of the index above it`
    : `${(t.pct * 100).toFixed(1).replace(/\.0$/, '')}% of the spot index` + (t.h !== 'index' ? `, floor ${usd(t.floor)}` : '') + (t.h === 'collar' ? `, ceiling ${usd(t.cap)}` : '');
  if (short) return s;
  const x = [];
  if (t.esc) x.push('running costs indexed'); if (t.hhw) x.push('hell and high water'); if (t.opt) x.push(`option ${yt(t.opt.yrs)} more at ${usd(t.opt.rate)}/day`);
  return s + (x.length ? ' · ' + x.join(' · ') : '');
};

// ---------- enquiries ----------
E.mkTcEnq = (G, cls) => {
  const c = SG.CLASS[cls], seg = c.seg, ch = E.chartererFor(G, c, true), g = CP.regime(G, cls), rk = RANK[ch.rating] || 2;
  const type = r(G) < (BBK[ch.kind] || 0.05) * (g.k === 'strong' ? 1.4 : g.k === 'weak' ? 0.5 : 1) ? 'bb' : 'tc';
  const periods = type === 'bb' ? (seg === 'lng' ? [5, 7, 10] : seg === 'box' ? [3, 5, 7, 10] : [3, 5, 7]) : seg === 'lng' ? [0.5, 1, 2, 3, 5, 7, 10] : seg === 'box' ? [0.25, 0.5, 1, 2, 3, 5] : [0.25, 0.5, 1, 2, 3, 5];
  // charterers ask for long periods while hire is cheap, short ones at the top of the market
  const yrs = SG.wpick(G, periods, y => g.k === 'strong' ? 1 / (1 + y / 2) : g.k === 'weak' ? 0.5 + y / 3 : 1);
  const who = ch.name, fr = INDEX_SEGS.includes(seg) ? (IDXK[ch.kind] || 0) : 0;
  const ok = { fixed: true, opt: true }, no = {};
  const deny = (k, why) => { ok[k] = false; no[k] = why; };
  const FLOAT = ['index', 'floor', 'collar', 'ps'];
  if (type === 'bb') FLOAT.forEach(k => deny(k, 'Bareboat hire is a fixed amount: the charterer runs the ship and carries the market risk.'));
  else if (!INDEX_SEGS.includes(seg)) FLOAT.forEach(k => deny(k, seg === 'lng' ? 'LNG carriers are chartered on fixed hire: there is no liquid spot index to link to.' : seg === 'box' ? 'Container lines charter ships on fixed hire.' : 'Chemical tankers are chartered on fixed hire.'));
  else if (yrs < 0.5) FLOAT.forEach(k => deny(k, 'Charters under six months are fixed at a flat rate.'));
  else {
    if (fr >= 0.4) { ok.index = ok.collar = true; if (g.k === 'weak' && fr < 0.8) deny('floor', `${who} will not give a floor while the market is this weak.`); else ok.floor = true; }
    else ['index', 'floor', 'collar'].forEach(k => deny(k, `As a ${CP.KIND[ch.kind] || ch.kind}, ${who} takes period ships on fixed hire only.`));
    if (!PSK.includes(ch.kind)) deny('ps', `${who} does not do profit-sharing deals.`);
    else if (yrs < 1) deny('ps', 'Profit sharing is used for charters of a year or more.');
    else if (g.k === 'strong') deny('ps', 'Nobody offers a profit share in a strong market: the charterer would give away the upside.');
    else ok.ps = true;
  }
  if (type === 'bb') deny('esc', 'Under a bareboat charter the charterer pays the running costs.');
  else if (yrs < 3) deny('esc', 'Only charters of three years or more index the running-cost element.');
  else if (seg === 'lng' || seg === 'box' || ESCK.includes(ch.kind)) ok.esc = true;
  else deny('esc', `${who} wants a flat hire with no escalation.`);
  if (type === 'bb') {
    if (rk < 2) deny('hhw', `${who} is too weak a credit to sign an unconditional hire obligation.`);
    else if (g.k === 'weak' && rk < 4) deny('hhw', 'With ships this cheap, charterers will not sign an unconditional hire obligation.');
    else ok.hhw = true;
  } else if (yrs < 2) deny('hhw', 'Only charters of two years or more carry a hell-and-high-water clause.');
  else if (g.k !== 'strong') deny('hhw', 'Charterers accept a hell-and-high-water clause on a time charter only when ships are scarce.');
  else if (rk < 3 || !HHWK.includes(ch.kind)) deny('hhw', `${who} does not sign unconditional hire obligations.`);
  else ok.hhw = true;
  if (ch.kind === 'trader' && yrs >= 3) deny('opt', `${who} manages a trading book and does not want options on long periods.`);

  // what the charterer asks for
  let h = 'fixed';
  if (ok.index && r(G) < fr * (g.k === 'strong' ? 0.55 : g.k === 'normal' ? 0.3 : 0.12)) h = g.k === 'strong' && r(G) < 0.45 ? 'collar' : 'index';
  if (h === 'fixed' && ok.ps && r(G) < (g.k === 'weak' ? 0.35 : 0.1)) h = 'ps';
  if ((h === 'index' || h === 'collar') && g.k === 'strong' && fr >= 0.8) deny('fixed', `${who} will not lock in a fixed rate at the top of the market: index-linked hire only.`);
  const pref = { fixed: 1, index: 1, floor: 1, collar: 1, ps: 1 };
  if (h === 'fixed') { pref.index = pref.floor = pref.collar = g.k === 'weak' ? 0.965 : g.k === 'normal' ? 0.985 : 1; pref.ps = 0.985; }
  else if (h === 'ps') { pref.fixed = 0.99; pref.index = pref.floor = pref.collar = 0.98; }
  else { pref.fixed = g.k === 'strong' ? 0.95 : 0.98; pref.ps = 0.98; if (h === 'collar') pref.index = pref.floor = 0.985; }
  pref.floor *= 0.985; // a floor is the owner's insurance: charterers want a little more for it than its fair value
  for (const k in pref) pref[k] *= 1 + 0.008 * rn(G);
  const mkt = CP.mkt(G, cls, type, yrs);
  const o = { id: E.uid(G), cls, ch: ch.name, rating: ch.rating, kind: ch.kind, type, yrs, mkt, ok, no, pref, mood: g.k,
    exp: G.day + Math.round(5 + 10 * r(G)), deliv: G.day + Math.round(5 + 25 * r(G)), rounds: 0, counter: null, comm: type === 'bb' ? 0.0125 : 0.05 };
  const want = CP.make(G, o, h);
  o.ask = mkt * (0.9 + 0.05 * r(G)); o.lim = mkt * clamp(1.03 + 0.04 * rn(G), 0.95, 1.14);
  // an option period is priced a step above the firm period
  if (h === 'fixed' && ok.opt && r(G) < (g.k === 'weak' ? 0.6 : g.k === 'normal' ? 0.35 : 0.12)) { const oy = CP.optYrs(yrs); want.opt = { yrs: oy, rate: r250(Math.max(o.ask, CP.fwdRate(G, cls, type, yrs, oy)) * (1.03 + 0.04 * r(G))) }; }
  if (h === 'fixed' && ok.esc && r(G) < (seg === 'lng' ? 0.7 : 0.3)) want.esc = true;
  if (type === 'bb' && ok.hhw && r(G) < 0.6) want.hhw = true;
  o.want = CP.solve(G, o, want, o.ask);
  if (o.want.opt && o.want.opt.rate < o.want.rate) { want.opt.rate = r250(o.want.rate * 1.03); o.want = CP.solve(G, o, want, o.ask); }
  return o;
};
// enquiries saved before charter terms existed: plain fixed-hire time charters
CP.upgrade = o => {
  if (o.want) return o;
  const plain = 'This enquiry is for plain fixed hire.';
  o.type = 'tc'; o.want = { h: 'fixed', rate: r250(o.ask), hhw: false, esc: false, opt: null }; o.ok = { fixed: true, opt: true };
  o.no = { index: plain, floor: plain, collar: plain, ps: plain, esc: plain, hhw: plain }; o.pref = { fixed: 1 };
  return o;
};
// charter-in offers: owners decide whether they take index-linked hire or give the player an extension option
CP.inTerms = (G, o) => {
  if (o.ok) return o;
  const c = SG.CLASS[o.cls], g = CP.regime(G, o.cls), ok = { fixed: true }, no = {};
  const deny = (k, why) => { ok[k] = false; no[k] = why; };
  if (!INDEX_SEGS.includes(c.seg)) deny('index', 'Ships of this type are chartered on fixed hire.');
  else if (o.yrs < 0.5) deny('index', 'Charters under six months are fixed at a flat rate.');
  else if (g.k === 'strong') deny('index', 'Owners want to lock in fixed hire at the top of the market.');
  else ok.index = true;
  if (g.k === 'strong') deny('opt', 'Owners give no extension options while ships are scarce.'); else ok.opt = true;
  ['floor', 'collar', 'ps'].forEach(k => deny(k, 'Not offered on charter-in deals here.'));
  deny('hhw', 'Not offered on charter-in deals here.'); deny('esc', 'Not offered on charter-in deals here.');
  o.ok = ok; o.no = no; o.mood = g.k; o.pref = { fixed: 1, index: g.k === 'weak' ? 1.005 : 0.99 }; o.type = 'tc';
  return o;
};

// ---------- fixing and running a period charter ----------
E.fixTC = (G, s, o, t) => {
  const ch = SG.Rivals.client(G, o.ch) || { kind: 'trader' }, bb = o.type === 'bb';
  if (typeof t === 'number') t = { h: 'fixed', rate: t };
  t = JSON.parse(JSON.stringify(t)); if (t.esc) t.opex0 = t.opex0 ?? CP.opex0(G, s.cls);
  const vr = SG.BR.vet(G, s, o.ch, E.vettingRisk(G, s, ch.kind, E.cls(s).seg)) * (bb ? 0.4 : 0.8);
  s.pendingFix = { o, t, rate: CP.hireAt(t, G.mk.cur[s.cls].spot * K), subsDay: G.day + 2, vr, kind: 'tc', bb };
  E.news(G, `${s.name} fixed on subjects`, `${yt(o.yrs)} ${bb ? 'bareboat' : 'time'} charter to ${o.ch}: ${CP.describe(t)}. Subject to inspection${vr > 0.05 ? ' and vetting' : ''}.`, 'co', s.id);
  return { ok: true };
};
E.startTC = (G, s, o, rate, bb, t) => {
  G.tcEnq = G.tcEnq.filter(x => x !== o);
  const start = Math.max(G.day, s.offUntil || G.day);
  t = t || { h: 'fixed', rate }; if (t.esc) t.i0 = E.idx(G);
  s.emp = { type: bb ? 'bb' : 'tc', ch: o.ch, rate: CP.hireAt(t, G.mk.cur[s.cls].spot * K), t, start, end: Math.round(start + o.yrs * YR), nextPay: start, comm: bb ? 0.0125 : o.comm, yrs: o.yrs };
  E.news(G, `${s.name} delivered on ${bb ? 'bareboat' : 'time'} charter`, `${yt(o.yrs)} to ${o.ch}: ${CP.describe(t)}.`, 'co', s.id);
  if (s.voy && s.voy.kind === 'trade') s.voy = null;
  // a ship still on another voyage (e.g. to dry dock) starts trading for the charterer when that voyage ends
  if (!s.voy) E.tradeLoop(G, s);
};
E.bbRate = (G, s, yrs) => Math.max(1000, (M.tc(G, s.cls, yrs) * K - E.runCosts(G, s, true).total) * 0.95);
// hire due now under a contract's terms ($/day); running costs indexed once a year on the anniversary
CP.hireNow = (G, cls, e) => {
  const t = e.t; if (!t) return e.rate;
  let h = CP.hireAt(t, G.mk.cur[cls].spot * K);
  if (t.esc && t.i0) { const y = Math.floor((G.day - e.start) / YR); if (e.escY !== y) { e.escY = y; e.escI = E.idx(G); } h += t.opex0 * (e.escI / t.i0 - 1); }
  return h;
};
// how hard the charter squeezes the charterer: hire against what it can earn with the ship today. Fixed hire far above
// the spot market is what breaks charterers in a slump; index-linked hire moves with their earnings.
CP.strain = (G, s, e) => { const sp = G.mk.cur[s.cls].spot * K, m = e.type === 'bb' ? sp - CP.bbCost(G, s.cls) : sp; return Math.pow(clamp(e.rate / Math.max(500, m), 0.6, 3), 1.2); };
const CRED = { AA: 0.15, A: 0.35, BBB: 0.8, BB: 1.4, B: 2.2 }, KEEP = { AA: 0.9, A: 0.8, BBB: 0.6, BB: 0.45, B: 0.3 };
// daily: the charterer's option near the end, and requests to cut hire that has drifted far above the market
CP.day = (G, s, e) => {
  if (e.t && e.t.opt && !e.optDone && G.day >= e.end - 30) {
    e.optDone = true; const o = e.t.opt, m = CP.mkt(G, s.cls, e.type, o.yrs);
    if (m > o.rate * (0.97 + 0.06 * r(G)) && !SG.Rivals.gone(G, e.ch)) {
      e.end = Math.round(e.end + o.yrs * YR); e.yrs += o.yrs; e.t = Object.assign({}, e.t, { h: 'fixed', rate: o.rate, opt: null });
      E.news(G, `${e.ch} declares its option on ${s.name}`, `She stays on charter ${yt(o.yrs)} more at ${usd(o.rate)}/day; market hire for that period is about ${usd(m)}/day.`, 'co', s.id);
    } else E.news(G, `${e.ch} lets its option on ${s.name} lapse`, `Market hire for ${yt(o.yrs)} is about ${usd(m)}/day against the option rate of ${usd(o.rate)}/day. She will be redelivered on ${SG.fmtDate(e.end)}.`, 'co', s.id);
  }
  if (SG.ymd(G.day).day !== 1) return;
  const left = e.end - G.day; if (left < 120 || (e.renegAt && G.day - e.renegAt < 365)) return;
  const ch = SG.Rivals.client(G, e.ch); if (!ch) return;
  const yl = Math.max(0.25, left / YR), m = CP.mkt(G, s.cls, e.type, yl);
  // what the charter is expected to pay over its remaining period, against the market for that period
  const val = e.t && e.t.h !== 'fixed' ? CP.price(G, s.cls, e.type, yl, e.t).fe : e.rate, ratio = val / Math.max(500, m);
  if (ratio < 1.4) return;
  const q = G.mk.cur[s.cls], hhw = !!(e.t && e.t.hhw);
  if (r(G) >= 0.04 * (ratio - 1.3) * (CRED[ch.rating] || 1) * (q.spot < 0.6 * q.lr ? 1.5 : 1) * M.fx(G).def * (hhw ? 0.25 : 1)) return;
  e.renegAt = G.day;
  E.decide(G, s, 'reneg', { ch: e.ch, rate: val, cut: r250((val + m) / 2), mkt: m, hhw, months: Math.round(left / 30.4) });
};
E.renegResolve = (G, s, p, opt) => {
  const e = s.emp; if (!e || e.ch !== p.ch) return;
  if (opt === 'cut') {
    const t = e.t || { h: 'fixed', rate: e.rate };
    if (t.h === 'fixed') t.rate = p.cut; else if (t.h === 'ps') t.base = Math.min(t.base, p.cut); else if (t.floor) t.floor = Math.min(t.floor, p.cut);
    e.t = t; e.rate = CP.hireNow(G, s.cls, e); G.co.rep = Math.min(100, G.co.rep + 1); SG.BR.shift(G, p.ch, 9, 'Hire cut agreed', s);
    E.news(G, `${s.name}: hire cut agreed`, `${p.ch} now pays ${CP.describe(t, true)} for the rest of the charter.`, 'co', s.id);
    return;
  }
  SG.BR.shift(G, p.ch, -6, 'Hire cut refused', s);
  const ch = SG.Rivals.client(G, p.ch), keep = p.hhw ? 0.92 : (KEEP[ch ? ch.rating : 'BB'] ?? 0.5);
  if (r(G) < keep) { E.news(G, `${p.ch} keeps paying`, `${s.name}'s charter continues on the agreed terms.`, 'co', s.id); return; }
  const award = (p.hhw ? 0.5 : 0.25) * Math.max(0, p.rate - p.mkt) * Math.max(0, e.end - G.day);
  E.book(G, 'hire', award); s.pnl.rev += award; E.sl(G, s, 'hire', award);
  E.alert(G, `${p.ch} redelivers ${s.name} early`, `The charterer walked away. ${p.hhw ? 'Under the hell-and-high-water clause' : 'In arbitration'} you recover ${award >= 1e6 ? '$' + (award / 1e6).toFixed(1) + 'm' : usd(award / 1e3) + 'k'} in damages.`, s.id, true);
  e.end = G.day; E.redeliver(G, s);
};
// charter-in: the player's own option near the end
CP.inDay = (G, s) => {
  const h = s.hire, o = h.t && h.t.opt; if (!o || h.optDone || G.day < h.end - 30) return;
  h.optDone = true;
  E.decide(G, s, 'cinOpt', { owner: h.owner, yrs: o.yrs, rate: o.rate, mkt: CP.mkt(G, s.cls, 'tc', o.yrs), end: h.end });
};
E.cinOptResolve = (G, s, p, opt) => {
  if (!s.hire || opt !== 'declare') { E.news(G, `Option on ${s.name} not declared`, `She goes back to ${p.owner} on ${SG.fmtDate(p.end)}.`, 'co', s.id); return; }
  s.hire.end = Math.round(s.hire.end + p.yrs * YR); s.hire.t = { h: 'fixed', rate: p.rate, opt: null }; s.hire.rate = p.rate;
  E.news(G, `Option on ${s.name} declared`, `You keep her ${yt(p.yrs)} more at ${usd(p.rate)}/day.`, 'co', s.id);
};
// a running charter against today's market for the rest of its period ($), for the ship's value
const mv = new WeakMap();
CP.mtm = (G, s) => {
  const e = s.emp, T = (e.end - G.day) / YR; if (T <= 0) return 0;
  const hit = mv.get(e); if (hit && hit[0] === G.day) return hit[1];
  const t = e.t, yrs = Math.max(0.25, T);
  let net;
  if (!t || (t.h === 'fixed' && !t.esc && !(t.opt && !e.optDone))) {
    const mkt = M.tc(G, s.cls, yrs) * K;
    net = e.type === 'bb' ? e.rate - (mkt - E.runCosts(G, s, true).total) : e.rate - mkt;
  } else {
    const u = Object.assign({}, t);
    if (t.esc && t.i0) { const f = (e.escI || t.i0) / t.i0; if (u.h === 'fixed') u.rate = t.rate + t.opex0 * (f - 1); u.opex0 = t.opex0 * f; }
    if (e.optDone) u.opt = null;
    const p = CP.price(G, s.cls, e.type, yrs, u);
    net = p.fe - p.opt - CP.mkt(G, s.cls, e.type, yrs);
  }
  const v = net * 355 * T * (t && t.hhw ? 0.95 : 0.85);
  mv.set(e, [G.day, v]);
  return v;
};
})();
