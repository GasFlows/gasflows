// Financial health: a scorecard of financial KPIs with traffic lights for the Finance screen.
// Cash flow, leverage, fixed asset coverage (Anlagendeckungsgrad), returns, liquidity and margins,
// from the last twelve complete months of the ledger and today's balance sheet at book value.
(function () {
const SG = window.SG, E = SG.E, YR = 365;
const FH = SG.FH = {};
const KE = 0.10;                                           // return equity investors in shipping expect
const BELOW = ['dep', 'interest', 'prefdiv', 'fin', 'hedge', 'gain', 'invinc', 'invgain']; // P&L lines below EBITDA
const FINC = ['fin', 'prefdiv'];       // paid to lenders and preferred holders as costs of finance: financing cash flows
const CAPEX = ['cf_capex', 'cf_ships', 'cf_nb', 'cf_upgr']; // ships, newbuildings and upgrades (cf_capex in older saves)
const REV = ['freight', 'dem', 'hire', 'pool'];
const MIN_M = 3;                                           // months of trading before P&L measures are rated
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const $m = v => (v < 0 ? '−' : '') + '$' + (Math.abs(v) / 1e6).toFixed(Math.abs(v) >= 1e9 ? 0 : 1) + 'm';
const big = (v, d) => Math.abs(v) >= 10 ? Math.round(Math.abs(v) * 100).toLocaleString('en-US') : (Math.abs(v) * 100).toFixed(d);
const pc = v => (v < 0 ? '−' : '') + big(v, 1) + '%';
const pc0 = v => (v < 0 ? '−' : '') + big(v, 0) + '%';
const xx = v => (v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + '×';
const x1 = v => v.toFixed(1) + '×';
const up = (v, g, a) => v >= g ? 'g' : v >= a ? 'a' : 'r';
const dn = (v, g, a) => v <= g ? 'g' : v <= a ? 'a' : 'r';
const bandUp = (g, a, f) => `Green from ${f(g)} · amber ${f(a)} to ${f(g)} · red below ${f(a)}`;
const bandDn = (g, a, f) => `Green up to ${f(g)} · amber ${f(g)} to ${f(a)} · red above ${f(a)}`;
FH.WORD = { g: 'green', a: 'amber', r: 'red', n: 'not rated' };

// ---------- the books ----------
// Balance sheet at book value: ships at cost less depreciation, newbuilding instalments and purchase deposits paid.
E.bookBal = G => {
  const ships = sum(G.ships.filter(s => s.own !== 'tcin'), s => s.bv || 0);
  const nb = sum(G.nbs, n => n.paid || 0), dep = sum((G.snpDeals || []).filter(d => !d.done), d => d.dep || 0);
  const inv = SG.Inv ? SG.Inv.total(G) : 0; // investments at market value
  const debt = E.debt(G), prefs = sum(G.prefs, p => p.amt), fixed = ships + nb + dep, assets = G.co.cash + inv + fixed;
  return { ships, nb, dep, fixed, inv, debt, prefs, assets, eq: assets - debt - prefs };
};

// Profit and loss and cash flow over the last twelve complete months.
FH.period = G => {
  const rows = G.ledHist.slice(-12), n = rows.length, L = {};
  for (const r of rows) for (const k in r) if (k !== 'm') L[k] = (L[k] || 0) + r[k];
  const v = k => L[k] || 0;
  let net = 0; for (const k in L) if (!k.startsWith('cf_')) net += L[k];
  const rev = sum(REV, v), ebitda = net - sum(BELOW, v), ebit = ebitda + v('dep') + v('gain');
  const finc = FINC.reduce((a, k) => a + v(k), 0), capex = CAPEX.reduce((a, k) => a + v(k), 0);
  const ocf = net - v('dep') - v('gain') - v('invgain') - finc; // as in the cash flow statement: gains are not operating cash, costs of finance are financing
  return { n, m0: n ? rows[0].m : null, m1: n ? rows[n - 1].m : null, ann: n ? 12 / n : 0, rev, ebitda, ebit, ebt: net, dep: v('dep'), gain: v('gain'), fin: v('interest') + v('prefdiv') + v('fin') + v('hedge') + v('invinc') + v('invgain'), finc, inv: v('invinc') + v('invgain'), invg: v('invgain'), ocf, capex, sales: v('cf_sales'), fcf: ocf + capex + v('cf_sales') };
};

// Payments due in the next twelve months on loans, bonds and preferred equity.
FH.due = G => {
  const day = G.day, h = day + YR;
  const o = { am: 0, int: 0, balloon: 0, accr: 0, prefDiv: 0, prefDue: 0, peDue: 0 };
  for (const l of G.loans) {
    const rate = E.loanRate(G, l) / 100; let bal = l.bal;
    for (let q = l.nextQ; q <= Math.min(h, l.end) && bal > 0; q += 91) { o.int += bal * rate / 4; const a = Math.min(bal, l.amortQ || 0); o.am += a; bal -= a; }
    if (l.end <= h) o.balloon += bal;
    o.accr += l.bal * rate * clamp(day - (l.nextQ - 91), 0, 91) / YR;
  }
  for (const p of G.prefs) {
    for (let q = p.nextQ; q <= Math.min(h, p.end); q += 91) o.prefDiv += p.amt * p.rate / 400;
    if (p.end <= h) o.prefDue += p.amt;
    o.accr += p.amt * p.rate / 100 * clamp(day - (p.nextQ - 91), 0, 91) / YR;
  }
  // a private equity put falling due within the year is a claim on the company's cash
  const d = G.co.peDeal; if (d && d.minRet && d.end <= h && SG.PE) o.peDue = Math.max(SG.PE.guar(G, d.end), SG.PE.fair(G));
  return o;
};

// Working capital the ledger does not show: money owed to you, hire received or paid in advance, bunkers on board.
FH.wc = G => {
  const day = G.day, o = { pool: 0, freight: 0, hire: 0, dem: 0, unearned: 0, prepaid: 0, bunk: 0, dAss: 0, dLiab: 0 };
  for (const s of G.ships) {
    if (s.st === 'sold' || s.st === 'scrapping') continue;
    const e = s.emp, c = SG.CLASS[s.cls];
    if (e && (e.type === 'tc' || e.type === 'bb') && !e.def && e.nextPay > day) o.unearned += (Math.min(e.nextPay, e.end) - day) * e.rate * (1 - (e.comm || 0));
    if (e && e.type === 'pool' && e.acc > 0) o.pool += e.acc;
    if (s.own === 'tcin' && s.hire && s.hire.nextPay > day) o.prepaid += (s.hire.nextPay - day) * s.hire.rate;
    const f = s.voy && s.voy.fix;
    if (f && !f.settled) {
      if (f.freight && f.paid) o.freight += Math.max(0, f.freight - f.paid);
      if (f.trip && f.deliv && f.deliv <= day) o.hire += f.rate * (day - f.deliv);
      if (f.layHours && f.dem && f.used > f.layHours) o.dem += (f.used - f.layHours) / 24 * f.dem;
    }
    // bunkers belong to the charterer on time charter or bareboat and to the pool in a pool
    if (!(e && ['tc', 'bb', 'pool'].includes(e.type)) && s.st !== 'layup') o.bunk += c.cons * (s.voy && s.voy.ownerFuel !== false ? 25 : 5) * E.fuelPrice(G, s);
  }
  for (const x of G.hedges) { const m = x.mtm || 0; if (m > 0) o.dAss += m; else o.dLiab -= m; }
  return o;
};

// ---------- the scorecard ----------
FH.calc = G => {
  const co = G.co, cash = co.cash, b = E.bookBal(G), P = FH.period(G), D = FH.due(G), W = FH.wc(G);
  const mmv = SG.Inv ? SG.Inv.val(G, 'mm') : 0, liqv = SG.Inv ? SG.Inv.liquid(G) : 0, invv = b.inv || 0; // money market; with bonds; all investments
  const fv = E.fleetValue(G), debt = b.debt, prefs = b.prefs, A = P.ann;
  const early = P.n < MIN_M, wait = `Rated after ${MIN_M} complete months of trading (${P.n} so far).`;
  const per = P.n ? (P.n < 12 ? `annualised from ${P.n} month${P.n > 1 ? 's' : ''}` : '12 months') : '';
  const hist = G.navHist.filter(r => r.d > G.day - YR && r.be != null);
  const avgEq = (sum(hist, r => r.be) + b.eq) / (hist.length + 1), avgCE = (sum(hist, r => r.ba - r.cash - (r.inv || 0)) + b.fixed) / (hist.length + 1); // capital tied up in ships, not idle cash
  // cost of capital: equity at 10%, debt at what it costs today, weighted by the book balance sheet
  const kd = debt > 0 ? sum(G.loans, l => l.bal * E.loanRate(G, l)) / debt / 100 : (G.mk.cur.libor + G.mk.cur.margin) / 100;
  const we = clamp(b.assets > 0 ? b.eq / b.assets : 1, 0.2, 1), wacc = we * KE + (1 - we) * kd;
  const K = {};
  const kpi = (k, name, sub, o) => (K[k] = Object.assign({ k, name, sub, light: 'n', txt: '–', rows: [], band: '', note: '' }, o));
  const notYet = o => early ? { pl: true, light: 'n', txt: 'Not rated yet', note: wait, rows: o.rows, band: o.band } : Object.assign({ pl: true }, o);

  // cash flow
  const ocfA = P.ocf * A, fcfA = P.fcf * A, ebitdaA = P.ebitda * A, ebitA = P.ebit * A, ebtA = P.ebt * A;
  const ocfM = P.rev > 0 ? P.ocf / P.rev : null;
  kpi('ocf', 'Operating cash flow', 'Cash from operations, against revenue', notYet({
    light: ocfM == null ? (P.ocf < 0 ? 'r' : 'n') : up(ocfM, 0.20, 0.05), txt: `${$m(ocfA)}${ocfM == null ? '' : ' · ' + pc(ocfM) + ' of revenue'}`,
    rows: [['Net profit', $m(P.ebt * A)], ['+ Depreciation', $m(-P.dep * A)], ['− Gain on ship sales', $m(-P.gain * A)], ...(P.invg ? [['− Gains on investments', $m(-P.invg * A)]] : []), ...(P.finc ? [['+ Loan fees and preferred dividends (financing)', $m(-P.finc * A)]] : []), ['= Operating cash flow', $m(ocfA)], ['Revenue', $m(P.rev * A)]],
    band: bandUp(0.20, 0.05, pc0) + ' of revenue', note: 'Cash the business earns after voyage costs, running costs and interest, before buying or selling ships.' }));
  const burn = ocfA < 0 ? -ocfA + D.am : 0, runway = burn > 0 ? Math.max(0, cash + invv) / burn * 12 : null;
  kpi('fcf', 'Free cash flow', 'Operating cash flow less net investment', notYet({
    light: fcfA >= 0 ? 'g' : runway != null && runway < 12 ? 'r' : 'a', txt: $m(fcfA),
    rows: [['Operating cash flow', $m(ocfA)], ['− Ships, newbuildings, retrofits', $m(P.capex * A)], ['+ Ship sales', $m(P.sales * A)], ['= Free cash flow', $m(fcfA)], ['Cash today', $m(cash)], ...(invv ? [['Investments today', $m(invv)]] : []), ...(runway != null ? [['Cash lasts at this loss, with repayments', runway >= 120 ? 'over 10 years' : `${Math.floor(runway)} months`]] : [])],
    band: 'Green when positive · amber when negative · red when operations lose cash and the reserves would not last a year',
    note: 'Buying ships turns free cash flow negative for a while; that is fine while the business earns cash and the purchase is funded. Losing cash in operations is not.' }));
  const ds = D.int + D.am + D.prefDiv, dscr = ds > 0 ? ebitdaA / ds : null;
  kpi('dscr', 'Debt service cover', 'EBITDA ÷ interest and repayments due in a year', notYet(ds <= 0 ? { light: 'g', txt: 'No scheduled payments', rows: [['EBITDA', $m(ebitdaA)], ...(D.balloon ? [['Balloons and bonds due (not included)', $m(D.balloon)]] : [])], note: 'No interest or scheduled repayments fall due in the next 12 months.' + (D.balloon ? ' A balloon or bond falls due: see the liquidity ratios.' : '') } : {
    light: up(dscr, 1.25, 1.0), txt: xx(dscr),
    rows: [['EBITDA', $m(ebitdaA)], ['Interest, next 12 months', $m(D.int)], ['Scheduled repayments', $m(D.am)], ...(D.prefDiv ? [['Preferred dividends', $m(D.prefDiv)]] : []), ['= Debt service', $m(ds)], ...(D.balloon ? [['Balloons and bonds due (not included)', $m(D.balloon)]] : [])],
    band: bandUp(1.25, 1.0, xx), note: 'Banks usually ask for at least 1.10–1.25×. Interest is at today\'s rates; balloons and bonds at maturity are refinanced or paid from cash.' }));

  // leverage
  const vmc = Math.max(0, ...G.loans.map(l => l.vmc || 0));
  kpi('ltv', 'Loan-to-value', 'Debt ÷ fleet at market value', debt <= 0 ? { light: 'g', txt: 'No debt', rows: [['Fleet at market value', $m(fv)]] } : {
    light: fv > 0 ? dn(debt / fv, 0.50, 0.65) : 'r', txt: fv > 0 ? pc(debt / fv) : 'No fleet',
    rows: [['Debt', $m(debt)], ['Fleet at market value', $m(fv)], ...(vmc ? [[`Covenant limit (security cover ${pc0(vmc)})`, pc0(1 / vmc)]] : [])], band: bandDn(0.50, 0.65, pc0),
    note: vmc ? `Your loans require ships worth at least ${pc0(vmc)} of the loan: above a loan-to-value of about ${pc0(1 / vmc)} on the mortgaged ships the bank can demand more security or force a sale.` : 'Bank loans usually require ships worth 125–135% of the loan, a loan-to-value of about 75–80%.' });
  const nd = debt - cash - liqv; // money market and bond funds count as cash
  kpi('nde', 'Net debt ÷ EBITDA', 'Years of earnings to repay debt net of cash', notYet(nd <= 0 ? { light: 'g', txt: `Net cash ${$m(-nd)}`, rows: [['Debt', $m(debt)], ['Cash', $m(cash)], ...(liqv ? [['Money market and bond funds', $m(liqv)]] : [])], note: 'Cash exceeds debt.' } : {
    light: ebitdaA > 0 ? dn(nd / ebitdaA, 4, 6) : 'r', txt: ebitdaA > 0 ? x1(nd / ebitdaA) : 'EBITDA negative',
    rows: [['Debt', $m(debt)], ['− Cash', $m(-cash)], ...(liqv ? [['− Money market and bond funds', $m(-liqv)]] : []), ['= Net debt', $m(nd)], ['EBITDA', $m(ebitdaA)]], band: bandDn(4, 6, x1),
    note: 'Shipping lenders get nervous above about 5–6×; in a slump EBITDA falls and the ratio jumps.' }));
  const lev = debt + prefs;
  kpi('de', 'Debt to equity', 'Debt and preferred equity ÷ book equity', b.eq <= 0 ? { light: 'r', txt: 'Negative equity', rows: [['Debt and preferred', $m(lev)], ['Book equity', $m(b.eq)]], note: 'Liabilities exceed the book value of the assets.' } : lev <= 0 ? { light: 'g', txt: 'No debt', rows: [['Book equity', $m(b.eq)]] } : {
    light: dn(lev / b.eq, 1.5, 2.5), txt: xx(lev / b.eq),
    rows: [['Debt', $m(debt)], ...(prefs ? [['Preferred equity (redeemable)', $m(prefs)]] : []), ['Book equity', $m(b.eq)], ['Equity ratio', pc(b.eq / b.assets)]], band: bandDn(1.5, 2.5, xx),
    note: 'Book values: ships at cost less depreciation. Redeemable preferred equity counts as debt.' });

  // fixed asset coverage (Anlagendeckungsgrad)
  const fixRows = [['Ships at book value', $m(b.ships)], ...(b.nb ? [['Newbuilding instalments paid', $m(b.nb)]] : []), ...(b.dep ? [['Deposits on ships bought', $m(b.dep)]] : []), ['= Fixed assets', $m(b.fixed)]];
  const noFix = { light: 'n', txt: 'No fixed assets', note: 'You own no ships or newbuildings yet.' };
  kpi('adg1', 'Fixed asset coverage I', 'Equity ÷ fixed assets', b.fixed <= 0 ? noFix : {
    light: up(b.eq / b.fixed, 0.40, 0.25), txt: pc(b.eq / b.fixed), rows: [['Book equity', $m(b.eq)], ...fixRows], band: bandUp(0.40, 0.25, pc0),
    note: 'How much of the fleet is paid for with the owners\' money. Ships are capital-intensive, so 100% is rare.' });
  const ltDebt = debt - D.am - D.balloon, ltPref = prefs - D.prefDue, ltCap = b.eq + ltDebt + ltPref;
  kpi('adg2', 'Fixed asset coverage II', 'Equity and long-term debt ÷ fixed assets', b.fixed <= 0 ? noFix : {
    light: up(ltCap / b.fixed, 1.0, 0.85), txt: pc(ltCap / b.fixed),
    rows: [['Book equity', $m(b.eq)], ['Debt due after 12 months', $m(ltDebt)], ...(prefs ? [['Preferred equity due after 12 months', $m(ltPref)]] : []), ['= Long-term capital', $m(ltCap)], ...fixRows], band: bandUp(1.0, 0.85, pc0),
    note: 'The golden rule of financing: ships that last 25 years should be funded with long-term capital, not money due within a year.' });

  // returns
  kpi('roe', 'Return on equity', 'Net profit ÷ average book equity', notYet(avgEq <= 0 ? { light: 'r', txt: 'Equity negative', rows: [['Net profit', $m(ebtA)], ['Average book equity', $m(avgEq)]] } : {
    light: up(ebtA / avgEq, KE, 0), txt: pc(ebtA / avgEq), rows: [['Net profit', $m(ebtA)], ['Average book equity', $m(avgEq)]],
    band: bandUp(KE, 0, pc0), note: 'Shipping investors expect about 10% a year for the risk they carry.' }));
  kpi('roce', 'Return on capital employed', 'EBIT ÷ average fleet at book value', notYet(avgCE <= 0 ? { light: 'n', txt: 'No fleet', note: 'You own no ships or newbuildings yet.' } : {
    light: up(ebitA / avgCE, wacc, kd), txt: pc(ebitA / avgCE),
    rows: [['EBIT', $m(ebitA)], ['Average capital employed in ships', $m(avgCE)], ['Cost of debt today', pc(kd)], ['Cost of capital', pc(wacc)]],
    band: `Green from the cost of capital (${pc(wacc)}) · amber from the cost of debt (${pc(kd)}) · red below it`,
    note: `Capital employed is the money tied up in ships, newbuildings and deposits; idle cash is left out (it lowers the return on equity instead). Cost of capital: equity at 10% for ${pc0(we)} of the balance sheet, debt at today's rate for the rest. Below the cost of debt, ships bought with loans lower the return on equity.` }));

  // liquidity
  const recv = W.pool + W.freight + W.hire + W.dem;
  const CL = D.am + D.balloon + D.prefDue + D.peDue + D.accr + W.unearned + W.dLiab;
  const quick = cash + invv + recv + W.dAss, cur = quick + W.prepaid + W.bunk;
  const clRows = [['Debt due within 12 months', $m(D.am + D.balloon)], ...(D.prefDue ? [['Preferred equity due', $m(D.prefDue)]] : []), ...(D.peDue ? [['Private equity put due', $m(D.peDue)]] : []), ['Accrued interest', $m(D.accr)], ...(W.unearned ? [['Hire received in advance', $m(W.unearned)]] : []), ...(W.dLiab ? [['Hedges in loss', $m(W.dLiab)]] : []), ['= Short-term liabilities', $m(CL)]];
  const recvRows = [['Freight, hire, demurrage and pool earnings due', $m(recv)], ...(W.dAss ? [['Hedges in profit', $m(W.dAss)]] : [])];
  const liq = (k, name, sub, num, rows, g, a, note) => kpi(k, name, sub, CL <= 0 ? { light: 'g', txt: 'No short-term liabilities', rows, note: 'Nothing falls due within a year.' } : {
    light: up(num / CL, g, a), txt: pc0(num / CL), rows: [...rows, ...clRows], band: bandUp(g, a, pc0), note });
  liq('cash', 'Cash ratio', 'Cash ÷ short-term liabilities', cash + mmv, [['Cash', $m(cash)], ...(mmv ? [['Money market fund', $m(mmv)]] : [])], 0.5, 0.2, 'First-degree liquidity: what you could pay today from the bank account and the money market fund.');
  liq('quick', 'Quick ratio', 'Cash, investments and receivables ÷ short-term liabilities', quick, [['Cash', $m(cash)], ...(invv ? [['Investments at market value', $m(invv)]] : []), ...recvRows, ['= Quick assets', $m(quick)]], 1.0, 0.7, 'Second-degree liquidity: cash, investments that sell within days and money owed to you that comes in within weeks.');
  liq('current', 'Current ratio', 'All current assets ÷ short-term liabilities', cur, [['Quick assets', $m(quick)], ...(W.prepaid ? [['Charter-in hire paid in advance', $m(W.prepaid)]] : []), ['Bunkers on board (estimate)', $m(W.bunk)], ['= Current assets', $m(cur)]], 1.5, 1.0, 'Third-degree liquidity: also counts fuel on board and hire paid in advance.');

  // profitability
  const marg = (k, name, v, g, a, note) => kpi(k, name, `${name.replace(' margin', '')} ÷ revenue`, notYet(P.rev <= 0 ? { light: 'n', txt: 'No revenue yet' } : {
    light: up(v / P.rev, g, a), txt: pc(v / P.rev), rows: [[name.replace(' margin', ''), $m(v * A)], ['Revenue', $m(P.rev * A)]], band: bandUp(g, a, pc0), note }));
  marg('ebitdam', 'EBITDA margin', P.ebitda, 0.30, 0.15, 'Earnings before interest, depreciation and ship sales. Voyage charters carry fuel and port costs in revenue, so their margins look lower than time charters.');
  marg('ebitm', 'EBIT margin', P.ebit, 0.15, 0.05, 'After depreciation and gains or losses on ship sales.');
  marg('ebtm', 'EBT margin', P.ebt, 0.10, 0, 'After interest, financing fees and hedging. Tonnage tax is a running cost, so this is also the net margin.');

  const groups = [['Cash flow', ['ocf', 'fcf', 'dscr']], ['Leverage', ['ltv', 'nde', 'de']], ['Fixed asset coverage', ['adg1', 'adg2']],
    ['Returns', ['roe', 'roce']], ['Liquidity', ['cash', 'quick', 'current']], ['Profitability', ['ebitdam', 'ebitm', 'ebtm']]].map(([name, ks]) => ({ name, kpis: ks.map(k => K[k]) }));
  // overall: two points for green, one for amber; red on key measures weighs more
  const rated = Object.values(K).filter(k => k.light !== 'n'), cnt = { g: 0, a: 0, r: 0 };
  for (const k of rated) cnt[k.light]++;
  cnt.n = Object.values(K).length - rated.length;
  const score = rated.length ? (2 * cnt.g + cnt.a) / (2 * rated.length) : null;
  const crit = ['fcf', 'dscr', 'cash', 'adg2', 'ltv', 'de'].filter(k => K[k].light === 'r');
  const ov = score == null ? 'n' : score < 0.45 || crit.length >= 2 || K.fcf.light === 'r' ? 'r' : score >= 0.75 && !crit.length ? 'g' : 'a';
  const reds = rated.filter(k => k.light === 'r').map(k => k.name);
  K.all = { k: 'all', name: 'Overall financial health', sub: '', light: ov, txt: { g: 'Financially sound', a: 'Some warning signs', r: 'Under financial stress', n: 'Not rated yet' }[ov],
    rows: [['Green', cnt.g], ['Amber', cnt.a], ['Red', cnt.r], ...(score == null ? [] : [['Score', Math.round(score * 100) + ' of 100']])],
    band: 'Two points for each green light and one for amber. Red overall below 45 points, when cash would not last a year, or with two of free cash flow, debt service cover, cash ratio, loan-to-value, debt to equity and coverage II red; green from 75 points with none of these red.',
    note: reds.length ? 'Red: ' + reds.join(', ') + '.' : '' };
  const pl = P.n ? `${per}, ${SG.fmtMonth(P.m0)}${P.n > 1 ? '–' + SG.fmtMonth(P.m1) : ''}` : 'no complete month yet';
  return { K, groups, cnt, score, overall: ov, period: pl, per, book: b, wacc, kd };
};

// ---------- interface ----------
const lamp = (k, cls = '') => `<span class="tl ${k.light} ${cls}" data-fh="${k.k}" tabindex="0" role="button" aria-label="${SG.CH.esc(`${k.name}: ${FH.WORD[k.light]}, ${k.txt}`)}"><i></i><i></i><i></i></span>`;
FH.panel = G => {
  const esc = SG.CH.esc, c = FH.last = FH.calc(G), o = c.K.all;
  return `<div class="panel fh"><div class="row between wrap"><h3>Financial health</h3><span class="mute small">Profit and cash flow: ${esc(c.period)} · balance sheet today at book value · hover over or tap a light for the figure</span></div>
  <div class="fhsum">${lamp(o, 'big')}<div><b>${esc(o.txt)}</b><span class="mute small">${c.cnt.g} green · ${c.cnt.a} amber · ${c.cnt.r} red${c.cnt.n ? ` · ${c.cnt.n} not rated yet` : ''}${o.note ? ' · ' + esc(o.note) : ''}</span></div></div>
  <div class="fhgrid">${c.groups.map(g => `<div class="fhg"><h4>${esc(g.name)}</h4>${g.kpis.map(k => `<div class="fhrow"><span>${esc(k.name)}<small>${esc(k.sub)}</small></span>${lamp(k)}</div>`).join('')}</div>`).join('')}</div></div>`;
};
FH.tipHtml = key => {
  const esc = SG.CH.esc, c = FH.last, k = c && c.K[key]; if (!k) return '';
  return `<b class="fht">${esc(k.name)}</b><div class="fhv"><span class="tl sm ${k.light}"><i></i><i></i><i></i></span><b>${esc(k.txt)}</b></div>
  ${k.sub ? `<p class="mute">${esc(k.sub)}${k.pl && c.per ? ', ' + esc(c.per) : ''}</p>` : ''}
  ${k.rows.length ? `<table>${k.rows.map(([l, v]) => `<tr${/^= /.test(l) ? ' class="tot"' : ''}><td>${esc(l.replace(/^= /, ''))}</td><td>${esc(String(v))}</td></tr>`).join('')}</table>` : ''}
  ${k.band ? `<p class="fhb">${esc(k.band)}</p>` : ''}${k.note ? `<p class="small">${esc(k.note)}</p>` : ''}`;
};

if (typeof document !== 'undefined') {
  const tip = { el: null, k: null, mode: null };
  const box = () => { if (!tip.el) { tip.el = document.createElement('div'); tip.el.id = 'fhtip'; tip.el.setAttribute('role', 'tooltip'); tip.el.hidden = true; document.body.appendChild(tip.el); } return tip.el; };
  const place = el => {
    const t = box(), r = el.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
    t.style.left = '0px'; t.style.top = '0px';
    const w = t.offsetWidth, h = t.offsetHeight;
    let x = r.right - w; if (x < 8) x = r.left;
    x = clamp(x, 8, Math.max(8, vw - w - 8));
    let y = r.bottom + 8; if (y + h > vh - 8) y = r.top - h - 8; if (y < 8) y = 8;
    t.style.left = x + 'px'; t.style.top = y + 'px';
  };
  const find = () => tip.k && document.querySelector(`[data-fh="${tip.k}"]`);
  const show = (el, mode) => { tip.k = el.dataset.fh; tip.mode = mode; const t = box(); t.innerHTML = FH.tipHtml(tip.k); t.hidden = false; el.setAttribute('aria-describedby', 'fhtip'); place(el); };
  FH.hide = () => { if (tip.el) tip.el.hidden = true; tip.k = null; tip.mode = null; };
  // the Finance screen redraws while time runs: keep the open figure on the new light and up to date
  FH.after = () => {
    if (!tip.k) return; const el = find(); if (!el) return FH.hide();
    box().innerHTML = FH.tipHtml(tip.k); el.setAttribute('aria-describedby', 'fhtip'); place(el);
    if (tip.mode !== 'hover' && (!document.activeElement || document.activeElement === document.body)) el.focus({ preventScroll: true });
  };
  const at = e => e.target && e.target.closest ? e.target.closest('[data-fh]') : null;
  document.addEventListener('mouseover', e => { const el = at(e); if (el) { if (tip.k !== el.dataset.fh) show(el, 'hover'); } else if (tip.k && tip.mode === 'hover') FH.hide(); });
  document.documentElement.addEventListener('mouseleave', () => { if (tip.mode === 'hover') FH.hide(); });
  document.addEventListener('focusin', e => { const el = at(e); if (el && tip.k !== el.dataset.fh) show(el, 'focus'); else if (el) tip.mode = tip.mode === 'click' ? 'click' : 'focus'; });
  document.addEventListener('focusout', () => { if (!tip.k || tip.mode !== 'focus') return; setTimeout(() => { const a = document.activeElement; if (tip.mode === 'focus' && !(a && a.closest && a.closest('[data-fh]'))) FH.hide(); }, 0); });
  document.addEventListener('click', e => { const el = at(e); if (el) show(el, 'click'); else if (tip.k && !(e.target.closest && e.target.closest('#fhtip'))) FH.hide(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && tip.k) FH.hide(); else if ((e.key === 'Enter' || e.key === ' ') && at(e)) { e.preventDefault(); e.stopImmediatePropagation(); show(at(e), 'click'); } }, true);
  const re = () => { const el = find(); if (el) place(el); };
  window.addEventListener('scroll', re, true); window.addEventListener('resize', re);
}
})();
