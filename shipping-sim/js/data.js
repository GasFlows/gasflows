// Static game data: market history, vessel classes, geography, counterparties and option sets.
// Market history: approximate annual averages 2000-2025 reconstructed from public market reviews
// (Clarksons/Baltic/broker annual reports as summarised in the trade press). Levels are indicative,
// not exact index values. Rates in $000/day, prices in $m, bunkers in $/t, scrap in $/LDT.
window.SG = window.SG || {};
SG.Y0 = 2000; SG.Y1 = 2025; // history covers Jan 2000 - Dec 2025

SG.SEGMENTS = {
  dry:     { name: 'Dry bulk',          short: 'Dry',       color: '#b86b2e', g: 0.025, beta: 1.1 },
  crude:   { name: 'Crude tankers',     short: 'Crude',     color: '#4a5560', g: 0.012, beta: 0.7 },
  product: { name: 'Product tankers',   short: 'Products',  color: '#2f7fd1', g: 0.022, beta: 0.8 },
  chem:    { name: 'Chemical tankers',  short: 'Chemicals', color: '#8e4fb3', g: 0.030, beta: 0.8 },
  lpg:     { name: 'LPG carriers',      short: 'LPG',       color: '#e0861a', g: 0.040, beta: 0.6 },
  lng:     { name: 'LNG carriers',      short: 'LNG',       color: '#10a39a', g: 0.050, beta: 0.5 },
  box:     { name: 'Containerships',    short: 'Container', color: '#d43d3d', g: 0.035, beta: 1.2 },
};

// basis: ws = Worldscale voyage charter, pt = $/tonne voyage charter, trip = trip time charter ($/day), tc = time charter only
// opex: [crew, repairs and spares, stores and lubricants] of a new ship, $ a day in 2020 money; insurance, flag and management fee come on top (SG.runDay)
// panama: 'old' fits Panamax locks; 'neo' only after the June 2016 expansion; 'no' never.
SG.CLASSES = [
  { id: 'CAPE',  seg: 'dry', name: 'Capesize',       size: '180k dwt', dwt: 180000, cap: 170000, unit: 't',   ldt: 22500, speed: 13,   cons: 50,  opex: [3000, 750, 730],  gt: 93000,  port: 110000, panama: 'no',  suez: false, basis: 'pt',  dd: 1.4, life: 25, ffa: 'C5TC',
    spot: [14,10,9.5,35,70,60,55,120,115,45,33,15,7.5,14,13,7.5,7,15,16.5,18,13,33,16,16,22.5,21],
    tc1:  [15,12,10.5,30,65,55,55,110,120,40,36,16,9,15,14.5,8,7.5,14,17,17.5,14,33,17.5,16,23,20],
    nb:   [38,35,36,42,60,59,63,88,97,59,57,53,48,49,56,46,42,44,49,51,47,59,63,64,74,74] },
  { id: 'KMAX',  seg: 'dry', name: 'Kamsarmax',      size: '82k dwt',  dwt: 82000,  cap: 75000,  unit: 't',   ldt: 12800, speed: 13.5, cons: 31,  opex: [2960, 480, 680],  gt: 44000,  port: 65000,  panama: 'old', suez: true,  basis: 'pt',  dd: 1.0, life: 25, ffa: 'P5TC',
    spot: [9,8,7.5,18,35,25,24,52,50,18,23,14,8,9,7.5,6,6,10.5,12,11.5,10,26,21,13,14,13],
    tc1:  [10,9,8,18,33,27,25,50,50,17,25,14.5,9,10,10.5,7,6.5,10.5,12.5,12,10.5,25,20,14.5,15,13.5],
    nb:   [21,20,20,25,35,34,36,50,54,35,34,31,27,27,30,26,24,26,29,29,27,33,36,35,37,36] },
  { id: 'UMAX',  seg: 'dry', name: 'Ultramax',       size: '61k dwt',  dwt: 61000,  cap: 57000,  unit: 't',   ldt: 10800, speed: 13.5, cons: 28,  opex: [2790, 470, 640],  gt: 35000,  port: 55000,  panama: 'old', suez: true,  basis: 'pt',  dd: 0.9, life: 25, ffa: 'S10TC',
    spot: [8.5,7.5,7,16,28,22,22,45,43,15,22,14,9.5,10,10,7.5,6.5,9.5,11,9.5,8.5,26,21,11,14,12.5],
    tc1:  [9.5,8,7.5,15.5,28,22,22,45,45,15,22,14,9.5,10,10,7,6.5,10,12,11,9.5,25,20,13,14,13],
    nb:   [19,18,18,22,30,30,32,44,46,30,31,28,25,25,28,24,22,24,27,27,25,31,34,34,35,34] },
  { id: 'HANDY', seg: 'dry', name: 'Handysize',      size: '38k dwt',  dwt: 38000,  cap: 35000,  unit: 't',   ldt: 8800,  speed: 13.5, cons: 22,  opex: [2610, 380, 570],  gt: 23000,  port: 42000,  panama: 'old', suez: true,  basis: 'pt',  dd: 0.8, life: 25, ffa: 'HS7TC',
    spot: [6.5,6,5.5,10,18,15,15,27,27,10,14,11,7.5,8,8,5.5,5.5,7.5,9,8,8,23,19,10.5,12,11],
    tc1:  [7,6.5,6,10,18,16,15.5,28,28,10.5,14.5,11,8,8,8.5,6,5.5,8,9.5,8.5,8,22,18.5,11,11.5,11],
    nb:   [15,14.5,14.5,18,23,23,25,33,36,25,25,24,21,21,23,21,20,21,24,24,24,28,30,30,31,30] },
  { id: 'VLCC',  seg: 'crude', name: 'VLCC',         size: '300k dwt', dwt: 300000, cap: 270000, unit: 't',   ldt: 43000, speed: 13,   cons: 68,  opex: [4310, 1080, 1140], gt: 160000, port: 190000, panama: 'no',  suez: false, basis: 'ws',  dd: 1.8, life: 25, ffa: 'TD3C',
    spot: [42,35,20,55,90,60,55,45,95,25,38,15,20,16,28,65,41,18,17,40,52,3,30,39,38,55],
    tc1:  [35,38,27,35,55,58,55,52,72,40,37,26,22,20,26,47,40,26,25,37,48,23,30,48,48,55],
    nb:   [75,73,64,67,92,121,128,140,150,112,102,101,96,90,97,95,87,81,90,93,88,105,118,126,129,126] },
  { id: 'SUEZ',  seg: 'crude', name: 'Suezmax',      size: '158k dwt', dwt: 158000, cap: 135000, unit: 't',   ldt: 24500, speed: 13.5, cons: 52,  opex: [3970, 810, 850],  gt: 81000,  port: 130000, panama: 'no',  suez: true,  basis: 'ws',  dd: 1.4, life: 25, ffa: 'TD20',
    spot: [38,30,17,42,60,50,45,42,75,22,30,14,15,13,25,47,25,15,15,31,30,6,50,55,40,45],
    tc1:  [25,27,20,27,40,43,45,40,52,30,27,20,18,16,20,35,29,18,18,28,30,17,30,45,40,40],
    nb:   [51,50,44,46,60,71,75,85,90,70,64,63,60,58,64,66,57,54,60,61,57,70,78,84,86,83] },
  { id: 'AFRA',  seg: 'crude', name: 'Aframax',      size: '115k dwt', dwt: 115000, cap: 100000, unit: 't',   ldt: 18500, speed: 13.5, cons: 44,  opex: [3820, 600, 750],  gt: 63000,  port: 100000, panama: 'neo', suez: true,  basis: 'ws',  dd: 1.2, life: 25, ffa: 'TD25',
    spot: [30,27,14,30,45,40,33,30,45,15,18,12,12,12,22,37,20,13,14,22,18,6,50,52,42,38],
    tc1:  [20,22,16,21,30,33,35,33,37,23,18,15,14,13,16,28,21,15,15,21,22,14,28,45,40,35],
    nb:   [39,36,33,36,47,57,63,66,71,54,52,51,49,48,53,53,46,44,48,50,48,56,63,68,72,70] },
  { id: 'LR2',   seg: 'product', name: 'LR2 product', size: '115k dwt', dwt: 115000, cap: 90000,  unit: 't',   ldt: 19000, speed: 13.5, cons: 44,  opex: [3880, 680, 780],  gt: 63000,  port: 100000, panama: 'neo', suez: true,  basis: 'ws',  dd: 1.2, life: 25, ffa: 'TC1',
    spot: [30,32,15,28,40,42,38,32,45,14,16,13,14,13,18,38,20,12,13,22,25,7,45,55,45,35],
    tc1:  [21,24,17,21,30,33,35,33,37,22,17,15,14,14,17,28,21,15,15,21,23,15,30,48,42,35],
    nb:   [41,38,35,38,49,60,66,69,74,57,55,54,51,50,56,56,48,46,50,53,50,59,66,71,76,74] },
  { id: 'LR1',   seg: 'product', name: 'LR1 product', size: '75k dwt',  dwt: 75000,  cap: 60000,  unit: 't',   ldt: 14000, speed: 13.5, cons: 35,  opex: [3680, 630, 580],  gt: 42000,  port: 80000,  panama: 'old', suez: true,  basis: 'ws',  dd: 1.0, life: 25, ffa: 'TC5',
    spot: [25,26,13,22,32,34,30,27,35,12,14,12,13,13,15,30,16,11,11,18,22,7,42,45,38,30],
    tc1:  [17,20,14,17,24,27,28,27,30,18,14,13,13,13.5,15,22,17,13,13,17,19,13,25,38,33,28],
    nb:   [33,32,30,32,40,46,50,55,58,45,44,43,42,41,46,45,41,40,44,46,45,50,54,58,60,58] },
  { id: 'MR',    seg: 'product', name: 'MR product',  size: '50k dwt',  dwt: 50000,  cap: 37000,  unit: 't',   ldt: 10500, speed: 13.5, cons: 26,  opex: [3570, 570, 540],  gt: 29000,  port: 60000,  panama: 'old', suez: true,  basis: 'ws',  dd: 0.9, life: 25, ffa: 'TC2',
    spot: [17,20,11,17,23,25,24,22,23,10,11,11,12,13,13,22,13,11,11,14,15,8,35,30,27,22],
    tc1:  [14,17,12,14,19,22,22,21,21,14,12,13,13.5,14.5,15,18,15,13,13.5,15,15,12.5,22,28,25,21],
    nb:   [27,26,26,28,34,40,45,47,50,37,36,36,34,35,37,36,33,33,36,36,35,39,43,47,49,48] },
  { id: 'CH38',  seg: 'chem', name: 'Chemical 38k',  size: '38k dwt stainless', dwt: 38000, cap: 30000, unit: 't', ldt: 9800, speed: 14, cons: 25, opex: [3840, 760, 620], gt: 25000, port: 55000, panama: 'old', suez: true, basis: 'pt', dd: 1.0, life: 25,
    spot: [13,14,12,13,17,20,21,21,22,14,13,13,13,14,15,18,16,13.5,13,15,15,13,24,30,27,22],
    tc1:  [13,14,12.5,13,16,19,20,20.5,21,15,13.5,13,13,14,15,17.5,16,14,13.5,15,15,13.5,21,27,26,22],
    nb:   [33,32,31,33,38,45,50,54,58,46,44,42,41,40,42,42,39,38,40,42,41,45,50,54,56,55] },
  { id: 'CH19',  seg: 'chem', name: 'Chemical 19k',  size: '19k dwt stainless', dwt: 19000, cap: 15000, unit: 't', ldt: 6200, speed: 13.5, cons: 17, opex: [3340, 540, 530], gt: 12500, port: 38000, panama: 'old', suez: true, basis: 'pt', dd: 0.8, life: 25,
    spot: [9.5,10,9,9.5,12,14,15,15.5,16,10.5,10,10,10,10.5,11,13,12,10.5,10,11,11,10,17,21,20,17],
    tc1:  [9.5,10,9,9.5,11.5,13.5,14.5,15,15.5,11,10,10,10,10.5,11,12.5,12,10.5,10,11,11,10,15.5,19.5,19,16.5],
    nb:   [21,20.5,20,21,24,28,31,34,36,29,28,27,26,26,27,27,25,25,26,27,27,30,33,35,37,36] },
  { id: 'VLGC',  seg: 'lpg', name: 'VLGC',           size: '84k cbm', dwt: 55000, cap: 46000, unit: 't', ldt: 17500, speed: 16.5, cons: 44, opex: [4170, 920, 780], gt: 48000, port: 110000, panama: 'neo', suez: true, basis: 'pt', dd: 1.3, life: 30, ffa: 'BLPG1',
    spot: [20,22,15,18,30,35,32,38,35,18,20,28,30,35,75,85,28,15,22,48,40,38,38,60,50,45],
    tc1:  [22,22,18,19,25,30,32,35,35,25,22,25,30,35,55,65,35,20,20,40,38,35,38,50,45,42],
    nb:   [60,60,58,58,64,70,76,85,90,75,72,70,70,74,76,75,72,70,72,72,72,80,85,95,115,110] },
  { id: 'MGC',   seg: 'lpg', name: 'MGC',            size: '38k cbm', dwt: 30000, cap: 22000, unit: 't', ldt: 11000, speed: 16, cons: 30, opex: [3830, 720, 600], gt: 25000, port: 70000, panama: 'old', suez: true, basis: 'pt', dd: 1.0, life: 30,
    spot: [14,15,12,13,17,21,23,26,27,18,17,19,23,27,32,34,25,16,15,22,22,23,26,33,31,28],
    tc1:  [15,15,13,14,18,22,24,26,27,20,18,20,24,27,30,32,26,18,17,22,22,23,26,32,30,28],
    nb:   [40,40,39,40,44,50,55,60,62,52,50,48,47,46,48,48,46,44,45,46,46,50,55,60,66,65] },
  // LNG: one reference series (TFDE-equivalent) with technology multipliers per year (see SG.LNG_TECH)
  { id: 'LNG174', seg: 'lng', name: 'LNG 2-stroke',  size: '174k cbm', dwt: 80000, cap: 174000, unit: 'cbm', ldt: 33000, speed: 18.5, cons: 95,  opex: [5830, 2560, 2030], gt: 117000, port: 200000, panama: 'neo', suez: true, basis: 'trip', dd: 2.0, life: 35, tech: 'x2', nbFrom: 2013,
    spot: 'LNG', tc1: 'LNG', nb: 'LNG' },
  { id: 'LNG160', seg: 'lng', name: 'LNG TFDE',      size: '160k cbm', dwt: 78000, cap: 160000, unit: 'cbm', ldt: 31000, speed: 19,   cons: 125, opex: [5920, 2690, 2030], gt: 107000, port: 195000, panama: 'neo', suez: true, basis: 'trip', dd: 2.0, life: 35, tech: 'tfde', nbFrom: 2003, nbTo: 2016,
    spot: 'LNG', tc1: 'LNG', nb: 'LNG' },
  { id: 'LNG145', seg: 'lng', name: 'LNG steam',     size: '145k cbm', dwt: 72000, cap: 145000, unit: 'cbm', ldt: 29000, speed: 19,   cons: 165, opex: [5920, 2420, 1540], gt: 97000,  port: 190000, panama: 'neo', suez: true, basis: 'trip', dd: 2.0, life: 35, tech: 'steam', nbTo: 2008,
    spot: 'LNG', tc1: 'LNG', nb: 'LNG' },
  { id: 'FEED',  seg: 'box', name: 'Feeder',          size: '1,700 TEU', dwt: 23000, cap: 1700, unit: 'TEU', ldt: 7800, speed: 18, cons: 40, opex: [2800, 390, 480], gt: 17000, port: 45000, panama: 'old', suez: true, basis: 'tc', dd: 0.9, life: 25,
    tc1:  [9,7.5,5.5,9,13,15,11,11.5,10,4,6,8,6,6.5,7,7.5,5.5,7,8.5,8.5,8.5,25,38,16,17,17],
    nb:   [22,21,20,22,26,30,32,33,35,25,24,24,22,21,22,22,20,20,22,23,23,28,32,30,30,30] },
  { id: 'PMAX',  seg: 'box', name: 'Panamax box',     size: '4,250 TEU', dwt: 52000, cap: 4250, unit: 'TEU', ldt: 15500, speed: 21, cons: 95, opex: [2930, 840, 800], gt: 40000, port: 90000, panama: 'old', suez: true, basis: 'tc', dd: 1.3, life: 25,
    tc1:  [18,15,10,20,30,33,24,24,20,6,10,14,7,7,7.5,9,5.5,8,9.5,9,11,50,65,25,30,32],
    nb:   [40,38,36,42,50,55,57,58,62,45,44,45,42,40,42,42,38,38,40,40,40,50,58,56,56,55] },
  { id: 'NPMX',  seg: 'box', name: 'Neo-Panamax box', size: '9,000 TEU', dwt: 110000, cap: 9000, unit: 'TEU', ldt: 30000, speed: 21, cons: 140, opex: [3090, 790, 930], gt: 95000, port: 150000, panama: 'neo', suez: true, basis: 'tc', dd: 1.8, life: 25,
    tc1:  [30,28,22,32,45,48,40,42,38,18,25,32,20,20,22,28,15,18,22,25,28,85,100,50,60,60],
    nb:   [75,73,70,78,90,100,103,105,110,85,85,88,84,80,82,85,80,78,82,85,85,100,115,112,112,110] },
  // (new classes only at the end of the list: saves refer to classes by their place in it)
  { id: 'ULCV',  seg: 'box', name: 'Ultra-large box ship', size: '20,000 TEU', dwt: 210000, cap: 20000, unit: 'TEU', ldt: 62000, speed: 22, cons: 215, opex: [3280, 1250, 1500], gt: 210000, port: 230000, panama: 'no', suez: true, basis: 'tc', dd: 2.8, life: 25, nbFrom: 2006,
    tc1:  [50,47,37,53,74,79,66,69,63,31,42,53,34,34,37,46,26,31,37,42,47,135,158,82,98,98],
    nb:   [135,131,126,140,160,176,180,184,192,152,150,154,146,140,144,150,144,142,148,152,152,180,212,215,218,215] },
];
// Long-run equilibrium 1-year TC rate in 2020 dollars ($000/day): anchors the simulated future. At or below the median of the record and close
// to what a new ship costs to own and run, so that the average ship earns a modest return and the good years make the difference.
// LNG: the rate of the best design of the day; the older designs follow SG.LNG_TECH from year to year (M.lrBase).
SG.LR = { CAPE: 18.5, KMAX: 13, UMAX: 12.5, HANDY: 11.5, VLCC: 33, SUEZ: 25, AFRA: 21, LR2: 22, LR1: 18.5, MR: 16.3, CH38: 18.6, CH19: 14.5,
  VLGC: 30, MGC: 22, LNG174: 68, LNG160: 38, LNG145: 16, FEED: 12.3, PMAX: 18.2, NPMX: 30, ULCV: 50 };
// How the market of each segment behaves.
// k: how steeply rates climb when ships run short · fl: how low rates fall before owners lay ships up, as a share of running costs (segments working under contracts hardly fall below them)
// sh: lasting shocks to demand each month · sw: passing swings in demand (share left after a month, size)
// rho: share of a spot spike left after a month · qv: how lively spot rates are in each quarter
// tw: how far the 1-year rate follows the market away from its long-run level · ta: how fast · ts: its own swings
// tau: months in which rates find back to normal, as charterers see it · vp: the same for buyers of ships, share left after a year
// lead: extra months at the yard · scr: ships scrapped a year in a normal market · oe, oc: how strongly owners order in good times, and the most
SG.DYN = {
  dry:     { k: 20, fl: 0.65, sh: 0.0040, sw: [0.80, 0.003], rho: 0.70, qv: [1.15, 0.95, 0.90, 1.00], tw: 0.90, ta: 0.80, ts: 0.045, tau: 38, vp: 0.72, lead: 0, scr: 0.027, oe: 1.00, oc: 2.6 },
  crude:   { k: 20, fl: 0.54, sh: 0.0026, sw: [0.80, 0.004], rho: 0.75, qv: [1.25, 0.90, 0.80, 1.05], tw: 0.78, ta: 0.50, ts: 0.025, tau: 28, vp: 0.70, lead: 2, scr: 0.027, oe: 0.90, oc: 2.2 },
  product: { k: 20, fl: 0.61, sh: 0.0023, sw: [0.80, 0.003], rho: 0.75, qv: [1.25, 0.95, 0.80, 1.00], tw: 0.80, ta: 0.45, ts: 0.018, tau: 28, vp: 0.72, lead: 0, scr: 0.026, oe: 0.90, oc: 2.2 },
  chem:    { k: 11, fl: 1.18, sh: 0.0035, sw: [0.85, 0.003], rho: 0.70, qv: [1, 1, 1, 1], tw: 0.90, ta: 0.70, ts: 0.012, tau: 50, vp: 0.70, lead: 2, scr: 0.026, oe: 0.80, oc: 1.8 },
  lpg:     { k: 18, fl: 0.68, sh: 0.0038, sw: [0.80, 0.004], rho: 0.75, qv: [1.10, 0.90, 0.90, 1.10], tw: 0.86, ta: 0.55, ts: 0.022, tau: 32, vp: 0.70, lead: 4, scr: 0.020, oe: 1.00, oc: 2.5 },
  lng:     { k: 16, fl: 0.52, sh: 0.0042, sw: [0.80, 0.005], rho: 0.75, qv: [1.25, 0.75, 0.80, 1.20], tw: 0.86, ta: 0.60, ts: 0.030, tau: 50, vp: 0.68, lead: 10, scr: 0.014, oe: 0.60, oc: 2.0 },
  box:     { k: 16, fl: 1.12, sh: 0.0045, sw: [0.85, 0.003], rho: 0.60, qv: [1, 1, 1, 1], tw: 1.00, ta: 0.40, ts: 0.012, tau: 38, vp: 0.70, lead: 5, scr: 0.024, oe: 1.10, oc: 2.8 },
};
// Size of the monthly surprises in spot earnings: larger ships have fewer cargoes and ports to choose from and swing far more than small ones;
// chemical tankers and mid-size gas carriers work largely under contracts. Containerships are hired by the period: no spot market.
SG.SVOL = { CAPE: 0.22, KMAX: 0.14, UMAX: 0.115, HANDY: 0.085, VLCC: 0.22, SUEZ: 0.19, AFRA: 0.185, LR2: 0.17, LR1: 0.15, MR: 0.14, CH38: 0.045, CH19: 0.035,
  VLGC: 0.18, MGC: 0.06, LNG174: 0.20, LNG160: 0.21, LNG145: 0.23, FEED: 0.02, PMAX: 0.024, NPMX: 0.024, ULCV: 0.024 };
// How strongly each size feels the swings of its segment, in the replayed months and in the simulation
SG.AMP = { CAPE: 1.25, KMAX: 1, UMAX: 0.85, HANDY: 0.7, VLCC: 1.15, SUEZ: 1, AFRA: 0.95, LR2: 1.1, LR1: 1, MR: 0.9, CH38: 1, CH19: 0.9, VLGC: 1.05, MGC: 0.65, LNG174: 1, LNG160: 1, LNG145: 1, FEED: 0.95, PMAX: 1.05, NPMX: 1, ULCV: 1 };
SG.CLASS = Object.fromEntries(SG.CLASSES.map(c => [c.id, c]));
for (const c of SG.CLASSES) { c.parts = c.opex; c.opex = c.parts.reduce((a, b) => a + b, 0); }
// Size for the narrow waters: length overall (m), beam (m) and summer draft at full deadweight (m), typical of each class
SG.DIMS = { CAPE: [292, 45, 18.2], KMAX: [229, 32.25, 14.45], UMAX: [200, 32.24, 13.3], HANDY: [180, 30, 10.5], VLCC: [333, 60, 22.5], SUEZ: [274, 48, 17.0],
  AFRA: [250, 44, 15.0], LR2: [250, 44, 15.0], LR1: [228, 32.24, 14.3], MR: [183, 32.2, 13.3], CH38: [183, 32.2, 11.2], CH19: [145, 23.7, 9.3], VLGC: [230, 36.6, 11.6],
  MGC: [180, 30, 11.0], LNG174: [295, 46.4, 12.0], LNG160: [290, 46, 12.0], LNG145: [285, 43.4, 11.8], FEED: [170, 27.4, 9.6], PMAX: [262, 32.25, 12.6], NPMX: [300, 48.2, 14.5], ULCV: [400, 58.8, 16.0] };
for (const c of SG.CLASSES) [c.loa, c.beam, c.tmax] = SG.DIMS[c.id];
// Narrow waters on the sea lanes (the tags of SG.EDGES) and what fits through them in month m: lim() is the deepest draft a ship may have (m),
// 0 if she is too long or too wide to pass at all. dry: the Panama Canal is short of water. A ship deeper than the limit must load less, or go round.
SG.WAYS = {
  // Suez Canal Authority: 56 ft until 2000, 58 ft from 2001, 66 ft (20.1 m) from 2010 for ships up to 50 m wide; wider ships may draw less, 12.2 m at the 77.5 m maximum
  suez: { name: 'Suez Canal', lim: (c, m) => { const d = m < 12 ? 17.1 : m < 120 ? 17.7 : 20.1; return c.beam > 77.5 ? 0 : c.beam <= 50 ? d : d - (c.beam - 50) / 27.5 * (d - 12.2); } },
  // Panama Canal Authority: the old locks take ships of 294 m by 32.3 m at 12.04 m (tropical fresh water); the Neopanamax locks, open from 26 June 2016,
  // 366 m by 49 m (51.25 m from June 2018) at 15.2 m. In the drought of 2023-24 the new locks were cut to 44 ft (13.4 m).
  panama: { name: 'Panama Canal', lim: (c, m, dry) => m >= 198 && c.loa <= 366 && c.beam <= (m >= 221 ? 51.25 : 49) ? (dry ? 13.4 : 15.2) : c.loa <= 294.1 && c.beam <= 32.31 ? 12.04 : 0 },
  // Australian Maritime Safety Authority: 12.2 m, raised to 12.5 m in July 2019, with tidal windows
  torres: { name: 'Torres Strait', lim: (c, m) => m >= 234 ? 12.5 : 12.2 },
  // Danish Maritime Authority, deep-water route T through the Great Belt into the Baltic
  belt: { name: 'Great Belt (Danish straits)', lim: () => 15.4 },
  // Turkish Straits: ships of 300 m and longer need special permission and in practice do not trade into the Black Sea
  bosp: { name: 'Bosporus', lim: c => c.loa < 300 ? 99 : 0 },
  // deep-draught ships keep 3.5 m under the keel in the Singapore Strait: about 21 m at most
  sing: { name: 'Singapore Strait', lim: () => 21 },
};

// LNG reference series (TFDE 160k equivalent) and technology multipliers by year
SG.LNG = {
  spot: [50,60,40,40,75,65,60,50,45,35,45,120,125,80,55,30,30,45,85,70,60,90,100,95,40,20],
  tc1:  [55,60,45,45,70,70,65,55,50,40,50,110,125,90,65,35,30,40,70,70,60,80,120,85,45,25],
  nb:   [165,165,155,150,155,205,220,240,245,225,200,200,200,200,200,200,197,184,182,186,186,205,245,262,255,248],
};
SG.LNG_TECH = {
  x2:    [1.05,1.05,1.05,1.05,1.05,1.05,1.05,1.05,1.05,1.05,1.05,1.05,1.05,1.05,1.05,1.05,1.08,1.1,1.12,1.15,1.18,1.2,1.25,1.32,1.45,1.75],
  tfde:  Array(26).fill(1),
  steam: [1,1,1,1,1,1,1,1,1,1,0.97,0.95,0.92,0.88,0.85,0.8,0.78,0.75,0.7,0.65,0.6,0.55,0.5,0.45,0.35,0.28],
  nb:    { x2: 1.0, tfde: 0.95, steam: 0.92 },
};

SG.HIST = {
  hsfo:   [150,130,140,165,175,255,310,360,480,360,460,630,660,610,560,300,230,330,430,390,260,400,530,460,470,410],
  vlsfo:  [null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,380,530,790,610,600,500],
  libor:  [6.5,3.8,1.8,1.2,1.6,3.6,5.2,5.3,2.9,0.7,0.35,0.35,0.45,0.27,0.24,0.33,0.75,1.3,2.3,2.3,0.6,0.15,2.4,5.2,5.1,4.2],
  margin: [1.1,1.1,1.0,0.95,0.9,0.85,0.85,0.9,1.75,3.0,3.0,3.0,3.0,2.9,2.8,2.75,2.9,2.85,2.75,2.65,2.6,2.5,2.4,2.3,2.2,2.15],
  scrap:  [140,150,175,250,380,360,400,520,470,320,440,500,420,410,450,330,280,370,430,390,360,560,600,540,530,460],
  opexIdx:[0.55,0.56,0.58,0.60,0.65,0.72,0.78,0.86,0.95,0.95,0.96,0.98,0.97,0.96,0.96,0.94,0.93,0.94,0.96,0.98,1.0,1.05,1.10,1.14,1.17,1.20],
  maxLtv: [0.70,0.70,0.70,0.70,0.75,0.75,0.80,0.80,0.70,0.55,0.55,0.55,0.55,0.60,0.60,0.60,0.55,0.60,0.60,0.60,0.60,0.60,0.60,0.60,0.60,0.60],
  eua:    [0,0,0,0,0,20,15,1,22,13,14,13,7,4.5,6,7.5,5,6,16,25,25,53,81,84,65,72],
};
// Orderbook as share of fleet at the start of the year (approximate), interpolated between points
SG.ORDERBOOK = {
  dry:     { 2000: .12, 2003: .13, 2005: .25, 2007: .40, 2008: .70, 2009: .75, 2010: .55, 2011: .40, 2012: .25, 2013: .18, 2014: .22, 2015: .18, 2016: .12, 2017: .09, 2018: .10, 2019: .11, 2020: .07, 2021: .06, 2022: .07, 2023: .08, 2024: .09, 2025: .10 },
  crude:   { 2000: .20, 2003: .22, 2005: .30, 2007: .35, 2008: .40, 2009: .38, 2010: .30, 2011: .20, 2012: .12, 2013: .10, 2014: .10, 2015: .15, 2016: .18, 2017: .12, 2018: .11, 2019: .10, 2020: .09, 2021: .06, 2022: .04, 2023: .05, 2024: .10, 2025: .15 },
  product: { 2000: .15, 2003: .25, 2005: .30, 2007: .35, 2008: .30, 2009: .25, 2010: .15, 2011: .10, 2012: .08, 2013: .12, 2014: .15, 2015: .13, 2016: .10, 2017: .08, 2018: .07, 2020: .07, 2021: .06, 2022: .04, 2023: .08, 2024: .17, 2025: .20 },
  chem:    { 2000: .15, 2005: .30, 2008: .35, 2010: .15, 2013: .08, 2016: .12, 2018: .07, 2020: .06, 2022: .04, 2024: .12, 2025: .15 },
  lpg:     { 2000: .15, 2005: .20, 2007: .30, 2009: .25, 2011: .10, 2013: .25, 2014: .45, 2015: .40, 2016: .25, 2017: .10, 2019: .12, 2020: .15, 2021: .12, 2023: .18, 2024: .25, 2025: .25 },
  lng:     { 2000: .30, 2003: .45, 2005: .55, 2007: .40, 2009: .15, 2011: .10, 2012: .25, 2013: .30, 2014: .30, 2016: .25, 2018: .20, 2019: .25, 2020: .20, 2022: .45, 2023: .55, 2024: .55, 2025: .45 },
  box:     { 2000: .20, 2003: .30, 2005: .45, 2007: .55, 2008: .60, 2009: .45, 2010: .30, 2011: .28, 2012: .20, 2014: .20, 2015: .18, 2016: .17, 2017: .12, 2018: .11, 2019: .10, 2020: .09, 2021: .20, 2022: .28, 2023: .29, 2024: .25, 2025: .30 },
};
// Seasonal and episode shapes (monthly multipliers, normalised to mean 1 in code)
SG.SEASON = {
  dry:   [0.87,0.79,0.88,0.93,0.94,0.97,1.03,1.06,1.14,1.15,1.13,1.11],
  crude: [1.1,1,0.95,0.95,0.9,0.9,0.9,0.95,0.97,1.05,1.15,1.15],
  product:[1.05,1,0.98,0.97,0.95,0.95,0.97,1,1,1.02,1.06,1.05],
  lng:   [1.05,0.85,0.75,0.75,0.75,0.8,0.9,0.95,1.05,1.25,1.4,1.3],
};
// The course of single years (approximate): dry bulk after the Baltic Dry Index, crude after the market for Aframax tankers, the others after market reports.
SG.SHAPES = {
  dry: {
    2003: [0.4,0.45,0.5,0.55,0.6,0.7,0.8,0.9,1.15,1.55,1.9,2.2], 2004: [1.2,1.15,1.1,1,0.75,0.6,0.7,0.85,0.95,1.1,1.3,1.35],
    2005: [1.3,1.35,1.4,1.4,1.1,0.85,0.7,0.68,0.85,0.95,0.85,0.75], 2006: [0.72,0.78,0.83,0.79,0.77,0.9,1,1.15,1.28,1.25,1.3,1.36],
    2007: [0.65,0.7,0.75,0.8,0.85,0.9,0.95,1.05,1.25,1.45,1.5,1.3], 2008: [1,0.95,1.15,1.3,1.5,1.55,1.35,1.05,0.8,0.35,0.12,0.08],
    2009: [0.35,0.45,0.6,0.7,1.05,1.45,1.35,1.1,1.05,1.3,1.45,1.25], 2010: [1.15,1,1.15,1.1,1.35,1.2,0.75,0.85,1,0.97,0.85,0.75],
    2011: [0.91,0.77,0.91,0.92,0.91,0.95,0.88,0.96,1.17,1.23,1.22,1.14], 2012: [1.24,0.78,0.92,1.14,1.12,1.04,1.03,0.86,0.8,0.97,1.13,0.97],
    2013: [0.59,0.62,0.68,0.72,0.68,0.81,0.92,1.12,1.45,1.39,1.39,1.62], 2014: [1.43,1.05,1.15,1.03,0.86,0.81,0.73,0.85,0.98,1.12,1.15,0.85],
    2015: [0.95,0.8,0.8,0.83,0.82,0.97,1.36,1.44,1.26,1.11,0.91,0.75], 2016: [0.59,0.48,0.58,0.84,0.97,0.96,0.99,1.02,1.18,1.27,1.52,1.6],
    2017: [0.78,0.74,0.96,1.05,0.86,0.76,0.81,0.96,1.12,1.26,1.4,1.28], 2018: [0.88,0.86,0.83,0.88,0.93,0.96,1.19,1.24,1.16,1.13,1,0.93],
    2019: [0.72,0.49,0.51,0.64,0.8,0.93,1.2,1.6,1.6,1.32,1.23,0.96], 2020: [0.67,0.47,0.54,0.57,0.53,1.08,1.48,1.32,1.55,1.46,1.15,1.2],
    2021: [0.48,0.53,0.64,0.9,0.98,1.01,1.13,1.25,1.58,1.48,1.11,0.91], 2022: [1,0.95,1.19,1.28,1.36,1.31,1.1,0.77,0.75,0.85,0.73,0.7],
    2023: [0.68,0.63,0.89,1.05,0.88,0.71,0.79,0.78,0.99,1.11,1.63,1.87], 2024: [1,1.04,1.13,0.98,1.01,1.14,1.1,1.03,1.14,0.98,0.77,0.67],
    2025: [0.52,0.6,0.85,0.89,0.84,0.85,1.03,1.2,1.19,1.16,1.34,1.53] },
  crude: {
    2004: [0.9,0.85,0.75,0.7,0.85,0.7,0.6,0.65,0.8,1.3,1.9,1.5], 2008: [0.85,0.7,0.65,0.75,1,1.35,1.4,1.15,0.9,1.05,1.3,0.9],
    2009: [1.33,0.96,0.98,0.82,0.72,0.96,0.84,0.77,0.77,0.89,1.27,1.66], 2010: [1.26,0.95,1.11,0.98,1.32,0.79,0.88,0.87,0.67,0.82,0.72,1.62],
    2011: [0.76,0.88,1.23,1.03,1.07,0.9,0.95,0.9,0.87,1.17,0.98,1.25], 2012: [1.3,1,1.03,1.1,1.08,1.02,0.94,0.91,0.86,0.94,0.83,1],
    2013: [0.95,0.94,1.05,1.05,0.82,0.89,0.89,1.14,0.87,1.1,0.9,1.4], 2014: [1.78,1.07,0.74,0.75,0.79,0.89,1.26,1.02,0.73,0.85,1.12,1.01],
    2015: [1.15,0.88,0.79,1.17,1.19,1.56,0.86,0.79,0.68,0.88,1.05,1.02], 2016: [1.15,0.95,1.16,1.13,1.01,1.07,0.82,0.68,0.87,0.87,0.98,1.32],
    2017: [1.01,1.01,1.04,1.07,1.05,0.93,0.85,0.78,1.01,1.26,0.99,1.01], 2018: [0.87,0.74,0.8,0.79,0.85,0.94,1.12,0.91,0.95,1.31,1.2,1.52],
    2019: [0.55,0.45,0.4,0.45,0.4,0.45,0.5,0.55,0.9,2.9,2,1.4], 2020: [1.6,0.8,1.6,3.2,1.3,0.7,0.45,0.35,0.3,0.25,0.2,0.2],
    2021: [0.7,0.8,0.7,0.6,0.5,0.6,0.5,0.7,1,1.5,1.9,2.5], 2022: [0.4,0.5,0.6,0.6,0.5,0.6,0.8,1,1.4,1.7,2,1.6],
    2023: [1.18,1.12,1.33,1.03,0.97,0.9,0.83,0.55,0.52,1.08,1.4,1.08], 2024: [1.46,1.21,1.01,0.99,1.06,1.26,0.98,0.79,0.74,0.88,0.82,0.79],
    2025: [0.7,0.75,0.75,0.8,0.75,0.8,0.8,0.85,1,1.4,1.8,1.6] },
  product: {
    2015: [1,0.95,1.05,1,1.05,1.15,1.3,1.1,1,0.85,0.75,0.8], 2019: [1.05,0.95,1,0.85,0.9,0.85,0.8,0.8,0.85,1.25,1.2,1.5],
    2021: [0.9,0.85,1.15,1.1,1,0.85,0.85,0.9,0.95,1,1.15,1.3], 2023: [1.15,1.05,1.3,1.1,0.9,0.8,0.85,0.95,0.95,0.9,1,1.15],
    2024: [1.2,1.3,1.2,1.1,1.25,1.15,1,0.75,0.7,0.75,0.65,0.7], 2025: [0.85,0.85,0.95,1,1,1,1.05,1.05,1,1.05,1.15,1.1],
    2020: [1,0.8,1.7,2.8,1.6,0.8,0.6,0.5,0.4,0.35,0.4,0.4], 2022: [0.35,0.5,0.8,0.9,0.95,1.05,1,1,1.1,1.25,1.6,1.4] },
  lng: {
    2011: [0.5,0.6,0.85,0.95,1,1,1.05,1.1,1.15,1.2,1.25,1.25], 2018: [0.7,0.6,0.55,0.6,0.7,0.8,0.85,1,1.4,1.7,2,1.1],
    2020: [0.55,0.45,0.55,0.5,0.4,0.45,0.6,0.75,1,1.5,2,2.5], 2021: [3,0.8,0.55,0.55,0.6,0.7,0.85,0.9,0.95,1.3,1.55,1.3],
    2022: [1,0.6,0.5,0.55,0.6,0.7,0.8,1,1.5,2.4,1.3,1], 2023: [0.9,0.55,0.5,0.55,0.6,0.7,0.8,0.9,1.1,1.5,2,1.4],
    2024: [0.8,0.6,0.6,0.7,0.85,1,1.1,1.05,1.1,1.25,1.3,1] },
  box: {
    2008: [1.15,1.15,1.15,1.15,1.1,1.1,1.05,1,0.95,0.85,0.7,0.6], 2010: [0.6,0.65,0.7,0.8,0.95,1.1,1.25,1.25,1.2,1.2,1.15,1.15],
    2011: [1.2,1.3,1.35,1.35,1.3,1.2,1.05,0.95,0.8,0.65,0.5,0.5], 2020: [1.1,1.05,1,0.85,0.65,0.6,0.65,0.8,1,1.2,1.45,1.65],
    2024: [0.6,0.65,0.7,0.8,0.95,1.1,1.2,1.2,1.2,1.2,1.2,1.2], 2021: [0.5,0.55,0.6,0.7,0.85,1,1.15,1.25,1.3,1.35,1.35,1.4], 2022: [1.35,1.4,1.4,1.35,1.3,1.25,1.15,1,0.8,0.65,0.55,0.5] },
  lpg: {
    2014: [0.55,0.5,0.7,0.9,1.2,1.45,1.6,1.3,1.1,1.1,0.9,0.7], 2015: [1.6,1.3,1.1,1,0.95,1,1.1,1.1,1,0.8,0.7,0.6],
    2016: [2.2,1.5,1.2,1.1,1.1,0.9,0.6,0.45,0.45,0.55,0.9,1.05], 2018: [1.15,0.7,0.5,0.45,0.5,0.75,0.95,1.15,1.2,1.5,1.35,1.3],
    2019: [0.5,0.45,0.7,1.05,1.2,1.25,1.35,1.2,1.15,1.15,1.1,1], 2020: [1.6,1.1,0.85,0.9,0.75,0.5,0.6,0.8,1,1.25,1.5,1.9],
    2021: [1.9,0.6,0.75,1,1.05,0.85,0.8,0.85,0.95,1.05,1.15,1.2], 2022: [0.7,0.75,0.95,1.05,1,0.95,0.85,0.75,0.85,1.15,1.45,1.6],
    2023: [0.7,0.65,0.8,0.75,0.85,0.9,1,1.15,1.45,1.4,1.35,1.3], 2024: [1.25,0.55,0.8,1.05,1.25,0.95,0.95,0.85,1.05,0.95,0.75,0.7],
    2025: [0.65,0.65,0.75,0.9,0.8,1,1.2,1.2,1.25,1.2,1.2,1.2] },
  hsfo: { 2008: [0.82,0.82,0.9,0.97,1.1,1.25,1.35,1.2,1.1,0.8,0.55,0.45], 2014: [1.1,1.1,1.1,1.1,1.1,1.1,1.1,1.05,1,0.9,0.8,0.65],
    2015: [0.95,1.05,1.1,1.15,1.2,1.15,1.05,0.95,0.9,0.85,0.85,0.7], 2016: [0.6,0.6,0.75,0.85,0.95,1.05,1.05,1,1,1.15,1.15,1.25],
    2020: [1.5,1.2,0.9,0.65,0.7,0.85,0.95,0.95,0.95,0.95,1,1.1] },
  vlsfo: { 2020: [1.75,1.3,0.95,0.6,0.62,0.85,0.95,0.95,0.92,0.9,0.95,1.05], 2022: [0.85,0.95,1.2,1.15,1.2,1.35,1.2,1.05,0.95,0.95,0.9,0.85] },
  libor: { 2008: [1.35,1.05,0.95,0.95,0.92,0.95,0.97,0.97,1.1,1.25,0.85,0.6], 2020: [3,2.8,2.3,1.5,0.7,0.5,0.45,0.4,0.38,0.37,0.37,0.4],
    2022: [0.1,0.2,0.4,0.55,0.75,0.95,1.1,1.25,1.5,1.75,2,2.2] },
};

// Segments without a record of their own for a year follow another one in part
SG.SHAPES_LIKE = { product: ['crude', 0.6], chem: ['product', 0.3] };
// How far the 1-year rate follows the spot market within a year of the record
SG.TC_FOLLOW = { dry: 0.6, crude: 0.2, product: 0.18, chem: 0.4, lpg: 0.3, lng: 0.35 };

// Timeline of real-world events (history mode). fx: game effects keyed by type.
SG.EVENTS = [
  ['2000-10-12', 'USS Cole attacked in Aden', 'War-risk premiums rise for Gulf of Aden transits.'],
  ['2001-09-11', 'Terror attacks in the United States', 'Security and insurance costs rise; the ISPS Code follows in 2002.'],
  ['2002-11-13', 'Prestige breaks up off Spain', 'Single-hull tankers face accelerated phase-out under MARPOL.'],
  ['2003-10-01', 'China drives a dry bulk boom', 'Chinese iron ore and steel demand pushes Capesize rates to records.'],
  ['2004-07-01', 'ISPS Code enters into force', 'Ship and port facility security plans are now mandatory.'],
  ['2004-11-15', 'VLCC rates spike above $150,000/day', 'Winter demand and tight tonnage send tanker earnings to historic highs.'],
  ['2005-03-01', 'Shipyard slots sold out to 2009', 'Newbuilding prices climb as the orderbook swells.'],
  ['2006-08-11', 'North Sea SECA in force', 'Ships in the North Sea and Channel must burn 1.5% sulphur fuel.'],
  ['2008-05-20', 'Baltic Dry Index tops 11,000', 'Capesizes earn over $200,000/day at the peak.'],
  ['2008-09-15', 'Lehman Brothers collapses', 'Trade finance freezes; letters of credit dry up and bulk rates collapse.'],
  ['2008-11-15', 'Somali piracy at its height', 'Gulf of Aden transits need armed guards or a Cape routing.', 'piracy'],
  ['2009-01-01', 'Banks retreat from shipping', 'Loan-to-value ratios tighten; covenant breaches spread.'],
  ['2010-01-01', 'Slow steaming becomes standard', 'Container lines and tanker owners cut speeds to save fuel.'],
  ['2011-03-11', 'Tohoku earthquake and Fukushima', 'Japan replaces nuclear power with LNG; LNG carrier rates soar.'],
  ['2012-01-01', 'Dry bulk deliveries hit records', 'A wave of 2008-era orders floods the market.'],
  ['2012-08-01', 'North American ECA in force', 'Ships within 200 nm of the US and Canada must burn low-sulphur fuel.'],
  ['2013-01-01', 'EEDI applies to new ships', 'Newbuilds must meet the Energy Efficiency Design Index.'],
  ['2014-11-27', 'OPEC holds output; oil prices collapse', 'Cheap crude spurs stockbuilding and a tanker boom in 2015.'],
  ['2015-01-01', '0.1% sulphur limit in ECAs', 'Marine gasoil is now required in emission control areas.'],
  ['2016-02-10', 'BDI hits an all-time low of 290', 'Dry bulk owners scrap at a record pace.'],
  ['2016-02-24', 'First US shale LNG cargo from Sabine Pass', 'US LNG exports begin, lengthening tonne-miles.'],
  ['2016-06-26', 'Expanded Panama Canal opens', 'Neo-Panamax locks admit LNG carriers, VLGCs and larger boxships.', 'panama'],
  ['2016-08-31', 'Hanseo Shipping files for receivership', 'A major liner company collapses; chartered tonnage is returned.', 'linerbust'],
  ['2017-09-08', 'Ballast Water Management Convention in force', 'Treatment systems must be fitted by the first IOPP renewal survey.'],
  ['2018-04-13', 'IMO adopts GHG strategy', '50% cut in shipping emissions targeted by 2050.'],
  ['2019-10-01', 'Sanctions on COSCO tanker units', 'VLCC rates spike as fleets are removed from the market.'],
  ['2020-01-01', 'IMO 2020 sulphur cap', 'Global 0.5% sulphur limit: scrubbers or compliant fuel.'],
  ['2020-03-15', 'COVID-19 pandemic', 'Oil demand collapses, storage demand explodes; crew changes halted.', 'covid'],
  ['2021-03-23', 'Ever Given blocks the Suez Canal', 'Six days of closure; hundreds of ships queue.'],
  ['2021-08-01', 'Container rates at record highs', 'Liners pay any price for tonnage; long charters at peak rates.'],
  ['2021-12-15', 'Crew change crisis eases', 'Vaccines and corridors restore crew rotations.', 'covidEnd'],
  ['2022-02-24', 'Russia invades Ukraine', 'Black Sea war-risk premiums soar; trade routes rewire.', 'blacksea'],
  ['2022-12-05', 'EU crude embargo and G7 price cap', 'Russian crude moves to Asia; tonne-miles rise.'],
  ['2023-01-01', 'CII and EEXI in force', 'Ships receive annual carbon intensity ratings A to E.'],
  ['2023-08-01', 'Panama Canal drought restrictions', 'Draft limits and fewer daily transits.', 'panamaDry'],
  ['2023-11-19', 'Red Sea attacks begin', 'Most owners divert around the Cape of Good Hope.', 'redsea'],
  ['2024-01-01', 'EU ETS covers shipping', 'Owners must surrender allowances for 40% of 2024 EU voyage emissions.'],
  ['2024-06-01', 'Panama transits return to normal', 'Canal authority lifts drought restrictions.', 'panamaWet'],
  ['2025-01-01', 'FuelEU Maritime starts', 'GHG intensity limits for energy used on EU voyages.'],
  ['2025-10-20', 'Sanctions tighten on Russian oil majors', 'Compliant VLCC tonnage tightens; rates climb sharply.'],
];

// --- Geography -------------------------------------------------------------
// Ports: [id, name, lat, lon, region, flags]  flags: e=ECA, h=bunker hub
SG.PORTS = Object.fromEntries([
  ['RTA','Ras Tanura',26.65,50.16,'Arabian Gulf',''], ['JUB','Jubail',27.0,49.67,'Arabian Gulf',''], ['RLF','Ras Laffan',25.93,51.6,'Arabian Gulf',''],
  ['FUJ','Fujairah',25.15,56.36,'Arabian Gulf','h'], ['SIK','Sikka',22.43,69.83,'West India',''], ['DAH','Dahej',21.7,72.53,'West India',''],
  ['PDP','Paradip',20.26,86.67,'East India',''], ['SIN','Singapore',1.26,103.84,'Southeast Asia','h'], ['NGB','Ningbo',29.93,121.85,'China',''],
  ['SHA','Shanghai',31.1,122.1,'China',''], ['QDO','Qingdao',36.05,120.35,'China',''], ['ULS','Ulsan',35.5,129.38,'Korea',''],
  ['TYO','Tokyo Bay',35.4,139.85,'Japan',''], ['PHE','Port Hedland',-20.3,118.58,'West Australia',''], ['NCL','Newcastle (AU)',-32.92,151.8,'East Australia',''],
  ['GLD','Gladstone',-23.83,151.3,'East Australia',''], ['SYD','Sydney',-33.97,151.21,'East Australia',''], ['BTU','Bintulu',3.27,113.07,'Southeast Asia',''],
  ['SMD','Samarinda',-0.6,117.6,'Indonesia',''], ['RBY','Richards Bay',-28.8,32.08,'South Africa',''], ['MBA','Mombasa',-4.07,39.67,'East Africa',''],
  ['BNY','Bonny',4.42,7.15,'West Africa',''], ['KMS','Kamsar',10.65,-14.6,'West Africa',''], ['TUB','Tubarao',-20.29,-40.24,'Brazil',''],
  ['SSZ','Santos',-24.0,-46.3,'Brazil',''], ['PNG','Paranagua',-25.55,-48.3,'Brazil',''], ['PBV','Puerto Bolivar',12.25,-71.96,'Caribbean',''],
  ['PLC','Puerto la Cruz',10.23,-64.63,'Caribbean',''], ['HOU','Houston',29.35,-94.75,'US Gulf','eh'], ['CCH','Corpus Christi',27.8,-97.0,'US Gulf','e'],
  ['SAB','Sabine Pass',29.6,-93.85,'US Gulf','e'], ['NOL','Mississippi River',28.9,-89.4,'US Gulf','e'], ['NYC','New York',40.45,-73.85,'US East Coast','e'],
  ['LAX','Los Angeles',33.72,-118.27,'US West Coast','e'], ['VAN','Vancouver',49.29,-123.1,'Canada West Coast','e'], ['RTM','Rotterdam',51.95,4.05,'Northwest Europe','eh'],
  ['HAM','Hamburg',53.9,8.7,'Northwest Europe','e'], ['PRI','Primorsk',60.35,28.67,'Baltic','e'], ['SUL','Sullom Voe',60.45,-1.28,'North Sea','e'],
  ['NOV','Novorossiysk',44.72,37.79,'Black Sea',''], ['AUG','Augusta',37.2,15.23,'Mediterranean',''], ['ALX','Alexandria',31.2,29.9,'Mediterranean',''],
  ['ALG','Algeciras',36.13,-5.43,'Mediterranean','h'], ['JED','Jeddah',21.48,39.1,'Red Sea',''],
  // container ports (b): only containerships use them. New ports only at the end: saves refer to the first 64 by their place in the list
  ['PUS','Busan',35.08,129.05,'Korea','b'], ['SZN','Hong Kong–Shenzhen',22.4,114.2,'China','b'], ['TXG','Tianjin',38.9,117.9,'China','b'],
  ['KHH','Kaohsiung',22.55,120.25,'Taiwan','b'], ['PKG','Port Klang',2.98,101.3,'Southeast Asia','b'], ['LCB','Laem Chabang',13.05,100.85,'Southeast Asia','b'],
  ['SGN','Ho Chi Minh City',10.3,107.05,'Southeast Asia','b'], ['HPH','Haiphong',20.7,106.9,'Southeast Asia','b'], ['JKT','Jakarta',-6.05,106.88,'Indonesia','b'],
  ['MNL','Manila',14.55,120.6,'Southeast Asia','b'], ['CMB','Colombo',6.95,79.75,'East India','b'], ['NSA','Nhava Sheva',18.9,72.75,'West India','b'],
  ['MUN','Mundra',22.7,69.7,'West India','b'], ['KHI','Karachi',24.7,66.95,'West India','b'], ['MAA','Chennai',13.1,80.4,'East India','b'], ['CGP','Chittagong',22.2,91.7,'East India','b'],
  ['JEA','Jebel Ali',25.05,55.0,'Arabian Gulf','b'], ['SLL','Salalah',16.9,54.0,'Arabian Sea','b'], ['DUR','Durban',-29.87,31.08,'South Africa','b'],
  ['LOS','Lagos',6.35,3.4,'West Africa','b'], ['ABJ','Abidjan',5.1,-4.0,'West Africa','b'], ['PIR','Piraeus',37.9,23.6,'Mediterranean','b'],
  ['GOA','Genoa',44.35,8.9,'Mediterranean','b'], ['VLC','Valencia',39.4,-0.2,'Mediterranean','b'], ['IST','Istanbul',40.95,28.7,'Mediterranean','b'],
  ['ANR','Antwerp',51.4,3.4,'Northwest Europe','be'], ['FXT','Felixstowe',51.95,1.35,'Northwest Europe','be'], ['GDN','Gdansk',54.4,18.8,'Baltic','be'],
  ['GOT','Gothenburg',57.65,11.7,'Baltic','be'], ['HEL','Helsinki',60.1,25.0,'Baltic','be'], ['SAV','Savannah',32.0,-80.8,'US East Coast','be'],
  ['COL','Colon',9.4,-79.9,'Caribbean','b'], ['CTG','Cartagena',10.4,-75.6,'Caribbean','b'], ['KIN','Kingston',17.9,-76.8,'Caribbean','b'],
  ['CLL','Callao',-12.05,-77.2,'South America West Coast','b'], ['SAI','San Antonio',-33.6,-71.7,'South America West Coast','b'], ['MZL','Manzanillo',19.05,-104.35,'Mexico West Coast','b'],
  ['BUE','Buenos Aires',-34.6,-58.3,'River Plate','b'], ['MEL','Melbourne',-38.4,144.6,'East Australia','b'], ['AKL','Auckland',-36.7,175.1,'New Zealand','b'],
].map(([id, name, lat, lon, region, f]) => [id, { id, name, lat, lon, region, eca: f.includes('e'), hub: f.includes('h'), box: f.includes('b'), node: true }]));

// Sea-lane waypoints
SG.NODES = {
  W_DOVER:[51.05,1.6], W_CHAN:[49.9,-3.5], W_USHANT:[48.6,-5.9], W_FINIS:[43.3,-9.9], W_STVIN:[36.9,-9.5], W_GIB:[35.95,-5.6],
  W_NSEA:[54.8,4.0], W_NNS:[59.0,1.5], W_FAIR:[59.6,-2.5], W_ROCK:[58.3,-12.0], W_SKAW:[57.9,10.8], W_BALT1:[55.3,14.0], W_BALT2:[57.6,19.6], W_GOF:[59.8,25.0],
  M_WMED:[37.6,4.5], M_SIC:[37.3,11.3], M_ION:[35.5,18.5], M_CRETE:[34.0,25.5], M_PSD:[31.6,32.3], M_MALEA:[36.2,23.3],
  M_AEGN:[39.3,25.0], M_DARD:[40.0,26.1], M_MARM:[40.75,28.2], M_BOSP:[41.3,29.15], M_BLKW:[42.8,31.0], M_BLKE:[44.0,36.5],
  S_SUEZN:[31.3,32.35], S_SUEZS:[29.85,32.57], R_RED1:[27.5,34.0], R_RED2:[21.5,38.0], R_RED3:[15.5,41.6], R_BAB:[12.6,43.35],
  A_ADEN:[12.2,46.5], A_GOA2:[13.0,51.5], A_SOC:[13.5,54.5], A_ARAB:[15.5,60.0], A_RASH:[22.6,60.3], G_GOO:[24.6,58.0],
  G_HORM:[26.5,56.6], G_GULF:[26.9,52.5], I_KUTCH:[22.3,68.4], I_KHAM:[20.6,71.5], I_8DEG:[7.9,73.4], I_DONDRA:[5.3,80.6],
  I_BOB:[15.0,86.0], K_GREAT:[6.3,94.9], K_ACEH:[5.9,97.5], K_MAL1:[4.0,99.3], K_MAL2:[2.3,101.5], C_S0:[1.3,104.6],
  C_S1:[2.5,105.5], C_S2:[7.5,108.8], C_S3:[12.5,110.5], C_S4:[18.0,113.0], C_HK:[21.8,115.0], C_TW:[24.0,119.2],
  C_ECS:[29.5,123.0], C_YEL:[34.5,123.0], C_JEJUS:[32.6,126.5], C_KST:[34.3,129.3], J_OSUMI:[30.6,131.3], J_KII:[33.0,136.0],
  J_TOKS:[34.8,139.9], J_E:[36.0,142.5], P_LUZ:[21.0,121.0], P_LUZE:[19.5,124.0], P_PHE:[14.0,127.5], P_MIND:[5.0,128.0],
  P_CEL:[4.0,122.5], P_MAKN:[1.0,119.0], P_MAK:[-3.0,118.0], P_LOM_N:[-8.0,115.8], P_LOM_S:[-9.4,115.8], P_JAVA:[-5.2,111.5],
  P_SUNDAE:[-5.7,106.3], P_SUNDAW:[-6.8,105.0], P_KARI:[-1.5,108.8], P_FLORES:[-7.6,120.5], P_ARAF:[-9.8,135.0], P_TORR:[-10.6,142.0],
  AU_GBR:[-14.5,146.5], AU_CORAL:[-21.0,156.5], AU_SOLE:[-10.0,163.8], P_NAURU:[-1.0,160.0], P_GUAM:[12.0,146.5], J_SE:[31.0,141.5],
  AU_NW:[-18.0,117.0], AU_NWC:[-21.0,113.0], AU_LEEU:[-35.5,114.5], AU_GAB:[-36.0,135.0], AU_OTW:[-39.3,141.0], AU_BASS:[-39.5,146.2],
  AU_GABO:[-37.8,150.5], IO_S1:[-33.0,45.0], IO_S2:[-27.0,65.0], IO_S3:[-15.0,100.0], IO_PE:[-35.0,26.5], IO_DUR:[-30.5,31.8],
  IO_MOZ:[-20.0,40.0], IO_EAF:[-6.0,42.5], IO_SOM:[4.0,53.5], AT_CGH:[-36.0,20.5], AT_SWAF:[-30.0,13.0], AT_WAFS:[-12.0,8.0],
  AT_GOG:[2.0,4.0], AT_GUIN:[4.0,-9.0], AT_SL:[7.0,-14.5], AT_DAK:[14.5,-18.5], AT_CANW:[27.0,-19.5], AT_CV:[12.5,-26.0],
  AT_AZ:[36.0,-27.0], AT_NA:[46.0,-30.0], AT_NW:[41.5,-55.0], US_NANT:[40.2,-69.0], AT_BER:[30.0,-62.0], AT_CAR:[11.5,-58.5],
  AT_EQ:[0.0,-27.0], AT_NBR:[-5.0,-33.8], AT_BRE:[-13.0,-36.5], AT_ABR:[-20.8,-39.5], AT_CFRIO:[-23.6,-41.8], AT_SBR:[-25.0,-45.0],
  AT_SAM:[-30.0,-10.0], CAR_E:[13.0,-66.0], CAR_C:[15.5,-75.0], CAR_W:[16.8,-81.0], YUC:[21.6,-85.8], GOM_E:[25.0,-86.0],
  GOM_W:[27.0,-93.0], US_KEYS:[24.1,-82.0], US_FLE:[25.8,-79.75], US_HAT:[35.0,-74.8], PAN_A:[9.6,-79.9], PAN_P:[8.5,-79.4],
  CA_W1:[6.8,-82.0], CA_W2:[12.0,-92.0], MX_W:[18.0,-106.0], MX_BAJ:[22.0,-111.5], MX_BAJW:[27.0,-116.0], US_LA:[33.5,-118.8],
  US_SF:[37.3,-123.3], US_JDF:[48.4,-125.0], US_JDF2:[48.3,-123.6], P_N2:[50.0,-150.0], P_N1:[47.0,170.0], P_MIDN:[32.0,-160.0],
  // deep water from eastern Australia to Asia: Jomard Entrance, Solomon Sea, Vitiaz Strait, Bismarck Sea
  AU_NSWE:[-31.0,154.0], AU_SANDY:[-24.0,154.6], AU_JOMARD:[-11.3,152.3], P_SOLSEA:[-8.0,150.8], P_VITIAZ:[-5.8,148.0], P_BISM:[-3.9,147.7], P_BISMN:[-1.0,148.4],
  // approaches to the container ports
  C_BOH1:[37.7,123.0], C_BOH2:[38.5,121.0], C_GOT1:[8.0,103.5], C_GOT2:[12.3,100.6], C_VUNG:[9.8,108.2], C_TONK:[17.6,108.3], C_LUZW:[18.0,119.7], C_MNL:[14.2,119.6],
  I_SLE:[7.0,83.0], C_GASP1:[-0.5,106.4], C_GASP2:[-2.6,107.1], AU_OTWE:[-39.1,143.6], G_SHJ:[26.1,55.2], AT_GCST:[4.0,0.0], M_CRETW:[34.8,23.0], M_GOL:[41.5,6.2], M_SARD:[38.0,7.6], M_ALB:[36.3,-2.0], M_PALOS:[37.2,-0.4], M_NAO:[38.6,0.6],
  W_GDAN:[55.0,19.2], SA_W1:[0.0,-82.0], SA_W2:[-5.5,-82.0], SA_W3:[-15.0,-77.5], SA_W4:[-33.0,-73.0], SA_PL1:[-35.8,-54.0], SA_PL2:[-35.1,-56.5], NZ_N:[-34.0,172.3], NZ_E:[-34.4,174.0],
};
// Lanes between waypoints/ports. Tags: suez, panama, hra (Gulf of Aden / Somali basin), red (Red Sea), bsea (Black Sea), gog (Gulf of Guinea),
// and the narrow waters of SG.WAYS: torres, belt (Great Belt), bosp (Bosporus), sing (Singapore Strait)
SG.EDGES = `W_DOVER-W_NSEA K_MAL2-C_S0:sing W_NNS-W_FAIR W_FAIR-W_ROCK W_ROCK-AT_NA RTM-W_DOVER RTM-W_NSEA HAM-W_NSEA W_DOVER-W_CHAN W_CHAN-W_USHANT W_USHANT-W_FINIS W_FINIS-W_STVIN W_STVIN-W_GIB W_GIB-ALG
W_GIB-M_WMED M_WMED-M_SIC M_SIC-AUG M_SIC-M_ION M_ION-M_CRETE M_CRETE-M_PSD M_PSD-ALX M_ION-M_MALEA M_MALEA-M_AEGN M_AEGN-M_DARD
M_DARD-M_MARM M_MARM-M_BOSP:bosp M_BOSP-M_BLKW:bsea M_BLKW-M_BLKE:bsea M_BLKE-NOV:bsea W_NSEA-W_SKAW W_NSEA-W_NNS W_NNS-SUL W_SKAW-W_BALT1:belt W_BALT1-W_BALT2
W_BALT2-W_GOF W_GOF-PRI W_USHANT-AT_NA AT_NA-AT_NW AT_NW-US_NANT US_NANT-NYC W_FINIS-AT_AZ W_STVIN-AT_AZ AT_AZ-AT_BER AT_BER-US_FLE AT_BER-US_HAT
AT_BER-AT_CAR AT_AZ-AT_CV W_STVIN-AT_CANW AT_CANW-AT_DAK AT_CV-AT_DAK AT_CV-AT_CAR AT_CV-AT_EQ AT_DAK-KMS AT_DAK-AT_SL AT_SL-KMS AT_SL-AT_GUIN
AT_GUIN-AT_GOG:gog AT_GUIN-AT_EQ AT_GOG-BNY:gog AT_GOG-AT_WAFS AT_WAFS-AT_SWAF AT_SWAF-AT_CGH AT_EQ-AT_NBR AT_NBR-AT_CAR AT_NBR-AT_BRE AT_BRE-AT_ABR
AT_ABR-TUB AT_ABR-AT_CFRIO AT_CFRIO-AT_SBR AT_SBR-SSZ AT_SBR-PNG AT_SBR-AT_SAM AT_ABR-AT_SAM AT_SAM-AT_CGH AT_SAM-AT_SWAF AT_WAFS-AT_SAM
AT_CAR-CAR_E CAR_E-PLC CAR_E-CAR_C CAR_C-PBV CAR_C-CAR_W CAR_C-PAN_A CAR_W-PAN_A CAR_W-YUC YUC-GOM_E GOM_E-GOM_W GOM_E-NOL GOM_W-NOL GOM_W-HOU
GOM_W-SAB GOM_W-CCH GOM_E-US_KEYS US_KEYS-US_FLE US_FLE-US_HAT US_HAT-NYC PAN_A-PAN_P:panama PAN_P-CA_W1 CA_W1-CA_W2 CA_W2-MX_W MX_W-MX_BAJ MX_BAJ-MX_BAJW
MX_BAJW-US_LA US_LA-LAX US_LA-US_SF US_SF-US_JDF US_JDF-US_JDF2 US_JDF2-VAN US_JDF-P_N2 US_SF-P_N2 P_N2-P_N1 P_N1-J_E CA_W2-P_MIDN MX_W-P_MIDN
P_MIDN-J_E P_MIDN-J_SE US_LA-P_MIDN J_E-J_TOKS J_TOKS-TYO J_TOKS-J_KII J_KII-J_OSUMI J_KII-P_LUZE J_SE-J_TOKS J_SE-J_KII J_OSUMI-C_JEJUS J_OSUMI-C_ECS
C_JEJUS-C_KST C_JEJUS-C_ECS C_JEJUS-C_YEL C_KST-ULS C_ECS-C_YEL C_YEL-QDO C_ECS-NGB C_ECS-SHA C_ECS-C_TW C_ECS-P_LUZE C_TW-C_HK C_HK-P_LUZ C_HK-C_S4
P_LUZ-C_S4 P_LUZ-P_LUZE P_LUZE-P_PHE P_PHE-P_MIND P_MIND-P_CEL P_CEL-P_MAKN P_MAKN-P_MAK P_MAK-SMD P_MAK-P_LOM_N P_LOM_N-P_LOM_S P_LOM_N-P_JAVA
P_LOM_N-P_FLORES P_FLORES-P_ARAF P_ARAF-P_TORR:torres P_TORR-AU_GBR:torres AU_GBR-AU_CORAL AU_CORAL-GLD AU_CORAL-NCL AU_CORAL-AU_SOLE AU_SOLE-P_NAURU P_NAURU-P_GUAM
P_GUAM-J_SE P_GUAM-P_PHE P_LOM_S-AU_NW AU_NW-PHE AU_NW-AU_NWC AU_NWC-AU_LEEU AU_LEEU-AU_GAB AU_GAB-AU_OTW AU_OTW-AU_BASS AU_BASS-AU_GABO AU_GABO-SYD
SYD-NCL AU_GABO-NCL C_S4-C_S3 C_S3-C_S2 C_S2-C_S1 C_S2-BTU C_S3-BTU C_S1-C_S0 C_S0-SIN C_S1-P_KARI P_KARI-P_JAVA P_JAVA-P_SUNDAE P_SUNDAE-P_SUNDAW
P_SUNDAW-IO_S3 P_LOM_S-IO_S3 SIN-K_MAL2 K_MAL2-K_MAL1 K_MAL1-K_ACEH K_ACEH-K_GREAT K_GREAT-I_DONDRA K_GREAT-I_BOB K_GREAT-IO_S2 K_GREAT-IO_S3 I_BOB-PDP
I_DONDRA-I_BOB I_DONDRA-I_8DEG I_DONDRA-IO_S2 I_8DEG-A_ARAB I_8DEG-I_KHAM I_KHAM-DAH I_KHAM-I_KUTCH I_KUTCH-SIK I_KUTCH-A_ARAB I_KUTCH-A_RASH A_RASH-A_ARAB
A_RASH-G_GOO G_GOO-FUJ G_GOO-G_HORM G_HORM-G_GULF G_GULF-RTA G_GULF-JUB G_GULF-RLF A_ARAB-A_SOC:hra A_SOC-A_GOA2:hra A_GOA2-A_ADEN:hra A_ADEN-R_BAB:hra
R_BAB-R_RED3:red R_RED3-R_RED2:red R_RED2-JED:red R_RED2-R_RED1:red R_RED1-S_SUEZS S_SUEZS-S_SUEZN:suez S_SUEZN-M_PSD IO_SOM-A_ARAB:hra IO_SOM-A_GOA2:hra
IO_SOM-IO_EAF:hra IO_EAF-MBA IO_EAF-IO_MOZ IO_MOZ-IO_DUR IO_DUR-RBY IO_DUR-IO_PE IO_PE-AT_CGH AT_CGH-IO_S1 IO_PE-IO_S1 IO_S1-IO_S2 IO_S2-IO_S3 IO_S1-IO_MOZ
NCL-AU_NSWE AU_NSWE-AU_SANDY GLD-AU_SANDY AU_SANDY-AU_CORAL AU_SANDY-AU_JOMARD AU_CORAL-AU_JOMARD AU_JOMARD-P_SOLSEA P_SOLSEA-P_VITIAZ P_VITIAZ-P_BISM P_BISM-P_BISMN
P_BISMN-P_GUAM P_BISMN-P_PHE P_BISMN-P_MIND P_BISMN-C_ECS
C_KST-PUS C_HK-SZN C_YEL-C_BOH1 C_BOH1-C_BOH2 C_BOH2-TXG C_TW-KHH C_HK-KHH P_LUZ-KHH K_MAL1-PKG K_MAL2-PKG C_S1-C_GOT1 C_S2-C_GOT1 C_GOT1-C_GOT2 C_GOT2-LCB C_VUNG-SGN C_VUNG-C_S3 C_VUNG-C_S2
C_TONK-HPH C_TONK-C_S4 C_TONK-C_S3 P_SUNDAE-JKT P_JAVA-JKT C_S0-C_GASP1 C_GASP1-C_GASP2 C_GASP2-JKT P_LUZ-C_LUZW C_LUZW-C_MNL C_LUZW-C_S4 C_MNL-MNL C_MNL-C_S3 I_DONDRA-CMB I_8DEG-CMB I_KHAM-NSA I_8DEG-NSA A_ARAB-NSA I_KUTCH-MUN
I_KUTCH-KHI A_RASH-KHI A_ARAB-KHI I_DONDRA-I_SLE I_SLE-MAA I_SLE-I_BOB I_BOB-MAA I_BOB-CGP G_HORM-G_SHJ G_SHJ-JEA G_SHJ-G_GULF A_SOC-SLL:hra A_ARAB-SLL:hra IO_DUR-DUR AT_GUIN-AT_GCST:gog AT_GCST-LOS:gog
AT_GCST-AT_GOG:gog AT_GUIN-ABJ AT_GCST-ABJ:gog M_MALEA-PIR M_CRETE-M_CRETW M_CRETW-M_MALEA M_WMED-M_GOL M_GOL-GOA M_WMED-M_SARD M_SIC-M_SARD M_SARD-M_GOL W_GIB-M_ALB M_ALB-M_WMED M_ALB-M_PALOS M_PALOS-M_NAO
M_NAO-VLC M_WMED-M_NAO M_NAO-M_GOL M_MARM-IST W_DOVER-ANR W_DOVER-FXT W_NSEA-FXT ANR-W_NSEA W_BALT1-W_GDAN W_BALT2-W_GDAN W_GDAN-GDN W_SKAW-GOT W_GOF-HEL US_FLE-SAV US_HAT-SAV PAN_A-COL
CAR_C-CTG PAN_A-CTG CAR_C-KIN CAR_W-KIN PAN_A-KIN PAN_P-SA_W1 CA_W1-SA_W1 SA_W1-SA_W2 SA_W2-SA_W3 SA_W2-CLL SA_W3-CLL SA_W3-SA_W4 SA_W4-SAI SA_W2-P_MIDN SA_W4-P_MIDN MX_W-MZL AT_SBR-SA_PL1 SA_PL1-SA_PL2 SA_PL2-BUE
AU_BASS-MEL AU_OTW-AU_OTWE AU_OTWE-MEL SYD-NZ_N AU_GABO-NZ_N AU_NSWE-NZ_N NZ_N-NZ_E NZ_E-AKL`;

// Trade lanes per class: [load, discharge, weight, cargo, fromYear, toYear]
SG.LANES = {
  CAPE: [['PHE','QDO',6,'iron ore'],['TUB','QDO',4,'iron ore'],['KMS','QDO',1.2,'bauxite',2015],['RBY','QDO',0.8,'coal'],['PBV','RTM',1,'coal'],['NCL','TYO',0.8,'coal'],['TUB','RTM',0.8,'iron ore']],
  KMAX: [['NOL','QDO',2,'grain'],['SSZ','QDO',3,'soybeans'],['SMD','PDP',2,'coal'],['NCL','ULS',1.5,'coal'],['VAN','QDO',1,'grain'],['RBY','PDP',1,'coal'],['PBV','RTM',1,'coal'],['SMD','QDO',1,'coal']],
  UMAX: [['SMD','QDO',2,'coal'],['NOL','RTM',1.2,'grain'],['SSZ','QDO',1,'sugar'],['RBY','PDP',1.2,'coal'],['NOV','ALX',1.5,'wheat'],['PNG','QDO',0.8,'corn'],['QDO','SIN',1,'steel']],
  HANDY:[['PNG','RTM',1.2,'sugar'],['VAN','ULS',1.2,'grain'],['NOV','ALX',1.5,'wheat'],['NOL','SSZ',0.8,'fertiliser'],['QDO','SIN',1,'steel'],['SMD','PDP',0.6,'coal']],
  VLCC: [['RTA','NGB',5,'crude'],['RTA','ULS',2,'crude'],['RTA','SIK',1.5,'crude'],['BNY','NGB',2,'crude'],['CCH','NGB',1.5,'crude',2017],['SSZ','QDO',1,'crude',2012],['RTA','RTM',0.6,'crude'],['RTA','HOU',0.6,'crude',2000,2014]],
  SUEZ: [['BNY','RTM',3,'crude'],['NOV','AUG',2,'crude'],['RTA','SIK',1,'crude'],['CCH','RTM',1.5,'crude',2017],['BNY','SIK',0.8,'crude'],['PLC','HOU',0.6,'crude',2000,2018]],
  AFRA: [['PRI','RTM',2,'crude'],['NOV','AUG',2,'crude'],['PLC','HOU',1.5,'crude',2000,2019],['HOU','RTM',1.5,'crude',2016],['SUL','RTM',1.2,'crude'],['SIN','SYD',0.8,'crude']],
  LR2:  [['RTA','TYO',4,'naphtha'],['JUB','RTM',2,'jet/diesel'],['SIK','RTM',1,'diesel'],['RTA','SIN',1,'naphtha'],['JUB','MBA',0.5,'gasoil']],
  LR1:  [['RTA','TYO',3,'naphtha'],['SIK','RTM',1,'diesel'],['PRI','NYC',1,'fuel oil'],['JUB','MBA',1,'gasoil'],['HOU','SSZ',0.8,'diesel']],
  MR:   [['RTM','NYC',4,'gasoline'],['HOU','RTM',2.5,'diesel'],['SIN','SYD',2,'gasoil'],['JUB','MBA',1.5,'gasoil'],['HOU','SSZ',1.5,'diesel'],['ULS','SIN',1,'jet fuel'],['SIK','MBA',0.8,'gasoil']],
  CH38: [['HOU','RTM',3,'methanol'],['HOU','ULS',2,'styrene'],['RTM','HOU',2,'chemicals'],['JUB','NGB',2,'methanol'],['JUB','RTM',1,'MEG'],['SIN','NGB',1.5,'palm oil'],['ULS','SIN',1,'aromatics']],
  CH19: [['RTM','HOU',1,'specialty chemicals'],['HOU','SSZ',1,'chemicals'],['SIN','NGB',2,'palm oil'],['ULS','SIN',1.5,'aromatics'],['JUB','SIK',1.5,'methanol'],['RTM','AUG',1.5,'vegetable oils']],
  VLGC: [['RTA','TYO',4,'LPG'],['HOU','TYO',4,'LPG',2013],['HOU','RTM',1.5,'LPG',2013],['RTA','SIK',2,'LPG'],['RTA','NGB',2,'LPG'],['HOU','NGB',2,'LPG',2014]],
  MGC:  [['HOU','RTM',2,'ammonia'],['RTA','SIK',1.5,'LPG'],['BNY','RTM',1,'LPG'],['HOU','SSZ',1,'LPG'],['JUB','MBA',1,'ammonia']],
  LNG:  [['RLF','TYO',4,'LNG'],['RLF','RTM',2,'LNG'],['RLF','DAH',2,'LNG'],['BNY','RTM',2,'LNG'],['GLD','TYO',2,'LNG',2015],['SAB','RTM',3,'LNG',2016],['SAB','TYO',2,'LNG',2016],['BTU','TYO',2,'LNG'],['RLF','NGB',2,'LNG',2010],['GLD','NGB',1,'LNG',2015],['SAB','NGB',1,'LNG',2017]],
};
SG.BOX_HUBS = ['SHA','NGB','SIN','ULS','RTM','HAM','ALG','NYC','LAX','SSZ','JED','TYO'];
SG.PORT_COST = { Japan: 1.3, 'Northwest Europe': 1.2, 'US Gulf': 1.15, 'US East Coast': 1.2, 'US West Coast': 1.2, China: 0.9, 'Arabian Gulf': 0.95, Brazil: 1.05 };
SG.CONGESTION = { QDO: 1.5, NGB: 1, TUB: 2, SSZ: 3, PNG: 4, SMD: 2, PDP: 3, NCL: 3, BNY: 1.5, NOL: 1, KMS: 1.5, ALX: 2, MBA: 2, SIK: 1, PHE: 0.8 };

// --- Counterparties (fictional) ---------------------------------------------
// [name, rating, kind, segments]  kind: major = strict vetting, pays on time
// names changed since earlier versions: saved games are updated as they load
SG.RENAMED = [['Riverstone Energy Trading', 'Tallmere Energy Trading']];
SG.reviveSave = txt => SG.RENAMED.reduce((t, [a, b]) => t.split(a).join(b), txt);
// what a save from before a ship class needs to go on: its market, filled in from the class next to it (M.adopt)
SG.readSave = txt => { const G = JSON.parse(SG.reviveSave(txt)); if (G && G.mk && G.mk.sim) SG.Market.adopt(G); return G; };
SG.CHARTERERS = [
  ['Meridian Petroleum','AA','major','crude product lpg'], ['Northsea Energy','A','major','crude product'], ['Pacific Crown Oil','A','major','crude product chem'],
  ['Gulf National Oil Co','A','noc','crude product lpg'], ['Orinoco Estatal','BB','noc','crude'], ['Vantage Trading','BBB','trader','crude product lpg chem'],
  ['Kestrel Commodities','BBB','trader','crude product dry'], ['Tallmere Energy Trading','BB','trader','crude product'], ['Sino-Coastal Refining','BBB','refiner','crude product'],
  ['Bharat Coast Refineries','BBB','refiner','crude product lpg'], ['Pilbara Iron Ore Ltd','A','miner','dry'], ['Atlantico Minerais','BBB','miner','dry'],
  ['Guinea Bauxite Corp','BB','miner','dry'], ['Harvest Grain Merchants','A','agri','dry'], ['Plains Commodities','BBB','agri','dry'],
  ['Kalimantan Coal Group','BB','miner','dry'], ['Coastal Power India','BB','utility','dry lpg'], ['Tohoku Electric Fuel','A','utility','dry lng'],
  ['Bohai Steel','BBB','steel','dry'], ['Oceanbridge Chartering','BB','operator','dry'], ['Kronos Chemicals','A','chemco','chem'],
  ['Rheinland Petrochemie','A','chemco','chem'], ['Gulf Petrochem Marketing','BBB','chemco','chem lpg'], ['Asia Propane Importers','BBB','trader','lpg'],
  ['Texan NGL Export','BBB','trader','lpg'], ['Petrogas Trading','BB','trader','lpg product'], ['Tokai Gas & Power','AA','utility','lng'],
  ['Atlantic LNG Portfolio','A','portfolio','lng'], ['Qasr LNG Marketing','A','portfolio','lng'], ['EuroGas Supply','BBB','utility','lng'],
  ['Shale Gulf LNG','BBB','portfolio','lng'], ['Nordlys Container Line','A','liner','box'], ['Pacific Orient Lines','BBB','liner','box'],
  ['Hanseo Shipping','BB','liner','box'], ['Mare Nostrum Lines','BBB','liner','box'], ['Andes Feeder Services','BB','liner','box'],
  ['Gulf Box Express','BB','liner','box'],
].map(([name, rating, kind, segs], i) => ({ id: 'C' + i, name, rating, kind, segs: segs.split(' ') }));
SG.RATING_PD = { AA: 0.0005, A: 0.0015, BBB: 0.005, BB: 0.02, B: 0.06 }; // annual default probability in normal markets

// --- Book-derived option sets ---------------------------------------------
// Flags (Ch.1 registration & flagging; Ch.10 genuine link & insurance)
SG.FLAGS = [
  { id: 'MHL', name: 'Marshall Islands', fee: 12, psc: 1.0, crew: 1.0, ins: 1.0, note: 'Open registry, Paris MoU white list' },
  { id: 'LBR', name: 'Liberia', fee: 11, psc: 1.0, crew: 1.0, ins: 1.0, note: 'Open registry, Paris MoU white list' },
  { id: 'PAN', name: 'Panama', fee: 9, psc: 1.3, crew: 1.0, ins: 1.03, note: 'Largest open registry; more PSC attention' },
  { id: 'MLT', name: 'Malta', fee: 16, psc: 0.95, crew: 1.02, ins: 1.0, eu: true, note: 'EU register with tonnage tax' },
  { id: 'CYP', name: 'Cyprus', fee: 15, psc: 1.05, crew: 1.02, ins: 1.0, eu: true, note: 'EU register with tonnage tax' },
  { id: 'SGP', name: 'Singapore', fee: 18, psc: 0.8, crew: 1.03, ins: 0.97, note: 'High-quality register, strong PSC record' },
  { id: 'HKG', name: 'Hong Kong', fee: 16, psc: 0.85, crew: 1.02, ins: 0.98, note: 'High-quality register' },
  { id: 'NIS', name: 'Norway (NIS)', fee: 25, psc: 0.7, crew: 1.06, ins: 0.95, note: 'Second register; top PSC performance' },
  { id: 'GRC', name: 'Greece', fee: 30, psc: 0.9, crew: 1.18, ins: 0.98, eu: true, note: 'National flag; Greek officer requirements' },
  { id: 'TGO', name: 'Togo', fee: 5, psc: 3.0, crew: 0.95, ins: 1.2, black: true, note: 'Paris MoU black list; oil majors refuse' },
];
SG.FLAG = Object.fromEntries(SG.FLAGS.map(f => [f.id, f]));
SG.CLASS_SOC = { iacs: { name: 'IACS member society', cost: 1, psc: 1 }, non: { name: 'Non-IACS society', cost: 0.65, psc: 1.6 } };
// Ship management (Ch.1 outsourcing; Ch.5 technical operations)
SG.MGMT = {
  inhouse: { name: 'In-house', fee: 0, q: null },
  budget:  { name: 'Third-party: budget manager', fee: 280, q: 0.85 },
  standard:{ name: 'Third-party: standard manager', fee: 420, q: 1.0 },
  premium: { name: 'Third-party: premium manager', fee: 620, q: 1.15 },
};
SG.MAINT = { minimal: { name: 'Minimal', cost: 0.6, decay: 1.6 }, standard: { name: 'Planned maintenance', cost: 1, decay: 1 }, enhanced: { name: 'Condition-based maintenance', cost: 1.35, decay: 0.6 } };
// Crew (Ch.4 crew operations)
SG.CREW_SRC = {
  eu:     { name: 'European officers, mixed ratings', cost: 1.35, comp: 1.15 },
  mixed:  { name: 'EU senior officers, Asian juniors', cost: 1.12, comp: 1.06 },
  asia:   { name: 'Filipino/Indian officers', cost: 1.0, comp: 1.0 },
  budget: { name: 'Lowest-cost manning agency', cost: 0.85, comp: 0.8 },
};
SG.CREW_SCHEME = { inhouse: { name: 'In-house crewing department', fee: 0 }, full: { name: 'Full crew management contract', fee: 90 }, agency: { name: 'Manning agency only', fee: 35 } };
SG.SEEMP = { basic: { name: 'Basic SEEMP (compliance)', cost: 0, save: 0 }, monitor: { name: 'Fuel monitoring & trim optimisation', cost: 15, save: 0.03 }, advanced: { name: 'Weather routing & performance analytics', cost: 35, save: 0.06 } };
// Shore departments (Ch.2 organisation; Ch.5 technical structure). salary $000/yr (2020); ships per person
SG.DEPTS = {
  chartering: { name: 'Chartering', salary: 150, per: 8, desc: 'Fixtures, negotiations, cargo coverage' },
  operations: { name: 'Operations', salary: 110, per: 6, desc: 'Voyage instructions, agents, laytime and demurrage claims' },
  technical:  { name: 'Technical', salary: 130, per: 4, desc: 'Superintendents, planned maintenance, dry docks' },
  crewing:    { name: 'Crewing', salary: 90,  per: 8, desc: 'Recruitment, rotation, training, MLC compliance' },
  hsqe:       { name: 'HSQE', salary: 110, per: 10, desc: 'ISM/ISPS, TMSA, vetting, KPIs' },
  finance:    { name: 'Finance & insurance', salary: 120, per: 12, desc: 'Accounts, banking relations, claims' },
};
// Headquarters, chosen when the company is founded. cost: shore overheads against the average; good: what the location is
// strong in (SG.HQ_GOOD). Dearer cities are strong in more fields, and none beats another
// on both cost and strengths. The effects are this game's own estimates.
SG.HQ_GOOD = { chartering: 'chartering', operations: 'operations', technical: 'technical', hsqe: 'safety', crewing: 0, finance: 0 }; // departments get 15% more done there; crewing and finance have effects of their own
SG.HQS = [
  ['CPH', 'Copenhagen', 'Denmark', 55.68, 12.57, 1.09, 'chartering operations hsqe'], ['DXB', 'Dubai', 'United Arab Emirates', 25.2, 55.27, 0.99, 'operations crewing'],
  ['GVA', 'Geneva', 'Switzerland', 46.2, 6.14, 1.07, 'chartering finance'], ['HAM', 'Hamburg', 'Germany', 53.55, 9.99, 1.05, 'technical finance'],
  ['HKG', 'Hong Kong', 'China', 22.3, 114.17, 1.04, 'operations finance'], ['HOU', 'Houston', 'United States', 29.76, -95.37, 0.98, 'chartering'],
  ['LIM', 'Limassol', 'Cyprus', 34.68, 33.04, 0.97, 'technical crewing'], ['LON', 'London', 'United Kingdom', 51.51, -0.13, 1.12, 'chartering operations finance'],
  ['MNL', 'Manila', 'Philippines', 14.6, 120.98, 0.88, 'crewing'], ['BOM', 'Mumbai', 'India', 19.08, 72.88, 0.9, 'technical'],
  ['NYC', 'New York', 'United States', 40.71, -74.01, 1.06, 'hsqe finance'], ['OSL', 'Oslo', 'Norway', 59.91, 10.75, 1.1, 'chartering hsqe finance'],
  ['PIR', 'Piraeus', 'Greece', 37.94, 23.65, 1.0, 'chartering technical'], ['SHA', 'Shanghai', 'China', 31.23, 121.47, 0.95, 'operations'],
  ['SIN', 'Singapore', 'Singapore', 1.29, 103.85, 1.08, 'operations technical finance'], ['TYO', 'Tokyo', 'Japan', 35.68, 139.77, 1.03, 'technical hsqe'],
].map(([id, name, land, lat, lon, cost, good]) => ({ id, name, land, lat, lon, cost, good: good.split(' '), full: name === land ? name : name + ', ' + land }));
SG.HQ = Object.fromEntries(SG.HQS.map(h => [h.id, h]));
// what a location means for the company, in words
SG.hqText = h => {
  const d = Math.round((h.cost - 1) * 100), dep = h.good.map(k => SG.HQ_GOOD[k]).filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1');
  return `Office costs are ${d ? `${Math.abs(d)}% ${d > 0 ? 'above' : 'below'} average` : 'average'}.${dep ? ` Your ${dep} staff do the work of 15% more people.` : ''}${h.good.includes('finance') ? ' Banks ask for 0.1 points less margin.' : ''}${h.good.includes('crewing') ? ' Crews on ships you manage in-house are 2% more competent.' : ''}`;
};
// Insurance (Ch.10 marine insurance)
SG.DEDUCT = { 150: 0.0026, 300: 0.0020, 600: 0.0015 }; // H&M deductible $000 -> annual premium rate on insured value
SG.PANDI = { ig: { name: 'International Group P&I club', rate: 26.8 }, fixed: { name: 'Fixed-premium P&I', rate: 19 } };
// P&I premium of a ship, $ a year in 2020 money: large ships pay far less per ton than small ones
SG.piYear = (c, k) => SG.PANDI[k].rate * 1000 * Math.pow(c.gt / 1000, 0.3);
// all running costs of a new ship under a standard manager, $ a day in 2020 money; nb: her newbuilding price then, $m. She is insured for what she is worth in mid-life.
SG.runDay = (c, nb) => c.opex + SG.MGMT.standard.fee + (SG.FLAGS[0].fee * 1000 + SG.DEDUCT[300] * 0.6 * nb * 1e6 + SG.piYear(c, 'ig')) / 365;
// Shipyards
SG.YARDS = {
  CN: { name: 'China', price: 0.92, lead: 6, quality: 0.92, eca: 'China Exim' },
  KR: { name: 'South Korea', price: 1.0, lead: 0, quality: 1.0, eca: 'KEXIM' },
  JP: { name: 'Japan', price: 1.05, lead: 3, quality: 1.06, eca: 'JBIC' },
};
SG.SHIP_NAMES = ['Aegean','Boreas','Calypso','Delphi','Eos','Galene','Halcyon','Ionian','Kestrel','Lyra','Meltemi','Nereid','Orion','Pelagos','Riviera','Sirius','Thetis','Ursa','Vega','Zephyr',
  'Atlas','Bellatrix','Cassiopeia','Draco','Electra','Fornax','Gemini','Hydra','Indus','Juno','Kallisto','Lumen','Maia','Nova','Oceanus','Perseus','Rhea','Selene','Triton','Ventus',
  'Albatross','Cormorant','Petrel','Shearwater','Tern','Gannet','Skua','Fulmar','Puffin','Osprey','Merlin','Harrier','Condor','Falcon','Heron','Ibis','Kittiwake','Plover','Sandpiper','Swift'];
