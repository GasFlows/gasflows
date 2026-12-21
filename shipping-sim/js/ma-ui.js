// Interface for takeovers: the sections on a competitor's page for an offer to shareholders, talks with private owners,
// and running or integrating a subsidiary.
(function () {
const SG = window.SG, E = SG.E, R = SG.Rivals, SK = SG.SK, MA = SG.MA, esc = SG.CH.esc, U = SG.U, F = U.F, A = U.A, C = U.C;
const G = () => U.G(), $ = s => document.querySelector(s);
const pc = f => (f * 100).toFixed(f < 0.001 ? 2 : 1) + '%';
const fm = v => (v < 0 ? '−' : '') + F.m(Math.abs(v)), tone = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
const cap = s => s.replace(/^./, c => c.toUpperCase());
const num = id => +(($('#' + id) || {}).value || 0);
const PAY = [[1, 'All in cash'], [0.75, 'Three quarters cash, the rest in your shares'], [0.5, 'Half cash, half in your shares']];
const paySel = g => MA.sharesOk(g) ? `<label>Payment ${U.sel('macash', PAY.map(([v, l]) => [String(v), l]), '1', 'data-c="maq"')}</label>` : '';
const cashPart = () => $('#macash') ? +$('#macash').value : 1;
U.maReply = U.maReply || {};

// ---------- the section on a competitor's page ----------
U.maBox = (g, id) => {
  const co = R.co(g, id); if (!co) return '';
  if (SK.ctl(g, id)) return subBox(g, id, co);
  if (g.ma && g.ma.bid && g.ma.bid.id === id) return bidBox(g, id);
  const why = MA.why(g, id), title = '<h3>Take over the company</h3>';
  if (why) return `<section class="ms">${title}<p class="mute">${esc(why)}</p></section>`;
  return SK.isListed(g, id) ? offerBox(g, id) : talkBox(g, id, false);
};
// an offer to all shareholders of a listed company
const offerBox = (g, id) => {
  const k = SK.get(g), px = SK.price(g, id), ask = MA.ask(g, id) / k.sh[id];
  return `<section class="ms"><h3>Take over the company</h3><dl class="facts wide"><div><dt>Share price</dt><dd>$${px.toFixed(2)}</dd></div><div><dt>The board recommends offers from</dt><dd>about $${ask.toFixed(2)}</dd></div><div><dt>Net asset value per share</dt><dd>$${(Math.max(0, SK.nav(g, id)) / k.sh[id]).toFixed(2)}</dd></div><div><dt>Your stake</dt><dd>${pc(SK.frac(g, id))}</dd></div></dl>
  <div class="row wrap"><label>Offer per share, $ <input type="number" id="mapx" class="sm" min="0" step="0.01" value="${ask.toFixed(2)}" data-i="maq" data-id="${id}"></label>${paySel(g)}</div>
  <p class="small" id="maq">${offerLine(g, id, ask, 1)}</p><div class="row"><button data-a="mabid" data-id="${id}">Make the offer</button></div>
  <p class="mute small">Shareholders have ${MA.WEEKS} weeks to accept. You need more than half of the shares; with 90% the rest are bought out at the same price. The cash is set aside until then, and advisers and banks charge about 1% of the offer. Another company may bid more. If the offer fails, you can try again after a year.</p></section>`;
};
const offerLine = (g, id, px, part) => {
  const err = MA.check(g, id, px, part), k = SK.get(g), h = SK.hold(g, id), rest = k.sh[id] - (h ? h.n : 0), e = MA.expect(g, id, px);
  const head = `${Math.round((px / SK.price(g, id) - 1) * 100)}% above the share price. The shares you do not own cost ${F.m(rest * px)}${part < 1 ? `, ${F.m(rest * px * (1 - part))} of it in new shares of ${esc(g.name)}` : ''}. Your advisers expect about ${Math.round(e.a * 100)}% of them to be tendered, which would give you ${pc(e.own)}.`;
  return err ? `${head} <span class="neg">${esc(err)}</span>` : head;
};
// your offer while it is open
const bidBox = (g, id) => {
  const b = g.ma.bid, e = MA.expect(g, id, b.px);
  return `<section class="ms"><h3>Your offer</h3><dl class="facts wide"><div><dt>Offer per share</dt><dd>$${b.px.toFixed(2)}</dd></div><div><dt>Share price</dt><dd>$${SK.price(g, id).toFixed(2)}</dd></div><div><dt>Open until</dt><dd>${F.date(b.end)}</dd></div><div><dt>Cash set aside</dt><dd>${F.m(b.esc)}</dd></div></dl>
  <p>${b.riv ? `<b class="neg">${esc(R.name(g, b.riv.id) || 'A competitor')} offers $${b.riv.px.toFixed(2)} a share.</b> Raise your offer above it, or shareholders take theirs and it buys your shares too.` : `Your advisers expect about ${Math.round(e.a * 100)}% of the shares to be tendered, which would give you ${pc(e.own)}.`}</p>
  <div class="row wrap"><label>New offer per share, $ <input type="number" id="mapx" class="sm" min="0" step="0.01" value="${((b.riv ? b.riv.px : b.px) * 1.03).toFixed(2)}"></label><button data-a="maraise">Raise the offer</button><button class="ghost" data-a="mawd" data-id="${id}">Withdraw</button></div></section>`;
};
// talks with the owners of a private company, or with the other shareholders of a subsidiary
const talkBox = (g, id, rest) => {
  const f0 = SK.frac(g, id), opts = [[0.51, '51%'], [0.75, '75%'], [1, 'All of it']].filter(([v]) => v > f0 + 0.004), to = rest ? 1 : opts[0][0], n = MA.negOf(g, id), who = MA.KIND[MA.kind(g, id)];
  const ask = (n ? n.ask : MA.ask(g, id)) * (to - f0) * (to < 0.99 && !rest ? 1.05 : 1), nav = SK.nav(g, id);
  return `<section class="ms"><h3>${rest ? 'Buy the remaining shares' : 'Buy the company'}</h3><p>${rest ? `The other shareholders own ${pc(1 - f0)}.` : `Owned by ${esc(who)}. It is worth ${F.m(Math.max(0, nav))} after debt at today's ship prices.`} ${n ? `They ask about <b>${F.m(ask)}</b> for ${pc(to - f0)}.` : ''}</p>
  <div class="row wrap">${rest ? '' : `<label>Stake ${U.sel('mato', opts.map(([v, l]) => [String(v), l]), String(to), 'data-c="maq"')}</label>`}<label>Offer, $m <input type="number" id="maamt" class="sm" min="0" step="0.5" value="${(Math.round(ask / 1e5) / 10).toFixed(1)}" data-i="maq" data-id="${id}"></label>${paySel(g)}</div>
  <p class="small" id="maq">${talkLine(g, id, to, ask)}</p><div class="row"><button data-a="matalk" data-id="${id}" data-rest="${rest ? 1 : ''}">Make the offer</button></div>${U.maReply[id] ? `<p><b>${esc(U.maReply[id])}</b></p>` : ''}
  <p class="mute small">${rest ? 'They answer at once.' : `${cap(who)} answer at once. They will not sell for much less than the company owns, and want a premium on top. A 51% stake costs a little more for each share, as they stay on as partners.`} Each low offer tries their patience; if they break off, they will not talk again for six months. Advisers and lawyers charge about 1% of the price.</p></section>`;
};
const talkLine = (g, id, to, amt) => { const q = to - SK.frac(g, id), nav = Math.max(1, SK.nav(g, id)) * q; return amt > 0 && q > 0 ? `That is ${Math.round(amt / nav * 100)}% of what ${pc(q)} of the company owns after debt.` : ''; };
// a company the player controls
const subBox = (g, id, co) => {
  const h = SK.hold(g, id), f = SK.frac(g, id), v = SK.val(g, id), s = MA.sub(g, id), a = R.sum(g, co), need = MA.needs(g, id), p = MA.plan(g, id), listed = SK.isListed(g, id), name = R.name(g, id);
  let x = `<section class="ms"><h3>Your subsidiary</h3><dl class="facts wide"><div><dt>Your stake</dt><dd>${pc(f)}</dd></div><div><dt>Its value</dt><dd>${F.m(v)}</dd></div><div><dt>You paid</dt><dd>${F.m(h.c)}</dd></div><div><dt>Its profit, 12 months</dt><dd class="${tone(a.net)}">${fm(a.net * 1e6)}</dd></div><div><dt>Your share of it</dt><dd class="${tone(a.net)}">${fm(a.net * 1e6 * f)}</dd></div><div><dt>Dividends received</dt><dd>${F.m(h.dv)}</dd></div></dl>
  <label>Profits paid out ${U.sel('mapay', [['1', 'All of them'], ['0.5', 'Half'], ['0', 'None: the manager reinvests them']], String(s.pay), `data-c="mapay" data-id="${id}"`)}</label>
  <p class="mute small">Its own manager runs the fleet, charters and loans. Profits paid out reach you each quarter as dividends, in line with your stake; the manager keeps enough cash first. Reinvested profits stay in the company and raise the value of your stake.</p>`;
  if (need) x += `<p><b>It is short of cash and needs about ${F.m(need)}.</b> If you do not put it in, it raises money from other investors and your stake shrinks.</p><div class="row wrap"><label>Put in, $m <input type="number" id="mainj" class="sm" min="0" step="0.5" value="${(Math.ceil(need / 1e5) / 10).toFixed(1)}"></label><button data-a="mainj" data-id="${id}">Put money in</button></div>`;
  x += `</section>`;
  if (f < 0.999 && !MA.why(g, id)) x += talkBox(g, id, true);
  x += `<section class="ms"><h3>Integrate into ${esc(g.name)}</h3><p>${p.ships} ships${p.ob ? ` and ${p.ob} newbuildings` : ''} join your fleet and your departments run them. Its loans and cash become yours.${p.cin ? ` Its ${p.cin} chartered-in ships go back to their owners.` : ''}${p.liner ? ' Its liner services close and the ships are chartered out instead.' : ''}</p>
  <dl class="facts wide"><div><dt>Ships at market value</dt><dd>${F.m(p.fv)}</dd></div><div><dt>Newbuilding instalments paid</dt><dd>${F.m(p.nb)}</dd></div><div><dt>Cash</dt><dd>${fm(p.cash)}</dd></div><div><dt>Loans</dt><dd>${F.m(p.debt)}</dd></div>${p.buy ? `<div><dt>Buying out the other shareholders</dt><dd>${F.m(p.buy)}</dd></div>` : ''}<div><dt>Integration costs</dt><dd>${F.m(p.cost)}</dd></div></dl>
  <div class="row wrap">${p.buy ? paySel(g) : ''}<button data-a="maint" data-id="${id}">Integrate now</button></div><p class="mute small">${p.buy ? 'The other shareholders get a tenth above the share price, or what you paid for your shares if that was more. ' : ''}Your company needs more staff for the extra ships: check the departments under Company. The loans keep their lenders, run four more years and are secured on the ships.</p></section>`;
  if (!listed) x += `<section class="ms"><h3>Sell your stake</h3><p>Another investor would pay about ${F.m(v * 0.92)}.</p><div class="row"><button class="ghost" data-a="masell" data-id="${id}">Sell the stake</button></div></section>`;
  return x;
};

// ---------- actions ----------
const reopen = id => { const y = $('#mbox').scrollTop; U.render(true); A.co({ id }); $('#mbox').scrollTop = y; };
C.maq = () => U.I.maq();
U.I.maq = () => {
  const g = G(), el = $('#mapx') || $('#maamt'), id = el && el.dataset.id; if (!id || !$('#maq')) return;
  if ($('#mapx')) $('#maq').innerHTML = offerLine(g, id, num('mapx'), cashPart());
  else { const to = $('#mato') ? +$('#mato').value : 1; $('#maq').innerHTML = talkLine(g, id, to, num('maamt') * 1e6); }
};
A.mabid = d => { const g = G(), err = MA.offer(g, d.id, num('mapx'), cashPart()); if (err) return U.toast('Not possible', err); U.toast('Offer made', `Shareholders have ${MA.WEEKS} weeks to accept.`); reopen(d.id); };
A.maraise = () => { const g = G(), id = g.ma.bid.id, err = MA.raise(g, num('mapx')); if (err) return U.toast('Not possible', err); U.toast('Offer raised', `$${g.ma.bid.px.toFixed(2)} a share.`); reopen(id); };
A.mawd = d => { MA.withdraw(G()); U.toast('Offer withdrawn', 'The cash returns to the company.'); reopen(d.id); };
A.matalk = d => {
  const g = G(), to = d.rest ? 1 : $('#mato') ? +$('#mato').value : 1, r = MA.talk(g, d.id, to, num('maamt') * 1e6, cashPart());
  if (r.err) return U.toast('Not possible', r.err);
  U.maReply[d.id] = r.ok ? '' : r.text; U.toast(r.ok ? 'Deal agreed' : r.off ? 'Talks broken off' : 'Offer turned down', r.text); reopen(d.id);
};
A.mainj = d => { const g = G(), err = MA.inject(g, d.id, num('mainj') * 1e6); if (err) return U.toast('Not possible', err); U.toast('Money put in', `${R.name(g, d.id)} has more cash.`); reopen(d.id); };
C.mapay = el => { const s = MA.sub(G(), el.dataset.id); if (s) s.pay = +el.value; };
A.maint = d => { const g = G(), name = R.name(g, d.id), err = MA.integrate(g, d.id, cashPart()); if (err) return U.toast('Not possible', err); U.toast('Integrated', `${name}'s ships have joined your fleet.`); U.close(); U.go('fleet'); };
A.masell = d => { const g = G(), err = MA.sell(g, d.id); if (err) return U.toast('Not possible', err); U.toast('Stake sold', 'The money is in company cash.'); reopen(d.id); };
})();
