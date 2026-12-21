// The company's look: ship colours and design (G.look) and the house flag that serves as its logo (G.logo).
// House flags are built like real ones: a cloth shape, a division of the field, and an emblem or initials, often on a
// disc or diamond. Saves from before this existed have neither, so LK.of and LK.logo fall back to the old funnel colour.
(function () {
const SG = window.SG, esc = SG.CH.esc;
const LK = SG.LK = {};

// ---------- options ----------
const HULLS = [['#22313a', 'Black'], ['#16325c', 'Navy'], ['#1c5f9e', 'Blue'], ['#58a6c9', 'Light blue'], ['#1f5f4a', 'Green'], ['#8e2430', 'Dark red'], ['#d4572a', 'Orange'], ['#6c7a81', 'Grey'], ['#dfe5e6', 'White']];
const BOOTS = [['#b8412e', 'Red'], ['#7e2f2a', 'Dark red'], ['#2f6f58', 'Green'], ['#2a5d86', 'Blue'], ['#3d4549', 'Black']];
const HOUSES = [['#f2f5f5', 'White'], ['#f1e6c8', 'Cream'], ['#d9e4e8', 'Light grey'], ['#e8d3a6', 'Buff']];
const DECKS = [['#7a4a2a', 'Red-brown'], ['#3e6b4f', 'Green'], ['#5d6e75', 'Grey'], ['#2f5f86', 'Blue'], ['#a5552f', 'Rust']];
const PAINT = [['#ff5b14', 'Orange'], ['#d4232f', 'Red'], ['#8e1f2f', 'Burgundy'], ['#f2c230', 'Yellow'], ['#1e9d6c', 'Green'], ['#0f4f3f', 'Dark green'], ['#1f6fd1', 'Blue'], ['#12305c', 'Navy'], ['#1b2328', 'Black'], ['#f4f6f6', 'White']];
LK.OPT = {
  look: {
    hull: { n: 'Hull', col: HULLS }, boot: { n: 'Below the waterline', col: BOOTS }, house: { n: 'Accommodation', col: HOUSES }, deck: { n: 'Deck and hatch covers', col: DECKS },
    hd: { n: 'Hull design', opt: [['plain', 'Plain'], ['line', 'Stripe below the deck'], ['water', 'Stripe at the waterline'], ['twin', 'Two stripes'], ['bow', 'Slanted bars at the bow']] },
    side: { n: 'On the ship’s side', opt: [['none', 'Nothing'], ['name', 'Company name'], ['logo', 'Logo'], ['both', 'Logo and name']] },
    line: { n: 'Stripes and lettering', col: PAINT, on: l => l.hd !== 'plain' || l.side === 'name' || l.side === 'both' },
    fd: { n: 'Funnel design', opt: [['plain', 'Plain'], ['band', 'One band'], ['twin', 'Two bands'], ['half', 'Two halves'], ['logo', 'Logo'], ['blogo', 'Logo on a band']] },
    fun: { n: 'Funnel', col: PAINT }, band: { n: 'Funnel bands', col: PAINT, on: l => /band|twin|half|blogo/.test(l.fd) },
    top: { n: 'Funnel top', opt: [['black', 'Black'], ['same', 'Funnel colour']] },
  },
  logo: {
    shape: { n: 'Flag shape', pic: 1, opt: [['rect', 'Rectangle'], ['swallow', 'Swallowtail'], ['burgee', 'Tapered swallowtail'], ['taper', 'Tapered'], ['pennant', 'Pennant']] },
    fly: { n: 'Cloth', pic: 1, opt: [['flat', 'Flat'], ['wave', 'Waving']] },
    field: { n: 'Pattern', pic: 1, opt: [['plain', 'One colour'], ['band', 'Middle band'], ['edges', 'Top and bottom stripes'], ['stripes', 'Five stripes'], ['half', 'Upper and lower half'], ['hoist', 'Panel at the pole'], ['pale', 'Upright band'], ['diag', 'Diagonal halves'], ['sash', 'Diagonal band'], ['cross', 'Cross'], ['nordic', 'Off-centre cross'], ['saltire', 'Diagonal cross'], ['quarter', 'Quarters'], ['chevron', 'Triangle at the pole'], ['canton', 'Corner panel'], ['border', 'Border']] },
    c1: { n: 'Main colour', col: PAINT }, c2: { n: 'Second colour', col: PAINT, on: l => l.field !== 'plain' },
    back: { n: 'Behind the emblem', pic: 1, opt: [['none', 'Nothing'], ['disc', 'Disc'], ['diamond', 'Diamond']], on: l => l.sym !== 'none' },
    c4: { n: 'Disc or diamond colour', col: PAINT, on: l => l.sym !== 'none' && l.back !== 'none' },
    sym: { n: 'Emblem', pic: 1, opt: [['none', 'None'], ['text', 'Initials'], ['star', 'Star'], ['anchor', 'Anchor'], ['wheel', 'Ship’s wheel'], ['compass', 'Compass rose'], ['sun', 'Sun'], ['waves', 'Waves'], ['bow', 'Ship’s bow'], ['gull', 'Gull'], ['crown', 'Crown'], ['ring', 'Ring']] },
    font: { n: 'Lettering', opt: [['sans', 'Plain'], ['serif', 'Classic']], on: l => l.sym === 'text' },
    pos: { n: 'Emblem position', opt: [['mid', 'Centre'], ['hoist', 'At the pole'], ['corner', 'Upper corner']], on: l => l.sym !== 'none' },
    c3: { n: 'Emblem colour', col: PAINT, on: l => l.sym !== 'none' },
  },
};
// initials leave out words such as Shipping or Lines when the name has others
const TRADE = /^(SHIPPING|SHIPS?|LINES?|MARITIME|MARINE|TANKERS?|BULKERS?|CARRIERS?|COMPANY|CO|GROUP|LTD|INC|GMBH|AG|PLC|LLC|THE|AND|OF)$/;
LK.initials = name => { const all = String(name || '').toUpperCase().replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean), own = all.filter(x => !TRADE.test(x)), w = own.length ? own : all; return (w.length > 1 ? w.slice(0, 3).map(x => x[0]).join('') : (w[0] || 'B').slice(0, 1)); };
const LOOK = { hull: '#22313a', boot: '#b8412e', house: '#f2f5f5', deck: '#7a4a2a', hd: 'plain', side: 'none', line: '#f4f6f6', fd: 'plain', fun: '#ff5b14', band: '#f4f6f6', top: 'black' };
const LOGO = { shape: 'rect', fly: 'flat', field: 'edges', c1: '#f4f6f6', c2: '#12305c', back: 'none', c4: '#f4f6f6', sym: 'text', font: 'sans', pos: 'mid', c3: '#ff5b14', txt: 'B' };
LK.start = name => ({ look: { ...LOOK, fd: 'blogo', side: 'name', hd: 'water', line: '#f4f6f6' }, logo: { ...LOGO, txt: LK.initials(name) } });
// only known options and plain hex colours get into the drawings: a pasted save can hold anything
const clean = (part, x, def) => { const o = { ...def }; for (const k in LK.OPT[part]) { const q = LK.OPT[part][k], v = x && x[k]; if (typeof v === 'string' && (q.col ? /^#[0-9a-f]{6}$/i.test(v) : q.opt.some(p => p[0] === v))) o[k] = v; } if (part === 'logo') o.txt = String((x && x.txt) ?? def.txt).slice(0, 4); return o; };
LK.logo = G => clean('logo', G.logo, { ...LOGO, c3: G.livery || LOGO.c3, txt: LK.initials(G.name) });
LK.look = G => clean('look', G.look, { ...LOOK, fun: G.livery || LOOK.fun });
// what SP.side and SP.top need. A chartered-in ship keeps her owner's paint and carries only the charterer's funnel.
LK.of = (G, s) => { const l = LK.look(G); if (s && s.own === 'tcin') Object.assign(l, { hull: '#4b5a62', boot: LOOK.boot, house: LOOK.house, deck: LOOK.deck, hd: 'plain', side: 'none' }); l.logo = LK.logo(G); l.name = G.name; return l; };
LK.set = (G, look, logo) => { G.look = clean('look', look, LOOK); G.logo = clean('logo', logo, LOGO); G.livery = G.look.fun; };
LK.mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');

// ---------- the flag, 60 x 40 ----------
const SHAPE = { rect: [[0, 0], [60, 0], [60, 40], [0, 40]], swallow: [[0, 0], [60, 0], [46, 20], [60, 40], [0, 40]], burgee: [[0, 0], [60, 7], [47, 20], [60, 33], [0, 40]], taper: [[0, 0], [60, 10], [60, 30], [0, 40]], pennant: [[0, 0], [60, 20], [0, 40]] };
const R = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const FIELD = {
  plain: [], band: [R(0, 13, 60, 14)], edges: [R(0, 0, 60, 8), R(0, 32, 60, 8)], stripes: [R(0, 8, 60, 8), R(0, 24, 60, 8)], half: [R(0, 20, 60, 20)], hoist: [R(0, 0, 20, 40)], pale: [R(20, 0, 20, 40)],
  diag: [[[0, 40], [60, 0], [60, 40]]], sash: [[[0, 40], [0, 29], [43, 0], [60, 0], [60, 11], [17, 40]]], cross: [R(25, 0, 10, 40), R(0, 15, 60, 10)], nordic: [R(15, 0, 9, 40), R(0, 15.5, 60, 9)],
  saltire: [[[0, 0], [8, 0], [60, 35], [60, 40], [52, 40], [0, 5]], [[60, 0], [52, 0], [0, 35], [0, 40], [8, 40], [60, 5]]], quarter: [R(0, 0, 30, 20), R(30, 20, 30, 20)], chevron: [[[0, 0], [28, 20], [0, 40]]], canton: [R(0, 0, 27, 20)], border: 'border',
};
const f1 = n => +n.toFixed(1);
const rays = (n, a, b, w, off = 0) => Array.from({ length: n }, (_, i) => { const t = off + i / n * 2 * Math.PI, c = Math.sin(t), s = -Math.cos(t); return `<line x1="${f1(c * a)}" y1="${f1(s * a)}" x2="${f1(c * b)}" y2="${f1(s * b)}" stroke-width="${w}"/>`; }).join('');
const starPts = (n, r) => Array.from({ length: n * 2 }, (_, i) => { const t = i * Math.PI / n, q = i % 2 ? r : 10; return `${f1(Math.sin(t) * q)},${f1(-Math.cos(t) * q)}`; }).join(' ');
// emblems on a field from -10 to 10; c is the emblem colour
const SYM = {
  star: c => `<polygon points="${starPts(5, 4)}" fill="${c}"/>`,
  compass: c => `<circle r="6.2" fill="none" stroke="${c}" stroke-width="1.1"/><polygon points="${starPts(4, 2.6)}" fill="${c}"/>`,
  anchor: c => `<g fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cy="-7.4" r="2"/><path d="M0 -5.2V9M-4.4 -2.4H4.4M-8.2 2.6C-7.4 7 -4 9 0 9C4 9 7.4 7 8.2 2.6"/></g>`,
  wheel: c => `<g fill="none" stroke="${c}"><circle r="6" stroke-width="2"/><g stroke-linecap="round">${rays(8, 1.5, 9.4, 1.5)}</g></g><circle r="2.2" fill="${c}"/>`,
  sun: c => `<circle r="5" fill="${c}"/><g stroke="${c}" stroke-linecap="round">${rays(12, 6.8, 9.6, 1.6)}</g>`,
  waves: c => `<g fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round">${[-5.5, 0, 5.5].map(y => `<path d="M-9.5 ${y}q2.4 -3.4 4.75 0t4.75 0t4.75 0t4.75 0"/>`).join('')}</g>`,
  bow: c => `<path d="M0 -9.5L7.5 -6.5C7.5 0 4.5 5 0.8 8V-7H-0.8V8C-4.5 5 -7.5 0 -7.5 -6.5Z" fill="${c}"/><path d="M-9.5 8.8q2.4 -2.4 4.75 0t4.75 0t4.75 0t4.75 0" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`,
  gull: c => `<path d="M-10 -3C-6.5 -7 -2.5 -5.5 0 -0.5C2.5 -5.5 6.5 -7 10 -3C6.5 -3.6 3.6 -1 1.4 4.5L0 6.5L-1.4 4.5C-3.6 -1 -6.5 -3.6 -10 -3Z" fill="${c}"/>`,
  crown: c => `<path d="M-9 5L-9.5 -5L-4.8 -0.5L0 -8L4.8 -0.5L9.5 -5L9 5Z" fill="${c}"/><rect x="-9" y="6.2" width="18" height="2.4" fill="${c}"/>`,
  ring: c => `<circle r="7.6" fill="none" stroke="${c}" stroke-width="3.6"/>`,
};
let uid = 0;
// inner drawing in flag units; o.flat ignores the waving cloth (small flags on ships)
LK.draw = (l, o = {}) => {
  const id = 'lk' + (++uid), wave = l.fly === 'wave' && !o.flat, dy = x => wave ? 2.6 * Math.sin(x / 60 * 2 * Math.PI) : 0;
  const path = p => { let d = ''; p.forEach((a, i) => { const b = p[(i + 1) % p.length], n = wave && a[0] !== b[0] ? 12 : 1; for (let j = 0; j < n; j++) { const x = a[0] + (b[0] - a[0]) * j / n, y = a[1] + (b[1] - a[1]) * j / n; d += `${d ? 'L' : 'M'}${f1(x)} ${f1(y + dy(x))}`; } }); return d + 'Z'; };
  const out = path(SHAPE[l.shape]), fld = FIELD[l.field];
  let g = `<defs><clipPath id="${id}"><path d="${out}"/></clipPath>${wave ? `<linearGradient id="${id}g">${[[0, '#000', 0.06], [0.25, '#fff', 0.2], [0.55, '#000', 0.2], [0.8, '#fff', 0.14], [1, '#000', 0.12]].map(s => `<stop offset="${s[0]}" stop-color="${s[1]}" stop-opacity="${s[2]}"/>`).join('')}</linearGradient>` : ''}</defs><g clip-path="url(#${id})"><path d="${out}" fill="${l.c1}"/>`;
  g += fld === 'border' ? `<path d="${out}" fill="none" stroke="${l.c2}" stroke-width="10"/>` : fld.map(p => `<path d="${path(p)}" fill="${l.c2}"/>`).join('');
  if (l.sym !== 'none') {
    const corner = l.pos === 'corner', cx = corner ? 13.5 : l.pos === 'hoist' ? (l.shape === 'pennant' ? 13 : 15) : l.shape === 'pennant' ? 19 : l.shape === 'rect' ? 30 : 26, cy = corner ? (l.shape === 'pennant' ? 14 : l.shape === 'rect' || l.shape === 'swallow' ? 10 : 12) : 20;
    const r = corner ? 7.5 : l.pos === 'hoist' || l.shape === 'pennant' ? 11 : 14.5; // room for the emblem and what is behind it
    const wide = l.back === 'diamond' && !corner && l.pos === 'mid' && l.shape !== 'pennant' ? 24 : r * 1.25, e = l.back === 'none' ? r * 0.9 : l.back === 'disc' ? r * 0.66 : r * (wide > 20 ? 0.62 : 0.5);
    g += `<g transform="translate(${cx} ${f1(cy + dy(cx))})">${l.back === 'disc' ? `<circle r="${r}" fill="${l.c4}"/>` : l.back === 'diamond' ? `<path d="M0 ${-r * 1.15}L${wide} 0L0 ${r * 1.15}L${-wide} 0Z" fill="${l.c4}"/>` : ''}`;
    if (l.sym === 'text') {
      const t = l.txt.trim().toUpperCase(), n = [...t].length, room = l.back === 'none' ? (corner ? 21 : l.pos === 'hoist' ? 24 : l.shape === 'pennant' ? 24 : 40) : l.back === 'disc' ? r * 1.62 : wide * 1.15;
      const fs = Math.min(e * 2.1, room / Math.max(1, n) / 0.68); if (n) g += `<text text-anchor="middle" y="${f1(fs * 0.35)}" font-size="${f1(fs)}" font-weight="700" fill="${l.c3}" style="font-family:${l.font === 'serif' ? "Georgia,'Times New Roman',serif" : 'var(--f1)'}">${esc(t)}</text>`;
    } else g += `<g transform="scale(${f1(e * 10) / 100})">${SYM[l.sym](l.c3)}</g>`;
    g += '</g>';
  }
  return g + `${wave ? `<path d="${out}" fill="url(#${id}g)"/>` : ''}</g><path d="${out}" fill="none" stroke="#000" stroke-opacity=".28" stroke-width=".7"/>`;
};
LK.flag = (l, cls = '', label = '') => `<svg viewBox="-1 ${l.fly === 'wave' ? '-4 62 48' : '-1 62 42'}" class="flag ${cls}" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${LK.draw(l)}</svg>`;

// ---------- on the ship's side view (called by SP.side) ----------
// hull markings between the deck and the waterline, inside the hull's clip path
LK.hullArt = (l, deck, wl, clip) => {
  let g = '';
  if (l.hd === 'line' || l.hd === 'twin') g += `<rect x="0" y="${deck + 3.6}" width="300" height="1.7" fill="${l.line}"/>`;
  if (l.hd === 'water' || l.hd === 'twin') g += `<rect x="0" y="${wl - 1.8}" width="300" height="1.8" fill="${l.line}"/>`;
  if (l.hd === 'bow') g += [[246, 9], [260, 5]].map(([x, w]) => `<path d="M${x} ${wl}L${x + 9} ${deck}H${x + 9 + w}L${x + w} ${wl}Z" fill="${l.line}"/>`).join('');
  const y0 = deck + (l.hd === 'line' || l.hd === 'twin' ? 6 : 3), y1 = wl - (l.hd === 'water' || l.hd === 'twin' ? 2.6 : 1), h = y1 - y0, mid = (y0 + y1) / 2;
  const flag = l.side === 'logo' || l.side === 'both', name = l.side === 'name' || l.side === 'both' ? String(l.name || '').toUpperCase() : '', fh = Math.min(h - 0.6, 12), fw = fh * 1.5;
  const max = 176 - (flag ? fw + 6 : 0), fs = Math.min(h * 0.92, 10.5, max / Math.max(1, name.length) / 0.74), w = name.length * fs * 0.74, x = 148 - (w + (flag ? fw + (name ? 5 : 0) : 0)) / 2;
  if (flag) g += `<g transform="translate(${f1(x)} ${f1(mid - fh / 2)}) scale(${(fh / 40).toFixed(3)})">${LK.draw(l.logo, { flat: true })}</g>`;
  if (name) g += `<text x="${f1(x + (flag ? fw + 5 : 0))}" y="${f1(mid + fs * 0.35)}" font-size="${f1(fs)}" textLength="${f1(w)}" lengthAdjust="spacing" font-weight="700" fill="${l.line}" style="font-family:var(--f1)">${esc(name)}</text>`;
  return g && `<g clip-path="url(#${clip})">${g}</g>`;
};
// funnel standing on y = top with its left foot at x
LK.funnel = (l, x, top) => {
  const id = 'lkf' + (++uid), y = top - 13, d = `M${x} ${top}L${x + 2} ${y}L${x + 13} ${y}L${x + 14} ${top}Z`, bar = (a, h, c) => `<rect x="${x}" y="${y + a}" width="14" height="${h}" fill="${c}"/>`;
  let g = `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${l.fun}"/><g clip-path="url(#${id})">`;
  if (l.fd === 'band') g += bar(5.2, 4, l.band); else if (l.fd === 'twin') g += bar(4.4, 2, l.band) + bar(8.2, 2, l.band); else if (l.fd === 'half') g += bar(7.5, 6, l.band); else if (l.fd === 'blogo') g += bar(3.4, 8.4, l.band);
  if (l.top === 'black') g += bar(0, 3, '#1b2328');
  g += '</g>';
  if (l.logo && (l.fd === 'logo' || l.fd === 'blogo')) g += `<g transform="translate(${x + 2.9} ${y + 4.7}) scale(.147)">${LK.draw(l.logo, { flat: true })}</g>`;
  return g;
};

// ---------- the editor, used on the start screen and in the menu ----------
const pick = a => a[Math.floor(Math.random() * a.length)];
const tile = (part, k, v, name, on, inner) => `<button type="button" class="${inner ? 'lkt' : 'lko'}" data-a="lkset" data-p="${part}" data-k="${k}" data-v="${v}" aria-pressed="${on}" ${inner ? `aria-label="${esc(name)}" title="${esc(name)}"` : ''}>${inner || esc(name)}</button>`;
const swatch = (part, k, cur, q) => `${q.col.map(([v, n]) => `<button type="button" class="lkc" style="--c:${v}" data-a="lkset" data-p="${part}" data-k="${k}" data-v="${v}" aria-pressed="${v === cur}" aria-label="${esc(n)}" title="${esc(n)}"></button>`).join('')}<label class="lkown${q.col.some(c => c[0] === cur) ? '' : ' on'}" title="Your own colour"><input type="color" value="${cur}" data-i="lkcol" data-p="${part}" data-k="${k}" aria-label="${esc(q.n)}: your own colour"></label>`;
LK.ed = null; // { look, logo, name, cls, own (initials typed by the player), change }
const body = part => {
  const st = LK.ed, x = st[part];
  return Object.entries(LK.OPT[part]).map(([k, q]) => q.on && !q.on(x) ? '' : `<div class="lkr" role="group" aria-label="${esc(q.n)}"><span class="lkn">${esc(q.n)}</span><div class="lkv">${q.col ? swatch(part, k, x[k], q) : q.opt.map(([v, n]) => tile(part, k, v, n, x[k] === v, q.pic ? LK.flag({ ...x, [k]: v }) : '')).join('')}</div></div>${k === 'sym' && x.sym === 'text' ? `<label class="lkr"><span class="lkn">Initials (up to 4)</span><input class="lktxt" maxlength="4" value="${esc(x.txt)}" data-i="lktxt" autocomplete="off"></label>` : ''}`).join('');
};
LK.preview = () => {
  const st = LK.ed; if (!st) return;
  document.querySelectorAll('[data-lkpv]').forEach(el => { el.innerHTML = el.dataset.lkpv === 'logo' ? LK.flag(st.logo, '', 'Your logo') : SG.SP.side(st.cls, { ...st.look, logo: st.logo, name: st.name }, true); });
};
LK.redraw = () => {
  const a = document.activeElement, d = a && a.dataset, key = d && d.k ? `[data-p="${d.p}"][data-k="${d.k}"]${d.v ? `[data-v="${d.v}"]` : ''}` : null;
  document.querySelectorAll('[data-lked]').forEach(el => { el.innerHTML = body(el.dataset.lked); });
  LK.preview(); if (key) { const f = document.querySelector('[data-lked] ' + key); if (f) f.focus({ preventScroll: true }); }
};
LK.random = part => {
  const st = LK.ed, O = LK.OPT[part], x = st[part];
  if (part === 'logo') {
    for (const k in O) if (O[k].opt) x[k] = pick(O[k].opt)[0];
    const light = ['#f4f6f6', '#f2c230'], dark = PAINT.map(p => p[0]).filter(c => !light.includes(c)), d = pick(dark), w = pick([light[0], light[0], light[1]]), flip = Math.random() < 0.5; // two tones, as on real house flags
    x.c1 = flip ? d : w; x.c2 = flip ? w : d; if (x.sym === 'none' && x.field === 'plain') x.sym = 'text';
    if (x.back === 'none') { x.field = pick(['plain', 'edges', 'plain', 'border']); x.c3 = x.c2; x.pos = 'mid'; } else { x.c4 = x.field === 'plain' ? x.c2 : pick([w, d]); x.c3 = x.c4 === w ? d : w; }
  } else {
    for (const k in O) x[k] = pick(O[k].opt || O[k].col)[0];
    x.line = ['#dfe5e6', '#58a6c9'].includes(x.hull) ? '#12305c' : '#f4f6f6'; x.fun = pick([st.logo.c1, st.logo.c2, x.fun]); x.band = x.fun === '#f4f6f6' ? st.logo.c2 === x.fun ? st.logo.c1 : st.logo.c2 : '#f4f6f6'; if (x.band === x.fun) x.band = '#12305c';
  }
};
LK.changed = full => { full ? LK.redraw() : LK.preview(); if (LK.ed.change) LK.ed.change(); };
const top2 = part => `<div class="lkpv ${part}"><div data-lkpv="${part}"></div><button type="button" class="ghost" data-a="lkrand" data-p="${part}">Surprise me</button></div><div data-lked="${part}"></div>`;
LK.panels = (open = '') => [['logo', 'Company logo', 'Flag shape, pattern, emblem and colours'], ['look', 'Ship colours and design', 'Hull, deck, accommodation, funnel and lettering']].map(([p, t, s]) => `<details class="lkbox"${open === p ? ' open' : ''}><summary><b>${t}</b><small>${s}</small></summary>${top2(p)}</details>`).join('');
LK.wire = U => {
  U.A.lkset = d => {
    const x = LK.ed[d.p], was = x[d.k]; x[d.k] = d.v;
    // two neighbouring colours never end up the same: the other one takes the colour just replaced
    if (d.p === 'logo') for (const [a, b] of [['c1', 'c2'], x.back === 'none' ? ['c1', 'c3'] : ['c4', 'c3']]) { const o = d.k === a ? b : d.k === b ? a : null; if (o && x[o] === d.v) x[o] = was; }
    LK.changed(true);
  };
  U.A.lkrand = d => { LK.random(d.p); LK.changed(true); };
  U.I.lkcol = el => { const v = el.value; if (LK.ed[el.dataset.p][el.dataset.k] === v) return; LK.ed[el.dataset.p][el.dataset.k] = v; LK.changed(false); const own = el.closest('.lkown'); own.classList.add('on'); own.parentNode.querySelectorAll('[aria-pressed=true]').forEach(b => b.setAttribute('aria-pressed', 'false')); };
  U.I.lktxt = el => { LK.ed.logo.txt = el.value; LK.ed.own = true; LK.changed(false); };
  // repainting later on, also for companies founded before there was a choice
  U.A.look = () => {
    const g = U.G(), s = g.ships.find(x => x.own !== 'tcin');
    LK.ed = { look: LK.look(g), logo: LK.logo(g), name: g.name, cls: s ? s.cls : 'KMAX' };
    U.open(`<div class="mh"><div><h2>Logo and ship design</h2><p class="mute">Changes apply to all your ships at no cost.</p></div><button class="ghost close" data-a="close" aria-label="Close">×</button></div>${LK.panels('logo')}<div class="row"><button data-a="looksave">Save</button><button class="ghost" data-a="menu">Back</button></div>`); LK.redraw();
  };
  U.A.looksave = () => { LK.set(U.G(), LK.ed.look, LK.ed.logo); U.brand(); U.close(); U.render(true); U.toast('New look saved', 'Your logo and ships are repainted.'); };
};
})();
