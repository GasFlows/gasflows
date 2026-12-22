// Ship finance term sheets. Banks, leasing houses and credit funds quote on the ships offered as security, and the
// player negotiates the terms a ship finance term sheet settles: amount, margin, floating or fixed interest, upfront
// fee, term, balloon, minimum security cover, cash sweep, minimum liquidity, prepayment fee and dividend limit.
// Every set of terms is turned into one number, the lender's surplus: what it earns a year on the loan (margin and
// fees) less what it wants for the risk of these terms, in percentage points. So terms can be traded for each other.
// Whether a lender quotes at all, how much it lends and what risk costs come from its credit desk (credit.js): it rates
// the company, assesses the market and forecasts the ships' earnings against the debt service.
// A lender's mood (how far it will move, whether it walked out) lasts a quarter: asking again does not reroll it.
(function () {
const SG = window.SG, E = SG.E, clamp = SG.clamp, MIL = 1e6, YR = 365.25;
const r = G => SG.rand(G), rn = G => SG.randn(G);
const TS = SG.TS = {};
const up05 = v => Math.ceil(v * 20 - 1e-6) / 20;
const pc = (v, d = 0) => (v * 100).toFixed(d) + '%';
const $m = v => '$' + (v / MIL).toFixed(1) + 'm';
const liqm = v => '$' + +(v / MIL).toFixed(2) + 'm';
TS.VALID = 30; TS.MOOD = 91; TS.PPF_Y = 3;

// kind: bank, lease (sale and leaseback) or fund. ltv and mg shift the market's terms; age: oldest average age it lends
// on; min: lowest company score it accepts; mk: lowest market score; tc: how far it discounts ship prices above their
// long-run level; end: oldest age at maturity; term: usual, tmax: longest; vmc: usual minimum cover; from, to: years active.
TS.L = [
  { n: 'Nordic Ship Bank', min: 52, mk: 42, tc: 0.8, kind: 'bank', ltv: -0.03, mg: -0.15, age: 12, end: 18, term: 5, tmax: 7, vmc: 1.35, liq: 0.5, div: true, x: 'A conservative relationship bank: low margins, strict covenants, modern ships.' },
  { n: 'Hanseatic Landesbank', min: 42, mk: 28, tc: 0.35, kind: 'bank', ltv: 0.03, mg: 0, age: 15, end: 21, term: 6, tmax: 9, vmc: 1.25, liq: 0.25, div: false, to: 2018, x: 'A regional state bank that lends generously against ships.' },
  { n: 'Pacific Maritime Bank', min: 47, mk: 36, tc: 0.6, kind: 'bank', ltv: 0, mg: 0, age: 12, end: 20, term: 7, tmax: 10, vmc: 1.3, liq: 0.5, div: false, x: 'Prefers modern ships and longer terms with smaller balloons.' },
  { n: 'Banque Méditerranée', min: 46, mk: 36, tc: 0.6, kind: 'bank', ltv: 0, mg: 0.05, age: 15, end: 20, term: 5, tmax: 7, vmc: 1.3, liq: 0.5, div: false, x: 'A large shipping lender with middle-of-the-road terms.' },
  { n: 'Hellenic Credit', min: 40, mk: 28, tc: 0.5, kind: 'bank', ltv: -0.05, mg: 0.3, age: 17, end: 22, term: 4, tmax: 6, vmc: 1.25, liq: 0.25, div: false, x: 'Knows owners personally and lends on older ships, for less money and more margin.' },
  { n: 'Lion City Bank', min: 45, mk: 34, tc: 0.6, kind: 'bank', ltv: 0, mg: 0, age: 15, end: 20, term: 5, tmax: 8, vmc: 1.3, liq: 0.5, div: true, x: 'Trade-minded: likes ships with period charters.' },
  { n: 'Bohai Financial Leasing', min: 36, mk: 20, tc: 0.4, kind: 'lease', ltv: 0, mg: 0, age: 18, end: 25, term: 8, tmax: 12, vmc: 1.1, liq: 0, div: false, from: 2006, x: 'Buys the ship and leases her back; you must buy her back at the end.' },
  { n: 'Huaxia Marine Leasing', min: 33, mk: 20, tc: 0.3, kind: 'lease', ltv: 0.03, mg: 0.25, age: 18, end: 25, term: 8, tmax: 10, vmc: 1.1, liq: 0, div: false, from: 2009, x: 'Goes furthest on the amount, at a price.' },
  { n: 'Kobe Operating Lease KK', min: 46, mk: 30, tc: 0.5, kind: 'lease', ltv: -0.04, mg: -0.4, age: 7, end: 18, term: 8, tmax: 10, vmc: 1.15, liq: 0.25, div: false, from: 2006, x: 'Cheap lease money from tax investors, for young ships only.' },
  { n: 'Quarterdeck Ship Credit', min: 22, mk: 0, tc: 0.7, kind: 'fund', ltv: 0.05, mg: 1.3, age: 20, end: 24, term: 4, tmax: 6, vmc: 1.2, liq: 0, div: false, from: 2010, x: 'A private credit fund: quick and flexible, few covenants, expensive money.' },
  { n: 'Lodestone Marine Lending', min: 26, mk: 12, tc: 0.8, kind: 'fund', ltv: 0.02, mg: 1.0, age: 18, end: 23, term: 4, tmax: 5, vmc: 1.2, liq: 0.25, div: false, from: 2013, x: 'A private credit fund that wants its money back soon and charges for early repayment.' },
];
TS.KIND = { bank: 'Bank term loan', lease: 'Sale and leaseback', fund: 'Private credit loan' };
TS.lender = n => TS.L.find(l => l.n === n);

const mood = (G, n) => {
  const M = G.tsm || (G.tsm = {}); let m = M[n];
  if (!m || G.day >= m.till) m = M[n] = { till: G.day + TS.MOOD, room: clamp(0.13 + 0.07 * rn(G), 0, 0.3), sp: 0.08 * rn(G), q: r(G) };
  return m;
};
// loans already secured on these ships: a new loan has to repay them
TS.oldLoans = (G, ids) => G.loans.filter(l => l.ships && l.ships.some(id => ids.includes(id)));
TS.payoff = (G, ids) => TS.oldLoans(G, ids).reduce((a, l) => { const c = E.exitCost(G, l, l.bal, true); return a + l.bal + c.int + c.fee; }, 0);
// why these ships cannot be offered, or null
TS.cannot = (G, ids) => {
  if (!ids.length) return 'Choose at least one ship.';
  const ships = ids.map(id => E.ship(G, id));
  if (ships.some(s => !s || s.own === 'tcin' || s.st === 'sold' || s.st === 'scrapping')) return 'One of the ships is no longer available.';
  const l = TS.oldLoans(G, ids).find(l => l.ships.some(id => !ids.includes(id)));
  return l ? `The loan from ${l.lender} is also secured on other ships: include them all to refinance it.` : null;
};
// ---------- the credit decision ----------
// What each kind of lender asks for: cover of debt service by the ships' forecast earnings, expected and in a downturn,
// how much of the price of risk it charges, its highest loan-to-value ratio, and its margin over a bank's.
const POL = { bank: { cov: 1.2, str: 0.75, w: 1, cap: 0.8, mg: 0 }, lease: { cov: 1.1, str: 0.65, w: 0.8, cap: 0.86, mg: 1.4 }, fund: { cov: 1.0, str: 0.5, w: 0.7, cap: 0.8, mg: 0 } };
const REF = 0.75; // the risk already in the market's margin: a B+ to BB− owner, a normal market, 60% loan-to-value
const SEGN = id => SG.SEGMENTS[SG.CLASS[id].seg].name.replace(/^[A-Z][a-z]/, x => x.toLowerCase());
const stdBal = (o, y) => clamp(1 - y / o.prof, 0, 0.8);
const x2 = v => v.toFixed(2) + ' times';

// one lender's credit decision and opening term sheet, or { err } with the reason it declines
TS.quote = (G, L, ids, C = {}) => {
  const no = err => ({ lender: L.n, kind: L.kind, err }), m = mood(G, L.n), P = POL[L.kind], CR = SG.CR;
  const ships = ids.map(id => E.ship(G, id)), refi = C.refi != null ? C.refi : (C.refi = TS.oldLoans(G, ids).reduce((a, l) => a + l.bal, 0));
  // with bills overdue, such as after a ship was paid for, the lender rates the company as it will stand once the loan is drawn
  const cr = C.cr || (C.cr = CR.credit(G)), due = G.co.cash < 0, co = C.co || (C.co = CR.company(G, { refi, add: due ? Math.max(refi, ships.reduce((a, s) => a + E.value(G, s), 0) * cr.ltv) : refi })), avgAge = ships.reduce((a, s) => a + E.age(G, s), 0) / ships.length;
  if (m.out) return no(`${L.n} broke off talks and will not quote again before ${SG.fmtDate(m.till)}.`);
  const bad = CR.hadTrouble(G, L.n); if (bad) return no(`${L.n} remembers the ${bad.k === 'forced' ? 'forced sale' : 'missed payment'} of ${SG.yearOf(bad.d)} and will not lend to you before ${SG.yearOf(bad.d) + 5}.`);
  if (co.breach && L.kind !== 'fund') return no(`${L.n} does not lend while ${co.breach}.`);
  // your present lender would rather extend than force a sale: it accepts a weaker company and thinner cover
  const inc = TS.oldLoans(G, ids).some(l => l.lender === L.n), min = L.min + 12 * (0.5 - cr.a) - (inc ? 8 : 0);
  if (co.score < min) return no(`${L.n} rates your company ${co.grade} (${Math.round(co.score)} of 100) and wants at least ${Math.round(min)} in this credit market. Weakest point: ${weak(co)}.`);
  if (avgAge > L.age) return no(`${L.n} does not finance ships older than ${L.age} years on average.`);
  const tmax = Math.min(L.tmax, Math.floor(L.end - avgAge)); if (tmax < 2) return no(`${L.n} wants its money back before ships reach ${L.end} years.`);
  const d = Object.assign({}, C.d || (C.d = CR.deal(G, ships, 12)));
  if (d.mk < L.mk + 10 * (0.5 - cr.a) && d.ch < 0.4) return no(`${L.n} is not adding ${SEGN(d.cls)} exposure while it rates that market ${d.word} (${Math.round(d.mk)} of 100), unless most of the ships have period charters.`);
  // the value it lends against: prices above their long-run level count only in part, less so when credit is easy
  const lv = d.val > d.tv ? d.val - (d.val - d.tv) * clamp(L.tc * (1.3 - cr.a), 0, 1) : d.val;
  const ltv0 = (L.kind === 'lease' ? 0.8 : cr.ltv) + L.ltv + (co.score - 58) * 0.002 + Math.max(0, co.score - 85) * 0.003 + (d.mk - 50) * 0.001, ltv = clamp(ltv0, 0.3, P.cap);
  d.sup = d.val > 0 ? co.spare / 3 * clamp(d.val / Math.max(d.val, co.fv), 0, 1) : 0;
  // lenders compete for investment-grade owners: 0.03 points less for every point of score above 85
  const mbase = cr.margin + P.mg + L.mg + m.sp - 0.03 * Math.max(0, co.score - 85) - (L.kind === 'bank' && E.hqGood(G, 'finance') ? 0.1 : 0); d.rate = cr.base + mbase; d.pd = co.pd; d.a = cr.a;
  const o = { id: E.uid(G), day: G.day, lender: L.n, kind: L.kind, val: d.val, ltv, ch: d.ch, tmax, rounds: 0, sc: 0.08, d, base: mbase, grade: co.grade, score: co.score,
    cov: (P.cov + 0.15 * (0.5 - cr.a)) * (inc ? 0.88 : 1), str: (P.str + 0.4 * (0.5 - cr.a)) * (inc ? 0.75 : 1), inc,
    prof: L.kind === 'lease' ? clamp(Math.round(15 - avgAge / 2), 8, 14) : L.kind === 'fund' ? clamp(Math.round(16 - avgAge * 0.6), 7, 14) : clamp(Math.round(18 - avgAge), 8, 15) };
  const termY = Math.min(L.term, tmax); let amt = Math.floor(lv * ltv / 1e5) * 1e5, balloon = Math.round(stdBal(o, termY) * 100) / 100;
  o.max = { ltv: Math.min(P.cap + 0.02, lv * (ltv + 0.05) / d.val), vmc: L.kind === 'bank' ? 1.15 : 1.05 };
  // the ships' forecast earnings, with support from the company's free cash, must carry the loan: a bigger balloon
  // first, then a smaller loan
  const fits = () => { const R = CR.ratios(d, { amt, balloon, termY }); return R.base >= o.cov && R.str >= o.str; }, amt0 = amt;
  if (!fits()) balloon = Math.min(Math.max(balloon, TS.balMax(o, termY) - 0.05), 0.75);
  balloon = Math.round(balloon * 100) / 100;
  while (!fits() && amt > 0.25 * d.val && amt > MIL) amt = Math.floor(amt * 0.96 / 1e5) * 1e5;
  if (!fits() || amt < MIL) { const R = CR.ratios(d, { amt: amt0, balloon, termY }); return no(`${L.n} forecasts that the ships would cover the debt service of a normal loan ${x2(Math.max(0, R.base))}, and ${x2(Math.max(0, R.str))} in a downturn. It wants ${x2(o.cov)} and ${x2(o.str)}.`); }
  o.cut = amt < amt0; d.pd = CR.company(G, { refi, add: amt }).pd;
  o.std = { ltv: amt / d.val, termY, balloon, vmc: Math.floor(Math.min(L.vmc, 0.95 * d.val / amt) * 100) / 100,
    fee: L.kind === 'fund' ? 0.02 : L.kind === 'lease' ? 0.012 : 0.01, ppf: L.kind === 'bank' ? 0.005 : L.kind === 'lease' ? 0.01 : 0.02, sweep: 0,
    liq: co.score < 50 ? Math.min(1, Math.max(0.5, L.liq * 2)) * MIL : L.liq * MIL, div: L.div || (L.kind === 'bank' && co.score < 50) };
  if (due && G.co.cash + amt * (1 - o.std.fee) - TS.payoff(G, ids) < 0) return no(`${L.n} would lend ${$m(amt)} on ${ids.length > 1 ? 'these ships' : 'this ship'}, too little to pay the bills that are overdue.`);
  o.fee0 = feeY(Object.assign({}, o.std)); o.w = P.w;
  o.room = m.room + 0.03 * Math.min(3, CR.relation(G, L.n)) + (co.score - 55) * 0.002 + Math.max(0, co.score - 85) * 0.004 + 0.15 * (cr.a - 0.5) + 0.1 * (Math.min(1.2, E.cov(G, 'finance')) - 1);
  o.ask = TS.solve(o, Object.assign({ amt, fix: false }, o.std, { margin: 0 }), o.sc); delete o.ask.ltv;
  o.view = view(G, L, o, co, cr, lv, amt0);
  return o;
};
const weak = co => { const f = co.F.slice().sort((a, b) => (a.score - b.score) * 1 + (b.weight - a.weight) * 0.8)[0]; return `${f.name.toLowerCase()} (${f.fig})`; };
// what the credit committee saw, in the player's words: [verdict, heading, text]
const view = (G, L, o, co, cr, lv, amt0) => {
  const d = o.d, q = SG.CR.market(G, d.cls), R = SG.CR.ratios(d, o.ask), v = [], best = co.F.slice().sort((a, b) => b.score - a.score)[0], risk = o.w * (SG.CR.riskSum(d, o.ask) - REF);
  v.push([co.score >= 58 ? 'pos' : co.score >= 45 ? '' : 'neg', `Your company: ${co.grade}, ${Math.round(co.score)} of 100`, `Strongest: ${best.name.toLowerCase()} (${best.fig}). Weakest: ${weak(co)}.`]);
  v.push([d.mk >= 60 ? 'pos' : d.mk >= 42 ? '' : 'neg', `Market for ${SEGN(d.cls)}: ${d.word}`, `One-year charters pay ${pc(q.now)} of the long-run rate, ${q.trend >= 0 ? 'up' : 'down'} ${pc(Math.abs(q.trend))} in six months. Ships on order are ${pc(q.ob)} of the fleet. Rates move about ${pc(q.vol)} in a year.`]);
  v.push([R.base >= o.cov + 0.4 ? 'pos' : '', `Debt service cover: ${x2(R.base)}`, `${x2(R.str)} in a downturn, over the first three years${d.sup > 1e5 ? `, counting ${$m(d.sup)} a year of support from your free cash` : ''}. It wants at least ${x2(o.cov)} and ${x2(o.str)}.${o.cut ? ` That is why it offers ${$m(o.ask.amt)}, not the ${$m(amt0)} the ships' value would allow.` : ''}${d.ch > 0.05 ? ` ${pc(d.ch)} of the security is on charter for a year or more.` : ''}`]);
  v.push([lv < d.val * 0.97 ? 'neg' : 'pos', `Security: ${$m(d.val)} at market`, lv < d.val * 0.995 ? `Prices are ${pc(d.val / d.tv - 1)} above their long-run level, so it lends against ${$m(lv)}.` : `Prices are ${d.val < d.tv * 0.97 ? pc(1 - d.val / d.tv) + ' below' : 'close to'} their long-run level, so it lends against the full value.`]);
  v.push([cr.a > 0.5 ? 'pos' : cr.a > 0.28 ? '' : 'neg', `Credit market: ${cr.word.toLowerCase()}`, `The usual ship loan costs ${cr.margin.toFixed(2)} points over the base rate. This lender's own starting point is ${o.base.toFixed(2)}, ${risk >= 0 ? 'plus' : 'minus'} ${Math.abs(risk).toFixed(2)} for the risk of this loan.`]);
  if (o.inc) v.push(['pos', 'Your present lender', 'It knows the ships and would rather extend than force a sale, so it accepts thinner cover than it would from a new client.']);
  return v;
};
// asks the market: up to three banks, two leasing houses and one fund
TS.request = (G, ids) => {
  const why = TS.cannot(G, ids); if (why) return { err: why };
  const y = E.year(G), offers = [], no = [], C = {};
  for (const [kind, n] of [['bank', 3], ['lease', 2], ['fund', 1]]) {
    const all = TS.L.filter(L => L.kind === kind && y >= (L.from || 0) && y <= (L.to || 9999));
    if (!all.length) { no.push(kind === 'lease' ? 'Leasing houses enter ship finance from about 2006.' : 'Private credit funds enter ship finance from about 2010.'); continue; }
    const q = all.map(L => TS.quote(G, L, ids, C)), ok = q.filter(o => !o.err).sort((a, b) => mood(G, a.lender).q - mood(G, b.lender).q);
    offers.push(...ok.slice(0, n)); no.push(...q.filter(o => o.err).map(o => o.err));
  }
  G.ts = { day: G.day, exp: G.day + TS.VALID, ships: ids.slice(), offers, no };
  return G.ts;
};
// the term sheets on the table; they lapse after a month or when a ship is no longer available
TS.open = G => { if (G.ts && (G.day > G.ts.exp || TS.cannot(G, G.ts.ships) || G.ts.offers.some(o => !o.d))) G.ts = null; return G.ts || null; };
// A term sheet is indicative: before talks go on or it is signed, the lender looks at the company and the market again.
// Returns null when nothing changed, else what did. A lender that no longer wants the deal withdraws.
TS.refresh = (G, o) => {
  if (o.day === G.day || o.dead) return null;
  const T = TS.open(G); if (!T) return 'The term sheet has lapsed.';
  const q = TS.quote(G, TS.lender(o.lender), T.ships);
  if (q.err) { o.dead = true; T.no.push(q.err); return `${o.lender} withdraws its term sheet. ${q.err}`; }
  const was = o.cterms || o.ask, txt = TS.describe(G, was), keep = { id: o.id, rounds: o.rounds, sc: o.sc }, c = o.cterms;
  Object.assign(o, q, keep); o.ask = TS.solve(o, o.ask, 0.08); delete o.cterms;
  if (c && !TS.check(o, c)) o.cterms = TS.solve(o, c, o.sc);
  const now = o.cterms || o.ask, moved = Math.abs(now.margin - was.margin) > 0.04 || Math.abs(now.amt - was.amt) > 0.02 * was.amt;
  return moved ? `${o.lender} has reviewed its credit decision. Before: ${txt}. Now: ${TS.describe(G, now)}.` : null;
};
// the loan arranged for a newbuilding at delivery: the cheapest bank that approves it, or { err }. The yard has just been
// paid, so the banks rate the company as it will stand with a loan of the usual size drawn.
TS.delivery = (G, ids) => {
  const add = ids.reduce((a, id) => a + E.value(G, E.ship(G, id)), 0) * SG.CR.credit(G).ltv, C = { co: SG.CR.company(G, { add }) }, y = E.year(G), q = TS.L.filter(L => L.kind === 'bank' && y <= (L.to || 9999)).map(L => TS.quote(G, L, ids, C)), ok = q.filter(o => !o.err).sort((a, b) => a.ask.margin - b.ask.margin);
  if (!ok.length) return { err: `No bank approves the loan. ${q[0].err}` };
  return TS.loan(G, ok[0], ok[0].ask, ids);
};

// ---------- export credit ----------
// The agency of the yard's country decides when the building contract is signed and commits until delivery: at most 80%
// of the price over twelve years without a balloon. It is steadier than the banks: its minimum score does not move with
// the credit market, but it charges weak owners a higher premium, and it wants the ship's forecast earnings to carry the
// loan and the owner to be able to fund the rest. q: the newbuilding quote. Returns the commitment or { err }.
const ECA = TS.ECA = { max: 0.8, floor: 0.5, min: 38, cov: 1.1, str: 0.55, lev: 0.75, termY: 12, val: 0.74 };
TS.eca = (G, q) => {
  const cr = SG.CR.credit(G), co = SG.CR.company(G), n = SG.YARDS[q.yard].eca, lender = n + ' / commercial bank', no = err => ({ err: `${n} ${err}`, lender, grade: co.grade, score: co.score });
  if (co.breach) return no(`does not lend while ${co.breach}.`);
  const bad = (G.crd || []).find(e => ['forced', 'dflt', 'matur', 'accel'].includes(e.k) && G.day - e.d < 5 * YR);
  if (bad) return no(`remembers your ${{ forced: 'forced ship sale', dflt: 'missed loan conditions', matur: 'late loan repayment', accel: 'bond default' }[bad.k]} of ${SG.yearOf(bad.d)} and will not lend to you before ${SG.yearOf(bad.d) + 5}.`);
  if (co.score < ECA.min) return no(`rates your company ${co.grade} (${Math.round(co.score)} of 100) and wants at least ${ECA.min}. Weakest point: ${weak(co)}.`);
  // where debt would stand with every ship on order delivered and paid
  const due = G.nbs.reduce((a, b) => a + b.price - b.paid, 0) + q.price, net = E.debt(G) + G.prefs.reduce((a, p) => a + p.amt, 0) + due - G.co.cash - (SG.Inv ? SG.Inv.liquid(G) : 0), lev = net / (co.fv + G.nbs.reduce((a, b) => a + b.price, 0) + q.price);
  if (lev > ECA.lev) return no(`wants net debt of at most ${pc(ECA.lev)} of fleet value once all your ships on order are paid for. With this ship it would reach ${pc(lev)}.`);
  const margin = Math.round((Math.max(0.8, cr.margin - 0.7) + (co.score < 49 ? 0.4 : co.score < 58 ? 0.2 : 0)) * 100) / 100, fee = co.score >= 85 ? 0.022 : co.score >= 67 ? 0.03 : co.score >= 58 ? 0.035 : co.score >= 49 ? 0.042 : 0.05;
  // forecast for the first three years after delivery, on a view of the game that keeps ids and names unused
  const s = E.makeShip(Object.create(G), { cls: q.cls, built: G.day, yard: q.yard, scrubber: q.scrubber, df: q.df, eco: E.year(G) >= 2013, bwts: true }), k = Math.max(0, Math.round((q.deliv - G.day) / YR)), fc = SG.CR.forecast(G, [s], k + 3);
  const d = { base: fc.base.slice(k), str: fc.str.slice(k), sup: co.spare / 3 * q.price / (q.price + co.fv), rate: cr.base + margin };
  let share = ECA.max, R; const run = () => { R = SG.CR.ratios(d, { amt: q.price * share, balloon: 0, termY: ECA.termY }); return R.base >= ECA.cov && R.str >= ECA.str; };
  const R0 = (run(), R); while (!run() && share > ECA.floor + 0.001) share = Math.round((share - 0.05) * 100) / 100;
  if (!run()) return no(`forecasts that this ship and your spare cash would cover the debt service ${x2(Math.max(0, R0.base))}, and ${x2(Math.max(0, R0.str))} in a downturn. It wants ${x2(ECA.cov)} and ${x2(ECA.str)}.`);
  return { lender, share, margin, fee, day: G.day, grade: co.grade, score: co.score, base: R.base, str: R.str, amt: q.price * share };
};
// at delivery the commitment stands unless the company is in breach or has let lenders down since it signed
TS.ecaDraw = (G, n) => {
  const a = n.price * n.eca.share, b = SG.CR.breach(G, a), e = (G.crd || []).find(e => ['forced', 'dflt', 'matur', 'accel'].includes(e.k) && e.d >= n.eca.day);
  return b || e ? `${n.eca.lender} withdraws its commitment because ${b || 'you have not met your obligations to a lender since you signed'}.` : null;
};

// ---------- what terms are worth to a lender ----------
TS.life = t => Math.max(0.5, t.termY * (1 + t.balloon) / 2); // average years a dollar stays out
const feeY = t => t.fee * 100 / TS.life(t) + t.ppf * 100 * 0.04;
// the clauses, against what this lender usually asks for
const clauses = (o, t) => {
  const s = o.std;
  return 1.4 * (s.vmc - t.vmc) * (t.vmc > s.vmc ? 0.5 : 1) - 0.3 * (t.sweep - s.sweep) * (0.4 + t.balloon)
    - 0.14 * (Math.min(1, t.liq / MIL) - s.liq / MIL) + ((s.div ? 1 : 0) - (t.div ? 1 : 0)) * 0.08;
};
// yearly return over what the lender needs: its own starting margin, the risk of these terms and the clauses
TS.surplus = (o, t) => t.margin + feeY(t) - o.fee0 - o.base - o.w * (SG.CR.riskSum(o.d, t) - REF) - clauses(o, t);
// the same terms with the margin moved until the lender's surplus is `target`, rounded up to 0.05
TS.solve = (o, t, target) => { const u = Object.assign({}, t); u.margin = 0; u.margin = Math.max(0.5, up05(target - TS.surplus(o, u))); return u; };
// why a lender cannot take these terms at any margin, or null
TS.check = (o, t) => {
  const n = o.lender;
  for (const k of ['amt', 'margin', 'fee', 'termY', 'balloon', 'vmc', 'ppf']) if (!Number.isFinite(t[k])) return 'Fill in every field.';
  if (!(t.amt >= MIL)) return 'The loan must be at least $1m.';
  if (t.amt > o.val * o.max.ltv + 1) return `${n} lends at most ${pc(o.max.ltv)} of the ships' value: ${$m(o.val * o.max.ltv)}.`;
  if (t.margin < 0.5) return 'No lender goes below a margin of 0.50%.';
  if (t.margin > 12) return 'The margin is too high to be serious.';
  if (t.fee < 0 || t.fee > 0.04) return 'The upfront fee must be between 0% and 4%.';
  if (!Number.isInteger(t.termY) || t.termY < 2 || t.termY > o.tmax) return `${n} agrees terms of 2 to ${o.tmax} years on these ships.`;
  if (t.balloon < 0) return 'The balloon cannot be negative.';
  const bm = TS.balMax(o, t.termY); if (t.balloon > bm + 0.001) return `With ${t.termY} years and ships of this age, ${n} accepts a balloon of at most ${pc(bm)}.`;
  if (t.vmc < o.max.vmc - 0.001) return `${n} wants a minimum security cover of at least ${pc(o.max.vmc)}.`;
  if (t.vmc > o.val / t.amt * 0.97) return `The ships cover only ${pc(o.val / t.amt)} of this loan today: a minimum cover of ${pc(t.vmc)} would be breached at once.`;
  const R = SG.CR.ratios(o.d, t);
  if (R.base < o.cov - 0.005) return `On these terms the ships would cover their debt service ${x2(Math.max(0, R.base))}; ${n} wants ${x2(o.cov)}. A smaller loan, a bigger balloon or a longer term lowers the debt service.`;
  if (R.str < o.str - 0.005) return `In a downturn the ships would cover their debt service only ${x2(Math.max(0, R.str))}; ${n} wants ${x2(o.str)}. A smaller loan, a bigger balloon or a longer term helps.`;
  if (t.ppf < 0 || t.ppf > 0.03) return 'The prepayment fee must be between 0% and 3%.';
  return null;
};
TS.balMax = (o, y) => Math.round(Math.min(0.8, stdBal(o, y) + 0.15) * 100) / 100;

// ---------- the figures a treasurer looks at ----------
TS.fig = (G, o, t, ids) => {
  const n = t.termY * 4, inst = t.amt * (1 - t.balloon) / n, base = t.fix ? E.swapRate(G, t.termY) : G.mk.cur.libor, rate = base + t.margin;
  const int1 = (t.amt - 1.5 * inst) * rate / 100, pay = TS.payoff(G, ids), fee = t.amt * t.fee;
  return { inst, ball: t.amt * t.balloon, base, rate, int1, serv: int1 + 4 * inst, day: (int1 + 4 * inst) / 365 / ids.length, allin: rate + t.fee * 100 / TS.life(t),
    ltv: t.amt / o.val, fall: 1 - t.vmc * t.amt / o.val, fee, pay, net: t.amt - fee - pay, liq: t.liq * ids.length };
};
TS.base = G => E.year(G) >= 2022 ? 'SOFR' : 'LIBOR';
TS.describe = (G, t) => {
  const x = [`${$m(t.amt)} at ${t.fix ? 'a fixed rate of ' + (E.swapRate(G, t.termY) + t.margin).toFixed(2) + '%' : TS.base(G) + ' + ' + t.margin.toFixed(2) + '%'}`, `${t.termY} years`, t.balloon > 0.005 ? `${pc(t.balloon)} balloon` : 'no balloon',
    `fee ${pc(t.fee, 2)}`, `cover ${pc(t.vmc)}`];
  if (t.sweep) x.push(`${pc(t.sweep)} cash sweep`); if (t.liq) x.push(`liquidity ${liqm(t.liq)} a ship`); if (t.ppf) x.push(`prepayment fee ${pc(t.ppf, 1)}`); if (t.div) x.push('dividend limit');
  return x.join(', ');
};

// ---------- negotiation ----------
// how far below its price a lender goes: its mood, your credit profile and history with it, how easy credit is, your
// finance department (all in o.room), and rival offers on the table
TS.room = (G, o) => clamp(o.room + 0.015 * ((G.ts ? G.ts.offers.filter(x => !x.dead).length : 1) - 1), 0, 0.4);
// which change to its term sheet the credit committee minds most
const NAMES = { amt: 'the larger loan', margin: 'the lower margin', fee: 'the lower upfront fee', termY: 'the different term', balloon: 'the different balloon', vmc: 'the lower security cover', liq: 'the lower minimum liquidity', div: 'dropping the dividend limit', ppf: 'the lower prepayment fee' };
TS.why = (o, t) => {
  const s0 = TS.surplus(o, o.ask); let worst = null, v = -0.02;
  for (const k in NAMES) { if (t[k] === o.ask[k]) continue; const x = TS.surplus(o, Object.assign({}, o.ask, { [k]: t[k] })) - s0; if (x < v) { v = x; worst = k; } }
  return worst ? `Its credit committee objects most to ${NAMES[worst]}, worth ${(-v).toFixed(2)} points a year to it${worst === 'margin' ? ` at your ${o.grade} grade` : ''}.` : '';
};
TS.negotiate = (G, o, t) => {
  const bad = TS.check(o, t); if (bad) return { res: 'bad', msg: bad };
  const s = TS.surplus(o, t), lim = -TS.room(G, o); o.rounds++;
  // it gives half of its room at once and the rest only when the owner insists
  if (s >= lim * Math.min(1, 0.25 + 0.25 * o.rounds) - 1e-9) return { res: 'accept' };
  const gap = Math.max(0, lim - s);
  if (o.rounds >= 6 || gap > 1.5 || r(G) < 0.04 * (o.rounds - 1) * (gap > 0.4 ? 2 : 1)) {
    o.dead = true; mood(G, o.lender).out = true;
    return { res: 'reject', msg: gap > 1.5 ? `${o.lender} breaks off talks: your terms are far from anything its credit committee would approve.` : `${o.lender} breaks off talks. It will not quote again for some months.` };
  }
  o.sc = Math.max(lim, o.sc + (lim - o.sc) * clamp(0.3 + 0.12 * o.rounds, 0.3, 0.85));
  o.cterms = TS.solve(o, t, o.sc);
  return { res: 'counter', t: o.cterms, why: TS.why(o, t), hint: TS.hint(G, o, t) };
};
// a concession that would let the lender take the player's margin as offered
TS.hint = (G, o, t) => {
  const tries = [];
  if (t.sweep < 0.5) tries.push([`a ${t.sweep < 0.25 ? 25 : 50}% cash sweep`, { sweep: t.sweep < 0.25 ? 0.25 : 0.5 }]);
  if (!t.div) tries.push(['a limit on dividends', { div: true }]);
  if (t.liq < MIL) tries.push(['minimum liquidity of $1m a ship', { liq: MIL }]);
  if (t.fee < 0.015) tries.push([`an upfront fee of ${pc(t.fee + 0.005, 2)}`, { fee: t.fee + 0.005 }]);
  if (t.balloon >= 0.15) tries.push([`a balloon of ${pc(t.balloon - 0.1)}`, { balloon: t.balloon - 0.1 }]);
  tries.push([`${$m(t.amt * 0.93)} instead of ${$m(t.amt)}`, { amt: Math.floor(t.amt * 0.93 / 1e5) * 1e5 }]);
  if (t.balloon >= 0.25 && t.sweep < 0.5) tries.push([`a 50% cash sweep and a balloon of ${pc(t.balloon - 0.1)}`, { sweep: 0.5, balloon: t.balloon - 0.1 }]);
  const hit = tries.filter(([, d]) => { const u = Object.assign({}, t, d); return !TS.check(o, u) && TS.surplus(o, u) >= o.sc; })[0];
  return hit ? hit[0] : null;
};
// the agreed terms as E.takeLoan needs them
TS.loan = (G, o, t, ids) => ({ kind: o.kind, lender: o.lender, amt: t.amt, margin: t.margin, termY: t.termY, profileY: t.termY / (1 - t.balloon), vmc: t.vmc, fee: t.fee, ships: ids,
  coupon: t.fix ? Math.round((E.swapRate(G, t.termY) + t.margin) * 100) / 100 : null, x: { sweep: t.sweep, liq: t.liq, div: !!t.div, ppf: t.ppf, ppfTill: Math.round(G.day + (o.kind === 'lease' ? t.termY : TS.PPF_Y) * YR) } });
// signs and draws the loan, repaying the loans the ships already secure; returns an error or null
TS.sign = (G, o, t) => {
  const T = TS.open(G); if (!T || !T.offers.includes(o) || o.dead) return 'The term sheet has lapsed.';
  const chg = TS.refresh(G, o); if (chg) return chg;
  const bad = TS.check(o, t); if (bad) return bad;
  const ids = T.ships, f = TS.fig(G, o, t, ids);
  if (G.co.cash + f.net < 0 && !(f.pay > 0)) return 'The loan would not pay all the bills that are overdue. Ask for a larger amount.';
  if (G.co.cash + f.net < 0) return `The loan does not repay the existing debt on these ships (${$m(f.pay)}), and cash does not cover the rest.`;
  const old = TS.oldLoans(G, ids);
  const l = E.takeLoan(G, TS.loan(G, o, t, ids));
  for (const q of old) { E.settle(G, q, q.bal, true); G.loans = G.loans.filter(x => x !== q); G.decisions = G.decisions.filter(d => !(d.type === 'covenant' && d.p.loan === q.id)); E.news(G, `${q.lender}: loan refinanced`, `Repaid early from the new loan by ${o.lender}.`, 'co'); }
  G.ts = null;
  return l ? null : 'The loan could not be drawn.';
};

// ---------- covenants while the loan runs ----------
const NOTOPS = { m: 1, dep: 1, gain: 1, invgain: 1, invinc: 1, interest: 1, fin: 1, hedge: 1, prefdiv: 1 };
const ops = row => { let v = 0; for (const k in row) if (!NOTOPS[k] && !k.startsWith('cf_')) v += row[k]; return v; };
// quarterly: a share of what the ships earned after interest and instalments repays the loan ahead of time
TS.sweep = (G, l, paid) => {
  if (!l.sweep || l.bal <= 0) return;
  const m0 = Math.max(SG.monthIdx(l.start) + 1, G.led.m - 3);
  const e = l.ships.reduce((a, id) => { const s = E.ship(G, id); return a + (s && s.sl ? s.sl.hist.reduce((b, row) => b + (row.m >= m0 ? ops(row) : 0), 0) : 0); }, 0);
  const pay = Math.min(l.bal, Math.max(0, e - paid) * l.sweep, Math.max(0, G.co.cash));
  if (pay < 1000) return;
  E.cash(G, 'debt', -pay); E.slLoan(G, l, 'cf_debt_out', -pay); l.bal -= pay; l.swept = (l.swept || 0) + pay;
};
TS.liqNeed = G => G.loans.reduce((a, l) => a + (l.liq ? l.liq * l.ships.length : 0), 0);
// monthly: minimum liquidity. A breach that lasts three months puts the loans on the default rate until it is cured.
TS.month = G => {
  const ls = G.loans.filter(l => l.liq && l.ships.length); if (!ls.length) { G.liqBreach = 0; return; }
  const need = TS.liqNeed(G), have = G.co.cash + (SG.Inv ? SG.Inv.liquid(G) : 0);
  if (have >= need) { if (ls.some(l => l.dflt)) E.news(G, 'Minimum liquidity restored', 'Your lenders end the default interest.', 'co'); G.liqBreach = 0; for (const l of G.loans) delete l.dflt; return; }
  G.liqBreach = (G.liqBreach || 0) + 1;
  if (G.liqBreach === 1) E.alert(G, 'Minimum liquidity covenant breached', `Your loans require ${$m(need)} in cash, money market and bond funds; you hold ${$m(have)}. No dividends until this is cured; if it lasts three months the lenders charge 2 points of default interest.`, null, true);
  if (G.liqBreach === 3) { for (const l of ls) { l.dflt = 2; SG.CR.note(G, 'dflt', l.lender); } G.co.rep = clamp(G.co.rep - 2, 0, 100); E.alert(G, 'Default interest', `Liquidity has been below ${$m(need)} for three months: ${ls.map(l => l.lender).join(', ')} charge 2 points more until it is restored.`, null, true); }
};
// what may be paid out to shareholders today: { cap, why }. Loans with a dividend limit allow half of the last twelve
// months' profit, and nothing while a covenant is in breach.
TS.payout = G => {
  if (G.liqBreach && TS.liqNeed(G)) return { cap: 0, why: 'No payments to shareholders while the minimum liquidity covenant is breached.' };
  if (G.prefs.some(p => p.late)) return { cap: 0, why: 'No payments to shareholders while preferred equity is overdue.' };
  const l = G.loans.find(l => l.div); if (!l) return { cap: Infinity };
  let p = 0, d = 0;
  for (const row of G.ledHist.slice(-12).concat([G.led.cur])) for (const k in row) { if (k === 'cf_div' || (k === 'cf_equity_out')) d -= row[k]; else if (k !== 'm' && !k.startsWith('cf_')) p += row[k]; }
  return { cap: Math.max(0, p * 0.5 - d), why: `The loan from ${l.lender} limits dividends and buybacks to half of the last twelve months' profit` };
};
})();
