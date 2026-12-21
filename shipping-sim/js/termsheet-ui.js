// Finance > Debt and financing: asking lenders for term sheets, comparing them and negotiating the terms.
(function () {
const SG = window.SG, E = SG.E, TS = SG.TS, esc = SG.CH.esc, U = SG.U, F = U.F, sel = U.sel, A = U.A;
const $ = s => document.querySelector(s), G = () => U.G();
const own = g => g.ships.filter(s => s.own !== 'tcin' && s.st !== 'sold' && s.st !== 'scrapping');
const pct = (v, d = 2) => (v * 100).toFixed(d) + '%';
const bal = t => t.balloon > 0.005 ? F.p(t.balloon) : 'none';
const rateTxt = (g, t) => t.fix ? `${(E.swapRate(g, t.termY) + t.margin).toFixed(2)}% fixed` : `${TS.base(g)} + ${t.margin.toFixed(2)}%`;

// clauses of a running loan, for the debt table
U.loanClauses = l => {
  const x = []; if (l.coupon != null && l.kind !== 'bond' && l.kind !== 'note') x.push('fixed rate');
  if (l.sweep) x.push(`${F.p(l.sweep)} cash sweep${l.swept ? ` (${F.m(l.swept)} repaid so far)` : ''}`);
  if (l.liq && l.ships.length) x.push(`minimum liquidity ${F.m(l.liq * l.ships.length)}`); if (l.div) x.push('dividend limit');
  if (l.ppf && G().day < l.ppfTill) x.push(`prepayment fee ${pct(l.ppf, 1)} until ${F.date(l.ppfTill)}`);
  if (l.bal > 0 && l.amortQ) x.push(`${F.m(Math.min(l.bal, l.amortQ))} a quarter`);
  if (l.dflt) x.push(`default interest +${l.dflt} points`);
  return x.length ? `<br><span class="mute small">${esc(x.join(' · '))}</span>` : '';
};

// the credit profile: what every lender sees before it looks at a deal, and the markets of the ships owned
const light = s => s >= 60 ? 'g' : s >= 38 ? 'a' : 'r', lampW = { g: 'good', a: 'fair', r: 'weak' };
const lamp = s => `<span class="tl sm ${light(s)}" role="img" aria-label="${lampW[light(s)]}"><i></i><i></i><i></i></span>`;
U.creditPanel = g => {
  const CR = SG.CR, c = CR.company(g), cr = CR.credit(g), ids = [...new Set(own(g).map(s => s.cls))], n = id => own(g).filter(s => s.cls === id).length;
  const mk = ids.sort((a, b) => n(b) - n(a)).slice(0, 4).map(id => CR.market(g, id)), low = c.F.slice().sort((a, b) => (a.score - b.score) + (b.weight - a.weight) * 0.8)[0];
  const row = (s, a, b, v) => `<div class="crow">${lamp(s)}<span>${esc(a)}<small>${esc(b)}</small></span><b>${v}</b></div>`;
  return `<div class="panel"><div class="row between wrap"><h3>How lenders see you</h3><span class="mute small">Assessed again whenever you ask for terms</span></div>
  <div class="crhead"><b class="crg">${esc(c.grade)}</b><div><b>${Math.round(c.score)} of 100</b><span class="mute small">${c.breach ? `Banks and leasing houses do not lend now: ${esc(c.breach)}.` : c.score >= 85 && c.missA.length ? `Investment grade. For an A grade you still need: ${esc(c.missA.join(', '))}.` : c.score >= SG.CR.A_MIN ? 'Among the best grades a shipowner can get.' : `What helps most now: ${esc(low.tip)}.`}</span></div></div>
  <div class="crgrid"><div><h4>Your credit profile</h4>${c.F.map(f => row(f.score, `${f.name} (${f.weight}%)`, f.fig, Math.round(f.score))).join('')}</div>
  <div><h4>The market</h4>${row(cr.a * 100, cr.word, `usual margin ${cr.margin.toFixed(2)} points, loans up to about ${F.p(cr.ltv)} of value`, Math.round(cr.a * 100))}
  ${mk.map(m => row(m.score * 1.05, `${SG.CLASS[m.id].name}: ${m.word}`, `charter rates ${F.p(m.now)} of the long-run rate, ${m.trend >= 0 ? '+' : '−'}${F.p(Math.abs(m.trend))} in six months; ${F.p(m.ob)} of the fleet on order; ship prices ${F.p(Math.abs(m.val - 1))} ${m.val >= 1 ? 'above' : 'below'} the long-run level`, Math.round(m.score))).join('')}</div></div></div>`;
};

U.financeAsk = g => {
  const T = TS.open(g), ships = own(g), free = ships.filter(s => !g.loans.some(l => l.ships.includes(s.id)));
  const tied = g.loans.filter(l => l.ships.length && l.ships.every(id => ships.some(s => s.id === id)));
  const on = U.coll || (T ? T.ships : []), chk = (ids, label, sub) => `<label class="chk"><input type="checkbox" class="coll" value="${ids.join(',')}" ${ids.every(id => on.includes(id)) ? 'checked' : ''}> <span>${esc(label)} <small>${esc(sub)}</small></span></label>`;
  const val = ids => ids.reduce((a, id) => a + E.value(g, E.ship(g, id)), 0);
  let h = U.creditPanel(g) + `<div class="panel"><h3>Ship finance</h3><p class="mute small">Choose the ships you offer as security and ask the market for term sheets. Banks lend cheapest; leasing houses lend more against older ships and for longer; private credit funds are flexible but expensive. Each lender rates your company, the market and the ships' forecast earnings before it decides, and every term can be negotiated. Newbuildings can also take an export credit agency loan at delivery (Newbuilding tab).</p>`;
  if (!ships.length) return h + '<p class="mute">You own no ships to borrow against.</p></div>';
  h += `<div class="checks">${free.map(s => chk([s.id], s.name, F.m(val([s.id])))).join('')}${tied.map(l => chk(l.ships, `Refinance ${l.lender}`, `${l.ships.map(id => E.ship(g, id).name).join(', ')}: worth ${F.m(val(l.ships))}, owes ${F.m(l.bal)}`)).join('')}</div>
    <div class="row wrap"><button data-a="tsask">Ask for term sheets</button></div>${U.tsErr ? `<p class="neg small">${esc(U.tsErr)}</p>` : ''}`;
  if (T) {
    const live = T.offers.filter(o => !o.dead), pay = TS.payoff(g, T.ships);
    h += `<h3>Term sheets for ${esc(T.ships.map(id => E.ship(g, id).name).join(', '))}</h3><p class="mute small">Indicative until signed; valid to ${F.date(T.exp)}.${pay ? ` Repaying the present debt takes ${F.m(pay)}.` : ''}</p>`;
    h += live.length ? `<div class="tablewrap"><table class="stack tsoff"><thead><tr><th>Lender</th><th>Amount</th><th>Interest</th><th>Term</th><th>Balloon</th><th>All-in cost</th><th></th></tr></thead><tbody>${live.map(o => { const t = o.cterms || o.ask, f = TS.fig(g, o, t, T.ships);
      return `<tr><td data-l="Lender"><b>${esc(o.lender)}</b><br><span class="mute small">${esc(TS.KIND[o.kind])}${o.cterms ? ', after talks' : ''}</span></td><td data-l="Amount">${F.m(t.amt)}<br><span class="mute small">${F.p(f.ltv)} of value</span></td><td data-l="Interest">${rateTxt(g, t)}</td><td data-l="Term">${t.termY} years</td><td data-l="Balloon">${bal(t)}</td><td data-l="All-in cost">${f.allin.toFixed(2)}%</td><td><button data-a="tsneg" data-id="${o.id}">Negotiate</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="mute">No lender is prepared to quote on these ships now.</p>';
    if (T.no.length) h += `<details class="small"><summary>Why others did not quote</summary>${T.no.map(x => `<p class="mute">${esc(x)}</p>`).join('')}</details>`;
  }
  return h + '</div>';
};
A.tsask = () => {
  U.coll = [...document.querySelectorAll('.coll:checked')].flatMap(x => x.value.split(',').map(Number));
  const q = TS.request(G(), U.coll); U.tsErr = q.err || null; U.render(true);
};

// ---------- negotiation dialog ----------
let N = null; // { o, t, log, done }
const num = (id, label, v, step, hint) => `<label>${esc(label)} <input type="number" id="ts-${id}" data-i="ts" step="${step}" value="${v}" inputmode="decimal" ${N.done ? 'disabled' : ''}><small class="mute">${esc(hint || '')}</small></label>`;
const pick = (id, label, opts, v, hint) => `<label>${esc(label)} ${sel('ts-' + id, opts, v, 'data-i="ts"' + (N.done ? ' disabled' : ''))}<small class="mute">${esc(hint || '')}</small></label>`;
const n2 = v => +v.toFixed(2);
const html = () => {
  const g = G(), { o, t } = N, L = TS.lender(o.lender) || {}, a = o.ask, f0 = TS.fig(g, o, a, N.ships), row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`, lease = o.kind === 'lease';
  return `<div class="mh"><div><h2>${lease ? 'Sale and leaseback' : 'Loan'} negotiation</h2><p class="mute">${esc(o.lender)}, ${esc(TS.KIND[o.kind].toLowerCase())} on ${esc(N.names)} (worth ${F.m(o.val)})</p></div><button class="ghost close" data-a="close" aria-label="Close">×</button></div>
  <div class="negg"><div><p class="small">${esc(L.x || '')}</p>
    <h3>Their term sheet</h3><dl class="facts wide">${row('Amount', `${F.m(a.amt)} (${F.p(f0.ltv)} of value)`)}${row('Interest', rateTxt(g, a))}${row('Upfront fee', pct(a.fee))}${row('Term', a.termY + ' years')}${row(lease ? 'Buy-back price at the end' : 'Balloon', bal(a))}${row('Minimum security cover', F.p(a.vmc))}${row('Minimum liquidity', a.liq ? '$' + a.liq / 1e6 + 'm a ship' : 'none')}${row('Prepayment fee', a.ppf ? pct(a.ppf, 1) : 'none')}${row('Dividend limit', a.div ? 'yes' : 'no')}${row('All-in cost', f0.allin.toFixed(2) + '% a year')}</dl>
    <h3>Their credit decision</h3><ul class="cpterms cd">${(o.view || []).map(v => `<li class="${v[0]}"><b>${esc(v[1])}</b> <span class="mute small">${esc(v[2])}</span></li>`).join('')}</ul>
    <h3>Where they can move</h3><ul class="cpterms">
      <li class="pos"><b>Amount</b> <span class="mute small">up to ${F.m(o.val * o.max.ltv)}, ${F.p(o.max.ltv)} of the ships' value. A smaller loan is safer for them and cheaper for you.</span></li>
      <li class="pos"><b>Term</b> <span class="mute small">2 to ${o.tmax} years. A longer term costs margin.</span></li>
      <li class="pos"><b>${lease ? 'Buy-back price' : 'Balloon'}</b> <span class="mute small">the part left to repay at the end, up to ${F.p(TS.balMax(o, t.termY))} over ${t.termY} years. A bigger one lowers the instalments but must be refinanced or paid in one go.</span></li>
      <li class="pos"><b>Security cover</b> <span class="mute small">not below ${F.p(o.max.vmc)}. The lower it is, the further ship values can fall before you must repay early.</span></li>
      <li class="pos"><b>Give and take</b> <span class="mute small">a cash sweep, more liquidity, a dividend limit, a prepayment fee or a higher upfront fee all buy a lower margin.</span></li>
      ${o.ch > 0.05 ? `<li class="pos"><b>Charter income</b> <span class="mute small">${F.p(o.ch)} of the security is on charter for a year or more: the margin is already lower for it.</span></li>` : ''}</ul></div>
  <div><h3>Your proposal</h3><div class="tsgrid">
    ${num('amt', 'Amount ($m)', n2(t.amt / 1e6), 0.5, `${F.p(t.amt / o.val)} of value`)}
    ${pick('fix', 'Interest', [['0', 'Floating'], ['1', 'Fixed']], t.fix ? '1' : '0', `${TS.base(g)} ${g.mk.cur.libor.toFixed(2)}% today, or fixed at the swap rate`)}
    ${num('margin', 'Margin (% a year)', n2(t.margin), 0.05)}
    ${num('fee', 'Upfront fee (%)', n2(t.fee * 100), 0.25)}
    ${num('term', 'Term (years)', t.termY, 1)}
    ${num('ball', lease ? 'Buy-back price at the end (%)' : 'Balloon at the end (%)', Math.round(t.balloon * 100), 5)}
    ${num('vmc', 'Minimum security cover (%)', Math.round(t.vmc * 100), 5)}
    ${num('ppf', `Prepayment fee (%)`, n2(t.ppf * 100), 0.5, lease ? 'for the whole term' : `in the first ${TS.PPF_Y} years`)}
    ${pick('sweep', 'Cash sweep', [['0', 'None'], ['0.25', '25% of spare earnings'], ['0.5', '50% of spare earnings']], String(t.sweep), 'repays the loan early')}
    ${pick('liq', 'Minimum liquidity a ship', [['0', 'None'], ['250000', '$0.25m'], ['500000', '$0.5m'], ['1000000', '$1m']], String(t.liq))}</div>
    <label class="chk"><input type="checkbox" id="ts-div" data-i="ts" ${t.div ? 'checked' : ''} ${N.done ? 'disabled' : ''}> <span>Dividends and buybacks limited to half of profit</span></label>
    <div id="tsest"></div>
    <div class="row wrap"><button data-a="tssend" ${N.done ? 'disabled' : ''}>Propose these terms</button>${N.done ? '' : `<button class="ghost" data-a="tsacc">Sign ${o.cterms ? 'their counter' : 'their term sheet'}</button>`}</div>
    <div class="log" aria-live="polite">${N.log.map(l => `<p class="${l[0]}">${esc(l[1])}</p>`).join('')}</div></div></div>`;
};
const read = () => {
  const t = N.t, v = id => { const e = $('#ts-' + id); return e && e.value !== '' ? +e.value : NaN; };
  t.amt = Math.round(v('amt') * 1e5) * 10; t.fix = $('#ts-fix').value === '1'; t.margin = v('margin'); t.fee = Math.round(v('fee') * 100) / 1e4; t.termY = v('term'); t.balloon = v('ball') / 100;
  t.vmc = v('vmc') / 100; t.ppf = v('ppf') / 100; t.sweep = +$('#ts-sweep').value; t.liq = +$('#ts-liq').value; t.div = $('#ts-div').checked;
};
const est = () => {
  const g = G(), el = $('#tsest'), { o, t } = N; if (!el) return;
  if (N.done) { el.innerHTML = N.est || ''; return; }
  const why = TS.check(o, t), b = $('[data-a=tssend]'); if (b) b.disabled = !!why;
  if (why) { el.innerHTML = `<p class="neg small">${esc(why)}</p>`; return; }
  const f = TS.fig(g, o, t, N.ships), a = TS.fig(g, o, o.ask, N.ships), R = SG.CR.ratios(o.d, t), row = (l, v, c = '', k = '') => `<tr class="${k}"><td>${esc(l)}</td><td class="${c}">${v}</td></tr>`;
  const d = f.allin - a.allin;
  el.innerHTML = `<table class="mini est"><tbody>${row(`Interest today: ${t.fix ? 'swap rate' : TS.base(g)} ${f.base.toFixed(2)}% + margin`, f.rate.toFixed(2) + '%')}
    ${row('All-in cost with the upfront fee', `${f.allin.toFixed(2)}%${Math.abs(d) < 0.005 ? '' : ` <small class="${d < 0 ? 'pos' : 'neg'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}</small>`}`)}
    ${row('Each quarter: instalment', F.m(f.inst))}${row('First year: interest and instalments', F.m(f.serv))}${row('A ship must earn for this, on top of running costs', F.d(f.day) + '/day')}
    ${row(o.kind === 'lease' ? `Buy-back after ${t.termY} years` : `Balloon after ${t.termY} years`, F.m(f.ball))}
    ${row('Ship values can fall before the cover is breached', F.p(Math.max(0, f.fall)), f.fall < 0.1 ? 'neg' : '')}
    ${row('Forecast earnings cover the debt service', `${R.base.toFixed(2)}× <small>${R.str.toFixed(2)}× in a downturn</small>`)}
    ${f.liq ? row('Cash and liquid funds you must always hold', F.m(f.liq)) : ''}
    ${row('Upfront fee', '−' + F.m(f.fee))}${f.pay ? row('Repays the present debt, with interest and fees', '−' + F.m(f.pay)) : ''}${row('Cash to you', F.m(f.net), f.net < 0 ? 'neg' : 'pos', 'tot')}</tbody></table>`;
};
const draw = () => { $('#mbox').innerHTML = html(); est(); const p = $('#mbox .log p:last-child'); if (p) p.scrollIntoView({ block: 'nearest' }); };
A.tsneg = d => {
  const T = TS.open(G()), o = T && T.offers.find(x => x.id === +d.id); if (!o || o.dead) { U.toast('Offer gone', 'This term sheet has lapsed.'); return U.render(true); }
  U.setSpeed(0);
  const news = TS.refresh(G(), o); if (o.dead) { U.toast('Term sheet withdrawn', news); return U.render(true); }
  N = { o, ships: T.ships.slice(), names: T.ships.map(id => E.ship(G(), id).name).join(', '), t: Object.assign({}, o.cterms || o.ask), log: news ? [['', news]] : [], done: false };
  U.neg = null; U.open(html(), null); $('#mbox').scrollTop = 0; est();
};
U.I.ts = el => { if (!N || N.done) return; read(); if (el.id === 'ts-term' && el.value) { const L = $('#ts-ball'), m = TS.balMax(N.o, N.t.termY); if (L && N.t.balloon > m) { L.value = Math.round(m * 100); read(); } } est(); };
const sign = t => {
  const o = N.o, was = $('#tsest') ? $('#tsest').innerHTML : '', txt = TS.describe(G(), t), err = TS.sign(G(), o, t);
  if (err) { N.log.push(['neg', err]); return; }
  N.done = true; N.t = Object.assign({}, t); N.est = was; U.coll = null; U.dirty = true;
  N.log.push(['pos', `Signed with ${o.lender}: ${txt}. The loan is drawn.`]);
};
A.tssend = () => {
  if (!N || N.done) return; read(); const o = N.o, R = TS.negotiate(G(), o, N.t);
  if (R.res === 'accept') sign(N.t);
  else if (R.res === 'counter') { N.log.push(['', `${o.lender} counters: ${TS.describe(G(), R.t)}.${R.why ? ' ' + R.why : ''}${R.hint ? ` At your margin it would want ${R.hint}.` : ''}`]); N.t = Object.assign({}, R.t); }
  else { if (R.res === 'reject') { N.done = true; N.est = ''; } N.log.push(['neg', R.msg]); }
  U.dirty = true; draw();
};
A.tsacc = () => { if (!N || N.done) return; N.t = Object.assign({}, N.o.cterms || N.o.ask); draw(); sign(N.t); draw(); };
})();
