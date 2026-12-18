// Cargo and bunker markets: prices, regional price points, forward curves, options, and supply, demand and stocks.
// History (2000-2025) uses approximate annual averages from public statistics with a monthly shape; levels are indicative.
// Afterwards prices are simulated: they drift around a long-run level, follow the world economy and react to world events. Oil and oil products
// are tied to the game's bunker prices, so fuel and cargo always tell the same story. Stocks are high when prices are low and the
// other way round, and supply minus demand is always exactly what goes into stock.
// Nothing is stored: everything is worked out from the game's seed, the calendar, the bunker history and the event log.
(function () {
const SG = window.SG, M = SG.Market, X = SG.Routes, C = SG.Cargo = {}, clamp = SG.clamp, NM = SG.NM, Y0 = SG.Y0;

// ---------- products ----------
// h annual price 2000-2025 · lr long-run price in 2020 money (or r: long-run ratio to crude, per tonne) · vol yearly volatility · rho/sig monthly drift
// be reaction to the world economy · el share of demand a 100% price move is worth · dem yearly demand at given years · g growth · st normal stocks in days · kp how far stocks move
// sp, sd: seasons of price and demand (Jan-Dec, %) · opt: L listed options, T thinly traded, O broker indications only · sk skew of implied volatility
// marks: regional price points [id, name, regions, annual history or null, ratio to the main price, share of the main price's moves, own monthly noise]
const OIL = { 2008: [.94, .97, 1.06, 1.12, 1.26, 1.36, 1.37, 1.16, 1, .74, .54, .42], 2009: [.7, .7, .75, .82, .93, 1.11, 1.05, 1.18, 1.1, 1.18, 1.24, 1.2], 2014: [1.09, 1.1, 1.09, 1.09, 1.11, 1.13, 1.08, 1.03, .98, .88, .8, .63], 2015: [.91, 1.1, 1.07, 1.13, 1.22, 1.17, 1.08, .89, .91, .92, .85, .73],
  2016: [.7, .73, .87, .95, 1.07, 1.1, 1.03, 1.05, 1.06, 1.13, 1.03, 1.22], 2018: [.97, .92, .93, 1.01, 1.08, 1.05, 1.04, 1.02, 1.1, 1.14, .92, .8], 2020: [1.53, 1.33, .76, .44, .7, .96, 1.03, 1.07, .98, .96, 1.02, 1.2], 2022: [.86, .96, 1.17, 1.04, 1.12, 1.22, 1.11, .99, .89, .92, .9, .8] };
const CRUDE = [28.5, 24.4, 25, 28.8, 38.3, 54.5, 65.1, 72.4, 97.3, 61.7, 79.5, 111.3, 111.7, 108.7, 99, 52.4, 43.7, 54.2, 71.3, 64.3, 41.8, 70.9, 100.9, 82.5, 80.5, 69];
const crk = (a, bbl) => CRUDE.map((c, i) => (c + a[i]) * bbl);
const PR = {
  crude: { n: 'Crude oil', u: '$/bbl', per: 7.33, dp: 2, main: 'North Sea (Brent)', reg: ['nwe', 'med', 'waf'], h: CRUDE, sh: OIL, vol: .34, rho: .8, sig: .02, el: .12, dem: { 2000: 77, 2005: 84.7, 2008: 86.6, 2010: 88.5, 2015: 95, 2019: 100.5, 2020: 91.5, 2021: 97.5, 2023: 102, 2025: 104.3 }, g: .006, qu: 'mb/d', st: 60, kp: .14, sd: [-.5, 0, -.5, -1, -.5, .5, 1, 1, .5, 0, 0, .5], opt: 'L', sk: -.25,
    marks: [['dubai', 'Middle East (Dubai)', ['meg', 'ind'], [26.2, 22.8, 23.7, 26.8, 33.7, 49.4, 61.5, 68.2, 94.3, 61.4, 78.1, 106, 109, 105.5, 96.6, 51.2, 41.4, 53.2, 69.5, 63.5, 42.3, 69.4, 96.4, 82, 79.6, 69.2], .975, 1, .012], ['wti', 'US Gulf (WTI)', ['usg', 'sam'], [30.4, 26, 26.2, 31.1, 41.5, 56.6, 66, 72.3, 99.7, 62, 79.5, 94.9, 94.1, 98, 93.2, 48.7, 43.3, 50.8, 65.2, 57, 39.2, 68.1, 94.9, 77.6, 75.7, 65], .945, 1, .015]],
    ex: { 'Saudi Arabia': 15, Russia: 11, 'United States': 10, Iraq: 8, 'UAE': 7, Canada: 9, Brazil: 4, Nigeria: 4, Other: 32 }, im: { China: 25, Europe: 21, India: 11, 'United States': 14, 'South Korea': 6, Japan: 5, Other: 18 } },
  naphtha: { n: 'Naphtha', u: '$/t', per: 1, dp: 0, main: 'Japan', reg: ['nea', 'sea'], h: crk([2, 0, 0, 2, 4, 3, 3, 6, -3, 0, 3, 1, -4, -3, -4, 1, 1, 1, -2, -6, -1, 0, -12, -10, -7, -6], 8.9), sh: OIL, r: 8.3, vol: .34, rho: .88, sig: .035, be: 2, el: .2, dem: { 2000: 4.5, 2010: 5.7, 2020: 6.3, 2025: 7 }, g: .015, qu: 'mb/d', st: 28, kp: .25, opt: 'O', sk: -.2,
    marks: [['ag', 'Middle East Gulf', ['meg'], null, .945, 1, .012], ['nwe', 'North-West Europe', ['nwe', 'med'], null, .965, 1, .015]], ex: { 'Middle East': 38, Russia: 16, Europe: 14, India: 9, Other: 23 }, im: { 'South Korea': 24, Japan: 15, China: 14, Taiwan: 13, Europe: 12, Other: 22 } },
  gasoline: { n: 'Gasoline', u: '$/t', per: 1, dp: 0, main: 'North-West Europe', reg: ['nwe', 'med'], h: crk([7, 6, 5, 7, 10, 12, 13, 13, 5, 8, 9, 9, 14, 11, 13, 18, 13, 13, 9, 8, 5, 13, 20, 18, 14, 14], 8.35), sh: OIL, r: 9.9, vol: .36, rho: .85, sig: .04, be: 1, el: .12, dem: { 2000: 20.5, 2010: 22.5, 2019: 26.5, 2020: 23.6, 2025: 27.6 }, g: .002, qu: 'mb/d', st: 29, kp: .2, sp: [-5, -3, 1, 5, 7, 6, 4, 3, 0, -4, -6, -6], sd: [-4, -3, -1, 0, 2, 3, 4, 4, 1, 0, -2, -2], opt: 'L', sk: -.15,
    marks: [['ny', 'New York', ['use', 'usg'], null, 1.06, 1, .025]], ex: { Europe: 33, 'United States': 17, India: 9, 'Middle East': 10, Singapore: 8, Other: 23 }, im: { 'United States': 13, Mexico: 11, 'West Africa': 12, Indonesia: 8, Australia: 4, Other: 52 } },
  diesel: { n: 'Diesel and gasoil', u: '$/t', per: 1, dp: 0, main: 'North-West Europe', reg: ['nwe', 'med'], h: crk([7, 5, 4, 6, 8, 14, 15, 16, 26, 9, 12, 17, 19, 17, 16, 15, 10, 13, 15, 16, 7, 9, 38, 28, 18, 20], 7.45), sh: OIL, r: 9.45, vol: .35, rho: .86, sig: .035, be: 3, el: .12, dem: { 2000: 20.8, 2010: 25, 2019: 28.5, 2020: 26.6, 2025: 28.6 }, g: .003, qu: 'mb/d', st: 30, kp: .25, sp: [3, 2, 0, -2, -3, -3, -2, 0, 2, 3, 3, 3], sd: [1, 1, 1, -1, -1, 0, 0, 0, 1, 1, 0, 0], opt: 'L', sk: -.1,
    marks: [['ag', 'Middle East Gulf', ['meg', 'ind'], null, .945, 1, .015], ['usg', 'US Gulf', ['usg', 'use'], null, .95, 1, .02], ['sin', 'Singapore', ['sea', 'nea', 'aus'], null, .965, 1, .015], ['afr', 'East Africa, delivered', ['saf'], null, 1, 1, .015], ['bra', 'Brazil, delivered', ['sam'], null, 1.035, 1, .015]], ex: { 'Middle East': 24, 'United States': 17, Russia: 13, India: 9, Europe: 10, Other: 27 }, im: { Europe: 24, Africa: 17, 'Latin America': 19, Australia: 8, Other: 32 } },
  jet: { n: 'Jet fuel', u: '$/t', per: 1, dp: 0, main: 'Singapore', reg: ['sea', 'nea', 'aus'], h: crk([8, 5, 4, 6, 11, 17, 17, 18, 27, 8, 13, 19, 20, 18, 17, 14, 10, 12, 15, 15, 3, 8, 35, 27, 17, 17], 7.9), sh: OIL, r: 9.7, vol: .36, rho: .86, sig: .035, be: 4, el: .12, dem: { 2000: 6.5, 2010: 6.6, 2019: 7.9, 2020: 4.7, 2021: 5.2, 2022: 6.3, 2025: 7.8 }, g: .012, qu: 'mb/d', st: 27, kp: .25, sd: [-3, -3, -1, 0, 1, 3, 4, 4, 1, 0, -3, -3], opt: 'O', sk: -.15,
    marks: [['kor', 'South Korea, loaded', [], null, .96, 1, .01], ['nwe', 'North-West Europe', ['nwe', 'med'], null, 1.035, 1, .015]], ex: { 'South Korea': 16, 'Middle East': 28, China: 14, India: 9, Other: 33 }, im: { Europe: 27, 'United States': 8, Singapore: 9, Australia: 9, Other: 47 } },
  iron: { n: 'Iron ore (62% Fe)', u: '$/t', per: 1, dp: 1, main: 'China, delivered', reg: ['nea'], h: [29, 30, 29, 32, 38, 65, 69, 123, 156, 80, 146, 168, 129, 135, 97, 56, 58, 72, 70, 94, 109, 162, 121, 121, 109, 101], lr: 85, vol: .34, rho: .95, sig: .07, be: 9, el: .12, dem: { 2000: 450, 2005: 660, 2008: 840, 2010: 990, 2013: 1190, 2015: 1365, 2018: 1475, 2020: 1500, 2022: 1480, 2025: 1590 }, g: .006, qu: 'Mt a year', st: 33, kp: .4, sd: [-5, -7, 0, 1, 2, 2, 1, 1, 1, 1, 1, 2], opt: 'L', sk: -.1,
    sh: { 2008: [1.2, 1.2, 1.25, 1.25, 1.25, 1.2, 1.15, 1.1, .9, .55, .4, .45], 2014: [1.32, 1.25, 1.15, 1.18, 1.04, .96, .99, .96, .85, .83, .77, .7], 2021: [1.05, 1.01, 1.04, 1.11, 1.28, 1.32, 1.32, 1, .77, .76, .6, .72] }, ex: { Australia: 57, Brazil: 24, 'South Africa': 4, Canada: 4, Other: 11 }, im: { China: 75, Japan: 6, 'South Korea': 5, Europe: 5, Other: 9 } },
  coal: { n: 'Steam coal', u: '$/t', per: 1, dp: 1, main: 'Newcastle (Australia)', reg: ['aus'], h: [26.3, 32.3, 25.3, 26.1, 52.9, 47.6, 49.1, 65.7, 127.1, 71.8, 99, 121.4, 96.4, 84.6, 70.1, 57.5, 65.9, 88.5, 107, 77.9, 60.8, 138.1, 344.9, 172.8, 134.8, 105], lr: 85, vol: .36, rho: .95, sig: .07, be: 6, el: .15, dem: { 2000: 520, 2005: 680, 2010: 930, 2013: 1180, 2015: 1140, 2019: 1290, 2020: 1165, 2022: 1230, 2024: 1370, 2025: 1310 }, g: -.008, qu: 'Mt a year', st: 24, kp: .35, sp: [4, 2, -2, -5, -4, -1, 2, 2, 0, 0, 1, 3], sd: [3, -1, -3, -5, -2, 1, 4, 3, 0, -2, 0, 4], opt: 'T', sk: .25,
    sh: { 2008: [.72, 1, .93, .97, 1.05, 1.26, 1.42, 1.25, 1.18, .85, .72, .62], 2021: [.63, .63, .69, .67, .78, .94, 1.1, 1.22, 1.34, 1.6, 1.14, 1.22], 2022: [.57, .64, .87, .88, 1.08, 1.1, 1.2, 1.21, 1.25, 1.15, 1, 1.1] },
    marks: [['rb', 'Richards Bay (South Africa)', ['saf'], [27, 34, 26, 30, 55, 46, 51, 63, 121, 65, 92, 116, 93, 80, 72, 57, 64, 84, 98, 72, 65, 120, 270, 121, 105, 90], .88, 1, .03], ['ind', 'Indonesia', ['sea'], null, .62, .85, .02], ['col', 'Puerto Bolivar (Colombia)', ['usg'], null, .76, 1, .03], ['ara', 'Rotterdam, delivered', ['nwe'], [36, 39, 32, 43, 72, 61, 64, 87, 147, 70, 93, 122, 93, 82, 75, 57, 60, 84, 92, 61, 50, 121, 290, 129, 112, 102], .97, 1, .035]], ex: { Indonesia: 37, Australia: 26, Russia: 14, 'South Africa': 6, Colombia: 4, 'United States': 6, Other: 7 }, im: { China: 33, India: 17, Japan: 11, 'South Korea': 8, Europe: 4, 'South-East Asia': 13, Other: 14 } },
  baux: { n: 'Bauxite', u: '$/t', per: 1, dp: 1, main: 'China, delivered', reg: ['nea'], h: [26, 26, 26, 27, 28, 30, 32, 34, 36, 35, 38, 42, 46, 50, 52, 50, 48, 50, 53, 52, 45, 49, 62, 66, 75, 77], lr: 56, vol: .17, rho: .95, sig: .03, be: 3, el: .15, dem: { 2000: 32, 2005: 42, 2010: 62, 2015: 88, 2020: 130, 2025: 220 }, g: .03, qu: 'Mt a year', st: 40, kp: .5, sd: [2, 3, 4, 4, 3, 0, -4, -7, -6, -1, 1, 2], opt: 'O', sk: 0, ex: { Guinea: 66, Australia: 22, Other: 12 }, im: { China: 84, Other: 16 } },
  wheat: { n: 'Wheat', u: '$/t', per: 1, dp: 0, main: 'US Gulf (hard wheat)', reg: ['usg'], h: [114, 127, 148, 146, 157, 152, 192, 255, 326, 224, 224, 316, 313, 312, 285, 204, 167, 174, 210, 202, 232, 315, 430, 340, 270, 238], lr: 215, vol: .29, rho: .94, sig: .055, be: 1, el: .3, dem: { 2000: 102, 2005: 113, 2010: 132, 2015: 172, 2020: 200, 2022: 215, 2025: 208 }, g: .014, qu: 'Mt a year', st: 120, kp: .4, sp: [2, 2, 2, 2, 1, -2, -4, -4, -1, 0, 1, 1], sd: [-2, -3, -3, -5, -6, -3, 5, 8, 8, 4, 0, -3], opt: 'L', sk: .35,
    sh: { 2008: [1.13, 1.3, 1.35, 1.11, 1, 1.07, 1, 1.01, .9, .73, .7, .68], 2022: [.87, .91, 1.13, 1.15, 1.21, 1.07, .89, .9, .97, 1.02, .98, .9] }, marks: [['bs', 'Black Sea', ['med'], null, .92, 1, .02], ['pnw', 'Vancouver', ['naw'], null, 1.03, 1, .015], ['egy', 'Egypt, delivered', [], null, .99, 1, .02]], ex: { Russia: 21, 'European Union': 15, Canada: 12, Australia: 11, 'United States': 11, Ukraine: 8, Other: 22 }, im: { Egypt: 6, Indonesia: 6, Turkey: 4, China: 4, Algeria: 4, Other: 76 } },
  corn: { n: 'Corn and feed grain', u: '$/t', per: 1, dp: 0, main: 'US Gulf', reg: ['usg'], h: [88.5, 89.6, 99.3, 105.4, 111.8, 98.7, 121.9, 163.7, 223.1, 165.5, 185.9, 291.7, 298.4, 259.4, 192.9, 169.8, 159.2, 154.5, 164.4, 170.1, 165.5, 259.5, 318.8, 252.7, 190.6, 203], lr: 170, vol: .28, rho: .94, sig: .055, be: 1, el: .3, dem: { 2000: 76, 2005: 81, 2010: 92, 2015: 135, 2020: 182, 2025: 190 }, g: .018, qu: 'Mt a year', st: 88, kp: .45, sp: [0, 1, 2, 3, 4, 3, 1, -3, -4, -4, -2, -1], sd: [0, 2, 3, 2, 1, -1, -2, -2, -2, -1, 0, 0], opt: 'L', sk: .35,
    marks: [['bra', 'Brazil', ['sam'], null, .98, 1, .02], ['asia', 'China and Korea, delivered', ['nea'], null, 1.2, .9, .015]], ex: { 'United States': 33, Brazil: 24, Argentina: 17, Ukraine: 13, Other: 13 }, im: { Mexico: 12, Japan: 8, 'South Korea': 6, 'European Union': 10, China: 5, Other: 59 } },
  soy: { n: 'Soybeans', u: '$/t', per: 1, dp: 0, main: 'Brazil', reg: ['sam'], h: [212, 196, 213, 264, 306, 275, 269, 384, 523, 437, 450, 541, 591, 538, 492, 390, 406, 393, 394, 369, 407, 583, 675, 598, 462, 425], lr: 395, vol: .22, rho: .94, sig: .045, be: 1.5, el: .3, dem: { 2000: 54, 2005: 64, 2010: 92, 2015: 132, 2020: 165, 2025: 183 }, g: .022, qu: 'Mt a year', st: 95, kp: .45, sp: [1, -1, -3, -3, -1, 1, 2, 2, 1, 0, 0, 1], sd: [-14, -10, 6, 14, 14, 10, 5, 0, -6, -6, -5, -8], opt: 'L', sk: .25,
    marks: [['usg', 'US Gulf', ['usg'], null, 1.01, 1, .015], ['chn', 'China, delivered', ['nea'], null, 1.1, .95, .012]], ex: { Brazil: 58, 'United States': 27, Paraguay: 4, Argentina: 3, Other: 8 }, im: { China: 60, 'European Union': 8, Mexico: 4, Other: 28 } },
  sugar: { n: 'Raw sugar', u: '$/t', per: 1, dp: 0, main: 'Brazil', reg: ['sam'], h: [180, 190, 152, 156, 158, 218, 326, 222, 282, 400, 469, 573, 475, 390, 375, 296, 398, 353, 276, 280, 284, 390, 408, 520, 445, 375], lr: 330, vol: .3, rho: .94, sig: .06, be: 1, el: .25, dem: { 2000: 40, 2010: 52, 2020: 62, 2025: 64 }, g: .012, qu: 'Mt a year', st: 130, kp: .35, sp: [3, 3, 1, -2, -3, -3, -2, -2, 0, 1, 2, 2], opt: 'L', sk: .25, marks: [['chn', 'China, delivered', ['nea'], null, 1.13, .95, .015], ['eur', 'North-West Europe, delivered', ['nwe'], null, 1.11, .95, .015]], ex: { Brazil: 52, Thailand: 9, Australia: 6, India: 5, Other: 28 }, im: { Indonesia: 9, China: 8, 'United States': 5, Bangladesh: 4, Other: 74 } },
  steel: { n: 'Steel (hot-rolled coil)', u: '$/t', per: 1, dp: 0, main: 'China, loaded', reg: ['nea'], h: [280, 215, 250, 330, 520, 500, 520, 570, 830, 480, 600, 680, 590, 550, 520, 340, 400, 520, 580, 490, 500, 870, 690, 570, 520, 470], lr: 460, vol: .22, rho: .95, sig: .05, be: 9, el: .25, dem: { 2000: 305, 2007: 440, 2009: 325, 2015: 460, 2020: 400, 2025: 450 }, g: .006, qu: 'Mt a year', st: 35, kp: .4, opt: 'T', sk: 0, marks: [['sea', 'South-East Asia, delivered', ['sea'], null, 1.06, .95, .015]], ex: { China: 25, Japan: 7, 'South Korea': 6, 'European Union': 6, Turkey: 4, Other: 52 }, im: { 'European Union': 10, 'United States': 6, 'South-East Asia': 17, Other: 67 } },
  urea: { n: 'Fertiliser (urea)', u: '$/t', per: 1, dp: 0, main: 'Middle East and US Gulf', reg: ['meg', 'usg'], h: [101, 95, 94, 139, 175, 219, 223, 309, 493, 250, 289, 421, 405, 340, 316, 273, 194, 214, 249, 245, 229, 483, 700, 358, 338, 430], lr: 290, vol: .36, rho: .93, sig: .075, be: 1, el: .25, dem: { 2000: 110, 2010: 140, 2020: 185, 2025: 200 }, g: .013, qu: 'Mt a year', st: 45, kp: .4, sp: [2, 3, 3, 1, -2, -3, -2, 0, 1, 1, 0, 0], opt: 'T', sk: .3, marks: [['bra', 'Brazil, delivered', ['sam'], null, 1.07, 1, .02]], ex: { Russia: 18, 'Middle East': 22, China: 9, 'North Africa': 11, Other: 40 }, im: { Brazil: 17, India: 14, 'United States': 9, 'European Union': 12, Other: 48 } },
  lpg: { n: 'LPG (propane)', u: '$/t', per: 1, dp: 0, main: 'Middle East contract', reg: ['meg'], h: [295, 250, 245, 285, 340, 430, 500, 610, 770, 500, 710, 830, 915, 860, 790, 420, 320, 465, 540, 435, 400, 650, 735, 580, 610, 560], lr: 455, vol: .36, rho: .93, sig: .065, be: 4, cr: .5, el: .22, dem: { 2000: 48, 2010: 57, 2015: 82, 2020: 105, 2025: 131 }, g: .025, qu: 'Mt a year', st: 24, kp: .35, sp: [7, 4, -1, -5, -6, -6, -5, -3, 1, 4, 5, 5], sd: [3, 1, -1, -3, -2, 0, 0, 0, 0, 0, 1, 2], opt: 'L', sk: .1,
    marks: [['us', 'US Gulf', ['usg'], [310, 250, 215, 300, 385, 475, 525, 630, 735, 440, 605, 760, 520, 520, 540, 235, 250, 395, 460, 280, 240, 545, 575, 370, 405, 400], .7, .9, .035], ['fe', 'Far East, delivered', ['nea'], null, 1.1, .95, .015], ['ind', 'India, delivered', ['ind'], null, 1.06, .98, .012], ['nwe', 'North-West Europe, delivered', ['nwe'], null, .95, .95, .025]], ex: { 'United States': 48, 'Middle East': 35, Other: 17 }, im: { China: 27, India: 16, Japan: 8, 'South Korea': 7, Europe: 14, Other: 28 } },
  lng: { n: 'LNG', u: '$/MMBtu', per: 52, dp: 2, main: 'North-East Asia, delivered', reg: ['nea', 'ind'], h: [4.7, 4.6, 4.3, 4.8, 5.2, 6, 7.1, 7.7, 12.5, 5.5, 7.7, 14, 15.1, 16.6, 13.9, 7.5, 5.7, 7.1, 9.8, 5.5, 4.4, 18.5, 34, 14, 12, 12.3], lr: 9.6, vol: .62, rho: .92, sig: .12, be: 4, el: .16, dem: { 2000: 103, 2005: 142, 2010: 223, 2015: 245, 2019: 355, 2020: 356, 2021: 372, 2022: 389, 2024: 407, 2025: 425 }, g: .035, qu: 'Mt a year', st: 46, kp: .3, sp: [14, 8, -4, -13, -13, -9, -4, 0, 2, 4, 7, 10], sd: [9, 4, 1, -5, -6, -5, -2, -1, -3, -1, 3, 7], ss: [-12, -18, -20, -14, -6, 2, 9, 15, 18, 17, 8, 1], opt: 'L', sk: .45,
    sh: { 2021: [.6, .38, .35, .42, .5, .62, .75, .9, 1.2, 1.75, 1.8, 2.1], 2022: [.83, .8, 1.15, .95, .7, .78, 1.2, 1.65, 1.4, .95, .78, .95] },
    marks: [['ttf', 'North-West Europe (TTF)', ['nwe', 'med'], [2.7, 3.5, 3, 3.9, 4.3, 6.3, 7.8, 6, 11.5, 5, 6.6, 9.3, 9.5, 10.6, 8.2, 6.5, 4.6, 5.7, 7.9, 4.5, 3.2, 16, 38, 13, 11, 12], .93, .95, .05], ['hh', 'US Gulf (Henry Hub pipeline gas)', ['usg'], [4.3, 4, 3.4, 5.5, 5.9, 8.8, 6.7, 7, 8.9, 3.9, 4.4, 4, 2.75, 3.7, 4.4, 2.6, 2.5, 3, 3.15, 2.6, 2, 3.9, 6.4, 2.5, 2.2, 3.5], .33, .3, .08]], ex: { 'United States': 25, Qatar: 19, Australia: 19, Russia: 7, Malaysia: 6, Nigeria: 4, Other: 20 }, im: { China: 17, Japan: 15, 'South Korea': 11, Europe: 28, India: 6, Other: 23 } },
  ammonia: { n: 'Ammonia', u: '$/t', per: 1, dp: 0, main: 'Middle East and US Gulf', reg: ['meg', 'usg'], h: [170, 145, 135, 215, 270, 295, 300, 310, 550, 250, 380, 520, 560, 500, 500, 430, 250, 270, 310, 235, 210, 580, 1150, 430, 430, 480], lr: 360, vol: .36, rho: .93, sig: .08, be: 2, el: .25, dem: { 2000: 14, 2010: 18.5, 2020: 18, 2025: 17 }, g: .04, qu: 'Mt a year', st: 25, kp: .35, opt: 'O', sk: .3, marks: [['eur', 'North-West Europe, delivered', ['nwe'], null, 1.22, 1, .025], ['afr', 'East Africa, delivered', ['saf'], null, 1.2, 1, .02]], ex: { 'Saudi Arabia': 16, Trinidad: 18, Indonesia: 11, Algeria: 7, Other: 48 }, im: { 'European Union': 22, India: 15, Morocco: 12, 'United States': 10, Other: 41 } },
  methanol: { n: 'Methanol', u: '$/t', per: 1, dp: 0, main: 'China, delivered', reg: ['nea', 'ind'], h: [160, 170, 165, 235, 250, 270, 350, 400, 400, 215, 300, 370, 370, 440, 420, 310, 260, 350, 400, 290, 230, 390, 370, 300, 330, 310], lr: 290, vol: .28, rho: .93, sig: .06, be: 5, cr: .3, el: .25, dem: { 2000: 30, 2010: 48, 2020: 102, 2025: 118 }, g: .03, qu: 'Mt a year', st: 22, kp: .4, opt: 'T', sk: .1, marks: [['us', 'US Gulf', ['usg'], null, .97, .9, .03], ['eur', 'North-West Europe, delivered', ['nwe'], null, 1.2, .9, .025], ['ag', 'Middle East Gulf', ['meg'], null, .85, 1, .015]], ex: { Iran: 24, 'Saudi Arabia': 13, Trinidad: 13, 'United States': 14, Oman: 8, Other: 28 }, im: { China: 37, Europe: 22, India: 8, 'South Korea': 6, Other: 27 } },
  styrene: { n: 'Styrene', u: '$/t', per: 1, dp: 0, main: 'US Gulf', reg: ['usg'], h: [700, 500, 650, 700, 1050, 1100, 1150, 1300, 1300, 950, 1200, 1450, 1500, 1700, 1550, 1100, 1050, 1200, 1350, 1000, 750, 1200, 1250, 1050, 1100, 930], lr: 960, vol: .27, rho: .92, sig: .05, be: 7, cr: .6, el: .3, dem: { 2000: 21, 2010: 26, 2020: 31, 2025: 33 }, g: .015, qu: 'Mt a year', st: 20, kp: .4, opt: 'T', sk: 0, marks: [['asia', 'Korea and China, delivered', ['nea'], null, 1.09, .95, .03]], ex: { 'United States': 24, 'Saudi Arabia': 17, 'South Korea': 12, Other: 47 }, im: { China: 14, Mexico: 11, Turkey: 9, Other: 66 } },
  meg: { n: 'Glycol (MEG)', u: '$/t', per: 1, dp: 0, main: 'China, delivered', reg: ['nea'], h: [520, 440, 440, 650, 900, 870, 860, 1100, 1000, 640, 880, 1180, 1040, 1060, 930, 780, 660, 840, 920, 580, 460, 680, 610, 480, 540, 510], lr: 530, vol: .25, rho: .93, sig: .05, be: 6, cr: .5, el: .3, dem: { 2000: 14, 2010: 20, 2020: 29, 2025: 36 }, g: .03, qu: 'Mt a year', st: 26, kp: .4, opt: 'T', sk: 0, marks: [['ag', 'Middle East Gulf', ['meg'], null, .93, 1, .012], ['eur', 'North-West Europe, delivered', ['nwe'], null, 1.17, .95, .025]], ex: { 'Saudi Arabia': 42, 'United States': 18, Kuwait: 6, Other: 34 }, im: { China: 52, Europe: 10, India: 6, Other: 32 } },
  px: { n: 'Aromatics (paraxylene)', u: '$/t', per: 1, dp: 0, main: 'Korea, loaded', reg: ['nea'], h: [470, 420, 420, 600, 800, 900, 1100, 1120, 1150, 950, 1050, 1500, 1480, 1480, 1230, 830, 780, 840, 1060, 900, 580, 860, 1100, 1030, 980, 840], lr: 800, vol: .25, rho: .92, sig: .045, be: 5, cr: .7, el: .3, dem: { 2000: 16, 2010: 30, 2020: 48, 2025: 60 }, g: .03, qu: 'Mt a year', st: 21, kp: .4, opt: 'T', sk: 0, marks: [['sin', 'South-East Asia, delivered', ['sea'], null, 1.055, 1, .012]], ex: { 'South Korea': 30, Japan: 14, 'South-East Asia': 16, Other: 40 }, im: { China: 58, Taiwan: 8, Other: 34 } },
  palm: { n: 'Palm and vegetable oils', u: '$/t', per: 1, dp: 0, main: 'Malaysia and Indonesia', reg: ['sea'], h: [310, 286, 390, 443, 471, 422, 478, 780, 949, 683, 901, 1125, 999, 857, 821, 623, 700, 715, 567, 523, 752, 1131, 1276, 886, 963, 1010], lr: 760, vol: .32, rho: .94, sig: .06, be: 1.5, cr: .2, el: .25, dem: { 2000: 22, 2010: 46, 2020: 73, 2025: 79 }, g: .02, qu: 'Mt a year', st: 50, kp: .4, sp: [3, 3, 3, 2, 0, -2, -3, -3, -3, -1, 0, 1], opt: 'L', sk: .25, marks: [['chn', 'China, delivered', ['nea'], null, 1.06, 1, .012], ['eur', 'Rotterdam', ['nwe'], null, 1.1, .95, .015], ['med', 'Mediterranean, delivered', ['med'], null, 1.19, .95, .015]], ex: { Indonesia: 55, Malaysia: 32, Other: 13 }, im: { India: 18, China: 10, 'European Union': 10, Pakistan: 6, Other: 56 } },
  // bunkers: the prices your ships pay; world averages with a hub table
  vlsfo: { n: 'VLSFO 0.5% S', bunk: 1, u: '$/t', per: 1, dp: 0, main: 'World average', g0: 'vlsfo', lr: 433, vol: .33, rho: .94, sig: .065, el: .2, dem: { 2019: 12, 2020: 118, 2025: 122 }, g: .008, qu: 'Mt a year', st: 22, kp: .3, opt: 'O', sk: -.15 },
  hsfo: { n: 'HSFO 3.5% S', bunk: 1, u: '$/t', per: 1, dp: 0, main: 'World average', g0: 'hsfo', lr: 342, vol: .37, rho: .94, sig: .07, el: .2, dem: { 2000: 148, 2008: 200, 2012: 182, 2019: 170, 2020: 58, 2025: 82 }, g: .012, qu: 'Mt a year', st: 24, kp: .3, opt: 'O', sk: -.15 },
  mgo: { n: 'Marine gasoil', bunk: 1, u: '$/t', per: 1, dp: 0, main: 'World average', g0: 'mgo', lr: 606, vol: .33, rho: .94, sig: .065, el: .2, dem: { 2000: 27, 2014: 32, 2015: 40, 2019: 42, 2025: 30 }, g: .004, qu: 'Mt a year', st: 26, kp: .25, opt: 'O', sk: -.15 },
};
for (const k in PR) PR[k].id = k;
for (const k of ['iron', 'coal', 'baux', 'wheat', 'corn', 'soy', 'sugar', 'steel', 'lpg', 'lng', 'ammonia', 'palm']) PR[k].trade = 1; // supply and demand are world trade, not world output
const SEGOF = { lpg: 'lpg', ammonia: 'lpg', lng: 'lng', palm: 'chem' }; for (const k of ['iron', 'coal', 'baux', 'wheat', 'corn', 'soy', 'sugar', 'steel']) SEGOF[k] = 'dry'; // the ships that carry them
C.PR = PR; C.BUNKERS = ['vlsfo', 'hsfo', 'mgo'];
// which product a voyage cargo is (null: mixed parcels without a quoted price)
const BY = { 'iron ore': 'iron', bauxite: 'baux', coal: 'coal', soybeans: 'soy', sugar: 'sugar', wheat: 'wheat', corn: 'corn', steel: 'steel', fertiliser: 'urea', crude: 'crude', naphtha: 'naphtha', 'jet/diesel': 'diesel', diesel: 'diesel', gasoil: 'diesel', 'fuel oil': 'hsfo', gasoline: 'gasoline', 'jet fuel': 'jet', methanol: 'methanol', styrene: 'styrene', MEG: 'meg', 'palm oil': 'palm', aromatics: 'px', 'vegetable oils': 'palm', LPG: 'lpg', ammonia: 'ammonia', LNG: 'lng' };
C.of = (cargo, load) => cargo === 'grain' ? (load === 'VAN' ? 'wheat' : 'corn') : BY[cargo] || null;
// products of a segment, in the order of the trade's size
C.list = (G, seg) => { const o = []; for (const r of X.list(G, seg)) { const p = C.of(r.cargo, r.load); if (p && !PR[p].bunk && !o.includes(p)) o.push(p); } return o; };
C.routes = (G, id) => X.list(G).filter(r => C.of(r.cargo, r.load) === id);

// ---------- what world events do to cargo markets ----------
// s: price effect of lost (+) or extra (-) supply, d: of higher (+) or lower (-) demand. Oil follows the bunker price, which already contains the event.
const EV = {
  redsea: { s: { diesel: .05, lng: .03 } }, tankerwar: { s: { lpg: .06, lng: .05, naphtha: .04 } }, ukraine: { s: { wheat: .35, corn: .2, coal: .35, lng: .5, steel: .15, urea: .3, ammonia: .4, palm: .15, diesel: .1 } }, oilsanctions: { s: { diesel: .08, coal: .05 } }, iransanctions: { s: { methanol: .06, lpg: .04 } },
  tradewar: { d: { soy: -.12, corn: -.05, lpg: -.06, steel: -.05 } }, coalban: { s: { coal: .12 } }, graincorridor: { s: { wheat: -.15, corn: -.1 } }, canalblock: { s: { diesel: .02, lng: .04 } }, lowrhine: { s: { diesel: .05 } }, lowriver: { s: { corn: .08, soy: .06 } }, damfailure: { s: { iron: .3 } }, coalexportban: { s: { coal: .3 } }, bauxite: { d: { baux: .12 } },
  foodbans: { s: { palm: .25, wheat: .15, sugar: .1, corn: .05 } }, bumpercrop: { s: { soy: -.18, corn: -.18 } }, swinefever: { d: { soy: -.15, corn: -.08 } }, opeccut: { s: { lpg: .05 } }, shaleexports: { s: { lpg: -.05, lng: -.05 } }, lngwave: { s: { lng: -.3 } }, lpgboom: { d: { lpg: .15 } }, powercrunch: { d: { coal: .4, lng: .2 } }, refineries: { s: { diesel: .08, gasoline: .08, jet: .06 } },
  gascrisis: { s: { lng: .9, coal: .3, urea: .35, ammonia: .5, methanol: .1, steel: .06 } }, stimulus: { d: { iron: .25, steel: .2, coal: .1, baux: .1, styrene: .05, meg: .05 } }, supercycle: { d: { iron: .25, coal: .2, steel: .2, corn: .1, soy: .1, sugar: .1 } }, tsunami: { d: { lng: .3, coal: .05 } }, hurricane: { s: { gasoline: .15, diesel: .1, lng: .1, lpg: .08, methanol: .1, styrene: .1 } },
  coldwinter: { d: { lng: .35, coal: .12, lpg: .12, diesel: .06 } }, mildwinter: { d: { lng: -.3, coal: -.1, lpg: -.1, diesel: -.04 } }, elnino: { s: { palm: .25, sugar: .15, wheat: .1, corn: .05 } }, cyclones: { s: { iron: .12 } }, hydrodrought: { d: { lng: .12, coal: .08 } }, graindrought: { s: { wheat: .3, corn: .12 } }, floods: { s: { coal: .25 } }, greencorridors: { d: { methanol: .12 } }, ammonia: { d: { ammonia: .2 } },
  evs: { d: { gasoline: -.1 } }, coalexit: { d: { coal: -.15 } }, steelprice: { s: { steel: .3 } }, pandemic: { d: { jet: -.5, gasoline: -.25, diesel: -.12 } }, newpandemic: { d: { jet: -.35, gasoline: -.15, diesel: -.08 } }, blockade: { s: { coal: .04 } }, nocscandal: {}, sulphurcap: { d: { diesel: .06 } },
  islandblockade: { d: { iron: -.15, steel: -.05 }, s: { lng: .15 } }, hormuz: { s: { lng: .6, lpg: .35, naphtha: .15, diesel: .15, methanol: .25, meg: .2, urea: .3, ammonia: .3 } }, sanctionslift: { s: { diesel: -.08, lng: -.2, urea: -.1, wheat: -.05 } }, reconstruction: { d: { steel: .1 }, s: { wheat: -.08 } }, balticstandoff: { s: { diesel: .06, urea: .06 } }, plasticscap: { d: { styrene: -.15, meg: -.12, px: -.15, naphtha: -.08, lpg: -.05 } },
  fuelmandates: { d: { methanol: .15, ammonia: .15 } }, newmine: { s: { iron: -.18 } }, steelpeak: { d: { iron: -.2, coal: -.08, steel: -.08 } }, steelboom: { d: { coal: .08, iron: .06 } }, peakoil: { d: { gasoline: -.08, diesel: -.06 } }, lngsurge: { s: { lng: -.35 } }, datacentres: { d: { lng: .12, coal: .05 } }, minerals: { d: { baux: .08 } }, breadbaskets: { s: { wheat: .4, corn: .4, soy: .35, sugar: .1, palm: .1 } },
  coalcollapse: { d: { coal: -.3 } }, decoupling: { d: { soy: -.12, lpg: -.08 } }, greenfuelgap: { d: { methanol: .2 } }, ammoniatrade: { d: { ammonia: .15 } }, grandbargain: { d: { soy: .1, corn: .05, lng: .05 } }, lngasia: { d: { lng: .12 } }, scrapboom: { d: { steel: .06 } }, greeniron: { d: { iron: -.05 } }, eastafricalng: { s: { lng: -.1 } }, widersanctions: { s: { diesel: .06 } }, carbontariff: { s: { steel: .05, ammonia: .05 } }, megadrought: { s: { corn: .12, soy: .1 } },
};
C.EV = EV;

// ---------- history ----------
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const SEAP = {}; for (const k in PR) if (PR[k].sp) { const mu = mean(PR[k].sp); SEAP[k] = PR[k].sp.map(v => (v - mu) / 100); }
const seaP = (id, m) => SEAP[id] ? SEAP[id][((m % 12) + 12) % 12] : 0; // log season of the price
const monthly = (h, p, seas) => {
  const T = h.map(v => Math.log(Math.max(v, .05))), L = T.slice(), n = L.length, out = new Float64Array(NM), at = i => L[clamp(i, 0, n - 1)];
  for (let it = 0; it < 6; it++) { // repeated so that the months of a year average out at the annual price
  for (let m = 0; m < NM; m++) {
    const q = (m - 5.5) / 12, i = Math.floor(q), f = q - i, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); let v = .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
    const y = Y0 + Math.floor(m / 12), mm = m % 12, sh = p.sh && p.sh[y]; if (sh) { const s = T[y - Y0] + Math.log(sh[mm] / mean(sh)); v = mm === 0 || mm === 11 ? (s + v) / 2 : s; } else v += seas(m);
    out[m] = v;
  }
  for (let y = 0; y < n; y++) { let s = 0; for (let m = 0; m < 12; m++) s += Math.exp(out[y * 12 + m]) / 12; L[y] += .7 * (T[y] - Math.log(s)); }
  }
  return out; // logs
};
const interp = (pts, y) => { const ks = Object.keys(pts).map(Number); if (y <= ks[0]) return pts[ks[0]]; for (let i = 1; i < ks.length; i++) if (y <= ks[i]) return pts[ks[i - 1]] + (pts[ks[i]] - pts[ks[i - 1]]) * (y - ks[i - 1]) / (ks[i] - ks[i - 1]); return pts[ks[ks.length - 1]]; };
const HS = {}; // log prices per product and mark, the same in every game
for (const k in PR) {
  const p = PR[k]; if (p.bunk) continue; const tex = (key, sg) => { let e = 0; return m => (e = .55 * e + sg * X.gauss(77, key, m)); };
  const t = tex('h' + k, p.vol * .07); HS[k] = monthly(p.h, p, m => seaP(k, m)); for (let m = 0; m < NM; m++) HS[k][m] += t(m);
  for (const q of p.marks || []) { const u = tex('h' + k + q[0], q[6] * .7), base = q[3] ? monthly(q[3], p, m => seaP(k, m) * q[5]) : null; HS[k + '.' + q[0]] = new Float64Array(NM).map((_, m) => (base ? base[m] : HS[k][m] + Math.log(q[4])) + u(m)); }
}

// ---------- prices, stocks and demand for a game ----------
const bunkerMonth = (G, id, m) => { const v = M.g(G, 'vlsfo', m), h = M.g(G, 'hsfo', m); return id === 'hsfo' ? h : id === 'vlsfo' ? v : m < 240 ? h * 1.65 : v * 1.4; };
let memo = { G: null, k: '' };
const data = G => {
  const top = G.mk.cur.m + 1, ms = Math.min(G.mk.simStart, top + 1), ev = X.events(G), k = X.seed(G) + ':' + G.startDay + ':' + top + ':' + ms + ':' + ev.length + ':' + ev.reduce((a, e) => a + e.dur, 0);
  if (memo.G === G && memo.k === k) return memo.v;
  const seed = X.seed(G), n = top + 1, idx = m => M.g(G, 'opexIdx', m), P = {}, D = {}, K = {}, live = [];
  // events running in each simulated month, and what the world economy makes of them
  for (let m = ms; m < n; m++) { const L = []; let mac = 0; for (const e of ev) { const pr = SG.scenProf(e, m), f = EV[e.id], mc = SG.SCEN[e.id].eff.mac; if (pr && f) L.push([f, pr * e.a]); if (mc && m >= e.m) mac += mc * e.a * Math.pow(.88, m - e.m); } live[m] = [L, mac]; }
  const shock = (id, m) => { let s = 0, d = 0; const [L, mac] = live[m]; for (const [f, a] of L) { s += a * ((f.s && f.s[id]) || 0); d += a * ((f.d && f.d[id]) || 0); } return [s, d + mac * (PR[id].be || 0)]; };
  const lnLR = (id, m) => { const p = PR[id]; return p.r ? P.crude[m] + Math.log(p.r) : Math.log(p.lr * idx(m)); };
  for (const id in PR) {
    const p = PR[id], a = P[id] = new Float64Array(n), Z = new Float64Array(n), sh = []; // Z: log distance from the normal price, without season
    if (p.bunk) for (let m = 0; m < n; m++) a[m] = Math.log(bunkerMonth(G, id, m)); else for (let m = 0; m < Math.min(ms, n); m++) a[m] = HS[id][m];
    // normal price in history: a four-year average around the month
    const H = Math.min(ms, n); if (H) { const cs = [0]; for (let m = 0; m < H; m++) cs.push(cs[m] + a[m]); for (let m = 0; m < H; m++) { const i = Math.max(0, m - 24), j = Math.min(H, m + 25); Z[m] = a[m] - seaP(id, m) - (cs[j] - cs[i]) / (j - i); } }
    let x = 0, off = null;
    for (let m = ms; m < n; m++) {
      const [s, d] = p.bunk ? [0, 0] : shock(id, m); sh[m] = [s, d]; const z0 = m - 1 >= 0 ? m - 1 : 0;
      if (p.bunk) { const z = a[m] - lnLR(id, m); if (off === null) off = z - (H ? Z[z0] : z); Z[m] = z - off * Math.pow(.94, m - ms); continue; }
      if (id === 'crude') { const b = m => Math.log(bunkerMonth(G, 'vlsfo', m) / 7.35); if (off === null) { off = 0; x = H ? a[z0] - b(z0) : 0; } x = .9 * x + p.sig * X.gauss(seed, id, m); a[m] = b(m) + x; const z = a[m] - Math.log(59 * idx(m)); if (m === ms) off = z - (H ? Z[z0] : z); Z[m] = z - off * Math.pow(.94, m - ms); continue; }
      const follow = p.cr ? p.cr * (P.crude[m] - Math.log(59 * idx(m))) : 0; // petrochemicals and LPG partly follow crude
      if (off === null) { const f0 = p.cr && H ? p.cr * (P.crude[z0] - Math.log(59 * idx(z0))) : 0; x = H ? clamp(a[z0] - seaP(id, z0) - lnLR(id, z0) - f0, -1.2, 1.2) : 0; }
      x = p.rho * x + p.sig * X.gauss(seed, id, m); const z = x + follow + s + d; a[m] = lnLR(id, m) + z + seaP(id, m); if (off === null) off = z - (H ? Z[z0] : z); Z[m] = z - off * Math.pow(.94, m - ms);
    }
    // regional price points
    for (const q of p.marks || []) {
      const key = id + '.' + q[0], b = P[key] = new Float64Array(n); for (let m = 0; m < H; m++) b[m] = HS[key][m]; let y = 0;
      for (let m = ms; m < n; m++) { if (m === ms) y = H ? clamp(b[m - 1] - Math.log(q[4]) - a[m - 1] + (1 - q[5]) * Z[m - 1], -.8, .8) : 0; y = .86 * y + q[6] * X.gauss(seed, key, m); b[m] = a[m] + Math.log(q[4]) - (1 - q[5]) * clamp(Z[m], -1.5, 1.5) + y; }
    }
    // stocks (days of demand) follow the price with a lag; demand grows, has seasons and gives way to lost supply
    const st = K[id] = new Float64Array(n), de = D[id] = new Float64Array(n), sea = (t, m) => t ? (t[((m % 12) + 12) % 12] - mean(t)) / 100 : 0; let lag = Z[0], base = null;
    // traded raw materials follow the shipping cycle of their segment; bunker demand follows the work ships do at sea
    const ship = p.bunk ? m => SG.Miles.work(G, m) : p.trade ? m => SG.Miles.cycle(G, SEGOF[id], m) : null;
    for (let m = 0; m < n; m++) {
      lag += .35 * (Z[m] - lag); st[m] = p.st * Math.exp(-p.kp * clamp(lag, -1.5, 1.5)) * (1 + sea(p.ss, m)) * (1 + .006 * X.gauss(seed, 'k' + id, m));
      if (m < ms) de[m] = interp(p.dem, Y0 + m / 12 - .5 + 1 / 24); else { if (base === null) base = m ? interp(p.dem, Y0 + (m - 1) / 12 - .5) : interp(p.dem, Y0); const [s, d] = sh[m]; de[m] = base * Math.pow(1 + p.g, (m - ms + 1) / 12) * (1 + p.el / 2 * clamp(d - s, -1.2, 1.2)); }
      de[m] *= (1 + sea(p.sd, m)) * (1 + .004 * X.gauss(seed, 'd' + id, m)) * (ship && m >= ms ? ship(m) : 1);
    }
  }
  memo = { G, k, v: { P, D, K, n, ms } }; return memo.v;
};
C.data = data;
const val = (G, key, m) => { const a = data(G).P[key]; return Math.exp(a[clamp(m, 0, a.length - 1)]); };
C.month = (G, key, m) => val(G, key, m);
C.stock = (G, id, m) => { const a = data(G).K[id]; return a[clamp(m, 0, a.length - 1)]; };
// normal stocks for the month of the year
C.normal = (id, m) => { const p = PR[id]; return p.st * (1 + (p.ss ? (p.ss[((m % 12) + 12) % 12] - mean(p.ss)) / 100 : 0)); };
C.demand = (G, id, m) => { const a = data(G).D[id]; return a[clamp(m, 0, a.length - 1)]; };
C.supply = (G, id, m) => { const v = data(G), k = v.K[id]; m = clamp(m, 0, v.n - 1); return m ? v.D[id][m] * (1 + (k[m] - k[m - 1]) / 30.4) : v.D[id][0]; };

// daily price: the monthly path plus day-to-day trading noise. Bunkers have none: that is exactly what your ships pay.
const wiggle = (G, key, vol, d) => { const s = X.seed(G); let x = 0, w = 1; for (let j = 0; j < 30; j++) { x += w * X.gauss(s, 'w' + key, d - j); w *= .88; } return x * vol / Math.sqrt(252) * .85; };
const mid = (get, d) => { const t = SG.ymd(d), dim = new Date(Date.UTC(t.y, t.m + 1, 0)).getUTCDate(), pm = SG.monthIdx(d) + (t.day - .5) / dim - .5, a = Math.floor(pm), f = pm - a; return get(a) * (1 - f) + get(a + 1) * f; };
C.price = (G, key, d = G.day) => {
  const [id, mk] = key.split('.'), p = PR[id], v = mid(m => val(G, key, Math.max(0, m)), Math.floor(d)); if (p.bunk) return d === G.day ? G.mk.cur[p.g0] ?? v : v;
  return v * Math.exp(wiggle(G, id, p.vol, Math.floor(d)) + (mk ? wiggle(G, key, .06, Math.floor(d)) : 0));
};
C.marks = id => [[id, PR[id].main, PR[id].reg]].concat((PR[id].marks || []).map(q => [id + '.' + q[0], q[1], q[2]]));
// the price point that covers a region (null: none quoted there)
C.markAt = (id, reg) => { const a = C.marks(id).find(q => q[2] && q[2].includes(reg)); return a ? a[0] : null; };

// ---------- forward curve and options ----------
// Forward prices move from today's price towards a blend of the last three years and the long-run level, and include the seasons.
const anchor = (G, id) => { const p = PR[id], m = G.mk.cur.m, v = data(G).P[id], i0 = Math.max(0, m - 35); let s = 0; for (let i = i0; i <= m; i++) s += v[i] - seaP(id, i); const lr = p.r ? data(G).P.crude[m] + Math.log(p.r) : id === 'crude' ? Math.log(59 * M.g(G, 'opexIdx', m)) : Math.log(p.lr * M.g(G, 'opexIdx', m)); return .8 * s / (m - i0 + 1) + .2 * lr; };
const FR = id => id === 'lng' ? .91 : .96;
C.fwd = (G, id, t) => { const m = G.mk.cur.m, s = Math.log(C.price(G, id)) - seaP(id, m), A = anchor(G, id); return Math.exp(A + (s - A) * Math.pow(FR(id), t) + seaP(id, m + Math.round(t)) + .03 * t / 12); }; // 3% a year for rising costs
C.Z = (G, id) => { const p = PR[id], m = G.mk.cur.m, a = data(G).P[id]; let s = 0; for (let i = Math.max(1, m - 5); i <= m; i++) s += Math.abs(a[i] - a[Math.max(0, i - 1)]); return s / Math.min(6, m + 1) / (p.vol / Math.sqrt(12) * .8); }; // recent monthly moves, 1 = normal
C.vol = (G, id, t, k) => {
  const p = PR[id], T = Math.max(1 / 24, t / 12), kap = id === 'lng' ? 1.4 : .5, st = clamp(.78 + .26 * C.Z(G, id), .75, 1.7), atm = p.vol * st * Math.sqrt((1 - Math.exp(-2 * kap * T)) / (2 * kap * T)), x = k ? Math.log(k) : 0;
  return clamp(atm * (1 + p.sk * x + 1.3 * x * x), .06, 2);
};
const cdf = x => { const t = 1 / (1 + .2316419 * Math.abs(x)), d = .3989422804 * Math.exp(-x * x / 2), q = d * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x >= 0 ? 1 - q : q; };
C.cdf = cdf;
// European option on the forward (Black 1976): k = strike as a share of the forward price, t = months to expiry
C.option = (G, id, k, t) => {
  const F = C.fwd(G, id, t), Kx = F * k, T = t / 12, v = C.vol(G, id, t, k), df = Math.exp(-G.mk.cur.libor / 100 * T), sd = v * Math.sqrt(T), d1 = (Math.log(1 / k) + sd * sd / 2) / sd, d2 = d1 - sd;
  return { F, K: Kx, vol: v, call: df * (F * cdf(d1) - Kx * cdf(d2)), put: df * (Kx * cdf(-d2) - F * cdf(-d1)), delta: df * cdf(d1), df };
};
C.range = (G, id, t) => { const F = C.fwd(G, id, t), s = C.vol(G, id, t) * Math.sqrt(t / 12); return [F * Math.exp(-s), F * Math.exp(s)]; }; // two chances in three

// ---------- reading the market ----------
C.state = (G, id) => {
  const p = PR[id], m = G.mk.cur.m, px = C.price(G, id), ago = d => C.price(G, id, Math.max(0, G.day - d)), st = C.stock(G, id, m), nrm = C.normal(id, m), f12 = C.fwd(G, id, 12), dem = C.demand(G, id, m), sup = C.supply(G, id, m);
  return { px, w: px / ago(7) - 1, mo: px / ago(30) - 1, y: px / ago(365) - 1, f12, st, nrm, dem, sup, bal: sup - dem, tight: st / nrm - 1, vol: C.vol(G, id, 3) };
};
// events that move this product now
C.drivers = (G, id) => X.events(G).map(e => { const f = EV[e.id], pr = SG.scenProf(e, G.mk.cur.m), ef = SG.SCEN[e.id].eff; if (!pr) return null; const oil = PR[id].bunk || PR[id].r || id === 'crude', s = ((f && f.s && f.s[id]) || 0) + (oil ? ef.fuel || 0 : 0), d = ((f && f.d && f.d[id]) || 0) + (ef.mac || 0) * (PR[id].be || 0); const x = (s + d) * pr * e.a; return Math.abs(x) > .01 ? { e, sc: SG.SCEN[e.id], x, side: Math.abs(s) >= Math.abs(d) ? 's' : 'd', oil: oil && !!ef.fuel } : null; }).filter(Boolean).sort((a, b) => Math.abs(b.x) - Math.abs(a.x));

// ---------- what a voyage means for the cargo owner ----------
// price where she loads, freight per unit, landed cost, and the price where she discharges if one is quoted
C.trade = (G, r, q) => {
  const id = C.of(r.cargo, r.load); if (!id || !q.perT) return null; const p = PR[id], fr = q.perT / p.per, a = C.markAt(id, r.from), b = C.markAt(id, r.to);
  let buy = a && C.price(G, a), sell = b && a !== b && C.price(G, b), fob = false; if (id === 'jet' && r.load === 'ULS') buy = C.price(G, 'jet.kor'); if (id === 'wheat' && r.disch === 'ALX') sell = C.price(G, 'wheat.egy');
  if (id === 'lng' && a === 'lng.hh') buy = buy * 1.15 + 2.5 * M.g(G, 'opexIdx', G.mk.cur.m); // US plants charge 115% of the pipeline price plus a liquefaction fee
  if (id === 'jet' && r.load === 'ULS') sell = C.price(G, 'jet');
  if (id === 'crude' && b === 'crude.dubai') sell = null; // Dubai is a price at the loading end
  if (!buy && b) { sell = C.price(G, b); buy = sell - fr; fob = true; } // quoted only on delivery: the loading price is what is left after freight
  if (!buy) return null; const t = q.t * p.per; return { id, p, fr, buy, sell: sell || null, fob, landed: buy + fr, margin: sell && !fob ? sell - buy - fr : null, value: buy * t, units: t, share: fr / (buy + fr) };
};

// ---------- bunker hubs ----------
C.HUBS = [['SIN', 'Singapore', 1, 1], ['RTM', 'Rotterdam', .965, .975], ['FUJ', 'Fujairah', 1.01, 1.03], ['NGB', 'Ningbo and Zhoushan', 1.01, .995], ['ALG', 'Algeciras and Gibraltar', 1.015, 1.01], ['HOU', 'Houston', .98, 1.03], ['SSZ', 'Santos', 1.06, 1.09], ['TYO', 'Tokyo Bay', 1.05, 1.03]];
C.hub = (G, h, id) => { const s = X.seed(G), w = Math.floor(G.day / 7), f = G.day / 7 - w, nz = i => X.drift(s, 'hub' + h[0] + id, i, .85); return G.mk.cur[id] * h[id === 'mgo' ? 3 : 2] / mean(C.HUBS.map(x => x[id === 'mgo' ? 3 : 2])) * (1 + .013 * (nz(w) * (1 - f) + nz(w + 1) * f)); };
// bunker swaps: average of the forward curve over the months covered (used by Finance)
C.swap = (G, from, to) => { let s = 0; for (let t = from; t <= to; t++) s += C.fwd(G, G.mk.cur.m + t < 240 ? 'hsfo' : 'vlsfo', t); return s / (to - from + 1); };
})();
