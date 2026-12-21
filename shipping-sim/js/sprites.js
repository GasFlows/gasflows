// Ship artwork: side-profile portraits (SVG strings) and top-down map sprites (canvas).
(function () {
const SG = window.SG;
const SP = SG.SP = {};
const BOX = ['#d64933', '#2f6db5', '#e0a526', '#3f8f5a', '#7d4ca8', '#e8ece9', '#1f2d35', '#c4672d'];
const h = (i) => { let x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };

// Side profile, viewBox 300x90, bow to the right. look: a funnel colour (competitors), or a company's look from LK.of.
SP.side = (cls, look = '#ff5b14', laden = true) => {
  const own = typeof look === 'object', l = own ? look : { fun: look, fd: 'plain', top: 'black', hull: '#22313a', boot: '#b8412e', house: '#f2f5f5', deck: '#7a4a2a' }, c = SG.CLASS[cls], seg = c.seg;
  const big = c.dwt > 100000, small = c.dwt < 40000;
  const deck = seg === 'box' || seg === 'dry' ? 40 : 43, wl = laden ? 60 : 55, keel = 70;
  const sx = 14, bx = 288; // stern, bow x
  let g = `<defs><linearGradient id="sky${cls}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--sky1)"/><stop offset="1" stop-color="var(--sky2)"/></linearGradient>
  <linearGradient id="dome${cls}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#b9c6cb"/></linearGradient></defs>`;
  // hull
  const hull = `M${sx} ${deck} L${bx - 22} ${deck} Q${bx - 4} ${deck} ${bx} ${deck - 4} L${bx - 6} ${keel - 10} Q${bx - 4} ${keel + 2} ${bx - 18} ${keel} L${sx + 14} ${keel} L${sx + 6} ${keel - 6} L${sx} ${deck + 12} Z`;
  g += `<clipPath id="hc${cls}${laden ? 1 : 0}"><path d="${hull}"/></clipPath>`;
  g += `<path d="${hull}" fill="${l.hull}"/>`;
  g += `<rect x="0" y="${wl}" width="300" height="30" fill="${l.boot}" clip-path="url(#hc${cls}${laden ? 1 : 0})"/>`;
  g += `<rect x="0" y="${deck}" width="300" height="2.5" fill="${own ? l.deck : '#3b4d57'}" clip-path="url(#hc${cls}${laden ? 1 : 0})"/>`;
  if (own) g += SG.LK.hullArt(l, deck, wl, `hc${cls}${laden ? 1 : 0}`);
  // superstructure aft (accommodation + bridge)
  const hx = seg === 'box' && !small ? 44 : sx + 12, hw = big ? 34 : 30, tiers = seg === 'box' ? 7 : seg === 'lng' ? 6 : 5;
  const top = deck - tiers * 5.2;
  g += `<rect x="${hx}" y="${top}" width="${hw}" height="${deck - top}" fill="${l.house}" stroke="#9aa9ae" stroke-width=".6"/>`;
  for (let t = 0; t < tiers - 1; t++) g += `<rect x="${hx + 2}" y="${top + 2 + t * 5.2}" width="${hw - 4}" height="1.6" fill="#1b2a33" opacity="${t === 0 ? 0.9 : 0.55}"/>`;
  g += `<rect x="${hx - 4}" y="${top - 1}" width="${hw + 8}" height="2" fill="${l.house}"/>`;
  // funnel
  const fx = seg === 'box' && !small ? hx - 26 : hx + 3, ft = Math.max(top, 14); // tall ships: the funnel stays inside the picture
  g += `${seg === 'box' && !small ? `<rect x="${fx - 1}" y="${ft}" width="16" height="${deck - ft}" fill="${l.house}" stroke="#9aa9ae" stroke-width=".6"/>` : ''}${SG.LK.funnel(l, fx, ft)}`; // big container ships carry the funnel on its own casing
  g += `<line x1="${hx + hw / 2}" y1="${top - 1}" x2="${hx + hw / 2}" y2="${top - 12}" stroke="#55656c" stroke-width="1"/>`;
  const x0 = (seg === 'box' && !small ? hx + hw : hx + hw) + 6, x1 = bx - 18, span = x1 - x0;
  if (seg === 'dry') {
    const n = c.dwt > 150000 ? 9 : c.dwt > 70000 ? 7 : 5, w = span / n;
    for (let i = 0; i < n; i++) g += `<rect x="${x0 + i * w + 2}" y="${deck - 6}" width="${w - 4}" height="6" rx="1" fill="${l.deck}"/><rect x="${x0 + i * w + 2}" y="${deck - 6}" width="${w - 4}" height="1.4" fill="${SG.LK.mix(l.deck, '#ffe0c0', 0.28)}"/>`;
    if (c.dwt < 70000) for (let i = 1; i < 5; i++) { const cx = x0 + i * span / 5; /* geared sizes only: Capesize and Kamsarmax are gearless */ g += `<line x1="${cx}" y1="${deck - 6}" x2="${cx}" y2="${deck - 26}" stroke="#e0a526" stroke-width="2.2"/><line x1="${cx}" y1="${deck - 24}" x2="${cx + 18}" y2="${deck - 10}" stroke="#e0a526" stroke-width="1.4"/>`; }
  } else if (seg === 'crude' || seg === 'product') {
    g += `<line x1="${x0}" y1="${deck - 3}" x2="${x1}" y2="${deck - 3}" stroke="#7f8f95" stroke-width="1.6"/>`;
    const mx = x0 + span * 0.48; g += `<rect x="${mx - 8}" y="${deck - 9}" width="16" height="9" fill="#5d6e75"/><line x1="${mx}" y1="${deck - 9}" x2="${mx}" y2="${deck - 22}" stroke="#e0a526" stroke-width="1.6"/><line x1="${mx}" y1="${deck - 21}" x2="${mx + 14}" y2="${deck - 12}" stroke="#e0a526" stroke-width="1.1"/>`;
    if (seg === 'product') g += `<line x1="${x0}" y1="${deck - 5.5}" x2="${x1}" y2="${deck - 5.5}" stroke="#9fb0b6" stroke-width="1"/>`;
    g += `<line x1="${x1 + 4}" y1="${deck}" x2="${x1 + 4}" y2="${deck - 14}" stroke="#55656c" stroke-width="1.2"/>`;
  } else if (seg === 'chem') {
    for (let i = 0; i < 12; i++) { const x = x0 + 4 + i * span / 12; g += `<rect x="${x}" y="${deck - 7}" width="${span / 12 - 5}" height="7" fill="${i % 2 ? '#8e9ea4' : '#a9b7bc'}"/><line x1="${x + 3}" y1="${deck - 7}" x2="${x + 3}" y2="${deck - 11}" stroke="#55656c" stroke-width="1"/>`; }
    g += `<line x1="${x0}" y1="${deck - 9}" x2="${x1}" y2="${deck - 9}" stroke="#55656c" stroke-width="1"/>`;
  } else if (seg === 'lpg') {
    const n = c.dwt > 40000 ? 4 : 3, w = span / n;
    for (let i = 0; i < n; i++) g += `<rect x="${x0 + i * w + 3}" y="${deck - 17}" width="${w - 6}" height="17" rx="8" fill="url(#dome${cls})" stroke="#93a3a9" stroke-width=".6"/><rect x="${x0 + i * w + w / 2 - 2}" y="${deck - 21}" width="4" height="4" fill="#7f8f95"/>`;
  } else if (seg === 'lng') {
    if (c.tech === 'steam') { const n = 4, w = span / n; g += `<clipPath id="mc${cls}"><rect width="300" height="${deck}"/></clipPath>`; for (let i = 0; i < n; i++) { const cx = x0 + i * w + w / 2; g += `<rect x="${cx - w / 2 + 2}" y="${deck - 7}" width="${w - 4}" height="7" fill="#e6ecee"/><circle cx="${cx}" cy="${deck - 10}" r="${w / 2 - 3}" clip-path="url(#mc${cls})" fill="url(#dome${cls})" stroke="#93a3a9" stroke-width=".6"/><rect x="${cx - 2}" y="${deck - 10 - w / 2}" width="4" height="4" fill="#7f8f95"/>`; } }
    else { g += `<path d="M${x0} ${deck} L${x0 + 4} ${deck - 14} L${x1 - 4} ${deck - 14} L${x1} ${deck} Z" fill="url(#dome${cls})" stroke="#93a3a9" stroke-width=".6"/>`; for (let i = 1; i < 4; i++) g += `<rect x="${x0 + i * span / 4 - 3}" y="${deck - 19}" width="6" height="5" fill="#7f8f95"/>`; }
  } else if (seg === 'box') {
    const n = Math.round(span / 9.5), tiersMax = c.cap > 6000 ? 7 : c.cap > 3000 ? 5 : 4;
    for (let i = 0; i < n; i++) { const th = laden ? tiersMax - (i === 0 || i === n - 1 ? 2 : (h(i + c.cap) < 0.3 ? 1 : 0)) : Math.round(h(i) * 2); for (let t = 0; t < th; t++) g += `<rect x="${x0 + i * 9.5}" y="${deck - (t + 1) * 5.2}" width="9" height="5" fill="${BOX[Math.floor(h(i * 7 + t * 3 + c.cap) * BOX.length)]}" stroke="#1b2328" stroke-width=".35"/>`; }
    if (small) for (let i = 1; i < 3; i++) { const cx = x0 + i * span / 3; g += `<line x1="${cx}" y1="${deck}" x2="${cx}" y2="${deck - 34}" stroke="#e0a526" stroke-width="2"/>`; }
  }
  // forecastle mast and name boot line
  g += `<line x1="${bx - 10}" y1="${deck - 2}" x2="${bx - 10}" y2="${deck - 12}" stroke="#55656c" stroke-width="1"/>`;
  // water
  g += `<path d="M0 ${wl + 1} Q 37 ${wl - 1} 75 ${wl + 1} T 150 ${wl + 1} T 225 ${wl + 1} T 300 ${wl + 1} L300 90 L0 90 Z" fill="var(--wave)" opacity=".92"/>`;
  return `<svg viewBox="0 0 300 90" class="side" role="img" aria-label="${c.name} profile">${g}</svg>`;
};

// Top-down sprite. ctx already translated to ship position; ang = heading (0 = north, clockwise).
SP.top = (ctx, cls, ang, L, opt = {}) => {
  const c = SG.CLASS[cls], seg = c.seg, W = L * (seg === 'lng' || seg === 'box' ? 0.17 : 0.19);
  ctx.save(); ctx.rotate(ang);
  if (opt.moving) { ctx.strokeStyle = opt.wake || 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, W * 0.25); ctx.beginPath(); ctx.moveTo(-W * 0.35, L / 2); ctx.lineTo(-W * 0.9, L * 1.25); ctx.moveTo(W * 0.35, L / 2); ctx.lineTo(W * 0.9, L * 1.25); ctx.stroke(); }
  ctx.beginPath();
  ctx.moveTo(0, -L / 2); ctx.quadraticCurveTo(W / 2, -L / 2 + W * 0.4, W / 2, -L / 2 + W * 1.3);
  ctx.lineTo(W / 2, L / 2 - W * 0.15); ctx.quadraticCurveTo(W / 2, L / 2, W * 0.3, L / 2); ctx.lineTo(-W * 0.3, L / 2); ctx.quadraticCurveTo(-W / 2, L / 2, -W / 2, L / 2 - W * 0.15);
  ctx.lineTo(-W / 2, -L / 2 + W * 1.3); ctx.quadraticCurveTo(-W / 2, -L / 2 + W * 0.4, 0, -L / 2); ctx.closePath();
  ctx.fillStyle = opt.hull || '#22313a'; ctx.fill();
  ctx.lineWidth = opt.sel ? 2.2 : 0.8; ctx.strokeStyle = opt.sel ? opt.selColor || '#ff5b14' : opt.edge || 'rgba(0,0,0,.6)'; ctx.stroke();
  const deckCol = SG.SEGMENTS[seg].color;
  const fx0 = -L / 2 + W * 1.2, fx1 = L / 2 - L * 0.2; // cargo area (y range)
  if (L >= 9) {
    if (seg === 'dry') { const n = c.dwt > 150000 ? 9 : 7, step = (fx1 - fx0) / n; ctx.fillStyle = deckCol; for (let i = 0; i < n; i++) ctx.fillRect(-W * 0.34, fx0 + i * step + step * 0.12, W * 0.68, step * 0.76); }
    else if (seg === 'box') { const n = Math.max(3, Math.round((fx1 - fx0) / (W * 0.45))), step = (fx1 - fx0) / n; for (let i = 0; i < n; i++) { ctx.fillStyle = BOX[Math.floor(h(i + c.cap) * BOX.length)]; ctx.fillRect(-W * 0.42, fx0 + i * step + 0.4, W * 0.84, step - 0.8); } }
    else if (seg === 'lng' && c.tech === 'steam') { const n = 4, step = (fx1 - fx0) / n; ctx.fillStyle = '#eef3f4'; for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(0, fx0 + step * (i + 0.5), Math.min(W * 0.45, step * 0.48), 0, 7); ctx.fill(); } }
    else if (seg === 'lng') { ctx.fillStyle = '#dfe7ea'; ctx.fillRect(-W * 0.36, fx0, W * 0.72, fx1 - fx0); ctx.fillStyle = deckCol; ctx.fillRect(-W * 0.06, fx0, W * 0.12, fx1 - fx0); }
    else if (seg === 'lpg') { const n = 4, step = (fx1 - fx0) / n; ctx.fillStyle = '#eef3f4'; for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.ellipse(0, fx0 + step * (i + 0.5), W * 0.36, step * 0.45, 0, 0, 7); ctx.fill(); } ctx.fillStyle = deckCol; ctx.fillRect(-W * 0.05, fx0, W * 0.1, fx1 - fx0); }
    else { ctx.fillStyle = deckCol; ctx.fillRect(-W * 0.36, fx0, W * 0.72, fx1 - fx0); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = Math.max(0.6, W * 0.08); ctx.beginPath(); ctx.moveTo(0, fx0); ctx.lineTo(0, fx1); if (seg === 'chem') { ctx.moveTo(-W * 0.18, fx0); ctx.lineTo(-W * 0.18, fx1); ctx.moveTo(W * 0.18, fx0); ctx.lineTo(W * 0.18, fx1); } ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(-W * 0.42, (fx0 + fx1) / 2 - W * 0.12, W * 0.84, W * 0.24); }
  } else { ctx.fillStyle = deckCol; ctx.fillRect(-W * 0.3, fx0, W * 0.6, fx1 - fx0); }
  // accommodation block aft + funnel
  ctx.fillStyle = opt.house || '#f4f6f6'; ctx.fillRect(-W * 0.44, L / 2 - L * 0.17, W * 0.88, L * 0.1);
  ctx.fillStyle = opt.funnel || '#ff5b14'; ctx.fillRect(-W * 0.14, L / 2 - L * 0.07, W * 0.28, L * 0.04);
  ctx.restore();
};
SP.icon = seg => {
  const col = SG.SEGMENTS[seg].color;
  return `<svg viewBox="0 0 24 12" class="segi" aria-hidden="true"><path d="M1 3 H18 L23 6 L18 9 H1 Z" fill="#22313a"/><rect x="5" y="4.2" width="11" height="3.6" fill="${col}"/><rect x="1.6" y="3.8" width="2.6" height="4.4" fill="#f4f6f6"/></svg>`;
};
})();
