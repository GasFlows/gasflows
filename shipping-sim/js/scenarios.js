// World-event scenarios for the simulated market. The first set is modelled on real precedents; the second set
// (fut: true) is hypothetical: plausible future shocks, each explained by the real trend or risk it builds on.
// They fire at random once the market is simulated (after 2025 in history mode, from the start year in simulated mode).
//  y0     earliest year a scenario can fire (future scenarios: 2026 or later)
//  mo     [months 1-12] it can start in: weather and harvest events (its weight is raised to keep it as frequent)
//  needs  [ids]  only while one of these is running       ends [ids]  cuts those short when it starts
//  grp    family of scenarios that cannot run together    once  happens at most once per game
//
// Effects (eff), all optional. A "map" is keyed by class id, segment or '*' (class beats segment beats '*').
//  market, ramped in and out by the monthly profile:
//    d      map   cargo volume (+0.05 = 5% more cargo)
//    q      map   ships tied up in queues, floating storage, lay-up or slow steaming (+0.05 = 5% more ships needed for the same cargo)
//    haul   map   longer or shorter voyages that the main trade flows do not show (+0.05 = 5% longer)
//  Distance is worked out in js/miles.js, not typed in: 'risk' closes or restricts canals, 'lanes' shifts cargo between near and far suppliers, and both
//  change the average haul of every ship class. shut: 1 = nobody can pass (default: part of the fleet still does); shift: how far 'lanes' carries over
//  to world trade (default 0.4: lost suppliers are partly replaced).
//    fuel   num   bunker price shock         spread num  high/low-sulphur spread shock
//    scrap  num   scrap price shock          nb     map  newbuild price shock
//    ltv    num   change in lenders' max loan-to-value
//    ord    map   newbuild ordering shock    demo   map  scrapping (demolition) rate shock
//  one-off when the event starts:
//    mac    num   world-economy shock (decays over about a year)
//    rate   num   interest-rate change, %pt (mean-reverts slowly)   margin num  loan-margin change, %pt
//    opex   num   running-cost level change  eua    num  carbon price change
//    fleet  map   share of the fleet removed (-) or released (+)
//    cancel map   share of the orderbook cancelled                  delay  map  months the orderbook slips
//  operations, while the event lasts:
//    def    num   charterer default risk     psc    num  port-state detention risk
//    ins    num   insurance premiums         crew   num  crew costs      toll num  canal tolls
//    bond   num   bond coupon add-on, %pt    pnav   num  share price vs net asset value
//    val    map   second-hand values         port   {region|'*': x}  port costs
//    wait   {region|'*': days}  extra waiting at ports
//    risk   {tag: level}  war/route risks: red, hra, gog, bsea, covid, panamaDry
//    lanes  [[from region|'*', to region|'*', cargo|'*', weight multiplier], ...]  where cargoes come from
//  act: an immediate consequence ('default:liner|trader|operator' a charterer of that kind fails;
//       'suezq' ships in the canal are held; 'yard' one of your newbuildings is delayed)
//  dec: a decision for the player. Options: cost/gain in $000 (scaled by the cost index; sz scales by ship size),
//       rep, off (days lost), margin (on all loans), costPer ($000 per owned ship),
//       gamble [probability, cost $000, rep, days lost]. The last option is the default if the player does not answer.
(() => {
const SG = window.SG;

SG.SCEN_CATS = {
  geo: 'Geopolitics and conflict',
  chk: 'Chokepoints and infrastructure',
  reg: 'Regulation and policy',
  cmd: 'Commodities and cargo flows',
  mac: 'Macroeconomy and trade',
  fin: 'Finance and capital markets',
  ind: 'Industry structure',
  svc: 'Ships, fuel and maritime services',
  soc: 'Labour, health and society',
  gov: 'Governance, fraud and compliance',
  env: 'Environment, weather and disasters',
  tec: 'Technology and energy transition',
};

const L = [];
// S(id, category, tone (+1 good for owners, -1 bad, 0 mixed), weight, months, title, text, precedent, effects, extra)
const S = (id, cat, tone, p, dur, t, x, ref, eff, extra) => L.push(Object.assign({ id, cat, tone, p, dur, t, x, ref, eff }, extra || {}));

// ---------------- geopolitics and conflict ----------------
S('redsea', 'geo', 0, 0.8, 14, 'Militia attacks close the Red Sea',
  'Missile and drone attacks on merchant ships push most liner services and many tankers around the Cape of Good Hope. Tonne-miles jump and war-risk premiums for the few ships still transiting soar.',
  'Houthi attacks from November 2023: Suez Canal transits fell by more than half in 2024 and container spot rates more than doubled.',
  { d: { product: -0.01, LR2: -0.03 }, q: { box: 0.025, crude: 0.01, chem: 0.01, dry: 0.005 }, risk: { red: 2 }, ins: 0.08 }, { grp: 'suez' });
S('tankerwar', 'geo', 0, 0.6, 6, 'Tanker attacks in the Gulf',
  'Limpet mines and drones damage tankers near the Strait of Hormuz and a tanker is seized. Additional war-risk premiums for Gulf calls multiply and some owners refuse the trade, briefly lifting crude freight.',
  'Gulf of Oman tanker attacks of May–June 2019 and the seizure of Stena Impero in July 2019; additional premiums rose about tenfold.',
  { q: { crude: 0.03, product: 0.02, lpg: 0.02 }, port: { 'Arabian Gulf': 0.25 }, ins: 0.1 });
S('ukraine', 'geo', 0, 0.3, 16, 'War closes Black Sea ports',
  'An invasion halts exports from one side of the Black Sea. Grain buyers turn to the Americas and Australia, bunker prices spike and war-risk cover for the region becomes scarce.',
  'Russia’s invasion of Ukraine, February 2022: Ukrainian seaborne grain exports stopped until the corridor deal of July 2022.',
  { d: { HANDY: -0.01, UMAX: -0.005 }, haul: { HANDY: 0.09, UMAX: 0.05, KMAX: 0.02 }, fuel: 0.25, risk: { bsea: 2 }, lanes: [['Black Sea', '*', '*', 0.25]], ins: 0.05, mac: -0.008 });
S('oilsanctions', 'geo', 1, 0.35, 24, 'Oil embargo and price cap redraw tanker routes',
  'A major exporter’s crude and products are banned from its nearest markets. Its barrels sail to distant buyers on an ageing “shadow fleet” while importers replace them from far away. Tonne-miles rise and the compliant fleet tightens.',
  'EU embargo on Russian crude (December 2022) and products (February 2023) with the G7 price cap; Aframax and LR2 earnings were the highest since 2008.',
  { d: { crude: -0.005, product: -0.01 }, haul: { AFRA: 0.13, SUEZ: 0.08, VLCC: 0.03, LR2: 0.12, LR1: 0.11, MR: 0.11 }, fleet: { crude: -0.03, product: -0.02 }, lanes: [['Baltic', 'Northwest Europe', '*', 0.2], ['Black Sea', 'Mediterranean', '*', 0.4], ['Baltic', '*', 'crude', 1.5]] }, { grp: 'oilsanc' });
S('iransanctions', 'geo', 1, 0.4, 18, 'Sanctions isolate an oil exporter',
  'Buyers and insurers abandon a Gulf producer’s crude. Its national tanker fleet ends up as floating storage and other suppliers ship further to fill the gap.',
  'EU embargo on Iranian oil in 2012 and US sanctions reimposed in November 2018; the national tanker fleet stored unsold crude.',
  { haul: { crude: 0.015 }, q: { crude: 0.01 }, fleet: { VLCC: -0.03, crude: -0.015 } }, { grp: 'oilsanc' });
S('ownersanction', 'geo', 1, 0.3, 3, 'Sanctions blacklist a giant tanker owner',
  'Subsidiaries of a major state tanker owner are sanctioned overnight. Charterers shun dozens of large tankers and VLCC rates spike to multi-year highs until the listing is eased.',
  'US sanctions on COSCO Shipping Tanker (Dalian) units, 25 September 2019: VLCC earnings briefly passed $300,000/day; lifted in January 2020.',
  { q: { VLCC: 0.09, SUEZ: 0.05, crude: 0.03 }, ins: 0.03 });
S('tradewar', 'geo', -1, 0.5, 18, 'Tariff war between the two largest economies',
  'Tit-for-tat tariffs hit soybeans, LPG and manufactured goods. Buyers switch suppliers: soybeans from Brazil instead of the US Gulf, US LPG to India and Japan instead of China. Transpacific box volumes soften.',
  'US–China trade war from July 2018, including China’s 25% tariffs on US soybeans (July 2018) and LPG (August 2018).',
  { d: { box: -0.035, lpg: -0.01, dry: -0.01 }, mac: -0.006, lanes: [['US Gulf', 'China', 'grain', 0.15], ['Brazil', 'China', 'soybeans', 1.8], ['US Gulf', 'China', 'LPG', 0.2], ['US Gulf', 'Japan', 'LPG', 1.5], ['US Gulf', 'West India', 'LPG', 2]] });
S('coalban', 'geo', 1, 0.4, 24, 'Political row blocks a coal supplier',
  'An importer informally bars coal from one exporter. Its utilities buy from further afield and the banned coal finds new homes, adding tonne-miles for Panamaxes and Capesizes.',
  'China’s unofficial ban on Australian coal from October 2020 to early 2023.',
  { d: { KMAX: 0.015 }, haul: { KMAX: 0.03, CAPE: 0.015, UMAX: 0.01 }, lanes: [['East Australia', '*', 'coal', 0.7], ['Indonesia', 'China', 'coal', 1.3], ['South Africa', 'China', 'coal', 1.8]] });
S('graincorridor', 'geo', 1, 0.4, 12, 'Corridor deal reopens grain ports',
  'A UN-brokered agreement lets bulk carriers load grain from blockaded ports under joint inspection. Handysize and Supramax demand recovers and war-risk premiums ease.',
  'Black Sea Grain Initiative, July 2022 to July 2023: about 33 million tonnes exported.',
  { d: { HANDY: 0.03, UMAX: 0.02 }, lanes: [['Black Sea', '*', '*', 2]], ins: -0.04 });
S('civilwar', 'geo', -1, 0.35, 8, 'Civil war halts a Mediterranean exporter',
  'Fighting shuts oil terminals and well over a million barrels a day disappear from the Mediterranean. Aframaxes lose a staple cross-Med trade; refiners replace the barrels from further away.',
  'Libya’s civil war in 2011 cut exports almost to zero; blockades in 2013–14 and 2020 did the same.',
  { d: { AFRA: -0.05 }, haul: { SUEZ: 0.02 }, lanes: [['Black Sea', 'Mediterranean', 'crude', 1.4], ['West Africa', '*', 'crude', 1.2]] });
S('piracy', 'geo', -1, 0.45, 24, 'Piracy surges off the Horn of Africa',
  'Pirate gangs hijack ships far into the Indian Ocean. Transits need armed guards, higher speeds and kidnap-and-ransom cover.',
  'Somali piracy 2008–2011: 237 attacks in 2011 alone. Industry best practice and armed guards largely ended it by 2013.',
  { risk: { hra: 2 }, ins: 0.06, crew: 0.02 });
S('kidnap', 'geo', -1, 0.4, 18, 'Kidnappings in the Gulf of Guinea',
  'Gangs board tankers off West Africa and kidnap crew for ransom. Owners pay for security escorts and seafarers demand danger money.',
  'Gulf of Guinea, 2018–2020: in 2020 the region accounted for over 95% of seafarers kidnapped worldwide.',
  { risk: { gog: 2 }, port: { 'West Africa': 0.15 }, crew: 0.02 });

// ---------------- chokepoints and infrastructure ----------------
S('canalblock', 'chk', 0, 0.4, 1, 'Megaship blocks a canal',
  'A large container ship grounds across the Suez Canal in high winds. Hundreds of ships queue for a week; the bunched arrivals clog ports and disrupt container networks for months.',
  'Ever Given, 23–29 March 2021: about 370 ships held up and an estimated $9.6bn of trade delayed each day.',
  { q: { box: 0.05, '*': 0.01 }, wait: { 'Northwest Europe': 1.5, 'Mediterranean': 1 } }, { act: 'suezq', grp: 'suez' });
S('canaldrought', 'chk', 0, 0.5, 10, 'Drought restricts canal transits',
  'Low lake levels force the canal authority to cut daily transits and draughts. Ships wait weeks or pay millions at slot auctions; many LPG and LNG carriers go the long way round.',
  'Panama Canal 2023–24: daily transits cut from 36 to 22; an LPG carrier paid a record $3.98m for a slot in November 2023.',
  { risk: { panamaDry: 2 }, q: { lng: 0.03, box: 0.012, KMAX: 0.015, MGC: 0.02 } });
S('canalwar', 'chk', 1, 0.12, 12, 'War closes a canal for months',
  'Conflict closes the Suez Canal entirely. Traffic between Europe and Asia sails around Africa, adding thousands of miles; owners order larger tankers to cut costs.',
  'The Suez Canal was closed from 1967 to 1975 after the Six-Day War, which spurred the first VLCC orders.',
  { risk: { red: 2 }, shut: 1, d: { VLCC: 0.045, SUEZ: -0.07, AFRA: -0.06, product: -0.02, LR2: -0.06, LR1: -0.06 }, q: { box: 0.01 }, ord: { crude: 0.3 } }, { grp: 'suez' });
S('canalrebate', 'chk', 0, 0.3, 12, 'Canal cuts tolls to win back traffic',
  'With cheap bunkers making the Cape route competitive, the canal authority offers rebates on tolls. Some ships return to the shorter route.',
  'Suez Canal Authority toll rebates of 2020 for container ships and LNG carriers that were sailing via the Cape.',
  { toll: -0.3, haul: { box: -0.015, lng: -0.012 } }, { grp: 'suez' });
S('portblast', 'chk', -1, 0.3, 4, 'Explosion devastates a major port',
  'Badly stored hazardous cargo explodes in a port warehouse. Terminals close for weeks and authorities across the region crack down on dangerous goods.',
  'Tianjin, August 2015 (173 killed) and Beirut, August 2020 (2,750 tonnes of ammonium nitrate).',
  { wait: { China: 1.2 }, psc: 0.4, d: { chem: -0.01 } });
S('bridge', 'chk', -1, 0.25, 3, 'Ship strike collapses a port bridge',
  'A container ship loses power and hits a bridge pier. The channel is blocked for weeks; coal and car exports divert to other ports and liability claims mount.',
  'Dali and the Francis Scott Key Bridge, Baltimore, 26 March 2024: the main channel was closed for about 11 weeks.',
  { wait: { 'US East Coast': 2.5 }, lanes: [['*', 'US East Coast', '*', 0.5]], ins: 0.03 });
S('lowrhine', 'chk', 0, 0.4, 3, 'Low river levels strand barges',
  'A hot, dry summer leaves Europe’s main river too shallow for loaded barges. Fuel and coal pile up at seaport hubs and coastal product tankers get extra work.',
  'Rhine low water in October 2018 (Kaub gauge at 25 cm) and summer 2022.',
  { wait: { 'Northwest Europe': 1 }, d: { product: 0.015, MR: 0.02, dry: -0.005 } }, { mo: [7, 8, 9, 10] });
S('lowriver', 'chk', -1, 0.4, 3, 'Drought slows a grain artery',
  'Record low water on the Mississippi cuts barge loads and grain exports from the US Gulf. Buyers bring forward South American cargoes.',
  'Mississippi low water in autumn 2022 and 2023: barge freight hit records and US Gulf grain exports fell.',
  { lanes: [['US Gulf', '*', 'grain', 0.4], ['Brazil', '*', 'soybeans', 1.5], ['Brazil', '*', 'corn', 1.5]], d: { KMAX: -0.01 } }, { mo: [9, 10, 11] });
S('straits', 'chk', 1, 0.3, 2, 'Strait checks queue tankers',
  'A coastal state demands extra insurance letters from every tanker in its straits. Tankers queue for weeks, tying up tonnage.',
  'Turkish Straits, December 2022: about 20 tankers queued after new P&I confirmations were required for the price cap.',
  { wait: { 'Black Sea': 4 }, q: { AFRA: 0.025, SUEZ: 0.015 } });

// ---------------- regulation and policy ----------------
S('sulphurcap', 'reg', 0, 0.25, 8, 'Tighter global fuel standard',
  'A global cap on fuel sulphur pushes most ships onto expensive compliant fuel. The price gap to high-sulphur fuel widens, ships queue at yards for scrubbers and new fuel blends move by product tanker.',
  'IMO 2020: the 0.5% sulphur cap from 1 January 2020; the spread between high- and low-sulphur fuel passed $300/t that month.',
  { spread: 1.2, fuel: 0.12, d: { product: 0.02 }, q: { '*': 0.01 } }, { once: true });
S('ets', 'reg', 0, 0.3, 24, 'Emissions trading extended to shipping',
  'Ships must surrender carbon allowances for voyages to and from a major trading bloc. Carbon prices firm, charterers pass the cost on, slow steaming spreads and thirsty older ships fall out of favour.',
  'EU ETS for shipping from January 2024: 40% of 2024 emissions, 70% in 2025 and 100% from 2026.',
  { eua: 0.2, q: { '*': 0.01 }, demo: 0.15 }, { once: true });
S('cii', 'reg', 1, 0.3, 24, 'Efficiency rules force slower ships',
  'New technical and operational carbon-intensity rules make owners limit engine power and slow down. Effective fleet capacity shrinks and the least efficient ships go for scrap.',
  'IMO EEXI and CII rules, in force from 1 January 2023.',
  { q: { '*': 0.02 }, demo: 0.3 }, { once: true });
S('singlehull', 'reg', 1, 0.25, 12, 'Accelerated single-hull tanker phase-out',
  'After a major spill, regulators bring forward the ban on single-hull tankers. Hundreds of old tankers are scrapped or converted to ore carriers.',
  'After Erika (1999) and Prestige (2002), MARPOL and the EU banned single-hull tankers by 2010; many VLCCs became ore carriers.',
  { fleet: { crude: -0.035, product: -0.02 }, demo: { crude: 0.4, product: 0.3 }, q: { crude: 0.01 } }, { once: true });
S('psccampaign', 'reg', -1, 0.7, 3, 'Port-state control crackdown',
  'Regional port-state regimes run a concentrated inspection campaign. Detentions jump for ships with weak maintenance or crew certification.',
  'Paris and Tokyo MoU concentrated inspection campaigns, for example on MARPOL Annex VI (2018) and STCW hours of rest (2022).',
  { psc: 1.0 });
S('recycling', 'reg', -1, 0.3, 18, 'Ship recycling rules tighten',
  'A recycling convention comes into force and flag states require approved yards. Beaching capacity shrinks, scrap prices dip and old ships trade longer.',
  'The Hong Kong Convention entered into force in June 2025; the EU Ship Recycling Regulation has applied since 2019.',
  { scrap: -0.12, demo: -0.2 });
S('portfees', 'reg', 0, 0.3, 12, 'Port fees target one nation’s ships',
  'A large importer charges per-call fees on ships built or operated by a rival, and the rival retaliates. Carriers reshuffle fleets between trades and waste capacity.',
  'US Section 301 port fees on Chinese-built and -operated ships and China’s counter-fees, both from October 2025.',
  { port: { 'US Gulf': 0.2, 'US East Coast': 0.2, 'US West Coast': 0.2, China: 0.1 }, q: { box: 0.01, dry: 0.005 } });
S('carbonlevy', 'reg', 0, 0.3, 18, 'Global carbon levy agreed for ships',
  'The maritime regulator agrees a global fuel standard with a price on emissions. Orders for dual-fuel ships rise and older tonnage looks less attractive.',
  'The IMO Net-Zero Framework approved at MEPC 83 in April 2025 (its adoption vote was postponed in October 2025).',
  { ord: 0.3, nb: 0.05, demo: 0.2, eua: 0.05 }, { once: true });

// ---------------- commodities and cargo flows ----------------
S('damfailure', 'cmd', -1, 0.35, 9, 'Mine dam disaster cuts iron ore exports',
  'A tailings dam collapses at a major iron ore miner. Regulators shut similar dams and seaborne ore exports drop by tens of millions of tonnes. Capesize rates slump.',
  'Vale’s Brumadinho dam, January 2019 (270 deaths), and Samarco’s Mariana dam, November 2015.',
  { d: { CAPE: -0.04, dry: -0.005 }, lanes: [['Brazil', '*', 'iron ore', 0.5]] });
S('coalexportban', 'cmd', -1, 0.35, 3, 'Exporter bans coal shipments',
  'A leading thermal coal exporter suddenly bans exports to secure fuel for its own power plants. Loaded and waiting bulkers are stuck and Supramax demand drops.',
  'Indonesia’s coal export ban of January 2022; it also banned nickel ore exports in 2014 and 2020.',
  { d: { UMAX: -0.055, KMAX: -0.058, HANDY: -0.01, CAPE: -0.008 }, lanes: [['Indonesia', '*', 'coal', 0.1]], wait: { Indonesia: 3 } });
S('bauxite', 'cmd', 1, 0.35, 24, 'Bauxite boom on a long-haul route',
  'An importer replaces nearby ore with bauxite from West Africa. A new long-haul Capesize trade grows from almost nothing.',
  'China’s bauxite imports from Guinea rose from almost nothing in 2014 to about 50 million tonnes in 2020.',
  { d: { CAPE: 0.025 }, lanes: [['West Africa', '*', 'bauxite', 2]] });
S('foodbans', 'cmd', -1, 0.45, 5, 'Food export bans',
  'Governments restrict grain, rice and vegetable-oil exports to tame food prices at home. Minor bulk and vegetable-oil cargoes vanish.',
  'India’s wheat export ban (May 2022) and rice ban (July 2023); Indonesia’s palm oil export ban (April–May 2022).',
  { d: { HANDY: -0.025, UMAX: -0.015, chem: -0.02, CH19: -0.03 }, lanes: [['Southeast Asia', '*', 'palm oil', 0.3], ['*', '*', 'wheat', 0.6]] });
S('bumpercrop', 'cmd', 1, 0.55, 6, 'Record harvest in South America',
  'A bumper soybean and corn crop floods the export corridors. Panamax and Supramax tonnage is pulled into the long haul to Asia.',
  'Brazil’s record 2023 soybean crop of about 155 million tonnes; Brazil also overtook the US as the largest corn exporter.',
  { d: { KMAX: 0.03, UMAX: 0.015 }, lanes: [['Brazil', '*', 'soybeans', 1.8], ['Brazil', '*', 'corn', 1.8]], wait: { Brazil: 1 } }, { mo: [2, 3, 4, 5] });
S('swinefever', 'cmd', -1, 0.3, 12, 'Swine fever slashes feed demand',
  'An epidemic kills a large share of the world’s biggest pig herd. Soybean meal demand falls and the soybean trade shrinks.',
  'African swine fever in China, 2018–2019: the pig herd fell by about 40%.',
  { d: { KMAX: -0.02, UMAX: -0.008 }, lanes: [['*', '*', 'soybeans', 0.6]] });
S('pricewar', 'cmd', 1, 0.25, 3, 'Producers flood the oil market',
  'A price war between leading producers sends exports to record highs just as demand collapses. Tankers are fixed for both transport and storage and VLCC earnings reach six figures.',
  'Saudi–Russian price war, March–April 2020: VLCC earnings passed $200,000/day.',
  { d: { crude: 0.05, VLCC: 0.06, product: 0.01 }, q: { crude: 0.076, VLCC: 0.095, product: 0.05 }, fuel: -0.3 }, { grp: 'oilpx' });
S('opeccut', 'cmd', -1, 0.5, 12, 'Producers cut output',
  'Leading oil producers agree deep production cuts. Long-haul exports from the Gulf fall and large tankers lose cargoes.',
  'OPEC+ cuts of 9.7 million barrels a day in May 2020 and 2 million in October 2022.',
  { d: { VLCC: -0.072, crude: -0.047 }, haul: { crude: 0.015 }, fuel: 0.1 });
S('contango', 'cmd', 1, 0.4, 4, 'Contango: oil stored at sea',
  'Oil for future delivery trades far above today’s price. Traders charter tankers to store crude and products for months, tying up fleet capacity.',
  '2008–09 and April 2020, when well over 100 million barrels were stored on tankers.',
  { q: { crude: 0.08, product: 0.06 } });
S('shaleexports', 'cmd', 1, 0.35, 24, 'An importer becomes an exporter',
  'A shale boom and the end of an export ban turn a major importer into a crude exporter. New long-haul routes to Asia and Europe open.',
  'The US lifted its crude export ban in December 2015; exports passed 4 million barrels a day by 2023.',
  { d: { crude: 0.02, VLCC: 0.025, product: 0.02 }, lanes: [['US Gulf', '*', 'crude', 2]] }, { once: true });
S('lngwave', 'cmd', 1, 0.35, 24, 'New LNG export wave',
  'A wave of liquefaction plants starts up. New volumes on long routes to Asia and Europe need many more carriers.',
  'US LNG exports began at Sabine Pass in February 2016; the US became the largest LNG exporter in 2023.',
  { d: { lng: 0.04 }, lanes: [['US Gulf', '*', 'LNG', 2]], ord: { lng: 0.4 } });
S('lpgboom', 'cmd', 1, 0.35, 12, 'Petrochemical boom lifts LPG imports',
  'New propane dehydrogenation plants in Asia absorb export LPG from the US and the Gulf. VLGC earnings hit records.',
  'China’s propane dehydrogenation build-out from 2013 and growing US exports: VLGC earnings hit records in 2014–15.',
  { d: { lpg: 0.065 }, lanes: [['US Gulf', '*', 'LPG', 1.6]] });
S('powercrunch', 'cmd', 1, 0.45, 6, 'Power shortage triggers a coal buying spree',
  'Heatwaves and mine safety closures leave power plants short of coal. Importers buy every cargo they can and Panamax and Capesize rates spike.',
  'China’s power crunch of autumn 2021 (Capesize earnings above $80,000/day) and India’s coal shortages in 2022.',
  { d: { KMAX: 0.068, CAPE: 0.045, UMAX: 0.033 }, lanes: [['*', 'China', 'coal', 1.5], ['*', 'East India', 'coal', 1.5]] });
S('refineries', 'cmd', 1, 0.35, 24, 'Refinery closures lengthen product routes',
  'Old refineries close in importing regions while large export refineries start up far away. Product tankers carry more fuel over longer distances.',
  'Australian refinery closures (Kurnell 2014, Kwinana and Altona 2021) and European closures, while export refineries such as Jazan and Al-Zour started up.',
  { d: { product: 0.015 }, haul: { LR2: 0.07, LR1: 0.055, MR: 0.05 } });
S('gascrisis', 'cmd', 1, 0.25, 18, 'Pipeline gas cut drives an LNG scramble',
  'A major pipeline supplier cuts gas to its biggest customer region. Importers outbid each other for LNG, floating import terminals are chartered within months and LNG carrier rates soar.',
  'Europe in 2022: Russian pipeline flows collapsed, the Nord Stream pipelines were sabotaged in September and EU LNG imports rose by about 60%.',
  { d: { lng: 0.035 }, q: { lng: 0.075, LNG174: 0.095 }, lanes: [['*', 'Northwest Europe', 'LNG', 2.5]], fuel: 0.15 });

// ---------------- macroeconomy and trade ----------------
S('stimulus', 'mac', 1, 0.5, 10, 'Infrastructure stimulus in the largest importer',
  'A huge stimulus package fills steel mills and construction sites. Iron ore and coal imports surge.',
  'China’s RMB 4 trillion package of November 2008: iron ore imports rose about 40% in 2009.',
  { d: { CAPE: 0.1, dry: 0.06 }, mac: 0.01 }, { grp: 'cycle' });
S('gfc', 'mac', -1, 0.15, 14, 'Global financial crisis',
  'A major bank fails and credit markets freeze. Letters of credit cannot be opened, cargoes are cancelled and rates collapse. Lenders call in loans and newbuilding orders are cancelled.',
  'Lehman Brothers, September 2008: the Baltic Dry Index fell 94% between May and December 2008.',
  { mac: -0.03, d: { '*': -0.05, dry: -0.1, box: -0.06 }, def: 2.0, margin: 1.0, rate: -1.5, ltv: -0.15, ord: -0.7, nb: -0.15, scrap: -0.35, cancel: { '*': 0.1 }, val: { '*': -0.08 }, pnav: -0.15, bond: 2 }, { grp: 'cycle' });
S('recession', 'mac', -1, 0.6, 12, 'Global recession',
  'Industrial output and consumer spending fall in the major economies. Seaborne trade stalls in most segments and weaker charterers struggle to pay.',
  'The 2001 dot-com recession and the 2012 euro-area recession, when world trade growth stalled.',
  { mac: -0.018, d: { '*': -0.035 }, def: 0.6, ord: -0.3 }, { grp: 'cycle' });
S('emcrisis', 'mac', -1, 0.25, 14, 'Emerging-market currency crisis',
  'Currencies collapse across fast-growing importers. Raw material demand falls while cheap currencies let their shipyards cut prices.',
  'Asian financial crisis of 1997–98: the Korean won lost about half its value and Korean newbuild prices fell.',
  { mac: -0.012, d: { dry: -0.05, crude: -0.02, box: -0.02 }, nb: -0.12, def: 0.8 }, { grp: 'cycle' });
S('slowdown', 'mac', -1, 0.4, 12, 'Slowdown and destocking in the largest importer',
  'Growth slows, a stock market bubble bursts and steelmakers run down inventories. Dry bulk rates sink to record lows.',
  '2015–16: the Baltic Dry Index hit an all-time low of 290 in February 2016.',
  { mac: -0.01, d: { CAPE: -0.08, dry: -0.05 } }, { grp: 'cycle' });
S('supercycle', 'mac', 1, 0.2, 18, 'Commodity supercycle',
  'Rapid industrialisation in emerging economies sends raw material demand soaring. Every bulk carrier is employed and ordering explodes.',
  '2003–2008: Capesize earnings reached about $230,000/day in June 2008.',
  { mac: 0.02, d: { dry: 0.09, CAPE: 0.12, crude: 0.03 }, ord: 0.4, nb: 0.1, val: { '*': 0.05 } }, { grp: 'cycle' });
S('tradepact', 'mac', 1, 0.4, 24, 'Regional free-trade pact',
  'A large trade agreement cuts tariffs and simplifies rules of origin across a fast-growing region. Intra-regional container and chemical trades expand.',
  'RCEP, signed in November 2020 and in force from 1 January 2022; the China–ASEAN free trade area of 2010.',
  { d: { box: 0.025, chem: 0.015 } });
S('tariffs', 'mac', -1, 0.4, 12, 'Tariff shock on consumer imports',
  'The largest consumer market raises tariffs sharply on many trading partners. After a rush to beat the deadline, container volumes drop.',
  'US tariffs announced in April 2025 and the swings in trade volumes that followed.',
  { d: { box: -0.05, dry: -0.01, chem: -0.01 }, mac: -0.008 });
S('frontload', 'mac', 1, 0.4, 3, 'Importers rush cargo ahead of tariffs',
  'Importers bring forward orders to beat a tariff deadline. Transpacific container demand spikes for a few months.',
  'Front-loading in late 2018 and early 2025 ahead of US tariff increases.',
  { d: { box: 0.06 } });
S('goodsboom', 'mac', 1, 0.25, 14, 'Stimulus-fuelled consumer goods boom',
  'Household stimulus and lockdown spending shift demand from services to goods. Ports jam, boxes run short and container ship charter rates go vertical.',
  '2021 container boom: the Shanghai container freight index topped 5,000 and Panamax boxship charters exceeded $100,000/day.',
  { d: { box: 0.08, dry: 0.03, chem: 0.02 }, q: { box: 0.065, dry: 0.01 }, mac: 0.012, def: -0.3, wait: { 'US West Coast': 2, China: 0.7, 'Northwest Europe': 0.8 }, ord: { box: 0.8 } }, { grp: 'cycle' });
S('ratehikes', 'mac', -1, 0.35, 18, 'Central banks raise rates fast',
  'Inflation forces the fastest rate rises in decades. Floating-rate ship loans become much more expensive and asset buyers grow cautious.',
  'The US Federal Reserve raised rates by 5.25 points between March 2022 and July 2023.',
  { rate: 3.0, ltv: -0.03, val: { '*': -0.04 } }, { grp: 'rates' });
S('ratecuts', 'mac', 1, 0.35, 12, 'Rate cuts and cheap money',
  'Central banks cut rates to near zero and buy bonds. Borrowing is cheaper and investors look for yield in real assets, ships included.',
  'Emergency rate cuts in 2008–09 and March 2020.',
  { rate: -2.0, margin: -0.2, ltv: 0.03, ord: 0.2, val: { '*': 0.04 } }, { grp: 'rates' });
S('oilcrash', 'mac', 1, 0.3, 18, 'Oil price collapses',
  'Oil prices more than halve. Bunker bills drop, owners’ margins improve and importers fill strategic reserves.',
  'June 2014 to January 2016: Brent fell from $115 to below $30 a barrel.',
  { fuel: -0.4, d: { crude: 0.03, product: 0.02 } }, { grp: 'oilpx' });
S('oilspike', 'mac', -1, 0.3, 8, 'Oil price spike',
  'Supply fears send crude prices to records. Bunker bills balloon, ships slow down and thirsty older ships become uncompetitive.',
  'Brent reached $147 a barrel in July 2008 and passed $120 again in 2022.',
  { fuel: 0.45, q: { '*': 0.01 }, mac: -0.006 }, { grp: 'oilpx' });
S('nearshoring', 'mac', -1, 0.35, 24, 'Nearshoring shortens supply chains',
  'Manufacturers move production closer to consumers. Long-haul container trades lose share to shorter regional routes.',
  'In 2023 Mexico overtook China as the largest source of US imports; “China plus one” investment flowed to Vietnam and India.',
  { d: { box: -0.005 }, haul: { box: -0.035 } });
S('indiaboom', 'mac', 1, 0.35, 18, 'South Asia’s import boom',
  'Fast growth in South Asia lifts imports of coal, crude and LPG.',
  'India’s record coal imports in 2023–24 and its rise to become the third-largest crude importer.',
  { d: { dry: 0.02, crude: 0.015, lpg: 0.045 }, lanes: [['*', 'West India', '*', 1.4], ['*', 'East India', '*', 1.4]] });

// ---------------- finance and capital markets ----------------
S('bankexit', 'fin', -1, 0.3, 24, 'Shipping banks retreat',
  'After heavy losses, traditional ship lenders shrink their books. Loans become scarce and expensive; ordering slows, which helps the market later.',
  'European bank exits of 2012–2018: HSH Nordbank, once the largest ship lender, was sold in 2018 and several UK banks left the sector.',
  { ltv: -0.1, margin: 0.6, ord: -0.3 });
S('fundcollapse', 'fin', -1, 0.25, 18, 'Tax-driven ship funds collapse',
  'Hundreds of retail investor ship funds become insolvent. Their mid-size container ships and bulkers are dumped on the sale-and-purchase market.',
  'The German KG fund crisis of 2009–2013, when hundreds of ship funds went insolvent.',
  { val: { box: -0.12, dry: -0.06 }, d: { box: -0.01 } });
S('leasing', 'fin', 0, 0.35, 24, 'Leasing houses flood shipping with capital',
  'Bank-owned leasing companies offer sale-and-leaseback finance at high leverage. Capital is easy, and so is ordering.',
  'Chinese leasing houses such as ICBC, BoCom and CMB Financial Leasing had become the largest ship financiers by 2019.',
  { ltv: 0.08, margin: -0.3, ord: 0.3 });
S('privateequity', 'fin', 0, 0.3, 18, 'Private equity piles into shipping',
  'Investment funds buy ships near the bottom, then order fuel-efficient newbuildings. Values recover, then the new orders weigh on rates.',
  '2012–2014: funds such as Oaktree and Apollo invested billions in bulkers and tankers, then ordered eco-designs.',
  { val: { '*': 0.07 }, ord: 0.6, nb: 0.05, pnav: 0.05 });
S('bondfreeze', 'fin', -1, 0.3, 12, 'High-yield bond market freezes',
  'Defaults by shipping bond issuers scare investors. Refinancing with bonds becomes very expensive and weaker owners restructure.',
  'Nordic shipping and offshore bond defaults of 2015–16.',
  { bond: 2.5, def: 0.3, margin: 0.3 });
S('ipowindow', 'fin', 1, 0.3, 12, 'Equity window opens for shipping',
  'A wave of shipping listings meets strong demand. Shares trade near or above net asset value.',
  'A wave of US-listed dry bulk and tanker IPOs in 2004–05, and again in 2013–14.',
  { pnav: 0.15, val: { '*': 0.03 } });
S('operatorbust', 'fin', -1, 0.35, 6, 'Major charter operator collapses',
  'An operator that chartered in far more ships than it owns runs out of cash and files for court protection. Owners lose hire and must re-employ their ships.',
  'Korea Line (January 2011), Sanko Steamship (July 2012) and Daiichi Chuo (2015).',
  { def: 0.8, d: { dry: -0.01 } }, { act: 'default:operator' });
S('greenloans', 'fin', 1, 0.35, 12, 'Banks link loan margins to emissions',
  'Lenders sign up to climate-aligned principles and offer sustainability-linked loans. Owners who commit to efficiency targets get cheaper money.',
  'The Poseidon Principles, launched by 11 banks in June 2019, and the sustainability-linked ship loans that followed.',
  { margin: -0.1 }, { dec: { need: 'loans', t: 'Sustainability-linked loan offer', x: 'Your lenders offer to cut margins on all your loans if you commit to fleet efficiency targets, verified each year. Meeting them needs energy-saving devices across the fleet.', o: [
    ['sign', 'Commit to the targets', '−0.15 points on loan margins; {cost} for upgrades; reputation +3', { costPer: 120, margin: -0.15, rep: 3 }],
    ['no', 'Decline', 'Nothing changes', {}]] } });

// ---------------- industry structure ----------------
S('consolidation', 'ind', 1, 0.3, 18, 'Liner mergers tighten capacity discipline',
  'Several carriers merge or are taken over. Fewer, larger lines manage capacity with blank sailings and pay their charter hire reliably.',
  '2016–2018: Maersk bought Hamburg Süd, Hapag-Lloyd merged with UASC, COSCO bought OOCL and the Japanese lines formed ONE.',
  { q: { box: 0.03 }, def: -0.2 });
S('linerbust', 'ind', 0, 0.25, 6, 'A top-ten container line goes bankrupt',
  'A major carrier files for receivership. Its ships are arrested or refused entry, cargo is stranded and chartered-in ships are returned unpaid.',
  'Hanjin Shipping, 31 August 2016: about 90 ships stranded with $14bn of cargo aboard.',
  { def: 0.8, d: { box: -0.01 }, val: { box: -0.05 } }, { act: 'default:liner' });
S('boxorders', 'ind', -1, 0.35, 12, 'Container ship ordering frenzy',
  'Flush with profits, carriers order record numbers of ships. The orderbook climbs past a quarter of the fleet.',
  'Record container ship orders in 2021–22; the orderbook passed 29% of the fleet in 2023.',
  { ord: { box: 1.0 }, nb: { box: 0.1, '*': 0.04 } });
S('lngorders', 'ind', -1, 0.3, 12, 'Record LNG carrier orders',
  'Long-term LNG contracts and energy-security buying bring record LNG carrier orders. Yard slots for all ship types fill years ahead.',
  '2022: about 170 large LNG carriers ordered, a record.',
  { ord: { lng: 1.0 }, nb: { lng: 0.1, '*': 0.03 } });
S('scrapwave', 'ind', 1, 0.35, 9, 'Owners scrap old ships en masse',
  'Poor earnings and decent steel prices persuade owners to demolish older tonnage at record pace, trimming the fleet.',
  '2012: a record of almost 60 million dwt of ships demolished, more than half of it bulk carriers.',
  { demo: { dry: 1.0, '*': 0.4 }, scrap: 0.05 });
S('scrapcollapse', 'ind', -1, 0.3, 9, 'Recycling yards stop buying',
  'A currency crisis and a fatal accident shut the main beaching yards. Cash buyers vanish, scrap prices sink and old ships linger in the market.',
  'The Gadani explosion in Pakistan (November 2016) and Bangladesh’s letter-of-credit crisis of 2022–23.',
  { scrap: -0.25, demo: -0.4 });
S('ecoships', 'ind', 0, 0.3, 18, 'Eco-designs make older ships obsolete',
  'New designs burn 20–30% less fuel. Charterers prefer them, older ships lose value and owners order the new designs.',
  'The “eco-ship” ordering wave of 2013–2015.',
  { val: { '*': -0.05 }, ord: 0.3, demo: 0.2 });
S('slowsteaming', 'ind', 1, 0.3, 18, 'Industry-wide slow steaming',
  'With bunkers expensive and capacity in surplus, carriers cut speeds to 12–18 knots. Each loop needs more ships, absorbing the surplus.',
  'Super-slow steaming by Maersk and others from 2009–2010.',
  { q: { box: 0.04, '*': 0.01 }, fuel: -0.03 });
S('layup', 'ind', 1, 0.3, 9, 'Mass lay-up of surplus ships',
  'Owners and carriers lay up idle tonnage. The withdrawn capacity supports rates for the ships still trading.',
  'Late 2009: about 1.5 million TEU of container ships lay idle, nearly 12% of the fleet.',
  { q: { box: 0.05, dry: 0.01 } });

// ---------------- ships, fuel and maritime services ----------------
S('bunkerbust', 'svc', -1, 0.3, 6, 'Bunker supplier collapse',
  'A large bunker trader goes bankrupt. Physical suppliers who were never paid demand payment from shipowners for fuel already invoiced, and threaten to arrest ships.',
  'OW Bunker’s collapse in November 2014 left owners facing claims from both the estate and the physical suppliers.',
  { fuel: 0.02 }, { dec: { need: 'ship', t: 'Double claim for bunkers', x: 'Your bunker broker has collapsed. The physical supplier of fuel to {ship} says it was never paid and threatens to arrest the ship unless you pay it directly, although the broker’s administrators also claim the money.', o: [
    ['pay', 'Pay the physical supplier', '{cost}; you may recover part from the estate years later', { cost: 450, sz: 1 }],
    ['court', 'Pay into court and let the claimants fight it out', '{cost} in legal fees; 25% chance the ship is arrested for 8 days', { cost: 90, gamble: [0.25, 60, 0, 8] }]] } });
S('badfuel', 'svc', -1, 0.35, 4, 'Contaminated bunkers in a major hub',
  'Fuel blended with chemical waste is sold at a major bunkering port. Ships suffer fuel pump and engine failures.',
  'The Houston (2018) and Singapore (2022) contaminated fuel cases, each affecting more than 100 ships.',
  {}, { dec: { need: 'ship', t: 'Off-spec bunkers aboard', x: 'Lab tests show that fuel just delivered to {ship} contains chemical contaminants linked to engine failures on other ships.', o: [
    ['burn', 'Burn it with extra purification and monitoring', 'No cost now; 40% chance of fuel pump damage: {gcost} and 7 days off-hire', { gamble: [0.4, 600, 0, 7], sz: 1 }],
    ['debunker', 'De-bunker and replace the fuel', '{cost} and 3 days; claim against the supplier later', { cost: 250, off: 3, sz: 1 }]] } });
S('scrubberban', 'svc', -1, 0.3, 12, 'Ports ban scrubber washwater',
  'Ports ban open-loop scrubber discharge. Scrubber ships must burn expensive fuel in port waters and their advantage shrinks.',
  'Open-loop scrubber discharge bans in Singapore (2020), Chinese coastal waters and several EU ports.',
  { spread: -0.3 });
S('steelprice', 'svc', 0, 0.35, 12, 'Steel price surge lifts newbuild costs',
  'Ship plate prices soar. Yards raise newbuild prices; second-hand ships look cheap by comparison and gain value, and scrap steel is worth more.',
  '2021: ship plate prices in China and Korea rose by more than half and newbuild prices rose sharply.',
  { nb: 0.12, val: { '*': 0.04 }, scrap: 0.1 });
S('yardbust', 'svc', 1, 0.3, 12, 'Shipyard bankruptcies',
  'Several over-extended shipyards fail. Some orders are cancelled and others are delayed by months, slowing fleet growth.',
  'STX Offshore & Shipbuilding (2013 and 2016) and the failure of China Rongsheng and dozens of smaller Chinese yards in 2012–2016.',
  { cancel: { '*': 0.08 }, delay: { '*': 2 }, nb: 0.03 }, { act: 'yard' });
S('pandi', 'svc', -1, 0.4, 12, 'Insurers raise premiums after big claims',
  'Large casualties and wreck removals drain the mutual P&I clubs. They announce general increases on all renewals and hull rates harden.',
  'P&I general increases of 5–10% a year in 2019–2023 after claims such as the Golden Ray wreck removal.',
  { ins: 0.12 });
S('boxshortage', 'svc', 1, 0.35, 6, 'Shortage of containers',
  'Empty boxes are stuck in the wrong places. Exporters cannot get containers, new box prices double and carriers reposition empties at any cost.',
  '2020–21: new 20-foot containers cost about $3,500 and Asian exporters waited weeks for boxes.',
  { q: { box: 0.03 }, wait: { China: 0.5 } });

// ---------------- labour, health and society ----------------
S('pandemic', 'soc', -1, 0.2, 12, 'Pandemic shuts borders',
  'A new virus spreads worldwide. Factories close and then reopen, ports stop crew changes and yards close. Crews are stranded at sea beyond their contracts.',
  'COVID-19 in 2020: at the peak about 400,000 seafarers were stuck aboard or unable to join ships.',
  { mac: -0.02, d: { box: -0.06, dry: -0.03, crude: -0.04, product: -0.05, lng: -0.03 }, q: { crude: 0.094, product: 0.095 }, risk: { covid: 2 }, crew: 0.1, delay: { '*': 3 }, wait: { '*': 0.5 } }, { grp: 'pandemic' });
S('westcoast', 'soc', 0, 0.4, 4, 'West Coast dock labour dispute',
  'Dockworkers and terminal employers fail to agree a contract. Slowdowns create long queues at the main West Coast ports.',
  'The US West Coast slowdown of November 2014–February 2015 and the 2002 lockout.',
  { wait: { 'US West Coast': 3, 'Canada West Coast': 1 }, q: { box: 0.025 } });
S('eastcoast', 'soc', 0, 0.4, 1, 'East and Gulf Coast port strike',
  'Longshoremen strike at every port from Maine to Texas. Ships anchor until a deal is struck.',
  'The ILA strike of 1–3 October 2024 at 36 US ports.',
  { wait: { 'US East Coast': 2.5, 'US Gulf': 1.5 }, q: { box: 0.015 } });
S('europestrike', 'soc', 0, 0.45, 2, 'Strikes at North European ports',
  'Dockers and other port workers walk out over pay. Terminals slow down and ships wait or skip calls.',
  'Felixstowe strikes of August–October 2022 and German port strikes in summer 2022.',
  { wait: { 'Northwest Europe': 1.5 }, q: { box: 0.01 } });
S('canadastrike', 'soc', -1, 0.35, 2, 'Port and rail strikes in Canada',
  'Port workers and then railways stop work. Grain, potash and coal exports pile up and ships wait at anchor.',
  'The British Columbia port strike of July 2023 (13 days) and the August 2024 rail lockout.',
  { wait: { 'Canada West Coast': 4 }, lanes: [['Canada West Coast', '*', '*', 0.4]] });
S('officers', 'soc', -1, 0.4, 18, 'Officer shortage pushes up wages',
  'There are too few certified officers for a growing fleet. Senior officers’ wages rise sharply, especially on tankers and gas carriers.',
  'BIMCO/ICS Seafarer Workforce Report 2021: a shortfall of about 26,000 officers.',
  { crew: 0.08, opex: 0.01 });
S('lockdown', 'soc', 0, 0.35, 3, 'Lockdown at a megaport',
  'A city lockdown or an outbreak among dockworkers closes terminals at one of the world’s busiest ports. Ships pile up offshore and carriers skip calls.',
  'Yantian in May–June 2021 and the Shanghai lockdown of April–May 2022.',
  { wait: { China: 2 }, q: { box: 0.035 } });
S('migrants', 'soc', 0, 0.35, 12, 'Migrant crisis at sea',
  'Hundreds of thousands attempt the sea crossing to Europe in unseaworthy boats. Merchant ships are called to rescues.',
  '2014–2015: merchant ships rescued tens of thousands of people in the Mediterranean.',
  {}, { dec: { need: 'ship', t: 'Rescue at sea', x: 'The coastguard asks {ship} to assist an overcrowded boat in distress. The duty to render assistance is absolute; the question is how to handle what follows.', o: [
    ['port', 'Rescue and press for a port of safety', 'About 3 days lost and {cost}; reputation +4', { cost: 60, off: 3, rep: 4 }],
    ['transfer', 'Rescue and transfer survivors to a coastguard vessel', 'About 1.5 days lost and {cost}; reputation +2', { cost: 25, off: 1.5, rep: 2 }]] } });
S('abandonment', 'soc', -1, 0.3, 12, 'Crew abandonment cases surge',
  'Insolvent owners abandon ships and unpaid crews. Port states and unions step up checks of wages and welfare.',
  'About 130 abandonment cases were reported to the ILO and IMO in 2023, a record.',
  { psc: 0.25 }, { dec: { need: 'ship', t: 'Union inspection finds a wage shortfall', x: 'A union inspector boards {ship} and finds that the manning agency has been paying the crew below the agreed scale. Dockers may refuse to work the ship.', o: [
    ['fight', 'Dispute the claim', 'No payment now; 50% chance the ship is blocked for 6 days and reputation −4', { gamble: [0.5, 0, -4, 6] }],
    ['pay', 'Pay the back wages and audit the agency', '{cost}; reputation +2', { cost: 90, rep: 2 }]] } });
S('blockade', 'soc', -1, 0.3, 1, 'Activists blockade a coal port',
  'Climate protesters paddle into the shipping channel of a big coal port. Ship movements stop for days.',
  'Kayak blockades of Newcastle, Australia, in November 2023 and November 2024.',
  { wait: { 'East Australia': 1.5 } });

// ---------------- governance, fraud and compliance ----------------
S('traderfraud', 'gov', -1, 0.3, 6, 'Fraud at a big oil trader',
  'A large oil trader collapses after hidden losses and double-pledged cargoes come to light. Banks pull trade finance from smaller traders and charter defaults rise.',
  'Hin Leong, Singapore, April 2020, with debts of about $3.5bn; the Qingdao metals financing fraud of 2014.',
  { def: 0.6, margin: 0.15 }, { act: 'default:trader' });
S('discharges', 'gov', -1, 0.4, 12, 'Crackdown on illegal oily-waste discharges',
  'Prosecutors pursue owners whose crews bypass oily-water separators and pay whistleblower awards to crew. Inspectors look harder at engine-room records.',
  'US prosecutions under the Act to Prevent Pollution from Ships; Princess Cruises paid a $40m penalty in 2016.',
  { psc: 0.3 }, { dec: { need: 'ship', t: 'Whistleblower report: illegal discharges', x: 'A crew member reports that the engine room on {ship} has been bypassing the oily-water separator. The evidence may already be with the authorities.', o: [
    ['quiet', 'Dismiss the engineers and handle it internally', '{cost} now; 35% chance of prosecution later: {gcost} and reputation −15', { cost: 150, gamble: [0.35, 4000, -15, 0] }],
    ['report', 'Self-report to the flag state and coast guard, retrain the crew', '{cost} in fines and training; reputation +2', { cost: 600, rep: 2 }]] } });
S('bribery', 'gov', -1, 0.45, 12, 'Port officials demand facilitation payments',
  'Officials in several ports hold up clearance unless crews hand over cash or cigarettes. Anti-bribery laws forbid such payments.',
  'The Maritime Anti-Corruption Network, founded in 2011, has logged many thousands of demands from officials.',
  { wait: { 'West Africa': 0.8 } }, { dec: { need: 'ship', t: 'Demand for a facilitation payment', x: 'Port officials say {ship} cannot clear until the master hands over cash and cigarettes.', o: [
    ['pay', 'Pay quietly', '{cost}; 15% chance of an anti-bribery investigation: {gcost} and reputation −10', { cost: 8, gamble: [0.15, 1500, -10, 0] }],
    ['refuse', 'Refuse and escalate through the anti-corruption network', 'About 2 days of delay; reputation +2', { off: 2, rep: 2 }]] } });
S('darkfleet', 'gov', 0, 0.4, 18, 'Shadow fleet and sanctions evasion',
  'A grey market grows of old tankers with obscure owners, switched-off transponders and ship-to-ship transfers. Enforcement tightens with designations and port bans.',
  'From 2022 several hundred tankers joined the “dark fleet”; the US began designating such tankers in October 2023.',
  { fleet: { crude: -0.015, product: -0.01 }, ins: 0.04, psc: 0.2 }, { dec: { need: 'ship', segs: 'crude product', t: 'A lucrative cargo with a sanctions question', x: 'A trader offers {ship} a premium voyage: loading by ship-to-ship transfer at sea, buyer details vague, origin papers unclear.', o: [
    ['take', 'Accept the fixture', '+{gain} premium; 30% chance of a sanctions designation: {gcost}, 20 days lost and reputation −20', { gain: 1200, gamble: [0.3, 6000, -20, 20] }],
    ['screen', 'Accept only with full screening and attestations', 'The trader walks away; reputation +1', { rep: 1 }]] } });
S('antitrust', 'gov', -1, 0.3, 12, 'Regulators curb carrier cooperation',
  'Competition authorities end exemptions for liner consortia and fine carriers for price-fixing. Capacity discipline weakens.',
  'The EU let its liner consortia block exemption expire in April 2024; car carriers were fined €395m in 2018.',
  { q: { box: -0.02 } });
S('nocscandal', 'gov', -1, 0.25, 12, 'Corruption probe at a national oil company',
  'A bribery scandal freezes contracts at a state oil company. Tanker and offshore projects stall and local shipyards lose orders.',
  'Brazil’s “Car Wash” investigation of Petrobras from 2014.',
  { d: { AFRA: -0.02, crude: -0.008 }, lanes: [['Brazil', '*', 'crude', 0.6]] });
S('deflag', 'gov', 1, 0.3, 6, 'Flag registry purges sanctioned tankers',
  'A major flag state strikes dozens of tankers linked to sanctioned trades off its register. Without flag or insurance they leave the mainstream market.',
  'Panama removed about 60 tankers linked to Iran and Syria from its register in 2019.',
  { fleet: { crude: -0.008, product: -0.005 }, psc: 0.15 });
S('insfraud', 'gov', -1, 0.25, 9, 'Insurance fraud scandal',
  'Investigators prove that a “pirate attack” was staged to claim the insurance on an old tanker. Underwriters raise rates and scrutinise claims.',
  'Brillante Virtuoso, 2011: an English court found in 2019 that the attack had been staged with the owner’s involvement.',
  { ins: 0.06 });

// ---------------- environment, weather and disasters ----------------
S('tsunami', 'env', 0, 0.2, 14, 'Earthquake and tsunami hit a big importer',
  'A massive earthquake and tsunami damage ports and close nuclear power plants. The country imports far more LNG and fuel oil while its steel output dips.',
  'The Tōhoku earthquake of 11 March 2011: Japan shut its nuclear fleet and its LNG imports rose about 12% in 2011.',
  { d: { lng: 0.08, product: 0.025, dry: -0.01 }, wait: { Japan: 1.5 }, lanes: [['*', 'Japan', 'LNG', 2]] });
S('hurricane', 'env', 0, 0.45, 3, 'Hurricane hits the refining coast',
  'A major hurricane shuts ports, refineries and offshore platforms. Crude imports stop while product imports from Europe surge to fill shortages.',
  'Katrina and Rita (2005) and Harvey (2017), which shut about a quarter of US refining capacity.',
  { wait: { 'US Gulf': 3 }, lanes: [['US Gulf', '*', '*', 0.4], ['*', 'US Gulf', 'crude', 0.4]], shift: 0.12, d: { MR: 0.075, product: 0.033, crude: -0.01 } }, { mo: [8, 9, 10] });
S('coldwinter', 'env', 1, 0.45, 3, 'Bitter northern winter',
  'A cold snap across Asia and Europe sends gas prices to records. Traders pay almost anything for prompt LNG shipping.',
  'January 2021: Asian spot LNG passed $30/MMBtu and spot LNG carrier rates passed $300,000/day.',
  { d: { lng: 0.05, lpg: 0.02 }, q: { lng: 0.076 }, fuel: 0.05 }, { grp: 'lngwx', mo: [12, 1, 2] });
S('mildwinter', 'env', -1, 0.45, 4, 'Mild winter leaves gas storage full',
  'Warm weather across the northern hemisphere leaves gas storage brimming. LNG cargoes are cancelled or kept at sea for weeks.',
  'Winter 2019–20: Asian spot LNG fell below $2/MMBtu by spring and dozens of US cargoes were cancelled.',
  { d: { lng: -0.08 } }, { grp: 'lngwx', mo: [12, 1, 2] });
S('elnino', 'env', -1, 0.4, 9, 'El Niño droughts hit crops',
  'An El Niño brings drought to Australia, Southeast Asia and southern Africa. Wheat and palm oil exports drop.',
  'The El Niño years of 2015–16 and 2023–24.',
  { d: { HANDY: -0.025, UMAX: -0.015, CH19: -0.02 }, lanes: [['Southeast Asia', '*', 'palm oil', 0.6]] });
S('cyclones', 'env', -1, 0.4, 2, 'Cyclones shut iron ore ports',
  'Tropical cyclones force iron ore ports to evacuate. Shipments drop by millions of tonnes and Capesizes wait at sea.',
  'Cyclone Veronica (March 2019) cost Pilbara exporters 15–20 million tonnes; Cyclone Ilsa followed in 2023.',
  { wait: { 'West Australia': 3 }, lanes: [['West Australia', '*', 'iron ore', 0.4]], d: { CAPE: -0.078, dry: -0.01 } }, { mo: [12, 1, 2, 3, 4] });
S('oilspill', 'env', -1, 0.35, 12, 'Major tanker spill',
  'A loaded tanker breaks up and pollutes a coastline. Port states target older tankers, charterers tighten vetting and insurers raise premiums.',
  'Erika (1999), Prestige (2002) and the Sanchi collision (2018).',
  { psc: 0.4, ins: 0.08, demo: { crude: 0.3, product: 0.2 } });
S('hydrodrought', 'env', 1, 0.35, 5, 'Drought cuts hydropower',
  'A dry season empties reservoirs behind big dams. Power companies burn more imported coal and LNG.',
  'Brazil’s hydro crisis of 2021 (record LNG imports) and Sichuan’s drought in 2022.',
  { d: { lng: 0.04, KMAX: 0.02, dry: 0.01 } });
S('graindrought', 'env', -1, 0.35, 10, 'Drought and a grain export ban',
  'A heatwave destroys a big exporter’s wheat crop and it bans grain exports. Handysizes and Supramaxes lose cargoes.',
  'Russia’s 2010 drought and its grain export ban from August 2010 to June 2011.',
  { d: { HANDY: -0.034, UMAX: -0.024 }, lanes: [['Black Sea', '*', 'wheat', 0.2]] });
S('floods', 'env', -1, 0.35, 3, 'Floods shut coal mines and railways',
  'Torrential rain floods mines and cuts rail lines to coal ports. Exports drop for months.',
  'The Queensland floods of December 2010–January 2011 and Cyclone Debbie in 2017.',
  { lanes: [['East Australia', '*', 'coal', 0.3]], d: { KMAX: -0.022, CAPE: -0.018 } }, { mo: [12, 1, 2, 3] });

// ---------------- technology and energy transition ----------------
S('altfuels', 'tec', 0, 0.35, 18, 'Alternative-fuel ships go mainstream',
  'Big carriers order LNG- and methanol-fuelled ships. Conventional tonnage loses value and newbuild prices rise with the extra equipment.',
  'CMA CGM’s LNG-fuelled 23,000 TEU ships (2020); by 2023 about half of the tonnage ordered could run on alternative fuels.',
  { val: { '*': -0.03 }, ord: 0.2, nb: 0.05 });
S('greencorridors', 'tec', 1, 0.3, 18, 'Green shipping corridors and methanol',
  'Ports, carriers and fuel producers commit to zero-emission corridors. Methanol and ammonia cargoes grow.',
  'The Clydebank Declaration at COP26 (2021) and Laura Maersk, the first methanol-fuelled container ship (2023).',
  { d: { chem: 0.02, lpg: 0.01 }, lanes: [['*', '*', 'methanol', 1.6], ['*', '*', 'ammonia', 1.4]] });
S('digitalports', 'tec', 1, 0.35, 24, 'Digital port calls cut waiting time',
  'Just-in-time arrival systems and electronic trade documents shorten port stays and paperwork.',
  'Rotterdam’s port call optimisation platform (2020) and the UK Electronic Trade Documents Act (2023).',
  { wait: { '*': -0.3 }, port: { '*': -0.03 } });
S('cyberattack', 'tec', -1, 0.35, 6, 'Cyber attack on shipping companies',
  'Malware spreading through business software cripples carriers’ and terminals’ IT systems. Bookings stop and terminals fall back on paper.',
  'NotPetya, June 2017: Maersk rebuilt 4,000 servers and 45,000 PCs at a cost of about $300m.',
  { wait: { '*': 0.3 }, q: { box: 0.01 } }, { dec: { need: 'co', t: 'Ransomware hits your office', x: 'Attackers have encrypted your chartering and accounting systems and demand payment in cryptocurrency.', o: [
    ['pay', 'Pay the ransom', '{cost}; 40% chance the keys fail and you rebuild anyway ({gcost}); reputation −5', { cost: 350, rep: -5, gamble: [0.4, 700, 0, 0] }],
    ['rebuild', 'Restore from backups with an incident-response firm', '{cost}; a few days of manual working', { cost: 800 }]] } });
S('ammonia', 'tec', 1, 0.3, 24, 'Ammonia trade takes off',
  'Low-carbon ammonia projects start exporting to power plants and fertiliser makers. New gas carrier trades develop.',
  'The first blue ammonia shipment, from Saudi Arabia to Japan, in September 2020.',
  { d: { lpg: 0.03, MGC: 0.042 }, lanes: [['*', '*', 'ammonia', 1.8]] });
S('evs', 'tec', -1, 0.35, 24, 'Electric vehicles dent fuel demand',
  'Electric cars take more than half of new car sales in the largest car market. Gasoline and diesel demand stops growing.',
  'Electric and plug-in cars passed half of new car sales in China in 2024.',
  { d: { product: -0.02, crude: -0.01 } });
S('coalexit', 'tec', -1, 0.35, 24, 'Coal power phase-out speeds up',
  'Importers retire coal plants and add renewables. Thermal coal imports fall in mature markets.',
  'The UK closed its last coal power station in September 2024; EU coal imports fell sharply in 2023.',
  { d: { KMAX: -0.03, CAPE: -0.01 }, lanes: [['*', 'Northwest Europe', 'coal', 0.4]] });

// ---------------- more precedents from maritime history ----------------
S('oilembargo', 'geo', -1, 0.12, 6, 'Oil producers embargo the West',
  'Gulf producers cut output and embargo oil sales to countries that back their enemy. Crude prices quadruple, importers ration fuel and the world economy slides into recession. Tankers ordered in the boom find no cargo.',
  'The Arab oil embargo of October 1973 on the US and the Netherlands: oil prices quadrupled and large-tanker spot rates fell by more than three quarters between October and December 1973.',
  { fuel: 0.6, mac: -0.02, d: { VLCC: -0.07, crude: -0.05, product: -0.015 }, lanes: [['Arabian Gulf', 'US Gulf', 'crude', 0.3], ['Arabian Gulf', 'Northwest Europe', 'crude', 0.6]] }, { grp: 'oilpx' });
S('gulfwar', 'geo', 0, 0.15, 7, 'Invasion of a Gulf oil producer',
  'One Gulf state invades its neighbour and a UN embargo stops both countries’ oil exports. Other producers pump flat out to fill the gap, oil prices double, war-risk premiums for Gulf calls soar and charterers keep tankers waiting.',
  'Iraq invaded Kuwait on 2 August 1990; about 4 million barrels a day were lost and oil prices more than doubled by October, until the Gulf War of January–February 1991.',
  { fuel: 0.4, mac: -0.012, ins: 0.1, port: { 'Arabian Gulf': 0.3 }, q: { crude: 0.015 }, lanes: [['Arabian Gulf', '*', 'crude', 0.85]] }, { grp: 'majorwar' });
S('gulfrift', 'geo', 0, 0.3, 24, 'Gulf neighbours blockade a member state',
  'Neighbouring states cut ties with a Gulf country and close their ports to its ships and to cargo bound for it. Containers are stranded at the regional hub, feeder services are rebuilt through other ports and calls take longer.',
  'In June 2017 Saudi Arabia, the UAE and Bahrain closed their ports to Qatar-bound ships; Qatar rerouted its container trade through Sohar and Salalah in Oman until January 2021.',
  { wait: { 'Arabian Gulf': 0.6 }, port: { 'Arabian Gulf': 0.05 }, q: { FEED: 0.03, box: 0.005 } });
S('terror', 'geo', -1, 0.25, 12, 'Terror attacks bring a maritime security clampdown',
  'Terror attacks shake the largest economy and a tanker is bombed at anchor. Governments impose new port security rules and advance cargo checks, war-risk premiums jump and consumers hold back for a while.',
  'The attacks of 11 September 2001 led to the ISPS Code (in force July 2004) and US advance-manifest rules; after the tanker Limburg was bombed off Yemen in October 2002, war-risk premiums for Yemeni calls rose sharply and port traffic there halved.',
  { mac: -0.008, d: { box: -0.015 }, ins: 0.06, psc: 0.2, port: { '*': 0.03 }, wait: { 'US East Coast': 0.5, 'US West Coast': 0.5 } });
S('deltamilitants', 'geo', -1, 0.35, 9, 'Militants sabotage West African oil',
  'Militant groups blow up pipelines and export terminals in a big West African producer. Exports fall by a third, terminals declare force majeure and Suezmaxes lose a staple trade to Europe and Asia.',
  'Attacks by the Niger Delta Avengers cut Nigeria’s oil output to about 1.4 million barrels a day in May 2016, close to a 30-year low; the Forcados terminal was shut for most of the year.',
  { lanes: [['West Africa', '*', 'crude', 0.7]], d: { SUEZ: -0.02 }, port: { 'West Africa': 0.1 }, ins: 0.02 });
S('exportqueue', 'chk', 1, 0.35, 8, 'Coal terminal bottleneck queues bulkers',
  'Coal demand outgrows the rail and terminal capacity of a major export region. Dozens of bulkers wait weeks at anchor to load, tying up a slice of the Panamax and Capesize fleet.',
  'In 2007 the queue off Newcastle, Australia, reached about 70 ships against an average of 23 in 2006, and Dalrymple Bay averaged 38 ships waiting.',
  { wait: { 'East Australia': 5 }, q: { KMAX: 0.025, CAPE: 0.02 } });
S('ballastwater', 'reg', 1, 0.25, 24, 'Ballast water treatment becomes mandatory',
  'A convention requires every ship to fit an approved ballast water treatment system at its next renewal survey. Retrofits cost up to several million dollars, so owners send many older ships to scrap rather than refit them.',
  'The IMO Ballast Water Management Convention entered into force on 8 September 2017; existing ships had to fit treatment systems at their survey from 2019 to 2024.',
  { demo: { dry: 0.4, '*': 0.3 }, opex: 0.005, nb: 0.02, q: { '*': 0.005 } }, { once: true });
S('mlc', 'reg', -1, 0.3, 18, 'Seafarers’ labour charter enters into force',
  'A binding labour convention sets minimum standards for seafarers’ contracts, wages, hours of rest, food and repatriation. Port states inspect working and living conditions and detain ships that fall short.',
  'The ILO Maritime Labour Convention 2006 entered into force on 20 August 2013 and became the fourth pillar of maritime law beside SOLAS, MARPOL and STCW.',
  { crew: 0.03, psc: 0.25 }, { once: true });
S('oreexportban', 'cmd', -1, 0.3, 18, 'Exporter bans unprocessed ore',
  'A big mining country bans exports of raw nickel ore and bauxite to force miners to build smelters at home. Minor-bulk cargoes for Supramaxes and Handysizes disappear until the smelters run.',
  'Indonesia banned exports of unprocessed nickel ore and bauxite on 12 January 2014; its exports of metal ores fell by about 70% in a month. It eased the ban in 2017 and banned nickel ore again from 2020.',
  { d: { UMAX: -0.025, HANDY: -0.02, KMAX: -0.005 } });
S('wtojoin', 'mac', 1, 0.15, 36, 'A giant economy joins the world trading system',
  'A populous, fast-growing country joins the world trade rules. Factories built for export pour out goods, raw material imports climb and container trades grow by double digits a year.',
  'China joined the World Trade Organization in December 2001; its exports grew more than fivefold by 2008 and Chinese ports became the world’s busiest.',
  { mac: 0.012, d: { box: 0.04, dry: 0.025, chem: 0.01 }, ord: { box: 0.3 } }, { once: true });
S('deliverywave', 'ind', -1, 0.3, 12, 'Postponed newbuildings all deliver at once',
  'Ships ordered at the top of the boom, then postponed, leave the yards in a flood. The bulk carrier fleet grows by a tenth in a year, rates sink and values follow; owners scrap older ships to make room.',
  'The dry bulk fleet grew by more than 10% a year in 2010–2012, with a record 12 million dwt delivered in January 2012; the Baltic Dry Index fell to 647 in February 2012.',
  { fleet: { dry: 0.03 }, val: { dry: -0.06 }, nb: { dry: -0.03 }, demo: { dry: 0.3 } });
S('tankerorders', 'ind', -1, 0.3, 12, 'Tanker ordering boom',
  'Record tanker earnings set off an ordering spree. The orderbook swells to a large share of the fleet, yard slots for every ship type fill up and the new tonnage arrives just as the market turns.',
  'More tanker tonnage was on order in 1973 than at any other time, mostly VLCCs; after the oil shock, new ships went straight into lay-up and by 1976 almost a fifth of the fleet was idle.',
  { ord: { crude: 1.0, product: 0.5 }, nb: { crude: 0.08, '*': 0.03 } });
S('epidemic', 'soc', -1, 0.3, 5, 'Regional epidemic in Asia',
  'A new respiratory disease spreads through southern China and Southeast Asia. Ports screen crews and quarantine ships, crew changes are restricted and factories slow down for a few months.',
  'SARS in 2003 spread from southern China to Hong Kong, Singapore and beyond; ports in the region imposed health checks and quarantine on crews.',
  { mac: -0.005, d: { box: -0.015 }, crew: 0.02, wait: { China: 0.4, 'Southeast Asia': 0.2 } }, { grp: 'pandemic' });
S('balticice', 'env', 0, 0.35, 2, 'Severe ice in the Baltic',
  'A hard winter freezes the Gulf of Finland and the northern Baltic. Only ice-class ships may enter, convoys wait for icebreakers and tankers are delayed for days at loading ports.',
  'The winters of 2009–10 and 2010–11 brought the worst Baltic ice in decades; ships waited days for icebreakers in the Gulf of Finland.',
  { wait: { Baltic: 1.5 }, q: { AFRA: 0.015 }, ins: 0.02 }, { mo: [1, 2, 3] });
S('gulffreeze', 'env', 0, 0.3, 1, 'Deep freeze shuts the US Gulf Coast',
  'An Arctic blast freezes wells, power plants and pipelines across the US Gulf Coast. Refineries and petrochemical plants shut, exports stop for days and fuel cargoes are rushed in from Europe.',
  'Winter Storm Uri, February 2021: Gulf Coast refinery runs fell by 28% in a week and more than 60 petrochemical plants reported outages.',
  { wait: { 'US Gulf': 1.5 }, lanes: [['US Gulf', '*', '*', 0.5]], shift: 0.12, d: { MR: 0.04, product: 0.015 } }, { mo: [12, 1, 2] });
S('liquefaction', 'svc', -1, 0.3, 6, 'Wet ore cargoes sink bulk carriers',
  'Several bulk carriers capsize within weeks after their nickel ore cargoes liquefy in heavy seas. Insurers and flag states tighten moisture testing and masters are urged to refuse doubtful cargoes.',
  'Three bulk carriers loaded with Indonesian nickel ore sank between October and December 2010 with the loss of 44 seafarers; Bulk Jupiter sank with a bauxite cargo in January 2015.',
  { psc: 0.1, ins: 0.02 }, { dec: { need: 'ship', segs: 'dry', t: 'Doubtful moisture certificate', x: 'A shipper offers {ship} a cargo of ore. Its moisture certificate looks old and the crew’s can test suggests the cargo is wet.', o: [
    ['test', 'Stop loading and have the cargo tested independently', '{cost} and 3 days lost; reputation +1', { cost: 40, off: 3, rep: 1 }],
    ['load', 'Load on the shipper’s certificate', 'No cost now; 8% chance the cargo shifts at sea: {gcost}, 20 days lost and reputation −10', { gamble: [0.08, 2500, -10, 20], sz: 1 }]] } });
S('boxfire', 'svc', -1, 0.3, 6, 'Fires on container ships',
  'A string of fires on large container ships, many started by undeclared dangerous goods, kills crew and destroys cargo. Insurers raise premiums and carriers tighten cargo screening.',
  'Maersk Honam (March 2018, five crew died) and X-Press Pearl, which burned and sank off Sri Lanka in May–June 2021.',
  { ins: 0.04 }, { dec: { need: 'ship', segs: 'box', t: 'Smoke in a cargo hold', x: 'Smoke is detected in a hold of {ship}. The manifest shows nothing dangerous in that bay.', o: [
    ['divert', 'Flood the hold with CO₂ and divert to the nearest port', '{cost} and 5 days lost', { cost: 250, off: 5, sz: 1 }],
    ['continue', 'Fight it with the crew and keep to the schedule', 'No cost now; 25% chance the fire spreads: {gcost}, 25 days lost and reputation −8', { gamble: [0.25, 2500, -8, 25], sz: 1 }]] } });

// =====================================================================================================
// Hypothetical future scenarios. Not history: plausible shocks for the simulated years from 2026, each
// explained by the real trend or risk it extrapolates (its basis, stored in ref). They never fire before
// their earliest year (y0, default 2026). needs: only while one of these scenarios is running; ends: cuts
// those short (their effects fade out over three months).
// =====================================================================================================
const F = (id, cat, tone, p, dur, t, x, basis, eff, extra) => S(id, cat, tone, p, dur, t, x, basis, eff, Object.assign({ fut: true, y0: 2026 }, extra || {}));

// ---------------- geopolitics and conflict ----------------
F('islandblockade', 'geo', -1, 0.08, 6, 'Naval blockade around a manufacturing island',
  'A naval blockade cuts off one of the world’s main electronics producers. Container lines suspend calls across the region, war-risk cover is withdrawn, factories elsewhere run short of chips and world trade lurches into recession.',
  'Large military exercises around Taiwan in 2022, 2024 and 2025 rehearsed a blockade; a large share of the world’s container ships pass through the Taiwan Strait.',
  { mac: -0.03, d: { box: -0.03, dry: -0.025 }, ins: 0.3, port: { China: 0.25, Korea: 0.1, Japan: 0.1 }, wait: { China: 2, Korea: 0.8, Japan: 0.8 }, def: 1.0, margin: 0.5, pnav: -0.1, val: { '*': -0.05 }, lanes: [['*', 'China', '*', 0.5], ['China', '*', '*', 0.5]] }, { grp: 'majorwar' });
F('hormuz', 'geo', -1, 0.1, 3, 'Strait of Hormuz closed',
  'Mines and missile threats close the strait at the mouth of the Gulf. Crude, LNG and LPG exports from the region stop, oil prices spike and the remaining tankers chase replacement cargoes from the Atlantic.',
  'About a fifth of the world’s oil consumption and of its LNG trade passed through the Strait of Hormuz in 2024 (US EIA); Iran has repeatedly threatened to close it.',
  { lanes: [['Arabian Gulf', '*', '*', 0.15]], port: { 'Arabian Gulf': 0.6 }, fuel: 0.6, ins: 0.2, mac: -0.02, d: { VLCC: -0.125, crude: -0.055, lng: -0.015, lpg: -0.105, MGC: -0.08, product: 0.05 } }, { grp: 'majorwar' });
F('sanctionslift', 'geo', -1, 0.3, 12, 'Peace deal lifts oil sanctions',
  'A peace settlement ends the embargo on a major oil exporter. Its barrels return to nearby markets, voyages shorten and hundreds of shadow-fleet tankers drift back into the mainstream market.',
  'Sanctions on Russian oil from 2022 sent its exports to India and China on long voyages and built a shadow fleet of several hundred tankers; lifting them would reverse both.',
  { fleet: { crude: 0.02, product: 0.01 }, d: { crude: 0.005 }, haul: { AFRA: -0.02, SUEZ: -0.02, VLCC: -0.035, product: -0.06 }, lanes: [['Baltic', 'Northwest Europe', '*', 2], ['Black Sea', '*', '*', 1.5], ['Baltic', 'West India', '*', 0.2], ['Black Sea', 'West India', '*', 0.2]], ins: -0.05 }, { once: true, ends: ['oilsanctions', 'iransanctions', 'ukraine'] });
F('reconstruction', 'geo', 1, 0.25, 24, 'Reconstruction boom after a ceasefire',
  'A ceasefire opens the way to rebuilding a war-damaged country. Its ports reopen, grain exports recover and imports of steel, cement and machinery surge.',
  'The World Bank’s February 2025 assessment put Ukraine’s reconstruction and recovery needs at about $524bn over the following decade.',
  { lanes: [['Black Sea', '*', '*', 1.8]], d: { HANDY: 0.03, UMAX: 0.02 }, ins: -0.05 }, { once: true, ends: ['ukraine'] });
F('oilreopens', 'geo', 1, 0.25, 18, 'A sanctioned oil giant reopens',
  'A change of government ends sanctions on a country with vast oil reserves. Investment pours in and crude exports to the US Gulf, Europe and Asia climb.',
  'Venezuela holds the world’s largest proven oil reserves, but US sanctions since 2019 kept its exports low.',
  { lanes: [['Caribbean', '*', 'crude', 2]], d: { AFRA: 0.03, VLCC: 0.02 } }, { once: true });
F('balticstandoff', 'geo', 0, 0.25, 6, 'Naval standoff in the Baltic',
  'After more cables are cut by dragged anchors, navies escort, board and detain suspicious ships. Insurers raise premiums and Baltic loadings slow.',
  'Undersea cables and pipelines in the Baltic were damaged by ships’ anchors in 2023 and 2024; NATO launched its Baltic Sentry patrols in January 2025.',
  { wait: { Baltic: 2 }, ins: 0.15, psc: 0.3, q: { AFRA: 0.045, crude: 0.008, product: 0.007 }, lanes: [['Baltic', '*', '*', 0.6]] });
F('redseareturn', 'geo', -1, 3, 6, 'Red Sea reopens to shipping',
  'A truce ends the attacks and carriers return to the Suez route. The diversion around Africa unwinds, bunched arrivals clog European ports for a few weeks and a lot of capacity is suddenly spare.',
  'Diversions around the Cape of Good Hope absorbed a significant share of container capacity in 2024–25; when Suez reopened in 1975, tonne-miles fell quickly.',
  { wait: { Mediterranean: 1, 'Northwest Europe': 1 }, ins: -0.05 }, { needs: ['redsea', 'canalwar'], ends: ['redsea', 'canalwar'] });
F('blocs', 'geo', 0, 0.3, 30, 'Trade splits into rival blocs',
  'Sanctions, export controls and “friend-shoring” split world trade into rival blocs. Efficient direct routes give way to longer, roundabout ones; manufactured trade shrinks while commodity tonne-miles grow.',
  'IMF research in 2023 estimated that severe geoeconomic fragmentation could cost up to 7% of world output in the long run.',
  { mac: -0.01, d: { box: -0.042 }, haul: { box: 0.02, dry: 0.015, crude: 0.025 } });

// ---------------- chokepoints and infrastructure ----------------
F('arcticroute', 'chk', -1, 0.3, 6, 'Arctic route opens for summer trade',
  'Record ice melt lets ordinary ice-class ships use the Northern Sea Route for months. Some Asia–Europe cargoes take the short northern passage.',
  'Arctic September sea ice has shrunk by roughly 12% per decade since satellite records began in 1979.',
  { haul: { box: -0.015, lng: -0.022, dry: -0.013 } }, { y0: 2032, mo: [7, 8, 9] });
F('canalreservoir', 'chk', -1, 0.3, 24, 'New reservoir secures canal water',
  'A new reservoir ends the canal’s drought restrictions. Transits return to normal, but tolls rise to pay for it.',
  'Panama’s canal authority plans a Río Indio reservoir to secure the canal’s water supply, targeted for the early 2030s.',
  { haul: { lpg: -0.024, lng: -0.012 }, toll: 0.1 }, { y0: 2031, once: true });
F('canaltolls', 'chk', -1, 0.35, 24, 'Canals raise tolls sharply',
  'Both major canals raise tolls to fund expansion and offset lost traffic. Some owners send ships the long way round.',
  'The Suez Canal raised most tolls by 15% in 2023 and the Panama Canal introduced a new, higher toll structure the same year.',
  { toll: 0.35, haul: { lpg: 0.012, KMAX: 0.009 } });
F('straitcollision', 'chk', 0, 0.25, 1, 'Collision blocks a busy strait',
  'Two large ships collide in a narrow strait and a wreck blocks the deep-water lane. Ships queue for days while salvors clear it.',
  'The Singapore Strait is one of the world’s busiest waterways, and the Ever Given showed how one casualty can block a chokepoint.',
  { wait: { 'Southeast Asia': 2 }, q: { '*': 0.01 }, ins: 0.02 });

// ---------------- regulation and policy ----------------
F('carbonprice', 'reg', 0, 0.4, 24, 'Global carbon price on shipping takes effect',
  'Ships must pay for emissions above a tightening fuel-intensity limit. Older, thirstier ships fall out of favour, slow steaming spreads and dual-fuel orders accelerate.',
  'The IMO Net-Zero Framework approved in April 2025 would price emissions above set limits from about 2028; its adoption was postponed in October 2025.',
  { eua: 0.3, fuel: 0.08, demo: 0.4, ord: 0.4, nb: 0.05, val: { '*': -0.04 }, q: { '*': 0.01 } }, { y0: 2028, once: true });
F('speedlimit', 'reg', 1, 0.2, 24, 'Mandatory speed limits for ships',
  'Regulators cap ship speeds to cut emissions. Every trade needs more ships for the same cargo, absorbing surplus tonnage.',
  'France and others proposed regulating ship speeds at the IMO in 2019; slower steaming cuts fuel burn and emissions sharply.',
  { q: { '*': 0.04, box: 0.03 }, fuel: -0.05 }, { y0: 2027, once: true });
F('globaleca', 'reg', -1, 0.3, 24, 'Emission control areas cover most coasts',
  'Strict sulphur and nitrogen limits spread to most coastal waters. Ships burn more expensive low-sulphur fuel and scrubbers pay back faster.',
  'The Mediterranean became an emission control area in May 2025, and the IMO adopted new ones for the Canadian Arctic and the Norwegian Sea in 2025.',
  { fuel: 0.05, spread: 0.3, opex: 0.005 }, { y0: 2027, once: true });
F('plasticscap', 'reg', -1, 0.25, 24, 'Global plastics treaty caps production',
  'A treaty limits new plastic production. Petrochemical expansion stalls, and with it trade in polymers, feedstock LPG and chemicals.',
  'UN negotiations on a global plastics treaty began in 2022; the August 2025 session ended without agreement.',
  { d: { chem: -0.03, lpg: -0.02 } }, { y0: 2027, once: true });
F('fuelmandates', 'reg', 0, 0.3, 24, 'Green fuel mandates tighten',
  'Fuel-intensity rules tighten faster than expected. Owners blend biofuels and buy methanol and ammonia, lifting fuel bills and chemical and gas tanker trades.',
  'FuelEU Maritime requires the greenhouse-gas intensity of ships’ energy to fall 2% in 2025, 6% in 2030 and 80% by 2050.',
  { fuel: 0.1, d: { chem: 0.03, lpg: 0.02 }, lanes: [['*', '*', 'methanol', 1.5], ['*', '*', 'ammonia', 1.5]] }, { y0: 2028 });

// ---------------- commodities and cargo flows ----------------
F('newmine', 'cmd', 1, 0.35, 24, 'New iron ore mega-mine ramps up',
  'A giant West African iron ore project reaches full output. High-grade ore travels the long route to Asia on Capesizes.',
  'Simandou in Guinea shipped its first iron ore in late 2025 and is designed for about 120 million tonnes a year, mostly for China.',
  { d: { CAPE: 0.028 }, haul: { CAPE: 0.04 } }, { once: true });
F('steelpeak', 'cmd', -1, 0.35, 30, 'Steel output peaks in the largest importer',
  'Construction shrinks and steel output falls in the world’s biggest iron ore buyer. Ore imports drop while surplus steel is exported.',
  'China’s steel exports reached about 110 million tonnes in 2024, the most since 2015, as property construction shrank.',
  { d: { CAPE: -0.06, dry: -0.01, UMAX: 0.01 } });
F('steelboom', 'cmd', 1, 0.35, 24, 'South Asian steel boom',
  'New blast furnaces in South Asia raise imports of iron ore and coking coal.',
  'India’s National Steel Policy aims for 300 million tonnes a year of steelmaking capacity by 2030.',
  { d: { CAPE: 0.04, KMAX: 0.02 }, lanes: [['*', 'East India', '*', 1.4], ['*', 'West India', '*', 1.3]] });
F('peakoil', 'cmd', -1, 0.3, 36, 'Oil demand peaks',
  'Electric vehicles, efficiency and fuel switching flatten world oil demand. Crude and product trade stop growing and tanker ordering dries up.',
  'The IEA’s 2023 and 2024 World Energy Outlooks projected oil demand peaking before 2030 under stated policies.',
  { d: { crude: -0.03, product: -0.02 }, ord: { crude: -0.3, product: -0.2 } }, { y0: 2028 });
F('lngsurge', 'cmd', 0, 0.4, 18, 'LNG supply wave meets a record fleet',
  'New liquefaction plants flood the market with cheap LNG and trade grows, but so does the fleet. Owners scrap older steam-turbine carriers in large numbers.',
  'Large US and Qatari liquefaction projects are scheduled between 2026 and 2030, after record LNG carrier orders; older steam-turbine carriers began going for scrap in 2024–25.',
  { d: { lng: 0.05 }, demo: { lng: 1.2 }, ord: { lng: -0.4 } });
F('datacentres', 'cmd', 1, 0.3, 24, 'Data-centre boom lifts power fuel demand',
  'Artificial intelligence drives a wave of power-hungry data centres. Utilities burn more gas and coal, lifting LNG and coal imports.',
  'In 2025 the IEA projected that electricity use by data centres would more than double by 2030.',
  { d: { lng: 0.05, KMAX: 0.02 }, mac: 0.005 });
F('minerals', 'cmd', 1, 0.3, 24, 'Critical minerals rush',
  'Electrification lifts demand for copper, nickel and lithium. Concentrates, ores and battery materials fill Handysizes and Supramaxes.',
  'The IEA’s Global Critical Minerals Outlook expects strong demand growth for copper, lithium and nickel with electrification.',
  { d: { HANDY: 0.03, UMAX: 0.02 } });
F('breadbaskets', 'cmd', -1, 0.25, 9, 'Simultaneous harvest failures',
  'Heat and drought hit several grain belts in the same season. Export volumes fall and governments hoard stocks.',
  'Research on climate change warns of rising odds of simultaneous crop failures in the main breadbaskets (Gaupp and others, 2020).',
  { d: { HANDY: -0.03, UMAX: -0.03, KMAX: -0.02 }, mac: -0.005 });
F('coalcollapse', 'cmd', -1, 0.3, 24, 'Coal imports collapse in the largest buyer',
  'Record solar and wind installations push coal out of the power mix. Seaborne thermal coal imports fall steeply.',
  'China installed record solar and wind capacity in 2024, while its coal imports also hit a record of about 540 million tonnes.',
  { d: { KMAX: -0.058, CAPE: -0.022 }, lanes: [['*', 'China', 'coal', 0.5]] });

// ---------------- macroeconomy and trade ----------------
F('techbust', 'mac', -1, 0.3, 12, 'Technology bubble bursts',
  'An investment bubble in artificial intelligence bursts. Stock markets fall, consumers cut back and capital for shipping dries up.',
  'Record AI-related investment and share valuations in 2024–25 drew comparisons with the 2000 dot-com bubble.',
  { mac: -0.02, d: { '*': -0.02, box: -0.03 }, pnav: -0.12, val: { '*': -0.04 }, def: 0.4 }, { grp: 'cycle' });
F('decoupling', 'mac', -1, 0.3, 30, 'Full trade decoupling between the two largest economies',
  'Tariffs and export controls cut most direct trade between the US and China. Supply chains reroute through third countries at higher cost.',
  'US export controls on advanced chips from 2022 and successive tariff rounds between 2018 and 2025.',
  { d: { box: -0.045, lpg: -0.005 }, haul: { box: 0.01 }, mac: -0.01, lanes: [['US Gulf', 'China', '*', 0.3], ['Brazil', 'China', 'soybeans', 1.5], ['US Gulf', 'Japan', 'LPG', 1.4], ['US Gulf', 'West India', 'LPG', 2]] });
F('africatrade', 'mac', 1, 0.3, 30, 'African free trade takes off',
  'A continental free trade area starts to work in practice. Port investment and intra-African trade grow quickly.',
  'The African Continental Free Trade Area, trading since January 2021, covers almost every African country.',
  { d: { box: 0.015, product: 0.01 }, lanes: [['*', 'East Africa', '*', 1.4], ['West Africa', '*', '*', 1.3]] });
F('indiahub', 'mac', 1, 0.35, 30, 'India becomes a manufacturing hub',
  'Manufacturers shift production to South Asia. Container volumes, crude imports and LPG demand rise.',
  'India’s production-linked incentive schemes since 2020 and “China plus one” strategies drew electronics and other manufacturing.',
  { d: { box: 0.02, crude: 0.012, lpg: 0.032 }, lanes: [['*', 'West India', '*', 1.3]] });
F('debtcrisis', 'mac', -1, 0.3, 14, 'Emerging-market debt crisis',
  'Several large emerging economies cannot refinance their debts. Currencies fall, imports are cut and charterers from those countries struggle to pay.',
  'Global public debt passed $100 trillion in 2024 (IMF), and Zambia, Sri Lanka and Ghana defaulted after 2020.',
  { mac: -0.015, d: { dry: -0.03, box: -0.02 }, def: 0.6, margin: 0.3 }, { grp: 'cycle' });
F('stagflation', 'mac', -1, 0.3, 18, 'Stagflation squeeze',
  'Inflation returns while growth stalls. Running costs and wages climb, rates rise again and trade growth fades.',
  'The 1970s combined high inflation with weak growth; the inflation of 2021–23 showed how quickly ship running costs can rise.',
  { mac: -0.012, opex: 0.03, crew: 0.04, rate: 1.0, d: { '*': -0.02 } }, { grp: 'cycle' });
F('consumerstimulus', 'mac', 1, 0.3, 12, 'Consumer stimulus in the largest importer',
  'The world’s largest importer launches a big push to raise household spending. Imports of consumer goods, energy and raw materials pick up.',
  'China announced broad stimulus measures in September 2024 and has repeatedly pledged to boost household consumption.',
  { d: { box: 0.04, dry: 0.03, crude: 0.02, lpg: 0.02 }, mac: 0.012 }, { grp: 'cycle' });

// ---------------- finance and capital markets ----------------
F('privatecredit', 'fin', 0, 0.35, 24, 'Private credit funds replace banks',
  'Private credit funds and alternative lenders take over much of ship finance. Money is available at higher leverage, but at a price.',
  'Private credit funds and Asian lessors took a growing share of ship finance in the 2020s as European banks shrank their books.',
  { ltv: 0.05, margin: 0.3, ord: 0.2 });
F('lessorretreat', 'fin', -1, 0.3, 18, 'Leasing houses pull back',
  'A credit squeeze at home forces bank-owned leasing companies to stop new ship deals and sell assets. Refinancing gets harder and dearer.',
  'Chinese lessors became the largest ship financiers by 2019, so a retreat would leave a big gap.',
  { ltv: -0.08, margin: 0.5, ord: -0.3 });
F('tokenised', 'fin', 1, 0.25, 12, 'Tokenised ship shares draw retail money',
  'Digital-asset platforms sell fractional stakes in ships to retail investors. Money pours in and values rise, for a while.',
  'Tokenisation of real-world assets grew in 2024–25; Germany’s retail ship funds showed how fast such money comes and goes.',
  { pnav: 0.1, val: { '*': 0.03 } });
F('brownpenalty', 'fin', 0, 0.3, 24, 'Lenders shun high-emission ships',
  'Banks reporting on climate alignment price emissions into loans. Finance for older, less efficient ships gets scarcer and dearer, and more of them go for scrap.',
  'Signatories of the Poseidon Principles report each year how their ship loan books align with climate targets.',
  { ltv: -0.03, margin: 0.2, demo: 0.2 });
F('bankpanic', 'fin', -1, 0.25, 9, 'Banking panic',
  'A run on several banks spreads fear through credit markets. Central banks cut rates, but lenders tighten anyway.',
  'The failures of Silicon Valley Bank and the rescue of Credit Suisse in March 2023.',
  { margin: 0.5, ltv: -0.05, def: 0.3, pnav: -0.06, rate: -1.0 });

// ---------------- industry structure ----------------
F('boxpricewar', 'ind', -1, 0.4, 12, 'Container price war as new ships flood in',
  'Record deliveries meet flat demand. Carriers fight for market share, freight rates collapse and charter rates follow; old ships go for scrap.',
  'The container ship orderbook reached around 30% of the fleet in 2025 as carriers ordered with Red Sea-era profits.',
  { d: { box: -0.05 }, def: 0.4, demo: { box: 0.6 } });
F('tankercliff', 'ind', 1, 0.35, 18, 'Ageing tankers hit the vetting cliff',
  'A large generation of tankers passes 20 years old. Oil majors stop chartering them and many go for scrap, tightening the fleet.',
  'By the mid-2020s an unusually large share of the tanker fleet was over 15 years old while the orderbook stayed small.',
  { demo: { crude: 0.8, product: 0.6 }, fleet: { crude: -0.015 } });
F('yardsurge', 'ind', -1, 0.3, 24, 'New yard capacity floods in',
  'Shipyards expand capacity and cut prices to win orders. Cheaper newbuildings encourage ordering across segments.',
  'China won around 70% of world newbuilding orders in 2024 and kept adding capacity.',
  { nb: -0.1, ord: 0.3 });
F('westernyards', 'ind', 0, 0.25, 24, 'Western shipbuilding revival',
  'Governments subsidise shipbuilding at home and require part of national cargo to travel on locally built ships. Some orders move to dearer Western yards.',
  'The SHIPS for America Act, introduced in the US Congress in December 2024, proposed subsidies and cargo preference for US-built ships.',
  { nb: 0.04, port: { 'US Gulf': 0.05, 'US East Coast': 0.05, 'US West Coast': 0.05 } });

// ---------------- ships, fuel and maritime services ----------------
F('greenfuelgap', 'svc', -1, 0.3, 12, 'Green fuel shortage',
  'Hundreds of methanol- and ammonia-capable ships deliver before fuel plants are ready. Green fuel prices spike and ships burn fossil fuel and pay carbon costs instead.',
  'By 2025 orders for methanol- and ammonia-capable ships far outpaced announced supplies of green fuel.',
  { fuel: 0.15, eua: 0.1, d: { chem: 0.02 } }, { y0: 2028 });
F('ammoniaaccident', 'svc', -1, 0.25, 9, 'Ammonia bunkering accident',
  'A leak during ammonia bunkering injures port workers. Ports suspend ammonia bunkering, insurers reassess and the uptake of ammonia fuel slows.',
  'Ammonia is highly toxic; the first ammonia-fuelled ships and bunkering trials started around 2024–25.',
  { ins: 0.08, psc: 0.2, ord: -0.1 }, { y0: 2029 });
F('warcover', 'svc', -1, 0.2, 3, 'War-risk insurers cancel cover',
  'Underwriters cancel war-risk cover across several regions at seven days’ notice. Owners scramble for new cover at much higher rates.',
  'War-risk underwriters cancelled cover for the Black Sea and the Red Sea at short notice in 2022–24.',
  { ins: 0.25, port: { '*': 0.05 } });
F('fakecerts', 'svc', -1, 0.3, 9, 'Fake certificates scandal',
  'Investigators uncover a ring selling forged class and flag certificates. Port states inspect every suspect ship and detentions jump.',
  'An IMO Assembly resolution in December 2023 urged action against fraudulent registration and documents used by the shadow fleet.',
  { psc: 0.4, ins: 0.03 });
F('spareparts', 'svc', -1, 0.3, 9, 'Engine spare-parts shortage',
  'Supply-chain problems leave engine makers short of key parts. Repairs take longer, running costs rise and newbuilding deliveries slip.',
  'Supply-chain disruption in 2021–22 lengthened delivery times for ship engines and components.',
  { opex: 0.02, delay: { '*': 1 } });

// ---------------- labour, health and society ----------------
F('newpandemic', 'soc', -1, 0.12, 10, 'New pandemic shuts borders',
  'A new virus spreads worldwide. Borders close, crew changes stop again and yards and factories shut for weeks.',
  'The WHO adopted a pandemic agreement in May 2025 to prepare for the next pandemic; H5N1 bird flu spread widely among animals from 2021.',
  { mac: -0.015, d: { box: -0.04, dry: -0.02, crude: -0.03, product: -0.03, lng: -0.02 }, q: { crude: 0.062, product: 0.062 }, risk: { covid: 2 }, crew: 0.08, delay: { '*': 2 }, wait: { '*': 0.4 } }, { grp: 'pandemic' });
F('automationstrike', 'soc', 0, 0.3, 1, 'Global dockworker strike against automation',
  'Dockworkers’ unions in several countries strike together against terminal automation. Ports across the world slow to a crawl.',
  'Automation was a central issue in the 2024 strike at US East and Gulf Coast ports.',
  { wait: { '*': 1.5 }, q: { box: 0.02 } });
F('heatstress', 'soc', -1, 0.35, 3, 'Extreme heat limits port work',
  'Record heatwaves force ports to stop outdoor work in the hottest hours. Loading and discharging slows across the Gulf and South Asia.',
  'Gulf states ban outdoor work at midday in summer, and heatwaves are becoming more frequent and intense.',
  { wait: { 'Arabian Gulf': 1, 'West India': 1, 'East India': 1, 'Red Sea': 1 }, crew: 0.02 }, { y0: 2027, mo: [6, 7, 8] });
F('warzonecrews', 'soc', -1, 0.25, 9, 'Seafarers refuse war-zone voyages',
  'Unions declare more sea areas warlike operations areas. Crews may refuse to sail there and must be paid double while transiting.',
  'Under IBF agreements seafarers could refuse to sail through the Red Sea and Gulf of Aden after these were designated warlike areas in 2024.',
  { crew: 0.06 });
F('wagefloor', 'soc', -1, 0.3, 24, 'Seafarer wage floor raised',
  'The international minimum wage for seafarers rises sharply after a campaign over living costs.',
  'The ILO’s Joint Maritime Commission periodically raises the minimum basic wage for able seafarers.',
  { opex: 0.015, crew: 0.05 });

// ---------------- governance, fraud and compliance ----------------
F('shadowseizures', 'gov', 1, 0.35, 12, 'Coastal states seize shadow-fleet tankers',
  'European navies board and detain uninsured tankers with false flags. Shadow-fleet tankers are taken out of service and compliant tonnage gains.',
  'In 2025 European states began boarding shadow-fleet tankers; French forces boarded one off France’s Atlantic coast in October 2025.',
  { fleet: { crude: -0.01, product: -0.005 }, psc: 0.3, wait: { Baltic: 1 }, ins: 0.03 });
F('forgeddocs', 'gov', -1, 0.3, 9, 'AI-forged trade documents',
  'Fraudsters use generative AI to forge bills of lading and warehouse receipts. Banks pull back from commodity trade finance and smaller charterers default.',
  'Fake documents featured in the Qingdao metals fraud (2014) and the Hin Leong collapse (2020).',
  { def: 0.4, margin: 0.1 });
F('scffraud', 'gov', -1, 0.25, 6, 'Supply-chain finance firm collapses',
  'A fast-growing trade-finance firm collapses amid fraud allegations. Its clients lose funding and some charterers stop paying.',
  'Greensill Capital collapsed in March 2021, leaving clients and investors with large losses.',
  { def: 0.5, margin: 0.2 });
F('emissionsaudit', 'gov', -1, 0.3, 12, 'Emissions data under scrutiny',
  'Regulators and verifiers audit ships’ fuel and emissions reports after cases of under-reporting. Penalties for false data are steep.',
  'Ship emissions are reported and verified under the EU MRV regulation since 2018 and drive carbon costs under the EU ETS since 2024.',
  { psc: 0.1 }, { dec: { need: 'ship', t: 'Verifier queries your emissions data', x: 'An emissions verifier finds gaps between fuel bills and the reported consumption of {ship}.', o: [
    ['defend', 'Stand by the figures', 'No cost now; 25% chance of a penalty: {gcost} and reputation −10', { gamble: [0.25, 1800, -10, 0] }],
    ['restate', 'Restate the data and buy the extra allowances', '{cost}; reputation +1', { cost: 120, sz: 1, rep: 1 }]] } });

// ---------------- environment, weather and disasters ----------------
F('stormsurge', 'env', -1, 0.35, 3, 'Storm surge floods a megaport',
  'A powerful typhoon and storm surge flood terminals at the world’s busiest port complex. Cranes stop for days and backlogs build.',
  'Typhoon In-Fa (2021) and Typhoon Bebinca (2024) halted operations at Shanghai and Ningbo-Zhoushan; sea-level rise worsens storm surges.',
  { wait: { China: 1.5 }, port: { China: 0.1 }, ins: 0.03 }, { mo: [7, 8, 9, 10] });
F('megadrought', 'env', -1, 0.2, 6, 'Megadrought hits rivers and a canal',
  'A continent-wide drought lowers rivers and the canal’s lakes at the same time. Barges stop, canal transits are cut and grain and energy flows reroute.',
  'Between 2022 and 2023 droughts hit the Rhine, the Mississippi, the Yangtze and the Panama Canal.',
  { risk: { panamaDry: 2 }, wait: { 'Northwest Europe': 1 }, lanes: [['US Gulf', '*', 'grain', 0.5]], q: { lng: 0.02, product: 0.015 } }, { y0: 2028 });
F('sealevel', 'env', -1, 0.2, 36, 'Sea-level rise forces port rebuilding',
  'Ports raise quays, breakwaters and storage yards against higher seas and storms. The cost is passed on in port dues and works slow operations.',
  'The IPCC’s Sixth Assessment Report projects global sea-level rise of roughly 0.3 to 1 metre by 2100, depending on emissions.',
  { port: { '*': 0.06 }, wait: { '*': 0.2 } }, { y0: 2035 });
F('highseas', 'env', 0, 0.25, 24, 'Protected areas on the high seas',
  'New marine protected areas close some ocean areas to shipping or impose speed limits. A few routes get slightly longer.',
  'The High Seas Treaty (BBNJ) reached 60 ratifications in September 2025 and enters into force in January 2026.',
  { haul: { '*': 0.007 } });
F('climatepremium', 'env', -1, 0.3, 12, 'Insurers price in climate risk',
  'After a run of costly storms and floods, hull and cargo insurers raise premiums and tighten terms for exposed regions.',
  'Insured losses from natural catastrophes have exceeded $100bn a year since 2020 (Swiss Re).',
  { ins: 0.08 });

// ---------------- technology and energy transition ----------------
F('autonomous', 'tec', 1, 0.3, 36, 'Autonomous ships approved for ocean trades',
  'A binding international code allows remotely supervised ships with small crews. Crew costs fall, older ships lose value and owners order new designs.',
  'The IMO is developing a code for Maritime Autonomous Surface Ships, planned as non-mandatory in 2026 and mandatory around 2032.',
  { crew: -0.12, ins: 0.03, val: { '*': -0.03 }, ord: 0.2 }, { y0: 2032, once: true });
F('windships', 'tec', 1, 0.3, 24, 'Wind-assisted propulsion spreads',
  'Rotor sails and suction wings become standard on new ships and retrofits. Fuel bills fall on suitable routes.',
  'Rotor sails and wing sails were fitted to dozens of ships by 2025, saving roughly 5–20% of fuel on suitable routes.',
  { fuel: -0.06 });
F('co2shipping', 'tec', 1, 0.3, 24, 'Carbon-capture shipping takes off',
  'Industrial plants capture CO₂ and ship it to storage sites under the seabed. A new trade for liquefied gas carriers grows.',
  'Norway’s Northern Lights project began storing CO₂ delivered by dedicated carriers in 2025.',
  { d: { MGC: 0.05, lpg: 0.02 } }, { y0: 2028 });
F('portcyber', 'tec', -1, 0.3, 2, 'Cyber attack shuts a port community system',
  'Hackers take down the systems that coordinate customs, terminals and trucking at Europe’s main ports. Ships wait for days.',
  'A cyber attack shut DP World’s Australian terminals for three days in November 2023.',
  { wait: { 'Northwest Europe': 2 }, port: { 'Northwest Europe': 0.03 } });
F('solarstorm', 'tec', -1, 0.25, 1, 'Solar storm disrupts satellite navigation',
  'A severe geomagnetic storm degrades satellite navigation and communications for days. Ships slow down and pilots restrict movements.',
  'The May 2024 geomagnetic storm, the strongest in two decades, degraded GPS accuracy; the Sun is near the peak of its 11-year cycle.',
  { wait: { '*': 0.5 }, ins: 0.03 });
F('gpsspoofing', 'tec', -1, 0.3, 12, 'GPS spoofing spreads to busy waters',
  'Military jamming and spoofing of satellite navigation spreads around conflict zones. Groundings and near-misses mount; insurers and port states react.',
  'Thousands of ships reported GPS interference in the Baltic, the Black Sea and the Gulf in 2023–25.',
  { ins: 0.04, psc: 0.1, wait: { 'Arabian Gulf': 0.5, Baltic: 0.5 } });

// ---------------- more upside and mixed futures ----------------
F('ammoniatrade', 'cmd', 1, 0.3, 24, 'Clean ammonia export trade takes off',
  'Low-carbon ammonia plants in the US Gulf and the Middle East start exporting to Europe and Asia as fertiliser, fuel and a way to carry hydrogen. Gas carriers gain a new long-haul trade.',
  'Large blue and green ammonia projects in the US Gulf, Saudi Arabia and Oman were under construction in 2024–25, aimed at buyers in Japan, Korea and Europe.',
  { d: { MGC: 0.05, VLGC: 0.018 }, lanes: [['*', '*', 'ammonia', 2]] }, { y0: 2028 });
F('yardcrunch', 'ind', 1, 0.3, 24, 'Shipyard slots sell out',
  'Yards are booked four years ahead. Newbuilding prices climb, ships ordered now arrive late and existing ships become more valuable.',
  'By 2024 the main Chinese and Korean yards had berths booked into 2028, and newbuilding prices reached their highest level since 2008.',
  { nb: 0.12, ord: -0.2, delay: { '*': 2 }, val: { '*': 0.05 } });
F('recovery', 'mac', 1, 0.3, 18, 'Synchronised global upswing',
  'Lower inflation, falling rates and rebuilt inventories lift every big economy at once. Trade grows faster than output.',
  'The synchronised upswing of 2017, when world merchandise trade volume grew by about 5%, the fastest since 2011 (WTO).',
  { mac: 0.015, d: { '*': 0.02, box: 0.03 }, pnav: 0.05 }, { grp: 'cycle' });
F('grandbargain', 'mac', 1, 0.25, 24, 'Grand trade bargain between the two largest economies',
  'The US and China agree to cut tariffs and buy more of each other’s goods. Farm and energy exports to China jump and container trade recovers.',
  'The US–China Phase One deal of January 2020 committed China to buy $200bn of additional US goods; tariff truces followed in 2025.',
  { d: { box: 0.02 }, lanes: [['US Gulf', 'China', '*', 1.8]], mac: 0.005 }, { ends: ['tradewar', 'tariffs', 'decoupling'] });
F('lngasia', 'cmd', 1, 0.3, 24, 'South and Southeast Asia switch to imported gas',
  'Cheaper LNG lets power producers in South and Southeast Asia replace coal and oil. New import terminals open and long-haul LNG demand rises.',
  'Vietnam and the Philippines received their first LNG cargoes in 2023; India aims to raise the share of gas in its energy mix to 15% by 2030.',
  { d: { lng: 0.04, KMAX: -0.01 }, lanes: [['*', 'West India', 'LNG', 1.5]] });
F('scrapboom', 'svc', 1, 0.3, 12, 'Electric steelmakers bid up ship scrap',
  'Steelmakers switching to electric arc furnaces compete for scrap steel. Prices paid for old ships rise and owners send more of them for recycling.',
  'Electric arc furnaces, which melt scrap, are the main route to lower-emission steel; the Hong Kong Convention on ship recycling entered into force in June 2025.',
  { scrap: 0.25, demo: { '*': 0.3 } });
F('greeniron', 'cmd', 0, 0.25, 24, 'Green iron trade begins',
  'Plants using cheap renewable power turn iron ore into iron briquettes near the mines and ship them to steel mills. Ore volumes dip, but a new high-value trade appears for smaller bulk carriers.',
  'Sweden’s HYBRIT pilot produced the first fossil-free sponge iron in 2021, and projects in Australia, Brazil and the Middle East plan to export green iron.',
  { d: { CAPE: -0.02, UMAX: 0.02, KMAX: 0.02 } }, { y0: 2029 });
F('eastafricalng', 'cmd', 1, 0.25, 24, 'New LNG exporters in East Africa',
  'Long-delayed liquefaction projects in East Africa start up, adding long-haul LNG cargoes to Asia and Europe.',
  'TotalEnergies’ Mozambique LNG project, halted by an insurgency in 2021, moved to restart in 2025.',
  { d: { lng: 0.02 }, haul: { lng: 0.012 } }, { once: true });
F('widersanctions', 'geo', 1, 0.3, 18, 'Sanctions widen to more oil producers',
  'Sanctions hit the largest oil companies of a major exporter. Buyers look for cargoes further away, tonne-miles rise and more tankers sail outside the mainstream market.',
  'The US sanctioned Rosneft and Lukoil in October 2025, after the EU and UK had listed hundreds of shadow-fleet tankers.',
  { haul: { crude: 0.04, product: 0.028 }, fleet: { crude: -0.01 }, psc: 0.1, ins: 0.03 });
F('carbontariff', 'reg', 0, 0.3, 24, 'Carbon border tax reshapes commodity trade',
  'Importers into Europe pay for the carbon in steel, aluminium, cement and fertiliser. Low-carbon suppliers win sales and trade routes shift.',
  'The EU Carbon Border Adjustment Mechanism moves from reporting to payments in 2026.',
  { d: { HANDY: -0.01, UMAX: -0.01 }, lanes: [['US Gulf', 'Northwest Europe', 'ammonia', 1.3], ['Caribbean', 'Northwest Europe', 'coal', 0.7]] });

SG.SCENARIOS = L;
SG.SCEN = {}; for (const s of L) SG.SCEN[s.id] = s;

// monthly ramp used for market effects: in over ~2 months, full for the duration, out over 3 months
SG.scenProf = (e, m) => { const t = m - e.m; if (t < 0 || t > e.dur + 3) return 0; return t < 2 ? (t + 1) / 3 : t <= e.dur ? 1 : (e.dur + 3 - t) / 3; };
// value of a class/segment map
SG.scenPick = (v, c) => v == null ? 0 : typeof v === 'number' ? v : (v[c.id] ?? v[c.seg] ?? v['*'] ?? 0);

// plain-language effect list for the interface
SG.scenEffects = sc => {
  const f = sc.eff, out = [], pct = x => (x > 0 ? '+' : '−') + Math.round(Math.abs(x) * 100) + '%';
  const nm = k => k === '*' ? 'all segments' : SG.CLASS[k] ? SG.CLASS[k].name : (SG.SEGMENTS[k] ? SG.SEGMENTS[k].short : k);
  const mapTxt = (m, what) => { if (m == null) return; if (typeof m === 'number') { out.push(`${what} ${pct(m)}`); return; } for (const [k, x] of Object.entries(m)) if (x) out.push(`${what}, ${nm(k)} ${pct(x)}`); };
  // distance first: worked out from today's trade pattern, as a range over the ship sizes of a segment
  const dec = x => (x > 0 ? '+' : '−') + Math.abs(x * 100).toFixed(Math.abs(x) < 0.0995 ? 1 : 0) + '%';
  const haul = (e, sign) => { for (const [seg, v] of Object.entries(SG.SEGMENTS)) { const a = SG.Miles.keys(seg).map(k => sign > 0 ? e.haul[k] : 1 / (1 + e.haul[k]) - 1), lo = Math.min(...a), hi = Math.max(...a); if (Math.max(-lo, hi) >= 0.005) out.push(`Average haul, ${v.short} ${hi - lo < 0.006 ? dec((hi + lo) / 2) : Math.abs(lo) < 0.0005 ? 'up to ' + dec(hi) : Math.abs(hi) < 0.0005 ? 'up to ' + dec(lo) : `${dec(lo)} to ${dec(hi)}`}`); } };
  const tm = SG.Miles; if (tm && tm.moves(sc)) haul(tm.effect(sc), 1);
  if (tm && sc.ends && sc.ends.includes('redsea')) haul(tm.effect(SG.SCEN.redsea), -1);
  if (typeof f.d === 'object') for (const [k, x] of Object.entries(f.d)) out.push(`Cargo volume, ${nm(k)} ${dec(x)}`);
  if (f.q) for (const [k, x] of Object.entries(f.q)) out.push(x > 0 ? `Ships held up (queues, storage, slower sailing), ${nm(k)} ${dec(x)}` : `Ships released by faster turnarounds, ${nm(k)} ${dec(x)}`);
  if (f.mac) out.push(f.mac > 0 ? 'World economy stronger' : 'World economy weaker');
  if (f.risk) for (const k of Object.keys(f.risk)) out.push({ red: f.shut ? 'Suez Canal closed' : 'Red Sea and Suez avoided by most ships', hra: 'Piracy high-risk area, Indian Ocean', gog: 'Piracy risk, Gulf of Guinea', bsea: 'Black Sea war zone', covid: 'Crew changes blocked', panamaDry: 'Panama Canal restricted' }[k] || k);
  if (f.fuel) out.push(`Bunker prices ${pct(f.fuel)}`);
  if (f.spread) out.push(`High/low-sulphur spread ${pct(f.spread)}`);
  if (f.eua) out.push(`Carbon price ${pct(f.eua)}`);
  if (f.rate) out.push(`Interest rates ${f.rate > 0 ? '+' : '−'}${Math.abs(f.rate)} pts`);
  if (f.margin) out.push(`Loan margins ${f.margin > 0 ? '+' : '−'}${Math.abs(f.margin)} pts`);
  if (f.ltv) out.push(`Bank leverage ${f.ltv > 0 ? '+' : '−'}${Math.round(Math.abs(f.ltv) * 100)} pts LTV`);
  if (f.bond) out.push(`Bond coupons +${f.bond} pts`);
  if (f.pnav) out.push(`Share prices vs NAV ${pct(f.pnav)}`);
  mapTxt(f.val, 'Ship values');
  mapTxt(f.nb, 'Newbuild prices');
  mapTxt(f.ord, 'Ordering');
  mapTxt(f.demo, 'Scrapping');
  if (f.scrap) out.push(`Scrap prices ${pct(f.scrap)}`);
  if (f.fleet) for (const [k, x] of Object.entries(f.fleet)) out.push(`Fleet, ${nm(k)} ${pct(x)}`);
  if (f.cancel) out.push(`${Math.round(SG.scenPick(f.cancel, {}) * 100)}% of the orderbook cancelled`);
  if (f.delay) out.push(`Deliveries slip ${SG.scenPick(f.delay, {})} months`);
  if (f.opex) out.push(`Running costs ${pct(f.opex)}`);
  if (f.crew) out.push(`Crew costs ${pct(f.crew)}`);
  if (f.ins) out.push(`Insurance ${pct(f.ins)}`);
  if (f.psc) out.push(`Detention risk ${pct(f.psc)}`);
  if (f.def) out.push(`Charterer defaults ${pct(f.def)}`);
  if (f.toll) out.push(`Canal tolls ${pct(f.toll)}`);
  if (f.port) for (const [k, x] of Object.entries(f.port)) out.push(`Port costs, ${k === '*' ? 'everywhere' : k} ${pct(x)}`);
  if (f.wait) for (const [k, x] of Object.entries(f.wait)) out.push(`Port waits, ${k === '*' ? 'everywhere' : k} ${x > 0 ? '+' : '−'}${Math.abs(x)} days`);
  if (f.lanes) for (const [a, b, cg, x] of f.lanes) out.push(`${cg === '*' ? 'Cargoes' : cg[0].toUpperCase() + cg.slice(1)}${a !== '*' ? ' from ' + a : ''}${b !== '*' ? ' to ' + b : ''} ${x >= 1 ? '×' + x : pct(x - 1)}`);
  if (sc.act && sc.act.startsWith('default:')) out.push(`A ${sc.act.slice(8)} charterer fails`);
  if (sc.act === 'suezq') out.push('Ships in the canal held');
  if (sc.act === 'yard') out.push('Your newbuildings may slip');
  if (sc.dec) out.push('May need your decision');
  return out;
};
})();
