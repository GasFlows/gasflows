// Markets tab: regional freight markets and main routes, cargo prices with forward curves, options, supply and demand, and bunker fuel.
(function () {
const SG = window.SG, E = SG.E, M = SG.Market, X = SG.Routes, Q = SG.Cargo, T = SG.Traffic, esc = SG.CH.esc, U = SG.U, F = U.F, A = U.A, C = U.C, segDot = U.segDot;
const G = () => U.G(), $ = s => document.querySelector(s), pn = F.pn;
const pc = (x, dp = 0) => { const v = Math.abs(x * 100).toFixed(dp); return (+v === 0 ? '' : x < 0 ? '−' : '+') + v + '%'; };
const tone = x => Math.abs(x) < 0.005 ? '' : x < 0 ? 'neg' : 'pos';
const td = (x, dp) => `<td class="${tone(x)}">${pc(x, dp)}</td>`;
const kpi = (l, v, s) => `<div><span>${l}</span><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div>`;
const low = s => /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
const chips = (act, list, cur, cls = '') => `<div class="chips ${cls}" role="group">${list.map(([k, l, s]) => `<button data-a="${act}" data-k="${k}" aria-pressed="${cur === k}">${l}${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;
const TABS = [['freight', 'Freight rates'], ['values', 'Ship values'], ['all', 'All markets'], ['routes', 'Regions and routes'], ['cargo', 'Cargo prices'], ['bunker', 'Bunker fuel'], ['miles', 'Tonne-miles'], ['stocks', 'Stock market'], ['events', 'World events']];
const nav = () => `<nav class="sub scroll" aria-label="Markets">${TABS.map(([k, l]) => `<button data-a="mktab" data-k="${k}" aria-pressed="${U.mkTab === k}">${l}</button>`).join('')}</nav>`;
const head = t => `<section class="head"><h1>Markets</h1><p class="mute">${t}</p></section>${nav()}`;
const seg0 = () => { const s = G().ships.find(x => x.st !== 'sold'); return s ? SG.CLASS[s.cls].seg : 'dry'; };
// charts cover 3 or 10 years or everything
const span = (g, f, step = 1) => { const m1 = g.mk.cur.m, r = U.mkSpan || '3', m0 = r === 'all' ? 0 : Math.max(0, m1 - +r * 12), o = []; for (let m = m0; m <= m1; m += step) o.push([m, f(m)]); return o; };
const spans = () => `<div class="row wrap spanbar">${[['3', '3 years'], ['10', '10 years'], ['all', 'Since 2000']].map(([k, l]) => `<button class="ghost" data-a="mkspan" data-k="${k}" aria-pressed="${(U.mkSpan || '3') === k}">${l}</button>`).join('')}</div>`;
const simBand = g => g.mk.simStart <= g.mk.cur.m ? [g.mk.simStart, g.mk.cur.m + 12] : null;
U.mk = { head: t => head(t), spans: () => spans(), span: (g, f, st) => span(g, f, st), simBand }; // for the stock market (js/stocks-ui.js)

// ---------- regions and routes ----------
U.mkTab = 'freight'; U.rt = { seg: null, reg: '', dir: 'all', cls: '', id: null };
const DIR = { all: 'Loading or discharging there', from: 'Loading there', to: 'Discharging there' };
const rtList = g => { const f = U.rt; return X.list(g, f.seg).filter(r => (!f.cls || r.cls === f.cls) && (!f.reg || (f.dir !== 'to' && r.from === f.reg) || (f.dir !== 'from' && r.to === f.reg))); };
const uniq = a => [...new Set(a)];
const cargoes = (g, seg, reg, k) => uniq(X.list(g, seg).filter(r => r[k] === reg).map(r => r.cargo)).join(', ');
const shipsOn = (g, r) => X.ships(g).rt[r.id] || { load: 0, laden: 0, bal: 0 };
const inReg = (g, seg, reg) => X.ships(g).reg[seg + ':' + reg] || { load: 0, bal: 0, due: 0, open: 0 };
const rName = r => r.name || `${pn(r.load)} → ${pn(r.disch)}`;
const viaOf = tags => [tags.includes('suez') && 'the Suez Canal', tags.includes('panama') && 'the Panama Canal'].filter(Boolean).join(' and ');
const monthAgo = g => Math.max(0, g.day - 30);

const regTable = (g, seg) => {
  const box = seg === 'box';
  return `<div class="panel"><h3>Regional markets: ${esc(SG.SEGMENTS[seg].name.toLowerCase())}</h3><p class="mute small">${box ? 'Freight for boxes loading in a region, against the world average, with the competitors’ ships in port and on their way there.' : 'What a voyage earns when it loads in a region, against the world average. The gap changes with the cargoes on offer, the season and world events. Competitors’ ships, counted here, drift towards the better-paying regions.'}</p>
  <div class="tablewrap"><table class="num stack rgt"><thead><tr><th>Region</th><th>${box ? 'Freight' : 'Earnings'} vs world</th><th>A month ago</th>${box ? '<th>Ships in port</th><th>On their way there</th>' : '<th>Ships loading</th><th>Arriving empty</th><th>Waiting</th><th>Arriving with cargo</th>'}<th>Loads</th></tr></thead><tbody>${X.regions(g, seg).map(r => {
    const d = X.regDev(g, seg, r.id), p = d && X.regDev(g, seg, r.id, monthAgo(g)), n = inReg(g, seg, r.id), q = (l, v) => `<td data-l="${l}">${F.n(v || 0)}</td>`;
    return `<tr data-a="rtreg" data-k="${r.id}"><td><button class="link" data-a="rtreg" data-k="${r.id}">${esc(r.name)}</button></td>${d ? `<td data-l="Vs world" class="${tone(d - 1)}">${pc(d - 1)}</td><td data-l="A month ago">${pc(p - 1)}</td>` : '<td data-l="Vs world" class="mute">discharge only</td><td data-l="A month ago">–</td>'}${box ? q('Ships in port', n.load) + q('On their way there', n.due) : q('Ships loading', n.load) + q('Arriving empty', n.bal) + q('Waiting', n.open) + q('Arriving with cargo', n.due)}<td data-l="Loads" class="txt">${esc(cargoes(g, seg, r.id, 'from') || '–')}</td></tr>`;
  }).join('')}</tbody></table></div></div>`;
};
const regPanel = (g, seg, reg) => {
  const d = X.regDev(g, seg, reg), n = inReg(g, seg, reg), box = seg === 'box', p = d && X.regDev(g, seg, reg, monthAgo(g)), out = cargoes(g, seg, reg, 'from'), inn = cargoes(g, seg, reg, 'to');
  return `<div class="panel"><div class="row wrap between"><h3>${esc(X.R[reg].name)}: ${esc(SG.SEGMENTS[seg].name.toLowerCase())}</h3><button class="ghost" data-a="rgmap" data-k="${reg}">Show on map</button></div>
  <div class="kpis five">${kpi(`${box ? 'Freight' : 'Earnings'} against the world average`, d ? pc(d - 1) : 'Discharge only', d ? `${pc(p - 1)} a month ago` : '')}${kpi(box ? 'Ships in port' : 'Ships loading', F.n(n.load))}${box ? '' : kpi('Arriving empty to load', F.n(n.bal)) + kpi('Waiting for cargo', F.n(n.open))}${kpi(box ? 'On their way there' : 'Arriving with cargo', F.n(n.due))}</div>
  <p class="mute small">${out ? `Loads ${esc(out)}. ` : ''}${inn ? `Discharges ${esc(inn)}.` : ''}</p>${d ? `${spans()}<h4>${box ? 'Freight' : 'Earnings'} for cargoes loading here, % above or below the world average</h4><div id="mr0" class="chartbox"></div>` : ''}</div>`;
};
const routeTable = (g, list) => `<div class="panel"><h3>Main routes</h3><div class="tablewrap"><table class="num stack rtt"><thead><tr><th>Route</th><th>Cargo</th><th>Ship</th><th>Freight</th><th>Earnings a day</th><th>Vs world average</th><th>1 month</th><th>Ships on it</th></tr></thead><tbody>${list.map(r => {
  const q = X.quote(g, r), n = shipsOn(g, r), ch = X.change(g, r), box = r.seg === 'box';
  return `<tr data-a="rtsel" data-id="${r.id}" class="${U.rt.id === r.id ? 'on' : ''}"><td><button class="link" data-a="rtsel" data-id="${r.id}"${U.rt.id === r.id ? ' aria-current="true"' : ''}>${esc(rName(r))}</button>${r.code ? ` <span class="code" title="Closest published index route">${r.code}</span>` : ''}${r.name ? `<small>${esc(pn(r.load))} → ${esc(pn(r.disch))}</small>` : ''}</td><td data-l="Cargo" class="txt">${esc(r.cargo)}</td><td data-l="Ship" class="txt">${esc(F.cls(r.cls))}</td><td data-l="Freight">${X.fmt(q.basis, q.rate)}</td><td data-l="Earnings a day">${F.d(q.tce)}</td><td data-l="Vs world average" class="${tone(q.dev - 1)}">${pc(q.dev - 1)}</td><td data-l="1 month" class="${tone(ch)}">${pc(ch)}</td><td data-l="Ships on it">${F.n(n.load + n.laden + n.bal)}</td></tr>`;
}).join('') || '<tr><td colspan="8" class="mute">No main routes match these filters.</td></tr>'}</tbody></table></div></div>`;
const routePanel = (g, r) => {
  const q = X.quote(g, r), c = SG.CLASS[r.cls], n = shipsOn(g, r), box = r.seg === 'box', ch = X.change(g, r), id = Q.of(r.cargo, r.load), t = box ? null : Q.trade(g, r, q), via = viaOf(q.tags || []), p = id && Q.PR[id];
  let h = `<div class="panel" id="mkdet"><div class="row wrap between"><h3>${esc(rName(r))}${r.code ? ` <span class="code">${r.code}</span>` : ''}</h3><div class="row wrap"><button data-a="rtmap" data-id="${r.id}">Show on map</button>${id ? `<button class="ghost" data-a="${p.bunk ? 'bksel' : 'cgsel'}" data-k="${id}">${esc(p.n)} market</button>` : ''}</div></div>
  <div class="kpis five">${kpi('Freight', X.fmt(q.basis, q.rate), box ? `about ${F.d(q.rate / 2)} per TEU` : q.basis === 'pt' ? '' : `${F.d(q.perT)} per tonne${q.basis === 'trip' ? ' all in' : ''}`)}${kpi(box ? 'Charter hire for the ship' : 'Earnings a day', F.d(q.tce), box ? `${esc(c.name)}, one year` : `world average ${F.d(g.mk.cur[r.cls].spot * 1000)}`)}${kpi(box ? 'Freight, change in a month' : 'Earnings, change in a month', pc(ch))}${kpi(box ? 'Distance' : 'Round voyage', box ? F.n(q.nm) + ' nm' : Math.round(q.days) + ' days', box ? `${Math.round(q.days)} days at sea` : `${F.n(q.nm)} nm with cargo${via ? ', via ' + via : ''}`)}${kpi('Competitors’ ships on it', F.n(n.load + n.laden + n.bal), box ? 'in services between these ports' : `${F.n(n.laden)} with cargo, ${F.n(n.load)} loading, ${F.n(n.bal)} on the way to load`)}</div>`;
  if (!box && q.mv.f < 1) h += `<p class="small"><b>Draft-limited.</b> The ${esc(SG.WAYS[q.mv.by].name)} takes ships drawing up to ${q.mv.lim.toFixed(1)} m; a ${esc(F.cls(r.cls))} with a full cargo draws ${SG.draftOf(c, 1).toFixed(1)} m. Ships on this route load about ${Math.round(q.mv.f * 100)}% of a full cargo, which costs less per tonne than the long way round, so the freight per tonne is higher.</p>`;
  if (r.code) h += `<p class="mute small">${esc(r.code)} is the published freight index route that comes closest. The rates here are the game’s own, not index data.</p>`;
  if (!box) {
    const fuel = q.mv.fuelT * g.mk.cur.comp, rest = Math.max(0, q.mv.costs - fuel), ship = q.tce * q.days, tot = q.freight;
    const bar = (l, v) => `<div class="hbar"><span>${l}</span><span class="bar"><i style="width:${Math.max(0, Math.min(100, v / tot * 100)).toFixed(0)}%;background:${SG.MAP.segCol(r.seg)}"></i></span><b>${F.m(v)}</b></div>`;
    h += `<div class="grid2 plain"><div><h4>What the freight of ${F.m(tot)} pays for</h4>${bar('Ship and owner', ship)}${bar('Bunker fuel', fuel)}${bar('Ports, canals, other', rest)}${bar('Commission', q.comm)}<p class="mute small">${F.n(Math.round(q.qty))} ${c.unit === 'cbm' ? 'm³' : 't'} of ${esc(r.cargo)} on ${/^[AEIOU]/.test(c.name) || /^(LNG|LR|MR|MGC)/.test(c.name) ? 'an' : 'a'} ${esc(c.name)}, including the empty voyage back to load.</p></div>`;
    if (t) {
      const u = v => `${F.d2(v, p.dp)}${esc(p.u.slice(1))}`, hh = id === 'lng' && X.regOf(r.load) === 'usg';
      h += `<div><h4>What it means for the cargo</h4><dl class="facts trade"><div><dt>${t.fob ? 'Worth at the loading port' : `Price when loading${hh ? ', with liquefaction' : ''}`}</dt><dd>${u(t.buy)}</dd></div><div><dt>Freight</dt><dd>${u(t.fr)}</dd></div><div><dt>Cost on arrival</dt><dd>${u(t.landed)}</dd></div>${t.sell && !t.fob ? `<div><dt>Price at the destination</dt><dd>${u(t.sell)}</dd></div>` : ''}<div><dt>Value of the cargo</dt><dd>${F.m(t.value)}</dd></div><div><dt>Freight share of the cost</dt><dd>${pc(t.share).slice(1)}</dd></div></dl>
      <p class="small">${t.margin == null ? (t.fob ? `${esc(p.n)} is quoted on delivery, so the loading port price is what is left after freight.` : '') : t.margin > 0 ? `The price gap covers the freight and leaves ${u(t.margin)} for the trader, which supports demand for ships on this route.` : `The price gap does not cover the freight today: traders lose ${u(-t.margin)}, so mainly cargoes under long contracts move.`}</p></div>`;
    }
    h += '</div>';
  }
  return h + `${spans()}<div class="grid2 plain"><div><h4>Freight, ${box ? '$ per 40 ft box' : q.basis === 'ws' ? 'Worldscale' : q.basis === 'pt' ? '$ per tonne' : '$ per day'}</h4><div id="mr1" class="chartbox"></div></div><div><h4>${box ? 'Charter hire for the ship, $ a day' : 'Earnings against the world average, $ a day'}</h4><div id="mr2" class="chartbox"></div></div></div></div>`;
};
const routesView = () => {
  const g = G(), f = U.rt; if (!f.seg) f.seg = seg0(); const regs = X.regions(g, f.seg); if (f.reg && !regs.some(r => r.id === f.reg)) f.reg = '';
  const cl = uniq(X.list(g, f.seg).map(r => r.cls)); if (f.cls && !cl.includes(f.cls)) f.cls = ''; const list = rtList(g); if (!list.some(r => r.id === f.id)) f.id = list.length ? list[0].id : null;
  const r = f.id && X.get(g, f.id);
  const vw = U.subOf('mkroutes', [['regions', 'Regional markets'], ['routes', 'Routes', list.length]]);
  return head('Earnings differ from region to region with the cargoes on offer, the season and world events. Choose a segment, a region and a route.') + U.subNav('mkroutes', [['regions', 'Regional markets'], ['routes', 'Routes', list.length]], vw, 'Regions and routes', 1)
    + chips('rtseg', Object.entries(SG.SEGMENTS).map(([k, v]) => [k, segDot(k) + esc(v.name)]), f.seg, 'wrapc')
    + chips('rtreg', [['', 'All regions', `${X.list(g, f.seg).length} routes`]].concat(regs.map(x => { const d = X.regDev(g, f.seg, x.id); return [x.id, esc(x.name), d ? `${pc(d - 1)} vs world` : 'discharge only']; })), f.reg, 'wrapc')
    + (vw === 'regions' ? (f.reg ? regPanel(g, f.seg, f.reg) : regTable(g, f.seg)) : `<div class="row wrap fsel">${cl.length > 1 ? `<label>Ship type ${U.sel('rtcls', [['', 'All']].concat(cl.map(k => [k, F.cls(k)])), f.cls, 'data-c="rtcls"')}</label>` : ''}${f.reg ? `<label>Routes ${U.sel('rtdir', Object.entries(DIR), f.dir, 'data-c="rtdir"')}</label>` : ''}</div>`
    + routeTable(g, list) + (r ? routePanel(g, r) : ''));
};
const routesAfter = () => {
  const g = G(), f = U.rt, m1 = g.mk.cur.m, band = simBand(g), col = SG.SEGMENTS[f.seg].color, r = f.id && X.get(g, f.id), mid = m => SG.dayOf(SG.Y0 + Math.floor(m / 12), m % 12, 15);
  if ($('#mr0')) SG.CH.line($('#mr0'), [{ name: 'This region', color: col, area: true, pts: span(g, m => (X.regDev(g, f.seg, f.reg, m === m1 ? g.day : mid(m)) - 1) * 100) }], { band, zero: true, h: 180, yFmt: v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(0) + '%' });
  if (!r) return; const q = X.quote(g, r), H = span(g, m => m === m1 ? [q.tce, q.rate] : X.month(g, r, m)), box = r.seg === 'box', $k = v => '$' + (v / 1000).toFixed(Math.abs(v) < 10000 ? 1 : 0) + 'k';
  SG.CH.line($('#mr1'), [{ name: 'Freight', color: col, pts: H.map(p => [p[0], p[1][1]]) }], { band, yMin: 0, yFmt: box ? $k : q.basis === 'trip' ? $k : undefined });
  const s = [{ name: box ? 'Hire' : 'This route', color: col, pts: H.map(p => [p[0], p[1][0]]) }]; if (!box) s.push({ name: 'World', color: 'var(--mute)', dash: true, w: 1.5, pts: span(g, m => M.c(g, r.cls, 'spot', m) * 1000) });
  SG.CH.line($('#mr2'), s, { band, yFmt: $k });
};

// ---------- cargo and bunker markets: parts used by both ----------
F.d2 = (v, dp) => (v < 0 ? '−' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const px = (p, v) => F.d2(v, p.dp), pxu = (p, v) => px(p, v) + esc(p.u.slice(1));
const vol = (p, v) => `${F.n(v, p.qu === 'mb/d' ? 1 : v < 50 ? 1 : 0)} ${p.qu === 'mb/d' ? 'million barrels a day' : 'Mt a year'}`;
U.cg = { seg: 'all', id: null, t: 3 }; U.bk = { id: 'vlsfo' };
const level = t => t < -0.12 ? 'very tight' : t < -0.04 ? 'tight' : t < 0.04 ? 'balanced' : t < 0.12 ? 'well supplied' : 'oversupplied';
const curveWord = s => { const d = s.f12 / s.px - 1; return Math.abs(d) < 0.015 ? 'flat' : d > 0 ? 'contango' : 'backwardation'; };
// the market in two or three sentences
const story = (g, p, s) => {
  const b = s.bal / s.dem, t = s.tight, w = curveWord(s), season = p.ss || p.sd;
  return `<p>Supply is ${Math.abs(b) < 0.003 ? 'in line with' : `${pc(Math.abs(b), 1).slice(1)} ${b > 0 ? 'above' : 'below'}`} demand${Math.abs(b) < 0.003 ? '' : `, so stocks are ${b > 0 ? 'building' : 'falling'}${season && Math.abs(b) > 0.02 ? ', partly with the season' : ''}`}. Stocks cover ${s.st.toFixed(0)} days of demand, ${Math.abs(t) < 0.01 ? 'the normal level' : `${pc(Math.abs(t)).slice(1)} ${t > 0 ? 'more' : 'less'} than normal for this month`}: the market is <b>${level(t)}</b>. ${w === 'flat' ? 'Forward prices are close to today’s.' : w === 'contango' ? `Prices for delivery in a year are ${pc(s.f12 / s.px - 1).slice(1)} higher than today’s (contango).` : `Prices for delivery in a year are ${pc(1 - s.f12 / s.px).slice(1)} lower than today’s (backwardation): buyers pay extra for prompt delivery.`}</p>`;
};
const drivers = (g, p) => { const d = Q.drivers(g, p.id); return `<h4>World events moving this market</h4>${d.length ? d.slice(0, 6).map(x => `<div class="li"><span><b>${esc(x.sc.t)}</b><small>${x.side === 's' ? (x.x > 0 ? 'Less supply' : 'More supply') : (x.x > 0 ? 'More demand' : 'Less demand')}, price effect about ${pc(Math.exp(x.x) - 1)}</small></span><button class="ghost" data-a="scen" data-k="${x.sc.id}">Details</button></div>`).join('') : `<p class="mute">None right now.${g.mk.cur.m < g.mk.simStart ? ' In the replayed history, events are already part of the prices.' : ''}</p>`}`; };
const STRIKES = [0.8, 0.9, 0.95, 1, 1.05, 1.1, 1.2], LST = { L: 'Options like these trade on exchanges.', T: 'Options like these trade rarely; prices are broker indications.', O: 'There is no liquid options market for this product; prices are broker indications.' };
const options = (g, p) => {
  const t = U.cg.t, F0 = Q.fwd(g, p.id, t), R = Q.range(g, p.id, t), atm = Q.vol(g, p.id, t), dp = p.dp + (p.dp < 2 ? 1 : 0);
  return `<h4>Option prices, ${esc(p.u)}</h4>${chips('cgexp', [1, 3, 6, 12].map(k => [String(k), k === 1 ? '1 month' : k + ' months']), String(t), 'sm')}
  <p>Forward price for ${SG.fmtMonth(g.mk.cur.m + t)}: <b>${px(p, F0)}</b>. Implied volatility ${pc(atm).slice(1)} a year: the market expects a price between <b>${px(p, R[0])}</b> and <b>${px(p, R[1])}</b> with a chance of two in three.</p>
  <div class="tablewrap"><table class="num mini opt"><thead><tr><th>Strike</th><th>Call<small>right to buy</small></th><th>Put<small>right to sell</small></th><th>Volatility</th><th>Chance above</th></tr></thead><tbody>${STRIKES.map(k => { const o = Q.option(g, p.id, k, t), sd = o.vol * Math.sqrt(t / 12), up = Q.cdf((Math.log(1 / k) - sd * sd / 2) / sd); return `<tr class="${k === 1 ? 'on' : ''}"><td>${px(p, o.K)}<small>${k === 1 ? 'at the forward price' : pc(k - 1)}</small></td><td>${F.d2(o.call, dp)}</td><td>${F.d2(o.put, dp)}</td><td>${pc(o.vol).slice(1)}</td><td>${Math.round(up * 100)}%</td></tr>`; }).join('')}</tbody></table></div>
  <p class="mute small">${LST[p.opt]} Worked out with the Black-76 formula from the forward price, the implied volatility and interest rates. For information only: you cannot trade them here.</p>`;
};
const curve = (g, p, col, el) => {
  const m1 = g.mk.cur.m, now = Q.price(g, p.id), fw = [[m1, now]], hi = [[m1, now]], lo = [[m1, now]]; for (let t = 1; t <= 12; t++) { const f = Q.fwd(g, p.id, t), r = Q.range(g, p.id, t); fw.push([m1 + t, f]); hi.push([m1 + t, r[1]]); lo.push([m1 + t, r[0]]); }
  SG.CH.line(el, [{ name: 'Price', label: false, color: col, pts: span(g, m => m === m1 ? now : Q.month(g, p.id, m)) }, { name: 'Likely high', color: 'var(--mute)', w: 1, dash: true, pts: hi }, { name: 'Forward', color: 'var(--acc)', dash: true, pts: fw }, { name: 'Likely low', color: 'var(--mute)', w: 1, dash: true, pts: lo }], { band: g.mk.simStart <= m1 ? [g.mk.simStart, m1 + 12] : null, marker: m1, h: 250, yMin: 0 });
};
const balance = (g, p, col) => {
  const band = simBand(g), sm = f => m => { let s = 0, n = 0; for (let i = Math.max(0, m - 2); i <= m; i++) { s += f(g, p.id, i); n++; } return s / n; }; // three-month averages
  SG.CH.line($('#mc2'), [{ name: 'Supply', color: col, pts: span(g, sm(Q.supply)) }, { name: 'Demand', color: 'var(--ink)', w: 1.5, pts: span(g, sm(Q.demand)) }], { band });
  SG.CH.line($('#mc3'), [{ name: 'Stocks', color: col, area: true, pts: span(g, m => Q.stock(g, p.id, m)) }, { name: 'Normal', color: 'var(--mute)', dash: true, w: 1.5, pts: span(g, m => Q.normal(p.id, m)) }], { band });
};
const shares = (t, o, col) => `<div><h4>${t}</h4>${Object.entries(o).map(([k, v]) => `<div class="hbar"><span>${esc(k)}</span><span class="bar"><i style="width:${v}%;background:${k === 'Other' ? 'var(--mute)' : col}"></i></span><b>${v}%</b></div>`).join('')}</div>`;
const sdPanel = (p, s) => `<div class="panel"><h3>Supply, demand and stocks</h3><div class="kpis five">${kpi('Supply', vol(p, s.sup))}${kpi('Demand', vol(p, s.dem))}${kpi('Balance', `${s.bal < 0 ? '−' : '+'}${vol(p, Math.abs(s.bal))}`, s.bal < 0 ? 'stocks falling' : 'stocks building')}${kpi('Stocks', `${s.st.toFixed(0)} days`, `normal for this month ${s.nrm.toFixed(0)}`)}</div><div class="grid2 plain"><div><h4>${p.trade ? 'Seaborne supply and demand' : 'Supply and demand'}, ${p.qu === 'mb/d' ? 'million barrels a day' : 'Mt a year'}</h4><div id="mc2" class="chartbox"></div></div><div><h4>Stocks, days of demand</h4><div id="mc3" class="chartbox"></div></div></div></div>`;

// ---------- cargo prices ----------
const cgSegs = Object.keys(SG.SEGMENTS).filter(s => s !== 'box');
const cgList = (g, seg) => seg === 'all' ? uniq(cgSegs.flatMap(s => Q.list(g, s).map(id => id))) : Q.list(g, seg);
const segOf = (g, id) => cgSegs.find(s => Q.list(g, s).includes(id)) || 'crude';
const cargoTable = (g, ids) => `<div class="panel"><h3>Cargo prices today</h3><div class="tablewrap"><table class="num stack cgt"><thead><tr><th>Product</th><th>Price</th><th>1 week</th><th>1 month</th><th>1 year</th><th>Forward, 12 months</th><th>Volatility</th><th>Market</th></tr></thead><tbody>${ids.map(id => { const p = Q.PR[id], s = Q.state(g, id);
  return `<tr data-a="cgsel" data-k="${id}" class="${U.cg.id === id ? 'on' : ''}"><td>${segDot(segOf(g, id))}<button class="link" data-a="cgsel" data-k="${id}"${U.cg.id === id ? ' aria-current="true"' : ''}>${esc(p.n)}</button><small>${esc(p.main)}</small></td><td data-l="Price"><b>${px(p, s.px)}</b> <span class="mute">${esc(p.u.slice(1))}</span></td><td data-l="1 week" class="${tone(s.w)}">${pc(s.w, 1)}</td><td data-l="1 month" class="${tone(s.mo)}">${pc(s.mo)}</td><td data-l="1 year" class="${tone(s.y)}">${g.day > 365 ? pc(s.y) : '–'}</td><td data-l="Forward, 12 months">${px(p, s.f12)}</td><td data-l="Volatility">${pc(s.vol).slice(1)}</td><td data-l="Market" class="txt">${level(s.tight)}</td></tr>`; }).join('')}</tbody></table></div></div>`;
const cargoView = () => {
  const g = G(), f = U.cg, ids = cgList(g, f.seg); if (!ids.includes(f.id)) f.id = f.seg === 'all' ? (Q.list(g, seg0())[0] || ids[0]) : ids[0];
  const p = Q.PR[f.id], s = Q.state(g, f.id), seg = segOf(g, f.id), col = SG.SEGMENTS[seg].color, marks = Q.marks(f.id), rs = Q.routes(g, f.id).map(r => ({ r, q: X.quote(g, r) }));
  const vw = U.subOf('mkcargo', [['list'], ['price'], ['sd'], ['opt']]);
  let h = head('What your customers’ cargoes are worth. Prices drive how much is shipped and how much freight a cargo can bear. Containers carry mixed goods without a single price; their freight is under Regions and routes.')
    + U.subNav('mkcargo', [['list', 'All cargo prices', ids.length], ['price', esc(p.n)], ['sd', 'Supply and demand'], ['opt', 'Options and routes']], vw, 'Cargo prices', 1);
  if (vw === 'list') h += chips('cgseg', [['all', 'All cargoes']].concat(cgSegs.map(k => [k, segDot(k) + esc(SG.SEGMENTS[k].name)])), f.seg, 'wrapc') + cargoTable(g, ids);
  if (vw === 'price') h += `<div class="panel" id="mkdet"><div class="row wrap between"><h3>${esc(p.n)}, ${esc(p.u)}</h3></div><div class="kpis five">${kpi(esc(p.main), pxu(p, s.px), `${pc(s.mo)} in a month`)}${kpi('Forward, 12 months', pxu(p, s.f12), curveWord(s))}${kpi('Stocks', `${s.st.toFixed(0)} days`, level(s.tight))}${kpi('Implied volatility, 3 months', pc(s.vol).slice(1), 'a year')}</div>${story(g, p, s)}${spans()}
    <div class="grid2 plain"><div><h4>Price and forward curve</h4><div id="mc1" class="chartbox"></div></div><div><h4>${marks.length > 1 ? 'Prices by region' : 'Who pays for the freight'}</h4>${marks.length > 1 ? `<div id="mc4" class="chartbox"></div>` : `<p>The price is quoted on delivery in China and includes freight. When freight rises, mines receive less.</p>`}</div></div>
    ${marks.length > 1 ? `<div class="tablewrap"><table class="num mini"><thead><tr><th>Price point</th><th>${esc(p.u)}</th><th>1 month</th><th>Against ${esc(p.main)}</th></tr></thead><tbody>${marks.map(([k, n]) => { const v = Q.price(g, k), o = Q.price(g, k, Math.max(0, g.day - 30)); return `<tr><td>${esc(n)}</td><td>${px(p, v)}</td>${td(v / o - 1)}<td>${k === f.id ? '–' : (v >= s.px ? '+' : '−') + px(p, Math.abs(v - s.px))}</td></tr>`; }).join('')}</tbody></table></div>` : ''}</div>`;
  if (vw === 'opt') h += `<div class="grid2"><div class="panel">${options(g, p)}</div><div class="panel">${drivers(g, p)}<h4 class="gap">Routes that carry it</h4><div class="tablewrap"><table class="num mini"><thead><tr><th>Route</th><th>Freight</th><th>Share of cost</th></tr></thead><tbody>${rs.map(({ r, q }) => { const t = Q.trade(g, r, q); return `<tr><td><button class="link" data-a="rtgo" data-id="${r.id}">${esc(pn(r.load))} → ${esc(pn(r.disch))}</button><small>${esc(F.cls(r.cls))}</small></td><td>${X.fmt(q.basis, q.rate)}</td><td>${t ? pc(t.share).slice(1) : '–'}</td></tr>`; }).join('')}</tbody></table></div></div></div>`;
  if (vw === 'sd') h += sdPanel(p, s) + `<div class="panel"><h3>Who sells and who buys</h3><div class="grid2 plain">${shares('Exporters', p.ex, col)}${shares('Importers', p.im, col)}</div><p class="mute small">Typical shares of world trade in the mid-2020s. Prices up to 2025 follow approximate yearly averages from public statistics; later ones are simulated.</p></div>`;
  return h;
};
const cargoAfter = () => {
  const g = G(), p = Q.PR[U.cg.id], col = SG.SEGMENTS[segOf(g, p.id)].color, m1 = g.mk.cur.m, marks = Q.marks(p.id); curve(g, p, col, $('#mc1')); balance(g, p, col);
  const pal = [col, 'var(--acc)', '#2f7fd1', '#3f8f5a', '#8a6d3b', '#8b5fb0'];
  if (marks.length > 1) SG.CH.line($('#mc4'), marks.map(([k, n], i) => ({ name: n.replace(/ \(.*/, '').replace(/, (delivered|loaded)/, '').replace('North-West Europe', 'NW Europe').replace('South-East Asia', 'SE Asia').replace('North-East Asia', 'NE Asia').replace('Middle East Gulf', 'ME Gulf').replace('Middle East and US Gulf', 'ME, US Gulf').replace('Middle East contract', 'Middle East').replace('Malaysia and Indonesia', 'SE Asia').replace('China and Korea', 'China, Korea').replace('Korea and China', 'Korea, China').replace('Puerto Bolivar', 'Colombia'), color: pal[i % pal.length], w: i ? 1.5 : 2, pts: span(g, m => m === m1 ? Q.price(g, k) : Q.month(g, k, m)) })), { band: simBand(g), h: 250, yMin: 0 });
};

// ---------- bunker fuel ----------
const FC = { vlsfo: 'var(--acc)', hsfo: '#8a6d3b', mgo: '#2f7fd1' };
const bunkerView = () => {
  const g = G(), id = U.bk.id, p = Q.PR[id], s = Q.state(g, id), B = Q.BUNKERS.map(k => [k, Q.PR[k], Q.state(g, k)]), v = g.mk.cur, sp = v.vlsfo - v.hsfo, L = U.ledgerSum(12), bill = -(L.bunkers || 0), sw = g.hedges.filter(h => h.kind === 'bunker').length, old = g.mk.cur.m < 240;
  const hubs = Q.HUBS.map(h => [h, Q.BUNKERS.map(k => Q.hub(g, h, k))]), min = [0, 1, 2].map(i => Math.min(...hubs.map(h => h[1][i])));
  const vw = U.subOf('mkbunker', [['market'], ['fuel'], ['opt']]);
  let h = head('The fuel your ships burn. Bunker prices follow crude oil and the cost of refining; fuel is usually the largest part of a voyage’s costs.') + U.subNav('mkbunker', [['market', 'Fuel market'], ['fuel', 'Price and supply'], ['opt', 'Options and drivers']], vw, 'Bunker fuel', 1);
  if (vw === 'market') h += `<div class="kpis five">${B.map(([k, q, t]) => kpi(esc(q.n), pxu(q, t.px), `${pc(t.mo)} in a month`)).join('')}${kpi('Scrubber spread', F.d(sp) + '/t', 'VLSFO less HSFO')}${kpi('Crude oil (Brent)', pxu(Q.PR.crude, Q.price(g, 'crude')), `1 t of ${old ? 'HSFO' : 'VLSFO'} costs ${(v.comp / Q.price(g, 'crude')).toFixed(1)} barrels`)}</div>
    <div class="grid2"><div class="panel"><h3>Prices by port, $ per tonne</h3><div class="tablewrap"><table class="num mini"><thead><tr><th>Port</th>${B.map(([, q]) => `<th>${esc(q.n)}</th>`).join('')}<th>Spread</th></tr></thead><tbody>${hubs.map(([h, a]) => `<tr><td>${esc(h[1])}</td>${a.map((x, i) => `<td class="${x === min[i] ? 'low' : ''}">${F.d(x)}</td>`).join('')}<td>${F.d(a[0] - a[1])}</td></tr>`).join('')}<tr class="tot"><td>World average</td>${B.map(([, , t]) => `<td>${F.d(t.px)}</td>`).join('')}<td>${F.d(sp)}</td></tr></tbody></table></div><p class="mute small">The cheapest port for each fuel is marked. Your ships pay the world average wherever they bunker.</p></div>
    <div class="panel"><h3>Your fuel bill</h3>${bill > 0 ? `<p>You spent <b>${F.m(bill)}</b> on bunkers in the last 12 months. If prices rise by 10%, the same voyages cost about <b>${F.m(bill * 0.1)}</b> a year more.</p>` : '<p>You have not bought any bunkers in the last 12 months. On time charters and container ships the charterer pays for fuel.</p>'}<p>${old ? 'Until 2020 ships burn HSFO. From 2020 a cleaner fuel (VLSFO) is required, unless a ship has a scrubber.' : `A ship with a scrubber burns HSFO and saves ${F.d(sp)} a tonne, about ${F.d(sp * 40 / 1000)}k a day for a ship using 40 tonnes.`}</p><p>A swap for the next 12 months fixes ${old && g.mk.cur.m + 12 < 240 ? 'HSFO' : 'the price'} at <b>${F.d(Q.swap(g, 1, 12))}/t</b>, against ${F.d(v.comp)} today. ${sw ? `You hold ${sw} bunker swap${sw === 1 ? '' : 's'}.` : 'You hold no bunker swaps.'}</p><button data-a="bkhedge">Hedge fuel in Finance</button></div></div>
    <div class="panel"><h3>All fuels</h3>${spans()}<div id="mb1" class="chartbox"></div></div>`;
  if (vw !== 'market') h += chips('bksel', B.map(([k, q]) => [k, esc(q.n)]), id, 'wrapc');
  if (vw === 'fuel') h += `<div class="panel" id="mkdet"><h3>${esc(p.n)}, $ per tonne</h3>${story(g, p, s)}<h4>Price and forward curve</h4><div id="mc1" class="chartbox"></div></div>${sdPanel(p, s)}`;
  if (vw === 'opt') h += `<div class="grid2"><div class="panel">${options(g, p)}</div><div class="panel">${drivers(g, p)}</div></div>`;
  return h;
};
const bunkerAfter = () => {
  const g = G(), p = Q.PR[U.bk.id], band = simBand(g), m1 = g.mk.cur.m; curve(g, p, FC[p.id], $('#mc1')); balance(g, p, FC[p.id]);
  SG.CH.line($('#mb1'), Q.BUNKERS.map(k => ({ name: Q.PR[k].n.replace(/ [\d.]+% S/, ''), color: FC[k], pts: span(g, m => k === 'vlsfo' && m < 240 ? null : m === m1 ? Q.price(g, k) : Q.month(g, k, m)) })), { band, yMin: 0, h: 240 });
};

// ---------- tonne-miles ----------
// how much is carried and how far: the number of ships a trade needs grows with both
U.tm = { seg: null }; const TW = SG.Miles;
const nm = v => F.n(v, 0) + ' nm';
const tmUnit = seg => seg === 'box' ? { v: 'million TEU a year', tm: 'bn TEU-miles', q: 'TEU' } : { v: 'Mt a year', tm: 'bn tonne-miles', q: 'tonnes' };
const tmName = k => k === 'LNG' ? 'LNG carriers' : F.cls(k);
const port = c => SG.PORTS[c] ? pn(c) : c;
// rates on impact of a change in the ships needed, before any ship is ordered, scrapped or sped up
const onRates = (g, id, m, x) => { const u = M.uOf(g, id, m), cap = M.P.cap, a = Math.min(cap, M.rateOf(u)); return Math.min(cap, M.rateOf(u * (1 + x))) / a - 1; };
const tmKeys = seg => TW.keys(seg).map(k => ({ k, id: k === 'LNG' ? 'LNG174' : k }));
// what a canal event would do now: closing or reopening the Red Sea, a dry year in Panama
const whatIf = (g, seg, m) => {
  const y = SG.yearOf(g.day), st = TW.state(g, m), out = [], red = TW.effect(SG.SCEN.redsea, Math.min(2026, y)), dry = TW.effect(SG.SCEN.canaldrought, Math.min(2026, y));
  out.push(st.red > .5 ? ['If the Red Sea reopens', k => 1 / (1 + red.days[k]) - 1] : ['If the Red Sea closes', k => red.days[k]]);
  if (st.dry < .5) out.push(['If the Panama Canal runs short of water', k => dry.days[k]]);
  return out;
};
const tmView = () => {
  const g = G(), f = U.tm; if (!f.seg) f.seg = seg0(); const seg = f.seg, m = g.mk.cur.m, m1 = Math.max(0, m - 12), un = tmUnit(seg), sim = m >= g.mk.simStart;
  const s = TW.sum(g, seg, m), o = TW.sum(g, seg, m1), ks = tmKeys(seg), plain = ks.reduce((a, { k }) => a + TW.vol(g, k, m) * TW.at(g, k, m, true).haul, 0) / s.vol, det = s.haul / plain - 1;
  const one = ks.reduce((a, { k, id }) => a + TW.vol(g, k, m) * onRates(g, id, m, .01), 0) / s.vol, ifs = whatIf(g, seg, m), dr = TW.drivers(g, seg, m), tr = TW.trades(g, seg, m), top = tr.filter(t => t.l).slice(0, 10), rest = tr.filter(t => !top.includes(t));
  const restT = rest.reduce((a, t) => a + t.t, 0), restS = rest.reduce((a, t) => a + t.st, 0), restTM = rest.reduce((a, t) => a + t.tm, 0);
  const vw = U.subOf('mktm', [['overview'], ['sizes'], ['trades']]);
  let h = head(`Tonne-miles are cargo times the distance it travels. The number of ships a trade needs grows with both, so longer voyages lift rates even when no more cargo is shipped. ${sim ? 'In the simulated market every change of distance — a closed canal, a lost supplier, a new long-haul trade — feeds into ship demand and rates.' : 'In the replayed history rates are the real ones; distances are shown here but do not change them. From the simulated years on, they drive ship demand.'}`)
    + chips('tmseg', Object.keys(SG.SEGMENTS).map(k => [k, segDot(k) + esc(SG.SEGMENTS[k].name)]), seg, 'wrapc') + U.subNav('mktm', [['overview', 'Cargo and distance'], ['sizes', 'Ship sizes'], ['trades', 'Main trades and detours']], vw, 'Tonne-miles', 1);
  if (vw === 'overview') h += `<div class="kpis five">${kpi('Cargo', `${F.n(s.vol, s.vol < 50 ? 1 : 0)}`, `${esc(un.v)}, ${pc(s.vol / o.vol - 1, 1)} on a year`)}${kpi('Average haul', nm(s.haul), `${pc(s.haul / o.haul - 1, 1)} on a year`)}${kpi('Tonne-miles', F.n(s.tm, 0), `${esc(un.tm)} a year, ${pc(s.tm / o.tm - 1, 1)} on a year`)}${kpi('Detours and diversions', Math.abs(det) < .0005 ? 'None' : pc(det, 1), 'average haul against the usual routes')}${kpi('Rates if tonne-miles rise 1%', pc(one, 0), 'at today’s fleet, before ships speed up or are ordered')}</div>`;
  if (vw === 'overview') h += `<div class="panel"><h3>Cargo, distance and tonne-miles</h3>${spans()}<div class="grid2 plain"><div><h4>Index, start of the chart = 100</h4><div id="tm1" class="chartbox"></div></div><div><h4>Average haul by ship size, nautical miles</h4><div id="tm2" class="chartbox"></div></div></div><p class="mute small">${sim ? 'The shaded part is simulated. ' : ''}Cargo volumes and distances follow approximate public figures for each trade from 2000 to 2025, measured along the same sea routes the ships use.</p></div>`;
  if (vw === 'sizes') h += `<div class="panel"><h3>Ship sizes</h3><div class="tablewrap"><table class="num stack"><thead><tr><th>Size</th><th>Cargo, ${esc(un.v)}</th><th>Average haul, nm</th><th>Haul, 1 year</th><th>Utilisation</th><th>Rates if tonne-miles +1%</th>${ifs.map(([t]) => `<th>${esc(t)}: ships needed</th><th>Rates on impact</th>`).join('')}</tr></thead><tbody>${ks.map(({ k, id }) => {
    const a = TW.at(g, k, m), b = TW.at(g, k, m1), v = TW.vol(g, k, m);
    return `<tr><td>${esc(tmName(k))}</td><td data-l="Cargo">${F.n(v, v < 50 ? 1 : 0)}</td><td data-l="Average haul, nm">${F.n(a.haul, 0)}</td><td data-l="Haul, 1 year" class="${tone(a.haul / b.haul - 1)}">${pc(a.haul / b.haul - 1, 1)}</td><td data-l="Utilisation">${(100 * M.uOf(g, id, m)).toFixed(0)}%</td><td data-l="Rates if tonne-miles +1%">${pc(onRates(g, id, m, .01), 0)}</td>${ifs.map(([t, fn]) => { const x = fn(k), r = onRates(g, id, m, x); return `<td data-l="${esc(t)}: ships needed" class="${tone(x)}">${pc(x, 1) || '0%'}</td><td data-l="Rates on impact" class="${tone(r)}">${pc(r, 0) || '0%'}</td>`; }).join('')}</tr>`;
  }).join('')}</tbody></table></div><p class="mute small">Ships needed counts sea days loaded and empty and days in port; ships of neighbouring sizes take over part of each other’s work. Rates on impact assume today’s fleet and speed: in practice ships speed up, orders follow and the effect fades over months or years. Rates are capped at ${M.P.cap} times their long-run level.</p></div>`;
  if (vw === 'trades') h += `<div class="grid2"><div class="panel"><h3>Trades with the most ${seg === 'box' ? 'TEU-miles' : 'tonne-miles'}</h3><div class="tablewrap"><table class="num stack"><thead><tr><th>Trade</th><th>Cargo</th><th>${esc(un.v.replace(' a year', ''))}</th><th>Distance, nm</th><th>Against usual route</th><th>Share</th></tr></thead><tbody>${top.map(t => `<tr><td>${esc(port(t.l))} → ${esc(port(t.d))}</td><td data-l="Cargo" class="txt">${esc(t.cargo)}</td><td data-l="Volume">${F.n(t.t, t.t < 20 ? 1 : 0)}</td><td data-l="Distance, nm">${F.n(t.nm, 0)}</td><td data-l="Against usual route" class="${tone(t.nm / t.nm0 - 1)}">${Math.abs(t.nm / t.nm0 - 1) < .005 ? 'same' : pc(t.nm / t.nm0 - 1, 0)}</td><td data-l="Share">${(100 * t.st).toFixed(0)}%</td></tr>`).join('')}<tr><td>Other trades</td><td data-l="Cargo" class="txt">many</td><td data-l="Volume">${F.n(restT, 0)}</td><td data-l="Distance, nm">${F.n(restTM / restT, 0)}</td><td data-l="Against usual route">–</td><td data-l="Share">${(100 * restS).toFixed(0)}%</td></tr></tbody></table></div><p class="mute small">Distance with cargo, averaged over the ships that take each route; share of the segment’s ${seg === 'box' ? 'TEU-miles' : 'tonne-miles'}.</p></div>
    <div class="panel"><h3>What is changing distances now</h3>${dr.length ? dr.map(x => `<div class="li"><span><b>${esc(x.sc.t)}</b><small>since ${SG.fmtMonth(x.e.d != null ? SG.monthIdx(x.e.d) : x.e.m)}</small></span><b class="${tone(x.x)}">${pc(x.x, 1)}</b></div>`).join('') + '<p class="mute small">Effect of each world event on the average haul of this segment today.</p>' : `<p class="mute">${sim ? 'No world event is changing the distances of this segment.' : 'History replays the real distances: the Red Sea has been avoided since late 2023, and the Panama Canal was short of water in 2023–24.'}</p>`}
    <h4 class="gap">Canals</h4><p>${pc(TW.canal(g, seg, m, 'red'), 0).slice(1) || '0%'} of this cargo normally passes the Suez Canal, ${pc(TW.canal(g, seg, m, 'pan'), 0).slice(1) || '0%'} goes through the Panama Canal today.${TW.state(g, m).red > .5 ? ` The Red Sea is ${TW.state(g, m).shut > .5 ? 'closed' : 'avoided by most ships'}: they sail round the Cape of Good Hope.` : ''}</p></div></div>`;
  return h;
};
const tmAfter = () => {
  const g = G(), seg = U.tm.seg, band = simBand(g), long = (U.mkSpan || '3') === 'all', st = long ? 3 : 1, m0 = span(g, m => 0, st)[0][0], ks = tmKeys(seg), b = TW.sum(g, seg, m0), col = SG.SEGMENTS[seg].color, pal = [col, 'var(--acc)', '#2f7fd1', '#3f8f5a', '#8a6d3b'];
  const pt = k => span(g, m => 100 * TW.sum(g, seg, m)[k] / b[k], st);
  SG.CH.line($('#tm1'), [{ name: 'Tonne-miles', color: col, w: 2.5, pts: pt('tm') }, { name: 'Cargo', color: '#2f7fd1', w: 1.5, pts: pt('vol') }, { name: 'Average haul', color: 'var(--acc)', w: 1.5, pts: pt('haul') }], { band, h: 230 });
  SG.CH.line($('#tm2'), ks.map(({ k }, i) => ({ name: tmName(k).replace(/ (box|product|crude|tanker)$/, ''), color: pal[i % pal.length], w: i ? 1.5 : 2, pts: span(g, m => TW.at(g, k, m).haul, st) })), { band, h: 230 });
};

// ---------- the tab ----------
const freight = U.views.markets, freightAfter = U.after.markets;
const FR = [() => freight().replace('</section>', '</section>' + nav()), freightAfter]; // freight rates, ship values, all markets and world events
const V = { freight: FR, values: FR, all: FR, events: FR, routes: [routesView, routesAfter], cargo: [cargoView, cargoAfter], bunker: [bunkerView, bunkerAfter], miles: [tmView, tmAfter], stocks: [() => U.smView(), () => U.smAfter()] };
U.views.markets = () => V[U.mkTab][0](); U.after.markets = () => V[U.mkTab][1]();
// Redrawn once a week while time runs and once a day when it stands still, so that buttons stay put under the cursor.
let n = 0;
U.keep.markets = () => { const g = G(); return ['freight', 'values', 'all', 'events'].includes(U.mkTab) ? String(++n) : JSON.stringify([U.mkTab, U.speed ? 'w' + Math.floor(g.day / 7) : g.day, g.startDay, g.name, X.events(g).length, g.hedges.length]); };
const speed = U.setSpeed; U.setSpeed = s => { speed(s); if (!s && G() && U.tab === 'markets' && !$('#game').hidden) U.render(false); };
// redraw, keep the keyboard focus and bring the chosen detail into view
const redo = (d, b, show) => {
  const s = b && `[data-a="${b.dataset.a}"]${d.k != null ? `[data-k="${d.k}"]` : ''}${d.id ? `[data-id="${d.id}"]` : ''}`; U.render(true);
  if (s) { const all = [...document.querySelectorAll('#main ' + s)], e = all.find(x => x.tagName === 'BUTTON'); if (e) e.focus({ preventScroll: true }); }
  if (show && $('#mkdet')) $('#mkdet').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
};
A.mktab = (d, b) => { U.mkTab = d.k; if (U.tab !== 'markets') U.go('markets'); else redo(d, b); };
A.mkspan = (d, b) => { U.mkSpan = d.k; redo(d, b); };
A.rtseg = (d, b) => { U.rt = { seg: d.k, reg: U.rt.reg, dir: U.rt.dir, cls: '', id: null }; redo(d, b); };
A.rtreg = (d, b) => { U.rt.reg = d.k; U.rt.id = null; redo(d, b); };
A.rtsel = (d, b) => { U.rt.id = d.id; U.sub.mkroutes = 'routes'; redo(d, b, true); };
C.rtcls = el => { U.rt.cls = el.value; U.rt.id = null; el.blur(); U.render(true); };
C.rtdir = el => { U.rt.dir = el.value; U.rt.id = null; el.blur(); U.render(true); };
// opens the routes page on one route, from anywhere
A.rtgo = d => { const r = X.get(G(), d.id); if (!r) return; U.mkTab = 'routes'; U.sub.mkroutes = 'routes'; U.rt = { seg: r.seg, reg: '', dir: 'all', cls: '', id: r.id }; if (U.modal) U.close(); U.go('markets'); if ($('#mkdet')) $('#mkdet').scrollIntoView({ block: 'start' }); };
A.cgseg = (d, b) => { U.cg.seg = d.k; U.cg.id = null; redo(d, b); };
A.cgsel = (d, b) => { U.cg.id = d.k; if ((U.sub.mkcargo || 'list') === 'list') U.sub.mkcargo = 'price'; const from = U.mkTab !== 'cargo'; if (from) { U.mkTab = 'cargo'; U.cg.seg = 'all'; } redo(d, b, true); };
A.cgexp = (d, b) => { U.cg.t = +d.k; redo(d, b); };
A.bksel = (d, b) => { U.bk.id = d.k; if ((U.sub.mkbunker || 'market') === 'market') U.sub.mkbunker = 'fuel'; const from = U.mkTab !== 'bunker'; U.mkTab = 'bunker'; redo(d, b, from); };
A.tmseg = (d, b) => { U.tm.seg = d.k; redo(d, b); };
A.bkhedge = () => { U.sub.finance = 'hedging'; U.go('finance'); const e = $('#bsqty'); if (e) e.scrollIntoView({ block: 'center' }); };
A.rtmap = d => U.mapTo({ rt: d.id }); A.rgmap = d => U.mapTo({ reg: d.k, seg: U.rt.seg });

// ---------- voyage cargoes: choose the loading region ----------
U.chReg = '';
U.regFilter = (orders, has) => {
  const regs = X.REG.map(r => [r, orders.filter(o => X.regOf(o.load) === r.id && !o.coa).length]).filter(x => x[1]); if (U.chReg && !regs.some(x => x[0].id === U.chReg)) U.chReg = '';
  return has && regs.length > 1 ? chips('chreg', [['', 'Loading anywhere', `${orders.length} cargoes`]].concat(regs.map(([r, k]) => [r.id, esc(r.name), `${k} cargo${k === 1 ? '' : 'es'}`])), U.chReg, 'wrapc') : '';
};
U.inReg = o => !U.chReg || !!o.coa || X.regOf(o.load) === U.chReg;
A.chreg = (d, b) => { U.chReg = d.k; redo(d, b); };
// how a region's rates compare with the world average, as a short note beside a cargo
U.regNote = (g, o) => { if (o.coa) return ''; const v = X.dev(g, o.cls, o.load, o.disch) - 1; return `<br><span class="small ${tone(v)}">${Math.abs(v) < 0.015 ? 'at the world average' : `${pc(Math.abs(v)).slice(1)} ${v > 0 ? 'above' : 'below'} world average`}</span>`; };
})();
