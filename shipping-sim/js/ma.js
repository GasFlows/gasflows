// Takeovers: an offer to all shareholders of a listed company, talks with the owners of a private one, subsidiaries
// run by their own managers, and integration into the company. Shares are held through SG.SK (G.stk.h); this file keeps
// G.ma: s subsidiaries { pay share of profits paid out, since, inj last money put in }, neg open talks { ask per cent
// of the company in $, pat patience }, bid the offer to shareholders under way, cool companies that broke off talks.
(function () {
const SG = window.SG, E = SG.E, SK = SG.SK, clamp = SG.clamp, MIL = 1e6;
const MA = SG.MA = {};
const R = () => SG.Rivals;
const $m = v => (v < 0 ? '−' : '') + '$' + (Math.abs(v) / MIL).toFixed(1) + 'm', pc = v => (v * 100).toFixed(1) + '%';
MA.FEE = 0.01;      // advisers, lawyers and banks, of the price
MA.WEEKS = 4;       // an offer to shareholders stays open this long
MA.get = G => G.ma || (G.ma = { s: {}, neg: {}, bid: null, cool: {} });
// a fixed random number per company, year and purpose, so that asking again does not change the answer
const fix = (G, id, k) => {
  let h = (Math.imul(G.seed || 1, 2654435761) ^ (SG.yearOf(G.day) * 40503 + k * 977)) >>> 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 2246822519) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 3266489917) >>> 0; h ^= h >>> 16; return (h >>> 0) / 4294967296;
};
MA.sub = (G, id) => SK.ctl(G, id) ? (MA.get(G).s[id] || (MA.get(G).s[id] = { pay: 0.5, since: G.day })) : null;
MA.subs = G => SK.ids(G).filter(id => SK.ctl(G, id));
MA.esc = G => (G.ma && G.ma.bid ? G.ma.bid.esc : 0); // cash set aside for an offer, counted with the investments

// ---------- who sells, and for how much ----------
MA.KIND = { listed: 'shareholders', family: 'the family', fund: 'its investors', owners: 'its owners' };
MA.kind = (G, id) => { const d = R().def(G, id); return d.ls ? 'listed' : d.st === 'trad' ? 'family' : d.st === 'fund' ? 'fund' : 'owners'; };
// share of the world fleet, by deadweight, that the company and the target would own together in each segment
const shareAfter = (G, id) => {
  const co = R().co(G, id), seg = {}, world = {}, add = (cls, n) => { const s = SG.CLASS[cls].seg; seg[s] = (seg[s] || 0) + n * SG.CLASS[cls].dwt; };
  for (const c in co.f) for (const y in co.f[c]) add(c, co.f[c][y]);
  for (const s of G.ships) if (s.own !== 'tcin') add(s.cls, 1);
  for (const x of MA.subs(G)) { const o = R().co(G, x); if (o && x !== id) for (const c in o.f) for (const y in o.f[c]) add(c, o.f[c][y]); }
  for (const c of SG.CLASSES) world[c.seg] = (world[c.seg] || 0) + R().world(G, c.id) * c.dwt;
  let worst = 0, at = null; for (const s in seg) { const v = seg[s] / Math.max(1, world[s]); if (v > worst) { worst = v; at = s; } }
  return { v: worst, seg: at };
};
// why the company cannot be bought now, or null
MA.why = (G, id) => {
  const co = R().co(G, id), d = co && R().def(G, id), m = MA.get(G); if (!co) return 'This company has left the market.';
  if (d.st === 'state') return 'The state will not sell its shipping group.';
  if (d.st === 'shadow') return 'Its owners are hard to trace and its tankers trade outside the mainstream: no bank, insurer or major charterer would back the deal.';
  if (m.cool[id] > G.day) return `${MA.KIND[MA.kind(G, id)].replace(/^./, c => c.toUpperCase())} broke off talks. They will listen again from ${SG.fmtDate(m.cool[id])}.`;
  if (m.bid && m.bid.id !== id) return `Your offer for ${R().name(G, m.bid.id)} is still open. Finish it first.`;
  const ctl = SK.ctl(G, id);
  if (!ctl && !d.ls && fix(G, id, 1) < (d.st === 'trad' ? 0.35 : 0.15)) return `${MA.KIND[MA.kind(G, id)].replace(/^./, c => c.toUpperCase())} do not want to sell this year.`;
  const s = shareAfter(G, id); if (!ctl && s.v > 0.3) return `Together you would own ${Math.round(s.v * 100)}% of the world's ${R().segWord(s.seg)} fleet. Competition authorities would block the deal.`;
  return null;
};
// the lowest value of the whole company, $, at which its owners sell control: never much below what it owns,
// and above its market value by a premium that depends on the owners and on how badly they need a buyer
MA.res = (G, id) => {
  const d = R().def(G, id), co = R().co(G, id), nav = SK.nav(G, id), ctl = SK.ctl(G, id), base = d.ls ? Math.max(SK.cap(G, id), 0.8 * SK.fair(G, id)) : SK.fair(G, id), f = fix(G, id, 2);
  let prem = ctl ? 0.08 + 0.08 * f : d.ls ? 0.2 + 0.15 * f : d.st === 'trad' ? 0.35 + 0.3 * f : d.st === 'fund' ? 0.1 + 0.2 * f : 0.2 + 0.25 * f;
  if (R().health(G, co) >= 2) prem -= 0.1;
  return Math.max(0.98 * Math.max(0, nav), base * (1 + prem), 0.3 * MIL);
};
// what the advisers think the owners will take, give or take a few per cent; and what the board or owners ask
MA.guess = (G, id) => MA.res(G, id) * (0.97 + 0.06 * fix(G, id, 3));
MA.ask = (G, id) => MA.res(G, id) * (1.03 + 0.06 * fix(G, id, 4));

// ---------- an offer to all shareholders of a listed company ----------
// share of the remaining shares that will be tendered at a price per share
const tender = (x) => 1 / (1 + Math.exp(-(x - 1) / 0.05));
MA.expect = (G, id, px) => { const k = SK.get(G), n = SK.hold(G, id) ? SK.hold(G, id).n : 0, a = tender(px * k.sh[id] / MA.guess(G, id)); return { a, own: (n + a * (k.sh[id] - n)) / k.sh[id] }; };
// the part of the price paid in the company's own shares, which needs a listing
MA.sharesOk = G => !!G.co.listed;
const ownShares = (G, v) => { const p = E.sharePrice(G), n = v / p; if (G.co.playerShares / (G.co.shares + n) <= 0.5) return null; return n; };
const pay = (G, cash, shares) => {
  if (cash > 0) E.cash(G, 'inv', -cash);
  if (shares > 0) { const n = ownShares(G, shares); G.co.shares += n; E.noncash(G, 'equity', shares); E.noncash(G, 'inv', -shares); }
};
// moves n shares to the company at a total cost, booking the difference to their value at once
const take = (G, id, n, cost) => {
  const k = SK.get(G), h = k.h[id] || (k.h[id] = { n: 0, c: 0, dv: 0 }), v0 = SK.total(G);
  h.n = Math.min(k.sh[id], h.n + n); h.c += cost; SK.refresh(G);
  E.pl(G, 'invgain', SK.total(G) - v0 - cost); // fresh prices for every stake
  if (SK.ctl(G, id)) MA.sub(G, id);
};
MA.check = (G, id, px, cashPart) => {
  const why = MA.why(G, id); if (why) return why;
  const k = SK.get(G), h = SK.hold(G, id), rest = k.sh[id] - (h ? h.n : 0);
  if (!SK.isListed(G, id)) return 'Not listed: talk to the owners instead.';
  if (MA.get(G).bid) return 'Your offer is already open.';
  if (!(px > 0)) return 'Enter a price per share.';
  if (px < SK.price(G, id)) return `Nobody would sell below today's share price of $${SK.price(G, id).toFixed(2)}.`;
  if (cashPart < 1 && !MA.sharesOk(G)) return 'Only a listed company can pay with its own shares.';
  if (cashPart < 1 && !ownShares(G, rest * px * (1 - cashPart))) return 'Paying this much in new shares would cost you the majority of your own company.';
  const need = rest * px * cashPart + rest * px * MA.FEE;
  if (E.liquidity(G) < need) return `The offer must be fully funded: it needs ${$m(need)} of cash and funds, and the company has ${$m(E.liquidity(G))}.`;
  return null;
};
MA.offer = (G, id, px, cashPart) => {
  const err = MA.check(G, id, px, cashPart); if (err) return err;
  const k = SK.get(G), h = SK.hold(G, id), rest = k.sh[id] - (h ? h.n : 0), esc = rest * px * cashPart, fee = Math.max(0.5 * MIL, rest * px * MA.FEE);
  E.ensureCash(G, esc + fee); E.cash(G, 'inv', -esc); E.book(G, 'ga', -fee);
  MA.get(G).bid = { id, px, cash: cashPart, start: G.day, end: G.day + MA.WEEKS * 7, esc, riv: null };
  const name = R().name(G, id), prem = px / SK.price(G, id) - 1;
  E.news(G, `${G.name} bids for ${name}`, `$${px.toFixed(2)} a share, ${Math.round(prem * 100)}% above the market price, ${$m(rest * px)} for the shares it does not own. The offer is open until ${SG.fmtDate(G.day + MA.WEEKS * 7)}.`, 'co');
  return null;
};
MA.raise = (G, px) => {
  const b = MA.get(G).bid; if (!b) return 'No offer is open.';
  if (!(px > b.px)) return `Enter more than your current $${b.px.toFixed(2)}.`;
  const k = SK.get(G), h = SK.hold(G, b.id), rest = k.sh[b.id] - (h ? h.n : 0), add = rest * (px - b.px) * b.cash;
  if (!E.ensureCash(G, add)) return `Raising the offer needs ${$m(add)} more cash.`;
  if (b.cash < 1 && !ownShares(G, rest * px * (1 - b.cash))) return 'Paying this much in new shares would cost you the majority of your own company.';
  E.cash(G, 'inv', -add); b.esc += add; b.px = px; b.end = Math.max(b.end, G.day + 14);
  E.news(G, `${G.name} raises its offer for ${R().name(G, b.id)}`, `$${px.toFixed(2)} a share. The offer is open until ${SG.fmtDate(b.end)}.`, 'co');
  return null;
};
MA.withdraw = G => { const b = MA.get(G).bid; if (!b) return; E.cash(G, 'inv', b.esc); G.ma.bid = null; G.ma.cool[b.id] = G.day + 365; E.news(G, `${G.name} withdraws its offer for ${R().name(G, b.id)}`, 'The cash set aside returns to the company.', 'co'); };
// a competitor may bid as well, above the player's price
const rival = (G, b) => {
  const co = R().co(G, b.id), main = R().main(G, co), mine = R().sum(G, co);
  const a = R().get(G).cos.filter(c => c !== co && !SK.ctl(G, c.id) && !['state', 'shadow'].includes(R().def(G, c.id).st) && R().main(G, c) === main && c.x < 1).map(c => ({ c, s: R().sum(G, c) })).filter(x => x.s.nav > 1.5 * mine.nav && x.s.ltv < 0.6);
  if (!a.length || SG.rand(G.rv) > 0.18) return;
  const to = SG.wpick(G.rv, a, x => x.s.nav).c, px = Math.max(b.px, MA.res(G, b.id) / SK.get(G).sh[b.id]) * (1.05 + 0.08 * SG.rand(G.rv));
  b.riv = { id: to.id, px };
  E.alert(G, `${R().name(G, to.id)} bids for ${R().name(G, b.id)} too`, `It offers $${px.toFixed(2)} a share, above your $${b.px.toFixed(2)}. Raise your offer before ${SG.fmtDate(b.end)} or let it win; it would then buy your shares as well.`, null, true);
};
const settle = (G, b) => {
  const m = MA.get(G), k = SK.get(G), id = b.id, co = R().co(G, id), name = R().name(G, id); m.bid = null;
  if (!co) { E.cash(G, 'inv', b.esc); return; }
  if (b.riv && b.riv.px >= b.px && R().co(G, b.riv.id)) {
    E.cash(G, 'inv', b.esc);
    E.alert(G, `${R().name(G, b.riv.id)} wins ${name}`, `Shareholders take the higher offer. The cash you set aside returns to the company.`, null, true);
    R().absorb(G, co, R().co(G, b.riv.id), b.riv.px * k.sh[id] / 2 / MIL, b.riv.px);
    return;
  }
  const h = SK.hold(G, id), n0 = h ? h.n : 0, rest = k.sh[id] - n0, x = b.px * k.sh[id] / MA.res(G, id) * Math.exp(0.03 * SG.randn(G.rv));
  let n = rest * tender(x); if (n0 + n <= 0.5 * k.sh[id]) n = 0;
  if (!n) { E.cash(G, 'inv', b.esc); m.cool[id] = G.day + 365; E.alert(G, `Offer for ${name} fails`, `Too few shareholders accepted $${b.px.toFixed(2)} a share: you would have held ${pc((n0 + rest * tender(x)) / k.sh[id])}. The cash returns to the company; you may bid again in a year.`, null, true); return; }
  if (n0 + n >= 0.9 * k.sh[id]) n = rest; // the rest are bought out at the same price
  const cash = n * b.px * b.cash, shares = n * b.px * (1 - b.cash);
  E.cash(G, 'inv', b.esc); if (!E.ensureCash(G, cash)) { n = Math.min(n, Math.max(0, G.co.cash) / (b.px * b.cash) * 0.999); }
  pay(G, n * b.px * b.cash, n * b.px * (1 - b.cash)); take(G, id, n, n * b.px);
  const sub = MA.sub(G, id); if (sub) sub.px = b.px;
  E.alert(G, `${name} is yours`, `Shareholders tendered ${pc(n / rest)} of the shares. You now own ${pc(SK.frac(G, id))} of ${name}${shares ? `, paid ${$m(cash)} in cash and ${$m(shares)} in new shares of ${G.name}` : ` for ${$m(cash)}`}. Its manager keeps running it; you can change that on its page.`, null, true);
  E.news(G, `${G.name} takes control of ${name}`, `${pc(SK.frac(G, id))} of the shares for $${b.px.toFixed(2)} each.`, 'co');
};

// ---------- talks with the owners of a private company, or with the other shareholders of a subsidiary ----------
// buy the shares that take the company to `to` (0.51, 0.75 or 1) for amt $, part in cash
MA.talk = (G, id, to, amt, cashPart) => {
  const why = MA.why(G, id); if (why) return { err: why };
  const m = MA.get(G), f0 = SK.frac(G, id), q = to - f0; if (q < 0.005) return { err: 'You already own that much.' };
  if (SK.isListed(G, id) && !SK.ctl(G, id)) return { err: 'Listed: make an offer to all shareholders instead.' };
  if (!(amt > 0)) return { err: 'Enter an amount.' };
  if (cashPart < 1 && !MA.sharesOk(G)) return { err: 'Only a listed company can pay with its own shares.' };
  if (cashPart < 1 && !ownShares(G, amt * (1 - cashPart))) return { err: 'Paying this much in new shares would cost you the majority of your own company.' };
  if (E.liquidity(G) < amt * cashPart) return { err: `The company has ${$m(E.liquidity(G))} of cash and funds.` };
  const per = amt / q, min = MA.res(G, id) * (to < 0.99 ? 1.05 : 1), n = m.neg[id] || (m.neg[id] = { ask: MA.ask(G, id) * (to < 0.99 ? 1.05 : 1), pat: 4 });
  n.day = G.day; const who = MA.KIND[MA.kind(G, id)];
  if (per >= min) { delete m.neg[id]; MA.buy(G, id, q, amt, cashPart); return { ok: true, text: `${who.replace(/^./, c => c.toUpperCase())} accept. You now own ${pc(SK.frac(G, id))} of ${R().name(G, id)}.` }; }
  if (per >= 0.8 * min) { n.ask = Math.max(min * 1.01, n.ask - 0.45 * (n.ask - per)); if (per < 0.92 * min) n.pat--; }
  else n.pat -= 2;
  if (n.pat <= 0) { delete m.neg[id]; m.cool[id] = G.day + 180; SK.untrack(G, id); return { off: true, text: `${who.replace(/^./, c => c.toUpperCase())} break off talks. They will not listen to another offer for six months.` }; }
  return { text: `${who.replace(/^./, c => c.toUpperCase())} turn the offer down and ask for ${$m(n.ask * q)} for ${pc(q)} of the company.${n.pat <= 1 ? ' Their patience is running out.' : ''}` };
};
MA.buy = (G, id, q, amt, cashPart) => {
  if (!SK.get(G).px[id]) SK.track(G, id);
  const k = SK.get(G), fee = Math.max(0.3 * MIL, amt * MA.FEE), first = !SK.ctl(G, id);
  E.ensureCash(G, amt * cashPart + fee); E.book(G, 'ga', -fee);
  pay(G, amt * cashPart, amt * (1 - cashPart)); take(G, id, q * k.sh[id], amt);
  const name = R().name(G, id), sub = MA.sub(G, id); if (sub) sub.px = amt / (q * k.sh[id]);
  E.news(G, first ? `${G.name} buys ${name}` : `${G.name} buys more of ${name}`, `${pc(q)} of the company for ${$m(amt)}. ${G.name} now owns ${pc(SK.frac(G, id))}.`, 'co');
};
MA.negOf = (G, id) => { const n = G.ma && G.ma.neg[id]; return n && G.day - n.day < 60 ? n : null; };

// ---------- subsidiaries ----------
// profits paid to the shareholders each quarter, and cash put in when the manager runs short
MA.payout = (G, co, need) => {
  const s = MA.sub(G, co.id), t = SG.ymd(G.day); if (!s || t.m % 3 !== 0 || !(s.pay > 0)) return;
  const net = co.q.slice(-3).reduce((a, q) => a + q[2], 0), amt = Math.min(net * s.pay, co.cash - 1.5 * need);
  if (amt > 0.05) { co.cash = Math.round((co.cash - amt) * 100) / 100; co.dv = Math.round(((co.dv || 0) + amt) * 100) / 100; SK.dividend(G, co, amt); }
};
MA.needs = (G, id) => { const co = R().co(G, id); if (!co) return 0; const a = R().sum(G, co); return co.cash < 0.04 * a.assets || R().health(G, co) >= 2 ? Math.max(1, 0.1 * a.assets - co.cash) * MIL : 0; };
MA.inject = (G, id, amt) => {
  const co = R().co(G, id), s = MA.sub(G, id); if (!co || !s) return 'You do not control this company.';
  const need = MA.needs(G, id); if (!need) return 'It has enough cash; the manager does not need more.';
  if (!(amt > 0)) return 'Enter an amount.';
  if (amt > need * 1.5) return `The manager needs about ${$m(need)}.`;
  if (!E.ensureCash(G, amt)) return `The company has ${$m(Math.max(0, G.co.cash))} of cash.`;
  const k = SK.get(G), px = k.px[id], n = amt / px;
  E.cash(G, 'inv', -amt); k.sh[id] += n; co.cash = Math.round((co.cash + amt / MIL) * 100) / 100; take(G, id, n, amt); s.inj = G.day;
  E.news(G, `${G.name} puts money into ${R().name(G, id)}`, `${$m(amt)} of new equity. Your stake is now ${pc(SK.frac(G, id))}.`, 'co');
  return null;
};
MA.diluted = (G, co, amt, wasCtl) => {
  const id = co.id, f = SK.frac(G, id), name = R().name(G, id);
  if (wasCtl && !SK.ctl(G, id)) { delete MA.get(G).s[id]; E.alert(G, `You lose control of ${name}`, `It raised ${$m(amt * MIL)} from other investors because it ran short of cash. Your stake falls to ${pc(f)}.`, null, true); }
  else if (wasCtl) E.alert(G, `${name} raises new equity`, `It raised ${$m(amt * MIL)} from other investors because it ran short of cash. Your stake falls to ${pc(f)}. Put money in yourself next time to keep your share.`, null, false);
};
// what integration would bring in, $; the other shareholders get a tenth above the share price, or what the company paid for its own shares if that was more
MA.plan = (G, id) => {
  const co = R().co(G, id); if (!co) return null;
  const k = SK.get(G), h = SK.hold(G, id), rest = k.sh[id] - h.n, px = Math.max(k.px[id] * 1.1, (MA.sub(G, id) || {}).px || 0), a = R().sum(G, co), ships = R().owned(co);
  return { ships, ob: a.ob, cin: a.cin, fv: a.fv * MIL, nb: co.ob.reduce((s, o) => s + o.n * o.p * 0.1, 0) * MIL, cash: co.cash * MIL, debt: co.debt * MIL, buy: rest * px, cost: 0.5 * MIL + 0.01 * a.fv * MIL, liner: R().def(G, id).st === 'liner' };
};
MA.integrate = (G, id, cashPart = 1) => {
  const co = R().co(G, id), p = MA.plan(G, id); if (!p || !SK.ctl(G, id)) return 'You do not control this company.';
  if (cashPart < 1 && !MA.sharesOk(G)) return 'Only a listed company can pay with its own shares.';
  if (p.buy && cashPart < 1 && !ownShares(G, p.buy * (1 - cashPart))) return 'Paying this much in new shares would cost you the majority of your own company.';
  if (!E.ensureCash(G, p.buy * cashPart + p.cost)) return `Buying out the other shareholders and integrating costs ${$m(p.buy * cashPart + p.cost)}; the company has ${$m(E.liquidity(G))} of cash and funds.`;
  const k = SK.get(G), name = R().name(G, id), def = R().def(G, id);
  if (p.buy) { pay(G, p.buy * cashPart, p.buy * (1 - cashPart)); take(G, id, k.sh[id] - k.h[id].n, p.buy); }
  E.book(G, 'ga', -p.cost);
  // the ships, newbuilding contracts, cash and loans join the company's own books at today's values
  const V = SK.val(G, id), y = SG.yearOf(G.day), ids = []; let S = 0;
  for (const c in co.f) for (const b in co.f[c]) for (let i = 0; i < co.f[c][b]; i++) {
    const age = Math.max(0, y - b), lanes = E.lanes(G, c), built = Math.min(G.day - 30, SG.dayOf(+b, Math.floor(fix(G, id + i + c, 5) * 12), 15));
    const s = E.makeShip(G, { cls: c, built, eco: +b >= 2013, bwts: +b >= 2017, cond: clamp(91 - 1.2 * age, 45, 91), port: lanes.length ? lanes[Math.floor(fix(G, id + c + i, 6) * lanes.length)][0] : 'SIN', auto: true, lastDock: G.day - Math.floor(fix(G, id + i, 7) * 4 * 365) });
    s.cost = s.bv = E.value(G, s); S += s.bv; ids.push(s.id); G.ships.push(s);
  }
  let N = 0;
  for (const o of co.ob) for (let i = 0; i < o.n; i++) {
    const price = o.p * MIL, deliv = Math.max(G.day + 30, SG.dayOf(SG.Y0 + Math.floor(o.m / 12), o.m % 12, 15));
    G.nbs.push({ id: E.uid(G), cls: o.c, yard: o.y, price, sup: 0, leadM: 0, deliv, sched: [{ label: 'Contract signing', pct: 0.1, d: G.day - 30, paid: true }, { label: 'Delivery', pct: 0.9, d: deliv, paid: false }], scrubber: false, df: false, supervision: 'standard', fin: 'bank', paid: 0.1 * price, ordered: G.day, name: null, delayChecked: true });
    N += 0.1 * price;
  }
  E.cash(G, 'inv', p.cash);
  if (p.debt > 0) G.loans.push({ id: E.uid(G), kind: 'bank', lender: `Lenders of ${name}`, amt: p.debt, bal: p.debt, margin: G.mk.cur.margin + 0.5, start: G.day, end: Math.round(G.day + 4 * 365.25), amortQ: p.debt / 48, nextQ: G.day + 91, ships: ids, vmc: ids.length ? 1.2 : null, coupon: null, waiverTill: G.day + 365 });
  E.noncash(G, 'inv', V); E.pl(G, 'invgain', S + N + p.cash - p.debt - V);
  // business with the player under the old name: charters move to another charterer, sellers to private owners
  for (const s of G.ships) { if (s.emp && s.emp.ch === name) { const c = R().clients(G, 'box').filter(x => x.name !== name); s.emp.ch = c.length ? c[0].name : 'Private charterer'; } if (s.hire && s.hire.owner === name) s.hire.owner = 'Private owner'; }
  G.snp = G.snp.filter(o => o.co !== id); G.cin = G.cin.filter(o => o.co !== id); G.tcEnq = G.tcEnq.filter(o => o.ch !== name);
  SK.forget(G, id); delete MA.get(G).s[id];
  R().leave(G, co, 'merged', G.name);
  E.alert(G, `${name} joins ${G.name}`, `${ids.length} ships${p.ob ? ` and ${p.ob} newbuildings` : ''} join your fleet, with ${$m(p.debt)} of loans and ${$m(p.cash)} of cash.${p.cin ? ' Its chartered-in ships go back to their owners.' : ''}${p.liner ? ' Its liner services close; the ships are chartered out.' : ''} The chartering department now employs them; check your departments under Company, as they have more ships to look after.`, null, true);
  E.news(G, `${G.name} completes the merger with ${name}`, `${ids.length} ships join the fleet.`, 'co');
  void def; return null;
};
MA.sell = (G, id) => { // a controlling stake in a private company goes to another investor at a discount
  const v = SK.val(G, id), r = SK.sell(G, id, v); if (r.err) return r.err; delete MA.get(G).s[id];
  E.news(G, `${G.name} sells ${R().name(G, id)}`, `${$m(r.cash)} received for the stake.`, 'co'); return null;
};

// ---------- each day ----------
MA.day = G => {
  const m = G.ma; if (!m) return;
  const b = m.bid;
  if (b) {
    if (!R().co(G, b.id)) { E.cash(G, 'inv', b.esc); m.bid = null; E.alert(G, 'Offer lapses', 'The company you bid for has left the market. The cash returns to the company.', null, true); }
    else { if (!b.rolled && G.day - b.start >= 10) { b.rolled = true; rival(G, b); } if (G.day >= b.end) settle(G, b); }
  }
  for (const id in m.s) if (!SK.ctl(G, id)) delete m.s[id];
  for (const id in m.neg) if (G.day - m.neg[id].day > 60) { delete m.neg[id]; SK.untrack(G, id); }
};
})();
