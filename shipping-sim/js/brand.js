// Bluewater: customer satisfaction, brand and network.
// Every charterer remembers how its voyages, charters and contracts with the company went (br.cust, 0 to 100). What the wider
// market knows and thinks of the company is its brand, by region: how many know it (br.aw) times what they hear (BR.image).
// Service moves satisfaction; offices, marketing, conferences and memberships make the company known and open doors, but
// cannot replace service. Together they decide how many offers arrive, from whom, and which come without a broker.
(() => {
const SG = window.SG, E = SG.E, clamp = SG.clamp, K = 1000, MIL = 1e6, YR = 365.25;
const BR = SG.BR = {};
const usd = v => '$' + Math.round(v).toLocaleString('en-US');
const yt = y => y >= 1 ? `${y} year${y > 1 ? 's' : ''}` : `${Math.round(y * 12)} months`;

// ---------- where customers and offices are ----------
BR.REG = { eu: 'Europe and Africa', me: 'Middle East and India', sa: 'Southeast Asia and Australia', ea: 'East Asia', am: 'Americas' };
BR.CITY = { CPH: 'eu', GVA: 'eu', HAM: 'eu', LIM: 'eu', LON: 'eu', OSL: 'eu', PIR: 'eu', DXB: 'me', BOM: 'me', MNL: 'sa', SIN: 'sa', HKG: 'ea', SHA: 'ea', TYO: 'ea', HOU: 'am', NYC: 'am' };
const HOME = { eu: ['Meridian Petroleum', 'Northsea Energy', 'Vantage Trading', 'Tallmere Energy Trading', 'Guinea Bauxite Corp', 'Oceanbridge Chartering', 'Kronos Chemicals', 'Rheinland Petrochemie', 'Atlantic LNG Portfolio', 'EuroGas Supply', 'Nordlys Container Line', 'Mare Nostrum Lines'],
  me: ['Gulf National Oil Co', 'Bharat Coast Refineries', 'Coastal Power India', 'Gulf Petrochem Marketing', 'Qasr LNG Marketing', 'Gulf Box Express'],
  sa: ['Kestrel Commodities', 'Pilbara Iron Ore Ltd', 'Kalimantan Coal Group', 'Petrogas Trading'],
  ea: ['Sino-Coastal Refining', 'Tohoku Electric Fuel', 'Bohai Steel', 'Asia Propane Importers', 'Tokai Gas & Power', 'Pacific Orient Lines', 'Hanseo Shipping'],
  am: ['Pacific Crown Oil', 'Orinoco Estatal', 'Atlantico Minerais', 'Harvest Grain Merchants', 'Plains Commodities', 'Texan NGL Export', 'Shale Gulf LNG', 'Andes Feeder Services'] };
const REGOF = {}; for (const k in HOME) for (const n of HOME[k]) REGOF[n] = k;
// the other container lines: from the place of their head office
const byPlace = t => /China|Hong Kong|Japan|Korea|Taiwan/.test(t) ? 'ea' : /Singapore|Malaysia|Indonesia|Vietnam|Thailand|Philippines|Australia/.test(t) ? 'sa' : /UAE|India|Saudi|Qatar|Oman|Kuwait|Pakistan/.test(t) ? 'me' : /USA|Canada|Brazil|Chile|Bermuda|Panama/.test(t) ? 'am' : 'eu';
BR.home = (G, name) => { if (REGOF[name]) return REGOF[name]; const cl = SG.LN && SG.LN.client(name); if (cl) return (REGOF[name] = cl.reg); const d = SG.RIVALS.find(x => x.n === name); if (d) return (REGOF[name] = byPlace(d.hq)); const e = G.rv && Object.values(G.rv.en || {}).find(x => x.n === name); return e ? byPlace(e.hq || '') : 'eu'; };

// ---------- what money can buy ($000 a year in 2020 money) ----------
BR.SIZE = [null, { name: 'Representative office', cost: 600, aw: 12, svc: 2, staff: 1 }, { name: 'Regional office', cost: 1500, aw: 20, svc: 4, staff: 3 }];
BR.OPEN = 60; // days until a new office works
BR.MK = {
  ads: { name: 'Trade press and online advertising', opts: [['None', 0], ['Regular notices', 120], ['Steady campaign', 300], ['Worldwide campaign', 600]], aw: [0, 4, 8, 12], img: [0, 0, 0, 0], svc: [0, 0, 0, 0], tip: 'More charterers know your name. It does not change what they think of you.' },
  spon: { name: 'Sponsorship and seafarers’ charities', opts: [['None', 0], ['Local projects', 200], ['International programme', 450]], aw: [0, 2, 4], img: [0, 2, 4], svc: [0, 0, 0], tip: 'Lifts how the market sees you, and makes you a little better known.' },
  care: { name: 'Customer care', opts: [['Handled by chartering', 0], ['Key account managers', 200], ['Key accounts, port captains and events', 450]], aw: [0, 0, 1], img: [0, 0, 0], svc: [0, 2, 4], tip: 'Customers are told early about delays and visited in port: every job earns better marks.' },
  brok: { name: 'Shipbrokers', opts: [['A few trusted houses', 0], ['Broad panel', 100], ['Worldwide panel', 250]], aw: [0, 0, 1], img: [0, 0, 0], svc: [0, 0, 0], vol: [0, 0.06, 0.11], tip: 'More brokers show you their cargoes and period enquiries.' },
};
BR.MEM = {
  own: { name: 'Shipowners’ association', fee: [40, 2], desc: 'Makes you better known everywhere; your delegates meet one more customer at each conference.', need: () => null },
  qual: { name: 'Quality tanker and gas forum', fee: [60, 4], segs: ['crude', 'product', 'chem', 'lpg', 'lng'], kinds: ['major', 'noc', 'refiner', 'utility', 'portfolio', 'chemco'], desc: 'Oil majors, utilities and chemical producers call you more often, and one vetting rejection in five is avoided.', need: G => G.co.tmsa < 2 ? 'Needs TMSA stage 2 (Company, Safety and performance)' : G.co.rep < 55 ? 'Needs a reputation of 55' : null },
  bulk: { name: 'Dry bulk safety partnership', fee: [40, 3], segs: ['dry'], kinds: ['miner', 'steel', 'agri', 'utility'], desc: 'Mining companies, steel mills, grain houses and utilities call you more often.', need: G => G.co.rep < 50 ? 'Needs a reputation of 50' : G.ships.some(s => s.own !== 'tcin' && SG.CLASS[s.cls].seg === 'dry' && G.day - s.lastDet < 365) ? 'Needs a year without a bulker detained by port state control' : null },
  green: { name: 'Green shipping pledge', fee: [50, 3], kinds: ['major', 'utility', 'liner', 'chemco', 'portfolio'], desc: 'Customers with climate targets call you more often, and the market thinks better of you.', need: G => G.co.seemp === 'basic' ? 'Needs more than the basic energy efficiency plan (Company, Energy and emissions)' : G.ships.some(s => s.own !== 'tcin' && 'DE'.includes(s.cii.rating) && s.cii.rating !== '-') ? 'Needs a fleet without carbon ratings D or E' : null },
};
// conferences, all fictional: month and day, held every year or in even or odd years
BR.CONF = [
  { id: 'mal', name: 'Malabar Energy Shipping Summit', city: 'Mumbai', reg: 'me', m: 1, d: 12, big: 0.8, segs: ['crude', 'product', 'lpg', 'dry'] },
  { id: 'hud', name: 'Hudson Dry Bulk Dinner', city: 'New York', reg: 'am', m: 2, d: 20, big: 0.8, segs: ['dry'] },
  { id: 'lio', name: 'Lion City Freight Summit', city: 'Singapore', reg: 'sa', m: 3, d: 16, big: 1.2, segs: ['dry', 'crude', 'product', 'chem', 'lpg', 'lng', 'box'] },
  { id: 'lak', name: 'Lakeside Commodity Forum', city: 'Geneva', reg: 'eu', m: 3, d: 28, big: 0.9, segs: ['dry', 'crude', 'product'] },
  { id: 'sag', name: 'Sagami Gas Carrier Congress', city: 'Tokyo', reg: 'ea', m: 4, d: 21, big: 0.9, segs: ['lpg', 'lng'] },
  { id: 'sar', name: 'Saronic Shipping Week', city: 'Piraeus', reg: 'eu', m: 5, d: 4, big: 1.4, yr: 0, segs: ['dry', 'crude', 'product', 'chem', 'lpg', 'lng', 'box'] },
  { id: 'fjo', name: 'Fjord Shipping Forum', city: 'Oslo', reg: 'eu', m: 5, d: 8, big: 1.2, yr: 1, segs: ['crude', 'product', 'chem', 'lpg', 'lng', 'dry'] },
  { id: 'als', name: 'Alster Liner Forum', city: 'Hamburg', reg: 'eu', m: 8, d: 7, big: 1, segs: ['box', 'chem'] },
  { id: 'bay', name: 'Bayou Tanker and Gas Days', city: 'Houston', reg: 'am', m: 8, d: 24, big: 1.1, segs: ['crude', 'product', 'chem', 'lpg', 'lng'] },
  { id: 'cre', name: 'Creekside Energy Shipping Conference', city: 'Dubai', reg: 'me', m: 9, d: 26, big: 1, segs: ['crude', 'product', 'chem', 'lpg', 'lng', 'box'] },
  { id: 'yan', name: 'Yangtze Fleet Expo', city: 'Shanghai', reg: 'ea', m: 10, d: 18, big: 1.2, segs: ['dry', 'crude', 'product', 'chem', 'box'] },
];
BR.LVL = [null, { name: 'Send delegates', cost: 30, aw: 3, meet: 2 }, { name: 'Host a reception', cost: 120, aw: 6, meet: 4 }, { name: 'Stand and sponsorship', cost: 260, aw: 10, meet: 6 }];
BR.WORD = v => v >= 85 ? 'Excellent' : v >= 70 ? 'Good' : v >= 50 ? 'Fair' : v >= 30 ? 'Poor' : 'Very poor';

// ---------- state ----------
// created when first needed, so companies from older saves start with the standing their ships and reputation suggest
BR.get = G => {
  if (G.br) return G.br;
  const br = G.br = { rng: ((G.seed || 1) * 7919 + 17) >>> 0, cust: {}, aw: {}, off: [], mk: {}, mem: {}, conf: {}, leads: [], inv: [], log: [], hist: [], vis: [], base: clamp(0.5 * 60 + 0.5 * G.co.rep, 40, 75) };
  for (const k in BR.REG) br.aw[k] = target(G, k) * (G.ships.length ? 0.9 : 0.8);
  return br;
};
const rr = G => SG.rand(BR.get(G)), rrn = G => SG.randn(BR.get(G));
const lvl = (G, k) => (G.br && G.br.mk[k]) || 0;
const mem = (G, k) => !!(G.br && G.br.mem[k]) && !BR.MEM[k].need(G);
const active = (G, o) => G.day >= o.from + BR.OPEN;
BR.offices = (G, reg) => (G.br ? G.br.off : []).filter(o => active(G, o) && (!reg || BR.CITY[o.id] === reg));
const hqReg = G => BR.CITY[G.co.hq] || null;
const good = (id, k) => SG.HQ[id].good.includes(k);
// people in offices abroad share the work of the departments at home
BR.staff = (G, k) => G.br && G.br.off.length && (k === 'chartering' || k === 'operations') ? BR.offices(G).reduce((a, o) => a + BR.SIZE[o.size].staff, 0) : 0;
// marks for service: customer care, and people near the customer
const service = (G, ch) => {
  const reg = BR.home(G, ch), off = BR.offices(G, reg).reduce((a, o) => Math.max(a, BR.SIZE[o.size].svc + (good(o.id, 'operations') ? 1 : 0)), hqReg(G) === reg ? 2 + (E.hqGood(G, 'operations') ? 1 : 0) : 0);
  return BR.MK.care.svc[lvl(G, 'care')] + off;
};
BR.svc = service;

// ---------- the brand ----------
// how well known the company would become in a region if nothing changed
function target(G, reg) {
  const n = G.ships.filter(s => s.st !== 'sold' && s.st !== 'scrapping').length, br = G.br;
  let a = 18 + Math.min(36, 7 * Math.log2(1 + n)) + (G.co.listed ? 3 : 0), pres = hqReg(G) === reg ? [14 * (E.hqGood(G, 'chartering') ? 1.25 : 1)] : hqReg(G) ? [] : [4];
  for (const o of BR.offices(G, reg)) pres.push(BR.SIZE[o.size].aw * (good(o.id, 'chartering') ? 1.25 : 1));
  pres.sort((x, y) => y - x); pres.forEach((p, i) => { a += p * (i ? 0.35 : 1); }); // a second office in a region adds little
  let act = 0; for (const k in br.cust) if (!BR.isPool(k) && BR.home(G, k) === reg) act += br.cust[k].a;
  a += Math.min(12, 3 * Math.sqrt(act));
  for (const k in BR.MK) a += BR.MK[k].aw[lvl(G, k)];
  if (mem(G, 'own')) a += 2;
  return clamp(a, 5, 96);
}
BR.target = target;
const memo = new WeakMap();
const day = G => { const br = BR.get(G); let c = memo.get(br); if (!c || c.d !== G.day || c.r !== G.co.rep) memo.set(br, c = { d: G.day, r: G.co.rep, b: {}, s: {} }); return c; };
BR.touch = G => { memo.delete(BR.get(G)); G._covDay = -1; };
// customer satisfaction: the customers' opinions, weighted by how much business they did with the company lately
BR.sat = G => { const c = day(G); if (c.sat != null) return c.sat; const br = G.br; let w = 4, t = 4 * br.base; for (const k in br.cust) { const q = br.cust[k], a = Math.min(q.a, 12); w += a; t += a * q.v; } return (c.sat = t / w); };
BR.image = G => { const c = day(G); return c.img ?? (c.img = clamp(0.6 * BR.sat(G) + 0.4 * G.co.rep + BR.MK.spon.img[lvl(G, 'spon')] + (mem(G, 'green') ? 2 : 0), 0, 100)); };
BR.brand = (G, reg) => { const c = day(G); return c.b[reg] ?? (c.b[reg] = Math.sqrt(G.br.aw[reg] * BR.image(G))); };
BR.total = G => { const k = Object.keys(BR.REG); return k.reduce((a, x) => a + BR.brand(G, x), 0) / k.length; };
// the brand among the charterers of a segment
BR.seg = (G, seg) => { const c = day(G); if (c.s[seg] != null) return c.s[seg]; const a = SG.Rivals.clients(G, seg); return (c.s[seg] = a.reduce((x, y) => x + BR.brand(G, BR.home(G, y.name)), 0) / a.length); };

// ---------- customers ----------
BR.cust = (G, name) => BR.get(G).cust[name] || null;
const cust = (G, name) => { const br = BR.get(G); return br.cust[name] || (br.cust[name] = { v: 50, n: 0, a: 0, l: G.day }); };
BR.v = (G, name) => { const c = BR.cust(G, name); return c ? c.v : 50; };
BR.isPool = name => name.slice(0, 5) === 'pool:' || name.slice(0, 5) === 'line:'; // pools and the many small shippers of a line
BR.label = (name, G) => name.slice(0, 5) === 'line:' ? `Shippers on ${((G && SG.LN.line(G, name.slice(5))) || { name: 'your line' }).name}` : BR.isPool(name) ? (SG.CLASS[name.slice(5)] || {}).name + ' pool' : name;
BR.NEED = 75; BR.JOBS = 5; // satisfaction and number of jobs that make a preferred owner
const note = (G, e) => { const l = G.br.log; l.unshift(Object.assign({ d: G.day }, e)); if (l.length > 80) l.length = 80; };
const check = (G, name, c) => {
  if (BR.isPool(name)) return;
  if (!c.pref && c.v >= BR.NEED && c.n >= BR.JOBS) { c.pref = true; E.news(G, `${name} makes you a preferred owner`, 'It now brings some of its cargoes and charters to you directly, without a broker, and may invite you to longer contracts.', 'co'); }
  else if (c.pref && c.v < BR.NEED - 7) { c.pref = false; E.news(G, `${name} no longer treats you as a preferred owner`, 'Its business goes through brokers again. Better service wins it back.', 'bad'); }
  if (!c.out && c.v < 25) { c.out = true; E.alert(G, `${name} stops calling you`, 'After poor service it hardly offers you any business. A visit and a few good jobs can repair the relationship (Company, Customers).', null, false); }
  else if (c.out && c.v >= 32) c.out = false;
};
// a job done: q is the mark (0 to 100), w how much it counts, why the reasons with their points
BR.mark = (G, name, q, w, what, s, why) => {
  const c = cust(G, name); q = clamp(q, 0, 100);
  c.v += w * (q - c.v); c.n++; c.a += w * 4; c.l = G.day; (c.k = c.k || []).unshift(Math.round(q)); if (c.k.length > 6) c.k.length = 6;
  note(G, { ch: name, q: Math.round(q), k: what, s: s ? s.name : null, y: (why || []).filter(x => Math.abs(x[0]) >= 2).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).slice(0, 3).map(x => [Math.round(x[0]), x[1]]) });
  BR.touch(G); check(G, name, c);
};
// a single event that changes an opinion
BR.shift = (G, name, dv, what, s, cap) => {
  if (!name) return; const c = cust(G, name), to = dv > 0 && cap ? Math.max(c.v, Math.min(cap, c.v + dv)) : clamp(c.v + dv, 0, 100), d = to - c.v; c.v = to; c.l = G.day;
  if (Math.abs(d) >= 0.5) note(G, { ch: name, dv: Math.round(d), k: what, s: s ? s.name : null });
  BR.touch(G); check(G, name, c);
};
// what the ship, her crew and the office contribute to every mark
const basics = (G, s, name, why) => {
  let q = 74; const add = (v, t) => { q += v; why.push([v, t]); };
  add(clamp((s.cond - 75) / 3, -14, 5), s.cond >= 75 ? 'well-kept ship' : 'poor condition of the ship');
  const age = E.age(G, s); if (age > 15) add(age > 20 ? -7 : -3, 'old ship');
  const cc = clamp((E.crewComp(G, s) - 1) * 25, -6, 5); add(cc, cc > 0 ? 'skilled crew' : 'weak crew');
  const co = E.cov(G, 'operations'); add(co < 1 ? (co - 1) * 18 : Math.min(3, (co - 1) * 10), co < 1 ? 'operations department understaffed' : 'attentive operations department');
  const sv = service(G, name); if (sv) add(sv, 'customer care and people nearby');
  if ('AB'.includes(s.cii.rating)) add(2, 'low emissions'); else if ('DE'.includes(s.cii.rating)) add(-4, 'high emissions');
  return { q: () => q + 4 * rrn(G), add };
};
BR.voyage = (G, s, f) => {
  const why = [], b = basics(G, s, f.ch, why);
  if (f.lateD > 0) b.add(Math.max(-35, -6 - 3 * f.lateD), `${Math.ceil(f.lateD)} day${f.lateD > 1 ? 's' : ''} late at the loading port`);
  if (f.dly > 0) b.add(Math.max(-35, -4 * f.dly), `${Math.round(f.dly) || 1} days lost on the way`);
  if (f.claim) b.add(-10, 'cargo claim');
  const q = b.q(); BR.mark(G, f.ch, q, 0.25, f.coa ? 'Contract cargo' : 'Voyage', s, why);
  complain(G, s, f.ch, q, Math.max(15 * K, (f.freightGross || 0) * 0.02), why);
  const coa = f.coa && G.coas.find(c => c.id === f.coa); if (coa) { coa.mine = (coa.mine || 0) + 1; coaEnd(G, coa); }
};
const coaEnd = (G, coa) => { if (coa.done < coa.n || coa.end) return; coa.end = 1; const sh = (coa.mine || 0) / coa.n; BR.mark(G, coa.ch, sh >= 0.8 ? 90 : sh >= 0.5 ? 72 : 50, 0.2, 'Contract completed', null, [[sh >= 0.8 ? 12 : -12, `${Math.round(sh * 100)}% of the cargoes in your own ships`]]); };
BR.relet = (G, coa) => { BR.mark(G, coa.ch, 52, 0.12, 'Contract cargo', null, [[-20, 'carried by a substitute ship']]); coaEnd(G, coa); };
// time charters and pools are reviewed every quarter, bareboat charters twice a year, all of them once more at the end
const term = (G, s, e, last) => {
  const name = e.type === 'pool' ? 'pool:' + s.cls : e.ch, why = [], bb = e.type === 'bb', from = e.rev0 ?? e.start, share = clamp((G.day - from) / (bb ? 182 : 91), 0, 1);
  if (share < 0.25 || (e.type !== 'pool' && !name)) return;
  const b = basics(G, s, name, why);
  if (e.dly > 0 && !bb) b.add(Math.max(-40, -2.5 * e.dly), `${Math.round(e.dly) || 1} days off-hire`);
  if (e.clm) b.add(-8 * e.clm, 'speed and consumption claim');
  const q = b.q(); BR.mark(G, name, q, (bb ? 0.12 : 0.15) * share, (e.type === 'pool' ? 'Pool' : bb ? 'Bareboat charter' : 'Time charter') + (last ? ', final review' : ', review'), s, why);
  if (e.type === 'tc') complain(G, s, name, q, e.rate * 4, why);
  e.rev0 = G.day; e.dly = 0; e.clm = 0;
};
BR.ended = (G, s, e) => { if (e && ['tc', 'bb', 'pool'].includes(e.type) && !e.def) term(G, s, e, true); };
BR.lost = (G, s, days, why) => { // called for every delay
  if (why === 'weather') return; const f = s.voy && s.voy.fix, e = s.emp;
  if (f && !f.settled) f.dly = (f.dly || 0) + days; else if (e && ['tc', 'pool'].includes(e.type)) e.dly = (e.dly || 0) + days * (why === 'dock' ? 0.2 : 1);
};
const complain = (G, s, name, q, amt, why) => {
  if (q >= 45 || BR.isPool(name) || rr(G) > 0.7 || G.day - (G.br.cmp ?? -999) < 45) return; // at most one every six weeks
  G.br.cmp = G.day;
  const bad = why.filter(x => x[0] < 0).sort((a, b) => a[0] - b[0])[0];
  E.decide(G, s, 'complaint', { ch: name, amt: Math.round(amt / K) * K, why: bad ? bad[1] : 'poor service' });
};
BR.complaint = (G, s, p, opt) => {
  if (opt === 'pay') { E.book(G, 'claims', -p.amt); if (s) { s.pnl.cost += p.amt; E.sl(G, s, 'claims', -p.amt); } BR.shift(G, p.ch, 9, 'Compensation paid', s, 60); }
  else if (opt === 'meet') { E.book(G, 'mktg', -12 * K * E.idx(G)); BR.shift(G, p.ch, 5, 'Personal apology', s, 55); }
  else BR.shift(G, p.ch, -5, 'Complaint rejected', s);
};

// ---------- what it does for the company's ships ----------
// number of offers against an average owner
BR.vol = (G, cls) => clamp(1 + (BR.seg(G, SG.CLASS[cls].seg) - 55) / 110 + BR.MK.brok.vol[lvl(G, 'brok')], 0.65, 1.5);
const TIER = { AA: 1.4, A: 1, BBB: 0.3, BB: -0.4, B: -0.6 };
// how likely a charterer is to be the one that calls
BR.weight = (G, ch, period) => {
  const c = BR.cust(G, ch.name), v = c ? c.v : 50, b = BR.brand(G, BR.home(G, ch.name)), avg = BR.total(G);
  let w = v < 25 ? 0.05 : v < 50 ? 0.3 + 0.7 * (v - 25) / 25 : 1 + (v - 50) / 50 * 1.6 * Math.min(1, c ? c.n / 4 : 0);
  w *= clamp(b / Math.max(1, avg), 0.5, 2) * clamp(Math.pow(b / 55, (TIER[ch.rating] || 0) * (period ? 1.2 : 0.8)), 0.4, 2.2);
  if (G.br.leads.length && G.br.leads.some(l => l.ch === ch.name && l.till >= G.day)) w *= 4;
  for (const k of ['qual', 'bulk', 'green']) if (G.br.mem[k] && BR.MEM[k].kinds.includes(ch.kind) && mem(G, k)) w *= 1.2;
  return w;
};
// a preferred owner, or one who has just met the customer, gets some of its business without a broker or competitors
BR.direct = (G, o) => {
  if (o.coa || o.direct) return o; const br = BR.get(G), i = br.leads.findIndex(l => l.ch === o.ch && l.till >= G.day), c = BR.cust(G, o.ch);
  if (i < 0 && !(c && c.pref && rr(G) < 0.25)) return o;
  if (i >= 0) br.leads.splice(i, 1);
  o.direct = i >= 0 ? 'met' : 'pref'; o.comm = Math.max(0, o.comm - 0.0125); o.rv = []; o.lim *= 1.01; o.exp += 4; return o;
};
// a little more freight for owners a customer trusts and the market rates highly
BR.terms = (G, name) => 1 + clamp((BR.v(G, name) - 60) / 2500, -0.015, 0.012) + (BR.isPool(name) ? 0 : clamp((BR.brand(G, BR.home(G, name)) - 55) / 3500, -0.008, 0.009));
BR.patience = (G, name) => clamp(1.5 - BR.v(G, name) / 100, 0.6, 1.4); // on the chance that talks break down
BR.vet = (G, s, name, p) => { if (p >= 1) return p; const c = BR.cust(G, name), v = c ? c.v : 50, t = E.cls(s).seg !== 'dry' && E.cls(s).seg !== 'box'; return clamp(p * (v >= 70 && c.n >= 3 ? 0.75 : 1) * (t && mem(G, 'qual') ? 0.8 : 1) + (v < 35 ? 0.08 : 0), 0, 1); };
BR.pool = (G, cls) => 1 + clamp((BR.v(G, 'pool:' + cls) - 60) / 2500, -0.015, 0.012);

// ---------- charters renewed ----------
const renewal = (G, s, e) => {
  if (e.rn || (e.type !== 'tc' && e.type !== 'bb') || e.def || G.day < e.end - 40 || G.day >= e.end - 8 || (e.t && e.t.opt && !e.optDone)) return;
  e.rn = 1; const v = BR.v(G, e.ch), c = BR.cust(G, e.ch);
  if (!c || v < 55 || s.forSale || s.st === 'sold' || s.st === 'scrapping' || s.pendingDock || s.classSusp || SG.Rivals.gone(G, e.ch) || e.end - e.start < 80 || rr(G) > clamp((v - 40) / 45, 0, 0.85)) return;
  const y = SG.pick(G.br, [e.yrs, e.yrs, 1].map(q => [0.25, 0.5, 1, 2, 3, 5].reduce((a, b) => Math.abs(b - q) < Math.abs(a - q) ? b : a)));
  if (s.own === 'tcin' && s.hire.end < e.end + y * YR) return;
  const mkt = SG.CP.mkt(G, s.cls, e.type, y), rate = Math.round(mkt * clamp(0.99 + 0.012 * rrn(G) + (v - 70) / 2000, 0.96, 1.02) / 50) * 50;
  const p = { ch: e.ch, yrs: y, rate, mkt, end: e.end };
  if (s.auto) { if (y <= (s.autoMaxYrs || 1) && rate >= 0.97 * mkt) BR.renew(G, s, p, 'take'); return; }
  E.decide(G, s, 'renew', p);
};
BR.renew = (G, s, p, opt) => {
  const e = s && s.emp; if (!e || e.ch !== p.ch || e.end !== p.end) return;
  if (opt !== 'take') return E.news(G, `${s.name} will not be renewed`, `She comes back from ${p.ch} on ${SG.fmtDate(e.end)}.`, 'co', s.id);
  e.end = Math.round(e.end + p.yrs * YR); e.yrs += p.yrs; e.t = { h: 'fixed', rate: p.rate, hhw: false, esc: false, opt: null }; e.rate = p.rate; e.rn = 0; e.optDone = false; e.comm = Math.min(e.comm, e.type === 'bb' ? 0 : 0.0375);
  E.news(G, `${p.ch} keeps ${s.name}`, `Her charter is renewed for ${yt(p.yrs)} at ${usd(p.rate)}/day, agreed directly and without a day idle.`, 'co', s.id);
};

// ---------- offices, marketing, memberships ----------
BR.officeCost = (G, id, size) => BR.SIZE[size].cost * K * SG.HQ[id].cost * E.idx(G); // $ a year
BR.setUp = (G, id, size, from) => (BR.officeCost(G, id, size) - (from ? BR.officeCost(G, id, from) : 0)) * 0.35;
BR.openOffice = (G, id, size) => {
  const br = BR.get(G), o = br.off.find(x => x.id === id); if (id === G.co.hq) return 'Your headquarters is already there';
  const c = BR.setUp(G, id, size, o && o.size); if (o && o.size >= size) return 'You already have an office there';
  if (!E.ensureCash(G, c)) return `Setting up the office costs ${usd(c)}`;
  E.book(G, 'mktg', -c); if (o) o.size = size; else br.off.push({ id, size, from: G.day });
  E.news(G, o ? `${SG.HQ[id].name} office enlarged` : `Office in ${SG.HQ[id].name}`, o ? 'More people now look after customers in the region.' : `Your people start work there on ${SG.fmtDate(G.day + BR.OPEN)} and look after customers in ${BR.REG[BR.CITY[id]]}.`, 'co'); BR.touch(G); return null;
};
BR.closeOffice = (G, id) => { const br = BR.get(G), o = br.off.find(x => x.id === id); if (!o) return; E.book(G, 'mktg', -BR.officeCost(G, id, o.size) * 0.25); br.off = br.off.filter(x => x !== o); E.news(G, `Office in ${SG.HQ[id].name} closed`, 'Notice pay and the rest of the lease are settled.', 'co'); BR.touch(G); };
BR.memCost = (G, k) => { const m = BR.MEM[k], n = G.ships.filter(s => s.own !== 'tcin' && (!m.segs || m.segs.includes(SG.CLASS[s.cls].seg))).length; return (m.fee[0] + m.fee[1] * n) * K * E.idx(G); };
// ending or reducing something costs three months' notice, unless it only started today
const notice = (G, key, dc) => { const br = G.br, d = br.nt = br.nt || {}; if (dc >= 0) { d[key] = G.day; return 0; } if (d[key] === G.day) return 0; const c = -dc * 0.25; E.book(G, 'mktg', -c); return c; };
BR.join = (G, k, on) => { const br = BR.get(G); if (on) { const why = BR.MEM[k].need(G); if (why) return why; br.mem[k] = true; notice(G, 'm' + k, 1); } else if (br.mem[k]) { if (mem(G, k)) notice(G, 'm' + k, -BR.memCost(G, k)); delete br.mem[k]; } BR.touch(G); return null; };
BR.setMk = (G, k, v) => { const br = BR.get(G), o = BR.MK[k].opts, a = lvl(G, k), b = clamp(v, 0, o.length - 1); br.mk[k] = b; const c = notice(G, k, (o[b][1] - o[a][1]) * K * E.idx(G)); BR.touch(G); return c; };
// $ a year, by kind of spending
BR.budget = G => {
  const br = BR.get(G), i = E.idx(G), out = { off: br.off.reduce((a, o) => a + BR.officeCost(G, o.id, o.size), 0), mk: 0, mem: 0, conf: 0 };
  for (const k in BR.MK) out.mk += BR.MK[k].opts[lvl(G, k)][1] * K * i;
  for (const k in br.mem) if (mem(G, k)) out.mem += BR.memCost(G, k);
  for (const c of BR.CONF) out.conf += BR.confCost(G, c, br.conf[c.id] || 0) * (c.yr == null ? 1 : 0.5);
  out.total = out.off + out.mk + out.mem + out.conf; return out;
};

// ---------- conferences and visits ----------
BR.confCost = (G, c, l) => l ? BR.LVL[l].cost * K * c.big * E.idx(G) : 0;
BR.nextConf = (G, c) => { for (let y = SG.yearOf(G.day); ; y++) { if (c.yr != null && y % 2 !== c.yr) continue; const d = SG.dayOf(y, c.m, c.d); if (d > G.day) return d; } };
const mySegs = G => new Set(G.ships.concat(G.nbs).map(s => SG.CLASS[s.cls].seg));
const lead = (G, name) => { G.br.leads = G.br.leads.filter(l => l.till >= G.day && l.ch !== name); G.br.leads.push({ ch: name, till: G.day + 60 }); };
const confDay = (G, c, l) => {
  if (E.risk(G, 'covid')) return E.news(G, `${c.name} cancelled`, 'The organisers call it off because of the pandemic. You pay nothing.', 'co');
  const cost = BR.confCost(G, c, l); if (!E.ensureCash(G, cost)) return E.news(G, `${c.name} missed`, 'There was no money to attend.', 'bad');
  E.book(G, 'mktg', -cost);
  const br = G.br, L = BR.LVL[l], segs = mySegs(G), pool = [];
  for (const k in BR.REG) br.aw[k] = Math.min(97, br.aw[k] + L.aw * c.big * (k === c.reg ? 1 : 0.2) * clamp((100 - br.aw[k]) / 60, 0.15, 1));
  for (const sg of c.segs) if (!segs.size || segs.has(sg)) for (const x of SG.Rivals.clients(G, sg)) if (!pool.includes(x)) pool.push(x);
  const met = []; let n = Math.min(pool.length, L.meet + (mem(G, 'own') ? 1 : 0));
  while (n-- > 0) { const x = SG.wpick(br, pool, q => BR.home(G, q.name) === c.reg ? 3 : 1); pool.splice(pool.indexOf(x), 1); met.push(x.name); const q = cust(G, x.name), again = q.met && G.day - q.met < 180; q.met = G.day; BR.shift(G, x.name, again ? 2 : 5, 'Met at ' + c.name, null, 62); if (segs.size && q.v >= 40 && rr(G) < 0.5) lead(G, x.name); }
  BR.touch(G);
  E.news(G, `${c.name}, ${c.city}`, met.length ? `Your people met ${met.join(', ').replace(/, ([^,]*)$/, ' and $1')}.${br.leads.some(q => met.includes(q.ch)) ? ' Some of them will come to you directly with business.' : ''}` : 'Your people met no charterers for your kind of ships.', 'co');
};
BR.VISIT = 120; // days between visits to the same customer
BR.visitMax = G => 1 + Math.round(G.co.depts.chartering + BR.staff(G, 'chartering')); // visits in 30 days
BR.visitCost = (G, name) => { const reg = BR.home(G, name); return (hqReg(G) === reg || BR.offices(G, reg).length ? 6 : 18) * K * E.idx(G); };
BR.visitBlock = (G, name) => { const c = BR.cust(G, name), br = BR.get(G); if (c && c.vis && G.day - c.vis < BR.VISIT) return `Next visit possible from ${SG.fmtDate(c.vis + BR.VISIT)}`; if (br.vis.filter(d => G.day - d < 30).length >= BR.visitMax(G)) return `Your chartering people have made ${BR.visitMax(G)} visits in the last 30 days, as many as they can`; if (!G.ships.length && !G.nbs.length) return 'You have no ships to offer yet'; return null; };
BR.visit = (G, name) => {
  const why = BR.visitBlock(G, name); if (why) return { err: why };
  const cost = BR.visitCost(G, name); if (!E.ensureCash(G, cost)) return { err: 'Not enough cash' };
  E.book(G, 'mktg', -cost); const c = cust(G, name); c.vis = G.day; BR.get(G).vis = G.br.vis.filter(d => G.day - d < 30).concat([G.day]);
  if (c.v < 25) { BR.shift(G, name, 33 - c.v, 'Visit: a second chance', null); return { t: `${name} gives you a second chance`, x: 'It will offer you some business again. The next jobs decide.' }; }
  BR.shift(G, name, 4, 'Visit', null, 64);
  const can = SG.Rivals.client(G, name), sg = mySegs(G); if (can && can.segs.some(x => sg.has(x)) && rr(G) < clamp(0.3 + (c.v - 50) / 100, 0.15, 0.7)) { lead(G, name); return { t: `${name} has business for you`, x: 'Expect a direct offer in the coming weeks.' }; }
  return { t: `${name} visited`, x: 'A good talk, but nothing to fix right now.' };
};

// ---------- invitations to contracts of affreightment ----------
const invite = G => {
  const br = G.br; if (br.inv.length >= 3) return;
  for (const cls of new Set(G.ships.map(s => s.cls))) {
    const c = SG.CLASS[cls]; if (c.basis !== 'pt' && c.basis !== 'ws') continue;
    const all = SG.Rivals.clients(G, c.seg), pref = all.filter(x => (BR.cust(G, x.name) || {}).pref), sb = BR.seg(G, c.seg);
    const known = all.filter(x => BR.v(G, x.name) >= 50 && !pref.includes(x));
    const p1 = Math.min(0.25, 0.05 * pref.length), p2 = clamp((sb - 60) / 300, 0, 0.12), u = rr(G); if (u >= p1 + p2) continue;
    const from = u < p1 ? pref : known; if (!from.length) continue;
    const ch = SG.wpick(br, from, x => BR.weight(G, x, true)), q = E.coaQuote(G, cls, { ch, yrs: [1, 2, 3] }); if (!q || q.err) continue;
    q.rate *= 1.015; q.comm = Math.max(0, q.comm - 0.0125);
    br.inv.push({ q, exp: G.day + 15 }); E.alert(G, `${q.ch} invites you to sign a contract`, `${q.n} cargoes of ${q.cargo} over ${yt(q.yrs)} for your ${c.name} ships. Answer by ${SG.fmtDate(G.day + 15)} under Chartering, Contracts of affreightment.`, null, false); return;
  }
};
BR.takeInv = (G, id) => { const br = BR.get(G), i = br.inv.find(x => x.q.id === id); if (!i) return 'The invitation has expired'; const l = E.coaLoad(G, i.q.cls), py = i.q.n / i.q.yrs; if (!l.ships || l.has + py > Math.max(py, l.can)) return 'Your ships of this type cannot carry this contract as well'; br.inv = br.inv.filter(x => x !== i); E.acceptCoa(G, i.q); return null; };
BR.dropInv = (G, id) => { const br = BR.get(G); br.inv = br.inv.filter(x => x.q.id !== id); };

// ---------- time ----------
BR.day = G => {
  const br = BR.get(G), b = BR.budget(G); br.due = (br.due || 0) + (b.off + b.mk + b.mem) / YR; // paid at the end of the month
  for (const k in BR.REG) { const t = target(G, k); br.aw[k] += (t - br.aw[k]) * (t > br.aw[k] ? 0.0033 : 0.002); } // names are made slowly and forgotten more slowly
  for (const s of G.ships) {
    const e = s.emp; if (!e || !['tc', 'bb', 'pool'].includes(e.type) || e.def) continue;
    if (G.day - (e.rev0 ?? (e.rev0 = Math.max(e.start, G.day - 1))) >= (e.type === 'bb' ? 182 : 91)) term(G, s, e, false);
    renewal(G, s, e);
  }
  for (const c of BR.CONF) { const l = br.conf[c.id]; if (!l) continue; const t = SG.ymd(G.day); if (t.m === c.m && t.day === c.d && (c.yr == null || SG.yearOf(G.day) % 2 === c.yr)) confDay(G, c, l); }
  if (br.inv.length) br.inv = br.inv.filter(x => x.exp > G.day);
  if (br.leads.length) br.leads = br.leads.filter(l => l.till >= G.day);
};
BR.month = G => {
  const br = BR.get(G); if (br.due) E.book(G, 'mktg', -br.due); br.due = 0;
  for (const k in br.cust) { const c = br.cust[k]; c.a *= 0.965; if (G.day - c.l > 365) c.v += (50 - c.v) * 0.03; if (c.a < 0.05 && c.n === 0 && Math.abs(c.v - 50) < 2) delete br.cust[k]; }
  BR.touch(G); invite(G);
  br.hist.push([SG.monthIdx(G.day), Math.round(BR.sat(G) * 10) / 10, Math.round(BR.total(G) * 10) / 10]); if (br.hist.length > 360) br.hist.shift();
};
})();
