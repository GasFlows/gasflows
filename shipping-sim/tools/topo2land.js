// Convert a TopoJSON "land" object into compact ring arrays for the game map.
const fs = require('fs');
const [,, inPath, outPath] = process.argv;
const topo = JSON.parse(fs.readFileSync(inPath, 'utf8'));
const { scale, translate } = topo.transform;
const arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; }); });
const arc = i => i >= 0 ? arcs[i] : arcs[~i].slice().reverse();
const rings = [];
for (const g of topo.objects.land.geometries) {
  const polys = g.type === 'Polygon' ? [g.arcs] : g.arcs;
  for (const poly of polys) for (const ringArcs of poly) {
    let ring = [];
    ringArcs.forEach(i => { const pts = arc(i); ring = ring.concat(ring.length ? pts.slice(1) : pts); });
    // round to 0.2 deg and drop consecutive duplicates
    const out = [];
    for (const [x, y] of ring) { const p = [Math.round(x * 5) / 5, Math.round(y * 5) / 5]; const l = out[out.length - 1]; if (!l || l[0] !== p[0] || l[1] !== p[1]) out.push(p); }
    if (out.length >= 4) rings.push(out);
  }
}
const flat = rings.map(r => r.map(p => p[0] + ',' + p[1]).join(' '));
fs.writeFileSync(outPath, '// Land outlines: Natural Earth 1:110m (public domain) via the world-atlas package, rounded to 0.2 degrees.\nwindow.SG = window.SG || {};\nSG.LAND = ' + JSON.stringify(flat) + '.map(r => r.split(" ").map(p => p.split(",").map(Number)));\n');
console.log('rings', rings.length, 'points', rings.reduce((s, r) => s + r.length, 0), 'bytes', fs.statSync(outPath).size);
