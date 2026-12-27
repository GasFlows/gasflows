// Interface: Sale & purchase, Newbuilding, Markets, Finance, Company, News, menu and game over.
(function () {
const SG = window.SG, E = SG.E, M = SG.Market, esc = SG.CH.esc, SP = SG.SP, U = SG.U, F = U.F, sel = U.sel, segDot = U.segDot;
const $ = s => document.querySelector(s);
const G = () => U.G();
const A = U.A, C = U.C, I = U.I;

// ---------- Sale & purchase ----------
U.views.snp = () => {
  const g = G(), seg = U.snpSeg, deals = g.snpDeals || [], forSale = g.ships.filter(s => s.forSale || s.st === 'sold' || s.st === 'scrapping');
  const tabs = [['offers', 'Ships for sale', g.snp.length], ['deals', 'Your purchases and sales', deals.length + forSale.length], ['market', 'Market activity']], cur = U.subOf('snp', tabs);
  const list = g.snp.filter(o => seg === 'all' || SG.CLASS[o.cls].seg === seg);
  let h = `<section class="head"><h1>Sale &amp; purchase</h1><p class="mute">Second-hand ships offered through S&amp;P brokers. Asking prices start above market; an inspection reveals the true condition before you commit.</p></section>${U.subNav('snp', tabs, cur, 'Sale and purchase')}`;
  const chips = `<div class="chips scroll">${[['all', 'All']].concat(Object.entries(SG.SEGMENTS).map(([k, v]) => [k, v.short])).map(([k, l]) => `<button data-a="snpseg" data-k="${k}" aria-pressed="${seg === k}">${l}</button>`).join('')}</div>`;
  if (cur === 'offers') h += chips + `<div class="tablewrap"><table class="stack"><thead><tr><th>Ship</th><th>Built</th><th>Condition</th><th>Asking</th><th>Your valuation</th><th>Seller</th><th></th></tr></thead><tbody>${list.map(o => { const v = M.value(g, o.cls, o.age, o.condShown, o.ext) * 1e6; return `<tr><td>${segDot(SG.CLASS[o.cls].seg)}<b>${esc(F.cls(o.cls))}</b><br><span class="mute small">${esc(SG.CLASS[o.cls].size)}${o.ext.eco ? ', eco' : ''}${o.ext.scrubber ? ', scrubber' : ''}</span></td><td>${SG.yearOf(o.built)} ${esc(SG.YARDS[o.yard].name)}</td><td>${U.condBar(o.condShown)} ${o.inspected ? '' : '<span class="mute small">est.</span>'}</td><td>${F.m(o.counter || o.ask)}</td><td>${F.m(v)}</td><td>${o.co ? U.coLink(g, o.co, o.seller) : esc(o.seller[0].toUpperCase() + o.seller.slice(1))}<br><span class="mute small">lying ${esc(F.pn(o.port))}</span>${U.rivalNote(o, 'bidding')}</td><td><button data-a="neg" data-k="snp" data-id="${o.id}">Negotiate</button></td></tr>`; }).join('') || '<tr><td colspan="7" class="mute">Nothing on the market in this segment right now.</td></tr>'}</tbody></table></div>`;
  if (cur === 'deals') {
    if (!deals.length && !forSale.length) h += '<p class="mute">No purchases awaiting delivery and none of your ships for sale. Buy a ship under Ships for sale; to sell one, open it in the Fleet tab and choose Sell.</p>';
    if (deals.length) h += `<div class="panel"><h3>Awaiting delivery</h3>${g.snpDeals.map(d => `<div class="li"><span>${segDot(SG.CLASS[d.o.cls].seg)}${esc(F.cls(d.o.cls))}, built ${SG.yearOf(d.o.built)}: ${F.m(d.price)} (deposit ${F.m(d.dep)} paid)</span><span class="mute">delivery ${F.date(d.deliv)}</span></div>`).join('')}</div>`;

  if (forSale.length) h += `<div class="panel"><h3>Your ships for sale</h3>${forSale.map(s => `<div class="li"><span>${esc(s.name)}: ${s.forSale ? 'asking ' + F.m(s.forSale.ask) + ', market ' + F.m(E.value(g, s)) : esc(U.status(s))}</span>${s.forSale ? `<button class="ghost" data-a="unlist" data-id="${s.id}">Withdraw</button>` : ''}</div>`).join('')}</div>`;
  }
  if (cur === 'market') {
    h += chips + U.sales(g, seg);
    h += `<div class="panel"><h3>Values today ($m)</h3><div class="tablewrap"><table class="num"><thead><tr><th>Class</th><th>Newbuild</th><th>Resale</th><th>5 yrs</th><th>10 yrs</th><th>15 yrs</th><th>20 yrs</th><th>Scrap</th></tr></thead><tbody>${SG.CLASSES.filter(c => seg === 'all' || c.seg === seg).map(c => { const v = a => M.value(g, c.id, a, 85, { eco: E.year(g) - a >= 2013 }); const q = g.mk.cur[c.id]; return `<tr><td>${segDot(c.seg)}${esc(c.name)}</td><td>${q.nb.toFixed(1)}</td><td>${v(0.5).toFixed(1)}</td><td>${v(5).toFixed(1)}</td><td>${v(10).toFixed(1)}</td><td>${v(15).toFixed(1)}</td><td>${v(20).toFixed(1)}</td><td>${(c.ldt * g.mk.cur.scrap / 1e6).toFixed(1)}</td></tr>`; }).join('')}</tbody></table></div></div>`;
  }
  return h;
};
A.snpseg = d => { U.snpSeg = d.k; U.render(true); };

// ---------- Newbuilding ----------
const nbQuote = () => { const g = G(), n = U.nb; return E.nbQuote(g, n.cls, n.yard, { scrubber: n.scrubber, df: n.df, supervision: n.supervision, sched: n.sched, fin: n.fin }); };
U.views.nb = () => {
  const g = G(), n = U.nb, y = E.year(g);
  if (E.nbAvail(g, n.cls)) n.cls = SG.CLASSES.find(c => !E.nbAvail(g, c.id)).id;
  const ob = Object.keys(SG.SEGMENTS).map(s => [s, M.obRatio(g, s, g.mk.cur.m)]);
  const tabs = [['order', 'Order a ship'], ['book', 'Your orderbook', g.nbs.length], ['market', 'Yards and orders']], cur = U.subOf('nb', tabs);
  let h = `<section class="head"><h1>Newbuilding</h1><p class="mute">Order ships from Chinese, Korean or Japanese yards. Delivery takes ${Math.round(nbQuote().leadM)} months at today's yard backlog. Installments fall due at milestones; the balance on delivery.</p></section>${U.subNav('nb', tabs, cur, 'Newbuilding')}`;
  if (cur === 'order') h += `
<div class="nbgrid"><form class="panel" id="nbform" onsubmit="return false">
    <label>Ship type ${sel('nbcls', SG.CLASSES.map(c => [c.id, `${SG.SEGMENTS[c.seg].short}: ${c.name} (${c.size})${E.nbAvail(g, c.id) ? ' — ' + E.nbAvail(g, c.id) : ''}`, !!E.nbAvail(g, c.id)]), n.cls, 'data-i="nb"')}</label>
    <fieldset><legend>Shipyard</legend><div class="row wrap">${Object.entries(SG.YARDS).map(([k, v]) => `<label class="radio"><input type="radio" name="nbyard" value="${k}" data-i="nb" ${n.yard === k ? 'checked' : ''}> ${v.name} <small>price ×${v.price}, ${v.lead >= 0 ? '+' : ''}${v.lead} months, quality ${v.quality}</small></label>`).join('')}</div></fieldset>
    <fieldset><legend>Specification</legend>
      <label class="chk"><input type="checkbox" id="nbscr" data-i="nb" ${n.scrubber ? 'checked' : ''} ${y < 2015 ? 'disabled' : ''}> Exhaust gas scrubber${y < 2015 ? ' (from 2015)' : ''}</label>
      <label class="chk"><input type="checkbox" id="nbdf" data-i="nb" ${n.df ? 'checked' : ''} ${y < 2016 || SG.CLASS[n.cls].seg === 'lng' ? 'disabled' : ''}> LNG dual-fuel engine (+12-15%, cheaper and cleaner fuel)${y < 2016 ? ' (from 2016)' : ''}</label>
      <label>Site supervision ${sel('nbsup', [['standard', 'Standard: one superintendent'], ['premium', 'Premium: full site team (better build quality)']], n.supervision, 'data-i="nb"')}</label></fieldset>
    <fieldset><legend>Payment and finance</legend>
      <label>Installments ${sel('nbsched', [['std', 'Heavy tail: 10/10/10/10/60'], ['front', 'Even: 5 × 20% (3% discount)']], n.sched, 'data-i="nb"')}</label>
      <label>Delivery financing ${sel('nbfin', [['cash', 'Pay cash'], ['bank', 'Commercial bank loan (decided at delivery)'], ['eca', 'Export credit loan (decided now)']], n.fin, 'data-i="nb"')}</label>
      <label>Name (optional) <input id="nbname" maxlength="28" value="${esc(n.name || '')}" data-i="nb"></label></fieldset>
  </form><div class="panel" id="nbq"></div></div>`;
  if (cur === 'market') h += `<div class="panel"><h3>Orderbook as share of fleet</h3>${ob.map(([s, v]) => `<div class="hbar"><span>${SG.SEGMENTS[s].name}</span><span class="bar"><i style="width:${Math.min(100, v * 100 / 0.8)}%;background:${SG.SEGMENTS[s].color}"></i></span><b>${F.p(v)}</b></div>`).join('')}<p class="mute small">A heavy orderbook means more ships arriving: freight rates usually fall when deliveries peak.</p></div>`;
  if (cur === 'market') h += U.orders(g);
  if (cur === 'book' && !g.nbs.length) h += '<p class="mute">Nothing on order. Choose Order a ship to sign a shipbuilding contract.</p>';
  if (cur === 'book' && g.nbs.length) h += `<div class="panel"><h3>Your orderbook</h3>${g.nbs.map(b => `<div class="li"><span>${segDot(SG.CLASS[b.cls].seg)}<b>${esc(b.name || F.cls(b.cls))}</b> · ${esc(SG.YARDS[b.yard].name)} · ${F.m(b.price)}${b.eca ? ` · export credit ${F.p(b.eca.share)}` : ''} · next: ${esc((b.sched.find(x => !x.paid) || { label: 'delivery' }).label)} ${F.date((b.sched.find(x => !x.paid) || { d: b.deliv }).d)}</span><span class="mute">paid ${F.m(b.paid)} · delivery ${F.date(b.deliv)}</span></div>`).join('')}</div>`;
  return h;
};
U.after.nb = () => nbQ();
// what the export credit agency decides on the ship in the form
const ecaBox = o => `<div class="quote" style="margin-bottom:12px"><b class="${o.err ? 'neg' : 'pos'}">Export credit ${o.err ? 'declined' : 'approved'}</b>${o.err ? `<p>${esc(o.err)}</p><p class="mute small">Choose another way to pay, or apply again once this has changed.</p>` : `<dl class="facts wide"><div><dt>Loan at delivery</dt><dd>up to ${F.m(o.amt)} (${F.p(o.share)})</dd></div><div><dt>Margin</dt><dd>${o.margin.toFixed(2)}% over ${SG.TS.base(G())}</dd></div><div><dt>Upfront fee</dt><dd>${(o.fee * 100).toFixed(1)}%</dd></div><div><dt>Your grade</dt><dd>${o.grade}</dd></div></dl><p class="mute small">${o.share < SG.TS.ECA.max ? 'Less than 80%, because the ship’s forecast earnings would not carry more. ' : ''}The loan is limited to ${F.p(SG.TS.ECA.val)} of the ship’s market value at delivery. It is withdrawn if you breach a loan or run out of cash before then. A better grade lowers the fee.</p>`}</div>`;
const nbQ = () => {
  const g = G(), q = nbQuote(), el = $('#nbq'); if (!el) return;
  const c = SG.CLASS[q.cls], first = q.price * q.sched[0].pct, eca = q.fin === 'eca' ? SG.TS.eca(g, q) : null, broke = E.liquidity(g) < first + q.sup;
  el.innerHTML = `${SP.side(q.cls, SG.LK.of(g), false)}<h3>${esc(c.name)} · ${esc(c.size)}</h3><p class="small">${U.typeLink(q.cls, `About the ${c.name}: size, engine, canals and trades`)}</p><dl class="facts wide"><div><dt>Contract price</dt><dd>${F.m(q.price)}</dd></div><div><dt>Delivery</dt><dd>${F.date(q.deliv)} (${q.leadM} months)</dd></div><div><dt>Due on signing</dt><dd>${F.m(first + q.sup)}</dd></div><div><dt>1-yr TC today</dt><dd>${F.d(g.mk.cur[q.cls].tc1 * 1000)}/day</dd></div><div><dt>Breakeven (opex + capital)</dt><dd>${F.d(g.mk.cur[q.cls].be * 1000)}/day</dd></div></dl>
  <ol class="steps">${q.sched.map(s => `<li><span>${esc(s.label)}</span><span>${F.date(s.d)}</span><b>${F.m(q.price * s.pct)}</b></li>`).join('')}</ol>${eca ? ecaBox(eca) : ''}
  <div class="row"><button data-a="nborder" ${broke || (eca && eca.err) ? 'disabled' : ''}>Sign shipbuilding contract</button></div>${broke ? '<p class="neg small">Not enough cash for the first installment.</p>' : ''}`;
};
I.nb = () => {
  const n = U.nb; n.cls = $('#nbcls').value; n.yard = (document.querySelector('input[name=nbyard]:checked') || {}).value || n.yard;
  n.scrubber = $('#nbscr').checked; n.df = $('#nbdf').checked; n.supervision = $('#nbsup').value; n.sched = $('#nbsched').value; n.fin = $('#nbfin').value; n.name = $('#nbname').value;
  nbQ();
};
A.nborder = () => { const g = G(), q = nbQuote(); if (q.fin === 'eca' && SG.TS.eca(g, q).err) return nbQ(); E.orderNb(g, q, (U.nb.name || '').trim() || null); SG.Inv.cover(g); U.nb.name = ''; U.toast('Contract signed', `${F.cls(q.cls)} for delivery ${F.date(q.deliv)}.`); U.render(true); };

// ---------- Markets ----------
// "Dec–Feb" for a run of months (0-11), which may wrap round the year end
const months = a => { const st = a.find(m => !a.includes((m + 11) % 12)) ?? a[0], en = a.find(m => !a.includes((m + 1) % 12)) ?? a[a.length - 1]; return SG.MON[st] + (st === en ? '' : '–' + SG.MON[en]); };
U.views.markets = () => {
  const g = G(); if (!U.mkCls) U.mkCls = (g.ships[0] && g.ships[0].cls) || 'CAPE';
  const c = SG.CLASS[U.mkCls];
  const groups = Object.entries(SG.SEGMENTS).map(([k, v]) => `<div class="cg"><span>${segDot(k)}${v.short}</span>${SG.CLASSES.filter(x => x.seg === k).map(x => `<button data-a="mkcls" data-k="${x.id}" aria-pressed="${x.id === U.mkCls}">${esc(x.name)}</button>`).join('')}</div>`).join('');
  const q = g.mk.cur[U.mkCls];
  const sn = M.season(c), pc = x => (x < 0 ? '−' : '+') + Math.abs(Math.round(x * 100)) + '%';
  const season = sn ? `<p class="mute small">Seasonal pattern: usually strongest in ${months(sn.hiM)} (${pc(sn.hi)} against the yearly average) and weakest in ${months(sn.loM)} (${pc(sn.lo)}), more so in a tight market.${c.ffa && g.mk.cur.m >= g.mk.simStart ? ' Forward prices already include it.' : ''}</p>` : '';
  let h = `<section class="head"><h1>Markets</h1><p class="mute">Freight rates, ship prices and what moves them. Rates rise when cargo and distances grow faster than the fleet.</p></section>`;
  const t = U.mkTab, pick = `<div class="classpick scroll">${groups}</div><p class="small">${U.typeLink(U.mkCls, `About the ${c.name}: size, engine, canals and trades`)}</p>`, range = `<div class="row wrap">${[['all', 'Since 2000'], ['10', '10 years'], ['3', '3 years']].map(([k, l]) => `<button class="ghost" data-a="mkrange" data-k="${k}" aria-pressed="${(U.mkRange || 'all') === k}">${l}</button>`).join('')}</div>`;
  if (t === 'events') h += U.scenPanel(g, true);
  if (t === 'freight') h += pick + `<div class="kpis five"><div><span>Spot TCE</span><b>${F.d(q.spot * 1000)}</b></div><div><span>1-yr time charter</span><b>${F.d(q.tc1 * 1000)}</b></div><div><span>3-yr time charter</span><b>${F.d(M.tc(g, U.mkCls, 3) * 1000)}</b></div><div><span>Newbuild price</span><b>${F.m(q.nb * 1e6)}</b></div><div><span>5-yr-old value</span><b>${F.m(M.value(g, U.mkCls, 5, 85) * 1e6)}</b></div></div>` + range + `<div class="panel"><h3>${esc(c.name)} earnings, $/day${c.ffa ? ` · forward curve (${c.ffa} FFA)` : ''}</h3>${season}<div id="ch1" class="chartbox"></div></div>`;
  if (t === 'values') h += pick + range + `<div class="grid2"><div class="panel"><h3>Ship prices, $m</h3><div id="ch2" class="chartbox"></div></div><div class="panel"><h3>${esc(SG.SEGMENTS[c.seg].name)}: orderbook, % of fleet</h3><div id="ch3" class="chartbox"></div></div></div>`;
  if (t === 'all') h += `<div class="panel"><h3>All markets today</h3><div class="tablewrap"><table class="num"><thead><tr><th>Class</th><th>Spot $/day</th><th>vs month ago</th><th>1-yr TC</th><th>3-yr TC</th><th>Newbuild $m</th><th>Long-run TC</th></tr></thead><tbody>${SG.CLASSES.map(x => { const z = g.mk.cur[x.id], p = M.c(g, x.id, 'spot', g.mk.cur.m - 1) || z.spot, ch = z.spot / p - 1; return `<tr><td>${segDot(x.seg)}${esc(x.name)}</td><td>${F.d(z.spot * 1000)}</td><td class="${ch >= 0 ? 'pos' : 'neg'}">${ch >= 0 ? '+' : ''}${(ch * 100).toFixed(0)}%</td><td>${F.d(z.tc1 * 1000)}</td><td>${F.d(M.tc(g, x.id, 3) * 1000)}</td><td>${z.nb.toFixed(1)}</td><td>${F.d(z.lr * 1000)}</td></tr>`; }).join('')}</tbody></table></div></div>` + range + `<div class="panel"><h3>Interest rates and carbon, %, $/t CO₂</h3><div id="ch5" class="chartbox"></div></div>`;
  return h;
};
U.after.markets = () => {
  const g = G(), id = U.mkCls, c = SG.CLASS[id], m1 = g.mk.cur.m, r = U.mkRange || 'all';
  const m0 = r === 'all' ? 0 : Math.max(0, m1 - (+r) * 12);
  const rng = f => { const o = []; for (let m = m0; m <= m1; m++) o.push([m, f(m)]); return o; };
  const band = g.mk.simStart <= m1 ? [g.mk.simStart, m1 + 24] : null;
  const fwd = []; for (let k = 0; k <= 24; k++) fwd.push([m1 + k, M.forward(g, id, k, k) * 1000]);
  const s1 = [{ name: c.basis === 'tc' ? '1-yr TC' : 'Spot', color: SG.SEGMENTS[c.seg].color, pts: rng(m => M.c(g, id, 'spot', m) * 1000) }];
  if (c.basis !== 'tc') s1.push({ name: '1-yr TC', color: 'var(--ink)', w: 1.4, pts: rng(m => M.c(g, id, 'tc1', m) * 1000) });
  if (c.ffa) s1.push({ name: 'Forward', color: 'var(--ser)', dash: true, pts: fwd });
  s1.push({ name: 'Long-run', color: 'var(--mute)', dash: true, w: 1, pts: rng(m => M.lr(g, id, m) * 1000) });
  $('#ch1') && SG.CH.line($('#ch1'), s1, { band, marker: m1, yFmt: v => '$' + (v / 1000).toFixed(0) + 'k', h: 260 });
  $('#ch2') && SG.CH.line($('#ch2'), [{ name: 'Newbuild', color: SG.SEGMENTS[c.seg].color, pts: rng(m => M.c(g, id, 'nb', m)) }, { name: 'Scrap', color: 'var(--mute)', pts: rng(m => c.ldt * M.g(g, 'scrap', m) / 1e6) }], { band, marker: m1, yMin: 0 });
  $('#ch3') && SG.CH.line($('#ch3'), [{ name: 'Orderbook', color: SG.SEGMENTS[c.seg].color, area: true, pts: rng(m => M.obRatio(g, c.seg, m) * 100) }], { band, marker: m1, yMin: 0, yFmt: v => v.toFixed(0) + '%' });
  $('#ch4') && SG.CH.line($('#ch4'), [{ name: 'HSFO 3.5%', color: '#8a6d3b', pts: rng(m => M.g(g, 'hsfo', m)) }, { name: 'VLSFO 0.5%', color: 'var(--ser)', pts: rng(m => m >= 240 ? M.g(g, 'vlsfo', m) : null) }], { band, marker: m1, yMin: 0 });
  $('#ch5') && SG.CH.line($('#ch5'), [{ name: 'LIBOR/SOFR', color: '#2f7fd1', pts: rng(m => M.g(g, 'libor', m)) }, { name: 'Loan margin', color: 'var(--mute)', pts: rng(m => M.g(g, 'margin', m)) }, { name: 'EUA $/t ÷10', color: '#3f8f5a', pts: rng(m => M.g(g, 'eua', m) / 10) }], { band, marker: m1, yMin: 0 });
};
A.mkcls = d => { U.mkCls = d.k; U.render(true); };
A.mkrange = d => { U.mkRange = d.k; U.render(true); };

// ---------- Finance ----------
const PL = [['Revenue', [['Freight', 'freight'], ['Demurrage', 'dem'], ['Time-charter hire', 'hire'], ['Pool earnings', 'pool'], ['Container freight', 'box']]],
  ['Voyage costs', [['Bunkers', 'bunkers'], ['Port costs', 'ports'], ['Container handling and equipment', 'hand'], ['Canal tolls', 'canal'], ['Commissions', 'comm'], ['EU ETS', 'ets'], ['War risk and security', 'war'], ['Charter-in hire', 'tcin']]],
  ['Running costs', [['Operating expenses', 'opex'], ['Management fees', 'mgmt'], ['Insurance', 'ins'], ['Flag and tonnage tax', 'flag'], ['Dry docking', 'dd'], ['Claims and incidents', 'claims'], ['Shore overheads', 'ga'], ['Offices abroad and marketing', 'mktg']]],
  ['Below EBITDA', [['Depreciation', 'dep'], ['Interest', 'interest'], ['Dividends on preferred equity', 'prefdiv'], ['Financing fees', 'fin'], ['Hedging result', 'hedge'], ['Interest and investment income', 'invinc'], ['Investment gains and losses', 'invgain'], ['Gain on ship sales', 'gain']]]];
U.views.finance = () => {
  const g = G(), co = g.co, fv = E.fleetValue(g), debt = E.debt(g), nbv = E.nbValue(g), hm = E.hedgeMtm(g), pref = g.prefs.reduce((a, p) => a + p.amt, 0), nav = E.nav(g);
  const stake = co.playerShares / co.shares;
  const tabs = [['overview', 'Overview'], ['accounts', 'Accounts'], ['debt', 'Debt and financing', g.loans.length + g.prefs.length], ['hedging', 'Hedging', g.hedges.length], ['vessels', 'By vessel', g.ships.length], ['invest', 'Investments', SG.Inv.KEYS.filter(k => SG.Inv.val(g, k) > 0).length]], cur = U.subOf('finance', tabs);
  let h = `<section class="head"><h1>Finance</h1><p class="mute">Results, loans, shares, hedging and investments.</p></section>${U.subNav('finance', tabs, cur, 'Finance')}`;
  if (cur === 'overview') h += `<div class="kpis five"><div><span>Cash</span><b class="${co.cash < 0 ? 'neg' : ''}">${F.m(co.cash)}</b></div>${SG.Inv.total(g) ? `<div><span>Investments</span><b>${F.m(SG.Inv.total(g))}</b></div>` : ''}<div><span>Fleet at market</span><b>${F.m(fv)}</b></div><div><span>Debt</span><b>${F.m(debt)}</b></div><div><span>Loan-to-value</span><b>${fv ? F.p(debt / fv) : '–'}</b></div><div><span>Net asset value</span><b>${F.m(nav)}</b></div><div><span>Your stake</span><b>${(stake * 100).toFixed(1)}%</b></div><div><span>Your wealth</span><b>${F.m(E.wealth(g))}</b></div>${co.listed ? `<div><span>Share price / NAV</span><b>${F.p(SG.SM.pnav(g))}</b></div><div><span>Market cap</span><b>${F.m(E.marketCap(g))}</b></div>` : ''}</div>
  ${SG.FH ? SG.FH.panel(g) : ''}
  <div class="panel"><h3>Net asset value and your wealth</h3><div id="navch" class="chartbox"></div></div>`;
  if (cur === 'accounts') h += `<div class="grid2"><div class="panel"><h3>Balance sheet</h3><table class="mini fin"><tbody><tr><td>Cash</td><td>${F.m(co.cash)}</td></tr>${SG.Inv.total(g) ? `<tr><td>Investments at market value</td><td>${F.m(SG.Inv.total(g))}</td></tr>` : ''}<tr><td>Ships at market value</td><td>${F.m(fv)}</td></tr><tr><td>Newbuilding contracts</td><td>${F.m(nbv)}</td></tr><tr><td>Hedges at market</td><td>${F.m(hm)}</td></tr><tr class="tot"><td>Total assets</td><td>${F.m(co.cash + SG.Inv.total(g) + fv + nbv + hm)}</td></tr>${['bank', 'eca', 'lease', 'bond'].map(k => { const v = g.loans.filter(l => l.kind === k).reduce((a, l) => a + l.bal, 0); return v ? `<tr><td>${{ bank: 'Bank loans', eca: 'ECA loans', lease: 'Sale & leaseback', bond: 'Bonds' }[k]}</td><td>−${F.m(v)}</td></tr>` : ''; }).join('')}${pref ? `<tr><td>Preferred equity</td><td>−${F.m(pref)}</td></tr>` : ''}<tr class="tot"><td>Net asset value</td><td>${F.m(nav)}</td></tr></tbody></table></div>
  <div class="panel"><h3>Profit and loss</h3>${plTable(g)}</div></div>
  <div class="panel"><h3>Cash flow statement</h3>${cfTable(g)}</div>`;
  if (cur === 'vessels') h += vesselView(g);
  if (cur === 'invest') h += U.invView(g);
  if (cur === 'debt') {
  h += U.repayPanel ? U.repayPanel(g) : '';
  // loans
  h += `<div class="panel"><h3>Debt</h3><div class="tablewrap"><table class="stack"><thead><tr><th>Lender</th><th>Balance</th><th>Rate</th><th>Maturity</th><th>Security cover</th><th>Prepay</th></tr></thead><tbody>${g.loans.map(l => { const coll = l.ships.reduce((a, id) => { const s = E.ship(g, id); return a + (s ? E.value(g, s) : 0); }, 0); const cov = l.vmc ? coll / Math.max(1, l.bal) : null; return `<tr><td><b>${esc(l.lender)}</b><br><span class="mute small">${{ bank: 'Term loan', eca: 'ECA loan', lease: 'Sale & leaseback', fund: 'Private credit loan', bond: 'Unsecured bond', note: 'Note from a private equity put' }[l.kind]}${l.ships.length ? ' on ' + l.ships.map(id => (E.ship(g, id) || { name: '?' }).name).map(esc).join(', ') : ''}</span>${U.loanClauses(l)}</td><td>${F.m(l.bal)}</td><td>${E.loanRate(g, l).toFixed(2)}%</td><td>${F.date(l.end)}</td><td class="${cov && cov < l.vmc ? 'neg' : ''}">${cov ? F.p(cov) + ' (min ' + F.p(l.vmc) + ')' : '–'}</td><td><div class="row"><input type="number" id="pp-${l.id}" step="1" min="0" value="${Math.round(Math.min(l.bal, Math.max(0, g.co.cash)) / 1e6)}" aria-label="Prepay $m" class="sm"><button class="ghost" data-a="prepay" data-id="${l.id}">Prepay $m</button></div></td></tr>`; }).join('') || '<tr><td colspan="6" class="mute">No debt.</td></tr>'}</tbody></table></div></div>`;
  h += pePanel(g);
  h += `${U.financeAsk(g)}<div>`;
  const bo = E.bondOffer(g), eq = ['pe', 'ipo', 'follow', 'pref'].map(k => [k, E.equityOffer(g, k, k === 'pe' ? U.peT : undefined)]);
  h += `<div class="panel"><h3>Capital markets</h3>
    <div class="li"><span><b>High-yield bond</b><small>${bo.err ? esc(bo.err) : `${bo.coupon.toFixed(2)}% fixed, 5-year bullet, ${F.m(bo.min)}–${F.m(bo.max)}`}</small></span>${bo.err ? '' : `<span class="row"><input type="number" id="bondamt" class="sm" value="${Math.round(bo.min / 1e6)}" aria-label="Amount $m"><button class="ghost" data-a="bond">Issue $m</button></span>`}</div>
    ${eq.map(([k, o]) => k === 'pe' ? peRow(g, o) : `<div class="li"><span><b>${{ pe: 'Private equity', ipo: 'Initial public offering', follow: 'Follow-on offering', pref: 'Preferred equity' }[k]}</b><small>${o.err ? esc(o.err) : k === 'pref' ? `${o.rate.toFixed(1)}% dividend, up to ${F.m(o.max)}. ${esc(o.note)}` : `At ${F.p(o.pnav)} of NAV, fees ${F.p(o.cost)}, up to ${F.m(o.max)}.${o.note ? ' ' + esc(o.note) + '.' : ''}`}</small></span>${o.err ? '' : `<span class="row"><input type="number" id="eq-${k}" class="sm" value="${Math.round(Math.min(o.max, 50e6) / 1e6)}" aria-label="Amount $m"><button class="ghost" data-a="equity" data-k="${k}">Raise $m</button></span>`}</div>`).join('')}
    <div class="li"><span><b>Dividend</b><small>Paid to all shareholders; your share goes to your personal wealth.</small></span><span class="row"><input type="number" id="divamt" class="sm" value="5" aria-label="Dividend $m"><button class="ghost" data-a="div">Pay $m</button></span></div>
    ${co.listed ? `<div class="li"><span><b>Share buyback</b><small>At ${F.p(SG.SM.pnav(g) * 1.02)} of NAV: 2% above the market price, because buying pushes the price up. At most ${F.p(E.BB_MAX)} of the shares in 30 days: ${F.m(E.bbRoom(g))} now.</small></span><span class="row"><input type="number" id="bbamt" class="sm" value="10" aria-label="Buyback $m"><button class="ghost" data-a="buyback">Buy back $m</button></span></div>` : ''}</div></div>`;
  }
  if (cur === 'hedging') {
  // hedging
  const ffaCls = SG.CLASSES.filter(c => c.ffa);
  const hf = U.hf || (U.hf = { cls: (g.ships.find(s => SG.CLASS[s.cls].ffa) || { cls: 'CAPE' }).cls, side: 'sell', per: 'q1', qty: 30 });
  const room = (o, yes, no) => { const v = E.hedgeRoom(g, o).max; return `${esc(v >= 1 ? yes(v) : no)}.`; };
  const P = { q1: [1, 3, 'Next quarter'], q2: [4, 6, 'Quarter after'], h1: [1, 6, 'Next 6 months'], y1: [1, 12, 'Next 12 months'], y2: [13, 24, 'Year after next'] };
  const fq = E.ffaQuote(g, hf.cls, P[hf.per][0], P[hf.per][1]);
  h += `<div class="panel"><h3>Hedging</h3><p class="mute small">Freight forward agreements settle monthly against the average spot index: selling forward locks in earnings for ships you own; buying protects charter-in or COA commitments, up to ${E.FFA_BUY * 100}% of net asset value. Bunker swaps fix fuel costs; interest rate swaps fix floating loan rates.</p>
    <div class="hedges"><div class="quote"><b>Freight forward (FFA)</b><div class="grid2">${'<label>Route ' + sel('hfcls', ffaCls.map(c => [c.id, `${c.ffa} · ${c.name}`]), hf.cls, 'data-i="hf"') + '</label>'}<label>Side ${sel('hfside', [['sell', 'Sell (owner hedge)'], ['buy', 'Buy (charterer hedge)']], hf.side, 'data-i="hf"')}</label><label>Period ${sel('hfper', Object.entries(P).map(([k, v]) => [k, v[2]]), hf.per, 'data-i="hf"')}</label><label>Days per month ${sel('hfqty', [[15, '15 (half a ship)'], [30, '30 (one ship)'], [60, '60 (two ships)'], [90, '90']], hf.qty, 'data-i="hf"')}</label></div><p>Price <b>${F.d(fq)}/day</b> vs spot ${F.d(g.mk.cur[hf.cls].spot * 1000)}. ${room({ kind: 'ffa', cls: hf.cls, side: hf.side, from: P[hf.per][0], to: P[hf.per][1] }, v => `You can ${hf.side === 'sell' ? 'sell' : 'buy'} up to ${F.n(v)} days a month`, 'You cannot ' + (hf.side === 'sell' ? 'sell' : 'buy') + ' more in this period')}</p><button data-a="ffa">Trade</button></div>
    <div class="quote"><b>Bunker swap</b><label>Tonnes per month <input type="number" id="bsqty" class="sm" min="0" value="${U.bs.qty ?? Math.min(2000, Math.floor(E.hedgeRoom(g, { kind: 'bunker', from: 1, to: U.bs.m }).max / 100) * 100)}" step="100" data-c="bsqty"></label><label>Months ${sel('bsm', [[6, '6'], [12, '12'], [24, '24']], U.bs.m, 'data-c="bsm"')}</label><p>Fixed price <b>${F.d(SG.Cargo.swap(g, 1, U.bs.m))}/t</b> vs ${F.d(g.mk.cur.comp)} today. ${room({ kind: 'bunker', from: 1, to: U.bs.m }, v => `Room for ${F.n(v)} t a month`, 'No fuel left to fix')} <button class="link" data-a="mktab" data-k="bunker">Bunker market</button></p><button class="ghost" data-a="bswap">Buy swap (fix fuel cost)</button></div>
    <div class="quote"><b>Interest rate swap</b><label>Notional $m <input type="number" id="irsn" class="sm" min="0" value="${Math.floor(Math.min(debt / 2, E.hedgeRoom(g, { kind: 'irs', from: 1, to: 60 }).max) / 1e6)}"></label><label>Years ${sel('irsy', [[2, '2'], [3, '3'], [5, '5']], 3)}</label><p>Pay fixed <b>${E.swapRate(g, 3).toFixed(2)}%</b> vs ${SG.TS.base(g)} ${g.mk.cur.libor.toFixed(2)}%. ${room({ kind: 'irs', from: 1, to: 36 }, v => `Room for ${F.m(v)}`, 'No floating-rate debt left to swap')}</p><button class="ghost" data-a="irs">Pay fixed</button></div></div>
    ${g.hedges.length ? `<div class="tablewrap"><table class="stack"><thead><tr><th>Position</th><th>Period</th><th>Fixed</th><th>Realised</th><th>Mark-to-market</th><th></th></tr></thead><tbody>${g.hedges.map(x => `<tr><td>${x.kind === 'ffa' ? `${x.side === 'sell' ? 'Sold' : 'Bought'} ${esc(SG.CLASS[x.cls].ffa)} ${x.qty} days/month` : x.kind === 'bunker' ? `Bunker swap ${F.n(x.qty)} t/month` : `IRS ${F.m(x.qty)} pay fixed`}</td><td>${SG.fmtMonth(x.m0)} – ${SG.fmtMonth(x.m1)}</td><td>${x.kind === 'ffa' ? F.d(x.price) + '/day' : x.kind === 'bunker' ? F.d(x.price) + '/t' : x.price.toFixed(2) + '%'}</td><td class="${(x.realised || 0) < 0 ? 'neg' : 'pos'}">${F.k(x.realised || 0)}</td><td class="${x.mtm < 0 ? 'neg' : 'pos'}">${F.k(x.mtm)}</td><td><button class="ghost" data-a="hclose" data-id="${x.id}">Close out</button></td></tr>`).join('')}</tbody></table></div>` : ''}</div>`;
  }
  return h;
};
// ---------- private equity: terms on the way in, the fund and its exit afterwards ----------
const peRow = (g, o) => {
  const P = SG.PE, t = P.terms(U.peT);
  if (o.err) return `<div class="li"><span><b>Private equity</b><small>${esc(o.err)}</small></span></div>`;
  return `<div class="li pe"><span><b>Private equity</b><small>At ${F.p(o.pnav)} of NAV with these terms, fees 2%, ${F.m(o.min)}–${F.m(o.max)}. A fund takes up to ${P.MAXSTAKE * 100}% and wants its money back after ${t.yrs} years: you buy its stake or list the company. If no exit is arranged, ${esc(P.ifNothing(t))}.</small>
    <span class="row wrap peterms"><label>Exit after ${sel('pe-yrs', [[5, '5 years'], [7, '7 years']], t.yrs, 'data-c="peterm"')}</label><label class="chk"><input type="checkbox" id="pe-min" data-c="peterm" ${t.minRet ? 'checked' : ''}> Minimum return ${P.HURDLE * 100}% a year</label><label class="chk"><input type="checkbox" id="pe-drag" data-c="peterm" ${t.drag ? 'checked' : ''}> Drag-along right</label></span>
    <small class="mute">A fund pays 10 points less than equity investors for a private stake. A 7-year term costs 3 more points; a minimum return gives back 6 and a drag-along 4.</small></span>
    <span class="row"><input type="number" id="eq-pe" class="sm" value="${Math.round(Math.min(o.max, Math.max(o.min, 50e6)) / 1e6)}" aria-label="Amount $m"><button class="ghost" data-a="equity" data-k="pe">Raise $m</button></span></div>`;
};
const pePanel = g => {
  const P = SG.PE, d = g.co.peDeal, H = g.co.peHist || [];
  if (!d && !H.length) return '';
  let h = '<div class="panel"><h3>Private equity</h3>';
  if (d) {
    const price = P.price(g, true), fair = P.fair(g);
    h += `<p><b>${esc(d.fund)}</b> holds ${F.p(P.stake(g))} of the company. It invested ${F.m(d.amt)} in ${SG.fmtMonth(SG.monthIdx(d.day))} at ${F.p(d.pnav)} of NAV, and its exit is due in <b>${SG.fmtMonth(SG.monthIdx(d.end))}</b>.</p>
    <dl class="facts wide"><div><dt>Terms</dt><dd>${[`${d.yrs}-year term`, d.minRet && `minimum return ${P.HURDLE * 100}% a year`, d.drag && 'drag-along right'].filter(Boolean).join(', ')}</dd></div>
    <div><dt>Stake worth today</dt><dd>${F.m(fair)}, ${g.day - d.day < 365 ? `${fair >= d.amt ? '+' : '−'}${F.p(Math.abs(fair / d.amt - 1))} on what the fund paid` : `${F.p(P.irr(g, fair))} a year for the fund`}</dd></div>
    ${d.minRet ? `<div><dt>The put guarantees</dt><dd>${F.m(P.guar(g))} today, ${F.m(P.guar(g, d.end))} at the exit</dd></div>` : ''}
    <div><dt>If no exit is arranged</dt><dd>${esc(P.ifNothing(d).replace(/^t/, 'T'))}</dd></div></dl>
    <div class="row wrap"><button class="ghost" data-a="pebuy" data-k="co">Company buys the stake now, ${F.m(price)}</button><button class="ghost" data-a="pebuy" data-k="me">Buy it yourself, ${F.m(price)} (you have ${F.m(g.co.playerCash)})</button></div>
    <p class="mute small">Before the exit date the fund asks ${Math.round((P.EARLY - 1) * 100)}% above the stake's value${d.minRet ? ', or what the put guarantees if that is more' : ''}. When the term ends you get 60 days to buy it out or list the company.</p>`;
  }
  if (H.length) h += `<h4>Past investors</h4>${H.map(x => `<div class="li"><span><b>${esc(x.fund)}</b><small>${F.m(x.amt)} from ${SG.yearOf(x.day)} to ${SG.yearOf(x.exit)}: ${esc(x.how)}, ${F.m(x.value)} back, ${F.p(x.irr)} a year</small></span></div>`).join('')}`;
  return h + '</div>';
};
// ---------- earnings and cash flow of each ship (E.sl: the ship ledger) ----------
// months: 0 = this month so far, 12 = the last 12 months, anything larger = everything recorded
U.slSum = (L, months) => {
  const a = {}; if (!L) return a;
  const rows = (months > 0 ? L.hist.slice(-months) : []).concat([L.cur]); if (months > L.hist.length && L.old) rows.unshift(L.old);
  for (const r of rows) for (const k in r) if (k !== 'm') a[k] = (a[k] || 0) + r[k];
  return a;
};
const SV = (L, ks) => ks.reduce((a, k) => a + (L[k] || 0), 0);
const SL_REV = ['freight', 'dem', 'hire', 'pool', 'box'], SL_VOY = ['bunkers', 'ports', 'hand', 'canal', 'comm', 'ets', 'war'], SL_RUN = ['opex', 'mgmt', 'ins', 'flag', 'dd', 'claims'];
const SL_INV = ['cf_ships', 'cf_nb', 'cf_upgr', 'cf_sales'], SL_FIN = ['cf_debt_in', 'cf_debt_out', 'interest', 'fin', 'invinc'];
// the figures every view needs from a ship's ledger
U.slCalc = L => {
  const rev = SV(L, SL_REV), voy = SV(L, SL_VOY), tcin = L.tcin || 0, run = SV(L, SL_RUN), ebitda = rev + voy + tcin + run;
  const inv = SV(L, SL_INV), fin = SV(L, SL_FIN);
  return { rev, voy, tcin, net: rev + voy, tce: rev + voy + tcin, run, ebitda, dep: L.dep || 0, int: L.interest || 0, fees: L.fin || 0, gain: L.gain || 0,
    result: ebitda + (L.dep || 0) + (L.interest || 0) + (L.fin || 0) + (L.gain || 0) + (L.invinc || 0), inv, fin, cash: ebitda + inv + fin };
};
// days the ship was in the fleet during the period (for $/day figures)
const monthStart = m => SG.dayOf(SG.Y0 + Math.floor(m / 12), m % 12, 1);
U.slDays = (g, s, L, months) => {
  const m0 = months > 0 ? Math.max(L.from, g.led.m - Math.min(months, L.hist.length)) : months === 0 ? g.led.m : L.from;
  return Math.max(1, g.day - Math.max(monthStart(m0), s.acq ?? 0));
};
const slTd = (v, tone) => `<td class="${v < -500 ? 'neg' : tone && v > 500 ? 'pos' : ''}">${Math.abs(v) < 500 ? '–' : Math.abs(v) < 1e5 ? F.k(v) : F.m(v)}</td>`;
// a ship's running costs at today's level, a day and a year, by item
U.shipOpex = s => {
  const g = G(), c = SG.CLASS[s.cls], bb = s.emp && s.emp.type === 'bb', h = '<section class="ms"><h3>Running costs (opex)</h3>';
  if (s.own === 'tcin') return h + `<p class="small">Her owner pays crew, repairs and insurance. You pay the hire, now ${F.d(s.hire.rate)} a day or ${F.m(s.hire.rate * 365)} a year, and the voyage costs.</p></section>`;
  const q = E.runCosts(g, s, bb), typ = E.runCosts(g, Object.assign({}, s, { built: g.day - 10 * 365.25, rejuv: 0, ext: 0, cond: 80, mgmt: 'standard', maint: 'standard', soc: 'iacs', flag: 'MHL' }), true).total, d = Math.round((q.total / typ - 1) * 100);
  const row = (l, v, cls, sh) => `<tr class="${cls || ''}"><td>${l}</td><td>${F.d(v)}</td><td>${F.k(v * 365)}</td><td>${sh === false ? '' : v / q.total < 0.005 ? '&lt;1%' : F.p(v / q.total)}</td></tr>`;
  return h + `${bb ? `<p class="small">The bareboat charterer runs and insures her until ${F.date(s.emp.end)}. Once she is back, you pay about:</p>` : s.st === 'layup' ? `<p class="small">She is laid up. In service she would cost about ${F.d(E.runCosts(g, s, true).total)} a day.</p>` : ''}
  <dl class="facts st3"><div><dt>Opex per day</dt><dd>${F.d(q.total)}</dd></div><div><dt>Opex per year</dt><dd>${F.m(q.total * 365)}</dd></div><div><dt>Typical 10-year-old ${esc(c.name)}</dt><dd>${F.d(typ)} a day${s.st === 'layup' && !bb ? '' : `<small class="mute">, she ${d ? `costs ${Math.abs(d)}% ${d > 0 ? 'more' : 'less'}` : 'costs the same'}</small>`}</dd></div></dl>
  <div class="tablewrap"><table class="mini fin opx"><thead><tr><th>At today's level</th><th>Per day</th><th>Per year</th><th>Share</th></tr></thead><tbody>
  ${[['crew', 'Crew'], ['maint', 'Repairs, maintenance and class'], ['stores', 'Stores, lubricants and other'], ['mgmt', 'Management fee'], ['ins', 'Insurance'], ['flag', 'Flag and tonnage tax']].map(([k, l]) => q[k] >= 0.5 ? row(l, q[k]) : '').join('')}
  ${row('Total opex', q.total, 'tot')}${row('Dry docking, spread over the years', q.dock, 'memo', false)}${row('Opex with dry docking', q.total + q.dock, 'cfsum', false)}</tbody></table></div>
  <p class="mute small">Management, maintenance, flag and class society, under Technical management below, change this level. Fuel, port costs and canal tolls are voyage costs; claims and shore overheads come on top.${s.mgmt === 'inhouse' ? ' In-house management costs no fee but needs shore staff, paid as overheads.' : ''}</p></section>`;
};
U.shipEarn = s => {
  const g = G(), L = s.sl;
  let h = '<section class="ms"><h3>Earnings and cash flow</h3>';
  if (!L) return h + '<p class="mute small">Figures start with her first earnings or costs.</p></section>';
  const since = L.from > SG.monthIdx(s.acq ?? 0) ? `Since ${SG.fmtMonth(L.from)}` : s.own === 'tcin' ? 'Since chartered in' : 'Since she joined';
  const cols = [['This month', 0], ['Last 12 months', 12], [since, 1e5]].map(([l, n]) => { const S = U.slSum(L, n); return { l, n, S, c: U.slCalc(S), days: U.slDays(g, s, L, n) }; });
  const row = (l, f, cls, tone) => { const v = cols.map(f); return cls === 'opt' && v.every(x => Math.abs(x) < 500) ? '' : `<tr class="${cls || ''}"><td>${l}</td>${v.map(x => slTd(x, tone)).join('')}</tr>`; };
  const lines = (keys, names) => keys.map((k, i) => row(names[i], c => c.S[k] || 0, 'opt')).join('');
  const pd = (l, f) => `<tr><td>${l}</td>${cols.map(c => `<td>${c.days >= 28 ? F.d(f(c) / c.days) : '–'}</td>`).join('')}</tr>`; // a few days of lumpy freight say little
  h += `<p class="mute small">How she earns her money: freight or hire, less voyage costs, gives her net earnings (the time-charter equivalent); less running costs, her operating result. Depreciation and interest on her loans give her net result. Shore overheads, hedges and unsecured debt stay with the company.</p>
  <div class="tablewrap"><table class="mini fin pl cfs"><thead><tr><th></th>${cols.map(c => `<th>${c.l}</th>`).join('')}</tr></thead><tbody>
  <tr class="grp"><td colspan="4">Earnings calculation</td></tr>
  ${lines(SL_REV, ['Freight', 'Demurrage', 'Time-charter hire', 'Pool earnings', 'Container freight'])}${row('Revenue', c => c.c.rev, 'cfsum')}
  ${lines(SL_VOY, ['Bunkers', 'Port costs', 'Container handling and equipment', 'Canal tolls', 'Commissions', 'EU ETS', 'War risk and security'])}${row('Net voyage earnings', c => c.c.net, 'cfsum', true)}
  ${row('Charter-in hire paid', c => c.c.tcin, 'opt')}
  ${lines(SL_RUN, ['Crew, repairs and stores', 'Management fees', 'Insurance', 'Flag and tonnage tax', 'Dry docking', 'Claims and incidents'])}
  ${row('Operating result (EBITDA)', c => c.c.ebitda, 'cfsum', true)}
  ${row('Depreciation', c => c.c.dep, 'opt')}${row('Interest on her loans', c => c.c.int, 'opt')}${row('Loan fees', c => c.c.fees, 'opt')}${row('Gain on sale', c => c.c.gain, 'opt')}${row('Refund interest', c => c.S.invinc || 0, 'opt')}
  <tr class="tot"><td>Net result</td>${cols.map(c => slTd(c.c.result, true)).join('')}</tr>
  <tr class="grp"><td colspan="4">Per day in the fleet</td></tr>
  <tr><td>Days</td>${cols.map(c => `<td>${Math.round(c.days)}</td>`).join('')}</tr>
  ${pd('Net earnings (TCE) per day', c => c.c.tce)}${pd('Running costs per day, with dry docking', c => -c.c.run)}
  ${pd('Cash breakeven per day: running costs, interest and loan repayments', c => -(c.c.run + c.c.int + c.c.fees + (c.S.cf_debt_out || 0)))}
  <tr class="grp"><td colspan="4">Cash flow</td></tr>
  ${row('Cash from operations (EBITDA)', c => c.c.ebitda, '', true)}
  ${row('Bought', c => c.S.cf_ships || 0, 'opt')}${row('Newbuilding instalments', c => c.S.cf_nb || 0, 'opt')}${row('Retrofits and life extension', c => c.S.cf_upgr || 0, 'opt')}${row('Sold or recycled', c => c.S.cf_sales || 0, 'opt')}
  ${row('Loans drawn on her', c => c.S.cf_debt_in || 0, 'opt')}${row('Interest and loan fees', c => c.c.int + c.c.fees, 'opt')}${row('Loans repaid', c => c.S.cf_debt_out || 0, 'opt')}
  <tr class="tot"><td>Net cash flow</td>${cols.map(c => slTd(c.c.cash, true)).join('')}</tr>
  </tbody></table></div>`;
  // monthly bars: cash from operations and net cash flow, last 24 months
  const rows = L.hist.slice(-23).concat([Object.assign({ m: g.led.m }, L.cur)]);
  if (rows.length > 1) {
    const vals = rows.map(r => ({ m: r.m, op: U.slCalc(r).ebitda, cash: U.slCalc(r).cash })), mx = Math.max(1, ...vals.map(v => Math.max(Math.abs(v.op), Math.abs(v.cash))));
    const W = 480, H = 120, bw = W / 24, y0 = H / 2, sc = (H / 2 - 6) / mx;
    h += `<h4>Month by month</h4><svg class="slbars" viewBox="0 0 ${W} ${H + 14}" role="img" aria-label="Monthly cash from operations and net cash flow">
      <line x1="0" x2="${W}" y1="${y0}" y2="${y0}" stroke="currentColor" stroke-opacity=".3"/>
      ${vals.map((v, i) => { const x = i * bw; return `<rect x="${x + 2}" width="${bw * 0.45}" y="${v.op >= 0 ? y0 - v.op * sc : y0}" height="${Math.max(0.5, Math.abs(v.op) * sc)}" class="b-op"><title>${SG.fmtMonth(v.m)}: operations ${F.m(v.op)}</title></rect><rect x="${x + 2 + bw * 0.45}" width="${bw * 0.45}" y="${v.cash >= 0 ? y0 - v.cash * sc : y0}" height="${Math.max(0.5, Math.abs(v.cash) * sc)}" class="b-cash"><title>${SG.fmtMonth(v.m)}: net cash ${F.m(v.cash)}</title></rect>`; }).join('')}
      <text x="0" y="${H + 12}" class="ax">${SG.fmtMonth(vals[0].m)}</text><text x="${W}" y="${H + 12}" text-anchor="end" class="ax">${SG.fmtMonth(vals[vals.length - 1].m)}</text></svg>
      <p class="mute small"><span class="sw b-op"></span> Cash from operations <span class="sw b-cash"></span> Net cash flow after purchases, sales and her loans. Largest bar ${F.m(mx)}.</p>`;
  }
  if (L.from > SG.monthIdx(s.acq ?? 0)) h += `<p class="mute small">This game was saved before ship accounts were kept, so her figures start in ${SG.fmtMonth(L.from)}. Her result since delivery is ${F.m(s.pnl.rev - s.pnl.cost)} (voyage and running costs only).</p>`;
  return h + '</section>';
};
// Finance > By vessel: every ship's earnings and cash flow side by side, reconciled to the company's change in cash
const VES_PER = [['0', 'This month'], ['12', 'Last 12 months'], ['100000', 'Since founding']];
const vesselView = g => {
  const per = +(U.vesPer ?? 12), cash = L => Object.entries(L).filter(([k]) => !['dep', 'gain', 'invgain'].includes(k) && !k.startsWith('cf_nc_')).reduce((a, [, v]) => a + v, 0);
  const items = g.ships.map(s => ({ s, name: s.name, cls: s.cls, sub: s.own === 'tcin' ? 'chartered in' : s.st === 'sold' ? 'sold, awaiting delivery' : '', L: s.sl }))
    .concat(g.nbs.filter(n => n.sl).map(n => ({ name: n.name || SG.CLASS[n.cls].name + ' newbuilding', cls: n.cls, sub: 'on order, delivery ' + SG.fmtMonth(SG.monthIdx(n.deliv)), L: n.sl })));
  const gone = (g.slGone || []).filter(x => per > 12 || x.left >= monthStart(g.led.m - per));
  const calc = L => { const S = U.slSum(L, per); return { S, c: U.slCalc(S) }; };
  const tot = { rev: 0, tce: 0, run: 0, ebitda: 0, inv: 0, fin: 0, cash: 0, result: 0 };
  const line = (it, extra) => {
    const { c } = calc(it.L); for (const k in tot) tot[k] += c[k];
    if (['rev', 'ebitda', 'inv', 'fin', 'cash'].every(k => Math.abs(c[k]) < 500) && !it.s) return '';
    const days = it.s && it.L ? U.slDays(g, it.s, it.L, per) : 0;
    return `<tr><td>${it.s ? `<button class="link" data-a="ship" data-id="${it.s.id}">${esc(it.name)}</button>` : esc(it.name)}<small class="mute"> ${esc(F.cls(it.cls))}${it.sub ? ', ' + esc(it.sub) : ''}${extra || ''}</small></td>${slTd(c.rev)}${slTd(c.tce, true)}<td>${days >= 28 && Math.abs(c.tce) >= 500 ? F.d(c.tce / days) : '–'}</td>${slTd(c.run)}${slTd(c.ebitda, true)}${slTd(c.inv)}${slTd(c.fin)}${slTd(c.cash, true)}${slTd(c.result, true)}</tr>`;
  };
  let body = items.map(it => line(it)).join('');
  const goneRows = gone.map(x => line({ name: x.name, cls: x.cls, sub: x.own === 'tcin' ? 'chartered in' : '', L: x.sl }, `, left the fleet ${SG.fmtMonth(SG.monthIdx(x.left))}`)).join('');
  if (per > 12 && g.slGoneOld) { const c = U.slCalc(g.slGoneOld); for (const k in tot) tot[k] += c[k]; }
  const co = U.cfSum(per), coCash = cash(co), rest = coCash - tot.cash;
  const head = `<tr><th>Ship</th><th>Revenue</th><th>Net earnings</th><th>TCE $/day</th><th>Running costs</th><th>Cash from operations</th><th>Bought, built and sold</th><th>Her loans</th><th>Net cash flow</th><th>Net result</th></tr>`;
  const started = g.slStart != null && g.slStart > 0 && per > 12 && g.slStart > (g.ledHist[0] ? g.ledHist[0].m : g.led.m);
  return `<div class="panel"><h3>Earnings and cash flow by vessel</h3><p class="mute small">What each ship earned and the cash she generated. Net earnings are freight and hire less voyage costs; cash from operations also takes off running costs. Open a ship for the full calculation.</p>
    <div class="row wrap"><label>Period ${sel('vesper', VES_PER, String(per), 'data-c="vesper"')}</label></div>
    <div class="tablewrap"><table class="mini fin cfs ves"><thead>${head}</thead><tbody>${body || '<tr><td colspan="10" class="mute">No ships yet.</td></tr>'}
    ${goneRows ? `<tr class="grp"><td colspan="10">Ships that left the fleet</td></tr>${goneRows}` : ''}${per > 12 && g.slGoneOld ? `<tr><td>Earlier departures</td>${['rev', 'tce', null, 'run', 'ebitda', 'inv', 'fin', 'cash', 'result'].map(k => k ? slTd(U.slCalc(g.slGoneOld)[k]) : '<td>–</td>').join('')}</tr>` : ''}
    <tr class="tot"><td>All ships</td>${slTd(tot.rev)}${slTd(tot.tce, true)}<td></td>${slTd(tot.run)}${slTd(tot.ebitda, true)}${slTd(tot.inv)}${slTd(tot.fin)}${slTd(tot.cash, true)}${slTd(tot.result, true)}</tr>
    <tr class="memo"><td colspan="8">Company level: shore overheads, hedges, investments, unsecured bonds, shares and dividends${started ? ', and everything before ship accounts were kept' : ''}</td>${slTd(rest, true)}<td></td></tr>
    <tr class="cfsum"><td colspan="8">Change in company cash</td>${slTd(coCash, true)}<td></td></tr></tbody></table></div></div>`;
};
C.vesper = el => { U.vesPer = el.value; U.render(true); };

// Cash flow statement (indirect method). Every change in cash is booked in the ledger, so the three sections add up
// exactly to the change in cash. Older saves kept loans, shares and investments as one net figure a month: those are
// split by sign here.
const CF_NET = ['debt', 'equity', 'inv'];
U.cfSum = months => {
  const g = G(), rows = (months > 0 ? g.ledHist.slice(-months) : []).concat([g.led.cur]), a = {};
  if (months > g.ledHist.length && g.ledOld) rows.unshift(g.ledOld);
  for (const r of rows) for (const k in r) {
    if (k === 'm') continue;
    const key = k.startsWith('cf_') && CF_NET.includes(k.slice(3)) ? k + (r[k] >= 0 ? '_in' : '_out') : k;
    a[key] = (a[key] || 0) + r[k];
  }
  return a;
};
const CF = [
  ['Operating activities', 'Cash from operations', [
    ['Net profit', L => U.netOf(L)],
    ['+ Depreciation', L => -(L.dep || 0)],
    ['− Profit on ships sold (+ loss)', L => -(L.gain || 0)],
    ['− Investment gains (+ losses)', L => -(L.invgain || 0)],
    ['+ Loan fees and preferred dividends, paid under financing', L => -((L.fin || 0) + (L.prefdiv || 0))]]],
  ['Investing activities', 'Cash from investing', [
    ['Second-hand ships bought', 'cf_ships'], ['Newbuilding instalments', 'cf_nb'], ['Retrofits and life extensions', 'cf_upgr'],
    ['Ships, newbuildings and retrofits', 'cf_capex'], ['Ships sold and recycled', 'cf_sales'],
    ['Investments bought', 'cf_inv_out'], ['Investments sold', 'cf_inv_in']]],
  ['Financing activities', 'Cash from financing', [
    ['Loans, bonds and leases drawn', 'cf_debt_in'], ['Loans, bonds and leases repaid', 'cf_debt_out'], ['Loan and issue fees', 'fin'],
    ['Shares issued, after fees', 'cf_equity_in'], ['Shares bought back', 'cf_equity_out'],
    ['Preferred equity raised', 'cf_pref_in'], ['Preferred equity redeemed', 'cf_pref_out'],
    ['Dividends paid', 'cf_div'], ['Dividends on preferred equity', 'prefdiv']]],
];
const cfTable = g => {
  const cols = [['This month', U.cfSum(0)], ['Last 12 months', U.cfSum(12)], ['Since founding', U.cfSum(100000)]];
  const val = (f, L) => typeof f === 'function' ? f(L) : (L[f] || 0);
  const td = (v, tone) => `<td class="${v < -500 ? 'neg' : tone && v > 500 ? 'pos' : ''}">${F.m(v)}</td>`;
  let h = `<div class="tablewrap"><table class="mini fin pl cfs"><thead><tr><th></th>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>`;
  const net = cols.map(() => 0), sect = {};
  for (const [grp, tot, rows] of CF) {
    h += `<tr class="grp"><td colspan="4">${grp}</td></tr>`;
    const s = cols.map(() => 0);
    rows.forEach(([l, f], i) => {
      const vals = cols.map(c => val(f, c[1])); vals.forEach((v, j) => { s[j] += v; });
      if (i && vals.every(v => Math.abs(v) < 500)) return; // net profit always shows
      h += `<tr><td>${l}</td>${vals.map(v => td(v)).join('')}</tr>`;
    });
    sect[tot] = s; s.forEach((v, j) => { net[j] += v; });
    h += `<tr class="cfsum"><td>${tot}</td>${s.map(v => td(v, true)).join('')}</tr>`;
  }
  const end = g.co.cash, start = net.map(v => end - v);
  h += `<tr class="tot"><td>Change in cash</td>${net.map(v => td(v, true)).join('')}</tr>`;
  h += `<tr><td>Cash at the start</td>${start.map(v => td(v)).join('')}</tr><tr class="cfsum"><td>Cash at the end</td>${cols.map(() => td(end)).join('')}</tr>`;
  const fcf = cols.map((c, j) => sect['Cash from operations'][j] + ['cf_ships', 'cf_nb', 'cf_upgr', 'cf_capex', 'cf_sales'].reduce((a, k) => a + (c[1][k] || 0), 0));
  h += `<tr class="memo"><td>Free cash flow: operations less net spending on ships</td>${fcf.map(v => td(v, true)).join('')}</tr></tbody></table></div>`;
  const nc = cols[2][1].cf_nc_equity || 0;
  if (nc) h += `<p class="mute small">Not in cash: ${F.m(-nc)} of shares were bought back from a private equity fund against a note. The note is repaid quarterly and those payments show as loans repaid.</p>`;
  return h + `<p class="mute small">This month runs to today. Interest counts as operating cash; investments include the money market and bond funds.</p>`;
};
const plTable = g => {
  const cur = U.ledgerSum(0), y = U.ledgerSum(12), all = U.ledgerSum(10000);
  const cols = [['This month', cur], ['Last 12 months', y], ['Since founding', all]];
  let h = `<div class="tablewrap"><table class="mini fin pl"><thead><tr><th></th>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>`;
  let ebitda = cols.map(() => 0);
  PL.forEach(([grp, rows], gi) => {
    if (gi === 3) h += `<tr class="tot"><td>EBITDA</td>${ebitda.map(v => `<td class="${v < 0 ? 'neg' : ''}">${F.m(v)}</td>`).join('')}</tr>`;
    h += `<tr class="grp"><td colspan="4">${grp}</td></tr>`;
    for (const [l, k] of rows) { const vals = cols.map(c => c[1][k] || 0); if (vals.every(v => !v)) continue; if (gi < 3) ebitda = ebitda.map((e, i) => e + vals[i]); h += `<tr><td>${l}</td>${vals.map(v => `<td class="${v < 0 ? 'neg' : ''}">${F.m(v)}</td>`).join('')}</tr>`; }
  });
  h += `<tr class="tot"><td>Net profit</td>${cols.map(c => { const v = U.netOf(c[1]); return `<td class="${v < 0 ? 'neg' : 'pos'}">${F.m(v)}</td>`; }).join('')}</tr></tbody></table></div>`;
  return h;
};
U.after.finance = () => {
  if (!$('#navch')) return;
  const g = G(); const pts = g.navHist.map(r => [r.d, r.nav]), w = g.navHist.map(r => [r.d, r.w]);
  if (pts.length < 3) { $('#navch').innerHTML = '<p class="mute">The chart fills in as time passes.</p>'; $('#navch').style.minHeight = '0'; return; }
  SG.CH.line($('#navch'), [{ name: 'NAV', color: 'var(--ser)', area: true, pts }, { name: 'Your wealth', color: 'var(--ink)', pts: w }], { x: 'day', yFmt: v => '$' + (v / 1e6).toFixed(0) + 'm', zero: true });
};
A.prepay = d => { const g = G(), l = g.loans.find(x => x.id === +d.id); if (!l) return; const amt = (+$('#pp-' + l.id).value || 0) * 1e6; const a = E.prepay(g, l, amt); U.toast('Prepayment', `${F.m(a)} repaid to ${l.lender}.`); U.render(true); };
A.bond = () => { const g = G(), o = E.bondOffer(g); if (o.err) return; const amt = SG.clamp((+$('#bondamt').value || 0) * 1e6, o.min, o.max); E.issueBond(g, o, amt); U.render(true); };
A.equity = d => { const g = G(), o = E.equityOffer(g, d.k, d.k === 'pe' ? U.peT : undefined); if (o.err) return; const amt = Math.min(o.max, (+$('#eq-' + d.k).value || 0) * 1e6); if (amt <= 0) return; if (o.min && amt < o.min) { U.toast('Too small', `Funds invest at least ${F.m(o.min)}.`); return; } E.raiseEquity(g, o, amt); U.render(true); };
C.peterm = () => { U.peT = { yrs: +$('#pe-yrs').value, minRet: $('#pe-min').checked, drag: $('#pe-drag').checked }; U.render(true); };
A.pebuy = d => { const err = SG.PE.buyout(G(), d.k, true); if (err) U.toast('Not possible', err); U.render(true); };
const paid = (g, v, pay) => { const p = SG.TS.payout(g); if (v > p.cap) U.toast(p.cap > 0 ? 'Payment limited' : 'Payment not allowed', p.why + (p.cap > 0 ? `: ${F.m(p.cap)} today.` : '')); pay(g, v); U.render(true); };
A.div = () => paid(G(), (+$('#divamt').value || 0) * 1e6, E.dividend);
A.buyback = () => { const g = G(), v = (+$('#bbamt').value || 0) * 1e6, r = E.bbRoom(g); if (v > r + 5e4) U.toast('Buyback limited', `The exchange allows ${F.p(E.BB_MAX)} of the shares in 30 days: ${F.m(r)} now.`); paid(g, Math.min(v, r), E.buyback); };
I.hf = () => { U.hf = { cls: $('#hfcls').value, side: $('#hfside').value, per: $('#hfper').value, qty: +$('#hfqty').value }; U.render(true); };
A.ffa = () => { const P = { q1: [1, 3], q2: [4, 6], h1: [1, 6], y1: [1, 12], y2: [13, 24] }[U.hf.per]; const h = E.addHedge(G(), { kind: 'ffa', cls: U.hf.cls, side: U.hf.side, from: P[0], to: P[1], qty: U.hf.qty }); if (h.err) return U.toast('Not traded', h.err); U.toast('FFA traded', `${U.hf.side === 'sell' ? 'Sold' : 'Bought'} ${SG.CLASS[U.hf.cls].ffa} at ${F.d(h.price)}/day.`); U.render(true); };
U.bs = { m: 12, qty: null }; U.C.bsm = el => { U.bs.m = +el.value; el.blur(); U.render(true); }; U.C.bsqty = el => { U.bs.qty = +el.value || 0; };
A.bswap = () => { const m = +$('#bsm').value, h = E.addHedge(G(), { kind: 'bunker', side: 'buy', from: 1, to: m, qty: +$('#bsqty').value || 0 }); if (h.err) return U.toast('Not traded', h.err); U.render(true); };
A.irs = () => { const y = +$('#irsy').value, h = E.addHedge(G(), { kind: 'irs', from: 1, to: y * 12, qty: (+$('#irsn').value || 0) * 1e6 }); if (h.err) return U.toast('Not traded', h.err); U.render(true); };
A.hclose = d => { const g = G(), h = g.hedges.find(x => x.id === +d.id); if (h) { E.closeHedge(g, h); U.render(true); } };

// ---------- Company: organisation & policies ----------
U.views.company = () => {
  const g = G(), co = g.co, req = E.required(g); g._covDay = -1; const cov = E.coverage(g);
  const own = g.ships.filter(s => s.own !== 'tcin'), idx = E.idx(g);
  const k = co.kpi, spi = co.spi;
  let h = `<section class="head"><h1>${SG.LK.flag(SG.LK.logo(g), 'inl')}Company</h1><p class="mute">Staff, crew, customers, brand, maintenance, insurance and safety. Charterers, banks and port states judge you by the results.</p></section>`;
  const tabs = [['people', 'Staff and crew'], ['cust', 'Customers', Object.values(SG.BR.get(g).cust).filter(c => c.pref).length], ['brand', 'Brand and network', g.br.off.length], ['tech', 'Technical and insurance'], ['energy', 'Energy and emissions'], ['safety', 'Safety and performance']], cur = U.subOf('company', tabs);
  h += U.subNav('company', tabs, cur, 'Company');
  const hq = E.hq(g);
  if (cur === 'people' && hq) h += `<div class="panel"><h3>Headquarters: ${esc(hq.full)}</h3><p>${esc(SG.hqText(hq))}</p></div>`;
  if (cur === 'cust') h += U.custView(g);
  if (cur === 'brand') h += U.netView(g);
  if (cur === 'people') h += `<div class="panel"><h3>Shore organisation</h3><p class="mute small">Understaffed departments cost money in other ways: weaker fixtures, lost demurrage claims, higher port costs, poorer maintenance and more detentions.</p>
    <div class="tablewrap"><table class="stack"><thead><tr><th>Department</th><th>Staff</th><th>Needed</th><th>Coverage</th><th>Cost per year</th></tr></thead><tbody>${Object.entries(SG.DEPTS).map(([key, d]) => `<tr><td><b>${d.name}</b><br><span class="mute small">${esc(d.desc)}</span></td><td><div class="row"><button class="ghost sq" data-a="dept" data-k="${key}" data-d="-1" aria-label="Fewer">−</button><b>${co.depts[key]}</b><button class="ghost sq" data-a="dept" data-k="${key}" data-d="1" aria-label="More">+</button>${SG.BR.staff(g, key) ? `<span class="mute small">+ ${SG.BR.staff(g, key)} abroad</span>` : ''}</div></td><td>${req[key].toFixed(1)}</td><td><span class="bar"><i style="width:${Math.min(100, cov[key] / 1.2 * 100)}%;background:${cov[key] >= 1 ? 'var(--good)' : cov[key] > 0.7 ? 'var(--warn)' : 'var(--bad)'}"></i></span></td><td>${F.k(co.depts[key] * d.salary * 1000 * 1.25 * idx * E.hqCost(g))}</td></tr>`).join('')}</tbody></table></div></div>`;
  if (cur === 'people') h += `<div class="panel"><h3>Crew</h3>
    <label>Officer and rating source ${sel('crsrc', Object.entries(SG.CREW_SRC).map(([key, v]) => [key, v.name]), co.crew.src, 'data-c="crew" data-k="src"')}</label>
    <label>Wage policy ${sel('crwage', [[0, 'ITF/market scale'], [0.05, '+5% above market'], [0.1, '+10% (retention)'], [0.2, '+20% (employer of choice)']], co.crew.wage, 'data-c="crew" data-k="wage"')}</label>
    <label>Training days per seafarer per year ${sel('crtrain', [0, 2, 3, 5, 8].map(v => [v, String(v)]), co.crew.training, 'data-c="crew" data-k="training"')}</label>
    <label>Cadets per ship ${sel('crcad', [0, 1, 2, 3].map(v => [v, String(v)]), co.crew.cadets, 'data-c="crew" data-k="cadets"')}</label>
    <label>Crewing ${sel('crsch', Object.entries(SG.CREW_SCHEME).map(([key, v]) => [key, v.name + (v.fee ? ` ($${v.fee}/day per ship)` : '')]), co.crew.scheme, 'data-c="crew" data-k="scheme"')}</label>
    <p class="small">Crew competence ${Math.min(100, E.crewComp(g, { own: 'owned', mgmt: 'inhouse' }) * 100).toFixed(0)}/100 · retention ${F.p(E.retention(g))}. Competence cuts accidents, injuries, detentions and fuel use. It applies to ships you manage in-house.</p></div>`;
  if (cur === 'tech') h += `<div class="grid2"><div class="panel"><h3>Technical and registry</h3>
    <label>Management for all owned ships ${sel('pmgmt', Object.entries(SG.MGMT).map(([key, v]) => [key, v.name]), co.mgmt, 'data-c="pol" data-k="mgmt"')}</label>
    <label>Maintenance for all owned ships ${sel('pmaint', Object.entries(SG.MAINT).map(([key, v]) => [key, v.name]), co.maint, 'data-c="pol" data-k="maint"')}</label>
    <label>Flag for all owned ships ${sel('pflag', SG.FLAGS.map(f => [f.id, `${f.name}: ${f.note}`]), co.flag, 'data-c="pol" data-k="flag"')}</label>
    <label>Classification society ${sel('psoc', Object.entries(SG.CLASS_SOC).map(([key, v]) => [key, v.name]), co.soc, 'data-c="pol" data-k="soc"')}</label>
    <label>Book special surveys automatically at ${sel('pdock', [['', 'Off (I will book them)']].concat(Object.entries(E.DOCKS).map(([key, d]) => [key, d.name])), co.autoDock || '', 'data-c="pol" data-k="autoDock"')}</label>
    <p class="mute small">Changing flag or management costs a one-off fee per ship.</p></div>
  <div class="panel"><h3>Insurance</h3>${co.insNext ? `<p class="warnline small">Your changes apply from ${F.date(nextMonth(g))}.</p>` : ''}
    <label>Hull &amp; machinery deductible ${sel('ided', Object.keys(SG.DEDUCT).map(v => [v, `$${v}k (premium ${(SG.DEDUCT[v] * 100).toFixed(2)}% of value)`]), insNow(g).ded, 'data-c="ins" data-k="ded"')}</label>
    <label>Protection &amp; indemnity ${sel('ipandi', Object.entries(SG.PANDI).map(([key, v]) => [key, `${v.name}${own.length ? ` (about ${F.k(own.reduce((a, s) => a + SG.piYear(E.cls(s), key), 0) / own.length * E.idx(g))} a year per ship)` : ''}`]), insNow(g).pandi, 'data-c="ins" data-k="pandi"')}</label>
    <label class="chk"><input type="checkbox" data-c="insb" data-k="loh" ${insNow(g).loh ? 'checked' : ''}> Loss of hire (90 days cover after 14 days)</label>
    <label class="chk"><input type="checkbox" data-c="insb" data-k="kr" ${insNow(g).kr ? 'checked' : ''}> Kidnap &amp; ransom</label>
    <p class="mute small">Changes apply from the first of the next month. Fixed-premium P&amp;I is cheaper but caps cover: a large spill can exceed it. Freight, demurrage and defence (FD&amp;D) is included with the club.</p></div></div>`;
  if (cur === 'energy') h += `<div class="panel"><h3>Energy efficiency</h3>
    <label>Ship energy efficiency management plan ${sel('seemp', Object.entries(SG.SEEMP).map(([key, v]) => [key, `${v.name}${v.cost ? ` ($${v.cost}k/ship/yr, −${v.save * 100}% fuel)` : ''}`]), co.seemp, 'data-c="pol" data-k="seemp"')}</label>
    <div class="tablewrap"><table class="mini"><thead><tr><th>Ship</th><th>CII</th><th>History</th></tr></thead><tbody>${own.map(s => `<tr><td>${esc(s.name)}</td><td><b class="cii cii-${s.cii.rating}">${s.cii.rating}</b></td><td>${s.cii.hist.slice(-4).map(x => x.y + ': ' + x.rating).join(' · ') || '–'}</td></tr>`).join('') || '<tr><td colspan="3" class="mute">No owned ships.</td></tr>'}</tbody></table></div><p class="mute small">Carbon intensity ratings apply from 2023; D for three years or one E requires a corrective plan, and charterers discount poor ratings.</p></div>`;
  if (cur === 'safety') h += `<div class="panel"><h3>Safety, quality and performance indicators</h3><div class="grid2"><div>${Object.entries(spi).length ? Object.entries(spi).map(([key, v]) => `<div class="hbar"><span>${key[0].toUpperCase() + key.slice(1)}</span><span class="bar"><i style="width:${Math.max(2, v)}%;background:${v > 70 ? 'var(--good)' : v > 45 ? 'var(--warn)' : 'var(--bad)'}"></i></span><b>${Math.round(v)}</b></div>`).join('') : '<p class="mute">Indicators are scored at the end of the first month.</p>'}<div class="hbar"><span><b>Reputation</b></span><span class="bar"><i style="width:${co.rep}%;background:var(--btn)"></i></span><b>${Math.round(co.rep)}</b></div></div>
    <div><p>Oil major vetting: <b>TMSA stage ${co.tmsa} of 4</b>${co.tmsaUntil ? `, next stage on ${F.date(co.tmsaUntil)}` : ''}.</p>${co.tmsa < 4 && !co.tmsaUntil ? `<button class="ghost" data-a="tmsa">Start TMSA improvement programme (${F.k(250000 * co.tmsa * idx)}, 10 months)</button>` : ''}
    <table class="mini"><tbody>${[['Ship-days this year', F.n(k.shipDays)], ['Lost-time injuries', k.ltis], ['Port State Control inspections', `${k.psc} (${k.psc ? F.p(k.pscClean / k.psc) : '–'} clean)`], ['Detentions', k.det], ['Machinery breakdowns', k.brk], ['Collisions and groundings', k.coll], ['Oil spills', k.spills], ['Piracy incidents', k.piracy], ['Cargo claims', k.claims], ['MLC breaches', k.mlc], ['Off-hire days', F.n(k.offhire)]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></div></div></div>`;
  return h;
};
C.crew = el => { const g = G(), key = el.dataset.k; g.co.crew[key] = ['wage', 'training', 'cadets'].includes(key) ? +el.value : el.value; U.dirty = true; };
C.pol = el => { const g = G(), key = el.dataset.k, v = el.value; if (key === 'mgmt' || key === 'flag' || key === 'soc' || key === 'maint') { g.co[key] = v; E.applyAll(g, key, v); } else g.co[key] = v || null; U.render(true); };
// cover as chosen, including changes that wait for the next month
const insNow = g => Object.assign({}, g.co.ins, g.co.insNext), nextMonth = g => { const t = SG.ymd(g.day); return SG.dayOf(SG.yearOf(g.day), t.m + 1, 1); };
const setIns = (k, v) => { const g = G(), n = insNow(g), d = {}; n[k] = v; for (const x in n) if (n[x] !== g.co.ins[x]) d[x] = n[x]; g.co.insNext = Object.keys(d).length ? d : null; U.render(true); };
C.ins = el => { const v = el.dataset.k === 'ded' ? +el.value : el.value; el.blur(); setIns(el.dataset.k, v); };
C.insb = el => setIns(el.dataset.k, el.checked);
A.dept = d => { const g = G(); E.setDept(g, d.k, g.co.depts[d.k] + (+d.d)); g._covDay = -1; U.render(true); };
A.tmsa = () => { const err = E.startTmsa(G()); if (err) U.toast('Cannot start', err); U.render(true); };

// ---------- News ----------
U.views.news = () => {
  const g = G(), f = U.newsF;
  const list = g.news.filter(n => f === 'all' || (['co', 'bad', 'riv'].includes(f) ? n.kind === f : n.kind === 'world' || n.kind === 'mkt'));
  const lim = U.newsN || 25;
  return `<section class="head"><h1>News and log</h1></section><nav class="sub scroll subtabs" aria-label="News">${[['all', 'Everything'], ['world', 'World and markets'], ['co', 'Company'], ['riv', 'Competitors'], ['bad', 'Incidents']].map(([key, l]) => `<button data-a="newsf" data-k="${key}" aria-pressed="${f === key}">${l}</button>`).join('')}</nav><div class="news long">${list.slice(0, lim).map(U.newsItem).join('') || '<p class="mute">Nothing yet.</p>'}</div>${list.length > lim ? `<div class="row"><button class="ghost" data-a="newsmore">Show older entries (${list.length - lim} more)</button></div>` : ''}`;
};
A.newsf = d => { U.newsF = d.k; U.newsN = 25; U.render(true); };
A.newsmore = () => { U.newsN = (U.newsN || 25) + 50; U.render(true); };

// ---------- world events (js/scenarios.js) ----------
const EVR = [[0, 'Off'], [0.5, 'Calm'], [1, 'Normal'], [2, 'Turbulent']];
const evrName = v => (EVR.find(x => x[0] === (v ?? 1)) || [0, 'Custom'])[1];
U.tone = t => t > 0 ? '<i class="tone up" role="img" aria-label="Mostly good for owners" title="Mostly good for owners">▲</i>' : t < 0 ? '<i class="tone dn" role="img" aria-label="Mostly bad for owners" title="Mostly bad for owners">▼</i>' : '<i class="tone mx" role="img" aria-label="Mixed for owners" title="Mixed for owners">◆</i>';
U.scenLive = g => M.liveScenarios(g).map(e => ({ e, sc: SG.SCEN[e.id] }));
U.scenRow = (g, e, sc) => `<div class="li"><span>${U.tone(sc.tone)}<b>${esc(sc.t)}</b><small>${esc(SG.SCEN_CATS[sc.cat])}${sc.fut ? ' · hypothetical' : ''} · ${g.day > e.end ? 'effects fading' : 'until about ' + F.date(e.end)}</small></span><button class="ghost" data-a="scen" data-k="${sc.id}">Details</button></div>`;
// panel for Markets (wide) and the Bridge (compact)
U.scenPanel = (g, wide) => {
  const live = U.scenLive(g), sim = g.mk.cur.m >= g.mk.simStart;
  if (!wide && !live.length) return '';
  const note = sim ? (live.length ? '' : `<p class="mute small">No world event is shaping the market right now. Frequency: ${evrName(g.evRate)}.</p>`)
    : `<p class="mute small">World events can strike from ${F.date(SG.dayOf(SG.Y0 + Math.floor(g.mk.simStart / 12), g.mk.simStart % 12, 1))}.</p>`;
  return `<div class="panel tight scenp"><div class="row between"><h3>World events</h3>${wide ? '<button class="ghost" data-a="scenlib">Scenario library</button>' : ''}</div>${live.map(x => U.scenRow(g, x.e, x.sc)).join('')}${note}</div>`;
};
// full description of one scenario
U.scenBody = (g, sc) => {
  const live = g.mk.events.find(e => e.id === sc.id && g.day >= e.d && (g.day <= e.end || SG.scenProf(e, g.mk.cur.m) > 0));
  const seen = (g.mk.seen || []).includes(sc.id);
  const st = live ? `<span class="tag" style="--c:var(--acc)">${g.day > live.end ? 'Fading' : 'Active until about ' + F.date(live.end)}</span>` : seen ? '<span class="tag">Happened in this game</span>' : '';
  const go = M.canForce(g, sc.id) ? `<button class="ghost" data-a="scengo" data-k="${sc.id}">Start it now</button>` : '';
  const names = ids => ids.map(id => SG.SCEN[id] ? SG.SCEN[id].t : id).join('; ');
  const cond = [sc.needs ? `Only while one of these is running: ${names(sc.needs)}.` : '', sc.ends ? `Ends these if they are running: ${names(sc.ends)}.` : ''].filter(Boolean);
  return `<p>${esc(sc.x)}</p>
    <ul class="effs">${SG.scenEffects(sc).map(t => `<li>${esc(t)}</li>`).join('')}</ul>${cond.map(t => `<p class="mute small">${esc(t)}</p>`).join('')}
    <div class="row wrap">${st}${sc.fut ? '<span class="tag">Hypothetical</span>' : ''}<span class="tag">${esc(SG.SCEN_CATS[sc.cat])}</span><span class="tag">About ${sc.dur} month${sc.dur === 1 ? '' : 's'}</span>${sc.y0 > 2026 ? `<span class="tag">Not before ${sc.y0}</span>` : ''}${sc.mo ? `<span class="tag">Starts ${months(sc.mo.map(m => m - 1))}</span>` : ''}${sc.once ? '<span class="tag">Once per game</span>' : ''}${go}</div>`;
};
A.scen = d => { const g = G(), sc = SG.SCEN[d.k]; if (!sc) return; U.open(`<div class="mh"><div><h2>${U.tone(sc.tone)} ${esc(sc.t)}</h2></div><button class="ghost close" data-a="close" aria-label="Close">×</button></div>${U.scenBody(g, sc)}<div class="row"><button class="ghost" data-a="scenlib">Scenario library</button></div>`); };
A.scenlib = d => {
  const g = G(); if (d && d.k) U.scCat = d.k; const cat = U.scCat || 'all', sim = g.mk.cur.m >= g.mk.simStart;
  const inCat = (s, k) => k === 'all' || (k === 'seen' ? (g.mk.seen || []).includes(s.id) : k === 'hist' ? !s.fut : k === 'fut' ? !!s.fut : s.cat === k);
  const list = SG.SCENARIOS.filter(s => inCat(s, cat));
  const n = SG.SCENARIOS.length, up = SG.SCENARIOS.filter(s => s.tone > 0).length, dn = SG.SCENARIOS.filter(s => s.tone < 0).length;
  const perYear = M.EV_RATE * 12 * (g.evRate ?? 1);
  U.open(`<div class="mh"><div><h2>Scenario library</h2><p class="mute">${n} world events that change demand, costs, finance, ports or routes: ${up} mostly good for owners, ${dn} mostly bad and ${n - up - dn} mixed. The hypothetical ones only happen from 2026, some later.</p></div><button class="ghost close" data-a="close" aria-label="Close">×</button></div>
  <div class="row wrap"><label>Frequency ${sel('evrate', EVR.map(([v, l]) => [v, l]), g.evRate ?? 1, 'data-c="evrate"')}</label><span class="mute small">${perYear ? `About ${perYear < 1 ? 'one every ' + (1 / perYear).toFixed(1) + ' years' : (Math.round(perYear * 10) / 10) + ' a year'}` : 'No new world events'}${sim ? '' : ' from ' + (SG.Y0 + Math.floor(g.mk.simStart / 12))}.</span></div>
  <div class="chips scroll">${[['all', 'All'], ['seen', 'This game'], ['hist', 'Historical'], ['fut', 'Hypothetical future'], ...Object.entries(SG.SCEN_CATS)].map(([k, l]) => `<button data-a="scenlib" data-k="${k}" aria-pressed="${cat === k}">${esc(l)}<small>${SG.SCENARIOS.filter(s => inCat(s, k)).length}</small></button>`).join('')}</div>
  <div class="scenlist">${list.map(sc => `<details${(g.mk.events.some(e => e.id === sc.id && g.day >= e.d && g.day <= e.end)) ? ' class="live"' : ''}><summary>${U.tone(sc.tone)}<b>${esc(sc.t)}</b><small>${sc.fut ? 'Hypothetical' + (sc.y0 > 2026 ? ', not before ' + sc.y0 : '') : esc(SG.SCEN_CATS[sc.cat])}</small></summary>${U.scenBody(g, sc)}</details>`).join('') || '<p class="mute">None yet.</p>'}</div>`);
};
C.evrate = el => { G().evRate = +el.value; A.scenlib(); };
A.scengo = d => {
  const g = G(), sc = SG.SCEN[d.k], e = M.forceScenario(g, d.k);
  if (!e) { U.toast('Not available', `World events can be started from ${SG.Y0 + Math.floor(g.mk.simStart / 12)}, not while the same event is running, and some only while the event they follow is running.`); return; }
  E.histEvents(g); U.close(); U.toast('World event started', sc.t); U.render(true);
};

// ---------- menu: save, load, export, help ----------
A.menu = () => {
  const g = G(), slots = U.slots();
  U.open(`<div class="mh"><div><h2>Menu</h2><p class="mute">${g ? esc(g.name) + ' · ' + F.date(g.day) : ''}</p></div><button class="ghost close" data-a="close" aria-label="Close">×</button></div>
  ${g ? `<section class="ms"><h3>Save</h3><div class="row wrap">${[0, 1, 2].map(i => `<button class="ghost" data-a="savesl" data-i="${i}">Slot ${i + 1}${slots[i] ? ': ' + esc(slots[i].name) + ', ' + F.date(slots[i].day) : ''}</button>`).join('')}</div><p class="mute small">${U.saveOk === false ? '<b class="neg">The automatic save does not work: this browser has no room left.</b> Use Copy current game below and keep the text somewhere safe.' : 'The game also saves automatically each month in this browser.'}</p></section>` : ''}
  <section class="ms"><h3>Load</h3><div class="row wrap">${slots.map((s, i) => s ? `<button class="ghost" data-a="loadsl" data-i="${i}">${esc(s.name)}, ${F.date(s.day)}</button>` : '').join('') || '<span class="mute">No saved slots.</span>'}</div></section>
  <section class="ms"><h3>Transfer a save</h3><textarea id="savetxt" rows="4" placeholder="Paste a saved game here to load it"></textarea><div class="row wrap">${g ? '<button class="ghost" data-a="export">Copy current game</button>' : ''}<button class="ghost" data-a="import">Load pasted game</button></div></section>
  <section class="ms"><h3>Game</h3><div class="row wrap">${g ? '<button class="ghost" data-a="look">Logo and ship design</button>' : ''}<button class="ghost" data-a="display">${document.documentElement.dataset.look === 'dark' ? 'White display' : 'Dark display'}</button><button class="ghost" data-a="help">How to play</button><button class="ghost" data-a="scenlib">Scenario library</button><button class="ghost" data-a="newgame">New company</button></div></section>`);
};
A.display = () => { U.display(document.documentElement.dataset.look === 'dark' ? 'light' : 'dark'); A.menu(); };
A.savesl = d => { const g = G(), slots = U.slots(); slots[+d.i] = { name: g.name, day: g.day, data: U.pack(JSON.stringify(g)) }; for (const s of slots) if (s && s.data && s.data[0] === '{') s.data = U.pack(s.data); if (U.store.set('bluewater-slots-v1', JSON.stringify(slots))) U.toast('Saved', `Slot ${+d.i + 1}.`); else U.toast('Could not save', 'Browser storage is unavailable or full. Use Copy current game instead.'); A.menu(); };
A.loadsl = d => { const s = U.slots()[+d.i]; if (!s) return; try { U.setG(SG.readSave(U.unpack(s.data))); U.close(); U.enter(); } catch (e) { U.toast('Could not load', 'The slot is damaged.'); } };
A.export = () => { const t = JSON.stringify(G()); $('#savetxt').value = t; navigator.clipboard && navigator.clipboard.writeText(t).then(() => U.toast('Copied', 'Paste it somewhere safe; paste it back here to load.'), () => U.toast('Copy it manually', 'Select the text in the box.')); };
A.import = () => { try { const g = SG.readSave($('#savetxt').value); if (!g || !g.mk || !g.co) throw 0; U.setG(g); U.close(); U.enter(); } catch (e) { U.toast('Not a saved game', 'The pasted text could not be read.'); } };
A.newgame = () => { U.open(`<div class="mh"><div><h2>Start a new company?</h2><p class="mute">The current game stays in its save slots and the monthly autosave until you overwrite them.</p></div></div><div class="row"><button data-a="newgo">Start over</button><button class="ghost" data-a="menu">Back</button></div>`); };
A.newgo = () => { U.close(); U.setG(null); U.showSetup(); };
A.help = () => U.open(`<div class="mh"><div><h2>How to play</h2><p class="mute">The basics, topic by topic.</p></div><button class="ghost close" data-a="close" aria-label="Close">×</button></div><div class="help">
  <h3>Goal</h3><p>There is none but your own: grow the largest fleet, the richest owner, the safest operator or a niche specialist. Your wealth is your share of the company's net asset value plus dividends received.</p>
  <h3>Finding your way</h3><p>Each tab is split into sub-tabs, shown as buttons under its title; a number beside one counts what it holds, such as ships or loans. Long lists, such as the news and the ranking, show the latest or the top entries first, with a button for the rest.</p>
  <h3>Your logo and ships</h3><p>Choose your house flag, ship colours, hull design and funnel when you found the company, or later under Menu › Logo and ship design. Ships you charter in keep their owner's paint and carry your funnel.</p>
  <h3>Time</h3><p>Press play or keys 1–4 to run time, space to pause. The game pauses when a decision needs you.</p>
  <h3>Getting ships</h3><p>Buy second-hand ships in Sale &amp; purchase (inspect before you buy), order newbuildings, or charter ships in. Banks lend against ships in Finance.</p>
  <h3>Employment</h3><p>Voyage charters pay freight per tonne or in Worldscale; you pay bunkers, port costs and canals and earn demurrage if laytime is exceeded. Compare offers by time-charter equivalent (TCE). Period charters are a time charter or a bareboat charter (see Charter terms). Pools share earnings with similar ships. Containerships trade on time charter or on your own liner services. Canals and straits limit ship size: a ship too long or wide cannot pass at all (no VLCC fits the Panama Canal), and one too deep must load less or go round (a Kamsarmax carried about 63,000 t instead of 75,000 t through the old Panama locks; the larger locks of 2016 took her full).</p>
  <h3>Running the ships</h3><p>Choose in-house or third-party management, maintenance level, crew policy, flag and class. Each ship's window shows what she costs to run a day and a year, item by item. Poor choices show up as breakdowns, detentions, injuries, claims and a weaker reputation, which oil majors check before fixing your ships. Every five years each ship needs a special survey in dry dock, every two and a half years once she is 15.</p>
  <h3>Ageing and life extension</h3><p>Each ship type has a useful life, 25 years for most and 30 to 35 for gas carriers. Older ships cost more to run, wear faster and earn less, and strict charterers such as oil majors turn many of them down. Past her useful life a ship is worth little more than scrap, and her insurance and repairs cost more still. From eight years before that point you can book a life-extension refit with her next dry dock, in the ship window under Technical management. A survey-plus refit adds three years; a full programme adds five, makes her run like a ship six years younger and includes a class condition assessment that reassures strict charterers for five years. The cost is built up from the work: steel renewal by the tonne, coatings, machinery, cargo systems, electrics and the class survey, and it depends on the yard and the year. A ship can gain at most ten years this way.</p>
  <h3>Financial health</h3><p>The Finance tab rates the company on sixteen measures with traffic lights; hover over or tap a light for the exact figure, how it is worked out and where the thresholds lie. Profit and cash flow measures use the last twelve complete months and are rated after three months of trading; balance sheet measures use today's books, with ships at cost less depreciation. <b>Cash flow</b>: operating cash flow (cash from operations in the cash flow statement) against revenue, free cash flow after buying and selling ships, and debt service cover (EBITDA against interest and repayments due within a year; banks want 1.10–1.25×). <b>Leverage</b>: loan-to-value at market prices, net debt to EBITDA and debt to equity. <b>Fixed asset coverage</b> (Anlagendeckungsgrad) I and II: how much of the fleet is funded by equity, and by equity plus long-term debt; long-lived ships should not rest on money due within a year. <b>Returns</b>: return on equity against the 10% shipping investors expect, and return on capital employed (EBIT on the money tied up in ships) against your cost of capital and cost of debt. <b>Liquidity</b>: cash, quick and current ratios against debt and other payments due within a year. <b>Profitability</b>: EBITDA, EBIT and EBT margins on revenue.</p>
  <h3>Money</h3><p>Watch loan covenants: if ship values fall below the minimum security cover the bank can force a sale. Balloons must be repaid or refinanced at maturity. Hedge freight with FFAs, fuel with bunker swaps and interest with swaps. If cash stays negative for 60 days the company fails.</p>
  <p>Finance › Accounts has a cash flow statement for this month, the last twelve months and since founding. Operations start from net profit, add back depreciation and take out profits on ships sold and investment gains, which bring in no cash by themselves. Investing covers ships bought and sold, newbuilding instalments, retrofits and the funds you buy and sell. Financing covers loans, shares, preferred equity, fees and dividends. Free cash flow is what operations leave after net spending on ships.</p>
  <h3>Repayments</h3><p>Finance, Debt and financing shows every payment due in the next twelve months: interest and repayments each quarter, balloons and bonds at maturity, preferred dividends, newbuilding instalments and ship purchases, and the cash left at each month end with recent earnings. If a payment is coming that the company cannot make, you are warned up to 45 days ahead, again two weeks before and three days before. Funds are sold automatically to pay; what is still missing is a missed payment, with 2 points of default interest until cash is positive again and a mark on your credit record. Once a year a lender may let the next repayment wait until maturity, for a fee of 0.5%.</p>
  <h3>Borrowing</h3><p>Every lender runs its own credit check. It rates your company from A down to CCC on leverage, cash flow cover, liquidity, contracted income, fleet and track record. BBB− and better is investment grade; an A− or A also takes at least 12 ships in two or more markets, low debt, half of the next year on period charter and five years without a breach. A better grade brings lower margins, larger loans and more room in talks; it judges the freight market of your ships by rates, outlook, ships on order and prices; and it forecasts whether the ships' earnings cover the debt service, also in a downturn. Then it declines or decides how much to lend and at what margin. In booms lenders compete; after a crash many shrink their books. A forced sale or a missed payment is remembered for five years. Under Finance › Debt and financing, tick the ships you offer as security, or a loan you want to refinance, and ask for term sheets. Compare the all-in cost: the interest rate plus the upfront fee spread over the life of the loan. Then negotiate. A lender adds up what it earns and what it risks, so you can trade terms: a smaller loan, a smaller balloon, a cash sweep or a dividend limit buys a lower margin; a longer term or lower security cover costs more. Push too hard and it breaks off talks for some months; a strong credit profile, a good history with the lender and rival offers help. The <b>balloon</b> is the part of the loan still owed at maturity. <b>Minimum security cover</b> is the value the ships must keep, as a share of the loan. A <b>cash sweep</b> uses part of what the ships earn after debt service to repay early. <b>Minimum liquidity</b> is money you must always hold in cash, money market or bond funds; three months below it brings default interest. A fixed rate is safe if rates rise, but costs a break fee if you repay early after rates have fallen.</p>
  <h3>Export credit</h3><p>For a newbuilding, the export credit agency of the yard’s country can lend up to 80% of the price over twelve years, with no balloon and a lower margin than a bank. It decides when you sign the contract. It wants a grade of about B or better, a ship that can earn her debt service, and enough cash or value behind all your orders. Weaker owners get a smaller loan or pay a higher fee. Unlike a bank’s, its standards do not tighten after a crash.</p>
  <h3>Stock market and investments</h3><p>Markets › Stock market shows four share indices: the whole world market, blue chips, growth stocks and listed shipowners. They fall when world events strike and usually recover over the years. Spare cash can go into five funds (Finance › Investments): a money market fund that pays the risk-free rate, the base rate loans are priced over; a bond fund that pays that rate plus a bond margin and loses about 4% for each point that rates rise; and blue-chip, world market and growth share funds. Interest and dividends are paid monthly; gains and losses go through profit and loss at market prices. Shares earn more than cash over the long run but can lose a third of their value in a bad year, and the board keeps share funds to a quarter of net asset value. Borrowing against ships costs more than the money market and bond funds pay. If cash runs out, investments are sold at once, safest first.</p><p>You can also buy stakes of up to 29.9% in listed competitors: open one from Markets › Stock market › Shipping shares or from the Ranking. Their shares follow ship values, charter rates and the company’s debt, and many pay dividends. A failed company’s shares are worthless; in a takeover you are paid in cash and often partly in the buyer’s shares. All stakes together may cost at most a quarter of your net asset value, and you can trade no more than 5% of a company in 30 days.</p><h3>Takeovers</h3><p>Open a competitor to buy the whole company. For a listed one you make an offer to all shareholders: it is open for four weeks, you need more than half of the shares, and with 90% the rest are bought out. Boards want a premium over the share price, and never sell for much less than the company owns after debt; another company may bid more. For a private one you negotiate with the owners for 51%, 75% or all of it; families ask the most and some will not sell at all, and too many low offers end the talks for six months. The state groups are not for sale. A listed company can pay partly in its own shares. With more than half of the shares the company is your subsidiary: its manager runs it, you choose how much of its profit it pays out to you and the other shareholders, and you can put money in when it runs short. Or you integrate it: you buy out the other shareholders, and its ships, newbuildings, loans and cash join your company.</p><p>Once the company is listed its shares trade every day at a premium or discount to net asset value. The price swings with the stock market and returns over weeks to what investors pay for shipping companies like yours. It sets the value of your stake, the price of new shares and of buybacks. An IPO needs a receptive market: when shares are more than 25% below their high of the past year the window is shut.</p>
  <h3>Equity and private equity</h3><p>Selling shares brings in cash with no repayments, but your stake shrinks and your wealth counts only your share. Shares sell at a discount or premium to net asset value that moves with the freight market, your reputation and whether the company is listed. A private equity fund buys up to 49% and wants its money back after five or seven years. You set its terms when it invests: a minimum return of 12% a year lets it sell its stake back to the company, and a drag-along right lets it sell the whole company if no exit is arranged; each protection makes it pay more for its shares. At the exit you have 60 days to buy the stake through the company or with your own money from dividends, or to list the company. A listing needs five owned ships and $150m of net asset value and costs $1.5m a year.</p>
  <h3>Customers and brand</h3><p>Every charterer remembers how its jobs with you went. Voyages, contract cargoes, time and bareboat charters and pool reviews all get a mark. Marks fall when a ship arrives late, loses days on the way or off-hire, is detained, damages cargo or is in poor condition; good crews, maintenance, a full operations department and customer care raise them. You also shape the relationship when you answer claims, complaints and requests to cut hire. A customer above 75 after five jobs makes you a preferred owner: it brings cargoes and charters to you directly, with no competitor and less commission, offers to renew charters before they end and invites you to cargo contracts. One below 25 hardly calls any more. Your brand is how well a region knows you and what it hears about you. A strong brand brings more offers and more first-class charterers. See both under Company.</p>
  <h3>Building a network</h3><p>Under Company, Brand and network you can open offices abroad, advertise, sponsor, hire key account managers, widen your panel of brokers, join associations and attend conferences. Under Company, Customers your chartering people can visit a customer. Offices and advertising pay once there are enough ships to fill with the extra offers: for two or three ships visits and a few conferences are enough. Marketing makes a company known but does not hide poor service. Everything appears as Offices abroad and marketing in the profit and loss account.</p>
  <h3>Competitors</h3><p>About 200 companies share the seas with you. They quote for the same cargoes and charters, bid for the same ships, fill the yards, merge and sometimes fail. In weak markets more of them chase each cargo, so charterers pay less; in strong markets more of them bid for ships. A good reputation lets you win at a slightly higher rate. Compare yourself with them in Ranking; container lines there are also your box-ship charterers, so check their financial health before a long charter. Competitors follow the freight market, they do not move it. Their ships sail on the Bridge map, coloured by segment: choose one to see the ship, her cargo and her voyage, or use the buttons on the map to show fewer.</p>
  <h3>Liner services</h3><p>Under Liner services you sail containerships on fixed routes. Plan a line shows, before you spend anything, how much cargo moves between the ports, how full each leg would be and what each ship would earn a day against her charter rate. Most trades are stronger in one direction, and the strong direction pays for the round trip. A weekly departure takes as many ships as the round trip has weeks; one ship more lets all of them sail slower and burn far less fuel. Every extra port brings cargo but costs days. Shippers need about half a year to get used to a new line. They book more with lines that sail every week, arrive on time and are quick, and where your brand is known.</p>
  <p>Space fills with spot cargo at today's freight, which follows the hire of ships, fuel prices, canals and the season. Big clients sign for a year at a fixed freight: that protects you when freight falls and costs you when it rises. Contract cargo is loaded first, and leaving it behind hurts the relationship. Freight above the market suits full ships, freight below it helps to fill empty ones, but shippers of cheap goods leave quickly.</p>
  <p>Feeder lines are small ships that collect and distribute the cargo of small ports at a hub where one of your main lines calls. They often just cover their own costs; the gain is the cargo they add to empty space on the large ships. The planner shows both.</p>
  <h3>Charter terms</h3><p>Period enquiries come as time charters (you crew and run the ship, the charterer pays a daily hire and the voyage costs) or bareboat charters (the charterer takes the bare ship, runs and insures her, and pays a lower hire). Hire can be fixed, index-linked (a percentage of the spot index for the ship type, reset every hire period), index-linked with a floor, or with a floor and a ceiling, or a low base plus a share of the market above it. Clauses: cost indexation lifts the running-cost part of the hire each year; hell and high water makes hire payable whatever happens, with no off-hire; an extension option lets the charterer keep the ship longer at a set hire, which it will do if the market is higher by then. Who asks for what follows the market and the charterer: at the top of the market charterers avoid fixed hire and offer index-linked deals with ceilings; in a slump they want long periods at low fixed hire with options. Operators, traders and miners take index-linked hire; oil majors, utilities and container lines prefer fixed hire. Each offer is shown as the fixed hire with the same worth, so different structures can be compared. A charter far above the market strains the charterer: it may ask for a cut or walk away, unless you hold a hell-and-high-water clause. Index-linked hire carries no such strain but follows the market down.</p>
  <h3>Ship types</h3><p>The Ship types tab describes all 21 ship types you can own: size, holds or tanks, cargo gear, engine and fuel, the canals and straits she fits, her trades and contracts, and her market today. Compare puts them side by side and draws their lengths to scale.</p>
  <h3>Markets</h3><p>Rates move with supply and demand. Demand for ships is tonne-miles, cargo times the distance it travels: when a canal closes or buyers switch to a distant supplier, the same cargo ties up more ships and rates rise. Orders placed in booms deliver into busts. Dry bulk, tanker and LNG rates also follow the seasons: tankers and LNG peak in the northern winter, dry bulk dips in January and February. One-year charters look through the season; short charters and forward prices include it. In history mode rates follow the real cycle until 2025.</p>
  <h3>Regions, cargoes and fuel</h3><p>Under Markets, Regions and routes shows what each loading region and main route pays against the world average. Cargoes offered to you are priced this way, so it can pay to send a ship to a region where rates are high. Cargo prices shows what cargoes are worth, with forward prices, option prices, supply, demand and stocks; Bunker fuel does the same for your fuel. Tonne-miles shows how much each segment carries, how far, which trades matter most and what a canal closing or reopening would do to rates. Cargoes and options cannot be traded; fuel can be fixed with bunker swaps in Finance, under Hedging. On the Bridge map you can show the ships of one region or route.</p>
  <h3>World events</h3><p>World events strike at random: wars and sanctions, canal closures, financial crises, strikes, pandemics, fraud, disasters and new regulation. In history mode they begin in 2026. Each changes demand, costs, finance, ports or routes for a while, and some ask for your decision. See them under Markets, World events, or browse and start them in the Scenario library.</p></div>`);
U.gameOver = () => {
  const g = G();
  const sold = g.over.sold;
  U.open(`<div class="mh"><div><h2>${sold ? 'The company has been sold' : 'The company has failed'}</h2><p>${esc(g.over.reason)}</p></div></div><dl class="facts wide"><div><dt>Founded</dt><dd>${F.date(g.co.founded)}</dd></div><div><dt>${sold ? 'Sold' : 'Failed'}</dt><dd>${F.date(g.day)}</dd></div>${sold ? `<div><dt>Sale price</dt><dd>${F.m(g.over.price)}</dd></div><div><dt>Your proceeds</dt><dd>${F.m(g.over.mine)}</dd></div>` : ''}<div><dt>Peak NAV</dt><dd>${F.m(Math.max(...g.navHist.map(r => r.nav)))}</dd></div><div><dt>Your wealth</dt><dd>${F.m(Math.max(0, E.wealth(g)))}</dd></div></dl><div class="row"><button data-a="newgo">Start a new company</button></div>`);
};
})();
