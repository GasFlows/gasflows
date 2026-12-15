// The map's ship overview (your ships and the competitors') and the filter for the fleets shown.
(function () {
const SG = window.SG, E = SG.E, M = SG.Market, R = SG.Rivals, T = SG.Traffic, S = T.S, esc = SG.CH.esc, SP = SG.SP, U = SG.U, F = U.F, A = U.A;
const G = () => U.G(), $ = s => document.querySelector(s), K = 1000, n0 = v => F.n(Math.round(v));
const when = d => F.date(Math.floor(d)), rows = a => `<dl class="facts">${a.filter(x => x && x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const unit = c => c.unit === 't' ? 't' : c.unit === 'cbm' ? 'm³' : c.unit;
const bar = (f, label) => `<span class="vbar" role="img" aria-label="${esc(label)}"><i style="width:${Math.round(f * 100)}%"></i></span>`;
// the canals on a route, or the way round the Cape
const via = rt => { const a = []; if (rt.tags.includes('suez')) a.push('the Suez Canal'); if (rt.tags.includes('panama')) a.push('the Panama Canal'); if (rt.nodes.includes('AT_CGH')) a.push('the Cape of Good Hope'); return a.join(' and '); };
const passage = (a, b, rt, f, v, d0, d1) => `<p class="vroute">${esc(F.pn(a))} <span aria-label="to">→</span> ${esc(F.pn(b))}</p>${bar(f, `${Math.round(f * 100)}% of the passage sailed`)}
  <p class="small">Sailed ${when(d0)}, due ${when(d1)}</p><p class="small">${n0(rt.nm * (1 - f))} of ${n0(rt.nm)} nm to go at ${v.toFixed(1)} knots${via(rt) ? `, via ${via(rt)}` : ''}</p>`;
const vessel = (c, o) => rows([['Built', `${o.built}, ${esc(SG.YARDS[o.yard] ? SG.YARDS[o.yard].name : o.yard)}`], ['Flag', esc(SG.FLAG[o.flag].name)], ['Deadweight', `${n0(c.dwt)} t`], ['Capacity', `${n0(c.cap)} ${unit(c)}`], ['Length × beam', `${T.SIZE[c.id]} m`], ['Speed', `${c.speed} knots`], ['Fuel at sea', `${n0(c.cons * (o.eco ? 1 : 1.12))} t a day`], ['Design', o.eco ? 'Eco' : 'Standard'], ['Market value', `about ${R.mny(o.value)}`]]);
const head = (id, name, c, colour, laden, sub, group) => {
  const i = group && group.length > 1 ? group.indexOf(id) : -1;
  const nav = i >= 0 ? `<span class="mute small" title="Ships at this spot">${i + 1} of ${group.length}</span><button class="ghost" data-a="vstep" data-k="-1" aria-label="Previous ship here">‹</button><button class="ghost" data-a="vstep" data-k="1" aria-label="Next ship here">›</button>` : '';
  return `<div class="sc-t"><b>${esc(name)}</b>${nav}<button class="ghost" data-a="unsel" aria-label="Close">×</button></div><div class="sc-h">${SP.side(c.id, colour, laden)}</div><span class="mute">${esc(c.name)} · ${esc(c.size)}</span>${sub}`;
};

// ---------- a competitor's ship ----------
const foe = (g, s) => {
  const c = SG.CLASS[s.c], box = c.seg === 'box', def = R.def(g, s.co), t = g.day, w = T.where(s, t), cargo = T.cargo(s.c, s.l, s.d), qty = `${n0(T.qty(s))} ${unit(c)}`, year = SG.yearOf(t);
  const laden = [S.LADEN, S.DISCH, S.LINER, S.CALL].includes(s.st), who = ref => { const n = T.who(g, ref); return ref && ref[0] !== 'C' ? U.coLink(g, ref, n) : esc(n || 'an undisclosed charterer'); };
  const state = { [S.BAL]: 'Sailing empty', [S.LOAD]: 'Loading', [S.LADEN]: 'Sailing with cargo', [S.DISCH]: 'Discharging', [S.DOCK]: 'In dry dock', [S.OPEN]: s.d1 - s.d0 > 25 ? 'Laid up' : 'Waiting for cargo', [S.LINER]: 'Sailing with cargo', [S.CALL]: 'Loading and discharging' }[s.st];
  let voy = `<h4>Voyage</h4><p>${state}${w.rt ? '' : ` at ${esc(F.pn(s.a))}, until about ${when(s.d1)}`}</p>`;
  if (w.rt) { const g2 = T.leg(s); voy += passage(g2[0], g2[1], w.rt, w.f, w.nm / ((s.d1 - s.d0) * 24), s.d0, s.d1); }
  const plan = box ? [] : T.plan(g, s).map(([k, p, d]) => k === 'load' ? (w.rt ? '' : `Loads at ${esc(F.pn(p))} about ${when(d)}`) : k === 'disch' ? (s.st === S.LADEN ? '' : `Discharges at ${esc(F.pn(p))} about ${when(d)}`) : '').filter(Boolean);
  if (plan.length) voy += `<p class="small">${plan.join('. ')}.</p>`;
  if (box && s.sv) { const sv = T.SERVICES[s.sv - 1]; voy += `<p class="small">${esc(sv[0])} service: ${sv[1].map(p => esc(F.pn(p))).join(', ')}.</p>`; }
  if (s.nx) voy += `<p class="small"><b>Next:</b> ${n0(T.qty({ c: s.c, q: s.nx.q }))} ${unit(c)} of ${esc(T.cargo(s.c, s.nx.l, s.nx.d))}, ${esc(F.pn(s.nx.l))} → ${esc(F.pn(s.nx.d))}, for ${who(s.nx.w)} at ${F.rate(s.nx.b, s.nx.r)}.</p>`;
  let crg = '<h4>Cargo</h4>';
  if (s.st === S.DOCK || s.st === S.OPEN) crg += '<p>None on board</p>';
  else if (box) crg += `<p>${qty} of containers, ${Math.round(s.q / 63 * 100)}% full</p>${bar(s.q / 63, `${Math.round(s.q / 63 * 100)}% full`)}`;
  else if (s.st === S.BAL) crg += `<p>None on board. Booked: ${qty} of ${esc(cargo)}</p>`;
  else crg += `<p>${s.st === S.LOAD ? 'Loading ' : ''}${qty} of ${esc(cargo)}${s.st === S.DISCH ? ', being discharged' : ''}</p>${s.st === S.LADEN ? bar(s.q / 63, `${Math.round(s.q / 63 * 100)}% full`) : ''}`;
  crg += `<p class="small">${s.tc ? `On time charter to ${who(s.tc.w)} until ${s.tc.e > t ? SG.fmtMonth(SG.monthIdx(s.tc.e)) : 'the end of this voyage'} at ${F.d(s.tc.r)}/day` : box ? "In the owner's own liner service" : s.st === S.DOCK || s.st === S.OPEN ? 'No charter at the moment' : `Voyage charter for ${who(s.w)}${s.fr ? ` at ${F.rate(s.fr.b, s.fr.r)}` : ''}`}.</p>`;
  const eco = s.y >= 2013, v = M.value(g, s.c, Math.max(0, year - s.y + 0.4), SG.clamp(91 - 1.2 * (year - s.y), 45, 91), { eco });
  return [head(s.id, T.name(g, s), c, SG.MAP.hue(s.co), laden, `<span>Owner: ${U.coLink(g, s.co, def.n)}</span>`, U.selGroup), voy, crg, `<h4>Ship</h4>${vessel(c, { built: s.y, yard: ['CN', 'KR', 'JP'][s.yd], flag: T.flag(g, s), eco, value: v })}`, ''];
};
// ---------- a ship of the player ----------
const own = (g, s) => {
  const c = SG.CLASS[s.cls], v = s.voy, L = v && v.legs[v.i], laden = s.st === 'laden' || s.st === 'disch', f = v && v.fix;
  let voy = `<h4>Voyage</h4><p>${esc(U.status(s))}</p>`;
  if (L && L.k === 'sea' && L.rt) voy += passage(L.from, L.to, L.rt, SG.clamp((g.day - L.d0) / L.days, 0, 1), L.v, L.d0, L.d0 + L.days);
  const sea = L && L.k === 'sea' ? L : v && v.legs.find((x, i) => i > v.i && x.k === 'sea' && x.laden);
  const crg = `<h4>Cargo</h4><p>${f && f.cargo ? `${laden ? '' : 'Booked: '}${f.qty ? `${n0(f.qty)} ${unit(c)} of ` : ''}${esc(f.cargo)}` : laden && sea ? `${esc(T.cargo(s.cls, sea.from, sea.to))}, for the charterer` : 'None on board'}</p>${U.empText(s) ? `<p class="small">${esc(U.empText(s))}.</p>` : ''}`;
  return [head(s.id, s.name, c, g.livery, laden, `<span>Your ship${s.own === 'tcin' ? ', chartered in' : ''}</span>`, null), voy, crg, `<h4>Ship</h4>${vessel(c, { built: SG.yearOf(s.built), yard: s.yard, flag: s.flag, eco: s.eco, value: E.value(g, s) / 1e6 })}`,
    `<div class="row"><button data-a="ship" data-id="${s.id}">Manage</button>${c.basis !== 'tc' ? `<button data-a="employ" data-id="${s.id}">Cargoes</button>` : `<button data-a="employtc" data-id="${s.id}">Charters</button>`}</div>`];
};
// Redraws only the parts that changed, so that buttons and the scroll position survive while time runs.
let last = [];
U.shipCard = () => {
  const el = $('#shipcard'), g = G(); if (!el || !g) return; const id = U.selShip, s = id == null ? null : typeof id === 'string' ? T.find(g, id) : E.ship(g, id);
  if (!s || s.hid) { el.hidden = true; el.dataset.id = ''; return; }
  const parts = typeof id === 'string' ? foe(g, s) : own(g, s);
  if (el.dataset.id !== String(id) || !el.children.length) { el.innerHTML = parts.map(() => '<section></section>').join(''); el.dataset.id = id; last = []; el.hidden = false; el.scrollTop = 0; }
  parts.forEach((h, i) => { if (last[i] !== h) { el.children[i].innerHTML = h; el.children[i].hidden = !h; last[i] = h; } });
};
// a ship was clicked: the overview opens on the side of the map where it does not cover her
U.pickShip = (id, hit) => {
  U.selShip = id; U.selGroup = hit ? hit.group : null; const el = $('#shipcard'), m = U.map;
  if (el && m && hit) { const narrow = m.w < 620; el.classList.toggle('right', !narrow && hit.x < m.w / 2); if (narrow) { const [lo, la] = m.inv(hit.x, hit.y); m.lon0 = lo; m.lat0 = la - m.h * 0.3 / m.k; } }
  U.shipCard();
};
A.vstep = d => { const a = (U.selGroup || []).filter(id => T.find(G(), id)); if (!a.length) return; U.selGroup = a; U.selShip = a[(a.indexOf(U.selShip) + +d.k + a.length) % a.length]; if (U.map) U.map.sel = U.selShip; U.shipCard(); const b = document.querySelector(`#shipcard [data-a=vstep][data-k="${d.k}"]`); if (b) b.focus(); };

// ---------- which fleets the map shows ----------
// off: segments hidden, co: one company only, reg: ships trading with a region, rt: ships on one main route
U.mf = { off: new Set(), co: null, reg: '', rt: '' };
const X = SG.Routes;
const apply = () => {
  const m = U.map, f = U.mf, g = G(); if (!m) return; const r = f.rt && X.get(g, f.rt);
  m.off = f.off; m.co = f.co; m.flt = f.co || !(r || f.reg) ? null : s => X.match(s, f.reg, r);
  m.line = r && !f.co ? SG.MAP.lineOf(routeOf(g, r)) : null; m.mark = f.co ? null : r ? p => p === r.load || p === r.disch : f.reg ? p => X.regOf(p) === f.reg : null; m.frev++;
};
const routeOf = (g, r) => { const c = SG.CLASS[r.cls]; return SG.route(r.load, r.disch, { suez: c.suez, panama: E.panamaOk(g, c), avoid: new Set(E.defaultAvoid(g)) }) || SG.route(r.load, r.disch, { suez: true, panama: true }); };
const shown = g => { const f = U.mf, r = f.rt && X.get(g, f.rt); let n = 0; for (const s of T.get(g).all) if (!s.hid && !f.off.has(SG.CLASS[s.c].seg) && X.match(s, f.reg, r)) n++; return n; };
U.mapFilter = () => {
  const el = $('#mapflt'), g = G(); if (!el) return; const f = U.mf; if (f.co && !R.co(g, f.co)) f.co = null; if (f.rt && !X.get(g, f.rt)) f.rt = ''; apply();
  const segs = Object.entries(SG.SEGMENTS).filter(([k]) => !f.off.has(k)), r = f.rt && X.get(g, f.rt), q = r && X.quote(g, r);
  el.innerHTML = f.co ? `<span class="mfco">${esc(R.name(g, f.co))}: ${F.n((T.get(g).f[f.co] || []).length)} ships</span><button data-a="mapco" data-id="">Show all competitors</button>`
    : `<button data-a="mapseg" data-k="all" aria-pressed="${f.off.size === 0}">All competitors</button>${Object.entries(SG.SEGMENTS).map(([k, v]) => `<button data-a="mapseg" data-k="${k}" aria-pressed="${!f.off.has(k)}"><i style="background:${SG.MAP.segCol(k)}"></i>${v.short}</button>`).join('')}<span class="mfsel"><select id="mapreg" data-c="mapreg" aria-label="Region shown on the map"><option value="">All regions</option>${X.REG.map(x => `<option value="${x.id}" ${f.reg === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
    <select id="maprt" data-c="maprt" aria-label="Main route shown on the map"><option value="">All routes</option>${segs.map(([k, v]) => { const a = X.list(g, k).filter(x => X.touches(x, f.reg)); return a.length ? `<optgroup label="${esc(v.name)}">${a.map(x => `<option value="${x.id}" ${f.rt === x.id ? 'selected' : ''}>${esc(F.pn(x.load))} → ${esc(F.pn(x.disch))}, ${esc(x.cargo)} (${esc(F.cls(x.cls))})</option>`).join('')}</optgroup>` : ''; }).join('')}</select></span>${f.reg || r ? `<span class="mfco">${q ? `${esc(X.fmt(q.basis, q.rate))} · ` : ''}${F.n(shown(g))} competitors’ ships</span>${r ? `<button data-a="rtgo" data-id="${r.id}">Route details</button>` : ''}<button data-a="mapclear">Clear</button>` : ''}`;
};
// "All" switches everything on, or off when everything is on
A.mapseg = d => { U.mf.back = null; const f = U.mf, all = Object.keys(SG.SEGMENTS); if (d.k === 'all') f.off = new Set(f.off.size ? [] : all); else f.off.has(d.k) ? f.off.delete(d.k) : f.off.add(d.k); if (f.rt) { const r = X.get(G(), f.rt); if (r && f.off.has(r.seg)) f.rt = ''; } U.mapFilter(); const b = document.querySelector(`#mapflt [data-k="${d.k}"]`); if (b) b.focus(); };
const pickMap = el => { const id = el.id; U.selShip = null; if (U.map) U.map.sel = null; U.shipCard(); U.mapFilter(); const e = document.getElementById(id); if (e) e.focus(); if (e) e.blur(); };
U.C.mapreg = el => { const f = U.mf, r = f.rt && X.get(G(), f.rt); f.reg = el.value; if (r && !X.touches(r, f.reg)) f.rt = ''; pickMap(el); };
U.C.maprt = el => { U.mf.rt = el.value; pickMap(el); frameMap(); };
A.mapclear = () => { const f = U.mf; f.reg = ''; f.rt = ''; if (f.back) { f.off = f.back; f.back = null; } U.mapFilter(); }; // also shows the segments again that "Show on map" had hidden
// puts the chosen route or region into view
const frameMap = () => {
  const m = U.map, g = G(), f = U.mf, r = f.rt && X.get(g, f.rt); if (!m || !(r || f.reg)) return;
  const pts = r ? SG.MAP.lineOf(routeOf(g, r)) : Object.values(SG.PORTS).filter(p => X.regOf(p.id) === f.reg).map(p => [p.lat, p.lon]), la = pts.map(p => p[0]), lo = pts.map(p => p[1]);
  let a = Math.min(...lo), b = Math.max(...lo); if (!r && b - a > 180) { const w = lo.map(x => x < 0 ? x + 360 : x); a = Math.min(...w); b = Math.max(...w); }
  const c = Math.min(...la), e = Math.max(...la); m.k = SG.clamp(Math.min(m.w / ((b - a) * 1.2 + 14), m.h * 0.75 / ((e - c) * 1.15 + 10)), 1.2, r ? 14 : 4.5); m.center((c + e) / 2 + m.h * 0.06 / m.k, (a + b) / 2); m.frev++;
};
// from the Markets pages to the map
U.mapTo = o => {
  const f = U.mf, r = o.rt && X.get(G(), o.rt), seg = r ? r.seg : o.seg; f.co = null; f.reg = o.reg || ''; f.rt = r ? r.id : ''; if (seg) { f.back = f.back || f.off; f.off = new Set(Object.keys(SG.SEGMENTS).filter(k => k !== seg)); } U.selShip = null; U.go('bridge'); requestAnimationFrame(frameMap);
};
A.mapco = d => { U.mf.co = d.id || null; U.mf.reg = ''; U.mf.rt = ''; U.selShip = null; if (U.modal) U.close(); if (U.tab !== 'bridge') U.go('bridge'); else { if (U.map) U.map.sel = null; U.shipCard(); } if (U.map && d.id) U.map.fit(); U.mapFilter(); };
})();
