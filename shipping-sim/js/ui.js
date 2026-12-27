// Interface core: boot, game loop, header, tabs, Bridge, Fleet, ship management and Chartering.
(function () {
const SG = window.SG, E = SG.E, M = SG.Market, esc = SG.CH.esc, SP = SG.SP, LK = SG.LK;
const $ = s => document.querySelector(s);
const U = SG.U = { tab: 'bridge', speed: 0, acc: 0, dirty: true, lastRender: 0, map: null, chShip: null, chTab: 'voy', mkCls: null, snpSeg: 'all', newsF: 'all', modal: null, neg: null, nb: { cls: 'KMAX', yard: 'KR', sched: 'std', fin: 'bank', supervision: 'standard' } };
const SPEEDS = [0, 1, 4, 12, 30];
let G = null;
U.G = () => G;
U.setG = g => { G = g; U.selShip = null; if (U.mf) { U.mf.co = null; U.mf.reg = ''; U.mf.rt = ''; } if (U.rt) U.rt = { seg: null, reg: '', dir: 'all', cls: '', id: null }; U.chReg = ''; if (U.cg) U.cg.id = null; }; // nothing selected or filtered carries over to another game

// ---------- formatting ----------
const F = U.F = {
  m: v => (v < 0 ? '−' : '') + '$' + (Math.abs(v) / 1e6).toFixed(Math.abs(v) >= 1e9 ? 0 : 1) + 'm',
  k: v => (v < 0 ? '−' : '') + '$' + Math.round(Math.abs(v) / 1e3).toLocaleString('en-US') + 'k',
  d: v => (v < 0 ? '−' : '') + '$' + Math.round(Math.abs(v)).toLocaleString('en-US'),
  n: (v, dp = 0) => v.toLocaleString('en-US', { maximumFractionDigits: dp, minimumFractionDigits: dp }),
  p: v => Math.round(v * 100) + '%',
  date: d => SG.fmtDate(Math.round(d)),
  pn: id => id ? SG.PORTS[id].name : 'sea',
  rate: (basis, v) => E.fmtRate(basis, v),
  cls: id => SG.CLASS[id].name,
};
const yrs = y => y >= 1 ? `${y} yr${y > 1 ? 's' : ''}` : `${Math.round(y * 12)} mo`;
U.yrs = yrs;

// ---------- persistence ----------
const KEY = 'bluewater-save-v1', SLOTS = 'bluewater-slots-v1';
U.store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };
// A game of several decades takes 1 to 4 MB, and browsers keep about 5 MB for a page, so saves are packed (LZW, 15 bits a
// character). The monthly save stays plain while there is room, because packing takes a moment.
const PACKED = 'LZ1:';
U.pack = s => {
  const out = [], N = s.length; let buf = 0, n = 0, dict = new Map(), next = 258, w = 9, cur = -1;
  const put = (v, k) => { while (k > 0) { const t = Math.min(k, 15 - n); buf = (buf << t) | ((v >> (k - t)) & ((1 << t) - 1)); n += t; k -= t; if (n === 15) { out.push(buf + 32); buf = n = 0; } } };
  for (let i = 0; i < N; i++) {
    const c = s.charCodeAt(i);
    if (c > 255) { if (cur >= 0) { put(cur, w); if (++next > (1 << w)) w++; } put(256, w); put(c, 16); cur = -1; continue; } // the code counts, so that both sides stay in step
    if (cur < 0) { cur = c; continue; }
    const key = cur * 256 + c, hit = dict.get(key);
    if (hit !== undefined) { cur = hit; continue; }
    put(cur, w); dict.set(key, next++); cur = c;
    if (next > (1 << w)) w++;
    if (next >= 65000) { put(cur, w); put(257, w); dict = new Map(); next = 258; w = 9; cur = -1; }
  }
  if (cur >= 0) put(cur, w);
  if (n) out.push((buf << (15 - n)) + 32);
  let t = PACKED + N + ':'; for (let i = 0; i < out.length; i += 8192) t += String.fromCharCode.apply(null, out.slice(i, i + 8192));
  return t;
};
U.unpack = t => {
  if (!t || !t.startsWith(PACKED)) return t;
  let p = t.indexOf(':', PACKED.length), n = 0, buf = 0, len = 0; const N = +t.slice(PACKED.length, p), out = [];
  const get = k => { let v = 0; while (k > 0) { if (!n) { buf = t.charCodeAt(++p) - 32; n = 15; } const q = Math.min(k, n); v = (v << q) | ((buf >> (n - q)) & ((1 << q) - 1)); n -= q; k -= q; } return v; };
  let dict = [], next = 258, w = 9, prev = null;
  while (len < N) {
    const c = get(w);
    if (c === 256) { const s = String.fromCharCode(get(16)); out.push(s); len++; if (prev !== null) next++; prev = null; continue; }
    if (c === 257) { dict = []; next = 258; w = 9; prev = null; continue; }
    const s = c < 256 ? String.fromCharCode(c) : dict[c] !== undefined ? dict[c] : prev + prev[0];
    out.push(s); len += s.length;
    // the packer is always one entry ahead of what can be known here
    if (prev !== null) dict[next++] = prev + s[0];
    prev = s;
    if (next + 1 > (1 << w)) w++;
  }
  return out.join('');
};
// how the last automatic save went: false when the browser had no room for it
U.autosave = () => {
  if (!G || G.over) return;
  const s = JSON.stringify(G), ok = U.store.set(KEY, s) || U.store.set(KEY, U.pack(s));
  if (!ok && U.saveOk !== false) U.toast('The game is not being saved', 'This browser has no room for the automatic save. Open the Menu, use Copy current game and keep the text somewhere safe, or overwrite a save slot with a younger game.');
  U.saveOk = ok;
};
U.slots = () => { try { return JSON.parse(U.store.get(SLOTS) || '[]'); } catch (e) { return []; } };

// white is the standard display; the choice is kept outside the save, for this browser
const LOOKKEY = 'bluewater-display-v1';
U.display = d => { if (d) U.store.set(LOOKKEY, d); document.documentElement.dataset.look = d || (U.store.get(LOOKKEY) === 'dark' ? 'dark' : 'light'); if (U.map) U.map.colAge = 0; };
U.display();

// ---------- boot ----------
U.start = data => {
  const saved = data && data.G ? data.G : null;
  if (saved) { G = saved; U.enter(); } else U.showSetup();
  requestAnimationFrame(frame);
};
U.showSetup = () => {
  $('#game').hidden = true; $('#setup').hidden = false; U.setSpeed(0);
  const has = !!U.store.get(KEY);
  $('#continue').hidden = !has;
  $('#hero').innerHTML = '';
  $('#cname').value ||= 'Bluewater Shipping'; LK.ed = { ...LK.start($('#cname').value), name: $('#cname').value, cls: 'VLCC', change: null };
  $('#lkpanels').innerHTML = LK.panels(); LK.redraw();
  U.setupMode();
};
// markets are simulated unless the player ticks the history mode; each mode keeps its own start year
const setupYr = { sim: SG.Y1 + 1, hist: 2005 }, setupMode = () => $('#shist').checked ? 'hist' : 'sim';
U.setupMode = () => { const y = $('#syear'), m = setupMode(); y.max = m === 'hist' ? SG.Y1 : SG.Y1 + 1; y.value = setupYr[m]; U.setupPreview(); };
U.setupPreview = () => {
  const yr = +$('#syear').value, seg = $('#sstart').value, cap = +$('#scap').value * 1e6;
  $('#syearv').textContent = yr; $('#shqnote').textContent = SG.hqText(SG.HQ[$('#shq').value]);
  const mode = setupMode(); setupYr[mode] = yr;
  const ev = SG.EVENTS.filter(e => +e[0].slice(0, 4) >= yr).slice(0, 3).map(e => esc(e[0].slice(0, 4) + ': ' + e[1])).join(' · ');
  $('#snote').innerHTML = mode === 'hist' ? `Markets replay the real cycle from ${yr} ${ev ? `(${ev})` : ''}, then develop freely from 2026.` : `Booms, busts and world events are different in every game.`;
  if (seg !== 'none') {
    const tmp = E.newGame({ name: 'x', year: yr, mode, capital: cap, seed: 1 }), p = E.starterPlan(tmp, seg, cap), name = esc(F.cls(E.starterCls(tmp, seg)));
    $('#snote').innerHTML += p ? ` Starter fleet: ${p.ages.length === 2 ? 'two' : 'one'} second-hand ${name} ${p.ages.length === 2 ? 'ships' : 'ship'} (${p.ages.join(' and ')} years old) for about ${F.m(p.cost)}, about half bank-financed.` : ` <b>${name} ships are too expensive for this capital</b>: choose more capital or another starting fleet, or start with none.`;
  }
  LK.ed.cls = seg === 'none' ? 'VLCC' : E.starterCls({ day: SG.dayOf(yr, 0, 1) }, seg); LK.preview();
};
U.newGame = () => {
  const name = ($('#cname').value || 'Bluewater Shipping').trim().slice(0, 40);
  const yr = +$('#syear').value, mode = setupMode(), cap = +$('#scap').value * 1e6, seed = (+$('#sseed').value || Math.floor(Math.random() * 1e9)) >>> 0;
  G = E.newGame({ name, year: yr, mode, capital: cap, seed, evRate: +$('#sev').value, hq: $('#shq').value });
  LK.set(G, LK.ed.look, LK.ed.logo);
  const seg = $('#sstart').value, got = seg !== 'none' && E.starter(G, seg);
  U.enter(); U.toast('Welcome aboard', got ? `Your ${G.ships.length === 1 ? 'ship is' : 'ships are'} open for employment: fix ${G.ships.length === 1 ? 'her' : 'them'} in Chartering, then press play.` : 'Buy ships in S&P, charter some in, or order newbuildings. Press play when ready.');
};
U.brand = () => { $('#hlogo').innerHTML = LK.flag(LK.logo(G)); };
U.enter = () => {
  $('#setup').hidden = true; $('#lkpanels').innerHTML = ''; $('#game').hidden = false; $('#hname').textContent = G.name; U.brand();
  U.map = null; U.tab = U.tab || 'bridge'; U.render(true);
};
window.claude?.hot?.snapshot?.(() => ({ G }));

// ---------- loop ----------
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.25, (now - lastT) / 1000); lastT = now;
  if (G && !G.over && U.speed && !U.modal) {
    U.acc += dt * SPEEDS[U.speed];
    let n = 0; const m0 = G.mk.cur.m;
    while (U.acc >= 1 && n < 45) { E.step(G); U.acc -= 1; n++; if (G.pauseReq || G.over) break; }
    if (n) U.dirty = true;
    if (G.mk.cur.m !== m0) U.autosave();
    if (G.pauseReq) { G.pauseReq = false; U.acc = 0; U.setSpeed(0); const a = G.decisions.length ? G.decisions[G.decisions.length - 1] : G.alerts[0]; if (a) U.toast(a.t, a.x); }
    if (G.over) { U.setSpeed(0); U.gameOver(); }
  }
  if (G && U.tab === 'bridge' && U.map && !$('#game').hidden) SG.MAP.draw(U.map, G, G.day + (U.speed && !U.modal ? Math.min(0.999, U.acc) : 0));
  if (G && U.dirty && now - U.lastRender > (U.speed ? 350 : 50)) { U.renderLive(); U.lastRender = now; U.dirty = false; }
  requestAnimationFrame(frame);
}
U.setSpeed = sp => { U.speed = sp; document.querySelectorAll('.spd').forEach(b => b.setAttribute('aria-pressed', +b.dataset.s === sp ? 'true' : 'false')); };

// ---------- rendering ----------
const editing = () => { const a = document.activeElement; return a && a.closest && a.closest('#main') && /INPUT|SELECT|TEXTAREA/.test(a.tagName); };
U.renderLive = () => {
  U.header();
  if (U.modal && U.modalLive) U.modalLive();
  if (editing()) return;
  if (U.tab === 'bridge') U.bridgeSide(); else U.render(false);
};
U.header = () => {
  $('#hdate').textContent = F.date(G.day);
  $('#hcash').textContent = F.m(G.co.cash); $('#hcash').classList.toggle('neg', G.co.cash < 0);
  $('#hnav').textContent = F.m(E.nav(G));
  $('#hwealth').textContent = F.m(E.wealth(G));
  // market strip under the header: one benchmark ship per market, then fuel, money and scrap
  const mk = G.mk.cur, tick = ['CAPE', 'VLCC', 'MR', 'VLGC', 'LNG174', 'NPMX'].filter(id => mk[id]).map(id => { const p = M.c(G, id, 'spot', mk.m - 1) || mk[id].spot, ch = Math.round((mk[id].spot / p - 1) * 100); return `<span>${esc(F.cls(id))}: <b>${F.d(mk[id].spot * 1000)}/day</b> <span class="${ch < 0 ? 'neg' : 'pos'}">(${ch < 0 ? '−' : '+'}${Math.abs(ch)}%)</span></span>`; }).join('') + `<span>Bunkers: <b>${F.d(mk.comp)}/t</b></span><span>LIBOR: <b>${mk.libor.toFixed(2)}%</b></span><span>Scrap: <b>${F.d(mk.scrap)}/LDT</b></span>`;
  if (tick !== U.tick) { U.tick = tick; $('#ticker').innerHTML = '<span>Spot market</span>' + tick; }
  const n = G.decisions.length; const b = $('#tab-bridge .badge'); b.textContent = n || ''; b.hidden = !n;
};
const TABS = ['bridge', 'fleet', 'charter', 'liner', 'snp', 'nb', 'markets', 'types', 'rank', 'finance', 'company', 'news'];
U.views = {};
U.render = (force) => {
  if (!G) return;
  U.header();
  for (const t of TABS) $('#tab-' + t).setAttribute('aria-selected', t === U.tab ? 'true' : 'false');
  const main = $('#main');
  if (U.tab === 'bridge') { U.shown = null; if (force || !$('#map')) U.bridge(); else U.bridgeSide(); return; }
  U.map = null;
  const v = U.views[U.tab]; if (!v) return;
  // views that name a key are only redrawn when it changes
  const key = U.keep && U.keep[U.tab] ? U.tab + U.keep[U.tab]() : null;
  if (!force && key && key === U.shown) return;
  U.shown = key;
  const y = window.scrollY;
  main.innerHTML = v();
  if (U.after[U.tab]) U.after[U.tab]();
  if (SG.FH) SG.FH.after(); // keep an open KPI figure on its redrawn light
  // on narrow screens the sub-tab bars scroll sideways: keep the chosen one in view
  for (const n of main.querySelectorAll('nav.sub')) { const b = n.querySelector('[aria-pressed=true]'); if (!b || n.scrollWidth <= n.clientWidth) continue; const r = b.getBoundingClientRect(), o = n.getBoundingClientRect(); if (r.left < o.left || r.right > o.right) n.scrollLeft += r.left - o.left - 16; }
  if (!force) window.scrollTo(0, y);
};
U.after = {};
// ---------- sub-tabs: each main tab shows one group of panels at a time ----------
U.sub = {};
U.subOf = (tab, items, def) => { const k = U.sub[tab]; return items.some(i => i[0] === k) ? k : def && items.some(i => i[0] === def) ? def : items[0][0]; };
U.subNav = (tab, items, cur, label, lvl2) => `<nav class="sub scroll subtabs${lvl2 ? ' sub2' : ''}" aria-label="${esc(label)}">${items.map(([k, l, n]) => `<button data-a="subtab" data-t="${tab}" data-k="${k}" aria-pressed="${cur === k}">${l}${n ? ` <small>${n}</small>` : ''}</button>`).join('')}</nav>`;
U.go = (tab, opts = {}) => { if (SG.FH) SG.FH.hide(); U.tab = tab; Object.assign(U, opts); U.render(true); window.scrollTo(0, 0); };

// ---------- shared bits ----------
const status = s => {
  if (s.st === 'sold') return `Sold, handover about ${F.date(E.saleDue(G, s))}`;
  if (s.st === 'scrapping') return 'Sold for recycling';
  if (s.st === 'layup') return `Laid up (${s.layup}) at ${F.pn(s.port)}`;
  const v = s.voy, L = v && v.legs[v.i];
  let t;
  if (!v || !L) t = `Open at ${F.pn(s.port)}`;
  else if (L.k === 'sea') t = `${L.laden ? 'Laden' : 'Ballast'} to ${F.pn(L.to)}, ETA ${F.date(L.d0 + L.days)}`;
  else t = ({ load: 'Loading at ', disch: 'Discharging at ', dock: 'Dry dock at ', call: 'In port at ', line: 'Loading and discharging at ', wait: 'Waiting at ' }[L.op] || 'At ') + F.pn(L.at) + (L.op === 'load' && L.early && G.day < L.d0 + L.early ? ' (waiting for laycan)' : '') + (L.op === 'dock' ? ' until ' + F.date(L.d0 + L.days) : '');
  if (s.offUntil > G.day) t += ' · off-hire';
  return t;
};
const empText = s => {
  const e = s.emp;
  let t = '';
  if (!e) t = s.st === 'idle' ? 'No employment' : s.voy && s.voy.kind === 'ballast' ? 'Repositioning' : s.voy && s.voy.kind === 'dock' ? 'Technical off-hire' : '';
  else if (e.type === 'spot' || e.type === 'coa') { const f = s.voy && s.voy.fix; t = f ? `${e.type === 'coa' ? 'COA' : 'Voyage charter'}: ${f.cargo} for ${f.ch} at ${F.rate(f.basis, f.rate)}` : 'Spot'; }
  else if (e.type === 'tc' || e.type === 'bb') t = `${e.type === 'bb' ? 'Bareboat' : 'Time charter'} to ${e.ch} until ${F.date(e.end)}: ${e.t && e.t.h !== 'fixed' ? SG.CP.describe(e.t, true) + `, now ${F.d(e.rate)}/day` : F.d(e.rate) + '/day'}${e.t && e.t.hhw ? ', hell and high water' : ''}${e.t && e.t.opt && !e.optDone ? `, charterer's option ${yrs(e.t.opt.yrs)} at ${F.d(e.t.opt.rate)}` : ''}`;
  else if (e.type === 'line') { const l = SG.LN.of(G, s), n = SG.LN.onboard(s); t = l ? `${l.name}${n > 1 ? `, ${F.n(Math.round(n))} TEU on board` : ''}${e.leave ? ', leaving the line' : ''}` : ''; }
  else if (e.type === 'pool') t = `${SG.CLASS[s.cls].name} pool${e.end ? ', leaving ' + F.date(e.end) : ''}`;
  if (s.pendingFix) t += (t ? ' · ' : '') + 'new fixture on subjects';
  if (s.nextFix) t += (t ? ' · ' : '') + `next: ${s.nextFix.o.cargo} ${F.pn(s.nextFix.o.load)} → ${F.pn(s.nextFix.o.disch)}`;
  if (s.forSale) t += ' · listed for sale';
  return t;
};
U.status = status; U.empText = empText;
const condBar = v => `<span class="bar" title="Condition ${Math.round(v)}%"><i style="width:${Math.round(v)}%;background:${v > 75 ? 'var(--good)' : v > 55 ? 'var(--warn)' : 'var(--bad)'}"></i></span>`;
U.condBar = condBar;
const segDot = seg => `<i class="dot" style="background:${SG.SEGMENTS[seg].color}"></i>`;
U.segDot = segDot;
const sel = (id, opts, cur, extra = '') => `<select id="${id}" ${extra}>${opts.map(([v, l, dis]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''} ${dis ? 'disabled' : ''}>${esc(l)}</option>`).join('')}</select>`;
U.sel = sel;
const activeShips = () => G.ships.filter(s => s.st !== 'sold' && s.st !== 'scrapping');

// ---------- toasts & modal ----------
U.toast = (t, x) => {
  const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = `<b>${esc(t)}</b><span>${esc(x || '')}</span>`;
  $('#toasts').prepend(el); setTimeout(() => el.classList.add('out'), 6500); setTimeout(() => el.remove(), 7200);
  while ($('#toasts').children.length > 4) $('#toasts').lastChild.remove();
};
U.open = (html, live) => { U.modal = true; U.modalLive = live || null; $('#mbox').innerHTML = html; $('#modal').hidden = false; const f = $('#mbox').querySelector('[autofocus]'); if (f) f.focus(); };
U.close = () => { U.modal = null; U.modalLive = null; U.neg = null; U.shipOpen = null; $('#modal').hidden = true; $('#mbox').innerHTML = ''; U.dirty = true; U.render(false); };

// ---------- Bridge ----------
U.bridge = () => {
  $('#main').innerHTML = `<section class="bridge"><div class="mapwrap"><canvas id="map" aria-label="World map with your fleet and the competitors' ships"></canvas>
    <div id="mapflt" class="mapflt" role="group" aria-label="Competitors shown on the map"></div>
    <div class="mapctl"><button data-a="zoom" data-f="1.4" aria-label="Zoom in">+</button><button data-a="zoom" data-f="0.7" aria-label="Zoom out">−</button><button data-a="zoom" data-f="0" aria-label="Reset view">⤢</button></div>
    <div id="shipcard" class="shipcard" hidden></div></div><aside id="bside" class="bside"></aside></section><section id="bnews" class="panel"></section>`;
  U.map = SG.MAP.create($('#map'), U.pickShip);
  if (U.selShip) U.map.sel = U.selShip;
  U.mapFilter();
  U.bridgeSide(); U.shipCard();
};
U.bridgeSide = () => {
  const el = $('#bside'); if (!el) return;
  const nav = E.nav(G), fv = E.fleetValue(G), debt = E.debt(G);
  const L12 = U.ledgerSum(12), net = U.netOf(L12);
  const act = activeShips(), employed = act.filter(s => s.emp || (s.voy && s.voy.kind !== 'ballast') || s.st === 'layup').length;
  let h = '';
  if (G.decisions.length) h += `<div class="decs">${G.decisions.map(d => `<div class="dec"><b>${esc(d.t)}</b><p>${esc(d.x)}</p>${d.o.map(o => `<button data-a="decide" data-id="${d.id}" data-o="${o[0]}"><span>${esc(o[1])}</span><small>${esc(o[2])}</small></button>`).join('')}<small class="mute">Default if no answer by ${F.date(d.due)}: ${esc(d.o[d.o.length - 1][1])}</small></div>`).join('')}</div>`;
  h += `<div class="kpis"><div><span>Net asset value</span><b>${F.m(nav)}</b></div><div><span>Fleet value</span><b>${F.m(fv)}</b></div><div><span>Debt</span><b>${F.m(debt)}</b></div><div><span>Profit, 12 months</span><b class="${net < 0 ? 'neg' : 'pos'}">${F.m(net)}</b></div><div><span>Ships employed</span><b>${employed}/${act.length}</b></div><div><span>Reputation</span><b>${Math.round(G.co.rep)}</b></div><div><span>Customer satisfaction</span><b>${Math.round(SG.BR.sat(G))}</b></div><div><span>Brand</span><b>${Math.round(SG.BR.total(G))}</b></div></div>`;
  const open = act.filter(s => s.st === 'idle' && !s.voy && !s.pendingFix);
  if (open.length) h += `<div class="panel tight"><h3>Open ships</h3>${open.map(s => `<div class="li"><span>${segDot(SG.CLASS[s.cls].seg)}<b>${esc(s.name)}</b> <span class="mute">at ${esc(F.pn(s.port))}</span></span><button data-a="${SG.CLASS[s.cls].basis === 'tc' ? 'employtc' : 'employ'}" data-id="${s.id}">Employ</button></div>`).join('')}</div>`;
  E.pruneAlerts(G);
  if (G.alerts.length) h += `<div class="panel tight"><h3>Alerts</h3>${G.alerts.slice(0, 5).map(a => `<div class="li alert"><span><b>${esc(a.t)}</b><small>${F.date(a.d)} · ${esc(a.x)}</small></span><button class="ghost" data-a="dismiss" data-id="${a.id}" aria-label="Dismiss">×</button></div>`).join('')}</div>`;
  h += U.scenPanel(G, false) + U.lineBrief(G);
  // market pulse
  const mine = [...new Set(act.map(s => s.cls))];
  const show = (mine.length ? mine : ['CAPE', 'VLCC', 'MR', 'VLGC', 'LNG174', 'NPMX']).slice(0, 7);
  h += `<div class="panel tight"><h3>Market pulse</h3><table class="mini"><thead><tr><th>Class</th><th>Spot $/day</th><th>1-yr TC</th><th>1 month</th></tr></thead><tbody>${show.map(id => { const q = G.mk.cur[id], prev = M.c(G, id, 'spot', G.mk.cur.m - 1) || q.spot, ch = q.spot / prev - 1; return `<tr><td>${segDot(SG.CLASS[id].seg)}${esc(F.cls(id))}</td><td>${F.d(q.spot * 1000)}</td><td>${F.d(q.tc1 * 1000)}</td><td class="${ch >= 0 ? 'pos' : 'neg'}">${ch >= 0 ? '▲' : '▼'}${Math.abs(ch * 100).toFixed(0)}%</td></tr>`; }).join('')}</tbody></table><p class="mute small">Bunkers ${F.d(G.mk.cur.comp)}/t · LIBOR ${G.mk.cur.libor.toFixed(2)}% · scrap ${F.d(G.mk.cur.scrap)}/LDT</p></div>`;
  // upcoming
  const up = [];
  for (const s of act) if (s.own !== 'tcin') { const d = E.nextDock(G, s); if (d - G.day < 180) up.push([d, `${s.name}: special survey due`]); if (s.emp && s.emp.end && s.emp.end - G.day < 90 && s.emp.end > G.day) up.push([s.emp.end, `${s.name}: ${s.emp.type === 'pool' ? 'leaves pool' : 'redelivery'}`]); }
  for (const n of G.nbs) up.push([n.deliv, `${F.cls(n.cls)} newbuilding delivery`]);
  for (const l of G.loans) if (l.end - G.day < 365) up.push([l.end, `${l.lender}: ${F.m(l.bal)} due`]);
  if (up.length) h += `<div class="panel tight"><h3>Coming up</h3>${up.sort((a, b) => a[0] - b[0]).slice(0, 6).map(([d, t]) => `<div class="li"><span>${esc(t)}</span><span class="mute">${F.date(d)}</span></div>`).join('')}</div>`;
  el.innerHTML = h;
  const nw = $('#bnews'); if (nw) nw.innerHTML = `<h3>Latest news</h3><div class="news">${G.news.slice(0, 8).map(U.newsItem).join('')}</div>`;
  U.shipCard();
};
U.newsItem = n => `<article class="ni ${n.kind}"><time>${F.date(n.d)}</time><b>${esc(n.t)}</b><p>${esc(n.x)}</p>${n.sid ? `<p class="prec"><button class="link" data-a="scen" data-k="${n.sid}">Effects</button></p>` : ''}</article>`;

// ---------- ledger helpers ----------
U.ledgerSum = (months) => { const rows = (months > 0 ? G.ledHist.slice(-months) : []).concat([G.led.cur]); if (months > G.ledHist.length && G.ledOld) rows.unshift(G.ledOld); const a = {}; for (const r of rows) for (const [k, v] of Object.entries(r)) if (k !== 'm') a[k] = (a[k] || 0) + v; return a; };
U.netOf = L => Object.entries(L).filter(([k]) => !k.startsWith('cf_')).reduce((a, [, v]) => a + v, 0);

// ---------- Fleet ----------
U.views.fleet = () => {
  const act = G.ships;
  const own = act.filter(s => s.own !== 'tcin');
  const avgAge = own.length ? own.reduce((a, s) => a + E.age(G, s), 0) / own.length : 0;
  let h = `<section class="head"><h1>Fleet</h1><p class="mute">${own.length} owned, ${act.length - own.length} chartered in, ${G.nbs.length} on order · average age ${avgAge.toFixed(1)} years · market value ${F.m(E.fleetValue(G))}</p></section>`;
  if (!act.length && !G.nbs.length) h += `<div class="empty">${SP.side('KMAX', LK.of(G))}<p>No ships yet. Buy a second-hand ship in <button class="link" data-a="go" data-t="snp" data-s="offers">Sale &amp; purchase</button>, charter one in under <button class="link" data-a="go" data-t="charter" data-ct="cin">Chartering</button>, or order a <button class="link" data-a="go" data-t="nb" data-s="order">newbuilding</button>.</p></div>`;
  // owned, chartered-in and ordered ships each on their own sub-tab
  const tcin = act.filter(s => s.own === 'tcin');
  const groups = [['owned', 'Owned', own.length], ['tcin', 'Chartered in', tcin.length], ['nb', 'On order', G.nbs.length]];
  const cur = U.subOf('fleet', groups, (groups.find(x => x[2]) || groups[0])[0]);
  const show = cur === 'owned' ? own : cur === 'tcin' ? tcin : [], nbs = cur === 'nb' ? G.nbs : [];
  if (act.length || G.nbs.length) {
    h += U.subNav('fleet', groups, cur, 'Fleet');
    if (!show.length && !nbs.length) h += `<p class="mute">${{ owned: 'You own no ships yet. Buy one in <button class="link" data-a="go" data-t="snp" data-s="offers">Sale &amp; purchase</button> or order one in <button class="link" data-a="go" data-t="nb" data-s="order">Newbuilding</button>.', tcin: 'No ships chartered in. Charter one in under <button class="link" data-a="go" data-t="charter" data-ct="cin">Chartering</button>.', nb: 'Nothing on order. Order a ship in <button class="link" data-a="go" data-t="nb" data-s="order">Newbuilding</button>.' }[cur]}</p>`;
  }
  h += `<div class="cards">${show.map(s => {
    const c = SG.CLASS[s.cls], due = E.nextDock(G, s), ox = s.own === 'tcin' || (s.emp && s.emp.type === 'bb') ? 0 : E.runCosts(G, s).total;
    return `<article class="card ship" data-seg="${c.seg}"><div class="pic">${SP.side(s.cls, LK.of(G, s), s.st === 'laden' || s.st === 'disch' || s.st === 'load')}</div>
      <div class="ch"><b>${esc(s.name)}</b><span class="tag" style="--c:${SG.SEGMENTS[c.seg].color}">${esc(c.name)}</span></div>
      <p class="mute small">${esc(c.size)} · built ${SG.yearOf(s.built)} (${esc(SG.YARDS[s.yard] ? SG.YARDS[s.yard].name : s.yard)}) · ${esc(SG.FLAG[s.flag].name)}${s.own === 'tcin' ? ` · chartered in until ${F.date(s.hire.end)} at ${s.hire.t && s.hire.t.h !== 'fixed' ? SG.CP.describe(s.hire.t, true) + ', now ' : ''}${F.d(s.hire.rate)}/day${s.hire.t && s.hire.t.opt && !s.hire.optDone ? `, your option ${yrs(s.hire.t.opt.yrs)} at ${F.d(s.hire.t.opt.rate)}` : ''}` : ''}</p>
      <p>${esc(status(s))}</p><p class="mute small">${esc(empText(s))}</p>
      <dl class="facts">${s.own !== 'tcin' ? `<div><dt>Condition</dt><dd>${condBar(s.cond)}</dd></div><div><dt>Value</dt><dd>${F.m(E.value(G, s))}</dd></div><div><dt>Special survey</dt><dd class="${due - G.day < 90 ? 'neg' : ''}">${F.date(due)}</dd></div><div><dt>CII</dt><dd>${s.cii.rating}</dd></div><div><dt>Opex per day</dt><dd>${ox ? F.d(ox) : 'Charterer pays'}</dd></div><div><dt>Opex per year</dt><dd>${ox ? F.m(ox * 365) : '–'}</dd></div>` : `<div><dt>Hire</dt><dd>${F.d(s.hire.rate)}/day</dd></div><div><dt>Redelivery</dt><dd>${F.date(s.hire.end)}</dd></div>`}</dl>
      ${s.classSusp ? '<p class="warnline">Class suspended: dry-dock now</p>' : ''}${s.own !== 'tcin' && E.lifeOf(s) - E.age(G, s) < 2 && s.st !== 'sold' && s.st !== 'scrapping' ? `<p class="warnline small">${E.lifeOf(s) - E.age(G, s) > 0 ? 'Near the end of her useful life' : 'Past her useful life'}: sell, recycle or refit her</p>` : ''}${s.lifex ? `<p class="small">${esc(E.LIFEX[s.lifex].name)} booked for her next dry dock</p>` : ''}
      <div class="row"><button data-a="ship" data-id="${s.id}">Manage</button>${c.basis !== 'tc' ? `<button class="ghost" data-a="employ" data-id="${s.id}">Cargoes</button>` : `<button class="ghost" data-a="employtc" data-id="${s.id}">Charters</button>`}<button class="ghost" data-a="locate" data-id="${s.id}">Map</button></div></article>`;
  }).join('')}${nbs.map(n => `<article class="card ship nb"><div class="pic">${SP.side(n.cls, LK.of(G), false)}</div><div class="ch"><b>${esc(n.name || 'Newbuilding')}</b><span class="tag">On order</span></div>
      <p class="mute small">${esc(F.cls(n.cls))} · ${esc(SG.YARDS[n.yard].name)} yard · ${F.m(n.price)}</p><p>Delivery ${F.date(n.deliv)}</p><p class="mute small">Paid ${F.m(n.paid)} of ${F.m(n.price)}${n.df ? ' · LNG dual-fuel' : ''}${n.scrubber ? ' · scrubber' : ''}</p></article>`).join('')}</div>`;
  return h;
};

// ---------- ship management modal ----------
U.shipModal = id => {
  U.shipOpen = id;
  const s = E.ship(G, id); if (!s) return;
  U.open(shipHtml(s), () => { const s2 = E.ship(G, id); if (!s2) return U.close(); const b = $('#shipstat'); if (b) b.innerHTML = shipStat(s2); });
};
const shipStat = s => `<p><b>${esc(status(s))}</b></p><p class="mute">${esc(empText(s))}</p>`;
// life-extension refits, booked with the next dry dock: what each costs and what it buys
const lifexHtml = (s, dock) => {
  const age = E.age(G, s), life = E.lifeOf(s), blk = E.lifexBlock(G, s), by = SG.yearOf(s.built);
  if (life - age > 12 && !s.ext) return '';
  let h = '<h4>Life extension</h4>';
  if (blk) return h + `<p class="mute small">${esc(blk)}.</p>`;
  const P = Object.keys(E.LIFEX).map(k => ({ k, L: E.LIFEX[k], q: E.lifexCost(G, s, k, dock), a: E.lifexAfter(G, s, k) })), none = E.lifexAfter(G, s, null), full = P[P.length - 1].q;
  h += `<p class="small">She is ${age.toFixed(0)} years old and ${life - age > 0 ? `reaches the end of her useful life in ${by + life}` : `has been past her useful life since ${by + life}`}. Instead of recycling her, you can refit her at her next dry dock and trade her for longer. Costs are at ${esc(E.DOCKS[dock].name)} prices today.</p>`;
  h += `<div class="row wrap">${[['', 'Dry dock only']].concat(P.map(p => [p.k, `${p.L.name}: ${F.m(p.q.total)}, ${p.L.yrs} more years`])).map(([k, l]) => `<label class="radio"><input type="radio" name="lx-${s.id}" data-c="lifex" data-id="${s.id}" value="${k}" ${(s.lifex || '') === k ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>`;
  const row = (l, f, f0) => `<tr><td class="txt">${l}</td><td>${f0 || '–'}</td>${P.map(p => `<td>${f(p)}</td>`).join('')}</tr>`;
  h += `<div class="tablewrap"><table class="num mini lxt"><thead><tr><th class="txt">Work and result</th><th>Dry dock only</th>${P.map(p => `<th>${esc(p.L.name)}</th>`).join('')}</tr></thead><tbody>`
    + full.items.map((it, i) => row(i ? esc(it[1]) : 'Hull steel renewal', p => F.m(p.q.items[i][2]) + (i ? '' : `<small>${p.q.t.toLocaleString('en-US')} t</small>`))).join('')
    + `<tr class="tot"><td class="txt">Refit cost</td><td>–</td>${P.map(p => `<td><b>${F.m(p.q.total)}</b></td>`).join('')}</tr>`
    + row('Extra days in the yard', p => '+' + Math.round(p.q.days * 0.6))
    + row('Useful life', p => `${p.a.life} years, to ${by + p.a.life}`, `${life} years, to ${by + life}`)
    + row('Condition afterwards', p => `about ${Math.round(p.a.cond)}%`, `about ${Math.round(none.cond)}%`)
    + row('Market value afterwards', p => `${F.m(p.a.value)}<small>${p.a.value >= none.value ? '+' : '−'}${F.m(Math.abs(p.a.value - none.value))}</small>`, F.m(none.value))
    + row('Refit cost per year gained', p => F.m(p.q.total / p.L.yrs))
    + `</tbody></table></div>`;
  h += `<p class="mute small">${P.map(p => `<b>${esc(p.L.name)}.</b> ${esc(p.L.desc)}`).join(' ')} Steel costs about $${Math.round(E.STEEL * E.DOCKS[dock].cost * E.idx(G)).toLocaleString('en-US')} a tonne fitted at this yard. The refit is capitalised and written off over her longer life. Charterers still see her year of build, and past her useful life a ship wears faster, costs more to run and earns less.</p>`;
  return h;
};
U.dockYard = {};
const shipHtml = s => {
  const c = SG.CLASS[s.cls], own = s.own !== 'tcin', sp = E.speeds(G, s), val = own ? E.value(G, s) : 0;
  const yard = Object.entries(E.DOCKS), y = E.year(G), dk = U.dockYard[s.id] || G.co.autoDock || 'CN';
  const retro = Object.entries(E.RETRO).filter(([k, r]) => y >= r.from && !s[k]);
  const emp = s.emp && ['tc', 'bb', 'pool'].includes(s.emp.type);
  const busy = s.st === 'sold' || s.st === 'scrapping';
  let h = `<div class="mh"><div class="pic">${SP.side(s.cls, LK.of(G, s), s.st === 'laden')}</div><div><h2>${esc(s.name)}</h2><p class="mute">${esc(c.name)} · ${esc(c.size)} · built ${SG.yearOf(s.built)} · ${esc(SG.FLAG[s.flag].name)} flag · ${esc(SG.CLASS_SOC[s.soc].name)}${U.typeLink ? ' · ' + U.typeLink(s.cls, 'About this ship type') : ''}</p><div id="shipstat">${shipStat(s)}</div></div><button class="ghost close" data-a="close" aria-label="Close">×</button></div>`;
  h += `<dl class="facts wide">${own ? `<div><dt>Age</dt><dd>${E.age(G, s).toFixed(1)} yrs</dd></div><div><dt>Condition</dt><dd>${condBar(s.cond)} ${Math.round(s.cond)}%</dd></div><div><dt>Market value</dt><dd>${F.m(val)}</dd></div><div><dt>Book value</dt><dd>${F.m(s.bv)}</dd></div><div><dt>Special survey</dt><dd>${F.date(E.nextDock(G, s))}</dd></div><div><dt>Useful life</dt><dd class="${E.lifeOf(s) - E.age(G, s) < 2 ? 'neg' : ''}">to ${SG.yearOf(s.built) + E.lifeOf(s)} (${E.lifeOf(s)} yrs${s.ext ? `, ${s.ext} added by refit` : ''})</dd></div><div><dt>CII rating</dt><dd>${s.cii.hist.length ? s.cii.rating + ' (' + s.cii.hist.slice(-3).map(h => h.y + ': ' + h.rating).join(', ') + ')' : E.year(G) < 2023 ? 'Rated from 2023' : 'First rating at year end'}</dd></div>` : `<div><dt>Hire</dt><dd>${F.d(s.hire.rate)}/day</dd></div><div><dt>From</dt><dd>${esc(s.hire.owner)}</dd></div><div><dt>Redelivery</dt><dd>${F.date(s.hire.end)}</dd></div>`}
    <div><dt>Result since delivery</dt><dd class="${s.pnl.rev - s.pnl.cost < 0 ? 'neg' : 'pos'}">${F.m(s.pnl.rev - s.pnl.cost)}</dd></div><div><dt>Fittings</dt><dd>${[s.eco && 'eco design', s.scrubber && 'scrubber', s.bwts && 'BWTS', s.esd && 'ESDs', s.df && 'LNG dual-fuel', s.epl && 'EPL'].filter(Boolean).join(', ') || 'none'}</dd></div></dl>`;
  // employment
  h += `<section class="ms"><h3>Employment</h3><div class="row wrap">`;
  if (!busy) {
    if (c.basis !== 'tc') h += `<button data-a="employ" data-id="${s.id}">Voyage cargoes</button>`;
    if ((own || c.basis === 'tc') && !SG.LN.of(G, s)) h += `<button class="ghost" data-a="employtc" data-id="${s.id}">Period charter enquiries</button>`;
    if (c.seg === 'box') h += U.lineBox(G, s);
    if (c.basis !== 'tc') h += s.emp && s.emp.type === 'pool' ? (s.emp.end ? '' : `<button class="ghost" data-a="leavepool" data-id="${s.id}">Give pool notice</button>`) : (!emp && !s.pendingFix && s.st !== 'layup' ? `<button class="ghost" data-a="joinpool" data-id="${s.id}">Join the ${esc(c.name)} pool</button>` : '');
  }
  h += '</div>'; if (!SG.LN.of(G, s)) h += `<label class="chk"><input type="checkbox" id="auto-${s.id}" data-c="auto" data-id="${s.id}" ${s.auto ? 'checked' : ''}> Let the chartering department employ her automatically when open</label>`;
  if (!busy && s.st === 'idle' && !s.voy) h += `<div class="row wrap"><label>Reposition in ballast to ${sel('repo', Object.values(SG.PORTS).filter(p => (!p.box || c.seg === 'box') && E.canReach(G, s, p.id)).sort((a, b) => a.name.localeCompare(b.name)).map(p => [p.id, p.name]), s.port)}</label><button class="ghost" data-a="repo" data-id="${s.id}">Sail</button></div>`;
  h += `</section>`;
  if (U.shipOpex) h += U.shipOpex(s);
  if (U.shipEarn) h += U.shipEarn(s);
  h += `<section class="ms"><h3>Speed (own voyages)</h3><div class="row wrap">${['eco', 'service', 'full'].map(k => `<label class="radio"><input type="radio" name="spd-${s.id}" data-c="speed" data-id="${s.id}" value="${k}" ${s.speed === k ? 'checked' : ''}> ${k === 'eco' ? 'Slow steaming' : k === 'service' ? 'Service speed' : 'Full speed'}: ${sp[k].toFixed(1)} kn, ${E.consAt(G, s, sp[k], true).toFixed(0)} t/day</label>`).join('')}</div><p class="mute small">Speed is the main lever on fuel cost, CII rating and voyage time.</p></section>`;
  if (own) {
    h += `<section class="ms"><h3>Technical management</h3><div class="grid2">
      <label>Ship management ${sel('mgmt-' + s.id, Object.entries(SG.MGMT).map(([k, v]) => [k, v.name + (v.fee ? ` ($${v.fee}/day fee)` : '')]), s.mgmt, `data-c="mgmt" data-id="${s.id}"`)}</label>
      <label>Maintenance ${sel('maint-' + s.id, Object.entries(SG.MAINT).map(([k, v]) => [k, v.name]), s.maint, `data-c="maint" data-id="${s.id}"`)}</label>
      <label>Flag ${sel('flag-' + s.id, SG.FLAGS.map(f => [f.id, `${f.name} ($${f.fee}k/yr)`]), s.flag, `data-c="flag" data-id="${s.id}"`)}</label>
      <label>Classification society ${sel('soc-' + s.id, Object.entries(SG.CLASS_SOC).map(([k, v]) => [k, v.name]), s.soc, `data-c="soc" data-id="${s.id}"`)}</label></div>
      <h4>Dry dock and special survey</h4>${s.pendingDock || (s.voy && s.voy.kind === 'dock') ? `<p>Dry dock booked at ${esc(E.DOCKS[s.pendingDock || s.dockAt].name)}${s.lifex ? `, with a ${esc(E.LIFEX[s.lifex].name.toLowerCase())}` : ''}.</p>` : `<div class="grid2"><label>Yard ${sel('dock-' + s.id, yard.map(([k, d]) => [k, `${d.name} (cost ×${d.cost})`]), dk, `data-c="dockyard" data-id="${s.id}"`)}</label><div>${retro.map(([k, r]) => `<label class="chk"><input type="checkbox" data-c="retro" data-id="${s.id}" value="${k}" ${s.retro.includes(k) ? 'checked' : ''}> ${esc(r.name)}: ${F.m(r.cost(c) * E.idx(G))}<small>${esc(r.desc)}</small></label>`).join('') || '<p class="mute small">No retrofits available.</p>'}</div></div>
      ${lifexHtml(s, dk)}
      <div class="row"><button data-a="dock" data-id="${s.id}" ${busy ? 'disabled' : ''}>Book dry dock (≈${F.m(E.ddCost(G, s, dk))}${s.lifex && !E.lifexBlock(G, s) ? ` + ${F.m(E.lifexCost(G, s, s.lifex, dk).total)} refit` : ''}, ${E.ddDays(G, s, dk).toFixed(0)} days)</button></div>`}
      <h4>Lay-up</h4><div class="row wrap">${s.st === 'layup' ? `<button data-a="react" data-id="${s.id}">Reactivate</button>` : s.st === 'idle' && !s.voy && !busy ? `<button class="ghost" data-a="layup" data-id="${s.id}" data-k="warm">Warm lay-up (opex −45%)</button><button class="ghost" data-a="layup" data-id="${s.id}" data-k="cold">Cold lay-up (opex −78%, costly to reactivate)</button>` : '<span class="mute small">Only an open ship can be laid up.</span>'}</div></section>`;
    const t = E.saleTerms(G, s);
    h += `<section class="ms"><h3>Sale and recycling</h3>${busy ? `<p>${esc(status(s))}</p>` : `<div class="row wrap"><button class="ghost" data-a="sell" data-id="${s.id}" data-k="prompt">Prompt sale at ${F.m(t.prompt)}</button>${s.forSale ? `<button class="ghost" data-a="unlist" data-id="${s.id}">Withdraw listing (asking ${F.m(s.forSale.ask)})</button>` : `<button class="ghost" data-a="sell" data-id="${s.id}" data-k="list">List at ${F.m(t.list)}</button>`}</div>
      <div class="row wrap"><button class="ghost" data-a="scrap" data-id="${s.id}" data-k="1">Green recycling ${F.m(t.scrap * 0.8)}</button><button class="ghost" data-a="scrap" data-id="${s.id}" data-k="0">Beach in South Asia ${F.m(t.scrap)}</button></div><p class="mute small">Book value ${F.m(s.bv)}. Loans secured on this ship are repaid from the proceeds.</p>`}</section>`;
  }
  return h;
};

// ---------- Chartering ----------
const tradeable = () => activeShips().filter(s => SG.CLASS[s.cls].basis !== 'tc');
U.views.charter = () => {
  const tabs = [['voy', 'Voyage cargoes'], ['tc', 'Period charters'], ['cin', 'Charter-in'], ['coa', 'Contracts of affreightment'], ['pool', 'Pools']];
  let h = `<section class="head"><h1>Chartering</h1><p class="mute">Find work for your ships, charter ships in or sign cargo contracts. Offers are firm once accepted, subject to the charterer's vetting.</p></section>
    <nav class="sub scroll">${tabs.map(([k, l]) => `<button data-a="ctab" data-k="${k}" aria-pressed="${U.chTab === k}">${l}</button>`).join('')}</nav>`;
  if (U.chTab !== 'cin') h += U.brandLine(G);
  h += ({ voy: voyView, tc: tcView, cin: cinView, coa: coaView, pool: poolView })[U.chTab]();
  return h;
};
const voyView = () => {
  const ships = tradeable();
  if (!ships.length) return `<div class="empty"><p>You need a bulker, tanker, gas carrier or LNG carrier to fix voyage cargoes. Containerships work on time charters or on your own <button class="link" data-a="go" data-t="liner">liner services</button>.</p></div>`;
  if (!U.chShip || !ships.find(s => s.id === U.chShip)) U.chShip = (ships.find(s => s.st === 'idle' && !s.pendingFix) || ships[0]).id;
  const s = E.ship(G, U.chShip), c = SG.CLASS[s.cls];
  let h = `<div class="chips scroll">${ships.map(x => `<button data-a="chship" data-id="${x.id}" aria-pressed="${x.id === s.id}">${segDot(SG.CLASS[x.cls].seg)}${esc(x.name)}<small>${esc(x.st === 'idle' && !x.voy ? 'open ' + F.pn(x.port) : status(x).split(',')[0])}</small></button>`).join('')}</div>`;
  const why = E.canFix(G, s, { cls: s.cls }), pos = E.openPos(G, s);
  h += `<div class="panel"><div class="row wrap between"><div><b>${esc(s.name)}</b> <span class="mute">${esc(c.name)}, ${esc(empText(s) || status(s))}</span></div><div class="mute small">${pos ? `Opens ${esc(F.pn(pos.port))} around ${F.date(pos.day)}` : ''} · market ${F.d(G.mk.cur[s.cls].spot * 1000)}/day TCE · speed ${esc(s.speed)}</div></div>${why ? `<p class="warnline">${esc(why)}</p>` : ''}</div>`;
  const all = G.orders.filter(o => o.cls === s.cls && !o.dead); h += U.regFilter(all, true);
  const orders = all.filter(U.inReg).map(o => ({ o, e: why ? null : E.estimate(G, s, o, s.speed) })).sort((a, b) => (b.o.coa ? 1e9 : 0) + (b.e ? b.e.tce : 0) - (a.o.coa ? 1e9 : 0) - (a.e ? a.e.tce : 0));
  h += `<div class="tablewrap"><table class="stack"><thead><tr><th>Cargo and route</th><th>Laycan</th><th>Charterer</th><th>Market rate</th><th>Your TCE</th><th>Duration</th><th></th></tr></thead><tbody>${orders.map(({ o, e }) => `<tr class="${o.coa ? 'coa' : ''} ${e && e.late ? 'late' : ''}"><td><b>${esc(F.n(o.qty))} ${esc(c.unit === 'cbm' ? 'cbm' : 't')} ${esc(o.cargo)}</b><br><span class="mute small">${esc(F.pn(o.load))} → ${esc(F.pn(o.disch))} · ${F.n(o.nm)} nm${o.coa ? ' · COA nomination' : ''}${o.dl && SG.WAYS[o.dl] ? ` · draft-limited by the ${esc(SG.WAYS[o.dl].name)}` : ''}</span></td>
    <td>${F.date(o.lc0)}–${SG.ymd(o.lc1).day} ${SG.MON[SG.ymd(o.lc1).m]}${e && e.late ? '<br><span class="neg small">cannot make it</span>' : ''}</td><td>${esc(o.ch)} <span class="mute small">${o.rating}</span>${U.custTag(G, o)}${U.rivalNote(o, 'quoting')}</td><td>${o.fixedRate ? F.rate(o.basis, o.fixedRate) + ' (COA)' : F.rate(o.basis, o.mkt)}${U.regNote(G, o)}${o.bb ? `<br><span class="mute small">+ ballast bonus ${F.k(o.bb)}</span>` : ''}</td>
    <td class="${e && e.tce < 0 ? 'neg' : ''}">${e ? F.d(e.tce) + '/day' : '–'}</td><td>${e ? e.days.toFixed(0) + ' days' : '–'}</td><td><button data-a="neg" data-k="voy" data-id="${o.id}" ${why || (e && e.late) ? 'disabled' : ''}>${o.coa ? 'Nominate' : 'Negotiate'}</button></td></tr>`).join('') || `<tr><td colspan="7" class="mute">No cargoes on offer for this ship right now. Brokers circulate new orders every few days.</td></tr>`}</tbody></table></div>
    <p class="mute small">TCE = (freight − commissions + expected demurrage − bunkers − port costs − canal tolls − ETS − war risk) ÷ voyage days including the ballast leg.</p>`;
  h += U.fixtures(G, ['voy'], [s.cls]);
  return h;
};
const tcView = () => {
  const mine = E.myClasses(G), CP = SG.CP;
  const enq = G.tcEnq.filter(o => mine.includes(o.cls) && !o.dead).map(CP.upgrade).sort((a, b) => a.cls.localeCompare(b.cls) || b.yrs - a.yrs);
  const moods = mine.map(id => { const m = CP.mood(G, id); return `<div class="li"><span>${segDot(SG.CLASS[id].seg)}<b>${esc(F.cls(id))}</b> <span class="tag ${m.k === 'strong' ? 'pos' : m.k === 'weak' ? 'neg' : ''}">${esc(m.lvl)}</span></span><span class="mute small">${esc(m.what)}</span></div>`; }).join('');
  return `${moods ? `<div class="panel tight cpmood"><h3>What charterers want now</h3>${moods}</div>` : ''}<div class="tablewrap"><table class="stack"><thead><tr><th>Ship type</th><th>Charterer</th><th>Charter</th><th>Period</th><th>They propose</th><th>Delivery by</th><th></th></tr></thead><tbody>${enq.map(o => `<tr><td>${segDot(SG.CLASS[o.cls].seg)}${esc(F.cls(o.cls))}</td><td>${esc(o.ch)} <span class="mute small">${o.rating}</span>${U.custTag(G, o)}${U.rivalNote(o, 'quoting')}</td><td>${o.type === 'bb' ? 'Bareboat' : 'Time charter'}</td><td>${yrs(o.yrs)}</td><td>${esc(CP.describe(o.cterms || o.want))}</td><td>${F.date(o.deliv)}</td><td><button data-a="neg" data-k="tc" data-id="${o.id}">Offer a ship</button></td></tr>`).join('') || `<tr><td colspan="7" class="mute">No period enquiries for your ship types right now. Charterers circulate new ones every few days.</td></tr>`}</tbody></table></div>
  <p class="mute small">Time charter: the charterer pays a daily hire, bunkers, port costs and canal tolls and directs the ship; you crew and run her. Off-hire stops hire unless the charter has a hell-and-high-water clause. Bareboat: the charterer takes the bare ship, crews, runs, insures and dry-docks her; you only collect the hire. Hire is paid 15 days in advance; weak charterers can default, and charterers squeezed by hire far above the market ask for cuts.</p>${U.fixtures(G, ['tc'], mine)}`;
};
const cinView = () => {
  const seg = U.cinSeg || 'all';
  const list = G.cin.filter(o => seg === 'all' || SG.CLASS[o.cls].seg === seg);
  return `<div class="chips scroll">${[['all', 'All']].concat(Object.entries(SG.SEGMENTS).map(([k, v]) => [k, v.short])).map(([k, l]) => `<button data-a="cinseg" data-k="${k}" aria-pressed="${seg === k}">${l}</button>`).join('')}</div>
  <div class="tablewrap"><table class="stack"><thead><tr><th>Ship</th><th>Owner</th><th>Period</th><th>Asking</th><th>Market</th><th>Delivery</th><th></th></tr></thead><tbody>${list.map(o => `<tr><td>${segDot(SG.CLASS[o.cls].seg)}<b>${esc(F.cls(o.cls))}</b><br><span class="mute small">${o.age} yrs old${o.eco ? ', eco' : ''}</span></td><td>${o.co ? U.coLink(G, o.co, o.owner) : esc(o.owner)}${U.rivalNote(o, 'bidding')}</td><td>${yrs(o.yrs)}</td><td>${F.d(o.counter || o.ask)}/day</td><td>${F.d(o.mkt)}/day</td><td>${esc(F.pn(o.port))}</td><td><button data-a="neg" data-k="cin" data-id="${o.id}">Negotiate</button></td></tr>`).join('') || '<tr><td colspan="7" class="mute">No ships offered.</td></tr>'}</tbody></table></div>
  <p class="mute small">Chartering in lets you operate tonnage without owning it: you pay the hire and voyage costs and keep the freight.</p>${U.fixtures(G, ['cin'], seg === 'all' ? null : SG.CLASSES.filter(c => c.seg === seg).map(c => c.id))}`;
};
const coaView = () => {
  const cl = SG.CLASSES.filter(c => c.basis === 'pt' || c.basis === 'ws');
  const q = U.coaQ;
  return `${U.coaInv(G)}<div class="panel"><h3>Request a contract of affreightment</h3><p class="mute small">A COA commits you to carry a series of cargoes at a fixed rate. You nominate your own ships, or relet each cargo to the market at the going rate.</p>
    <div class="row wrap"><label>Ship type ${sel('coacls', cl.map(c => [c.id, c.name]), U.coaCls || (E.myClasses(G).find(id => SG.CLASS[id].basis !== 'tc' && SG.CLASS[id].basis !== 'trip') || 'KMAX'))}</label><button data-a="coaq">Ask brokers for a quote</button></div>
    ${q ? `<div class="quote"><b>${esc(q.ch)}: ${q.n} cargoes of ${F.n(q.qty)} t ${esc(q.cargo)}, ${esc(F.pn(q.load))} → ${esc(F.pn(q.disch))}</b><p>Over ${q.yrs} year(s), one about every ${q.every} days, at ${F.rate(q.basis, q.rate)} (spot today ${F.rate(q.basis, G.orders.find(o => o.cls === q.cls) ? G.orders.find(o => o.cls === q.cls).mkt : q.rate)}).</p><div class="row"><button data-a="coaok">Sign the COA</button><button class="ghost" data-a="coano">Decline</button></div></div>` : ''}</div>
    <div class="panel"><h3>Your contracts</h3>${G.coas.map(c => `<div class="li"><span>${segDot(SG.CLASS[c.cls].seg)}<b>${esc(c.ch)}</b> · ${esc(c.cargo)} ${esc(F.pn(c.load))} → ${esc(F.pn(c.disch))} at ${F.rate(c.basis, c.rate)}</span><span class="mute">${c.done}/${c.n} lifted · next ${F.date(c.next)}</span></div>`).join('') || '<p class="mute">None.</p>'}</div>`;
};
const poolView = () => {
  const cls = [...new Set(tradeable().map(s => s.cls))];
  return `<p class="mute">Commercial pools combine similar ships under one operator. Earnings are shared by pool points, smoothing out voyage-by-voyage luck. Fees: 1.25% commission plus $300/day. Minimum stay three months, 30 days' notice.</p>
  <div class="cards">${cls.map(id => { const q = G.mk.cur[id]; const ships = G.ships.filter(s => s.cls === id); return `<article class="card"><div class="ch"><b>${esc(F.cls(id))} pool</b></div><p>Indicative net earnings ${F.d(q.spot * 1000 * 0.9875 - 300)}/day</p>${ships.map(s => `<div class="li"><span>${esc(s.name)} <span class="mute small">${esc(empText(s) || status(s))}</span></span>${s.emp && s.emp.type === 'pool' ? (s.emp.end ? '' : `<button class="ghost" data-a="leavepool" data-id="${s.id}">Notice</button>`) : s.own !== 'tcin' || true ? `<button class="ghost" data-a="joinpool" data-id="${s.id}" ${s.emp && s.emp.type !== 'spot' || s.pendingFix || s.st === 'layup' ? 'disabled' : ''}>Join</button>` : ''}</div>`).join('')}</article>`; }).join('') || '<p class="mute">No ships eligible.</p>'}</div>`;
};

// ---------- negotiation dialogs ----------
const findOffer = (k, id) => (k === 'voy' ? G.orders : k === 'tc' ? G.tcEnq : k === 'cin' ? G.cin : G.snp).find(o => o.id === +id);
U.negOpen = (k, id) => {
  const o = findOffer(k, id); if (!o) return U.toast('Offer gone', 'This order is no longer available.');
  U.neg = { k, id: +id, o, log: [], ship: k === 'voy' ? U.chShip : null, done: false };
  if (k === 'voy') { const s = E.ship(G, U.chShip); U.neg.speed = s.speed; U.neg.avoid = E.defaultAvoid(G).length > 0; U.neg.rate = o.fixedRate ?? round(o.basis, (o.counter ?? o.mkt) * 1.06); }
  if (k === 'tc') { SG.CP.upgrade(o); const cand = activeShips().filter(s => s.cls === o.cls && !E.canFixTC(G, s)); U.neg.ship = cand[0] ? cand[0].id : null; U.neg.t = o.cterms ? JSON.parse(JSON.stringify(o.cterms)) : SG.CP.solve(G, o, o.want, Math.max(o.ask, (o.counter ?? o.mkt) * 1.06)); }
  if (k === 'cin') { SG.CP.inTerms(G, o); U.neg.t = o.cterms ? JSON.parse(JSON.stringify(o.cterms)) : { h: 'fixed', rate: Math.round((o.counter ?? o.mkt) * 0.95 / 250) * 250, opt: null }; }
  if (k === 'snp') U.neg.rate = Math.round((o.counter ?? o.ask) * 0.94 / 1e5) * 1e5;
  U.open(negHtml(), null); U.negCalc();
};
// ---------- period charter terms ----------
const cpTerms = (o, keys, tips = {}) => keys.map(k => { const ok = !!o.ok[k], l = SG.CP.H[k] ? SG.CP.H[k].name : { esc: 'Running costs indexed', hhw: 'Hell and high water', opt: 'Extension option' }[k];
  return `<li class="${ok ? 'pos' : 'neg'}"><b>${ok ? '✓' : '✗'} ${esc(l)}</b> <span class="mute small">${esc(ok ? tips[k] || (SG.CP.H[k] ? SG.CP.H[k].tip : SG.CP.TIP[k]) : o.no[k] || '')}</span></li>`; }).join('');
const cpChk = (id, on, ok, label, why) => `<label class="chk ${ok ? '' : 'off'}"><input type="checkbox" id="${id}" data-i="neg" ${on && ok ? 'checked' : ''} ${ok ? '' : 'disabled'}> <span>${esc(label)}${ok ? '' : `<small>${esc(why || 'Not available')}</small>`}</span></label>`;
const cpNum = (id, label, v, step) => `<label>${esc(label)} <input type="number" id="${id}" data-i="neg" step="${step}" value="${v}" inputmode="decimal"></label>`;
const cpInputs = (t, hire) => t.h === 'fixed' ? cpNum('cp-rate', hire + ' ($/day)', t.rate, 250)
  : t.h === 'ps' ? `<div class="row wrap">${cpNum('cp-base', 'Base hire ($/day)', t.base, 250)}${cpNum('cp-share', 'Your share above the base (%)', Math.round(t.share * 100), 5)}</div>`
  : `<div class="row wrap">${cpNum('cp-pct', 'Share of the spot index (%)', +(t.pct * 100).toFixed(1), 0.5)}${t.h !== 'index' ? cpNum('cp-floor', 'Floor ($/day)', t.floor, 250) : ''}${t.h === 'collar' ? cpNum('cp-cap', 'Ceiling ($/day)', t.cap, 250) : ''}</div>`;
// reads the offer form into the terms; true when the form must be drawn again (another structure, option added or removed)
const cpRead = (o, n, fn) => {
  const CP = SG.CP, t = n.t, val = (id, d) => { const e = $('#' + id); return e ? +e.value : d; }, on = id => { const e = $('#' + id); return e && !e.disabled ? e.checked : null; };
  const hb = document.querySelector('input[name=tch]:checked');
  if (hb && hb.value !== t.h) { n.t = CP.make(G, o, hb.value, CP.check(o, t) ? null : t, fn); if (!o.ok.hhw) n.t.hhw = false; return true; }
  if (t.h === 'fixed') t.rate = val('cp-rate', t.rate);
  else if (t.h === 'ps') { t.base = val('cp-base', t.base); t.share = val('cp-share', t.share * 100) / 100; }
  else { t.pct = val('cp-pct', t.pct * 100) / 100; if (t.h !== 'index') t.floor = val('cp-floor', t.floor); if (t.h === 'collar') t.cap = val('cp-cap', t.cap); }
  const hh = on('cp-hhw'); if (hh != null) t.hhw = hh;
  const es = on('cp-esc'); if (es != null) t.esc = es;
  const op = on('cp-opt');
  if (op != null && op !== !!t.opt) { const oy = CP.optYrs(o.yrs); t.opt = op ? { yrs: oy, rate: Math.round(Math.max(t.rate || o.mkt, CP.fwdRate(G, o.cls, o.type || 'tc', o.yrs, oy)) * 1.03 / 250) * 250 } : null; return true; }
  if (t.opt) t.opt.rate = val('cp-optrate', t.opt.rate);
  return false;
};
// hire against the level of the spot index: the structure's shape, today's index and the likely range of its average
const cpPayoff = (o, t, p) => {
  const CP = SG.CP, I0 = G.mk.cur[o.cls].spot * 1000, W = 340, H = 150, L = 46, R = 10, T = 10, B = 26;
  const xMax = Math.max(I0, o.mkt, p.ihi || 0, t.cap || 0, t.floor || 0, t.base || 0) * 1.6;
  const yMax = Math.max(CP.hireAt(t, xMax), o.mkt) * 1.08, X = v => L + (W - L - R) * v / xMax, Y = v => H - B - (H - B - T) * Math.min(v, yMax) / yMax;
  const pts = []; for (let i = 0; i <= 80; i++) { const v = xMax * i / 80; pts.push(`${X(v).toFixed(1)},${Y(CP.hireAt(t, v)).toFixed(1)}`); }
  const k = v => '$' + Math.round(v / 1000) + 'k';
  return `<svg class="cppay" viewBox="0 0 ${W} ${H}" role="img" aria-label="Your hire at different levels of the spot index">
    ${p.ilo ? `<rect x="${X(p.ilo).toFixed(1)}" y="${T}" width="${(X(p.ihi) - X(p.ilo)).toFixed(1)}" height="${H - B - T}" fill="var(--band)"/>` : ''}
    <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="var(--line)"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="var(--line)"/>
    <line x1="${X(0)}" y1="${Y(0)}" x2="${X(Math.min(xMax, yMax))}" y2="${Y(Math.min(xMax, yMax))}" stroke="var(--mute)" stroke-width="1" stroke-dasharray="2 3"/>
    <line x1="${L}" y1="${Y(o.mkt).toFixed(1)}" x2="${W - R}" y2="${Y(o.mkt).toFixed(1)}" stroke="var(--mute)" stroke-dasharray="5 4"/>
    <line x1="${X(I0).toFixed(1)}" y1="${T}" x2="${X(I0).toFixed(1)}" y2="${H - B}" stroke="var(--ink)" stroke-width="1" stroke-dasharray="1 2"/>
    <polyline points="${pts.join(' ')}" fill="none" stroke="var(--acc)" stroke-width="2.2"/>
    <text x="${L - 4}" y="${Y(o.mkt) + 3}" text-anchor="end" font-size="9" fill="var(--mute)">${k(o.mkt)}</text><text x="${L - 4}" y="${T + 7}" text-anchor="end" font-size="9" fill="var(--mute)">${k(yMax)}</text>
    <text x="${X(I0)}" y="${H - B + 11}" text-anchor="middle" font-size="9" fill="var(--ink)">today ${k(I0)}</text><text x="${W - R}" y="${H - 3}" text-anchor="end" font-size="9" fill="var(--mute)">spot index →</text>
    <text x="${L + 4}" y="${T + 7}" font-size="9" fill="var(--mute)">your hire</text></svg>
    <p class="mute small cpkey"><i class="sw acc"></i> your hire <i class="sw dash"></i> fixed market hire <i class="sw dot"></i> 100% of the index ${p.ilo ? '<i class="sw band"></i> likely range of the period average' : ''}</p>`;
};
const round = (basis, v) => basis === 'ws' ? Math.round(v * 2) / 2 : basis === 'pt' ? Math.round(v * 20) / 20 : Math.round(v / 250) * 250;
const negHtml = () => {
  const n = U.neg, o = findOffer(n.k, n.id) || (n.done && n.o); if (!o) return '<p>Offer withdrawn.</p><button data-a="close">Close</button>';
  const c = SG.CLASS[o.cls]; let h = `<div class="mh"><div><h2>${n.k === 'voy' ? (o.coa ? 'COA nomination' : 'Voyage charter negotiation') : n.k === 'tc' ? (o.type === 'bb' ? 'Bareboat charter negotiation' : 'Time charter negotiation') : n.k === 'cin' ? 'Charter-in negotiation' : 'Purchase negotiation'}</h2>`;
  if (n.k === 'voy') {
    const s = E.ship(G, n.ship);
    h += `<p class="mute">${esc(s.name)} · ${F.n(o.qty)} ${c.unit === 'cbm' ? 'cbm' : 't'} ${esc(o.cargo)}, ${esc(F.pn(o.load))} → ${esc(F.pn(o.disch))} for ${esc(o.ch)} (${o.rating}, ${esc(o.kind)})</p></div><button class="ghost close" data-a="close" aria-label="Close">×</button></div>
      <div class="negg"><div><h3>Terms</h3><dl class="facts wide"><div><dt>Laycan</dt><dd>${F.date(o.lc0)} – ${F.date(o.lc1)}</dd></div>${o.basis !== 'trip' ? `<div><dt>Laytime</dt><dd>${Math.round(o.lay)} hrs ${o.terms}, ${o.wibon ? 'WIBON' : ''}</dd></div><div><dt>Demurrage</dt><dd>${F.d(o.dem)}/day${o.despatch ? ', despatch half' : ''}</dd></div>` : `<div><dt>Basis</dt><dd>Trip time charter, delivery at load port</dd></div><div><dt>Ballast bonus</dt><dd>${F.k(o.bb)}</dd></div>`}<div><dt>Commission</dt><dd>${(o.comm * 100).toFixed(2)}%</dd></div><div><dt>Market level</dt><dd>${F.rate(o.basis, o.mkt)}${o.basis === 'ws' ? ` (flat ${F.d(o.flat)}/t)` : ''}</dd></div></dl>
      <h3>Voyage estimate</h3><div id="est"></div></div>
      <div><h3>Your offer</h3>${U.rivalLine(G, o, n.k)}${o.coa ? `<p>COA rate: <b>${F.rate(o.basis, o.fixedRate)}</b>. Nominating your ship fixes the cargo at the contract rate.</p>` : `<label>Freight ${o.basis === 'ws' ? '(Worldscale points)' : o.basis === 'pt' ? '($ per tonne)' : '($ per day)'} <input type="number" id="negrate" data-i="neg" step="${o.basis === 'ws' ? 0.5 : o.basis === 'pt' ? 0.05 : 250}" value="${n.rate}" inputmode="decimal"></label>`}
      <label>Speed ${sel('negspd', [['eco', 'Slow steaming'], ['service', 'Service speed'], ['full', 'Full speed']], n.speed, 'data-i="neg"')}</label>
      ${E.defaultAvoid(G).length || ['red', 'hra', 'bsea'].some(t => E.risk(G, t)) ? `<label class="chk"><input type="checkbox" id="negavoid" data-i="neg" ${n.avoid ? 'checked' : ''}> Avoid war-risk areas (route via the Cape)</label>` : ''}
      <div class="row"><button data-a="negsend" ${n.done ? 'disabled' : ''}>${o.coa ? 'Nominate ship' : 'Send firm offer'}</button>${o.counter && !o.coa && !n.done ? `<button class="ghost" data-a="negacc">Accept their ${F.rate(o.basis, o.counter)}</button>` : ''}</div><div class="log">${n.log.map(l => `<p class="${l[0]}">${esc(l[1])}</p>`).join('')}</div></div></div>`;
  } else if (n.k === 'tc') {
    const CP = SG.CP, cand = activeShips().filter(s => s.cls === o.cls), t = n.t, bb = o.type === 'bb', md = CP.mood(G, o.cls);
    h += `<p class="mute">${esc(o.ch)} (${o.rating}, ${esc(CP.KIND[o.kind] || o.kind)}) seeks a ${esc(c.name)} on ${bb ? 'bareboat' : 'time'} charter for ${yrs(o.yrs)}, delivery by ${F.date(o.deliv)}</p></div><button class="ghost close" data-a="close" aria-label="Close">×</button></div>
      <div class="negg"><div><h3>Your ship</h3>${cand.length ? cand.map(s => { const w = E.canFixTC(G, s); return `<label class="radio"><input type="radio" name="tcship" data-i="neg" value="${s.id}" ${n.ship === s.id ? 'checked' : ''} ${w ? 'disabled' : ''}> ${esc(s.name)} <span class="mute small">${esc(w || status(s))}</span></label>`; }).join('') : '<p class="mute">You have no ship of this type.</p>'}
      <h3>They propose</h3><p><b>${esc(CP.describe(o.want))}</b></p>
      <h3>The market</h3><p class="small"><span class="tag ${md.k === 'strong' ? 'pos' : md.k === 'weak' ? 'neg' : ''}">${esc(md.lvl)}</span> One-year hire is ${F.p(md.x)} of its long-run level; ${esc(md.view)}. ${esc(md.what)}</p>
      <dl class="facts wide"><div><dt>Fixed ${bb ? 'bareboat ' : ''}hire for ${yrs(o.yrs)}</dt><dd>${F.d(o.mkt)}/day</dd></div>${bb ? `<div><dt>Time charter for ${yrs(o.yrs)}</dt><dd>${F.d(CP.mkt(G, o.cls, 'tc', o.yrs))}/day</dd></div>` : `<div><dt>Spot index today</dt><dd>${F.d(G.mk.cur[o.cls].spot * 1000)}/day</dd></div>`}<div><dt>Commission</dt><dd>${(o.comm * 100).toFixed(2)}%</dd></div></dl>
      <h3>Terms ${esc(o.ch)} will discuss</h3><ul class="cpterms">${cpTerms(o, [...Object.keys(CP.H), ...(bb ? [] : ['esc']), 'hhw', 'opt'])}</ul></div>
      <div><h3>Your offer</h3>${U.rivalLine(G, o, n.k)}
      <fieldset class="cpbasis"><legend>Hire</legend>${Object.entries(CP.H).filter(([k]) => o.ok[k] || k === t.h).map(([k, v]) => `<label class="radio" title="${esc(v.tip)}"><input type="radio" name="tch" data-i="neg" value="${k}" ${t.h === k ? 'checked' : ''}> ${esc(v.name)}</label>`).join('')}</fieldset>
      ${cpInputs(t, bb ? 'Bareboat hire' : 'Hire')}
      <fieldset class="cpcl"><legend>Clauses</legend>${cpChk('cp-hhw', t.hhw, o.ok.hhw, 'Hell and high water: hire payable whatever happens', o.no.hhw)}${bb ? '' : cpChk('cp-esc', t.esc, o.ok.esc && t.h === 'fixed', 'Running costs indexed to cost inflation', o.ok.esc ? 'Goes with fixed hire' : o.no.esc)}${cpChk('cp-opt', !!t.opt, o.ok.opt && t.h === 'fixed', `Charterer's option to extend ${yrs(CP.optYrs(o.yrs))}`, o.ok.opt ? 'Goes with fixed hire' : o.no.opt)}${t.opt ? `<label>Hire in the option period ($/day) <input type="number" id="cp-optrate" data-i="neg" step="250" value="${t.opt.rate}" inputmode="decimal"></label>` : ''}</fieldset>
      <div id="est"></div>
      <div class="row"><button data-a="negsend" ${n.done || !n.ship ? 'disabled' : ''}>Send firm offer</button>${o.cterms && !n.done ? `<button class="ghost" data-a="negacc" ${!n.ship ? 'disabled' : ''}>Accept their counter</button>` : ''}</div><div class="log">${n.log.map(l => `<p class="${l[0]}">${esc(l[1])}</p>`).join('')}</div></div></div>`;
  } else if (n.k === 'cin') {
    const CP = SG.CP, t = n.t;
    h += `<p class="mute">${esc(o.owner)} offers a ${o.age}-year-old ${esc(c.name)} for ${yrs(o.yrs)}, delivery ${esc(F.pn(o.port))}</p></div><button class="ghost close" data-a="close" aria-label="Close">×</button></div>
      <div class="negg"><div><dl class="facts wide"><div><dt>Owner's ask</dt><dd>${F.d(o.ask)}/day</dd></div><div><dt>Market for the period</dt><dd>${F.d(o.mkt)}/day</dd></div><div><dt>Spot index today</dt><dd>${F.d(G.mk.cur[o.cls].spot * 1000)}/day</dd></div></dl>
      <h3>Terms the owner will discuss</h3><ul class="cpterms">${cpTerms(o, ['fixed', 'index', 'opt'], { fixed: 'One daily rate for the whole period: your cost is certain.', index: 'Hire follows the spot index: you pay more when the market rises and less when it falls, in step with what the ship earns.', opt: 'An option to keep the ship longer at a set hire. You declare it if the market is higher by then, so owners want more firm hire for it.' })}</ul></div>
      <div><h3>Your bid</h3>${U.rivalLine(G, o, n.k)}
      <fieldset class="cpbasis"><legend>Hire</legend>${['fixed', 'index'].filter(k => o.ok[k] || k === t.h).map(k => `<label class="radio" title="${esc(CP.H[k].tip)}"><input type="radio" name="tch" data-i="neg" value="${k}" ${t.h === k ? 'checked' : ''}> ${esc(CP.H[k].name)}</label>`).join('')}</fieldset>
      ${cpInputs(t, 'Hire')}
      <fieldset class="cpcl"><legend>Clauses</legend>${cpChk('cp-opt', !!t.opt, o.ok.opt && t.h === 'fixed', `Your option to extend ${yrs(CP.optYrs(o.yrs))}`, o.ok.opt ? 'Goes with fixed hire' : o.no.opt)}${t.opt ? `<label>Hire in the option period ($/day) <input type="number" id="cp-optrate" data-i="neg" step="250" value="${t.opt.rate}" inputmode="decimal"></label>` : ''}</fieldset>
      <div id="est"></div>
      <div class="row"><button data-a="negsend" ${n.done ? 'disabled' : ''}>Send firm bid</button>${o.cterms && !n.done ? `<button class="ghost" data-a="negacc">Accept their counter</button>` : ''}</div><div class="log">${n.log.map(l => `<p class="${l[0]}">${esc(l[1])}</p>`).join('')}</div></div></div>`;
  } else {
    const v = M.value(G, o.cls, o.age, o.condShown, o.ext) * 1e6;
    h += `<p class="mute">${esc(c.name)} (${esc(c.size)}), built ${SG.yearOf(o.built)} in ${esc(SG.YARDS[o.yard].name)}, offered by ${esc(o.seller)}, lying ${esc(F.pn(o.port))}</p></div><button class="ghost close" data-a="close" aria-label="Close">×</button></div>
      <div class="negg"><div>${SP.side(o.cls, '#8a9aa1', false)}<dl class="facts wide"><div><dt>Asking</dt><dd>${F.m(o.ask)}</dd></div><div><dt>Your valuation</dt><dd>${F.m(v)}</dd></div><div><dt>Condition</dt><dd>${condBar(o.condShown)} ${Math.round(o.condShown)}% ${o.inspected ? '(inspected)' : '(broker estimate)'}</dd></div><div><dt>Fittings</dt><dd>${[o.ext.eco && 'eco', o.ext.scrubber && 'scrubber', o.ext.bwts && 'BWTS'].filter(Boolean).join(', ') || 'none'}</dd></div></dl>
      ${o.inspected ? '' : `<button class="ghost" data-a="inspect" data-id="${o.id}">Inspect her (${F.k(15000 * E.idx(G))}): superintendent and class records</button>`}<p class="mute small">10% deposit on signing, balance on delivery in about a month.</p></div>
      <div><h3>Your offer</h3>${U.rivalLine(G, o, n.k)}<label>Price ($) <input type="number" id="negrate" data-i="neg" step="100000" value="${n.rate}" inputmode="decimal"></label><p id="est" class="mute small"></p><div class="row"><button data-a="negsend" ${n.done ? 'disabled' : ''}>Send firm offer</button>${o.counter && !n.done ? `<button class="ghost" data-a="negacc">Accept their ${F.m(o.counter)}</button>` : ''}</div><div class="log">${n.log.map(l => `<p class="${l[0]}">${esc(l[1])}</p>`).join('')}</div></div></div>`;
  }
  return h;
};
U.negCalc = () => {
  const n = U.neg; if (!n) return; const el = $('#est'); if (n.done) { if (el && n.estHtml) el.innerHTML = n.estHtml; return; }
  const o = findOffer(n.k, n.id); if (!o) return;
  const ri = $('#negrate'); if (ri) n.rate = +ri.value || 0;
  if (!el) return;
  if (n.k === 'voy') {
    const s = E.ship(G, n.ship); n.speed = ($('#negspd') || {}).value || n.speed; const av = $('#negavoid'); if (av) n.avoid = av.checked;
    const e = E.estimate(G, s, o, n.speed, { rate: o.fixedRate ?? n.rate, avoid: n.avoid ? E.defaultAvoid(G).concat(['red', 'hra', 'suez'].filter(t => E.risk(G, t))) : [] });
    if (!e) { el.innerHTML = '<p class="mute">Ship not available.</p>'; return; }
    const rows = o.basis === 'trip' ? [['Hire income (' + e.hireDays.toFixed(1) + ' days)', e.gross - o.bb], ['Ballast bonus', o.bb], ['Commissions', -e.comm], ['Bunkers on ballast leg', -e.fuelCost], ['War risk and security', -e.war]]
      : [['Gross freight', e.gross], ['Commissions', -e.comm], ['Expected demurrage / despatch', e.expDem], ['Bunkers (' + F.n(e.fuelT) + ' t)', -e.fuelCost], ['Port costs', -e.ports], ['Canal tolls', -e.canal], ['EU ETS', -e.ets], ['War risk and security', -e.war]];
    el.innerHTML = `<table class="mini est"><tbody>${rows.filter(r => r[1]).map(([l, v]) => `<tr><td>${esc(l)}</td><td class="${v < 0 ? 'neg' : ''}">${F.k(v)}</td></tr>`).join('')}<tr class="tot"><td>Net voyage result</td><td>${F.k(e.tce * e.days)}</td></tr><tr><td>Voyage days: ${e.bal ? 'ballast ' + e.bal.days.toFixed(1) + ' (' + F.n(e.bal.nm) + ' nm) + ' : ''}${e.idleDays > 0.5 ? 'waiting ' + e.idleDays.toFixed(1) + ' + ' : ''}laden ${e.lad.days.toFixed(1)} (${F.n(e.lad.nm)} nm) + ports</td><td>${e.days.toFixed(1)}</td></tr><tr class="tot"><td>Time-charter equivalent</td><td class="${e.tce < 0 ? 'neg' : 'pos'}">${F.d(e.tce)}/day</td></tr></tbody></table>
      <p class="small ${e.late ? 'neg' : 'mute'}">Arrival at ${esc(F.pn(o.load))} about ${F.date(e.eta)}${e.late ? ' — after the cancelling date: charterers may cancel' : ''}. Route: ${esc(e.lad.tags.filter(t => t === 'suez' || t === 'panama').map(t => t === 'suez' ? 'Suez Canal' : 'Panama Canal').join(', ') || 'open sea')}${e.lad.tags.some(t => ['red', 'hra', 'bsea', 'gog'].includes(t)) ? ' through a war-risk area' : ''}. Market TCE ${F.d(G.mk.cur[s.cls].spot * 1000)}/day.</p>`;
  } else if (n.k === 'tc' || n.k === 'cin') {
    const CP = SG.CP, inn = n.k === 'cin', rr = document.querySelector('input[name=tcship]:checked'); if (rr) n.ship = +rr.value;
    if (cpRead(o, n, inn ? CP.scoreIn : CP.score)) return refreshNeg();
    const t = n.t, why = CP.check(o, t), s = !inn && n.ship && E.ship(G, n.ship), b = document.querySelector('[data-a=negsend]');
    if (b) b.disabled = n.done || (!inn && !n.ship) || !!why;
    if (why) { el.innerHTML = `<p class="neg small">${esc(why)}</p>`; return; }
    const p = CP.price(G, o.cls, o.type || 'tc', o.yrs, t), bb = o.type === 'bb', row = (l, v, c = '') => `<tr><td>${esc(l)}</td><td class="${c}">${v}</td></tr>`;
    const esx = t.esc ? p.fe - CP.price(G, o.cls, o.type, o.yrs, Object.assign({}, t, { esc: false, opt: null, hhw: false })).fe : 0;
    const worth = inn ? p.fe - p.opt : p.own, vs = inn ? o.mkt - worth : worth - o.mkt;
    let rows = t.h === 'fixed' ? row(bb ? 'Bareboat hire' : 'Hire', F.d(t.rate) + '/day') : row('Expected average hire', F.d(p.mu) + '/day') + row('In a weak or strong market (1 year in 10)', `${F.d(p.lo)} – ${F.d(p.hi)}/day`);
    if (esx) rows += row('Cost indexation, expected over the period', '+' + F.d(esx) + '/day');
    if (t.opt) rows += inn ? row('Your extension option is worth', '+' + F.d(p.opt) + '/day') : row('Their extension option costs you', '−' + F.d(p.opt) + '/day', 'neg');
    if (p.hhw) rows += row('Hell-and-high-water protection', '+' + F.d(p.hhw) + '/day');
    rows += `<tr class="tot"><td>${inn ? 'Cost to you as fixed hire' : 'Worth to you as fixed hire'}</td><td class="${vs >= 0 ? 'pos' : 'neg'}">${F.d(worth)}/day</td></tr>` + row(`Fixed ${bb ? 'bareboat ' : ''}market hire for ${yrs(o.yrs)}`, F.d(o.mkt) + '/day');
    const opx = s ? E.runCosts(G, s, true).total : 0;
    el.innerHTML = `<table class="mini est"><tbody>${rows}</tbody></table>
      <p class="mute small">${inn ? `About ${F.m(p.mu * o.yrs * 365)} of hire over the period. You pay bunkers, port costs and tolls and keep the freight.` : bb ? 'The charterer crews, runs, insures and dry-docks the ship: you have no running costs, and she comes back more worn.' : `Net of ${(o.comm * 100).toFixed(2)}% commission${s ? `, against running costs of about ${F.d(opx)}/day for ${esc(s.name)}` : ''}.`}${t.h !== 'fixed' || t.opt ? ' Values are risk-adjusted: certain hire is worth a little more than the same expected hire.' : ''}</p>
      ${t.h !== 'fixed' ? cpPayoff(o, t, p) : ''}`;
  } else {
    const bal = n.rate * 0.9, left = E.liquidity(G) - n.rate * 0.1 - (G.snpDeals || []).reduce((a, d) => a + (d.done ? 0 : d.price - d.dep), 0), can = E.canPay(G, o.val) - E.liquidity(G) + left;
    el.innerHTML = `Deposit ${F.m(n.rate * 0.1)} now, balance ${F.m(bal)} on delivery in three to six weeks. Cash and funds ${F.m(E.liquidity(G))}.${n.done || left >= bal ? '' : can >= bal ? ` <b class="warnline">You will be ${F.m(bal - left)} short and need a loan on the ship once she is delivered.</b>` : ' <b class="neg">You could not pay the balance, even with a mortgage on the ship: the seller would cancel and keep the deposit.</b>'}`;
  }
};
U.negSend = acceptCounter => {
  const n = U.neg, o = findOffer(n.k, n.id); if (!o || n.done) return; n.o = o; const est0 = $('#est'); n.estHtml = est0 ? est0.innerHTML : null;
  const x = acceptCounter ? o.counter : (o.fixedRate ?? n.rate);
  if (n.k === 'voy') {
    const s = E.ship(G, n.ship), why = E.canFix(G, s, o); if (why) { n.log.push(['neg', why]); return refreshNeg(); }
    const e = E.estimate(G, s, o, n.speed, { rate: x }); if (e && e.late) { n.log.push(['neg', 'Charterers decline: the ship cannot make the laycan.']); return refreshNeg(); }
    const res = o.coa || acceptCounter ? { res: 'accept', rate: x } : E.negotiate(G, o, x, 'owner', s);
    if (res.res === 'accept') { E.fixVoyage(G, s, o, x, n.speed, n.avoid ? E.defaultAvoid(G).concat(['red', 'hra', 'suez'].filter(t => E.risk(G, t))) : []); n.done = true; n.log.push(['pos', `Fixed at ${F.rate(o.basis, x)}, subject to ${o.kind === 'major' ? 'vetting' : 'stem and receivers\' approval'}. Subjects lift tomorrow.`]); }
    else if (res.res === 'counter') n.log.push(['', `${o.ch} counter at ${F.rate(o.basis, res.rate)}.`]);
    else { n.done = true; n.log.push(['neg', res.msg]); G.orders = G.orders.filter(q => q !== o); }
  } else if (n.k === 'tc') {
    const CP = SG.CP, s = E.ship(G, n.ship), why = s && E.canFixTC(G, s); if (!s || why) { n.log.push(['neg', why || 'Choose a ship']); return refreshNeg(); }
    const t = acceptCounter ? o.cterms : n.t, bad = CP.check(o, t); if (bad) { n.log.push(['neg', bad]); return refreshNeg(); }
    const res = acceptCounter ? { res: 'accept' } : E.negotiate(G, o, CP.score(G, o, t), 'owner', s);
    if (res.res === 'accept') { E.fixTC(G, s, o, t); G.tcEnq = G.tcEnq.filter(q => q !== o); n.done = true; n.log.push(['pos', `${o.ch} accepts ${CP.describe(t)} for ${yrs(o.yrs)}, subject to inspection.`]); }
    else if (res.res === 'counter') { o.cterms = CP.solve(G, o, t, res.rate); n.t = JSON.parse(JSON.stringify(o.cterms)); n.log.push(['', `${o.ch} counters: ${CP.describe(o.cterms)}.`]); }
    else { n.done = true; n.log.push(['neg', res.msg]); G.tcEnq = G.tcEnq.filter(q => q !== o); }
  } else if (n.k === 'cin') {
    const CP = SG.CP, t = acceptCounter ? o.cterms : n.t, bad = CP.check(o, t); if (bad) { n.log.push(['neg', bad]); return refreshNeg(); }
    const res = acceptCounter ? { res: 'accept' } : E.negotiate(G, o, CP.scoreIn(G, o, t), 'buyer');
    if (res.res === 'accept') { const s = E.charterIn(G, o, CP.price(G, o.cls, 'tc', o.yrs, t).fe, t); n.done = true; n.log.push(['pos', `Fixed: ${s.name} delivers at ${F.pn(o.port)} on ${CP.describe(t)}.`]); }
    else if (res.res === 'counter') { o.cterms = CP.solve(G, o, t, res.rate, CP.scoreIn); n.t = JSON.parse(JSON.stringify(o.cterms)); n.log.push(['', `Owners counter: ${CP.describe(o.cterms)}.`]); }
    else { n.done = true; n.log.push(['neg', res.msg]); G.cin = G.cin.filter(q => q !== o); }
  } else {
    if (E.liquidity(G) < x * 0.1) { n.log.push(['neg', 'Not enough cash or investments for the 10% deposit.']); return refreshNeg(); }
    const res = acceptCounter ? { res: 'accept' } : E.negotiate(G, o, x, 'buyer');
    if (res.res === 'accept') { E.buyShip(G, o, x); n.done = true; n.log.push(['pos', `Sellers accept ${F.m(x)}. Memorandum of Agreement signed.`]); }
    else if (res.res === 'counter') n.log.push(['', `Sellers counter at ${F.m(res.rate)}.`]);
    else { n.done = true; n.log.push(['neg', res.msg]); G.snp = G.snp.filter(q => q !== o); }
  }
  refreshNeg(); U.dirty = true;
};
const refreshNeg = () => { const keep = U.neg, est = $('#est'); if (est && keep && keep.done && !keep.estHtml) keep.estHtml = est.innerHTML; $('#mbox').innerHTML = negHtml(); U.neg = keep; U.negCalc(); };

// ---------- events ----------
const A = U.A = {
  tab: d => U.go(d.t), go: d => { if (d.s) U.sub[d.t] = d.s; U.go(d.t, d.ct ? { chTab: d.ct } : {}); },
  subtab: d => { U.sub[d.t] = d.k; if (SG.FH) SG.FH.hide(); U.render(true); },
  spd: d => { const s = +d.s; if (s && U.modal) return; U.setSpeed(U.speed === s && s ? 0 : s); },
  zoom: d => { if (!U.map) return; if (+d.f === 0) U.map.fit(); else U.map.zoom(+d.f); },
  unsel: () => { U.selShip = null; if (U.map) U.map.sel = null; U.shipCard(); },
  locate: d => { U.selShip = +d.id; U.go('bridge'); const s = E.ship(G, +d.id); if (U.map && s) { U.map.sel = s.id; U.map.center(s.pos[0], s.pos[1]); U.map.k = Math.max(U.map.k, 4); } U.shipCard(); },
  ship: d => U.shipModal(+d.id), close: () => U.close(),
  employ: d => { U.chShip = +d.id; U.chTab = 'voy'; if (U.modal) U.close(); U.go('charter'); },
  employtc: d => { U.chTab = 'tc'; if (U.modal) U.close(); U.go('charter'); },
  ctab: d => { U.chTab = d.k; U.render(true); }, chship: d => { U.chShip = +d.id; U.render(true); }, cinseg: d => { U.cinSeg = d.k; U.render(true); },
  neg: d => U.negOpen(d.k, d.id), negsend: () => U.negSend(false), negacc: () => U.negSend(true),
  inspect: d => { const o = G.snp.find(x => x.id === +d.id); if (o) { E.inspect(G, o); refreshNeg(); } },
  decide: d => { E.resolve(G, +d.id, d.o); U.dirty = true; U.bridgeSide(); U.header(); if (G.over) { U.setSpeed(0); U.gameOver(); } },
  dismiss: d => { G.alerts = G.alerts.filter(a => a.id !== +d.id); U.bridgeSide(); },
  joinpool: d => { const s = E.ship(G, +d.id); if (s.voy && s.voy.kind !== 'trade') return U.toast('Not yet', 'She can join the pool when open.'); E.joinPool(G, s); U.toast('Pool entry on subjects', `${s.name} will join after the pool manager's inspection.`); U.refresh(); },
  leavepool: d => { E.leavePool(G, E.ship(G, +d.id)); U.refresh(); },
  repo: d => { const s = E.ship(G, +d.id); E.reposition(G, s, $('#repo').value, s.speed); U.refresh(); },
  dock: d => { const s = E.ship(G, +d.id), y = $('#dock-' + s.id).value; E.goDock(G, s, y); U.refresh(); },
  layup: d => { E.layup(G, E.ship(G, +d.id), d.k); U.refresh(); }, react: d => { E.reactivate(G, E.ship(G, +d.id)); U.refresh(); },
  sell: d => { E.sellShip(G, E.ship(G, +d.id), d.k); U.refresh(); }, unlist: d => { const s = E.ship(G, +d.id); s.forSale = null; U.refresh(); },
  scrap: d => { const err = E.scrapShip(G, E.ship(G, +d.id), d.k === '1'); if (err) U.toast('Not allowed', err); U.refresh(); },
  coaq: () => { U.coaCls = $('#coacls').value; const q = E.coaQuote(G, U.coaCls); if (q && q.err) { U.coaQ = null; U.toast('No quote', q.err); } else U.coaQ = q; U.render(true); },
  coaok: () => { if (U.coaQ) { E.acceptCoa(G, U.coaQ); U.coaQ = null; U.render(true); } }, coano: () => { U.coaQ = null; U.render(true); },
};
U.refresh = () => { if (U.modal && U.shipOpen) { const s = E.ship(G, U.shipOpen); if (s) $('#mbox').innerHTML = shipHtml(s); else U.close(); } U.dirty = true; U.render(false); };
const C = U.C = {
  auto: (el) => { E.ship(G, +el.dataset.id).auto = el.checked; },
  speed: (el) => { E.ship(G, +el.dataset.id).speed = el.value; },
  mgmt: (el) => { E.setMgmt(G, E.ship(G, +el.dataset.id), el.value); U.refresh(); },
  maint: (el) => { E.ship(G, +el.dataset.id).maint = el.value; U.refresh(); },
  flag: (el) => { E.reflag(G, E.ship(G, +el.dataset.id), el.value); U.refresh(); },
  soc: (el) => { E.setSoc(G, E.ship(G, +el.dataset.id), el.value); U.refresh(); },
  lifex: el => { const s = E.ship(G, +el.dataset.id); s.lifex = el.value || null; U.refresh(); },
  dockyard: el => { U.dockYard[+el.dataset.id] = el.value; U.refresh(); },
  retro: (el) => { const s = E.ship(G, +el.dataset.id); s.retro = s.retro.filter(k => k !== el.value); if (el.checked) s.retro.push(el.value); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  const fn = A[b.dataset.a]; if (fn) { e.preventDefault(); fn(b.dataset, b); }
});
document.addEventListener('change', e => { const el = e.target; if (el.dataset && el.dataset.c && C[el.dataset.c]) C[el.dataset.c](el); if (el.dataset && el.dataset.i === 'neg') U.negCalc(); if (el.dataset && el.dataset.i && U.I[el.dataset.i]) U.I[el.dataset.i](el); });
document.addEventListener('input', e => { const el = e.target; if (el.dataset && el.dataset.i === 'neg') U.negCalc(); else if (el.dataset && el.dataset.i && U.I[el.dataset.i]) U.I[el.dataset.i](el); });
U.I = {};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && U.modal) { U.close(); return; }
  if (/INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) return;
  if (!G || $('#game').hidden) return;
  if (e.key === ' ') { e.preventDefault(); U.setSpeed(U.speed ? 0 : (U.lastSpeed || 1)); }
  if (/^[1-4]$/.test(e.key)) U.setSpeed(+e.key);
});
const spd0 = U.setSpeed; U.setSpeed = s => { if (s) U.lastSpeed = s; spd0(s); };
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !U.neg) U.close(); });
LK.wire(U);
$('#cname').addEventListener('input', () => { const n = $('#cname').value.trim().slice(0, 40); LK.ed.name = n; if (!LK.ed.own) LK.ed.logo.txt = LK.initials(n); LK.redraw(); });
$('#shq').innerHTML = SG.HQS.map(h => `<option value="${h.id}" ${h.id === 'PIR' ? 'selected' : ''}>${esc(h.full)}</option>`).join('');
['syear', 'sstart', 'scap', 'shq'].forEach(id => { $('#' + id).addEventListener('input', U.setupPreview); $('#' + id).addEventListener('change', U.setupPreview); });
$('#shist').addEventListener('change', U.setupMode);
$('#setupform').addEventListener('submit', e => { e.preventDefault(); U.newGame(); });
$('#continue').addEventListener('click', () => { try { G = SG.readSave(U.unpack(U.store.get(KEY))); U.enter(); } catch (err) { U.toast('Could not load', 'The saved game is damaged.'); } });

// label stacked table cells on phones; keep the sticky tab bar under the header
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; const t = c.closest('table'); c.dataset.l = (t.tHead && t.tHead.rows[0].cells[i] ? t.tHead.rows[0].cells[i].textContent : ''); } }).observe(document.body, { childList: true, subtree: true });
const topRO = new ResizeObserver(() => document.documentElement.style.setProperty('--toph', document.querySelector('.top').offsetHeight + 'px')); topRO.observe(document.querySelector('.top'));
})();
