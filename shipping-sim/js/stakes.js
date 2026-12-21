// Stakes in listed competitors, bought and sold on the stock market with the company's money.
// A share price follows what the company is worth (its ships at today's prices, cash and debt), what investors pay for
// shipping companies in general, how much debt it carries, and news of its own. All dice come from G.stk.rng, so the
// markets and competitors of a seed are unchanged. Money is in dollars, share counts in single shares.
// G.stk: u news of its own per company (log), e yearly result on its assets that investors reckon with, px share price, sh shares in issue, hp month-start prices of the past year,
// dv dividends per share by month, h the player's holdings { n shares, c cost, dv dividends received, vol and vd recent
// trading as a share of the company }.
(function () {
const SG = window.SG, E = SG.E, SM = SG.SM, Inv = SG.Inv, clamp = SG.clamp, MIL = 1e6;
const SK = SG.SK = {};
SK.CAP = 0.25;     // the board's limit: stakes at most a quarter of net asset value when buying
SK.MAX = 0.299;    // above 30% a buyer has to bid for the whole company
SK.MONTH = 0.05;   // share of a company that can change hands with one trader in 30 days
SK.FEE = 0.005;    // broker and spread
const IMPACT = 0.4; // price move per share of the company traded in 30 days
const $m = v => (v < 0 ? '−' : '') + '$' + (Math.abs(v) / MIL).toFixed(1) + 'm', pc = (v, d = 1) => (v * 100).toFixed(d) + '%';
const R = () => SG.Rivals;

// ---------- share prices ----------
const listed = G => R().get(G).cos.filter(c => { const d = R().def(G, c.id); return d && d.ls; });
SK.isListed = (G, id) => { const d = R().def(G, id), co = d && d.ls && R().co(G, id); return !!co; };
// companies with a share price: the listed ones, and private ones in which the company holds shares or is buying them
const priced = (G, k) => R().get(G).cos.filter(c => { const d = R().def(G, c.id); return d && (d.ls || k.h[c.id] || (k.p && k.p[c.id])); });
// the company controls another once it holds more than half of the shares
SK.ctl = (G, id) => !!(G.stk && G.stk.h[id] && G.stk.h[id].n > 0.5 * G.stk.sh[id]);
// market value of all shares, $: what is left for shareholders is never below nothing, and debt makes investors wary
// investors look ahead: strong results and freight markets last a while, so they are paid for before they reach the accounts
const outlook = (co, assets) => { const q = co.q.slice(-3); return q.length ? clamp(q.reduce((a, x) => a + x[2], 0) / q.length * 12 / assets, -0.12, 0.15) : 0; };
// what all shares are worth, $. Private shares cannot be sold on a market and are worth a tenth less. A controlling
// stake counts close to the value of what the company owns, as its owner can sell the ships or take them over.
const worth = (G, k, co, base, f, keep) => {
  const a = R().live(G, co, f), assets = Math.max(1, a.assets), r = outlook(co, assets), was = k.e[co.id], e = was == null ? r : was + 0.06 * (r - was), nav = assets - a.debt, d = a.debt / assets;
  if (keep !== false) k.e[co.id] = e;
  const eq = 0.5 * (nav + Math.sqrt(nav * nav + (0.12 * assets) ** 2)), x = base * (1.08 - 0.55 * Math.max(0, d - 0.35)) * Math.exp(0.3 * (E.sentiment(G) - 0.85) + 2.5 * e);
  return eq * MIL * (SK.ctl(G, co.id) ? clamp(x, 0.95, 1.2) : clamp(x * (R().def(G, co.id).ls ? 1 : 0.9), 0.15, 2.5));
};
// the same without news of the company's own, and the net asset value, $, for offers to buy it
SK.fair = (G, id) => { const co = R().co(G, id); return co ? worth(G, SK.get(G), co, SM.sectorPnav(G), R().factors(G), false) : 0; };
SK.nav = (G, id) => { const co = R().co(G, id); if (!co) return 0; const a = R().live(G, co, R().factors(G)); return (a.assets - a.debt) * MIL; };
// starts pricing a private company's shares
SK.track = (G, id) => { const k = SK.get(G), v0 = SK.total(G); (k.p || (k.p = {}))[id] = G.day; reprice(G, k, false); const d = SK.total(G) - v0; if (d) SG.E.pl(G, 'invgain', d); };
const start = G => { const k = G.stk = { rng: ((G.seed || 1) ^ 0x6A09E667 ^ G.day) >>> 0, u: {}, e: {}, px: {}, sh: {}, hp: {}, dv: {}, h: {} }; reprice(G, k, false); return k; };
const reprice = (G, k, move) => {
  const base = SM.sectorPnav(G), f = R().factors(G), first = SG.ymd(G.day).day === 1;
  for (const co of priced(G, k)) {
    const id = co.id, isNew = k.u[id] == null;
    if (isNew) k.u[id] = R().def(G, id).ls ? 0.14 * SG.randn(k) : 0;
    else if (move && R().def(G, id).ls) k.u[id] = Math.round((0.999 * k.u[id] + 0.006 * SG.randn(k)) * 1e5) / 1e5;
    const w = worth(G, k, co, base, f) * (SK.ctl(G, id) ? 1 : Math.exp(k.u[id]));
    if (isNew) { k.sh[id] = Math.max(1e6, Math.round(w / (8 + 30 * SG.rand(k)) / 1e5) * 1e5); k.hp[id] = []; k.dv[id] = []; }
    k.px[id] = w / k.sh[id];
    if (first && move) { k.hp[id].push(Math.round(k.px[id] * 1000) / 1000); if (k.hp[id].length > 13) k.hp[id].shift(); }
  }
};
SK.get = G => G.stk || start(G);
SK.refresh = G => { const v0 = SK.total(G); reprice(G, SK.get(G), false); return SK.total(G) - v0; };
SK.price = (G, id) => SK.get(G).px[id] || 0;
SK.cap = (G, id) => { const k = SK.get(G); return (k.px[id] || 0) * (k.sh[id] || 0); };
SK.ret = (G, id) => { const h = SK.get(G).hp[id] || []; return h.length > 12 ? SK.price(G, id) / h[h.length - 13] - 1 : null; };
SK.yield = (G, id) => { const m = G.mk.cur.m, p = SK.price(G, id); return p ? (SK.get(G).dv[id] || []).reduce((a, [q, v]) => a + (q > m - 12 ? v : 0), 0) / p : 0; };

// ---------- holdings ----------
SK.hold = (G, id) => (G.stk && G.stk.h[id]) || null;
SK.ids = G => G.stk ? Object.keys(G.stk.h) : [];
SK.frac = (G, id) => { const h = SK.hold(G, id); return h ? h.n / G.stk.sh[id] : 0; };
SK.val = (G, id) => { const h = SK.hold(G, id); return h ? h.n * G.stk.px[id] : 0; };
SK.total = G => { let t = 0; for (const id of SK.ids(G)) t += SK.val(G, id); return t; };
SK.minor = G => { let t = 0; for (const id of SK.ids(G)) if (!SK.ctl(G, id)) t += SK.val(G, id); return t; }; // stakes without control
SK.room = G => Math.max(0, SK.CAP * Math.max(0, E.nav(G)) - SK.minor(G));
// share of the company the player has traded in the past 30 days, fading evenly
const recent = (G, id) => { const t = SK.get(G).t && SK.get(G).t[id]; return t ? t[0] * Math.max(0, 1 - (G.day - t[1]) / 30) : 0; };
const note = (G, id, f) => { const k = SK.get(G), v = recent(G, id) + f; (k.t || (k.t = {}))[id] = [v, G.day]; };
SK.limit = (G, id) => Math.max(0, SK.MONTH - recent(G, id));
// cost of trading a share f of the company, as a share of the amount: large orders move the price
SK.cost = (G, id, f) => SK.FEE + IMPACT * (recent(G, id) + f / 2);
// what an amount buys, or { err }
SK.quote = (G, id, amt) => {
  if (!SK.isListed(G, id)) return { err: 'This company is not listed: its shares cannot be bought.' };
  if (!(amt > 0)) return { err: 'Enter an amount.' };
  if (amt > G.co.cash + 1) return { err: `The company has ${$m(Math.max(0, G.co.cash))} of cash.` };
  const ctl = SK.ctl(G, id);
  if (!ctl && amt > SK.room(G) + 1) return { err: `The board keeps stakes in other companies to ${SK.CAP * 100}% of net asset value: ${SK.room(G) >= 1e5 ? `room for ${$m(SK.room(G))} more` : 'no room for more'}.` };
  const cap = SK.cap(G, id), f = amt / cap, c = SK.cost(G, id, f), n = amt / (1 + c) / SK.price(G, id), got = n / SK.get(G).sh[id];
  if (got > SK.limit(G, id) + 1e-9) return { err: SK.limit(G, id) < 0.0005 ? 'You have traded as much of this company as the market can take this month.' : `Too few shares are for sale: you can trade ${pc(SK.limit(G, id))} of the company now, about ${$m(SK.limit(G, id) * cap)}.` };
  if (SK.frac(G, id) < 0.5 && SK.frac(G, id) + got > SK.MAX) return { err: `A stake of 30% or more would force you to bid for the whole company. Make an offer to all shareholders below, or buy up to ${pc(SK.MAX)} here.` };
  return { n, f: got, fee: amt - n * SK.price(G, id), cost: c };
};
SK.buy = (G, id, amt) => {
  const q = SK.quote(G, id, amt); if (q.err) return q.err;
  const h = G.stk.h[id] || (G.stk.h[id] = { n: 0, c: 0, dv: 0 });
  E.cash(G, 'inv', -amt); E.pl(G, 'invgain', -q.fee); h.n += q.n; h.c += amt; note(G, id, q.f);
  return null;
};
// sells up to amt of a stake's value; returns the cash received, or { err }. force: a sale to pay bills, at a deeper discount
SK.sell = (G, id, amt, force) => {
  const h = SK.hold(G, id); if (!h || !(amt > 0)) return { err: 'Enter an amount.' };
  const v = SK.val(G, id); if (v - amt < 1000) amt = v;
  let f = amt / SK.cap(G, id);
  if (!SK.isListed(G, id)) { // private shares: sold to another investor in one go, at a discount
    const fee = amt * (force ? 0.15 : 0.08), k = amt / v; h.c *= 1 - k; h.n *= 1 - k; if (k > 0.999999) delete G.stk.h[id];
    E.cash(G, 'inv', amt - fee); E.pl(G, 'invgain', -fee); return { cash: amt - fee, amt };
  }
  if (!force && f > SK.limit(G, id)) { if (SK.limit(G, id) < 0.0005) return { err: 'You have traded as much of this company as the market can take this month.' }; f = SK.limit(G, id); amt = f * SK.cap(G, id); }
  const fee = amt * (force ? Math.max(0.08, SK.cost(G, id, Math.min(f, SK.MONTH))) : SK.cost(G, id, f)), k = amt / v;
  h.c *= 1 - k; h.n *= 1 - k; if (k > 0.999999) delete G.stk.h[id];
  E.cash(G, 'inv', amt - fee); E.pl(G, 'invgain', -fee); note(G, id, f);
  return { cash: amt - fee, amt };
};
// cash for unpaid bills, after the funds are gone
SK.raise = (G, need) => { let got = 0; for (const id of SK.ids(G).sort((a, b) => SK.ctl(G, a) - SK.ctl(G, b) || SK.val(G, b) - SK.val(G, a))) { if (got >= need) break; got += SK.sell(G, id, (need - got) / 0.88, true).cash || 0; } return got; };

// ---------- what happens to the companies ----------
// a dividend of div $m to all shareholders
SK.dividend = (G, co, div) => {
  const k = G.stk; if (!k || !k.sh[co.id] || !(div > 0)) return;
  const m = G.mk.cur.m, ps = div * MIL / k.sh[co.id], h = k.h[co.id];
  k.dv[co.id].push([m, Math.round(ps * 1e5) / 1e5]); k.dv[co.id] = k.dv[co.id].filter(x => x[0] > m - 13);
  if (h) { const v = h.n * ps; h.dv += v; E.book(G, 'invinc', v); }
};
// amt $m of new shares sold to investors a little below the market price
SK.issue = (G, co, amt) => { const k = G.stk; if (k && k.px[co.id] > 0) { const c = SK.ctl(G, co.id); k.sh[co.id] += amt * MIL / (k.px[co.id] * (c ? 1 : 0.95)); if (c || k.h[co.id]) SG.MA.diluted(G, co, amt, c); } };
// lenders swap cut $m of debt for shares: the old shareholders keep little
SK.swap = (G, co, cut) => {
  const k = G.stk; if (!k || !k.sh[co.id]) return;
  const cap = SK.cap(G, co.id), keep = clamp(cap / (cap + cut * MIL), 0.05, 1); k.sh[co.id] /= keep;
  if (k.h[co.id]) E.alert(G, `${R().name(G, co.id)}: your stake is diluted`, `Lenders have turned debt into new shares. Your stake falls to ${pc(SK.frac(G, co.id), 2)} of the company.`, null, true);
};
const drop = (k, id) => { for (const x of ['u', 'e', 'p', 'px', 'sh', 'hp', 'dv', 'h', 't']) if (k[x]) delete k[x][id]; };
SK.forget = (G, id) => { if (G.stk) drop(G.stk, id); };
SK.untrack = (G, id) => { const k = G.stk; if (k && !k.h[id] && k.p && k.p[id] != null && !SK.isListed(G, id)) drop(k, id); };
// insolvency: the shares are worthless
SK.fail = (G, co) => {
  const k = G.stk; if (!k) return;
  if (k.h[co.id]) { const v = SK.val(G, co.id); E.pl(G, 'invgain', -v); E.alert(G, `${R().name(G, co.id)} is insolvent`, `Your shares are worthless. You lose the last ${$m(v)} of your stake.`, null, true); }
  drop(k, co.id);
};
// takeover for price $m in cash and as much again in new shares of the buyer, or all in cash if the buyer is not listed;
// shareholders only accept a bid at least 20% above the market price, so the buyer adds shares until it is
SK.takeover = (G, co, to, price, perShare) => {
  const k = G.stk; if (!k) return;
  const id = co.id, h = k.h[id], tp = SK.isListed(G, to.id) && k.px[to.id] > 0 ? k.px[to.id] : 0, bid = perShare ? perShare * k.sh[id] : Math.max(2 * price * MIL, 1.2 * SK.cap(G, id)), add = tp ? (bid - price * MIL) / tp : 0;
  if (h) {
    const f = h.n / k.sh[id], v = SK.val(G, id), cash = f * (tp ? price * MIL : bid), sh = f * add, nt = R().name(G, to.id);
    E.cash(G, 'inv', cash); E.pl(G, 'invgain', cash + sh * tp - v);
    if (sh) { const q = k.h[to.id] || (k.h[to.id] = { n: 0, c: 0, dv: 0 }); q.n += sh; q.c += sh * tp; }
    E.alert(G, `${R().name(G, id)} is taken over`, `${nt} pays you ${$m(cash)} in cash${sh ? ` and ${$m(sh * tp)} in its own shares` : ''} for your stake, which was worth ${$m(v)}.`, null, true);
  }
  if (add) k.sh[to.id] += add;
  drop(k, id);
};

// ---------- one day ----------
SK.day = G => {
  const k = SK.get(G), ids = SK.ids(G), was = ids.map(id => k.px[id]);
  reprice(G, k, true);
  let dv = 0; ids.forEach((id, i) => { dv += k.h[id].n * (k.px[id] - was[i]); });
  if (dv) E.pl(G, 'invgain', dv);
  // healthy companies pay a regular dividend every quarter; what they pay on top after good years comes with their accounts
  const t = SG.ymd(G.day); if (t.day === 1 && t.m % 3 === 0) for (const co of priced(G, k)) { const a = R().sum(G, co); if (R().def(G, co.id).ls && !SK.ctl(G, co.id) && k.e[co.id] > -0.02 && a.debt < 0.6 * a.assets) SK.dividend(G, co, 0.01 * SK.cap(G, co.id) / MIL); }
};
void Inv;
})();
