// Minimal SVG line charts drawn at the container's width, with in-place labels and a hover readout.
(function () {
const SG = window.SG;
const CH = SG.CH = {};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nice = (lo, hi, n = 4) => { const span = hi - lo || 1; const step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0))); const step = [1, 2, 2.5, 5, 10].map(f => f * mag).find(s => s >= step0) || mag * 10; const a = Math.floor(lo / step) * step, out = []; for (let v = a; v <= hi + step * 0.001; v += step) out.push(+v.toFixed(10)); return out; };
CH.ro = new ResizeObserver(es => { for (const e of es) if (e.target._draw) e.target._draw(); });
CH.line = (el, series, o = {}) => {
  if (!el) return; // the chart's sub-tab is not on screen
  el._draw = () => draw(el, series, o);
  if (!el._obs) { CH.ro.observe(el); el._obs = true; }
  draw(el, series, o);
};
function draw(el, series, o) {
  const W = Math.max(200, el.clientWidth), H = o.h || 220, padL = 46, padR = o.labels === false ? 12 : 92, padT = 12, padB = 26;
  const all = series.flatMap(s => s.pts.filter(p => p[1] != null && isFinite(p[1])));
  if (!all.length) { el.innerHTML = '<p class="mute">No data yet.</p>'; return; }
  let x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0]));
  if (x1 === x0) x1 = x0 + 1;
  let y0 = o.yMin ?? Math.min(...all.map(p => p[1])), y1 = Math.max(...all.map(p => p[1]));
  if (o.yMin == null) y0 = Math.min(y0, 0) < 0 ? y0 : Math.max(0, y0 - (y1 - y0) * 0.15);
  const ticks = nice(y0, y1); y0 = Math.min(y0, ticks[0]); y1 = Math.max(y1, ticks[ticks.length - 1]);
  const X = x => padL + (x - x0) / (x1 - x0) * (W - padL - padR), Y = y => padT + (1 - (y - y0) / (y1 - y0 || 1)) * (H - padT - padB);
  const f = o.yFmt || (v => v.toLocaleString('en-US', { maximumFractionDigits: 1 }));
  let g = '';
  if (o.band) g += `<rect x="${X(Math.max(o.band[0], x0))}" y="${padT}" width="${Math.max(0, X(Math.min(o.band[1], x1)) - X(Math.max(o.band[0], x0)))}" height="${H - padT - padB}" fill="var(--band)"/>`;
  for (const t of ticks) g += `<line x1="${padL}" x2="${W - padR}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${padL - 6}" y="${Y(t) + 4}" text-anchor="end" class="ax">${esc(f(t))}</text>`;
  // x ticks: years for month-index axes
  const yrs = (x1 - x0) / 12, every = yrs > 30 ? 10 : yrs > 14 ? 5 : yrs > 6 ? 2 : 1;
  if (o.x === 'day') { for (let d = x0; d <= x1; d += (x1 - x0) / 4) g += `<text x="${X(d)}" y="${H - 6}" text-anchor="middle" class="ax">${esc(SG.fmtMonth(SG.monthIdx(d)))}</text>`; }
  else for (let m = Math.ceil(x0 / 12) * 12; m <= x1; m += 12) { const y = SG.Y0 + m / 12; if (y % every) continue; g += `<line x1="${X(m)}" x2="${X(m)}" y1="${H - padB}" y2="${H - padB + 4}" stroke="var(--mute)"/><text x="${X(m)}" y="${H - 6}" text-anchor="middle" class="ax">${y}</text>`; }
  if (o.marker != null && o.marker >= x0 && o.marker <= x1) g += `<line x1="${X(o.marker)}" x2="${X(o.marker)}" y1="${padT}" y2="${H - padB}" stroke="var(--acc)" stroke-dasharray="3 3"/>`;
  if (o.zero && y0 < 0 && y1 > 0) g += `<line x1="${padL}" x2="${W - padR}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--mute)"/>`;
  const ends = [];
  for (const s of series) {
    const pts = s.pts.filter(p => p[1] != null && isFinite(p[1])); if (!pts.length) continue;
    const d = pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
    if (s.area) g += `<path d="${d}L${X(pts[pts.length - 1][0])} ${Y(Math.max(y0, 0))}L${X(pts[0][0])} ${Y(Math.max(y0, 0))}Z" fill="${s.color}" opacity=".12"/>`;
    g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2}" ${s.dash ? 'stroke-dasharray="5 4"' : ''} stroke-linejoin="round"/>`;
    const lp = pts[pts.length - 1]; if (s.label !== false) ends.push({ y: Y(lp[1]), x: X(lp[0]), name: s.name, color: s.color });
  }
  if (o.labels !== false) { ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15; for (const e of ends) g += `<text x="${e.x + 6}" y="${e.y + 4}" class="lab" fill="${e.color}">${esc(e.name)}</text>`; }
  g += `<g class="hov" pointer-events="none"></g><rect x="${padL}" y="${padT}" width="${W - padL - padR}" height="${H - padT - padB}" fill="transparent" class="hz"/>`;
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="chart">${g}</svg>`;
  const svg = el.firstChild, hov = svg.querySelector('.hov');
  svg.querySelector('.hz').addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), x = x0 + (e.clientX - r.left - padL) / (W - padL - padR) * (x1 - x0);
    let h = `<line x1="${X(x)}" x2="${X(x)}" y1="${padT}" y2="${H - padB}" stroke="var(--mute)"/>`, ty = padT + 14, rows = [];
    for (const s of series) { let best = null; for (const p of s.pts) if (p[1] != null && (!best || Math.abs(p[0] - x) < Math.abs(best[0] - x))) best = p; if (best) { rows.push(`${s.name}: ${f(best[1])}`); h += `<circle cx="${X(best[0])}" cy="${Y(best[1])}" r="3.5" fill="${s.color}"/>`; } }
    const lbl = o.x === 'day' ? SG.fmtDate(Math.round(x)) : SG.fmtMonth(Math.round(x));
    const bx = X(x) > W / 2 ? X(x) - 8 : X(x) + 8, anchor = X(x) > W / 2 ? 'end' : 'start';
    h += `<text x="${bx}" y="${ty}" text-anchor="${anchor}" class="tip">${esc(lbl)}</text>`; rows.forEach((t, i) => { h += `<text x="${bx}" y="${ty + 15 * (i + 1)}" text-anchor="${anchor}" class="tip">${esc(t)}</text>`; });
    hov.innerHTML = h;
  });
  svg.querySelector('.hz').addEventListener('pointerleave', () => { hov.innerHTML = ''; });
}
CH.esc = esc;
})();
