// Repayment plan and payment warnings: what the company must pay on its loans, bonds, preferred equity, newbuildings and
// ship purchases in the coming months, whether cash, funds and earnings will cover it, a warning before a payment the
// company cannot make, and a lender's deferral of one repayment.
(function () {
const SG = window.SG, E = SG.E, clamp = SG.clamp, MIL = 1e6;
const RP = SG.RP = {};
const $m = v => Math.abs(v) < 0.1 * MIL ? '$' + Math.round(v / 1e3) + 'k' : '$' + (Math.abs(v) >= 9.95 * MIL ? Math.round(v / MIL) : (v / MIL).toFixed(1)) + 'm';
RP.KIND = { int: 'Interest', am: 'Repayment', ball: 'Balloon', bond: 'Bond repayment', pref: 'Preferred dividend', prefRed: 'Preferred equity redemption', pe: 'Private equity exit', nb: 'Newbuilding instalment', nbLoan: 'Loan at delivery', snp: 'Ship purchase balance', sale: 'Ship sale, less her loan' };

// every payment due in the next `days` days: { d, k, who, v, id } (v > 0 is cash out; a loan drawn at delivery is negative)
RP.items = (G, days = 366) => {
  const h = G.day + days, out = [], add = (d, k, who, v, id) => { d = Math.max(G.day, d); if (Math.abs(v) > 1 && d <= h) out.push({ d, k, who, v, id }); };
  for (const l of G.loans) {
    const rate = E.loanRate(G, l) / 100; let bal = l.bal;
    // a loan whose ships are all sold ends at their handover, out of the price (the 'sale' items below)
    const ss = (l.ships || []).map(id => E.ship(G, id)).filter(Boolean), gone = ss.length && ss.every(s => s.st === 'sold' || s.st === 'scrapping') ? Math.max(...ss.map(s => E.saleDue(G, s))) : Infinity;
    for (let q = l.nextQ; q <= Math.min(h, l.end, gone) && bal > 0; q += 91) {
      add(q, 'int', l.lender, bal * rate / 4, l.id);
      const a = l.skipQ === q ? 0 : Math.min(bal, l.amortQ || 0); add(q, 'am', l.lender, a, l.id); bal -= a;
    }
    if (bal > 1 && l.end < gone) add(l.end, l.kind === 'bond' ? 'bond' : 'ball', l.lender, bal, l.id);
  }
  for (const p of G.prefs) {
    for (let q = p.nextQ; q <= Math.min(h, p.end); q += 91) add(q, 'pref', 'Preferred shareholders', p.amt * p.rate / 400, p.id);
    add(p.end, 'prefRed', 'Preferred shareholders', p.amt, p.id);
  }
  const d = G.co.peDeal; if (d && d.minRet && SG.PE) add(d.end, 'pe', d.fund || 'Private equity fund', Math.max(SG.PE.guar(G, d.end), SG.PE.fair(G)), null);
  for (const n of G.nbs) for (const ins of n.sched) if (!ins.paid) {
    const name = SG.CLASS[n.cls].name + ' newbuilding';
    add(ins.d, 'nb', name, n.price * ins.pct, n.id);
    if (ins.label === 'Delivery' && n.fin === 'eca' && n.eca) add(ins.d, 'nbLoan', `${n.eca.lender} (export credit)`, -n.price * n.eca.share, n.id);
    else if (ins.label === 'Delivery' && n.fin === 'bank') add(ins.d, 'nbLoan', 'Delivery loan, not yet signed', -n.price * 0.6, n.id);
  }
  for (const s of G.ships) if (s.st === 'sold' || s.st === 'scrapping') add(E.saleDue(G, s), 'sale', s.name, -E.saleNet(G, s), s.id);
  for (const s of G.snpDeals || []) if (!s.done) add(s.deliv, 'snp', SG.CLASS[s.o.cls].name + ' purchase', s.price - s.dep, s.id);
  return out.sort((a, b) => a.d - b.d);
};
// operating cash flow per day over the last three complete months, before interest and finance costs
RP.ocf = G => {
  const rows = G.ledHist.slice(-3); if (!rows.length) return 0;
  let v = 0; for (const r of rows) for (const k in r) if (k !== 'm' && !k.startsWith('cf_') && !['dep', 'gain', 'invgain', 'interest', 'prefdiv', 'fin'].includes(k)) v += r[k];
  return v / (rows.length * 30.4);
};
// cash and funds that can be used at once
RP.avail = G => G.co.cash + (SG.Inv ? SG.Inv.funds(G) * 0.997 : 0);
// the outlook: payments by date against cash, funds and expected earnings (counted at 80% when positive)
RP.outlook = (G, days = 366) => {
  const items = RP.items(G, days), a0 = RP.avail(G), ocf = RP.ocf(G), per = ocf > 0 ? 0.8 * ocf : ocf;
  let cum = 0, short = null; const days0 = new Map(), o = {};
  for (const it of items) { const r = days0.get(it.d) || days0.set(it.d, { d: it.d, v: 0, items: [] }).get(it.d); r.v += it.v; r.items.push(it); }
  for (const r of days0.values()) {
    cum += r.v; r.left = a0 + per * (r.d - G.day) - cum;
    // a shortfall counts from $0.1m or 2% of the payment; the margin keeps a warning up while the cushion is thin
    if (!short && r.v > 0 && r.left < -Math.max(0.1 * MIL, 0.02 * r.v)) short = { d: r.d, v: -r.left, due: r.v, items: r.items };
    if (!o.thin && r.v > 0 && r.left < 0.1 * r.v) o.thin = r.d;
  }
  return { items, a0, ocf, per, days: [...days0.values()], short, thin: o.thin };
};

// ---------- warnings and missed payments (daily, from E.financeDay) ----------
RP.day = G => {
  for (const l of G.loans) if (l.late && G.co.cash >= 0) { delete l.late; E.news(G, `${l.lender}: arrears paid`, 'The default interest ends.', 'co'); }
  const o = RP.outlook(G, 45), s = o.short;
  // the warning goes when the money is there; it comes back without stopping the game unless the date is closer
  if (!s) { if (G.dueWarn && o.thin !== G.dueWarn.d) G.alerts = G.alerts.filter(a => a.k !== 'due'); if (G.dueWarn && G.dueWarn.d < G.day) G.dueWarn = null; return; }
  const left = s.d - G.day, stage = left <= 3 ? 3 : left <= 14 ? 2 : 1, w = G.dueWarn, same = w && w.d === s.d && w.stage >= stage;
  if (same && G.alerts.some(a => a.k === 'due')) return;
  G.dueWarn = { d: s.d, stage: Math.max(stage, same ? w.stage : 0) };
  const who = [...new Set(s.items.filter(i => i.v > 0).map(i => i.who))].join(', ');
  E.alert(G, left <= 0 ? 'Payment due today' : `Payment due in ${left} day${left === 1 ? '' : 's'}`,
    `${$m(s.due)} falls due on ${SG.fmtDate(s.d)} to ${who}, and the company will be about ${$m(s.v)} short. Raise the money before then: sell funds or shares, sell a ship, borrow against unmortgaged ships or refinance, ask the lender to defer the repayment (Finance, Debt and financing), or raise equity. A missed payment costs 2 points of default interest and hurts your credit; after 60 days without cash the company fails.`, null, !same, 'due');
};
// a scheduled loan payment the company cannot make in full
RP.missed = (G, l, due) => {
  if (l.late) return;
  l.late = true; SG.CR.note(G, 'dflt', l.lender); G.co.rep = clamp(G.co.rep - 1, 0, 100);
  E.alert(G, `Payment missed: ${l.lender}`, `${$m(due)} was due and the company could not pay it in full. ${l.lender} charges 2 points of default interest until cash is positive again. After 60 days without cash the company fails.`, null, true);
};

// ---------- deferral of the next repayment ----------
RP.deferCheck = (G, l) => {
  if (!l || l.kind === 'bond') return 'Bonds cannot defer payments.';
  if (!(l.amortQ > 0) || l.nextQ > l.end) return 'No repayment is scheduled before maturity.';
  if (l.skipQ === l.nextQ) return 'The next repayment is already deferred.';
  if (l.nextQ - G.day > 92) return 'Lenders consider a deferral only for the next payment within three months.';
  if (l.deferAt && G.day - l.deferAt < 365) return `${l.lender} deferred a repayment in the last twelve months.`;
  if (l.deferNo && G.day - l.deferNo < 60) return `${l.lender} refused recently; it will look again after ${SG.fmtDate(l.deferNo + 60)}.`;
  return null;
};
RP.deferAmt = l => Math.min(l.bal, l.amortQ);
RP.deferFee = l => 0.005 * RP.deferAmt(l);
RP.defer = (G, id) => {
  const l = G.loans.find(x => x.id === id), err = RP.deferCheck(G, l); if (err) return { err };
  const coll = l.ships.reduce((a, sid) => { const s = E.ship(G, sid); return a + (s ? E.value(G, s) : 0); }, 0), cover = l.ships.length ? coll / Math.max(1, l.bal) : null;
  let p = SG.CR.waiverP(G); if (l.vmc && cover != null && cover < l.vmc) p *= 0.6; if (l.late) p *= 0.8;
  if (p < 0.45) { l.deferNo = G.day; return { no: true, text: `${l.lender} refuses: ${l.vmc && cover != null && cover < l.vmc ? 'the ships no longer cover the loan as agreed, and ' : ''}your credit profile is too weak for it to wait. Find the money elsewhere.` }; }
  const amt = RP.deferAmt(l), fee = RP.deferFee(l);
  E.book(G, 'fin', -fee); E.slLoan(G, l, 'fin', -fee);
  l.skipQ = l.nextQ; l.deferAt = G.day; SG.CR.note(G, 'waiver', l.lender);
  E.news(G, `${l.lender} defers a repayment`, `The ${$m(amt)} due on ${SG.fmtDate(l.nextQ)} moves to maturity, for a fee of ${$m(fee)}. Interest is still due.`, 'co');
  return { ok: true, text: `${l.lender} agrees: the ${$m(amt)} repayment moves to maturity. Fee ${$m(fee)}; the interest is still due on ${SG.fmtDate(l.nextQ)}.` };
};
})();
