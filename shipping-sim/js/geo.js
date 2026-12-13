// Sea routing over a waypoint network (Dijkstra), great-circle geometry and route attributes.
(function () {
const SG = window.SG;
const R = 3440.065, rad = Math.PI / 180;
const pts = {};
for (const [id, p] of Object.entries(SG.PORTS)) pts[id] = [p.lat, p.lon];
for (const [id, p] of Object.entries(SG.NODES)) pts[id] = p;
SG.PTS = pts;
const gc = (a, b) => { const [la1, lo1] = a, [la2, lo2] = b; const dla = (la2 - la1) * rad, dlo = (lo2 - lo1) * rad; const h = Math.sin(dla / 2) ** 2 + Math.cos(la1 * rad) * Math.cos(la2 * rad) * Math.sin(dlo / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))); };
SG.gc = gc;
const adj = {};
for (const tok of SG.EDGES.split(/\s+/).filter(Boolean)) {
  const [pair, tag] = tok.split(':'); const [a, b] = pair.split('-');
  if (!pts[a] || !pts[b]) { console.warn('bad edge', tok); continue; }
  const d = gc(pts[a], pts[b]) * (tag === 'suez' || tag === 'panama' ? 1 : 1.04); // small allowance for coastal routing
  (adj[a] = adj[a] || []).push({ to: b, d, tag }); (adj[b] = adj[b] || []).push({ to: a, d, tag });
}
SG.ADJ = adj;
const cache = {};
// opts: { suez, panama, avoid: Set of tags to avoid }
SG.route = (from, to, opts = {}) => {
  const key = from + '|' + to + '|' + (opts.suez ? 1 : 0) + (opts.panama ? 1 : 0) + '|' + [...(opts.avoid || [])].sort().join(',');
  if (cache[key]) return cache[key];
  const dist = { [from]: 0 }, prev = {}, done = new Set(), q = [from];
  while (q.length) {
    let bi = 0; for (let i = 1; i < q.length; i++) if (dist[q[i]] < dist[q[bi]]) bi = i;
    const u = q.splice(bi, 1)[0]; if (done.has(u)) continue; done.add(u); if (u === to) break;
    for (const e of adj[u] || []) {
      if (e.tag === 'suez' && !opts.suez) continue;
      if (e.tag === 'panama' && !opts.panama) continue;
      if (e.tag && opts.avoid && opts.avoid.has(e.tag)) continue;
      // ports are endpoints only: never route through a port that is not the origin or destination
      if (SG.PORTS[e.to] && e.to !== to) continue;
      const nd = dist[u] + e.d;
      if (dist[e.to] === undefined || nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = { u, tag: e.tag }; q.push(e.to); }
    }
  }
  if (dist[to] === undefined) return (cache[key] = null);
  const nodes = [to], tags = new Set(); let c = to;
  while (c !== from) { const p = prev[c]; if (p.tag) tags.add(p.tag); c = p.u; nodes.unshift(c); }
  const cum = [0]; for (let i = 1; i < nodes.length; i++) cum.push(cum[i - 1] + gc(pts[nodes[i - 1]], pts[nodes[i]]));
  return (cache[key] = { nodes, cum, nm: Math.round(dist[to]), tags: [...tags] });
};
// Point along a route at distance s (nm): great-circle interpolation between waypoints
SG.slerp = (a, b, f) => {
  const [la1, lo1] = a.map(x => x * rad), [la2, lo2] = b.map(x => x * rad);
  const d = gc(a, b) / R; if (d < 1e-6) return a.slice();
  const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
  const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2);
  const y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2);
  const z = A * Math.sin(la1) + B * Math.sin(la2);
  return [Math.atan2(z, Math.sqrt(x * x + y * y)) / rad, Math.atan2(y, x) / rad];
};
SG.pointAt = (r, s) => {
  if (!r) return null;
  const n = r.nodes.length; if (s <= 0) return pts[r.nodes[0]].slice(); if (s >= r.cum[n - 1]) return pts[r.nodes[n - 1]].slice();
  let i = 1; while (r.cum[i] < s) i++;
  const f = (s - r.cum[i - 1]) / Math.max(1e-6, r.cum[i] - r.cum[i - 1]);
  const a = pts[r.nodes[i - 1]], b = pts[r.nodes[i]];
  const p = SG.slerp(a, b, f), q = SG.slerp(a, b, Math.min(1, f + 0.02));
  p.push(Math.atan2(q[1] - p[1] > 180 ? q[1] - p[1] - 360 : q[1] - p[1] < -180 ? q[1] - p[1] + 360 : q[1] - p[1], q[0] - p[0]));
  return p;
};
// Polyline for drawing (densified along great circles)
SG.routeLine = r => {
  const out = [];
  for (let i = 1; i < r.nodes.length; i++) {
    const a = pts[r.nodes[i - 1]], b = pts[r.nodes[i]], n = Math.max(1, Math.ceil(gc(a, b) / 250));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) out.push(SG.slerp(a, b, k / n));
  }
  return out;
};
SG.nearestPort = (lat, lon, list) => { let best = null, bd = 1e9; for (const id of list || Object.keys(SG.PORTS)) { const d = gc([lat, lon], pts[id]); if (d < bd) { bd = d; best = id; } } return best; };
})();
