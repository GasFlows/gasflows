// Stock market (Markets tab, Stock market) and investments of spare cash (Finance tab, Investments).
(function () {
const SG = window.SG, E = SG.E, SM = SG.SM, Inv = SG.Inv, SK = SG.SK, esc = SG.CH.esc, U = SG.U, F = U.F, A = U.A, C = U.C, segDot = U.segDot;
const G = () => U.G(), $ = s => document.querySelector(s);
const pc = (x, dp = 0) => { const v = Math.abs(x * 100).toFixed(dp); return (+v === 0 ? '' : x < 0 ? '−' : '+') + v + '%'; };
const tone = x => Math.abs(x) < 0.0005 ? '' : x < 0 ? 'neg' : 'pos';
const pct = (v, dp = 2) => v.toFixed(dp) + '%';
const toneM = v => Math.abs(v) < 5e4 ? '' : v < 0 ? 'neg' : 'pos', fm = v => Math.abs(v) < 5e4 ? '$0.0m' : F.m(v); // dollar amounts that round to nothing stay plain
const kpi = (l, v, s, cls = '') => `<div><span>${l}</span><b class="${cls}">${v}</b>${s ? `<small>${s}</small>` : ''}</div>`;
const KEYS = ['mkt', 'blue', 'growth', 'ship'];
const COL = { mkt: '#2f7fd1', blue: '#3f8f5a', growth: '#b0702c', ship: 'var(--acc)' };
const WHAT = {
  mkt: 'Shares of large and mid-sized companies around the world, weighted by size.',
  blue: 'Large, established companies with steady profits and dividends. They fall less than the market and rise less.',
  growth: 'Fast-growing companies, many in technology, that pay out little. They swing the most.',
  ship: 'Listed shipowners. They move with the market and, much more, with charter rates and ship values.',
};
// volatility over the past 12 months, from month-start levels, a year
const volOf = (g, k) => { const m = g.mk.cur.m, a = []; let prev = SM.at(g, k, m - 12); for (let i = 11; i >= 0; i--) { const v = SM.at(g, k, m - i); a.push(Math.log(v / prev)); prev = v; } const mu = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - mu) ** 2, 0) / (a.length - 1) * 12); };
const perYear = (g, k, yrs) => Math.pow(SM.lv(g, k) / SM.at(g, k, g.mk.cur.m - 12 * yrs), 1 / yrs) - 1;
const ipoLine = g => SM.dd(g) > SM.IPO_SHUT ? `<b class="neg">IPO window shut</b>: the market is ${Math.round(SM.dd(g) * 100)}% below its high of the past year and investors are not buying new issues.` : `IPO window open: after the market's ${pc(SM.ret(g, 'mkt', 12))} over 12 months, new issues price ${(n => n === 0 ? 'as in a normal year' : `${Math.abs(n)} point${Math.abs(n) === 1 ? '' : 's'} of NAV ${n > 0 ? 'above' : 'below'} a normal year`)(Math.round(SM.mood(g) * 100))}.`;
const perShare = v => '$' + (v / 1e6).toFixed(2); // shares are counted in millions

// ---------- Markets › Stock market ----------
U.smView = () => {
  const g = G(), H = U.mk, m = g.mk.cur.m;
  const vw = U.subOf('mkstock', [['indices'], ['rates'], ['ships']]);
  let h = H.head('Share prices and interest rates: what spare cash earns and when the market is open for a listing.')
    + U.subNav('mkstock', [['indices', 'Share indices'], ['rates', 'Interest rates'], ['ships', 'Shipping shares']], vw, 'Stock market', 1);
  if (vw === 'indices') {
    h += `<div class="kpis five">${KEYS.map(k => kpi(SM.NAME[k], F.n(SM.lv(g, k), 0), `${pc(SM.ret(g, k, 12), 1)} in 12 months`)).join('')}${kpi('Fall from 12-month high', pc(-SM.dd(g), 0), SM.dd(g) > SM.IPO_SHUT ? 'IPO window shut' : 'IPO window open', SM.dd(g) > 0.1 ? 'neg' : '')}</div>
    <div class="panel"><h3>Share indices</h3>${H.spans()}<div id="smch" class="chartbox"></div><p class="mute small">Start of the chart = 100. Prices without dividends, which are paid out on top.</p></div>
    <div class="panel"><h3>The indices</h3><div class="tablewrap"><table class="num stack"><thead><tr><th>Index</th><th>Level</th><th>1 month</th><th>12 months</th><th>5 years, a year</th><th>Dividend yield</th><th>Volatility</th></tr></thead><tbody>${KEYS.map(k => `<tr><td><b>${SM.NAME[k]}</b><br><span class="mute small">${WHAT[k]}</span></td><td data-l="Level">${F.n(SM.lv(g, k), 0)}</td><td data-l="1 month" class="${tone(SM.ret(g, k, 1))}">${pc(SM.ret(g, k, 1), 1)}</td><td data-l="12 months" class="${tone(SM.ret(g, k, 12))}">${pc(SM.ret(g, k, 12), 1)}</td><td data-l="5 years, a year" class="${tone(perYear(g, k, 5))}">${pc(perYear(g, k, 5), 1)}</td><td data-l="Dividend yield">${k === 'ship' ? '–' : pct(SM.DY[k], 1)}</td><td data-l="Volatility">${Math.round(volOf(g, k) * 100)}%</td></tr>`).join('')}</tbody></table></div>
    <p class="mute small">Volatility is how much prices swung over the past 12 months. ${ipoLine(g)}</p>
    <div class="row wrap"><button class="ghost" data-a="go" data-t="finance" data-s="invest">Invest spare cash</button>${g.co.listed ? '' : '<button class="ghost" data-a="go" data-t="finance" data-s="debt">Equity and listing</button>'}</div></div>`;
  }
  if (vw === 'rates') {
    const loans = g.loans.filter(l => l.bal > 0), avg = loans.length ? loans.reduce((a, l) => a + l.bal * E.loanRate(g, l), 0) / loans.reduce((a, l) => a + l.bal, 0) : null;
    h += `<div class="kpis five">${kpi('Risk-free rate', pct(SM.rf(g)), 'the money market fund pays this')}${kpi('Bond margin', pct(SM.bondMargin(g)), 'investment-grade bonds over the risk-free rate')}${kpi('Bond fund yield', pct(SM.bondY(g)), 'risk-free rate plus the bond margin')}${kpi('Bank loan rate', pct(SM.rf(g) + g.mk.cur.margin), `risk-free rate plus a ${pct(g.mk.cur.margin)} margin`)}${avg != null ? kpi('Your loans', pct(avg), 'average rate today') : kpi('Your loans', '–', 'no loans')}</div>
    <div class="panel"><h3>Interest rates, % a year</h3>${H.spans()}<div id="smrt" class="chartbox"></div><p class="mute small">The risk-free rate is the base rate that loans are priced over. Banks add a margin for lending against ships; bond investors ask for a smaller margin on the debt of large, safe companies. Both margins widen when credit is scarce.</p></div>`;
  }
  if (vw === 'ships') {
    const co = g.co, L = SM.listed(g), avgP = L.filter(x => !x.me).reduce((a, x) => a + x.cap, 0) / Math.max(1, L.filter(x => !x.me).reduce((a, x) => a + Math.max(0, x.nav), 0));
    if (co.listed) {
      const px = E.sharePrice(g), yr = g.navHist.filter(r => r.px != null && r.d <= g.day - 358).pop(), r12 = yr ? px / yr.px - 1 : null;
      h += `<div class="kpis five">${kpi('Share price', perShare(px), r12 != null ? `${pc(r12, 1)} in 12 months` : `listed ${F.date(co.listDay)}`, r12 != null ? tone(r12) : '')}${kpi('Market capitalisation', F.m(E.marketCap(g)), `${F.n(co.shares, 1)}m shares`)}${kpi('Price ÷ NAV', F.p(SM.pnav(g)), `shipping shares ${F.p(avgP)} on average`)}${kpi('Your stake at market', F.m(px * co.playerShares), `${(100 * co.playerShares / co.shares).toFixed(1)}% of the shares`)}${kpi('NAV per share', perShare(Math.max(E.nav(g), 0) / co.shares))}</div>
      <div class="panel"><h3>${esc(g.name)} shares</h3><div id="smco" class="chartbox"></div><p class="mute small">The share price trades at a premium or discount to net asset value. It swings with the stock market from day to day and returns over weeks to what investors pay for shipping companies like yours: more when charter rates are high and your reputation is good, less in a weak market. The market price sets the price of new shares and buybacks and the value of your stake.</p></div>`;
    } else h += `<div class="panel"><h3>${esc(g.name)} is privately owned</h3><p>Its shares do not trade, so its value is its net asset value. After a listing the shares trade here every day, and the market price sets the value of your stake, the price of new shares and the cost of buybacks.</p><p class="mute">${ipoLine(g)} Shipping shares trade at ${F.p(avgP)} of net asset value on average today.</p><div class="row"><button class="ghost" data-a="go" data-t="finance" data-s="debt">Equity and listing</button></div></div>`;
    const top = U.smAll ? L : L.filter((x, i) => i < 15 || x.me || SK.hold(g, x.id));
    h += stakePanel(g);
    h += `<div class="panel"><h3>Listed shipping companies</h3><div class="tablewrap"><table class="num stack"><thead><tr><th>Company</th><th>Share price</th><th>12 months</th><th>Dividend yield</th><th>Market cap</th><th>Price ÷ NAV</th><th>Finances</th><th>Your stake</th></tr></thead><tbody>${top.map(x => `<tr class="${x.me ? 'me' : ''}"><td>${x.seg ? segDot(x.seg) : ''}${x.me ? `<b>${esc(x.name)}</b> <span class="mute small">your company</span>` : `<button class="link" data-a="co" data-id="${x.id}">${esc(x.name)}</button>`}</td>${x.me ? `<td data-l="Share price">${perShare(E.sharePrice(g))}</td><td data-l="12 months">–</td><td data-l="Dividend yield">–</td>` : (r => `<td data-l="Share price">$${SK.price(g, x.id).toFixed(2)}</td><td data-l="12 months" class="${r == null ? '' : tone(r)}">${r == null ? '–' : pc(r)}</td><td data-l="Dividend yield">${pct(SK.yield(g, x.id) * 100, 1)}</td>`)(SK.ret(g, x.id))}<td data-l="Market cap">${F.m(x.cap)}</td><td data-l="Price ÷ NAV">${x.pnav == null ? '–' : F.p(x.pnav)}</td><td data-l="Finances">${x.me ? '–' : SG.Rivals.HEALTH[SG.Rivals.health(g, SG.Rivals.co(g, x.id))]}</td><td data-l="Your stake">${!x.me && SK.hold(g, x.id) ? `<b>${F.m(SK.val(g, x.id))}</b> (${share(SK.frac(g, x.id))})` : '–'}</td></tr>`).join('')}</tbody></table></div><p class="mute small">${L.length} listed shipping compan${L.length === 1 ? 'y' : 'ies'}, ${U.smAll ? 'all shown' : `the ${Math.min(15, L.length)} largest shown`}. Open a company to buy or sell its shares. Companies with a lot of debt swing more and can fail.</p><div class="row"><button class="ghost" data-a="small">${U.smAll ? 'Show the largest only' : 'Show all'}</button></div></div>`;
  }
  return h;
};
U.smAfter = () => {
  const g = G(), H = U.mk, st = (U.mkSpan || '3') === 'all' ? 3 : 1;
  if ($('#smch')) {
    const pts = k => { const s = H.span(g, mm => SM.at(g, k, mm), st), b = s[0][1]; return s.map(([x, v]) => [x, 100 * v / b]); };
    SG.CH.line($('#smch'), KEYS.map(k => ({ name: SM.NAME[k], color: COL[k], w: k === 'mkt' ? 2.5 : 1.5, pts: pts(k) })), { h: 240 });
  }
  if ($('#smrt')) SG.CH.line($('#smrt'), [{ name: 'Bank loans', color: 'var(--ser)', w: 1.5, pts: H.span(g, mm => SM.loanAt(g, mm), st) }, { name: 'Bond fund', color: '#3f8f5a', w: 2, pts: H.span(g, mm => SM.bondYAt(g, mm), st) }, { name: 'Risk-free', color: '#2f7fd1', w: 2.5, pts: H.span(g, mm => SM.rfAt(g, mm), st) }], { h: 230, yFmt: v => v.toFixed(1) + '%' });
  if ($('#smco')) {
    const rows = g.navHist.filter(r => r.px != null);
    if (rows.length < 3) { $('#smco').innerHTML = '<p class="mute">The chart fills in as the shares trade.</p>'; $('#smco').style.minHeight = '0'; return; }
    SG.CH.line($('#smco'), [{ name: 'Share price', color: 'var(--ser)', w: 2.5, pts: rows.map(r => [r.d, r.px / 1e6]) }, { name: 'NAV per share', color: 'var(--ink)', w: 1.5, dash: true, pts: rows.map(r => [r.d, Math.max(0, r.nav) / (r.sh || g.co.shares) / 1e6]) }], { x: 'day', h: 220, yFmt: v => '$' + v.toFixed(2) });
  }
};

// ---------- stakes in other shipping companies ----------
const share = f => (f * 100).toFixed(f < 0.001 ? 2 : 1) + '%';
const stakePanel = (g, always) => {
  const ids = SK.ids(g).sort((a, b) => SK.val(g, b) - SK.val(g, a)); if (!ids.length && !always) return '';
  return `<div class="panel"><h3>Your stakes in shipping companies</h3>${ids.length ? `<div class="tablewrap"><table class="num stack"><thead><tr><th>Company</th><th>Stake</th><th>Value</th><th>Paid</th><th>Gain or loss</th><th>Dividends received</th><th></th></tr></thead><tbody>${ids.map(id => { const h = SK.hold(g, id), v = SK.val(g, id); return `<tr><td><button class="link" data-a="co" data-id="${id}">${esc(SG.Rivals.name(g, id))}</button></td><td data-l="Stake">${share(SK.frac(g, id))}${SK.ctl(g, id) ? '<br><span class="mute small">subsidiary</span>' : ''}</td><td data-l="Value"><b>${F.m(v)}</b></td><td data-l="Paid">${F.m(h.c)}</td><td data-l="Gain or loss" class="${toneM(v - h.c)}">${fm(v - h.c)}</td><td data-l="Dividends received">${fm(h.dv)}</td><td><button class="ghost" data-a="co" data-id="${id}">${SK.ctl(g, id) ? 'Manage' : 'Buy or sell'}</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p>You own no shares in other shipping companies yet.</p>'}
  <p class="mute small">Stakes pay dividends and rise and fall with the company’s ships, debt and results. If a company fails, its shares are worthless; if it is taken over, you are paid out. With more than half of the shares a company becomes your subsidiary: you choose how much of its profit it pays out, or integrate it into your own fleet. The board keeps stakes without control to ${SK.CAP * 100}% of net asset value: room for ${F.m(SK.room(g))} more today. If cash runs out they are sold last, at a discount.</p>${always ? '<div class="row"><button class="ghost" data-a="stbrowse">Browse listed companies</button></div>' : ''}</div>`;
};
// the shares section on a competitor's page
U.stakeBox = (g, id) => {
  if (!SK.isListed(g, id)) return '<section class="ms"><h3>Shares</h3><p class="mute">Privately owned: its shares are not for sale.</p></section>';
  const name = SG.Rivals.name(g, id), v = SK.val(g, id), h = SK.hold(g, id), r = SK.ret(g, id), cap = SK.cap(g, id), lim = SK.limit(g, id), max = Math.max(0, Math.min(g.co.cash, SK.room(g), lim * cap));
  const amt = Math.floor(Math.min(max, Math.max(1e6, g.co.cash * 0.1)) / 1e5) / 10 || 1;
  return `<section class="ms"><h3>Shares</h3><dl class="facts wide"><div><dt>Share price</dt><dd>$${SK.price(g, id).toFixed(2)}</dd></div><div><dt>Last 12 months</dt><dd class="${r == null ? '' : tone(r)}">${r == null ? '–' : pc(r)}</dd></div><div><dt>Dividend yield</dt><dd>${pct(SK.yield(g, id) * 100, 1)}</dd></div><div><dt>Market cap</dt><dd>${F.m(cap)}</dd></div>${h ? `<div><dt>Your stake</dt><dd>${share(SK.frac(g, id))}, ${F.m(v)}</dd></div><div><dt>Gain or loss</dt><dd class="${toneM(v - h.c)}">${fm(v - h.c)}${h.dv > 5e4 ? `, plus ${F.m(h.dv)} of dividends` : ''}</dd></div>` : ''}</dl>
  <div class="row wrap"><label>Amount, $m <input type="number" id="stamt" class="sm" min="0" step="0.1" value="${amt}" data-i="stamt" data-id="${id}"></label><button data-a="stbuy" data-id="${id}">Buy shares</button>${h ? `<button class="ghost" data-a="stsell" data-id="${id}">Sell</button><button class="ghost" data-a="stsell" data-id="${id}" data-all="1">Sell all</button>` : ''}</div>
  <p class="small" id="stq">${stakeLine(g, id, amt * 1e6)}</p><p class="mute small">You can trade ${share(lim)} of ${esc(name)} now, about ${F.m(lim * cap)}, at most ${SK.MONTH * 100}% in 30 days, and hold up to ${share(SK.MAX)}. Large orders cost more.</p></section>`;
};
const stakeLine = (g, id, amt) => { const q = SK.quote(g, id, amt); return q.err ? `<span class="neg">${esc(q.err)}</span>` : `Buying gets you ${share(q.f)} of the company. Trading costs ${q.fee < 1e6 ? F.k(q.fee) : F.m(q.fee)} (${(q.cost * 100).toFixed(1)}%).`; };
const reopen = id => { const y = $('#mbox').scrollTop; U.render(true); A.co({ id }); $('#mbox').scrollTop = y; };
const typed = () => (+$('#stamt').value || 0) * 1e6;
U.I.stamt = el => { $('#stq').innerHTML = stakeLine(G(), el.dataset.id, typed()); };
A.stbuy = d => {
  const g = G(), amt = typed(), first = !SK.hold(g, d.id), name = SG.Rivals.name(g, d.id), err = SK.buy(g, d.id, amt); if (err) return U.toast('Not possible', err);
  U.toast('Shares bought', `You own ${share(SK.frac(g, d.id))} of ${name}.`);
  if (first) E.news(g, `${g.name} buys into ${name}`, `${share(SK.frac(g, d.id))} of the company for ${F.m(amt)}.`, 'co');
  reopen(d.id);
};
A.stsell = d => { const g = G(), r = SK.sell(g, d.id, d.all ? Infinity : typed()); if (r.err) return U.toast('Not possible', r.err); U.toast('Shares sold', `${F.m(r.cash)} paid into company cash.${SK.hold(g, d.id) && d.all ? ' The market cannot take more this month.' : ''}`); reopen(d.id); };
A.stbrowse = () => { U.mkTab = 'stocks'; U.sub.mkstock = 'ships'; U.go('markets'); };
A.small = () => { U.smAll = !U.smAll; U.render(true); };

// ---------- Finance › Investments ----------
const RISK = { mm: 'None', bond: 'Low', blue: 'Medium', mkt: 'Medium', growth: 'High' };
const DESC = {
  mm: 'Short-term deposits and government bills. Pays the risk-free rate; its value never falls.',
  bond: `Investment-grade company and government bonds, about ${SM.BOND_DUR} years to maturity. Pays the risk-free rate plus the bond margin; prices fall about ${SM.BOND_DUR}% for each point that yields rise.`,
  blue: 'Large, established companies. Steady dividends; falls less than the market.',
  mkt: 'The whole world stock market in one fund.',
  growth: 'Fast-growing companies that pay out little. Rises and falls the most.',
};
// return over the past 12 months, income included
const ret12 = (g, k) => {
  const m = g.mk.cur.m;
  if (k === 'mm') { let a = 0; for (let i = 1; i <= 12; i++) a += SM.rfAt(g, m - i); return a / 1200; }
  if (k === 'bond') { let a = 0; for (let i = 1; i <= 12; i++) a += SM.bondYAt(g, m - i); return a / 1200 - SM.BOND_DUR * (SM.bondY(g) - SM.bondYAt(g, m - 12)) / 100; }
  const x = Inv.P[k].idx; return SM.ret(g, x, 12) + SM.DY[x] / 100;
};
U.invView = g => {
  const L12 = U.ledgerSum(12), tot = Inv.total(g), keep = g.inv ? g.inv.keep : null;
  const row = k => {
    const P = Inv.P[k], h = g.inv && g.inv.h[k], v = h ? h.v : 0, gain = h ? h.v - h.c : 0, r = ret12(g, k);
    return `<tr><td><b>${P.name}</b><br><span class="mute small">${DESC[k]}</span></td><td data-l="Pays now">${pct(Inv.income(g, k))}<br><span class="mute small">${k === 'mm' || k === 'bond' ? 'interest' : 'dividends'}</span></td><td data-l="Last 12 months" class="${tone(r)}">${pc(r, 1)}</td><td data-l="Risk">${RISK[k]}${k === 'mm' ? '' : `<br><span class="mute small">${k === 'bond' ? (d => `yield ${Math.abs(d) < 0.005 ? 'unchanged' : `${d > 0 ? 'up' : 'down'} ${Math.abs(d).toFixed(2)} points`} in a year`)(SM.bondY(g) - SM.bondYAt(g, g.mk.cur.m - 12)) : `swings ${Math.round(volOf(g, P.idx) * 100)}% a year`}</span>`}</td><td data-l="Holding"><b>${v ? F.m(v) : '–'}</b></td><td data-l="Gain or loss" class="${toneM(gain)}">${v ? fm(gain) : '–'}</td>
      <td data-l="Buy or sell"><span class="row"><input type="number" id="iv-${k}" class="sm" min="0" value="${v ? Math.max(1, Math.round(v / 2e6)) : Math.max(1, Math.round(Math.max(0, g.co.cash) * 0.2 / 1e6))}" aria-label="${P.name}, $m"><button class="ghost" data-a="invbuy" data-k="${k}">Buy</button>${v ? `<button class="ghost" data-a="invsell" data-k="${k}">Sell</button><button class="ghost" data-a="invsell" data-k="${k}" data-all="1">Sell all</button>` : ''}</span></td></tr>`;
  };
  return `<div class="kpis five">${kpi('Cash', F.m(g.co.cash), '', g.co.cash < 0 ? 'neg' : '')}${kpi('Investments', F.m(tot), tot ? (SK.total(g) ? `${F.m(SK.total(g))} in shipping companies` : `${F.m(Inv.liquid(g))} in money market and bonds`) : 'none yet')}${kpi('Income, 12 months', fm(L12.invinc || 0), 'interest and dividends')}${kpi('Gains and losses, 12 months', fm(L12.invgain || 0), 'at market prices, after fees', toneM(L12.invgain || 0))}${kpi('Risk-free rate', pct(SM.rf(g)), `bond fund ${pct(SM.bondY(g))}`)}</div>
  <div class="panel"><h3>Funds for spare cash</h3><p class="mute small">Cash in the bank earns nothing. The funds pay interest or dividends into company cash each month. Their value changes every day and counts in your profit. Buying or selling costs ${pct(Inv.P.bond.fee * 100, 1)} for the bond and index funds and ${pct(Inv.P.blue.fee * 100, 1)} for the blue-chip and growth funds; the money market fund is free.</p>
  <div class="tablewrap"><table class="stack inv"><thead><tr><th>Fund</th><th>Pays now</th><th>Last 12 months</th><th>Risk</th><th>Holding</th><th>Gain or loss</th><th>Buy or sell, $m</th></tr></thead><tbody>${Inv.KEYS.map(row).join('')}</tbody></table></div></div>
  ${stakePanel(g, true)}
  <div class="panel"><h3>Cash policy</h3><label class="chk"><input type="checkbox" id="invkeep" data-c="invkeep" ${keep != null ? 'checked' : ''}> Keep <input type="number" id="invkeepv" class="sm" min="0" data-c="invkeep" value="${Math.round((keep ?? 20e6) / 1e6)}" aria-label="Cash to keep, $m"> $m in cash and put the rest into the money market fund at the start of each month</label>
  <p class="mute small">The board keeps share funds to ${SG.Inv.CAP * 100}% of net asset value: room for ${F.m(Inv.room(g))} more today. If cash runs out, investments are sold at once to pay the bills: the money market fund first, then bonds, share funds and stakes. The funds also count towards loan repayments and ship purchases.</p></div>`;
};
A.invbuy = d => { const g = G(), amt = (+$('#iv-' + d.k).value || 0) * 1e6, err = Inv.buy(g, d.k, amt); if (err) U.toast('Not possible', err); else U.toast('Investment bought', `${F.m(amt)} into the ${Inv.P[d.k].name.toLowerCase()}.`); U.render(true); };
A.invsell = d => { const g = G(), amt = d.all ? Inv.val(g, d.k) : (+$('#iv-' + d.k).value || 0) * 1e6, got = Inv.sell(g, d.k, amt); if (got) U.toast('Investment sold', `${F.m(got)} paid into company cash.`); U.render(true); };
C.invkeep = () => { const g = G(), on = $('#invkeep').checked, v = Math.max(0, +$('#invkeepv').value || 0) * 1e6; (g.inv || (g.inv = { h: {}, keep: null })).keep = on ? v : null; U.render(true); };
})();
