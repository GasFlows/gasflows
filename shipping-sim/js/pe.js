// Bluewater: private equity deals and their exit (Ch.7 equity finance)
// A fund buys a minority stake below net asset value and wants its money back after five or seven years.
// The owner sets the terms when the money comes in: the more protection the fund gets, the better the price.
// At the exit the owner can buy the stake back through the company or personally, or list the company and let
// the fund sell in the listing. Otherwise the terms decide: the fund sells to another investor, puts its stake
// to the company at a minimum return, or uses a drag-along right to sell the whole company.
(() => {
const SG = window.SG, E = SG.E, clamp = SG.clamp, MIL = 1e6, YR = 365.25;
const PE = SG.PE = {};
const $m = v => '$' + (v / MIL).toFixed(Math.abs(v) < 10 * MIL ? 1 : 0) + 'm';
const pc = v => (v * 100).toFixed(1).replace(/\.0$/, '') + '%';

PE.FUNDS = ['Kestrel Bay Capital', 'Ironsound Partners', 'Larkspur Maritime Equity', 'Greywater Ridge Capital', 'Cobalt Tide Partners', 'Northmoor Harbour Capital'];
PE.HURDLE = 0.12;   // minimum return a year under the put option
PE.MAXSTAKE = 0.49; // funds take a minority stake; the owner keeps control
PE.MIN = 10 * MIL;  // smallest ticket a fund looks at
PE.EARLY = 1.05;    // before the exit date the fund asks this much over the stake's value
PE.NOTE = 15;       // % coupon on the part of a put the company cannot pay
PE.terms = t => Object.assign({ yrs: 5, minRet: false, drag: false }, t || {});

// price as a share of NAV: the usual discount for a private stake, improved by each protection the fund gets
PE.pnav = (G, t) => clamp(E.pnav(G) - 0.10 + (t.yrs >= 7 ? -0.03 : 0) + (t.minRet ? 0.06 : 0) + (t.drag ? 0.04 : 0), 0.4, 1.15);
PE.offer = (G, t) => {
  t = PE.terms(t); const nav = E.nav(G), d = G.co.peDeal;
  if (d) return { err: `${d.fund} is already invested; its exit is due in ${SG.fmtMonth(SG.monthIdx(d.end))}` };
  if (G.co.listed) return { err: 'A listed company raises equity through follow-on offerings' };
  if (nav <= 0) return { err: 'Funds will not invest while liabilities exceed assets' };
  const pnav = PE.pnav(G, t), max = Math.min(Math.max(50 * MIL, nav), PE.MAXSTAKE / (1 - PE.MAXSTAKE) * nav * pnav);
  if (max < PE.MIN) return { err: `Funds look for at least ${$m(PE.MIN)}; the company is too small for that` };
  return { kind: 'pe', pnav, cost: 0.02, max, min: PE.MIN, t };
};

// ---------- the deal ----------
const navPS = G => Math.max(0, E.nav(G)) / G.co.shares;
PE.start = (G, o, amt, sh) => {
  const t = PE.terms(o.t), fund = SG.pick(G, PE.FUNDS);
  G.co.peDeal = { fund, sh, amt, day: G.day, end: Math.round(G.day + t.yrs * YR), yrs: t.yrs, minRet: !!t.minRet, drag: !!t.drag, pnav: o.pnav };
  E.news(G, `${fund} invests ${$m(amt)}`, `Private equity at ${Math.round(o.pnav * 100)}% of NAV for ${pc(PE.stake(G))} of the company; your stake falls to ${pc(G.co.playerShares / G.co.shares)}. Exit due ${SG.fmtMonth(SG.monthIdx(G.co.peDeal.end))}${t.minRet ? `, with a put option at ${PE.HURDLE * 100}% a year` : ''}${t.drag ? ', with a drag-along right' : ''}.`, 'co');
};
PE.stake = G => { const d = G.co.peDeal; return d ? d.sh / G.co.shares : 0; };
// what the stake would fetch today, at the price equity investors pay for the company
PE.fair = G => { const d = G.co.peDeal; return d ? d.sh * navPS(G) * clamp(E.pnav(G), 0.4, 1.2) : 0; };
// what the put guarantees on a given day: the money invested plus the minimum return
PE.guar = (G, day = G.day) => { const d = G.co.peDeal; return d && d.minRet ? d.amt * Math.pow(1 + PE.HURDLE, Math.max(0, day - d.day) / YR) : 0; };
PE.price = (G, early) => Math.max(PE.fair(G) * (early ? PE.EARLY : 1), PE.guar(G));
PE.irr = (G, v) => { const d = G.co.peDeal, y = Math.max(0.25, (G.day - d.day) / YR); return Math.pow(Math.max(1e-6, v) / d.amt, 1 / y) - 1; };
// the risk the terms pose at the exit, in a line
PE.ifNothing = d => d.minRet ? `the fund sells its stake back to the company at its money plus ${PE.HURDLE * 100}% a year${d.drag ? ', and sells the whole company if cash is short' : `; any part the company cannot pay becomes a two-year note at ${PE.NOTE}%`}` : d.drag ? 'the fund uses its drag-along right and sells the whole company' : 'the fund sells its stake to another investor';

const close = (G, how, value) => {
  const d = G.co.peDeal;
  (G.co.peHist = G.co.peHist || []).push({ fund: d.fund, amt: d.amt, day: d.day, exit: G.day, how, value, irr: PE.irr(G, value) });
  G.co.peDeal = null;
};
const ret = (G, v) => `${$m(v)} for its ${$m(G.co.peDeal.amt)}, ${pc(PE.irr(G, v))} a year`;

// ---------- ways out ----------
// buy the stake back: through the company (the shares are cancelled) or personally (your stake grows)
PE.buyout = (G, who, early) => {
  const d = G.co.peDeal; if (!d) return 'No fund is invested';
  const price = PE.price(G, early);
  if (who === 'me') {
    if (G.co.playerCash < price) return `You have ${$m(G.co.playerCash)} of your own money from dividends; the stake costs ${$m(price)}`;
    G.co.playerCash -= price; G.co.playerShares += d.sh;
  } else {
    if (!E.ensureCash(G, price)) return `The company has ${$m(E.liquidity(G))} of cash and investments; the stake costs ${$m(price)}`;
    E.cash(G, 'equity', -price); G.co.shares -= d.sh;
  }
  E.news(G, `${d.fund} sells out`, `${who === 'me' ? 'You buy' : 'The company buys back'} its stake for ${$m(price)}: the fund makes ${ret(G, price)}. Your stake rises to ${pc(G.co.playerShares / G.co.shares)}.`, 'co');
  close(G, who === 'me' ? 'bought by the owner' : 'bought back by the company', price);
  return null;
};
PE.ipoBlock = G => { const o = E.equityOffer(G, 'ipo'); return o && o.err ? o.err : null; };
// in a listing the fund sells its whole stake to new shareholders; under the put the company tops it up
PE.ipoExit = (G, ipoPnav) => {
  const d = G.co.peDeal; if (!d) return;
  const v = d.sh * navPS(G) * ipoPnav, top = Math.max(0, PE.guar(G) - v);
  if (top > 0) E.cash(G, 'equity', -top);
  E.news(G, `${d.fund} sells in the listing`, `The fund sells its ${pc(PE.stake(G))} stake to new shareholders for ${$m(v)}${top ? ` and the company pays ${$m(top)} to make up its minimum return` : ''}: ${ret(G, v + top)}.`, 'co');
  close(G, 'sold in the listing', v + top);
};
// a listing that raises no new money, only to let the fund out
PE.listForExit = G => {
  const err = PE.ipoBlock(G); if (err) return err;
  const o = E.equityOffer(G, 'ipo');
  PE.ipoExit(G, o.pnav);
  G.co.listed = true; G.co.listDay = G.day; E.book(G, 'fin', -2 * MIL * E.idx(G));
  E.news(G, `${G.name} lists its shares`, 'The listing raises no new money; it costs about $2m, then $1.5m a year for as long as the company is listed.', 'co');
  return null;
};
// nobody arranged an exit: the terms decide
PE.lapse = G => {
  const d = G.co.peDeal; if (!d) return;
  if (d.minRet) {
    const price = PE.price(G);
    if (E.ensureCash(G, price)) { E.cash(G, 'equity', -price); G.co.shares -= d.sh; E.news(G, `${d.fund} exercises its put`, `The company must buy back the stake for ${$m(price)}: ${ret(G, price)}. Your stake rises to ${pc(G.co.playerShares / G.co.shares)}.`, 'bad'); close(G, 'put to the company', price); return; }
    if (d.drag) { PE.dragSale(G); return; }
    // the part the company cannot pay becomes a note to the fund
    if (SG.Inv) { SG.Inv.raise(G, Infinity); SG.SK.raise(G, Infinity); } // everything the company holds goes towards the put
    const paid = Math.max(0, G.co.cash), note = price - paid;
    E.cash(G, 'equity', -paid); E.noncash(G, 'equity', -note); E.noncash(G, 'debt', note); G.co.shares -= d.sh;
    G.loans.push({ id: E.uid(G), kind: 'note', lender: d.fund, amt: note, bal: note, margin: 0, coupon: PE.NOTE, start: G.day, end: Math.round(G.day + 2 * YR), amortQ: note / 8, nextQ: G.day + 91, ships: [], vmc: null });
    E.news(G, `${d.fund} exercises its put`, `The company owes ${$m(price)} for the stake but has only ${$m(paid)} of cash. The rest, ${$m(note)}, becomes a two-year note at ${PE.NOTE}%, repaid quarterly.`, 'bad');
    E.alert(G, `Note to ${d.fund}`, `${$m(note)} at ${PE.NOTE}% is now part of your debt (Finance tab, Debt and financing). Missing a payment is a default.`, null, true);
    close(G, 'put to the company, partly on a note', price);
    return;
  }
  if (d.drag) { PE.dragSale(G); return; }
  const v = PE.fair(G) * 0.85;
  E.news(G, `${d.fund} sells its stake`, `With no buyout or listing arranged, the fund sells its ${pc(PE.stake(G))} stake to another investor for ${$m(v)}, a discount to its value: ${ret(G, v)}. The new shareholder has no special rights.`, 'co');
  close(G, 'sold to another investor', v);
};
// drag-along: the fund sells the whole company to a trade buyer and the owner has to sell too
PE.dragSale = G => {
  const d = G.co.peDeal, nav = Math.max(0, E.nav(G)), mult = clamp(E.pnav(G) + 0.10, 0.5, 1.1), P = nav * mult;
  const pro = P * d.sh / G.co.shares, fund = d.minRet ? Math.max(pro, Math.min(PE.guar(G), P)) : pro;
  const others = G.co.shares - d.sh, mine = others > 0 ? (P - fund) * G.co.playerShares / others : 0;
  const rivals = SG.Rivals && G.rv ? G.rv.cos.map(c => SG.Rivals.name(G, c.id)).filter(Boolean) : [];
  const buyer = rivals.length ? SG.pick(G, rivals) : 'a trade buyer';
  E.news(G, `${d.fund} sells ${G.name}`, `Using its drag-along right, the fund sells the whole company to ${buyer} for ${$m(P)} (${Math.round(mult * 100)}% of NAV). The fund receives ${$m(fund)}${d.minRet && fund > pro ? ' including its minimum return' : ''}; you receive ${$m(mine)}.`, 'bad');
  close(G, 'company sold under the drag-along', fund);
  G.co.playerCash += mine; G.co.playerShares = 0;
  G.over = { sold: true, reason: `${d.fund} used its drag-along right: the exit was not arranged in time, so the fund sold the whole company to ${buyer} for ${$m(P)}, ${Math.round(mult * 100)}% of net asset value.`, price: P, mine };
};

// ---------- the exit, day by day ----------
PE.day = G => {
  const co = G.co;
  // saves from before exit terms: an earlier stake becomes a plain deal due in three years
  if (co.pe > 0 && !co.peDeal) {
    co.peDeal = { fund: SG.pick(G, PE.FUNDS), sh: Math.min(co.pe, co.shares - co.playerShares), amt: co.pe * navPS(G) * 0.75, day: G.day, end: Math.round(G.day + 3 * YR), yrs: 3, minRet: false, drag: false, pnav: 0.75 };
    delete co.pe;
  }
  const d = co.peDeal; if (!d || G.over) return;
  if (!d.warned && d.end - G.day <= YR && G.day < d.end) {
    d.warned = true;
    E.alert(G, `${d.fund} exits in a year`, `Its ${d.yrs}-year term ends in ${SG.fmtMonth(SG.monthIdx(d.end))}. Buy its stake through the company or with your own money, or list the company. If no exit is arranged, ${PE.ifNothing(d)}.`, null, false, 'pe');
  }
  if (G.day >= d.end && !d.asked) { d.asked = true; E.decide(G, null, 'peExit', { due: 60 }); }
};
PE.decision = G => {
  const d = G.co.peDeal, price = PE.price(G), ipo = PE.ipoBlock(G), viaCo = pc(G.co.playerShares / (G.co.shares - d.sh)), viaMe = pc((G.co.playerShares + d.sh) / G.co.shares);
  const o = [
    ['co', `Company buys back the stake, about ${$m(price)}`, `Company cash ${$m(G.co.cash)}${SG.Inv && SG.Inv.funds(G) ? ` and investments ${$m(SG.Inv.funds(G))}` : ''}; your stake rises to ${viaCo}`],
    ['me', `Buy the stake yourself, about ${$m(price)}`, `Your own money from dividends: ${$m(G.co.playerCash)}; your stake rises to ${viaMe}`],
  ];
  if (!ipo) o.push(['ipo', 'List the company; the fund sells in the listing', `About $2m to list, then $1.5m a year${d.minRet ? '; the company tops the fund up to its minimum return' : ''}`]);
  o.push(['none', 'Do nothing', PE.ifNothing(d).replace(/^t/, 'T')]);
  return { t: `${d.fund} wants to exit`, x: `The fund has held ${pc(PE.stake(G))} of the company since ${SG.fmtMonth(SG.monthIdx(d.day))} and its ${d.yrs}-year term is up. It invested ${$m(d.amt)}; the stake is worth about ${$m(PE.fair(G))} today${d.minRet ? ` and the put guarantees it ${$m(PE.guar(G))}` : ''}. Arrange its exit within 60 days.`, o };
};
// false when the chosen way out is not possible, so the question stays open
PE.resolve = (G, p, opt) => {
  if (!G.co.peDeal) return true;
  if (opt === 'none') { PE.lapse(G); return true; }
  const err = opt === 'ipo' ? PE.listForExit(G) : PE.buyout(G, opt, false);
  if (err) { E.alert(G, 'Fund exit not arranged', `${err}. Choose another way before the deadline.`, null, false, 'pe'); return false; }
  return true;
};
})();
