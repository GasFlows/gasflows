// Stock market and treasury investments.
// Four share indices (the whole world market, blue chips, growth stocks and shipping stocks), the share price of the
// player's company once it is listed, and funds that hold the company's spare cash.
// History (2000-2025): fictional indices that follow the broad yearly pattern of world stock markets (approximate figures).
// Simulation: prices drift with the risk-free rate plus a premium for risk, swing more in a weak economy and fall when
// world events strike. Interest: the money market pays the risk-free rate, the base rate loans are priced over; the bond
// fund pays that rate plus a bond margin that moves with the margin banks charge on ship loans.
(function () {
const SG = window.SG, E = SG.E, M = SG.Market, clamp = SG.clamp, MIL = 1e6, NM = SG.NM, DT = 1 / 365;
const SM = SG.SM = {};
const $m = v => (v < 0 ? '−' : '') + '$' + (Math.abs(v) / MIL).toFixed(Math.abs(v) >= 1e9 ? 0 : 1) + 'm';

// ---------- history ----------
// Total return in US dollars, % a year with dividends reinvested, 2000-2025.
const TR = {
  mkt:    [-13.2, -16.8, -19.9, 33.1, 14.7, 9.5, 20.1, 9.0, -40.7, 30.0, 11.8, -5.5, 15.8, 26.7, 4.9, -0.9, 7.5, 22.4, -8.7, 27.7, 15.9, 21.8, -18.1, 23.8, 18.7, 21.0],
  blue:   [2, -12, -16, 35, 19, 10, 25, 3, -39, 23, 8, -2, 16, 27, 5, -4, 13, 17, -10, 22, -1, 22, -6, 12, 12, 18],
  growth: [-23, -22, -23, 31, 9, 8, 15, 15, -40, 34, 14, -4, 15, 27, 5, 3, 1, 28, -6, 34, 33, 21, -29, 37, 26, 22],
};
// The whole market month by month in years with large swings, %; the year's total is kept, the shape is approximate.
const SHAPE = {
  2000: [-5, 0, 6, -4, -1, 3, -2, 4, -5, -1, -6, 1], 2001: [2, -9, -6, 8, -1, -3, -1, -5, -9, 2, 6, 1],
  2002: [-3, -1, 4, -5, 0, -7, -8, 0, -11, 7, 6, -6], 2008: [-8, -1, -1, 5, 1, -8, -2, -2, -12, -19, -6, 3],
  2009: [-9, -10, 7, 12, 9, 0, 9, 4, 4, -2, 4, 2], 2010: [-4, 1, 6, 0, -10, -4, 8, -4, 9, 4, -2, 7],
  2011: [2, 4, -1, 4, -2, -2, -2, -7, -9, 10, -3, -1], 2015: [-2, 6, -2, 2, 0, -2, 2, -7, -4, 8, 0, -2],
  2018: [5, -4, -2, 1, 1, 0, 3, 1, 1, -7, 1, -8], 2020: [-1, -8, -13, 11, 5, 3, 5, 7, -3, -3, 13, 4],
  2022: [-5, -3, 3, -8, 0, -9, 8, -4, -9, 7, 7, -4],
};
SM.KEYS = ['mkt', 'blue', 'growth'];
SM.NAME = { mkt: 'World market', blue: 'Blue chips', growth: 'Growth stocks', ship: 'Shipping stocks' };
SM.DY = { mkt: 2.2, blue: 3.2, growth: 0.9 };    // dividend yield, % a year
SM.ERP = { mkt: 4.5, blue: 3.5, growth: 5 };      // expected return above the risk-free rate, % a year
SM.BETA = { mkt: 1, blue: 0.75, growth: 1.3 };    // how much of each move of the whole market an index makes
const IDIO = { mkt: 0, blue: 0.06, growth: 0.10 }; // moves of its own, standard deviation a year
SM.VOL0 = 0.17;                                   // the whole market's volatility in normal years: about 14% for blue chips, 24% for growth
SM.BOND_DUR = 4;                                  // bond fund: years of duration, so a 1-point rise in yields costs about 4%

// Month-start index levels, Jan 2000 = 1,000; prices without dividends, which the funds pay out.
SM.H = (() => {
  let seed = 20000101;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd());
  const zs = () => { const z = Array.from({ length: 12 }, gauss), mu = z.reduce((a, b) => a + b, 0) / 12; return z.map(x => x - mu); };
  const fit = (l, target) => { const s = l.reduce((a, b) => a + b, 0); return l.map(x => x + (target - s) / 12); };
  const H = { mkt: [1000], blue: [1000], growth: [1000] }, years = Math.min(TR.mkt.length, NM / 12);
  for (let y = 0; y < years; y++) {
    const tgt = k => Math.log(1 + TR[k][y] / 100) - Math.log(1 + SM.DY[k] / 100);
    const sh = SHAPE[SG.Y0 + y];
    const lm = fit(sh ? sh.map(p => Math.log(1 + p / 100)) : zs().map(z => 0.04 * z), tgt('mkt'));
    const zb = zs(), zg = zs();
    const lb = fit(lm.map((x, i) => SM.BETA.blue * x + 0.012 * zb[i]), tgt('blue'));
    const lg = fit(lm.map((x, i) => SM.BETA.growth * x + 0.018 * zg[i]), tgt('growth'));
    for (let i = 0; i < 12; i++) for (const [k, l] of [['mkt', lm], ['blue', lb], ['growth', lg]]) H[k].push(H[k][H[k].length - 1] * Math.exp(l[i]));
  }
  for (const k of SM.KEYS) while (H[k].length < NM + 1) H[k].push(H[k][H[k].length - 1]);
  return H;
})();
const histAt = (k, d) => {
  const m = SG.monthIdx(d); if (m >= NM) return SM.H[k][NM]; if (m < 0) return SM.H[k][0];
  const t = SG.ymd(d), dim = new Date(Date.UTC(t.y, t.m + 1, 0)).getUTCDate(), f = (t.day - 1) / dim;
  return SM.H[k][m] * Math.pow(SM.H[k][m + 1] / SM.H[k][m], f);
};

// ---------- shipping stocks ----------
// Listed shipowners move with the whole market and, more strongly, with how far charter rates sit above running costs.
const sentM = (G, m) => { let a = 0; for (const c of SG.CLASSES) a += Math.log(M.c(G, c.id, 'tc1', m) / M.lr(G, c.id, m)); return clamp(Math.exp(a / SG.CLASSES.length), 0.4, 2.5); };
// and with news of their own: a persistent swing, the same in every game for a given month (charts only; no fund holds them)
const SHIPU = [0];
const shipU = m => { m = Math.max(0, Math.floor(m)); let seed = 777 + SHIPU.length * 7919; while (SHIPU.length <= m) { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); const u1 = ((t ^ (t >>> 14)) >>> 0) / 4294967296; t = Math.imul(t ^ (t >>> 13), t | 3); const u2 = ((t ^ (t >>> 16)) >>> 0) / 4294967296; SHIPU.push(0.8 * SHIPU[SHIPU.length - 1] + 0.08 * Math.sqrt(-2 * Math.log(Math.max(1e-9, u1))) * Math.cos(2 * Math.PI * u2)); } return SHIPU[m]; };
const sentNow = G => { let a = 0; for (const c of SG.CLASSES) { const q = G.mk.cur[c.id]; a += Math.log(q.tc1 / q.lr); } return clamp(Math.exp(a / SG.CLASSES.length), 0.4, 2.5); };

// ---------- state ----------
SM.init = G => {
  const s = G.sm = { rng: ((G.rng || 1) ^ 0x2545F491) >>> 0, lv: {}, n: { mkt: 0, blue: 0, growth: 0, ship: 0 }, v: SM.VOL0, sh: [], mh: { mkt: [], blue: [], growth: [] }, bs: 0 };
  for (const k of SM.KEYS) s.lv[k] = histAt(k, G.day);
  for (const e of G.mk.events) e.sm = 1; // world events already under way are in the prices
  s.s0 = sentM(G, 0);
  s.y = SM.bondY(G); s.yPrev = s.y; s.prev = Object.assign({}, s.lv);
  return s;
};
const S = G => G.sm || SM.init(G);

// ---------- interest rates, % a year ----------
SM.rf = G => Math.max(0, G.mk.cur.libor);                                       // risk-free rate: the base rate of loans
SM.bondMargin = G => clamp(0.5 * G.mk.cur.margin + (G.sm ? G.sm.bs : 0), 0.4, 4); // investment-grade bonds over the base rate
SM.bondY = G => SM.rf(G) + SM.bondMargin(G);
SM.rfAt = (G, m) => Math.max(0, M.g(G, 'libor', m));
SM.bondYAt = (G, m) => SM.rfAt(G, m) + clamp(0.5 * M.g(G, 'margin', m), 0.4, 4);
SM.loanAt = (G, m) => SM.rfAt(G, m) + M.g(G, 'margin', m);

// ---------- one day ----------
SM.day = G => {
  const s = S(G), m = G.mk.cur.m, rn = () => SG.randn(s);
  s.prev = Object.assign({}, s.lv); s.yPrev = s.y;
  let jm = 0;
  if (m < G.mk.simStart) {
    // history: the month-start levels are fixed; in between prices take a random path that ends at the next one
    // (a Brownian bridge), so past days say nothing about the next
    const t = SG.ymd(G.day), dim = new Date(Date.UTC(t.y, t.m + 1, 0)).getUTCDate(), n = dim - t.day + 2, zm = SM.VOL0 * Math.sqrt(DT) * rn();
    if (!s.x) { s.x = {}; for (const k of SM.KEYS) s.x[k] = Math.log(s.lv[k]); }
    for (const k of SM.KEYS) {
      if (t.day === 1) s.x[k] = Math.log(SM.H[k][clamp(m, 0, NM)]);
      else { const end = Math.log(SM.H[k][clamp(m + 1, 0, NM)]), e = SM.BETA[k] * zm + IDIO[k] * Math.sqrt(DT) * rn(); s.x[k] += (end - s.x[k]) / n + e * Math.sqrt((n - 1) / n); }
      s.lv[k] = Math.exp(s.x[k]);
    }
  } else {
    // world events that have just begun move prices over the following weeks
    for (const e of G.mk.events) {
      if (!e.id || !e.on || e.sm) continue;
      e.sm = 1;
      const f = SG.SCEN[e.id] && SG.SCEN[e.id].eff; if (!f) continue;
      const a = e.a || 1, L = clamp(5 * (f.mac || 0) * a - 0.04 * Math.max(0, f.margin || 0) * a, -0.35, 0.12);
      if (Math.abs(L) >= 0.01) { s.sh.push({ l: L, n: L < 0 ? 25 : 60, k: 0, g: 1 }); if (L < 0) s.v = Math.min(0.6, s.v - 0.6 * L); }
    }
    // and now and then a fall of the market's own making, hardest on growth stocks
    if (SG.rand(s) < 0.0003) { const L = -(0.08 + 0.14 * SG.rand(s)); s.sh.push({ l: L, n: Math.round(20 + 40 * SG.rand(s)), k: 0, g: 1.5 }); s.v = Math.min(0.6, s.v - 0.5 * L); }
    let jg = 0;
    for (const x of s.sh) { jm += x.l / x.n; jg += x.l / x.n * (x.g - 1); x.k++; }
    s.sh = s.sh.filter(x => x.k < x.n);
    s.v = clamp(s.v + 0.01 * (SM.VOL0 - s.v) + 0.003 * rn(), 0.08, 0.7);
    const rf = SM.rf(G) / 100, mac = G.mk.macro || 0, sc = s.v / SM.VOL0, em = s.v * Math.sqrt(DT) * rn();
    if (!s.tr) s.tr = Object.assign({}, s.lv); // the long-run trend: after a crash shares are cheap and recover towards it over the years
    for (const k of SM.KEYS) {
      s.tr[k] *= Math.exp((rf + (SM.ERP[k] - SM.DY[k]) / 100) * DT);
      const b = SM.BETA[k], id = IDIO[k] * sc, mu = rf + SM.ERP[k] / 100 + 3 * mac * b - SM.DY[k] / 100 - 0.5 * ((b * s.v) ** 2 + id * id) + 0.15 * Math.log(s.tr[k] / s.lv[k]);
      s.lv[k] *= Math.exp(mu * DT + b * (em + jm) + (k === 'growth' ? jg : 0) + (id ? id * Math.sqrt(DT) * rn() : 0));
    }
  }
  s.n.ship = 0.95 * s.n.ship + 0.012 * rn();
  s.bs = clamp(0.99 * s.bs + 0.006 * rn() - 3 * Math.min(0, jm), -0.3, 2.5); // bond margins widen when shares fall
  s.y = SM.bondY(G);
  if (m >= G.mk.simStart && SG.ymd(G.day).day === 1) for (const k of SM.KEYS) s.mh[k][m - G.mk.simStart] = s.lv[k];
  // the company's own shares: a premium or discount to net asset value that reverts to what investors pay for
  // shipping companies like it, and swings with the whole market in between
  const co = G.co;
  if (co.listed) {
    const tgt = Math.log(E.pnav(G)), rm = Math.log(s.lv.mkt / s.prev.mkt);
    if (co.q == null) co.q = tgt;
    co.q = clamp(co.q + 0.015 * (tgt - co.q) + 0.9 * rm + 0.25 * Math.sqrt(DT) * rn(), Math.log(0.15), Math.log(3));
  }
};

// ---------- readings ----------
SM.lv = (G, k) => k === 'ship' ? SM.ship(G) : S(G).lv[k];
SM.ship = G => { const s = S(G), t = SG.ymd(G.day), f = (t.day - 1) / 30.5, m = G.mk.cur.m; return 1000 * Math.pow(s.lv.mkt / 1000, 0.5) * Math.pow(sentNow(G) / s.s0, 1.5) * Math.exp(shipU(m) * (1 - f) + shipU(m + 1) * f + s.n.ship); };
// month-start level of an index; the current month shows today's level
SM.at = (G, k, m) => {
  const s = S(G);
  if (m >= G.mk.cur.m) return SM.lv(G, k);
  if (k === 'ship') return 1000 * Math.pow(SM.at(G, 'mkt', m) / 1000, 0.5) * Math.pow(sentM(G, Math.max(0, m)) / s.s0, 1.5) * Math.exp(shipU(m));
  if (m < G.mk.simStart) return SM.H[k][clamp(m, 0, NM)];
  const v = s.mh[k][m - G.mk.simStart];
  return v != null ? v : SM.H[k][Math.min(m, NM)];
};
SM.ret = (G, k, months) => SM.lv(G, k) / SM.at(G, k, G.mk.cur.m - months) - 1;
// how the stock market feels: buyers pay more for new shares after a good year
SM.mood = G => clamp(0.8 * (SM.ret(G, 'mkt', 12) - 0.07), -0.12, 0.08);
// fall from the highest month-start level of the past year
SM.dd = G => { const m = G.mk.cur.m, now = SM.lv(G, 'mkt'); let hi = now; for (let k = 1; k <= 12; k++) hi = Math.max(hi, SM.at(G, 'mkt', m - k)); return 1 - now / hi; };
SM.IPO_SHUT = 0.25;
SM.vol = G => S(G).v;

// ---------- the player's shares ----------
SM.pnav = G => G.co.listed ? (G.co.q != null ? Math.exp(G.co.q) : E.pnav(G)) : E.pnav(G); // share price ÷ NAV per share
SM.pop = G => clamp(0.03 + 0.07 * SG.randn(S(G)), -0.12, 0.25); // move on the first day of trading
E.sharePrice = G => Math.max(E.nav(G), MIL) / G.co.shares * SM.pnav(G);
E.marketCap = G => E.sharePrice(G) * G.co.shares;

// ---------- listed shipping companies ----------
SM.sectorPnav = G => clamp(0.6 + 0.4 * E.sentiment(G) + SM.mood(G) + M.fx(G).pnav, 0.35, 1.6);
SM.listed = G => {
  const R = SG.Rivals, rv = R.get(G), f = R.factors(G), out = [];
  for (const co of rv.cos) {
    const def = R.def(G, co.id); if (!def || !def.ls) continue;
    const a = R.live(G, co, f), nav = (a.assets - a.debt) * MIL, cap = SG.SK.cap(G, co.id); if (!cap) continue;
    out.push({ id: co.id, name: def.n, seg: R.main(G, co), nav, pnav: nav > 0 ? cap / nav : null, cap });
  }
  if (G.co.listed) out.push({ id: 'me', me: true, name: G.name, nav: E.nav(G), pnav: SM.pnav(G), cap: E.marketCap(G) });
  return out.sort((a, b) => b.cap - a.cap);
};

// ---------- treasury investments ----------
const Inv = SG.Inv = {};
Inv.KEYS = ['mm', 'bond', 'blue', 'mkt', 'growth'];
Inv.P = {
  mm: { name: 'Money market fund', fee: 0 },
  bond: { name: 'Liquid bond fund', fee: 0.001 },
  blue: { name: 'Blue-chip share fund', fee: 0.002, idx: 'blue' },
  mkt: { name: 'World market index fund', fee: 0.001, idx: 'mkt' },
  growth: { name: 'Growth share fund', fee: 0.002, idx: 'growth' },
};
const inv = G => G.inv || (G.inv = { h: {}, keep: null });
const hold = (G, k) => inv(G).h[k] || (inv(G).h[k] = { v: 0, c: 0, acc: 0 });
Inv.val = (G, k) => G.inv && G.inv.h[k] ? G.inv.h[k].v : 0;
Inv.funds = G => { if (!G.inv) return 0; let t = 0; for (const k of Inv.KEYS) t += Inv.val(G, k); return t; };
Inv.total = G => Inv.funds(G) + (SG.SK ? SG.SK.total(G) : 0) + (SG.MA ? SG.MA.esc(G) : 0); // funds and stakes in other shipping companies
Inv.liquid = G => Inv.val(G, 'mm') + Inv.val(G, 'bond');
Inv.shares = G => Inv.val(G, 'blue') + Inv.val(G, 'mkt') + Inv.val(G, 'growth');
Inv.CAP = 0.25; // the board's investment policy: share funds at most a quarter of net asset value; lenders ask the same
Inv.room = G => Math.max(0, Inv.CAP * Math.max(0, E.nav(G)) - Inv.shares(G));
// income paid out, % a year: interest on the money market and bond funds, dividends on the share funds
Inv.income = (G, k) => k === 'mm' ? SM.rf(G) : k === 'bond' ? SM.bondY(G) : SM.DY[Inv.P[k].idx];
Inv.buy = (G, k, amt) => {
  if (!(amt > 0)) return 'Enter an amount';
  if (amt > G.co.cash + 1) return `The company has ${$m(G.co.cash)} of cash`;
  if (Inv.P[k].idx && amt > Inv.room(G) + 1) return `The board's investment policy keeps share funds to ${Inv.CAP * 100}% of net asset value: ${Inv.room(G) >= MIL ? `room for ${$m(Inv.room(G))} more` : 'no room for more'}`;
  const h = hold(G, k), fee = amt * Inv.P[k].fee;
  E.cash(G, 'inv', -amt); h.v += amt - fee; h.c += amt; if (fee) E.pl(G, 'invgain', -fee);
  return null;
};
// sells up to amt of a fund's value; returns the cash received
Inv.sell = (G, k, amt) => {
  const h = G.inv && G.inv.h[k]; if (!h || h.v <= 0 || !(amt > 0)) return 0;
  if (h.v - amt < 1000) amt = h.v;
  const fee = amt * Inv.P[k].fee;
  h.c *= 1 - amt / h.v; h.v -= amt; if (h.v < 1) { h.v = 0; h.c = 0; }
  E.cash(G, 'inv', amt - fee); if (fee) E.pl(G, 'invgain', -fee);
  return amt - fee;
};
// raises cash by selling the safest funds first
Inv.raise = (G, need) => { let got = 0; for (const k of Inv.KEYS) { if (got >= need) break; got += Inv.sell(G, k, (need - got) / (1 - Inv.P[k].fee)); } return got; };
// a negative cash balance is covered from the investments at once
Inv.cover = G => {
  if (G.co.cash >= 0 || !Inv.total(G)) return 0;
  let got = Inv.raise(G, -G.co.cash + Math.max(MIL, 0.02 * Inv.funds(G)));
  if (G.co.cash < 0) got += SG.SK.raise(G, -G.co.cash + MIL);
  const I = inv(G);
  if (got > 0 && !(I.told > G.day - 30)) { I.told = G.day; E.news(G, 'Investments sold to pay bills', `${$m(got)} of investments sold because company cash ran out. The safest are sold first: money market, bonds, share funds, then stakes in other companies at a discount.`, 'co'); }
  return got;
};
E.liquidity = G => G.co.cash + Inv.funds(G); // stakes take time to sell and do not count
// makes sure the company holds amt in cash, selling investments if that is enough; false if it is not
E.ensureCash = (G, amt) => {
  if (G.co.cash >= amt) return true;
  if (G.co.cash + Inv.funds(G) * 0.997 < amt) return false;
  Inv.raise(G, amt - G.co.cash);
  return G.co.cash >= amt - 1;
};
Inv.day = G => {
  const I = G.inv, s = G.sm;
  if (I && s) {
    const first = SG.ymd(G.day).day === 1;
    for (const k of Inv.KEYS) {
      const h = I.h[k]; if (!h) continue;
      if (h.v > 0) {
        let dv = 0;
        if (k === 'bond') dv = -h.v * SM.BOND_DUR * (s.y - s.yPrev) / 100;
        else if (k !== 'mm') { const x = Inv.P[k].idx; dv = h.v * (s.lv[x] / s.prev[x] - 1); }
        if (dv) { h.v += dv; E.pl(G, 'invgain', dv); }
        h.acc += h.v * Inv.income(G, k) / 100 / 365;
      }
      if (first && h.acc > 0) { E.book(G, 'invinc', h.acc); h.acc = 0; } // paid out monthly
    }
    // treasury policy: keep a cash float, sweep the rest into the money market fund at the start of each month
    if (first && I.keep != null) {
      const x = G.co.cash - I.keep;
      if (x > MIL) Inv.buy(G, 'mm', x);
      else if (x < 0 && Inv.val(G, 'mm') > 0) Inv.sell(G, 'mm', Math.min(-x, Inv.val(G, 'mm')));
    }
  }
  if (SG.SK) SG.SK.day(G);
  if (SG.MA) SG.MA.day(G);
  Inv.cover(G);
};
})();
