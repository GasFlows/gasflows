// World map: equirectangular canvas with horizontal wrap, pan/zoom, ports, risk zones, the competitors' ships and your own.
(function () {
const SG = window.SG;
const MAP = SG.MAP = {};
let land = null;
// rings that cross the date line (Chukotka, Fiji) are unwrapped so they do not streak across the map; wrap copies cover the rest
const landPath = () => {
  if (land) return land; land = new Path2D();
  for (const ring of SG.LAND) {
    let off = 0, prev = null, sum = 0; const pts = ring.map(([lon, lat]) => { let x = lon + off; if (prev !== null) { if (x - prev > 180) { off -= 360; x -= 360; } else if (x - prev < -180) { off += 360; x += 360; } } prev = x; sum += x; return [x, lat]; });
    const shift = -360 * Math.round(sum / pts.length / 360); // keep each ring centred in [-180, 180]
    pts.forEach(([x, lat], i) => i ? land.lineTo(x + shift, -lat) : land.moveTo(x + shift, -lat)); land.closePath();
  }
  return land;
};
const lineCache = new Map();
const unwrapLine = pts => { const out = []; let prev = null, off = 0; for (const [la, lo] of pts) { let x = lo + off; if (prev !== null) { while (x - prev > 180) { off -= 360; x -= 360; } while (x - prev < -180) { off += 360; x += 360; } } out.push([la, x]); prev = x; } return out; };
MAP.lineOf = rt => { const key = rt.nodes.join(','); let v = lineCache.get(key); if (!v) { v = unwrapLine(SG.routeLine(rt)); lineCache.set(key, v); } return v; };
const ZONES = [
  { tag: 'red', lat: 17.5, lon: 40.5, r: 7, label: 'Red Sea war risk' }, { tag: 'hra', lat: 12.5, lon: 54, r: 9, label: 'Piracy high-risk area' },
  { tag: 'bsea', lat: 43.5, lon: 34, r: 4.5, label: 'Black Sea war risk' }, { tag: 'gog', lat: 3, lon: 4, r: 5, label: 'Gulf of Guinea piracy' },
];

// a still map of a rotation: ports numbered in the order of the calls, seen as large as the panel allows
MAP.rotation = (cv, ports, routes) => {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.max(200, r.width), H = Math.max(140, r.height), x = cv.getContext('2d'); cv.width = W * dpr; cv.height = H * dpr;
  const m = {}; readCol(m); const C = m.col, lines = []; let end = null, pos = [];
  const near = (lo, ref) => ref == null ? lo : lo + 360 * Math.round((ref - lo) / 360);
  routes.forEach((rt, i) => { const L = MAP.lineOf(rt), s = near(L[0][1], end) - L[0][1], q = L.map(([la, lo]) => [la, lo + s]); lines.push(q); pos[i] = q[0]; end = q[q.length - 1][1]; });
  if (!routes.length) pos = ports.map(p => [SG.PORTS[p].lat, SG.PORTS[p].lon]);
  const all = lines.flat().concat(pos); if (!all.length) all.push([20, 60]);
  let a0 = 90, a1 = -90, o0 = 999, o1 = -999; for (const [la, lo] of all) { a0 = Math.min(a0, la); a1 = Math.max(a1, la); o0 = Math.min(o0, lo); o1 = Math.max(o1, lo); }
  const pad = 26, k = Math.min((W - 2 * pad) / Math.max(8, o1 - o0), (H - 2 * pad) / Math.max(5, a1 - a0), 26), cx = (o0 + o1) / 2, cy = (a0 + a1) / 2, xy = (la, lo) => [W / 2 + (lo - cx) * k, H / 2 - (la - cy) * k];
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = C.sea; x.fillRect(0, 0, W, H); const P = landPath();
  for (const o of [-720, -360, 0, 360, 720]) { x.setTransform(k * dpr, 0, 0, k * dpr, (W / 2 + (o - cx) * k) * dpr, (H / 2 + cy * k) * dpr); x.fillStyle = C.land; x.fill(P); x.strokeStyle = C.coast; x.lineWidth = 0.8 / k; x.stroke(P); }
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.lineJoin = 'round'; x.strokeStyle = C.acc; x.lineWidth = 2;
  lines.forEach(q => { x.beginPath(); q.forEach(([la, lo], j) => { const [X, Y] = xy(la, lo); j ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.stroke(); });
  x.font = '600 11px "Montserrat", sans-serif'; const seen = {}, put = []; ports.forEach((p, i) => { (seen[p] = seen[p] || []).push(i + 1); });
  pos.forEach(([la, lo], i) => { const p = ports[i]; if (seen[p][0] !== i + 1) return; const [X, Y] = xy(la, lo); x.fillStyle = C.acc; x.beginPath(); x.arc(X, Y, 4, 0, 7); x.fill(); x.strokeStyle = C.halo; x.lineWidth = 1.5; x.stroke(); put.push([X, Y, `${seen[p].join(', ')} ${SG.PORTS[p].name}`]); });
  const box = []; for (const [X, Y, t] of put) { const w = x.measureText(t).width, c = [[X + 7, Y + 4], [X - 7 - w, Y + 4], [X - w / 2, Y - 9], [X - w / 2, Y + 17]].find(([a, b]) => a > 2 && a + w < W - 2 && b > 10 && b < H - 2 && !box.some(q => a < q[2] && a + w > q[0] && b - 10 < q[3] && b + 3 > q[1])); if (!c) continue; box.push([c[0], c[1] - 10, c[0] + w, c[1] + 3]); x.lineWidth = 3; x.strokeStyle = C.sea; x.strokeText(t, c[0], c[1]); x.fillStyle = C.label; x.fillText(t, c[0], c[1]); }
};

MAP.create = (canvas, onSelect) => {
  const m = { canvas, ctx: canvas.getContext('2d'), lon0: 62, lat0: 14, k: 3, w: 300, h: 200, dpr: 1, sel: null, hov: null, hits: [], vis: [], col: {}, colAge: 0, off: new Set(), co: null, frev: 0, key: '', idle: 0, onSelect, ptr: new Map(), moved: 0 };
  const fit = () => { m.k = Math.max(1.4, m.w / 300); };
  const resize = () => { const r = canvas.getBoundingClientRect(); m.dpr = Math.min(2, window.devicePixelRatio || 1); m.w = Math.max(100, r.width); m.h = Math.max(100, r.height); canvas.width = Math.round(m.w * m.dpr); canvas.height = Math.round(m.h * m.dpr); if (!m.fitted) { fit(); m.fitted = true; } m.colAge = 0; };
  m.ro = new ResizeObserver(resize); m.ro.observe(canvas); resize();
  m.fit = () => { fit(); m.lon0 = 62; m.lat0 = 14; };
  m.zoom = (f, sx = m.w / 2, sy = m.h / 2) => { const [lo, la] = m.inv(sx, sy); m.k = SG.clamp(m.k * f, 1.2, 120); m.lon0 = lo - (sx - m.w / 2) / m.k; m.lat0 = SG.clamp(la + (sy - m.h / 2) / m.k, -55, 70); };
  m.inv = (x, y) => [m.lon0 + (x - m.w / 2) / m.k, m.lat0 - (y - m.h / 2) / m.k];
  m.xy = (lat, lon) => { let dl = lon - m.lon0; dl = ((dl + 540) % 360) - 180; return [m.w / 2 + dl * m.k, m.h / 2 - (lat - m.lat0) * m.k]; };
  m.center = (lat, lon) => { m.lon0 = lon; m.lat0 = SG.clamp(lat, -50, 65); };
  // what lies under a point: your own ships first, then the nearest competitor's ship with the ones around it
  m.pick = (x, y, touch) => {
    let own = null, od = 22; for (const h of m.hits) { const d = Math.hypot(h.x - x, h.y - y); if (d < od) { od = d; own = h; } }
    const near = []; const R = touch ? 20 : 11; for (const v of m.vis) { const dx = v.x - x, dy = v.y - y; if (dx < R && dx > -R && dy < R && dy > -R) near.push([Math.hypot(dx, dy), v.s.id]); }
    near.sort((a, b) => a[0] - b[0]);
    if (own && (!near.length || od < near[0][0] + 7)) return { id: own.id, x: own.x, y: own.y, group: [own.id] };
    return near.length ? { id: near[0][1], x, y, group: near.filter(n => n[0] < near[0][0] + 9).slice(0, 40).map(n => n[1]) } : null;
  };
  // pointer interaction: drag to pan, wheel/pinch to zoom, tap to select
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); m.ptr.set(e.pointerId, [e.offsetX, e.offsetY]); m.moved = 0; });
  canvas.addEventListener('pointermove', e => {
    const p = m.ptr.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') { const h = m.pick(e.offsetX, e.offsetY); m.hov = h && h.id; canvas.style.cursor = h ? 'pointer' : ''; } return; }
    if (m.ptr.size === 2) { const [a, b] = [...m.ptr.values()]; const d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); m.ptr.set(e.pointerId, [e.offsetX, e.offsetY]); const [c, d] = [...m.ptr.values()]; const d1 = Math.hypot(c[0] - d[0], c[1] - d[1]); if (d0 > 10) m.zoom(d1 / d0, (c[0] + d[0]) / 2, (c[1] + d[1]) / 2); m.moved += 10; return; }
    const dx = e.offsetX - p[0], dy = e.offsetY - p[1]; m.moved += Math.abs(dx) + Math.abs(dy);
    m.lon0 -= dx / m.k; m.lat0 = SG.clamp(m.lat0 + dy / m.k, -55, 70); m.ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
  });
  const up = e => { const was = m.ptr.has(e.pointerId); m.ptr.delete(e.pointerId); if (was && m.moved < 6 && e.type === 'pointerup') { const h = m.pick(e.offsetX, e.offsetY, e.pointerType !== 'mouse'); m.sel = h ? h.id : null; if (m.onSelect) m.onSelect(m.sel, h); } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { m.hov = null; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); m.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.offsetX, e.offsetY); }, { passive: false });
  canvas.addEventListener('dblclick', e => m.zoom(1.6, e.offsetX, e.offsetY));
  return m;
};

// canvas cannot parse light-dark(); resolve each custom property through a probe element's computed colour
let probe = null;
const readCol = m => { if (!probe) { probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe); } const g = k => { probe.style.color = 'var(' + k + ')'; return getComputedStyle(probe).color; }; m.col = { sea: g('--sea'), sea2: g('--sea2'), land: g('--land'), coast: g('--coast'), grid: g('--grid'), label: g('--label'), route: g('--route'), acc: g('--acc'), risk: g('--bad'), halo: g('--sea'), seg: {} };
  for (const s in SG.SEGMENTS) { probe.style.color = MAP.segCol(s); m.col.seg[s] = getComputedStyle(probe).color; } m.colAge = 90; };
// segment colours shifted towards the label colour, so that they stand out from the sea in both themes
MAP.segCol = s => `color-mix(in srgb, ${s === 'lpg' ? '#f0bd1e' : SG.SEGMENTS[s].color} 80%, var(--label))`; // LPG is yellower here than elsewhere, to tell it from dry bulk

// ships seen from above, drawn once per type and reused for the competitors' fleets
const sprites = {};
const sprite = cls => { let c = sprites[cls]; if (!c) { c = sprites[cls] = document.createElement('canvas'); c.width = 44; c.height = 136; const x = c.getContext('2d'); x.translate(22, 68); SG.SP.top(x, cls, 0, 124, { moving: false, funnel: 'rgba(0,0,0,0)' }); } return c; };
const P = [0, 0, 0, 0, 0];
const scaleOf = c => SG.clamp(0.72 + SG.CLASS[c].dwt / 420000, 0.8, 1.3);
// from afar a ship is an arrow in the colour of its segment (a dot in port); closer in it is drawn to its type
const rivals = (m, G, t) => {
  const { ctx } = m, T = SG.Traffic, C = m.col, sh = T.get(G), by = {}, vis = m.vis = [], dpr = m.dpr; let n = 0;
  for (const id in sh.f) {
    if (m.co && m.co !== id) continue;
    for (const s of sh.f[id]) {
      if (s.hid || (!m.co && s.id !== m.sel && (m.off.has(SG.CLASS[s.c].seg) || (m.flt && !m.flt(s))))) continue; n++;
      T.pos(s, t, P); let dl = P[1] - m.lon0; dl = ((dl + 900) % 360) - 180; const x = m.w / 2 + dl * m.k, y = m.h / 2 - (P[0] - m.lat0) * m.k;
      if (x < -20 || x > m.w + 20 || y < -20 || y > m.h + 20) continue;
      const v = { x, y, n: P[2], e: P[3], mv: P[4], s }; vis.push(v); const g = SG.CLASS[s.c].seg; (by[g] = by[g] || []).push(v);
    }
  }
  m.count = n; const close = m.k > 6.5 && vis.length < 900, big = SG.clamp(1 + (m.k - 3) * 0.12, 0.85, 1.7) * (vis.length < 250 ? 1.35 : 1);
  if (!close) {
    ctx.globalAlpha = 0.9; const a = 4.2 * big, b = 2.6 * big, w = 1.9 * big, r = 1.25 * big;
    // in four rounds, so that no segment hides the others on a busy lane
    for (let round = 0; round < 4; round++) for (const g in by) {
      const list = by[g]; ctx.fillStyle = C.seg[g]; ctx.beginPath();
      for (let i = round; i < list.length; i += 4) { const { x, y, n, e, mv } = list[i]; if (mv) { ctx.moveTo(x + e * a, y - n * a); ctx.lineTo(x - e * b + n * w, y + n * b + e * w); ctx.lineTo(x - e * b - n * w, y + n * b - e * w); ctx.closePath(); } else ctx.rect(x - r, y - r, 2 * r, 2 * r); }
      ctx.fill();
    }
  } else {
    const fun = {}; const L0 = SG.clamp(m.k * 1.5, 12, vis.length > 300 ? 25 : 34);
    for (const { x, y, n, e, s } of vis) { const L = L0 * scaleOf(s.c); ctx.setTransform(dpr * n, dpr * e, -dpr * e, dpr * n, x * dpr, y * dpr); ctx.drawImage(sprite(s.c), -L * 22 / 124, -L * 68 / 124, L * 44 / 124, L * 136 / 124); if (L > 15) { ctx.fillStyle = fun[s.co] || (fun[s.co] = MAP.hue(s.co)); ctx.fillRect(-L * 0.035, L * 0.43, L * 0.07, L * 0.045); } }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  ctx.globalAlpha = 1;
};
// a colour of its own for every company
MAP.hue = id => { const n = (id[0] === 'e' ? 211 : 0) + 137 * (+id.slice(1) + 1); return `hsl(${n % 360} 58% 42%)`; };
// a line of [lat, lon] points with unwrapped longitudes, on every visible copy of the world
const stroke = (m, pts) => { const { ctx } = m, shift = Math.round((pts[0][1] - m.lon0) / 360) * 360; for (const o of [-360, 0, 360]) { ctx.beginPath(); pts.forEach(([la, lo], j) => { const x = m.w / 2 + (lo - shift + o - m.lon0) * m.k, y = m.h / 2 - (la - m.lat0) * m.k; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); } };
const rivalRoute = (m, G, t, s) => {
  const T = SG.Traffic, { ctx } = m, S = T.S; ctx.lineWidth = 2; ctx.strokeStyle = m.col.route;
  const line = (d0, d1, st, fl = s.fl) => { const q = Object.assign({}, s, { st, fl, d0: 0, d1: 1, pt: null }), o = [], N = 90; for (let i = 0; i <= N; i++) { T.pos(q, d0 + (d1 - d0) * i / N, P); o.push([P[0], P[1]]); } for (let i = 1; i <= N; i++) { while (o[i][1] - o[i - 1][1] > 180) o[i][1] -= 360; while (o[i][1] - o[i - 1][1] < -180) o[i][1] += 360; } return o; };
  const f = T.where(s, t).f; if (f != null) { ctx.setLineDash([6, 5]); if (f < 0.995) stroke(m, line(f, 1, s.st)); ctx.globalAlpha = 0.45; ctx.setLineDash([]); ctx.lineWidth = 1.5; if (f > 0.005) stroke(m, line(0, f, s.st)); }
  if ((s.st === S.BAL || s.st === S.LOAD) && s.l !== s.d) { ctx.globalAlpha = 0.6; ctx.lineWidth = 1.5; ctx.setLineDash([2, 5]); stroke(m, line(0, 1, S.LADEN, T.flags(G, SG.CLASS[s.c], true, s, s.l, s.d))); }
  ctx.setLineDash([]); ctx.globalAlpha = 1;
};
const label = (m, text, x, y, bold) => { const { ctx } = m; ctx.font = `${bold ? 700 : 500} 11.5px "Montserrat", sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = m.col.halo; ctx.strokeText(text, x, y); ctx.fillStyle = m.col.label; ctx.fillText(text, x, y); };

MAP.draw = (m, G, t) => {
  // nothing moved: redraw four times a second, not on every frame
  const key = [t, m.lon0, m.lat0, m.k, m.w, m.h, m.sel, m.hov, m.frev].join(); if (key === m.key && m.colAge > 0 && m.idle++ < 15) return; m.key = key; m.idle = 0;
  const { ctx } = m; if (m.colAge-- <= 0) readCol(m); const C = m.col;
  const E = SG.E, dpr = m.dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const grad = ctx.createLinearGradient(0, 0, 0, m.h); grad.addColorStop(0, C.sea2 || C.sea); grad.addColorStop(1, C.sea);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, m.w, m.h);
  const offs = []; const lonL = m.lon0 - m.w / 2 / m.k, lonR = m.lon0 + m.w / 2 / m.k;
  for (let o = -720; o <= 720; o += 360) if (200 + o > lonL && -200 + o < lonR) offs.push(o);
  // graticule
  ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.beginPath();
  for (let lon = Math.ceil(lonL / 30) * 30; lon <= lonR; lon += 30) { const x = m.w / 2 + (lon - m.lon0) * m.k; ctx.moveTo(x, 0); ctx.lineTo(x, m.h); }
  for (let lat = -60; lat <= 75; lat += 30) { const y = m.h / 2 - (lat - m.lat0) * m.k; ctx.moveTo(0, y); ctx.lineTo(m.w, y); }
  ctx.stroke();
  // land
  const P = landPath();
  for (const o of offs) {
    ctx.setTransform(m.k * dpr, 0, 0, m.k * dpr, (m.w / 2 + (o - m.lon0) * m.k) * dpr, (m.h / 2 + m.lat0 * m.k) * dpr);
    ctx.fillStyle = C.land; ctx.fill(P); ctx.strokeStyle = C.coast; ctx.lineWidth = 1 / m.k; ctx.stroke(P);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // risk zones
  if (G) for (const z of ZONES) { const lvl = E.risk(G, z.tag); if (!lvl) continue; const [x, y] = m.xy(z.lat, z.lon); ctx.fillStyle = C.risk; ctx.globalAlpha = lvl >= 2 ? 0.18 : 0.1; ctx.beginPath(); ctx.arc(x, y, z.r * m.k, 0, 7); ctx.fill(); ctx.globalAlpha = 0.9; ctx.setLineDash([4, 4]); ctx.strokeStyle = C.risk; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]); if (m.k > 2.2) { ctx.fillStyle = C.risk; ctx.font = '600 10.5px "Montserrat", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(z.label, x, y - z.r * m.k - 5); } ctx.globalAlpha = 1; }
  const drawShip = (cls, lat, lon, hdg, L, o) => { const [x, y] = m.xy(lat, lon); if (x < -30 || x > m.w + 30 || y < -30 || y > m.h + 30) return null; ctx.save(); ctx.translate(x, y); SG.SP.top(ctx, cls, hdg, L, o); ctx.restore(); return [x, y]; };
  // the chosen main route lies under the ships
  if (G && m.line) { ctx.strokeStyle = C.route; ctx.globalAlpha = 0.55; ctx.lineWidth = 5; ctx.lineJoin = 'round'; stroke(m, m.line); ctx.globalAlpha = 1; }
  // your liner services
  if (G && G.ln && G.ln.lines.length) { ctx.strokeStyle = C.acc; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.globalAlpha = 0.5; for (const L of G.ln.lines) for (const g of SG.LN.legs(G, L.ports, SG.CLASS[L.cls])) if (g.rt) stroke(m, MAP.lineOf(g.rt)); ctx.globalAlpha = 1; }
  if (G) rivals(m, G, t);
  // ports
  const busy = new Set(); if (G) for (const s of G.ships) { if (s.port) busy.add(s.port); if (s.voy) for (const L of s.voy.legs) if (L.at) busy.add(L.at); }
  if (G && G.ln) for (const L of G.ln.lines) for (const p of L.ports) busy.add(p);
  ctx.font = '500 10.5px "Montserrat", sans-serif'; ctx.textAlign = 'left';
  const vis = [];
  for (const p of Object.values(SG.PORTS)) {
    const [x, y] = m.xy(p.lat, p.lon); if (x < -40 || x > m.w + 40 || y < -20 || y > m.h + 20) continue;
    const b = busy.has(p.id) || (m.mark && m.mark(p.id)); if (p.box && !b && m.k < 5) continue; // container ports appear closer in
    vis.push({ p, x, y, b, pri: b ? 0 : p.hub ? 1 : 2 });
    ctx.fillStyle = b ? C.acc : C.label; ctx.globalAlpha = b ? 1 : 0.65; ctx.beginPath(); ctx.arc(x, y, b ? 3.2 : 2.2, 0, 7); ctx.fill();
  }
  // labels: busy ports first, then hubs; skip any label that would overlap one already placed
  const placed = []; vis.sort((a, b) => a.pri - b.pri);
  for (const v of vis) {
    if (!(m.k > 4.5 || (v.b && m.k > 2.4) || (v.p.hub && m.k > 3.4))) continue;
    const w = ctx.measureText(v.p.name).width, r = [v.x + 4, v.y - 7, v.x + 6 + w, v.y + 6];
    if (placed.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
    placed.push(r); ctx.globalAlpha = v.b ? 0.95 : 0.7; ctx.fillStyle = C.label; ctx.fillText(v.p.name, v.x + 5, v.y + 4);
  }
  ctx.globalAlpha = 1;
  if (!G) return;
  // headquarters
  const hq = E.hq(G);
  if (hq) {
    const [x, y] = m.xy(hq.lat, hq.lon), r = SG.clamp(m.k * 1.6, 5, 9);
    ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; ctx.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); } ctx.closePath();
    ctx.fillStyle = C.acc; ctx.strokeStyle = C.halo; ctx.lineWidth = 2; ctx.stroke(); ctx.fill();
    if (m.k > 2.4) label(m, `Headquarters, ${hq.name}`, x, y + r + 13, true);
  }
  // selected ship's route
  const sel = m.sel && G.ships.find(s => s.id === m.sel);
  if (sel && sel.voy) {
    ctx.lineWidth = 2; ctx.strokeStyle = C.route; ctx.setLineDash([6, 5]);
    for (let i = Math.max(0, sel.voy.i); i < sel.voy.legs.length; i++) { const L = sel.voy.legs[i]; if (L.k === 'sea' && L.rt) stroke(m, MAP.lineOf(L.rt)); }
    ctx.setLineDash([]);
  }
  // a competitor's ship that is selected or pointed at
  const foe = id => typeof id === 'string' ? m.vis.find(v => v.s.id === id) : null, fs = foe(m.sel), fh = m.hov !== m.sel && foe(m.hov);
  if (typeof m.sel === 'string') { const s = fs ? fs.s : SG.Traffic.find(G, m.sel); if (s) rivalRoute(m, G, t, s); }
  for (const v of [fs, fh]) if (v) { const r = Math.max(9, SG.clamp(m.k * 1.5, 12, 34) * (m.k > 6.5 ? 0.75 : 0.6)); ctx.strokeStyle = v === fs ? C.acc : C.label; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(v.x, v.y, r, 0, 7); ctx.stroke(); label(m, SG.Traffic.name(G, v.s), v.x, v.y - r - 5, v === fs); }
  // own fleet
  m.hits = [];
  for (const s of G.ships) {
    if (s.st === 'sold' && !s.voy) continue;
    let p = s.pos, moving = false;
    if (s.voy) { const L = s.voy.legs[s.voy.i]; if (L && L.k === 'sea' && L.rt) { const f = SG.clamp((t - L.d0) / L.days, 0, 1); const q = SG.pointAt(L.rt, f * L.rt.cum[L.rt.cum.length - 1]); if (q) { p = q; moving = true; } } }
    const c = SG.CLASS[s.cls], L = SG.clamp(m.k * 3.4, 22, 64) * SG.clamp(0.72 + c.dwt / 420000, 0.8, 1.3);
    const isSel = s.id === m.sel;
    const hdg = moving ? p[2] : (p[2] || 0);
    // livery-coloured halo so own ships stand out from the ambient world fleet on a dark sea
    { const [hx, hy] = m.xy(p[0], p[1]); ctx.fillStyle = G.livery || C.acc; ctx.globalAlpha = isSel ? 0.32 : 0.2; ctx.beginPath(); ctx.arc(hx, hy, L * 0.62, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    const lk = SG.LK.of(G, s); // the hull is lightened a little and outlined in the label colour so that it stands out from the sea
    const xy = drawShip(s.cls, p[0], p[1], hdg, L, { moving, sel: isSel, selColor: C.acc, funnel: lk.fun, house: lk.house, edge: C.label, hull: SG.LK.mix(lk.hull, '#7fa0ad', 0.25), wake: 'rgba(255,255,255,.7)' });
    if (xy) { m.hits.push({ id: s.id, x: xy[0], y: xy[1] }); if (isSel || m.k > 6 || s.id === m.hov) label(m, s.name, xy[0], xy[1] - L * 0.7 - 4, isSel); }
  }
};
})();
