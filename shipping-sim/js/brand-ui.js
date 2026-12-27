// Interface for customers and brand: the two sub-tabs under Company, the line above the charter offers, the marks beside
// charterers' names and the invitations to contracts of affreightment.
(function () {
const SG = window.SG, E = SG.E, BR = SG.BR, CP = SG.CP, esc = SG.CH.esc, U = SG.U, F = U.F, A = U.A, C = U.C, segDot = U.segDot;
const G = () => U.G(), $ = s => document.querySelector(s);
const tone = v => v >= 70 ? 'var(--good)' : v >= 50 ? 'var(--ser)' : v >= 30 ? 'var(--warn)' : 'var(--bad)';
const bar = (v, c) => `<span class="bar"><i style="width:${Math.max(2, Math.min(100, v))}%;background:${c || tone(v)}"></i></span>`;
const pts = v => (v > 0 ? '+' : '−') + Math.abs(Math.round(v));
const segsOf = g => [...new Set(g.ships.concat(g.nbs).map(s => SG.CLASS[s.cls].seg))];
const cap = s => s.replace(/^./, c => c.toUpperCase());
const signed = (v, t) => `<span class="${v >= 0 ? 'pos' : 'neg'}">${pts(v)}</span> ${esc(t)}`;
const mk = v => v >= 1e6 ? F.m(v) : F.k(v), per = v => `${mk(v)} a year`;

// ---------- on the charter screens ----------
// a mark beside a charterer's name: direct business, preferred owner, or an unhappy customer
U.custTag = (g, o) => {
  const c = BR.cust(g, o.ch); let t = '';
  if (o.direct) t += ` <span class="tag pos" title="${o.direct === 'met' ? 'Your people met this customer: it comes to you directly.' : 'You are its preferred owner: it comes to you directly.'} No competitor quotes and no broker takes a commission.">Direct</span>`;
  if (c && c.n) t += `<br><span class="small ${c.v >= 70 ? 'pos' : c.v < 50 ? 'neg' : 'mute'}">${BR.WORD(c.v)} relationship</span>`;
  return t;
};
U.brandLine = g => {
  const cl = E.myClasses(g), s = BR.sat(g), b = BR.total(g); if (!cl.length) return '';
  return `<div class="panel tight brline"><div class="row wrap between"><span>Customer satisfaction <b>${Math.round(s)}</b> · Brand <b>${Math.round(b)}</b> <span class="mute small">· offers against an average owner: ${cl.slice(0, 4).map(id => { const x = Math.round((BR.vol(g, id) - 1) * 100); return `${esc(F.cls(id))} ${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x)}%`; }).join(', ')}</span></span><button class="ghost" data-a="go" data-t="company" data-s="cust">Improve</button></div></div>`;
};
U.coaInv = g => {
  const inv = BR.get(g).inv; if (!inv.length) return '';
  return `<div class="panel"><h3>Invitations</h3><p class="mute small">These customers want you as their carrier and ask nobody else. No broker takes a commission.</p>${inv.map(({ q, exp }) => { const now = E.mkRateNow(g, q); return `<div class="quote"><b>${segDot(SG.CLASS[q.cls].seg)}${esc(q.ch)}: ${q.n} cargoes of ${F.n(q.qty)} t ${esc(q.cargo)}, ${esc(F.pn(q.load))} → ${esc(F.pn(q.disch))}</b><p>For ${esc(F.cls(q.cls))} ships, over ${q.yrs} year${q.yrs > 1 ? 's' : ''}, one about every ${q.every} days, at ${F.rate(q.basis, q.rate)}${now ? ` (spot today about ${F.rate(q.basis, now)})` : ''}. Answer by ${F.date(exp)}.</p><div class="row"><button data-a="invok" data-id="${q.id}">Sign the COA</button><button class="ghost" data-a="invno" data-id="${q.id}">Decline</button></div></div>`; }).join('')}</div>`;
};
A.invok = d => { const e = BR.takeInv(G(), +d.id); if (e) U.toast('Not possible', e); U.render(true); };
A.invno = d => { BR.dropInv(G(), +d.id); U.render(true); };

// ---------- Company: customers ----------
const kpis = g => {
  const br = BR.get(g), s = BR.sat(g), b = BR.total(g), n = Object.values(br.cust).filter(c => c.pref).length, cl = E.myClasses(g);
  const v = cl.length ? cl.reduce((a, c) => a + BR.vol(g, c), 0) / cl.length - 1 : null;
  return `<div class="kpis five"><div><span>Customer satisfaction</span><b>${Math.round(s)}</b><small>${BR.WORD(s)}</small></div><div><span>Brand</span><b>${Math.round(b)}</b><small>average of five regions</small></div><div><span>Preferred owner with</span><b>${n}</b><small>customer${n === 1 ? '' : 's'}</small></div><div><span>Offers for your ships</span><b class="${v == null ? '' : v >= 0 ? 'pos' : 'neg'}">${v == null ? '–' : (v >= 0 ? '+' : '−') + Math.round(Math.abs(v) * 100) + '%'}</b><small>against an average owner</small></div></div>`;
};
// what moved the marks in the last year, added up by reason
const reasons = g => {
  const m = {}; let n = 0; for (const e of G().br.log) { if (g.day - e.d > 365 || e.q == null) continue; n++; for (const [v, t] of e.y || []) { const k = t.replace(/^\d+ days? late/, 'late').replace(/^\d+ days (lost|off-hire)/, 'days $1').replace(/^\d+% of/, 'contract cargoes'); const x = m[k] = m[k] || [0, 0]; x[0] += v; x[1]++; } }
  const L = Object.entries(m).map(([t, [v, k]]) => [v / Math.max(1, n), t, k]).sort((a, b) => a[0] - b[0]); if (!n) return '';
  const row = ([v, t, k]) => `<div class="li"><span>${esc(cap(t))} <small>in ${k} of the last ${n} jobs</small></span><b class="${v >= 0 ? 'pos' : 'neg'}">${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}</b></div>`;
  const up = L.filter(x => x[0] > 0).reverse().slice(0, 4), dn = L.filter(x => x[0] < 0).slice(0, 4);
  return `<div class="panel"><h3>What moves your marks</h3><p class="mute small">Points per job, on average.</p>${dn.map(row).join('') || '<p class="mute">Nothing pulls your marks down.</p>'}${up.map(row).join('')}</div>`;
};
U.custAll = false; U.custLog = 8;
U.custView = g => {
  const br = BR.get(g), segs = segsOf(g), L = [];
  for (const x of SG.CHARTERERS) if (!SG.Rivals.gone(g, x.name)) L.push(x);
  for (const x of SG.Rivals.clients(g, 'box')) if (!L.includes(x)) L.push(x);
  const has = n => br.cust[n] && br.cust[n].n;
  if (g.ln && g.ln.lines.length || SG.LN.CL.some(x => has(x.name))) for (const x of SG.LN.CL) L.push({ name: x.name, segs: ['box'], rating: '', kind: 'shipper of ' + x.cargo });
  const mine = L.filter(x => U.custAll || !segs.length || x.segs.some(s => segs.includes(s)) || has(x.name));
  const rows = mine.map(x => ({ x, c: br.cust[x.name] })).sort((a, b) => ((b.c && b.c.n ? 1 : 0) - (a.c && a.c.n ? 1 : 0)) || (b.c ? b.c.v : 50) - (a.c ? a.c.v : 50) || (a.x.name < b.x.name ? -1 : 1));
  const pools = Object.keys(br.cust).filter(k => k.slice(0, 5) === 'pool:'), lines = Object.keys(br.cust).filter(k => k.slice(0, 5) === 'line:' && SG.LN.line(g, k.slice(5)));
  const left = BR.visitMax(g) - br.vis.filter(d => g.day - d < 30).length;
  let h = kpis(g);
  h += `<div class="grid2"><div class="panel"><h3>Satisfaction and brand over time</h3><div id="brch" class="chartbox"></div></div>${reasons(g) || `<div class="panel"><h3>What moves your marks</h3><p>Customers judge every voyage, contract cargo, charter and pool review. Arrive in time, keep ships in good condition, avoid off-hire, detentions and claims, and staff the operations department.</p></div>`}</div>`;
  h += `<div class="panel"><h3>Customers</h3><p class="mute small">Above ${BR.NEED} and after ${BR.JOBS} jobs a customer makes you a preferred owner: it brings you business directly, renews charters and invites you to contracts. Below 25 it stops calling. A visit helps up to a point; only good service lifts a relationship further. Your people can make ${Math.max(0, left)} more visit${left === 1 ? '' : 's'} this month.</p>
    <div class="tablewrap"><table class="stack"><thead><tr><th>Customer</th><th>Region</th><th>Satisfaction</th><th>Jobs</th><th>Latest marks</th><th></th></tr></thead><tbody>${rows.map(({ x, c }) => { const why = BR.visitBlock(g, x.name), met = br.leads.some(l => l.ch === x.name); return `<tr><td>${x.segs.map(segDot).join('')}<b>${esc(x.name)}</b> <span class="mute small">${x.rating}</span>${c && c.pref ? ' <span class="tag pos">Preferred owner</span>' : c && c.out ? ' <span class="tag neg">Stopped calling</span>' : ''}${met ? ' <span class="tag">Business expected</span>' : ''}<br><span class="mute small">${esc(cap(CP.KIND[x.kind] || x.kind))}</span></td><td>${esc(BR.REG[BR.home(g, x.name)])}</td><td>${c ? `${bar(c.v)} <b>${Math.round(c.v)}</b> <span class="mute small">${c.n ? BR.WORD(c.v) : 'no jobs yet'}</span>` : '<span class="mute">No dealings yet</span>'}</td><td>${c ? c.n : 0}</td><td>${c && c.k ? c.k.join(', ') : '–'}</td><td><button class="ghost" data-a="visit" data-k="${esc(x.name)}" ${why ? `disabled title="${esc(why)}"` : ''}>Visit (${F.k(BR.visitCost(g, x.name))})</button></td></tr>`; }).join('')}</tbody></table></div>
    ${pools.length ? `<h4>Pools</h4>${pools.map(k => `<div class="li"><span>${segDot(SG.CLASS[k.slice(5)].seg)}<b>${esc(BR.label(k))}</b> <small>Pool points for service change your share of the earnings by ${(BR.pool(g, k.slice(5)) * 100 - 100).toFixed(1).replace('-', '−')}%</small></span><span>${bar(br.cust[k].v)} <b>${Math.round(br.cust[k].v)}</b></span></div>`).join('')}` : ''}
    ${lines.length ? `<h4>Liner services</h4>${lines.map(k => `<div class="li"><span>${segDot('box')}<b>${esc(BR.label(k, g))}</b> <small>The better they think of the service, the more cargo they book</small></span><span>${bar(br.cust[k].v)} <b>${Math.round(br.cust[k].v)}</b></span></div>`).join('')}` : ''}
    ${segs.length && mine.length < L.length || U.custAll ? `<div class="row"><button class="ghost" data-a="custall">${U.custAll ? 'Only customers for my ship types' : 'Show all charterers'}</button></div>` : ''}</div>`;
  h += `<div class="panel"><h3>Reviews</h3>${br.log.slice(0, U.custLog).map(e => `<div class="li"><span><b>${esc(BR.label(e.ch, g))}</b> <small>${F.date(e.d)} · ${esc(e.k)}${e.s ? ', ' + esc(e.s) : ''}${e.y && e.y.length ? ' · ' + e.y.map(x => signed(x[0], x[1])).join(', ') : ''}</small></span><b class="${e.q != null ? (e.q >= 70 ? 'pos' : e.q < 50 ? 'neg' : '') : e.dv > 0 ? 'pos' : 'neg'}">${e.q != null ? e.q : pts(e.dv)}</b></div>`).join('') || '<p class="mute">Reviews appear when your first voyage or charter is judged.</p>'}${br.log.length > U.custLog ? '<div class="row"><button class="ghost" data-a="custmore">Show more</button></div>' : ''}</div>`;
  return h;
};
A.custall = () => { U.custAll = !U.custAll; U.render(true); };
A.custmore = () => { U.custLog += 20; U.render(true); };
A.visit = d => { const r = BR.visit(G(), d.k); U.toast(r.err ? 'Not possible' : r.t, r.err || r.x); U.render(true); };

// ---------- Company: brand and network ----------
const good = h => ['chartering', 'operations'].filter(k => h.good.includes(k)).map(k => k === 'chartering' ? 'better known' : 'better service').join(', ');
U.netView = g => {
  const br = BR.get(g), b = BR.budget(g), img = BR.image(g), hq = E.hq(g);
  let h = `<div class="kpis five"><div><span>Brand</span><b>${Math.round(BR.total(g))}</b><small>average of five regions</small></div><div><span>What the market thinks of you</span><b>${Math.round(img)}</b><small>from satisfaction and reputation</small></div><div><span>Offices abroad</span><b>${br.off.length}</b></div><div><span>Cost of your network</span><b>${b.total ? mk(b.total) : '–'}</b><small>a year at today's choices</small></div></div>`;
  h += `<div class="panel"><h3>Your brand by region</h3><p class="mute small">A strong brand takes both: charterers who know you, and good things to hear about you. It brings more offers, and more of them from first-class charterers. Marketing makes you known; only service and safety make you liked.</p>
    ${Object.entries(BR.REG).map(([k, name]) => { const v = BR.brand(g, k), aw = br.aw[k], to = BR.target(g, k), off = br.off.filter(o => BR.CITY[o.id] === k).map(o => SG.HQ[o.id].name), at = [hq && BR.CITY[hq.id] === k ? 'headquarters in ' + hq.name : '', off.length ? 'office in ' + off.join(', ') : ''].filter(Boolean).join(', '); return `<div class="hbar br"><span>${esc(name)}<small>known to ${Math.round(aw)}% of charterers${to > aw + 2 ? ', rising' : to < aw - 2 ? ', falling' : ''}${at ? ' · ' + esc(at) : ''}</small></span>${bar(v)}<b>${Math.round(v)}</b></div>`; }).join('')}</div>`;
  h += `<div class="panel"><h3>Offices abroad</h3><p class="mute small">People near the customer make you known in the region, give its customers better service and share the work of your chartering and operations departments. An office starts work ${BR.OPEN} days after the decision. Closing one costs a quarter of a year's running costs. A second office in the same region adds little.</p>
    <div class="tablewrap"><table class="stack"><thead><tr><th>City</th><th>Region</th><th>Strong in</th><th>Small office</th><th>Regional office</th><th></th></tr></thead><tbody>${Object.keys(BR.REG).flatMap(k => SG.HQS.filter(x => BR.CITY[x.id] === k)).map(x => { const o = br.off.find(q => q.id === x.id), isHq = g.co.hq === x.id; const cost = n => `${mk(BR.officeCost(g, x.id, n))}/yr`;
      return `<tr class="${o || isHq ? 'me' : ''}"><td><b>${esc(x.name)}</b>${isHq ? '<br><span class="mute small">Your headquarters</span>' : o ? `<br><span class="mute small">${esc(BR.SIZE[o.size].name)}${g.day < o.from + BR.OPEN ? ', opens ' + F.date(o.from + BR.OPEN) : ''}</span>` : ''}</td><td>${esc(BR.REG[BR.CITY[x.id]])}</td><td>${good(x) || '–'}</td><td>${cost(1)}</td><td>${cost(2)}</td><td><div class="row">${isHq ? '' : o ? `${o.size < 2 ? `<button class="ghost" data-a="offopen" data-id="${x.id}" data-n="2">Enlarge (${F.k(BR.setUp(g, x.id, 2, 1))})</button>` : ''}<button class="ghost" data-a="offclose" data-id="${x.id}">Close</button>` : `<button class="ghost" data-a="offopen" data-id="${x.id}" data-n="1">Open small (${F.k(BR.setUp(g, x.id, 1))})</button><button class="ghost" data-a="offopen" data-id="${x.id}" data-n="2">Open regional (${F.k(BR.setUp(g, x.id, 2))})</button>`}</div></td></tr>`; }).join('')}</tbody></table></div>
    <p class="mute small">A small office adds one person each to chartering and operations, a regional office three. The amount on the button is the one-off set-up cost.</p></div>`;
  const i = E.idx(g);
  h += `<div class="grid2"><div class="panel"><h3>Marketing and service</h3><p class="mute small">Contracts and memberships run on: ending or reducing one costs three months' fees.</p>${Object.entries(BR.MK).map(([k, m]) => `<label>${esc(m.name)} ${U.sel('mk-' + k, m.opts.map(([l, c], n) => [String(n), l + (c ? ` (${per(c * 1000 * i)})` : '')]), String(br.mk[k] || 0), `data-c="brmk" data-k="${k}"`)}</label><p class="mute small">${esc(m.tip)}</p>`).join('')}</div>
    <div class="panel"><h3>Memberships</h3>${Object.entries(BR.MEM).map(([k, m]) => { const on = !!br.mem[k], why = m.need(g); return `<div class="li"><span><b>${esc(m.name)}</b>${on ? (why ? ' <span class="tag neg">Suspended</span>' : ' <span class="tag pos">Member</span>') : ''}<small>${esc(m.desc)} ${per(BR.memCost(g, k))}.${why ? ` <b class="neg">${esc(why)}.</b>` : ''}</small></span><button class="ghost" data-a="brmem" data-k="${k}" data-v="${on ? 0 : 1}" ${!on && why ? 'disabled' : ''}>${on ? 'Leave' : 'Join'}</button></div>`; }).join('')}</div></div>`;
  h += `<div class="panel"><h3>Conferences</h3><p class="mute small">Your people meet charterers there, some of whom then come to you directly, and the region gets to know you. Your choice applies each time the event is held, and is paid on the day.</p>
    <div class="tablewrap"><table class="stack"><thead><tr><th>Event</th><th>Next date</th><th>For</th><th>Your presence</th></tr></thead><tbody>${BR.CONF.map(c => [BR.nextConf(g, c), c]).sort((a, b) => a[0] - b[0]).map(([d, c]) => `<tr><td><b>${esc(c.name)}</b><br><span class="mute small">${esc(c.city)}, ${esc(BR.REG[c.reg])}${c.yr == null ? '' : ', every two years'}</span></td><td>${F.date(d)}</td><td>${c.segs.length === 7 ? 'All segments' : c.segs.map(s => segDot(s) + esc(SG.SEGMENTS[s].short)).join(' ')}</td><td>${U.sel('cf-' + c.id, [['0', 'Not attending']].concat([1, 2, 3].map(l => [String(l), `${BR.LVL[l].name} (${F.k(BR.confCost(g, c, l))})`])), String(br.conf[c.id] || 0), `data-c="brconf" data-k="${c.id}" aria-label="${esc(c.name)}"`)}</td></tr>`).join('')}</tbody></table></div></div>`;
  return h;
};
C.brmk = el => { const k = el.dataset.k, v = +el.value; el.blur(); const c = BR.setMk(G(), k, v); if (c) U.toast('Notice paid', `The change costs ${F.k(c)}.`); U.render(true); };
C.brconf = el => { const k = el.dataset.k, v = +el.value; el.blur(); BR.get(G()).conf[k] = v; U.render(true); };
A.brmem = d => { const e = BR.join(G(), d.k, d.v === '1'); if (e) U.toast('Not possible', e); U.render(true); };
A.offopen = d => { const e = BR.openOffice(G(), d.id, +d.n); if (e) U.toast('Not possible', e); U.render(true); };
A.offclose = d => { BR.closeOffice(G(), d.id); U.render(true); };
const was = U.after.company;
U.after.company = () => {
  if (was) was(); const el = $('#brch'); if (!el) return; const L = BR.get(G()).hist;
  if (L.length < 3) { el.innerHTML = '<p class="mute">The chart fills in as time passes.</p>'; el.style.minHeight = '0'; return; }
  SG.CH.line(el, [{ name: 'Satisfaction', color: 'var(--ser)', pts: L.map(x => [x[0], x[1]]) }, { name: 'Brand', color: 'var(--acc)', pts: L.map(x => [x[0], x[2]]) }], { h: 200, yMin: Math.max(0, Math.floor(Math.min(...L.map(x => Math.min(x[1], x[2]))) / 10) * 10 - 10) });
};
})();
