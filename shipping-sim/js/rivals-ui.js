// Interface for the competitors: ranking tab, company pages and the market reports shown in the other tabs.
(function () {
const SG = window.SG, E = SG.E, M = SG.Market, R = SG.Rivals, esc = SG.CH.esc, SP = SG.SP, U = SG.U, F = U.F, A = U.A, C = U.C, segDot = U.segDot;
const G = () => U.G(), $ = s => document.querySelector(s);
const money = v => (v < -0.05 ? '−' : '') + R.mny(Math.abs(v)); // $m in, "$1.2bn" out
const tons = v => v >= 1e6 ? (v / 1e6).toFixed(1) + 'm' : v ? Math.round(v / 1e3) + 'k' : '–';
const pct = v => v == null ? '–' : Math.round(v * 100) + '%';
const plural = (n, w) => `${F.n(n)} ${w}${n === 1 ? '' : 's'}`;
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

// a company name that opens its page
const link = (id, name) => `<button class="link" data-a="co" data-id="${id}">${esc(name)}</button>`;
U.coLink = (g, id, fallback) => { const n = id && (id === 'me' ? g.name : R.name(g, id)); return n && (id === 'me' || R.co(g, id)) ? link(id, n) : esc(n || fallback || ''); };

// ---------- ranking ----------
const COLS = [
  { k: 'n', l: 'Ships owned', f: r => F.n(r.n) },
  { k: 'op', l: 'Ships operated', t: 'Owned plus chartered in', f: r => F.n(r.op) },
  { k: 'dwt', l: 'Tonnage (dwt)', f: r => tons(r.dwt) },
  { k: 'cap', l: 'Capacity', only: { box: 'TEU', lng: 'cbm' }, f: r => tons(r.cap) },
  { k: 'age', l: 'Average age', asc: true, f: r => r.age == null ? '–' : r.age.toFixed(1) + ' yrs' },
  { k: 'eco', l: 'Eco ships', t: 'Built 2013 or later', f: r => pct(r.eco) },
  { k: 'ob', l: 'On order', f: r => F.n(r.ob) },
  { k: 'rev', l: 'Revenue, 12 months', f: r => money(r.rev) },
  { k: 'nav', l: 'NAV', f: r => money(r.nav), neg: r => r.nav < 0 },
  { k: 'assets', l: 'Total assets', f: r => money(r.assets) },
];
const cols = seg => COLS.filter(c => !c.only || c.only[seg]).map(c => c.only ? Object.assign({}, c, { l: `Capacity (${c.only[seg]})` }) : c);
const sorted = (rows, k, dir) => rows.slice().sort((a, b) => { const x = a[k], y = b[k]; if (x == null || y == null) return (x == null) - (y == null); return (x - y) * dir || b.dwt - a.dwt; });
U.rk = { seg: 'all', k: 'n', dir: -1 };
U.views.rank = () => {
  const g = G(), { seg, k, dir } = U.rk, only = seg === 'all' ? null : seg, cs = cols(seg), col = cs.find(c => c.k === k) || cs[0];
  const rows = sorted(R.table(g, only), col.k, dir), me = rows.findIndex(r => r.me), S = only && SG.SEGMENTS[only];
  const tot = rows.reduce((a, r) => ({ n: a.n + r.n, dwt: a.dwt + r.dwt }), { n: 0, dwt: 0 });
  let h = `<section class="head"><h1>Ranking</h1><p class="mute">All shipping companies, including yours. They compete with you for cargoes, charters, ships and yard slots. Choose a company to see its profile.</p></section>
  <div class="chips scroll">${[['all', 'All segments']].concat(Object.entries(SG.SEGMENTS).map(([id, v]) => [id, v.name])).map(([id, l]) => `<button data-a="rkseg" data-k="${id}" aria-pressed="${seg === id}">${l}</button>`).join('')}</div>`;
  if (only) {
    const cl = SG.CLASSES.filter(c => c.seg === only), world = cl.reduce((a, c) => a + R.world(g, c.id), 0), worldDwt = cl.reduce((a, c) => a + R.world(g, c.id) * c.dwt, 0);
    const top = sorted(rows, 'dwt', -1).slice(0, 5).reduce((a, r) => a + r.dwt, 0);
    h += `<div class="kpis five"><div><span>Companies in this ranking</span><b>${rows.length}</b></div><div><span>World fleet, about</span><b>${F.n(Math.round(Math.max(world, tot.n)))} ships</b></div><div><span>Five largest own</span><b>${pct(top / Math.max(worldDwt, tot.dwt))}</b></div><div><span>Other owners, about</span><b>${F.n(Math.max(0, Math.round(world - tot.n)))} ships</b></div></div>`;
  }
  h += `<div class="row wrap between rkbar"><p>${me < 0 ? `You have no ships in ${esc(R.segName(only))} yet.` : `<b>${esc(g.name)}</b> is ${nth(me + 1)} of ${rows.length} by ${esc(col.l.replace(/ \(.*|, 12 months/, '').replace(/^(?!NAV)./, c => c.toLowerCase()))}.`}</p>
    <label class="rkby">Rank by ${U.sel('rkby', cs.map(c => [c.k, c.l]), col.k, 'data-c="rkby"')}</label></div>
  <div class="tablewrap"><table class="stack rank"><thead><tr><th>Rank</th><th>Company</th>${cs.map(c => `<th aria-sort="${c.k === col.k ? (dir < 0 ? 'descending' : 'ascending') : 'none'}"${c.t ? ` title="${esc(c.t)}"` : ''}><button data-a="rksort" data-k="${c.k}">${esc(c.l)}<i aria-hidden="true">${c.k === col.k ? (dir < 0 ? '▼' : '▲') : ''}</i></button></th>`).join('')}</tr></thead><tbody>
  ${rows.map((r, i) => !(U.rkAll || i < TOP || r.me) ? '' : `<tr class="${r.me ? 'me' : ''}" data-a="co" data-id="${r.id}"><td>${i + 1}</td><td>${r.seg ? segDot(r.seg) : ''}${link(r.id, r.name)}<small>${r.me ? 'Your company' + (E.hq(g) ? ' · ' + esc(E.hq(g).full) : '') : `${esc(r.def.hq)} · ${SG.SK.ctl(g, r.id) ? '<b>your subsidiary</b>' : esc(SG.STRATS[r.def.st].name)}`}</small></td>${cs.map(c => `<td class="${c.k === col.k ? 'on' : ''} ${c.neg && c.neg(r) ? 'neg' : ''}">${c.f(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  ${rows.length > TOP ? `<div class="row"><button class="ghost" data-a="rkall">${U.rkAll ? `Show the top ${TOP} only` : `Show all ${rows.length} companies`}</button></div>` : ''}
  <p class="mute small">${only ? `Fleet figures count ${esc(R.segName(only))} only; revenue, NAV and total assets cover the whole company.` : 'The dot shows the segment in which a company has most of its fleet.'} The figures are updated monthly. NAV is the market value of ships and newbuilding contracts plus cash less debt.</p>`;
  const gone = g.rv.gone;
  if (gone.length) h += `<details class="panel gone"><summary>Companies that have left the market (${gone.length})</summary>${gone.map(x => `<div class="li"><span><b>${esc(x.n)}</b> ${x.by ? `taken over by ${esc(x.by)}` : 'insolvent'}${x.s ? ', ' + plural(x.s, 'ship') : ''}</span><span class="mute">${F.date(x.d)}</span></div>`).join('')}</details>`;
  return h;
};
// the figures change monthly, so the table is not redrawn under the player's cursor on every frame
U.keep = { rank: () => { const g = G(); return JSON.stringify([U.rk, U.rkAll, g.startDay, g.mk.cur.m, g.ships.length, g.nbs.length, g.rv ? g.rv.cos.length : 0]); } };
const TOP = 20; // the rest of the table on request; your own company always shows
A.rkall = () => { U.rkAll = !U.rkAll; U.render(true); };
A.rkseg = d => { U.rk.seg = d.k; if (!cols(d.k).some(c => c.k === U.rk.k)) { U.rk.k = 'n'; U.rk.dir = -1; } U.render(true); };
const rankBy = (k, flip) => { const c = COLS.find(x => x.k === k), first = c.asc ? 1 : -1; U.rk.dir = flip && U.rk.k === k ? -U.rk.dir : first; U.rk.k = k; U.render(true); };
A.rksort = d => { rankBy(d.k, true); const b = document.querySelector(`.rank [data-a=rksort][data-k="${d.k}"]`); if (b) b.focus(); };
C.rkby = el => { el.blur(); rankBy(el.value, false); };

// ---------- company page ----------
const mine = g => SG.CLASSES.map(c => {
  const s = g.ships.filter(x => x.cls === c.id && x.st !== 'sold' && x.st !== 'scrapping'), own = s.filter(x => x.own !== 'tcin');
  return { c, n: own.length, k: s.length - own.length, ob: g.nbs.filter(x => x.cls === c.id).length, age: own.length ? own.reduce((a, x) => a + E.age(g, x), 0) / own.length : null, v: own.reduce((a, x) => a + E.value(g, x), 0) / 1e6, share: own.length / Math.max(1, R.world(g, c.id)) };
}).filter(x => x.n || x.k || x.ob);
A.co = d => {
  const g = G(), me = d.id === 'me', co = me ? null : R.co(g, d.id); if (!me && !co) return U.toast('No longer trading', 'This company has left the market.');
  const def = co && R.def(g, co.id), S = def && SG.STRATS[def.st], s = me ? R.me(g) : R.sum(g, co), list = me ? mine(g) : R.classes(g, co), name = me ? g.name : def.n;
  const segs = [...new Set(list.map(x => x.c.seg))], main = me ? segs[0] : R.main(g, co), big = list.slice().sort((a, b) => b.v - a.v)[0];
  const rank = (k, only) => { const t = sorted(R.table(g, only), k, -1), i = t.findIndex(r => r.id === d.id); return i < 0 ? null : `${nth(i + 1)} of ${t.length}`; };
  const health = me ? null : R.health(g, co), client = !me && R.client(g, name);
  const year = g.ledHist.length;
  let h = `<div class="mh"><div class="pic">${SP.side(big ? big.c.id : 'KMAX', me ? SG.LK.of(g) : SG.MAP.hue(d.id), true)}</div><div><h2>${me ? SG.LK.flag(SG.LK.logo(g), 'inl') : ''}${esc(name)}</h2>
    <p class="mute">${me ? `Your company · ${E.hq(g) ? esc(E.hq(g).full) + ' · ' : ''}founded ${SG.yearOf(g.co.founded)} · ${g.co.listed ? 'listed' : g.co.peDeal ? `privately owned, backed by ${esc(g.co.peDeal.fund)}` : 'privately owned'}` : `${esc(def.hq)} · founded ${def.fy} · ${def.ls ? 'listed' : 'privately owned'}${SG.SK.ctl(g, d.id) ? ` · <b>${(SG.SK.frac(g, d.id) * 100).toFixed(1)}% owned by ${esc(g.name)}</b>` : ''}`}</p>
    <p>${me ? 'How your company looks next to its competitors.' : `<b>${esc(S.name)}.</b> ${esc(S.txt)}`}</p><p class="row wrap">${segs.map(x => `<span class="tag" style="--c:${SG.SEGMENTS[x].color}">${SG.SEGMENTS[x].name}</span>`).join('')}</p></div><button class="ghost close" data-a="close" aria-label="Close">×</button></div>
  <div class="kpis cokpi"><div><span>Ships owned</span><b>${F.n(s.n)}</b><small>${rank('n') || ''} overall</small></div><div><span>Tonnage</span><b>${tons(s.dwt)} dwt</b><small>${main && rank('dwt', main) ? `${rank('dwt', main)} in ${esc(R.segName(main))}` : ''}</small></div><div><span>Average age</span><b>${s.age == null ? '–' : s.age.toFixed(1) + ' yrs'}</b><small>${pct(s.eco)} eco ships</small></div><div><span>Revenue, ${me && year < 12 ? plural(year, 'month') : '12 months'}</span><b>${money(s.rev)}</b><small>net result ${money(s.net)}</small></div><div><span>NAV</span><b class="${s.nav < 0 ? 'neg' : ''}">${money(s.nav)}</b><small>${rank('nav') || ''} overall</small></div><div><span>Total assets</span><b>${money(s.assets)}</b><small>cash ${money(s.cash)}</small></div></div>
  <section class="ms"><div class="row between"><h3>Fleet</h3>${!me && s.n ? `<button class="ghost" data-a="mapco" data-id="${d.id}">Show on map</button>` : ''}</div>${list.length ? `<div class="tablewrap"><table class="num mini"><thead><tr><th>Ship type</th><th>Owned</th><th>Average age</th><th>World share</th><th>Value</th><th>Chartered in</th><th>On order</th></tr></thead><tbody>${list.map(x => `<tr><td>${segDot(x.c.seg)}${esc(x.c.name)}</td><td>${x.n}</td><td>${x.age == null ? '–' : x.age.toFixed(1)}</td><td>${x.n ? (x.share * 100).toFixed(1) + '%' : '–'}</td><td>${x.n ? money(x.v) : '–'}</td><td>${x.k || '–'}</td><td>${x.ob || '–'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mute">No ships at the moment.</p>'}</section>
  <section class="ms"><h3>Finances</h3><dl class="facts wide"><div><dt>Debt</dt><dd>${money(s.debt)}</dd></div><div><dt>Debt to fleet value</dt><dd>${s.fv ? pct(s.ltv) : '–'}</dd></div><div><dt>Operating profit (EBITDA)</dt><dd class="${s.eb < 0 ? 'neg' : ''}">${money(s.eb)}</dd></div>${me ? '' : `<div><dt>Financial health</dt><dd class="${health > 1 ? 'neg' : ''}">${R.HEALTH[health]}</dd></div><div><dt>Charter cover</dt><dd>${def.st === 'liner' ? 'Runs liner services' : pct(S.cov) + ' on period charters'}</dd></div>`}<div><dt>Reputation</dt><dd>${Math.round(me ? g.co.rep : co.rep)} of 100</dd></div></dl>`;
  const hist = me ? null : co.h; // [year, ships, NAV, revenue] each January
  if (hist && hist.length > 2) h += `<h4>NAV each January</h4><div id="conav" class="chartbox"></div><p class="mute small">Ships owned: ${hist[0][1]} in ${hist[0][0]}, ${s.n} today.</p>`;
  h += '</section>';
  if (!me) {
    h += U.stakeBox(g, d.id) + U.maBox(g, d.id);
    const sale = g.snp.filter(o => o.co === co.id), out = g.cin.filter(o => o.co === co.id), hired = g.ships.filter(x => x.hire && x.hire.owner === name), let_ = g.ships.filter(x => x.emp && x.emp.ch === name && x.emp.end > g.day);
    const now = []; if (sale.length) now.push(`<div class="li"><span>Offers ${plural(sale.length, 'ship')} for sale</span><button class="ghost" data-a="cogo" data-t="snp">Sale &amp; purchase</button></div>`);
    if (out.length) now.push(`<div class="li"><span>Offers ${plural(out.length, 'ship')} for charter</span><button class="ghost" data-a="cogo" data-t="charter" data-ct="cin">Charter-in</button></div>`);
    if (client) now.push(`<div class="li"><span>Charters ships from other owners (credit rating ${client.rating})</span><button class="ghost" data-a="cogo" data-t="charter" data-ct="tc">Time charters</button></div>`);
    for (const x of hired) now.push(`<div class="li"><span>You have ${esc(x.name)} on charter from them until ${F.date(x.hire.end)}</span></div>`);
    for (const x of let_) now.push(`<div class="li"><span>${esc(x.name)} is on charter to them until ${F.date(x.emp.end)}</span></div>`);
    if (now.length) h += `<section class="ms"><h3>Business with you</h3>${now.join('')}</section>`;
    h += `<section class="ms"><h3>Recent activity</h3>${co.ev.length ? co.ev.slice().sort((a, b) => b[0] - a[0]).map(([day, t]) => `<div class="li"><span>${esc(t)}</span><span class="mute">${F.date(day)}</span></div>`).join('') : '<p class="mute">Nothing reported since you started.</p>'}</section>`;
  }
  U.open(h); $('#mbox').scrollTop = 0;
  if (hist && hist.length > 2) {
    const v = hist.map(r => r[2]), bn = Math.max(...v.map(Math.abs)) >= 1000, f = bn ? 1000 : 1, span = (Math.max(0, ...v) - Math.min(0, ...v)) / f, dec = span < 1 ? 2 : span < 8 ? 1 : 0;
    SG.CH.line($('#conav'), [{ name: 'NAV', color: 'var(--ser)', area: true, pts: hist.map(r => [(r[0] - SG.Y0) * 12, r[2] / f]) }], { h: 170, zero: true, labels: false, yMin: Math.min(0, ...v) / f, yFmt: x => (x < 0 ? '−' : '') + '$' + Math.abs(x).toFixed(dec) + (bn ? 'bn' : 'm') });
  }
};
A.cogo = d => { U.close(); if (d.t === 'snp') U.sub.snp = 'offers'; U.go(d.t, d.ct ? { chTab: d.ct } : {}); };

// ---------- competition shown in the other tabs ----------
// "2 competitors quoting" under an offer
U.rivalNote = (o, word) => { const n = o.rv ? o.rv.length : 0; return n ? `<br><span class="mute small">${n === 1 ? '1 competitor' : n + ' competitors'} ${word}</span>` : ''; };
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
// the same inside a negotiation, with names
U.rivalLine = (g, o, k) => {
  if (o.coa) return ''; const a = R.rivalNames(g, o).map(esc), sell = k === 'voy' || k === 'tc';
  return `<p class="small rivline">${a.length ? `<b>${sell ? 'Also quoting' : 'Also bidding'}:</b> ${list(a)}. ${sell ? 'The charterer will not pay more than the best alternative' : 'The other side will not take less than the best bid'}, and long talks give ${a.length === 1 ? 'it' : 'them'} time to close first.` : `No competitor is ${sell ? 'quoting for this business' : 'bidding'}: you have more room to negotiate.`}</p>`;
};
const panel = (title, rows, note) => rows.length ? `<div class="panel"><h3>${title}</h3>${rows.join('')}${note ? `<p class="mute small">${note}</p>` : ''}</div>` : '';
const li = (d, html) => `<div class="li"><span>${html}</span><span class="mute">${F.date(d)}</span></div>`;
U.fixtures = (g, kinds, classes) => panel('Recent fixtures by competitors', (g.rv ? g.rv.log.fx : []).filter(e => kinds.includes(e.k) && (!classes || classes.includes(e.c))).slice(0, 6).map(e => li(e.d, `${segDot(SG.CLASS[e.c].seg)}${U.coLink(g, e.co)} ${e.k === 'voy' ? `fixed ${F.n(e.x[0])} ${SG.CLASS[e.c].unit === 'cbm' ? 'cbm' : 't'} ${esc(e.x[1])}, ${esc(F.pn(e.x[2]))} → ${esc(F.pn(e.x[3]))}, for ${esc(e.w)} at ${F.rate(e.b, e.r)}` : e.k === 'tc' ? `fixed ${esc(R.an(e.c))} to ${esc(e.w)} for ${U.yrs(e.x[0])} at ${F.d(e.r)}/day` : `took ${esc(R.an(e.c))} on charter from ${esc(e.w === 'Private owner' ? 'a private owner' : e.w)} for ${U.yrs(e.x[0])} at ${F.d(e.r)}/day`}`)));
U.sales = (g, seg) => panel('Recent ship sales', (g.rv ? g.rv.log.sp : []).filter(e => (e.b || e.s) && (seg === 'all' || SG.CLASS[e.c].seg === seg)).sort((a, b) => b.d - a.d).slice(0, 8).map(e => li(e.d, `${segDot(SG.CLASS[e.c].seg)}<b>${esc(F.cls(e.c))}</b> built ${e.y}, ${money(e.p)}: ${e.s ? U.coLink(g, e.s) : 'private owner'} to ${e.b ? U.coLink(g, e.b) : 'private buyers'}`)));
U.orders = g => panel('Recent orders by competitors', (g.rv ? g.rv.log.nb : []).slice().sort((a, b) => b.d - a.d).slice(0, 8).map(e => li(e.d, `${segDot(SG.CLASS[e.c].seg)}${U.coLink(g, e.co)}: ${e.n === 1 ? 'one' : e.n + ' ×'} ${esc(F.cls(e.c))} at a yard in ${esc(SG.YARDS[e.y].name)}, ${money(e.p)} each, first delivery ${SG.fmtMonth(e.m)}`)), 'A yard that has just filled its slots quotes later delivery; one that competitors avoid delivers sooner.');
})();
