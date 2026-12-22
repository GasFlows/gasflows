// Interface for the repayment plan: Finance > Debt and financing.
(function () {
const SG = window.SG, E = SG.E, RP = SG.RP, U = SG.U, F = U.F, A = U.A, esc = SG.CH.esc;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const sum = (a, f) => a.reduce((x, i) => x + f(i), 0);
const LOAN = { int: 1, am: 1, ball: 1, bond: 1 };

// what can be done to raise cash, as buttons
const ways = g => {
  const free = g.ships.filter(s => s.own !== 'tcin' && !g.loans.some(l => l.ships.includes(s.id))).length;
  return `<div class="row wrap">${SG.Inv && SG.Inv.total(g) > 0 ? '<button class="ghost" data-a="go" data-t="finance" data-s="invest">Sell funds or shares</button>' : ''}<button class="ghost" data-a="go" data-t="snp" data-s="deals">Sell a ship</button>${free ? `<button class="ghost" data-a="rpgo" data-k="tsask">Borrow against ${free} unmortgaged ship${free === 1 ? '' : 's'}</button>` : ''}<button class="ghost" data-a="rpgo" data-k="equity">Raise equity</button></div>`;
};

U.repayPanel = g => {
  const o = RP.outlook(g, 366), it = o.items, out = d => sum(it.filter(i => i.d <= g.day + d && i.k !== 'sale'), i => i.v);
  if (!it.length) return '';
  // months: the rest of this one and the next eleven
  const t0 = SG.ymd(g.day), rows = [];
  for (let k = 0; k < 12; k++) {
    const y = t0.y + Math.floor((t0.m + k) / 12), m = (t0.m + k) % 12, end = SG.dayOf(y, m + 1, 1) - 1, start = k ? SG.dayOf(y, m, 1) : g.day;
    const mi = it.filter(i => i.d >= start && i.d <= end), c = keys => sum(mi.filter(i => keys.includes(i.k)), i => i.v);
    const cum = sum(it.filter(i => i.d <= end), i => i.v), left = o.a0 + o.per * (end - g.day) - cum;
    rows.push({ lab: MON[m] + ' ' + y, int: c(['int']), am: c(['am']), mat: c(['ball', 'bond']), oth: c(['pref', 'prefRed', 'pe', 'nb', 'nbLoan', 'snp', 'sale']), tot: sum(mi, i => i.v), left });
  }
  const cell = (l, v) => `<td data-l="${l}">${v ? F.m(v) : '–'}</td>`, s = o.short;
  let h = `<div class="panel${s && s.d - g.day <= 45 ? ' alarm' : ''}"><h3>Repayment plan</h3><div class="kpis"><div><span>Cash and funds</span><b class="${o.a0 < 0 ? 'neg' : ''}">${F.m(o.a0)}</b></div><div><span>Due in 30 days</span><b>${F.m(out(30))}</b></div><div><span>Due in 90 days</span><b>${F.m(out(90))}</b></div><div><span>Due in 12 months</span><b>${F.m(out(366))}</b></div></div>`;
  if (s) h += `<p><b class="neg">On ${F.date(s.d)} the company will be about ${F.m(s.v)} short</b> of the ${F.m(s.due)} due to ${esc([...new Set(s.items.filter(i => i.v > 0).map(i => i.who))].join(', '))}. Find the money before then, or ask the lender to defer a repayment below.</p>${ways(g)}`;
  h += `<p class="mute small">Cash at month end counts ${o.ocf > 0 ? `80% of the last three months' earnings after running costs (${F.m(o.ocf * 30.4)} a month)` : `the last three months' running costs (${F.m(-o.ocf * 30.4)} a month more than earnings)`}. Interest is at today's rates; newbuilding deliveries count the loan expected then.</p>
  <div class="tablewrap"><table class="stack"><thead><tr><th>Month</th><th>Interest</th><th>Repayments</th><th>Balloons and bonds</th><th>Other</th><th>Total</th><th>Cash at month end</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.tot ? "" : "rpz"}"><td data-l="Month"><b>${r.lab}</b></td>${cell('Interest', r.int)}${cell('Repayments', r.am)}${cell('Balloons and bonds', r.mat)}${cell('Other', r.oth)}${cell('Total', r.tot)}<td data-l="Cash at month end" class="${r.left < 0 ? 'neg' : ''}">${F.m(r.left)}</td></tr>`).join('')}</tbody></table></div>
  <details class="small"><summary>Every payment in the next 12 months (${it.length})</summary><div class="tablewrap"><table class="stack"><thead><tr><th>Date</th><th>To</th><th>What</th><th>Amount</th></tr></thead><tbody>${it.map(i => `<tr><td data-l="Date">${F.date(i.d)}</td><td data-l="To">${esc(i.who)}</td><td data-l="What">${RP.KIND[i.k]}</td><td data-l="Amount" class="${i.v < 0 ? 'pos' : ''}">${i.v < 0 ? '+' : ''}${F.m(Math.abs(i.v))}</td></tr>`).join('')}</tbody></table></div></details>`;
  // by loan
  const ls = g.loans.filter(l => l.bal > 1);
  if (ls.length) h += `<h3>By loan</h3><div class="tablewrap"><table class="stack"><thead><tr><th>Lender</th><th>Next payment</th><th>Repayment each quarter</th><th>At maturity</th><th></th></tr></thead><tbody>${ls.map(l => {
    const nx = it.filter(i => i.id === l.id && LOAN[i.k]), d0 = nx.length ? nx[0].d : null, next = d0 != null ? sum(nx.filter(i => i.d === d0), i => i.v) : 0;
    const bal = l.bal - sum(it.filter(i => i.id === l.id && i.k === 'am'), i => i.v), ball = l.end <= g.day + 366 ? sum(it.filter(i => i.id === l.id && (i.k === 'ball' || i.k === 'bond')), i => i.v) : bal - (l.amortQ || 0) * Math.max(0, Math.floor((l.end - g.day - 366) / 91));
    const no = RP.deferCheck(g, l);
    return `<tr><td data-l="Lender"><b>${esc(l.lender)}</b>${l.late ? '<br><span class="neg small">In arrears: 2 points default interest</span>' : ''}</td><td data-l="Next payment">${d0 != null ? `${F.m(next)}<br><span class="mute small">${F.date(d0)}${l.skipQ === l.nextQ ? ', repayment deferred' : ''}</span>` : '–'}</td><td data-l="Repayment each quarter">${l.amortQ ? F.m(Math.min(l.bal, l.amortQ)) : 'None'}</td><td data-l="At maturity">${F.m(Math.max(0, ball))}<br><span class="mute small">${F.date(l.end)}</span></td><td>${no ? '' : `<button class="ghost" data-a="rpdefer" data-id="${l.id}">Ask to defer ${F.m(RP.deferAmt(l))}</button>`}</td></tr>`;
  }).join('')}</tbody></table></div><p class="mute small">A lender may let the next repayment wait until maturity, once a year, for a fee of 0.5% of it. It decides on your credit profile and the value of its security. The interest is still due.</p>`;
  return h + '</div>';
};
A.rpdefer = d => {
  const r = RP.defer(U.G(), +d.id);
  if (r.err) return U.toast('Not possible', r.err);
  U.toast(r.ok ? 'Repayment deferred' : 'Deferral refused', r.text); U.render(true);
};
A.rpgo = d => { U.sub.finance = 'debt'; U.go('finance'); setTimeout(() => { const el = d.k === 'tsask' ? document.querySelector('[data-a=tsask]') : [...document.querySelectorAll('.panel h3')].find(h => h.textContent === 'Capital markets'); if (el) el.scrollIntoView({ block: 'center' }); }, 30); };
})();
