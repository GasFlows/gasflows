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
  if (key in cache) return cache[key];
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
// ---------- what fits through the narrow waters (SG.WAYS) ----------
// The hull is treated as wall-sided, so draft follows displacement. A full cargo weighs the deadweight less stores and bunkers, or less where the holds
// or tanks fill first (gas carriers, boxships at about 11 t a TEU).
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), FMIN = 0.75; // a ship that would leave more than a quarter of her cargo behind goes round
const pay = c => Math.min(c.dwt * 0.96, c.cap * (c.unit === 't' ? 1 : c.unit === 'cbm' ? 0.46 : 11)), full = c => c.ldt + c.dwt, stores = c => c.dwt * 0.04;
// draft (m) with share f of a full cargo, or in ballast (f null: ballast water of about 30% of the deadweight)
SG.draftOf = (c, f) => c.tmax * (c.ldt + stores(c) + (f == null ? 0.3 * c.dwt : pay(c) * f)) / full(c);
// share of a full cargo a ship can carry and still float at draft d
SG.intakeAt = (c, d) => clamp((full(c) * d / c.tmax - c.ldt - stores(c)) / pay(c), 0, 1);
// the narrow waters a ship cannot pass at draft d in month m
SG.shut = (c, m, d, dry) => Object.keys(SG.WAYS).filter(t => SG.WAYS[t].lim(c, m, dry) < d - 1e-6);
// The way a ship sails from a to b and the share of a full cargo she carries on it. o: { suez, panama, avoid, m, dry, laden, f }.
// Laden without a given cargo, she may load less to pass a shallow waterway when that costs less per tonne than the long way round.
// ok: false if the ship cannot get there at all at that draft (a VLCC into the Black Sea), and the route shown ignores the limits.
const pmemo = new Map(), era = m => (m < 12) + (m < 120) + (m < 198) + (m < 221) + (m < 234);
SG.passage = (c, a, b, o) => {
  const key = [c.id, a, b, o.suez ? 1 : 0, o.panama ? 1 : 0, [...(o.avoid || [])].sort().join(','), era(o.m), o.dry ? 1 : 0, o.laden ? 1 : 0, o.f].join('|');
  let r = pmemo.get(key); if (!r) { if (pmemo.size > 20000) pmemo.clear(); r = pass(c, a, b, o); r.ok = !r.rt || !r.rt.tags.some(t => SG.WAYS[t] && SG.WAYS[t].lim(c, o.m, o.dry) < SG.draftOf(c, o.laden ? r.f : null) - 1e-6); pmemo.set(key, r); }
  return r;
};
const pass = (c, a, b, o) => {
  const av = [...(o.avoid || [])], cost = (r, f) => (1.8 * r.nm + 100 * c.speed) / f; // round trip and about four days in port, per tonne
  const go = shut => SG.route(a, b, { suez: o.suez, panama: o.panama, avoid: new Set([...av, ...shut]) }) || SG.route(a, b, { suez: o.suez, panama: o.panama, avoid: new Set(shut) }) || SG.route(a, b, { suez: true, panama: true });
  if (!o.laden) return { rt: go(SG.shut(c, o.m, SG.draftOf(c, null), o.dry)), f: 1 };
  if (o.f != null) return { rt: go(SG.shut(c, o.m, SG.draftOf(c, o.f), o.dry)), f: o.f };
  // (a port that can only be reached through shallow water, such as a Baltic port for a Suezmax, leaves no choice: she loads what fits)
  const fits = (r, d) => !r.tags.some(t => SG.WAYS[t] && SG.WAYS[t].lim(c, o.m, o.dry) < d - 1e-6);
  const big = go(SG.shut(c, o.m, SG.draftOf(c, 1), o.dry)), part = go(SG.shut(c, o.m, SG.draftOf(c, FMIN), o.dry)), whole = fits(big, SG.draftOf(c, 1));
  if (whole && part === big) return { rt: big, f: 1 };
  let f = 1, by = null; for (const t of part.tags) if (SG.WAYS[t]) { const x = SG.intakeAt(c, SG.WAYS[t].lim(c, o.m, o.dry)); if (x < f) { f = x; by = t; } }
  return f < 1 && (!whole || cost(part, f) < cost(big, 1)) ? { rt: part, f: Math.floor(f * 100) / 100, by, lim: SG.WAYS[by].lim(c, o.m, o.dry) } : { rt: big, f: 1 };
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
SG.nearestPort = (lat, lon, list) => { let best = null, bd = 1e9; for (const id of list || Object.keys(SG.PORTS).filter(p => !SG.PORTS[p].box)) { const d = gc([lat, lon], pts[id]); if (d < bd) { bd = d; best = id; } } return best; };
})();
