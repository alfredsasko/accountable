/*
  Shared sample data and chart helpers for the three Accountable mockups.
  "Today" is 2026-11-19 and the dashboard period is quarter to date (Q4 2026).
  Every figure on the mockups is worked out from the deals below, so the
  dashboard and the pipeline always agree.
*/
window.M = (function () {
  const TODAY = '2026-11-19';
  const DAY = 86400000;

  const STAGES = [
    { key: 'new', name: 'New', prob: 10, fill: '#06D6A0', pill: '#06D6A0', pillInk: '#073B4C' },
    { key: 'qualified', name: 'Qualified', prob: 25, fill: '#FFC145', pill: '#FFC145', pillInk: '#073B4C' },
    { key: 'proposal', name: 'Proposal', prob: 50, fill: '#F78C6B', pill: '#F78C6B', pillInk: '#073B4C' },
    { key: 'negotiation', name: 'Negotiation', prob: 75, fill: '#118AB2', pill: '#0B6E8F', pillInk: '#FFFFFF' },
    { key: 'won', name: 'Won', prob: 100, fill: '#073B4C', pill: '#073B4C', pillInk: '#FFFFFF' },
    { key: 'lost', name: 'Lost', prob: 0, fill: '#CDD8DB', pill: '#CDD8DB', pillInk: '#073B4C' },
  ];
  const OPEN = ['new', 'qualified', 'proposal', 'negotiation'];

  // name, organization, main contact, stage, value, close date, probability set by hand
  const ROWS = [
    ['Fleet telematics pilot', 'Halden Freight', 'Mara Okafor', 'new', 38000, '2027-02-12'],
    ['Patient portal upgrade', 'Ostara Health', 'Dev Raman', 'new', 52500, '2027-03-01'],
    ['Clinic booking', 'Ashby Clinics', 'Hannah Cole', 'new', 21000, '2026-11-12'],
    ['Warehouse scanners', 'Tamsin Logistics', 'Lena Fischer', 'new', 24000, '2027-01-20'],
    ['Campus Wi-Fi refresh', 'Westmere Schools', 'Priya Nair', 'new', 61000, '2027-03-15'],
    ['Brewery ERP scoping', 'Saltmarsh Brewing', 'Owen Price', 'new', 18500, '2027-02-26'],
    ['Loyalty app', 'Fenwick Retail', 'Tomás Ruiz', 'new', 29500, '2027-01-30'],
    ['Grid analytics trial', 'Caldera Energy', 'Sam Whitlow', 'new', 44000, '2027-02-05'],
    ['Print workflow', 'Quillfield Press', 'Iris Bell', 'new', 12500, '2027-01-08'],
    ['Trail map licensing', 'Driftwood Outdoor', 'Jonah Reyes', 'new', 9000, '2027-01-15'],
    ['Branch kiosks', 'Elmstead Bank', 'Ruth Adeyemi', 'new', 47000, '2027-03-20'],
    ['Steel yard sensors', 'Ulverston Steel', 'Karl Brandt', 'new', 33500, '2027-02-18'],
    ['Menu analytics', 'Larkspur Foods', 'Chloe Martin', 'new', 14000, '2027-01-22'],
    ['Tenant portal', 'Vantage Lofts', 'Ben Hollis', 'new', 27500, '2027-02-09'],

    ['Hotel booking engine', 'Pinecrest Hotels', 'Sofia Lund', 'qualified', 39500, '2026-12-18'],
    ['Tooling maintenance app', 'Meridian Tooling', 'Grace Holt', 'qualified', 22000, '2026-11-06'],
    ['Lab data platform', 'Redfern Labs', 'Aiden Shaw', 'qualified', 58000, '2027-01-28'],
    ['Route planning suite', 'Tamsin Logistics', 'Lena Fischer', 'qualified', 46000, '2027-01-14'],
    ['Store traffic sensors', 'Fenwick Retail', 'Tomás Ruiz', 'qualified', 26000, '2027-02-02', 35],
    ['Payroll integration', 'Yarrow Software', 'Felix Moreau', 'qualified', 31000, '2027-01-09'],
    ['Donor CRM', 'Westmere Schools', 'Priya Nair', 'qualified', 17500, '2026-12-30'],
    ['Field service app', 'Caldera Energy', 'Nadia Park', 'qualified', 49000, '2027-01-21'],
    ['Recipe costing', 'Larkspur Foods', 'Chloe Martin', 'qualified', 15500, '2026-12-11'],
    ['Dental imaging storage', 'Brightwater Dental', 'Eli Varga', 'qualified', 28000, '2027-01-05'],
    ['Analytics seats', 'Corvo Analytics', 'Maya Lindqvist', 'qualified', 19500, '2026-12-22'],

    ['Kiln monitoring', 'Ulverston Steel', 'Karl Brandt', 'proposal', 41000, '2026-11-14'],
    ['Guest Wi-Fi rollout', 'Pinecrest Hotels', 'Sofia Lund', 'proposal', 33000, '2026-12-04'],
    ['Fleet maintenance contract', 'Halden Freight', 'Mara Okafor', 'proposal', 64000, '2026-12-12'],
    ['Compliance reporting', 'Elmstead Bank', 'Ruth Adeyemi', 'proposal', 72500, '2027-01-16'],
    ['E-commerce replatform', 'Driftwood Outdoor', 'Jonah Reyes', 'proposal', 36500, '2026-12-19', 40],
    ['Scheduling suite', 'Ashby Clinics', 'Hannah Cole', 'proposal', 27000, '2026-12-08'],
    ['Data warehouse', 'Corvo Analytics', 'Maya Lindqvist', 'proposal', 54000, '2027-01-12'],
    ['Taproom POS', 'Saltmarsh Brewing', 'Owen Price', 'proposal', 11500, '2026-11-27'],

    ['Cold-chain tracking', 'Larkspur Foods', 'Chloe Martin', 'negotiation', 38000, '2026-11-17'],
    ['Annual support renewal', 'Yarrow Software', 'Felix Moreau', 'negotiation', 21000, '2026-11-25', 90],
    ['Network refresh', 'Westmere Schools', 'Priya Nair', 'negotiation', 58000, '2026-11-30'],
    ['Telehealth licences', 'Ostara Health', 'Dev Raman', 'negotiation', 46500, '2026-12-05'],
    ['Press automation', 'Quillfield Press', 'Iris Bell', 'negotiation', 26500, '2026-12-14'],
    ['Lease management', 'Vantage Lofts', 'Ben Hollis', 'negotiation', 33000, '2026-12-21'],

    ['Dental CRM', 'Brightwater Dental', 'Eli Varga', 'won', 19000, '2026-11-18'],
    ['Gate access system', 'Ulverston Steel', 'Karl Brandt', 'won', 22500, '2026-11-13'],
    ['Reporting suite', 'Corvo Analytics', 'Maya Lindqvist', 'won', 28000, '2026-11-10'],
    ['Card terminal upgrade', 'Elmstead Bank', 'Ruth Adeyemi', 'won', 37000, '2026-11-06'],
    ['Brewery sensors', 'Saltmarsh Brewing', 'Owen Price', 'won', 9500, '2026-11-03'],
    ['Inventory sync', 'Fenwick Retail', 'Tomás Ruiz', 'won', 13500, '2026-10-23'],
    ['Smart meters phase 1', 'Caldera Energy', 'Nadia Park', 'won', 61000, '2026-10-20'],
    ['Front desk kiosks', 'Pinecrest Hotels', 'Sofia Lund', 'won', 18500, '2026-10-15'],
    ['Lab LIMS licences', 'Redfern Labs', 'Aiden Shaw', 'won', 42000, '2026-10-09'],
    ['Clinic tablets', 'Ashby Clinics', 'Hannah Cole', 'won', 16000, '2026-10-06'],
    ['Dispatch software', 'Halden Freight', 'Mara Okafor', 'won', 24500, '2026-10-02'],

    ['Pricing tool', 'Larkspur Foods', 'Chloe Martin', 'lost', 11000, '2026-11-11'],
    ['Yard cameras', 'Tamsin Logistics', 'Lena Fischer', 'lost', 19000, '2026-11-05'],
    ['Event booking', 'Pinecrest Hotels', 'Sofia Lund', 'lost', 8500, '2026-10-29'],
    ['Billing migration', 'Ostara Health', 'Dev Raman', 'lost', 52000, '2026-10-21'],
    ['Signage network', 'Fenwick Retail', 'Tomás Ruiz', 'lost', 14000, '2026-10-07'],
  ];

  const stage = (key) => STAGES.find((s) => s.key === key);
  const DEALS = ROWS.map((r, i) => ({
    id: i + 1, name: r[0], org: r[1], contact: r[2], stage: r[3], value: r[4], close: r[5],
    prob: r[6] != null ? r[6] : stage(r[3]).prob, hand: r[6] != null,
  }));

  const sum = (list, f) => list.reduce((a, d) => a + f(d), 0);
  const days = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / DAY);
  const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);
  const isOpen = (d) => OPEN.includes(d.stage);
  const lateDays = (d) => (isOpen(d) && d.close && d.close < TODAY ? days(TODAY, d.close) : 0);
  const expected = (d) => (d.value * d.prob) / 100;
  const totals = (list) => ({ count: list.length, value: sum(list, (d) => d.value), expected: Math.round(sum(list, expected)) });
  const inStage = (key) => DEALS.filter((d) => d.stage === key);

  const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const moneyShort = (n) => (n >= 1e6 ? '$' + +(n / 1e6).toFixed(1) + 'M' : n >= 1000 ? '$' + Math.round(n / 1000) + 'k' : '$' + n);

  // Quarter to date: weeks run Monday to Sunday, cut at the quarter's edges.
  const PERIOD = { name: 'Quarter to date', start: '2026-10-01', end: '2026-12-31' };
  const won = DEALS.filter((d) => d.stage === 'won' && d.close >= PERIOD.start && d.close <= TODAY);
  const lost = DEALS.filter((d) => d.stage === 'lost' && d.close >= PERIOD.start && d.close <= TODAY);
  const WEEKS = [];
  for (let s = PERIOD.start; s <= PERIOD.end; ) {
    const monday0 = (new Date(Date.parse(s)).getUTCDay() + 6) % 7;
    const next = addDays(s, 7 - monday0);
    const end = addDays(next, -1) > PERIOD.end ? PERIOD.end : addDays(next, -1);
    const ws = won.filter((d) => d.close >= s && d.close <= end);
    WEEKS.push({ start: s, end, label: s.slice(5), future: s > TODAY, count: ws.length, value: sum(ws, (d) => d.value) });
    s = next;
  }
  let run = 0;
  WEEKS.forEach((w) => { run += w.value; w.running = w.future ? null : run; });

  const openDeals = DEALS.filter(isOpen);
  const FIG = {
    revenueWon: sum(won, (d) => d.value),
    dealsWon: won.length,
    dealsLost: lost.length,
    winRate: Math.round((100 * won.length) / (won.length + lost.length)),
    open: totals(openDeals),
    late: openDeals.filter((d) => lateDays(d) > 0).length,
  };

  const FOLLOWUPS = [
    { text: 'Send the revised quote', on: 'Kiln monitoring', kind: 'deal', due: '2026-11-13', type: 'email' },
    { text: 'Call about the booking timeline', on: 'Hannah Cole', kind: 'contact', due: '2026-11-16', type: 'call' },
    { text: 'Chase the signed order form', on: 'Cold-chain tracking', kind: 'deal', due: '2026-11-18', type: 'email' },
    { text: 'Confirm the start date', on: 'Network refresh', kind: 'deal', due: '2026-11-19', type: 'call' },
    { text: 'Demo the platform to the lab team', on: 'Lab data platform', kind: 'deal', due: '2026-11-20', type: 'call' },
    { text: 'Email taproom pricing', on: 'Owen Price', kind: 'contact', due: '2026-11-20', type: 'email' },
    { text: 'Send the renewal paperwork', on: 'Annual support renewal', kind: 'deal', due: '2026-11-21', type: 'email' },
    { text: 'Check in after the board meeting', on: 'Ruth Adeyemi', kind: 'contact', due: '2026-11-22', type: 'note' },
  ].map((f) => ({ ...f, overdue: f.due < TODAY ? days(TODAY, f.due) : 0, today: f.due === TODAY }));

  const ACTIVITY = [
    { when: '2026-11-19 11:42', type: 'call', text: 'Talked through rollout dates. They want to start on 2026-12-01.', on: 'Network refresh' },
    { when: '2026-11-19 09:15', type: 'stage', text: 'Moved from Proposal to Negotiation', on: 'Press automation' },
    { when: '2026-11-18 16:30', type: 'stage', text: 'Moved from Negotiation to Won', on: 'Dental CRM' },
    { when: '2026-11-18 14:05', type: 'email', text: 'Sent the licence breakdown and the support terms.', on: 'Telehealth licences' },
    { when: '2026-11-18 10:20', type: 'note', text: 'Budget approved for Q1. Decision after the board meeting.', on: 'Ruth Adeyemi' },
    { when: '2026-11-17 15:50', type: 'stage', text: 'Moved from Qualified to Proposal', on: 'Taproom POS' },
    { when: '2026-11-17 11:10', type: 'call', text: 'Intro call. Interested in route planning for 40 vans.', on: 'Lena Fischer' },
    { when: '2026-11-16 09:30', type: 'email', text: 'Shared a case study and the pricing sheet.', on: 'Data warehouse' },
  ];

  /* ---------- icons (lucide outlines) ---------- */
  const ICON = {
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    pipeline: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>',
    deals: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    contacts: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    organizations: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    email: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>',
    stage: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    collapse: '<path d="m15 18-6-6 6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  };
  const icon = (name, size = 18, stroke = 2) =>
    `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;

  /* ---------- tooltip ---------- */
  const tip = {
    el: null,
    show(e, html) {
      if (!this.el) { this.el = document.createElement('div'); this.el.className = 'mock-tip'; document.body.appendChild(this.el); }
      this.el.innerHTML = html;
      this.el.style.display = 'block';
      this.el.style.left = e.clientX + 14 + 'px';
      this.el.style.top = e.clientY + 14 + 'px';
    },
    hide() { if (this.el) this.el.style.display = 'none'; },
  };

  /* ---------- charts ---------- */
  function niceScale(max, ticks, int) {
    if (!max) return { max: ticks, step: 1 };
    const raw = max / ticks;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / p;
    let step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    if (int) step = Math.max(1, Math.round(step));
    return { max: Math.ceil(max / step) * step, step };
  }

  function frame(el, o, n, sc) {
    const W = el.clientWidth, H = o.height;
    const P = Object.assign({ l: 56, r: 16, t: 24, b: 28 }, o.pad || {});
    const band = (W - P.l - P.r) / n;
    const X = (i) => P.l + band * (i + 0.5);
    const Y = (v) => P.t + (H - P.t - P.b) * (1 - v / sc.max);
    let g = '';
    for (let v = 0; v <= sc.max + 1e-9; v += sc.step) {
      g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${o.grid}" stroke-width="1"/>`;
      g += `<text x="${P.l - 10}" y="${Y(v) + 4}" text-anchor="end" class="tick">${o.yFormat(v)}</text>`;
    }
    return { W, H, P, band, X, Y, g };
  }

  function hover(el, f, n, onIndex, crosshair) {
    const svg = el.querySelector('svg');
    const hit = svg.querySelector('.hit');
    const xh = svg.querySelector('.xhair');
    hit.addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect();
      const i = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left - f.P.l) / f.band)));
      if (xh && crosshair) { xh.setAttribute('x1', f.X(i)); xh.setAttribute('x2', f.X(i)); xh.setAttribute('visibility', 'visible'); }
      tip.show(e, onIndex(i));
    });
    hit.addEventListener('mouseleave', () => { if (xh) xh.setAttribute('visibility', 'hidden'); tip.hide(); });
  }

  // Running total of revenue won, one point per week. Stops at today.
  function lineChart(el, o) {
    const pts = WEEKS;
    const n = pts.length;
    const sc = niceScale(Math.max(...pts.map((p) => p.running || 0)), o.ticks || 3);
    const f = frame(el, Object.assign({ yFormat: moneyShort }, o), n, sc);
    let g = f.g;
    pts.forEach((p, i) => { if (i % (o.every || 2) === 0) g += `<text x="${f.X(i)}" y="${f.H - 8}" text-anchor="middle" class="tick">${p.label}</text>`; });
    const idx = pts.map((p, i) => (p.running == null ? -1 : i)).filter((i) => i >= 0);
    const last = idx[idx.length - 1];
    const line = idx.map((i, k) => `${k ? 'L' : 'M'}${f.X(i)},${f.Y(pts[i].running)}`).join('');
    g += `<path d="${line}L${f.X(last)},${f.Y(0)}L${f.X(idx[0])},${f.Y(0)}Z" fill="${o.color}" fill-opacity="${o.fillOpacity == null ? 0.12 : o.fillOpacity}"/>`;
    g += `<path d="${line}" fill="none" stroke="${o.stroke || o.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    g += `<line class="xhair" x1="0" x2="0" y1="${f.P.t}" y2="${f.H - f.P.b}" stroke="${o.crosshair || o.grid}" stroke-width="1" visibility="hidden"/>`;
    g += `<circle cx="${f.X(last)}" cy="${f.Y(pts[last].running)}" r="5" fill="${o.stroke || o.color}" stroke="${o.surface}" stroke-width="2"/>`;
    g += `<text x="${f.X(last)}" y="${f.Y(pts[last].running) - 14}" text-anchor="middle" class="endlabel">${money(pts[last].running)}</text>`;
    g += `<rect class="hit" x="${f.P.l}" y="${f.P.t}" width="${f.W - f.P.l - f.P.r}" height="${f.H - f.P.t - f.P.b}" fill="transparent"/>`;
    el.innerHTML = `<svg width="${f.W}" height="${f.H}" role="img" aria-label="Revenue won, running total by week">${g}</svg>`;
    hover(el, f, n, (i) => {
      const w = pts[i];
      if (w.future) return `<b>Week of ${w.start}</b><br>Still to come`;
      return `<b>${w.start} to ${w.end > TODAY ? TODAY : w.end}</b><br>Won this week <span class="num">${money(w.value)}</span><br>Running total <span class="num">${money(w.running)}</span>`;
    }, true);
  }

  // Deals won each week, as columns.
  function barChart(el, o) {
    const pts = WEEKS;
    const n = pts.length;
    const sc = niceScale(Math.max(...pts.map((p) => p.count)), o.ticks || 3, true);
    const f = frame(el, Object.assign({ yFormat: (v) => v }, o), n, sc);
    let g = f.g;
    const bw = Math.min(o.barWidth || 24, f.band * 0.6);
    const r = 4;
    pts.forEach((p, i) => {
      if (i % (o.every || 2) === 0) g += `<text x="${f.X(i)}" y="${f.H - 8}" text-anchor="middle" class="tick">${p.label}</text>`;
      if (!p.count) return;
      const x = f.X(i) - bw / 2, y = f.Y(p.count), b = f.Y(0);
      g += `<path d="M${x},${b}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${b}Z" fill="${o.color}"/>`;
    });
    g += `<rect class="hit" x="${f.P.l}" y="${f.P.t}" width="${f.W - f.P.l - f.P.r}" height="${f.H - f.P.t - f.P.b}" fill="transparent"/>`;
    el.innerHTML = `<svg width="${f.W}" height="${f.H}" role="img" aria-label="Deals won each week">${g}</svg>`;
    hover(el, f, n, (i) => {
      const w = pts[i];
      if (w.future) return `<b>Week of ${w.start}</b><br>Still to come`;
      return `<b>${w.start} to ${w.end > TODAY ? TODAY : w.end}</b><br>Deals won <span class="num">${w.count}</span><br>Revenue <span class="num">${money(w.value)}</span>`;
    });
  }

  // Small running-total line with no axes, for a stat tile.
  function sparkline(el, o) {
    const W = el.clientWidth, H = o.height || 36;
    const vals = WEEKS.filter((w) => !w.future).map((w) => w.running);
    const n = WEEKS.length, max = Math.max(...vals);
    const X = (i) => 2 + ((W - 8) * i) / (n - 1);
    const Y = (v) => H - 3 - ((H - 8) * v) / max;
    const line = vals.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join('');
    const last = vals.length - 1;
    el.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true">
      <path d="${line}L${X(last)},${H}L${X(0)},${H}Z" fill="${o.color}" fill-opacity="0.12"/>
      <path d="${line}" fill="none" stroke="${o.stroke || o.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${X(last)}" cy="${Y(vals[last])}" r="4" fill="${o.stroke || o.color}" stroke="${o.surface}" stroke-width="2"/></svg>`;
  }

  return {
    TODAY, STAGES, OPEN, DEALS, WEEKS, FIG, FOLLOWUPS, ACTIVITY, PERIOD,
    stage, inStage, totals, lateDays, money, moneyShort, icon, tip,
    lineChart, barChart, sparkline,
  };
})();
