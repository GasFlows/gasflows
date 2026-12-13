// World map: equirectangular canvas with horizontal wrap, pan/zoom, ports, risk zones and ships.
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

MAP.create = (canvas, onSelect) => {
  const m = { canvas, ctx: canvas.getContext('2d'), lon0: 62, lat0: 14, k: 3, w: 300, h: 200, dpr: 1, sel: null, hits: [], col: {}, colAge: 0, amb: null, onSelect, ptr: new Map(), moved: 0 };
  const fit = () => { m.k = Math.max(1.4, m.w / 300); };
  const resize = () => { const r = canvas.getBoundingClientRect(); m.dpr = Math.min(2, window.devicePixelRatio || 1); m.w = Math.max(100, r.width); m.h = Math.max(100, r.height); canvas.width = Math.round(m.w * m.dpr); canvas.height = Math.round(m.h * m.dpr); if (!m.fitted) { fit(); m.fitted = true; } m.colAge = 0; };
  m.ro = new ResizeObserver(resize); m.ro.observe(canvas); resize();
  m.fit = () => { fit(); m.lon0 = 62; m.lat0 = 14; };
  m.zoom = (f, sx = m.w / 2, sy = m.h / 2) => { const [lo, la] = m.inv(sx, sy); m.k = SG.clamp(m.k * f, 1.2, 40); m.lon0 = lo - (sx - m.w / 2) / m.k; m.lat0 = SG.clamp(la + (sy - m.h / 2) / m.k, -55, 70); };
  m.inv = (x, y) => [m.lon0 + (x - m.w / 2) / m.k, m.lat0 - (y - m.h / 2) / m.k];
  m.xy = (lat, lon) => { let dl = lon - m.lon0; dl = ((dl + 540) % 360) - 180; return [m.w / 2 + dl * m.k, m.h / 2 - (lat - m.lat0) * m.k]; };
  m.center = (lat, lon) => { m.lon0 = lon; m.lat0 = SG.clamp(lat, -50, 65); };
  // pointer interaction: drag to pan, wheel/pinch to zoom, tap to select
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); m.ptr.set(e.pointerId, [e.offsetX, e.offsetY]); m.moved = 0; });
  canvas.addEventListener('pointermove', e => {
    const p = m.ptr.get(e.pointerId); if (!p) return;
    if (m.ptr.size === 2) { const [a, b] = [...m.ptr.values()]; const d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); m.ptr.set(e.pointerId, [e.offsetX, e.offsetY]); const [c, d] = [...m.ptr.values()]; const d1 = Math.hypot(c[0] - d[0], c[1] - d[1]); if (d0 > 10) m.zoom(d1 / d0, (c[0] + d[0]) / 2, (c[1] + d[1]) / 2); m.moved += 10; return; }
    const dx = e.offsetX - p[0], dy = e.offsetY - p[1]; m.moved += Math.abs(dx) + Math.abs(dy);
    m.lon0 -= dx / m.k; m.lat0 = SG.clamp(m.lat0 + dy / m.k, -55, 70); m.ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
  });
  const up = e => { const was = m.ptr.has(e.pointerId); m.ptr.delete(e.pointerId); if (was && m.moved < 6 && e.type === 'pointerup') { let best = null, bd = 22; for (const h of m.hits) { const d = Math.hypot(h.x - e.offsetX, h.y - e.offsetY); if (d < bd) { bd = d; best = h; } } m.sel = best ? best.id : null; if (m.onSelect) m.onSelect(m.sel); } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); m.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.offsetX, e.offsetY); }, { passive: false });
  canvas.addEventListener('dblclick', e => m.zoom(1.6, e.offsetX, e.offsetY));
  return m;
};

// canvas cannot parse light-dark(); resolve each custom property through a probe element's computed colour
let probe = null;
const readCol = m => { if (!probe) { probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe); } const g = k => { probe.style.color = 'var(' + k + ')'; return getComputedStyle(probe).color; }; m.col = { sea: g('--sea'), sea2: g('--sea2'), land: g('--land'), coast: g('--coast'), grid: g('--grid'), label: g('--label'), route: g('--route'), acc: g('--acc'), risk: g('--bad'), halo: g('--sea') }; m.colAge = 90; };

// ambient traffic: the rest of the world fleet moving along trade lanes (cosmetic)
const ambient = () => {
  const out = []; let i = 0;
  for (const [key, lanes] of Object.entries(SG.LANES)) for (const l of lanes) {
    const cls = key === 'LNG' ? 'LNG174' : key; const c = SG.CLASS[cls];
    const rt = SG.route(l[0], l[1], { suez: c.suez, panama: c.panama !== 'no' }); if (!rt) continue;
    const n = Math.max(1, Math.round(l[2] * 1.3));
    for (let k = 0; k < n; k++) { i++; out.push({ cls, rt, ph: (Math.sin(i * 91.7) + 1) / 2, dir: (i % 2), days: rt.nm / (c.speed * 24), y0: l[4] || 0, y1: l[5] || 9999 }); }
  }
  for (let k = 0; k < 26; k++) { const a = SG.BOX_HUBS[k % SG.BOX_HUBS.length], b = SG.BOX_HUBS[(k * 5 + 3) % SG.BOX_HUBS.length]; if (a === b) continue; const rt = SG.route(a, b, { suez: true, panama: true }); if (rt) out.push({ cls: k % 3 ? 'NPMX' : 'PMAX', rt, ph: (k * 0.137) % 1, dir: k % 2, days: rt.nm / (19 * 24), y0: 0, y1: 9999 }); }
  return out;
};

MAP.draw = (m, G, t, opts = {}) => {
  const { ctx } = m; if (!m.colAge--) readCol(m); const C = m.col;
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
  if (G) for (const z of ZONES) { const lvl = E.risk(G, z.tag); if (!lvl) continue; const [x, y] = m.xy(z.lat, z.lon); ctx.fillStyle = C.risk; ctx.globalAlpha = lvl >= 2 ? 0.18 : 0.1; ctx.beginPath(); ctx.arc(x, y, z.r * m.k, 0, 7); ctx.fill(); ctx.globalAlpha = 0.9; ctx.setLineDash([4, 4]); ctx.strokeStyle = C.risk; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]); if (m.k > 2.2) { ctx.fillStyle = C.risk; ctx.font = '600 12px "Barlow Semi Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(z.label, x, y - z.r * m.k - 5); } ctx.globalAlpha = 1; }
  // ambient world fleet
  if (!m.amb) m.amb = ambient();
  const yr = G ? SG.yearOf(G.day) : 2020;
  const drawShip = (cls, lat, lon, hdg, L, o) => { const [x, y] = m.xy(lat, lon); if (x < -30 || x > m.w + 30 || y < -30 || y > m.h + 30) return null; ctx.save(); ctx.translate(x, y); SG.SP.top(ctx, cls, hdg, L, o); ctx.restore(); return [x, y]; };
  const amL = SG.clamp(m.k * 1.7, 8, 30);
  if (opts.ambient !== false) { ctx.globalAlpha = 0.42; for (const a of m.amb) { if (yr < a.y0 || yr > a.y1) continue; let f = ((t / a.days) + a.ph) % 1; if (a.dir) f = 1 - f; const p = SG.pointAt(a.rt, f * a.rt.cum[a.rt.cum.length - 1]); if (!p) continue; drawShip(a.cls, p[0], p[1], p[2] + (a.dir ? Math.PI : 0), amL, { moving: false }); } ctx.globalAlpha = 1; }
  // ports
  const busy = new Set(); if (G) for (const s of G.ships) { if (s.port) busy.add(s.port); if (s.voy) for (const L of s.voy.legs) if (L.at) busy.add(L.at); }
  ctx.font = '500 12px "Barlow Semi Condensed", sans-serif'; ctx.textAlign = 'left';
  const vis = [];
  for (const p of Object.values(SG.PORTS)) {
    const [x, y] = m.xy(p.lat, p.lon); if (x < -40 || x > m.w + 40 || y < -20 || y > m.h + 20) continue;
    const b = busy.has(p.id); vis.push({ p, x, y, b, pri: b ? 0 : p.hub ? 1 : 2 });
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
  // selected ship's route
  const sel = m.sel && G.ships.find(s => s.id === m.sel);
  if (sel && sel.voy) {
    ctx.lineWidth = 2; ctx.strokeStyle = C.route; ctx.setLineDash([6, 5]);
    for (let i = Math.max(0, sel.voy.i); i < sel.voy.legs.length; i++) {
      const L = sel.voy.legs[i]; if (L.k !== 'sea' || !L.rt) continue;
      const line = MAP.lineOf(L.rt);
      const shift = Math.round((line[0][1] - m.lon0) / 360) * 360;
      for (const o of [-360, 0, 360]) { ctx.beginPath(); line.forEach(([la, lo], j) => { const x = m.w / 2 + (lo - shift + o - m.lon0) * m.k, y = m.h / 2 - (la - m.lat0) * m.k; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); }
    }
    ctx.setLineDash([]);
  }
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
    const xy = drawShip(s.cls, p[0], p[1], hdg, L, { moving, sel: isSel, selColor: C.acc, funnel: G.livery || '#ff5b14', hull: s.own === 'tcin' ? '#5d6e76' : '#34505c', wake: 'rgba(255,255,255,.7)' });
    if (xy) { m.hits.push({ id: s.id, x: xy[0], y: xy[1] }); if (isSel || m.k > 6) { ctx.font = `${isSel ? 700 : 500} 13px "Barlow Semi Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = C.halo; ctx.strokeText(s.name, xy[0], xy[1] - L * 0.7 - 4); ctx.fillStyle = C.label; ctx.fillText(s.name, xy[0], xy[1] - L * 0.7 - 4); } }
  }
};
})();
