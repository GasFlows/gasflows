// Ship types: a reference database of every playable ship class — what she carries, how she is built and driven,
// where she fits, how she trades, and what she costs and earns in the running game.
// Descriptions and "typical" figures are round real-world values for orientation (class societies, designers' and
// brokers' published specifications); speeds, fuel, prices and earnings are the game's own.
(function () {
const SG = window.SG, E = SG.E, M = SG.Market, R = SG.Rivals, esc = SG.CH.esc, SP = SG.SP, U = SG.U, F = U.F, A = U.A, segDot = U.segDot;
const G = () => U.G(), $ = s => document.querySelector(s);

// ---------- what each segment does ----------
SG.SEGINFO = {
  dry: 'Ships for unpackaged solid cargo: iron ore, coal, grain and the minor bulks. Thousands of owners and charterers, and the most cyclical freight market.',
  crude: 'Tankers that take crude oil from the producing regions to refineries. Few, large ships whose earnings swing with OPEC+ output, sanctions and distances.',
  product: 'Tankers with coated tanks for refined products such as gasoline, diesel, jet fuel and naphtha, from refineries to consumers.',
  chem: 'Parcel tankers with stainless steel tanks that carry many chemicals and vegetable oils at once, mostly under contracts of affreightment.',
  lpg: 'Refrigerated gas carriers for propane, butane and ammonia.',
  lng: 'Gas carriers that carry natural gas as a liquid at −162 °C, mostly on long charters to energy companies.',
  box: 'Containerships, chartered by the liner companies that run scheduled services between ports.',
};

// ---------- the ship types ----------
// aka: other names and the usual size range; what: overview; cargo; trades; hull: holds or tanks; gear: cargo handling;
// engine: typical main engine; fuel: fuels she can burn; ports: where she can and cannot go; hist: background; play: how she plays here.
// mw: typical installed main engine power (MW); crew: usual crew; spaces: number of holds or tanks for the table.
SG.SHIPINFO = {
  CAPE: {
    aka: 'Capesize, 150–210k dwt; larger designs are the Newcastlemax (about 208k dwt) and the Valemax (400k dwt)',
    what: 'The largest common bulk carrier. Too big for the old Panama Canal and usually sent round the Cape of Good Hope or Cape Horn when laden, hence the name. She carries most of the world’s seaborne iron ore on a few long, deep-water routes.',
    cargo: 'Mostly iron ore; also coking and steam coal and bauxite',
    trades: 'Western Australia and Brazil to China; coal from Australia, South Africa and Colombia to Asia and Europe; bauxite from Guinea to China',
    hull: '9 cargo holds with heavy hatch covers. The holds are strengthened for dense ore, which is loaded in alternate holds.',
    gear: 'Gearless. Shore loaders fill her at up to 10,000 t an hour; grabs or unloaders empty her.',
    engine: 'One two-stroke, low-speed diesel engine of about 15–17 MW turning one propeller (eco designs from 2013 about 12–14 MW)',
    fuel: 'Heavy fuel oil, 0.5% sulphur fuel since 2020, or heavy fuel oil with a scrubber. Dual-fuel LNG designs since the late 2010s.',
    ports: 'Needs deep-water ore and coal terminals such as Port Hedland, Tubarão, Ponta da Madeira, Richards Bay and Qingdao. Few ports take her fully loaded.',
    hist: 'Capesizes grew from about 100,000 dwt in the 1970s to 170–180,000 dwt by the 2000s. China’s steel boom made 2003–08 the wildest market in shipping history: spot earnings passed $200,000 a day in mid-2008 and fell to a few thousand dollars within six months.',
    play: 'The most volatile market in the game and the purest bet on Chinese steel. Freight is quoted in dollars per tonne on a handful of big routes. Booms pay for the ship in a few years; a bust with heavy debt sinks companies.',
    mw: [12, 17], crew: 21, spaces: '9 holds',
  },
  KMAX: {
    aka: 'Kamsarmax, 80–85k dwt, a Panamax bulk carrier stretched to 229 m; the classic Panamax is 70–77k dwt at 225 m',
    what: 'A Panamax-beam bulk carrier lengthened to 229 m, the longest ship allowed to load bauxite at Kamsar in Guinea. The workhorse for grain, coal and minor bulks.',
    cargo: 'Grain, soybeans, coal, bauxite, fertiliser, petroleum coke',
    trades: 'Grain and soybeans from the US Gulf, Brazil and Argentina to China; coal from Indonesia, Australia, Colombia and Russia to India, China and Europe',
    hull: '7 holds with side-rolling hatch covers',
    gear: 'Gearless: loaded by shore loaders and discharged by grabs',
    engine: 'One two-stroke diesel engine of about 9–10 MW (eco designs 7–8 MW)',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel; scrubbers on some ships',
    ports: 'Fits most bulk terminals. The old Panama locks (12.04 m draft) held her to about 60–65,000 t of cargo; the larger locks of 2016 take her full.',
    hist: 'The Japanese yard Tsuneishi introduced the design in the mid-2000s. It soon replaced the 75k dwt Panamax as the standard newbuilding of the size.',
    play: 'A broad, liquid market with many cargoes and charterers and clear seasons: South American grain in spring, US grain in autumn. Far less wild than Capesize.',
    mw: [7, 10], crew: 20, spaces: '7 holds',
  },
  UMAX: {
    aka: 'Ultramax, 60–66k dwt; earlier generations were the Supramax (50–59k dwt) and the Handymax (40–50k dwt)',
    what: 'A geared bulk carrier: her own cranes let her load and discharge in ports without shore equipment. Successor to the Supramax and the most traded mid-size dry bulk ship today.',
    cargo: 'Coal, grain, sugar, fertiliser, cement, steel products, ores, scrap, logs',
    trades: 'Indonesian coal to China and India, grain from the Black Sea and the US, Brazilian sugar, Chinese steel exports',
    hull: '5 holds with folding or side-rolling hatch covers',
    gear: '4 deck cranes of 30–36 t, usually with grabs',
    engine: 'One two-stroke diesel engine of about 7–9 MW',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel; scrubbers on some ships',
    ports: 'Works in small and poorly equipped ports thanks to her own cranes',
    hist: 'Japanese yards brought out 60–64k dwt designs around 2011–12, with a bigger hold volume on the same main dimensions as the Supramax, and the type took over newbuilding orders of the size.',
    play: 'Flexible and steady: many trades and ports and smaller swings than the large sizes. A sensible way to build a dry bulk fleet step by step.',
    mw: [7, 9], crew: 20, spaces: '5 holds',
  },
  HANDY: {
    aka: 'Handysize, 25–40k dwt',
    what: 'The smallest ocean-going bulk carrier: geared, shallow and adaptable, serving small ports and minor bulks all over the world.',
    cargo: 'Grain, steel, logs, fertiliser, cement, sugar, ore concentrates, scrap',
    trades: 'Regional and cross trades everywhere: Black Sea and Baltic grain, Pacific logs, Brazilian sugar, Chinese steel',
    hull: '5 box-shaped holds, often fitted for logs',
    gear: '4 deck cranes of about 30 t',
    engine: 'One two-stroke diesel engine of about 5–7 MW',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel',
    ports: 'Fits almost any port, at about 10 m draft. Many are ice-classed for the Baltic and the Great Lakes.',
    hist: 'The oldest established bulk size, with an older fleet than the larger types. Japanese yards built most of them.',
    play: 'The cheapest way into shipping and the calmest dry bulk market, but with thin margins and a high running cost per tonne carried.',
    mw: [5, 7], crew: 20, spaces: '5 holds',
  },
  VLCC: {
    aka: 'Very Large Crude Carrier, 200–320k dwt; above 320k dwt Ultra Large Crude Carrier (ULCC)',
    what: 'The largest tanker in common use. She carries about two million barrels of crude in one voyage on the long hauls from the Middle East, West Africa, the US Gulf and Brazil to Asian refineries.',
    cargo: 'Crude oil, about 2 million barrels a cargo; sometimes fuel oil or oil stored afloat',
    trades: 'Arabian Gulf to China, Japan, Korea and India (benchmark route TD3C); West Africa, the US Gulf and Brazil to China',
    hull: 'Double hull, usually 15 cargo tanks (five rows of three) and 2 slop tanks, with an inert gas system and crude oil washing',
    gear: '3 cargo pumps of about 5,000 m³ an hour each, which discharge her in about a day and a half',
    engine: 'One two-stroke diesel engine of about 20–25 MW (older ships up to 30 MW)',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel; many have scrubbers, and some new ships run on LNG',
    ports: 'Draws over 20 m when full, so she loads at deep-water terminals and offshore buoys. In the US most use the offshore port LOOP or pass cargo to smaller tankers at sea (lightering).',
    hist: 'Born when the Suez Canal closed in 1967 and oil had to go round Africa. The ULCCs of the 1970s, of over 500,000 dwt, proved too inflexible. Single-hull tankers were phased out after the Exxon Valdez (1989) and Erika (1999) spills.',
    play: 'The biggest ticket in the game, quoted in Worldscale. Earnings swing with OPEC+ output, sanctions, distances and floating storage, and one ship is a large share of a young company.',
    mw: [20, 27], crew: 25, spaces: '15 tanks + 2 slop',
  },
  SUEZ: {
    aka: 'Suezmax, 120–200k dwt (usually 150–160k)',
    what: 'The largest tanker that can pass the Suez Canal fully laden. She carries about one million barrels and works both long and medium-haul crude trades.',
    cargo: 'Crude oil, about 1 million barrels a cargo; some fuel oil',
    trades: 'West Africa to Europe, the US and India; the Black Sea (CPC) and Libya to the Mediterranean; the US Gulf and Guyana to Europe; the Middle East to Europe through Suez',
    hull: 'Double hull, 12 cargo tanks and 2 slop tanks',
    gear: '3 cargo pumps of about 3,500–4,000 m³ an hour',
    engine: 'One two-stroke diesel engine of about 16–19 MW',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel; scrubbers on many ships',
    ports: 'More ports than a VLCC, including Novorossiysk through the Turkish Straits. Fully loaded she draws a little too much for the Danish straits.',
    hist: 'Her size follows the canal: as Suez was deepened, last to 66 ft (20.1 m) in 2010, the Suezmax grew to 150–160,000 dwt.',
    play: 'Between VLCC and Aframax in price and risk, and the most flexible large crude tanker. Rates move with West African and Black Sea exports.',
    mw: [16, 19], crew: 24, spaces: '12 tanks + 2 slop',
  },
  AFRA: {
    aka: 'Aframax, 80–120k dwt, named after AFRA, the Average Freight Rate Assessment tanker scale',
    what: 'The mid-size crude tanker of short and regional trades: the North Sea, the Baltic, the Mediterranean, the Caribbean and Southeast Asia, where ports and straits are too small for larger ships.',
    cargo: 'Crude oil, about 700,000 barrels a cargo; fuel oil',
    trades: 'The Baltic (Primorsk, Ust-Luga) to Northwest Europe; the Black Sea and the Mediterranean; the Caribbean and Mexico to the US Gulf; US crude exports; intra-Asia',
    hull: 'Double hull, 12 cargo tanks and 2 slop tanks; many are ice-classed',
    gear: '3 cargo pumps of about 3,000 m³ an hour',
    engine: 'One two-stroke diesel engine of about 13–16 MW',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel; scrubbers and LNG dual-fuel engines on newer ships',
    ports: 'Passes the Danish straits fully laden; ice-classed ships trade into the Baltic all winter',
    hist: 'AFRA was a tanker freight scale introduced in 1954; ships at the top of its range carried about 80,000 dwt, and the name stuck for the 80–120k dwt size.',
    play: 'Many short voyages, so rates react quickly to regional events, sanctions and winter weather. The same hull as the LR2, which can join the crude market when product rates fall.',
    mw: [13, 16], crew: 23, spaces: '12 tanks + 2 slop',
  },
  LR2: {
    aka: 'Long Range 2 product tanker, 80–160k dwt (usually 110–115k)',
    what: 'An Aframax-sized tanker with coated tanks for refined products. She carries naphtha, jet fuel and diesel on long hauls and can also carry crude (“trade dirty”), though cleaning her for clean products again takes time and money.',
    cargo: 'Naphtha, jet fuel, diesel and gasoil; crude when trading dirty',
    trades: 'The Middle East and India to Japan and Korea (naphtha, route TC1) and to Europe (diesel, jet); the US Gulf to Asia',
    hull: 'Double hull, 12–14 epoxy-coated cargo tanks with 3–4 separate grades (segregations)',
    gear: 'Pump-room or deepwell cargo pumps, about 3 × 3,000 m³ an hour',
    engine: 'One two-stroke diesel engine of about 13–16 MW',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel; scrubbers on some ships',
    ports: 'The same as an Aframax',
    hist: 'The fleet grew about fivefold from 2000 to 2015 as export refineries opened in the Middle East and India. Sanctions on Russian products and Red Sea diversions lengthened voyages after 2022.',
    play: 'Long hauls and high sensitivity to refinery margins and canal disruptions. When product rates are poor she can swing into crude.',
    mw: [13, 16], crew: 23, spaces: '12–14 coated tanks',
  },
  LR1: {
    aka: 'Long Range 1 product tanker or Panamax tanker, 55–80k dwt',
    what: 'A Panamax-beam product tanker between the MR and the LR2. She mostly carries naphtha and diesel on medium and long hauls, and fuel oil or crude when trading dirty.',
    cargo: 'Naphtha, gasoil, jet fuel, fuel oil',
    trades: 'The Middle East to Japan (route TC5), Europe to West Africa, the US Gulf to South America, Baltic fuel oil',
    hull: 'Double hull, 12 coated cargo tanks and 2 slop tanks',
    gear: '3 cargo pumps or deepwell pumps of about 2,000–2,500 m³ an hour',
    engine: 'One two-stroke diesel engine of about 10–12 MW',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel',
    ports: 'Fits the old Panama locks, at a slightly reduced draft',
    hist: 'A small fleet with few newbuildings after 2010, so the ships are relatively old.',
    play: 'A thin market with fewer cargoes. Rates follow the LR2 and MR markets with a lag.',
    mw: [10, 12], crew: 22, spaces: '12 tanks + 2 slop',
  },
  MR: {
    aka: 'Medium Range product tanker, 45–55k dwt, often also classed for easy chemicals (IMO type 3)',
    what: 'The most numerous tanker. She carries gasoline, diesel, jet fuel and easy chemicals between refineries and markets, often several grades at once.',
    cargo: 'Gasoline, diesel, jet fuel, naphtha, vegetable oils, easy chemicals',
    trades: 'Europe to the US East Coast (gasoline, route TC2), the US Gulf to Latin America and Europe (diesel), Singapore to Australia, the Middle East to East Africa',
    hull: 'Double hull, 12–14 epoxy-coated tanks and 6–14 segregations',
    gear: 'A deepwell pump in every tank, about 500–600 m³ an hour each',
    engine: 'One two-stroke diesel engine of about 8–9 MW',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel; scrubbers on some ships',
    ports: 'Fits almost every product terminal',
    hist: 'The fleet nearly tripled from 2000 to 2010 as trade in refined products grew. Korean and Chinese yards built most of them.',
    play: 'The deepest tanker market and a good place to start: many charterers, short and long voyages, and triangle trades between the Atlantic and Pacific.',
    mw: [8, 9], crew: 22, spaces: '12–14 coated tanks',
  },
  CH38: {
    aka: 'Stainless steel chemical (parcel) tanker, 30–45k dwt, IMO type 2',
    what: 'A sophisticated parcel tanker. Her stainless steel tanks let her carry many different chemicals, vegetable oils and clean products on one voyage, each grade in its own tank with its own pump.',
    cargo: 'Methanol, glycol (MEG), styrene, aromatics such as benzene and xylenes, caustic soda, acids, vegetable and palm oils',
    trades: 'The US Gulf to Europe and Asia, the Middle East to Asia and Europe, Southeast Asian palm oil, intra-Asia',
    hull: 'Double hull, 20–40 stainless steel tanks, many with heating coils; IMO type 2, so she may carry the more hazardous chemicals',
    gear: 'A deepwell pump in every tank, about 300–600 m³ an hour; nitrogen plant and tank-cleaning systems',
    engine: 'One two-stroke diesel engine of about 8–10 MW',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel',
    ports: 'Calls at several chemical terminals and berths each voyage, so she spends long in port',
    hist: 'Built mainly in Japan, Korea and China for specialist operators. The market is concentrated among a few large chemical tanker operators and pools.',
    play: 'Contract-heavy and steadier than oil tankers, but with higher running costs, longer port stays and demanding oil-company vetting.',
    mw: [8, 10], crew: 23, spaces: '20–40 stainless tanks',
  },
  CH19: {
    aka: 'Small stainless steel chemical tanker, 10–25k dwt, IMO type 2',
    what: 'A smaller stainless parcel tanker for specialty chemicals and regional trades; she can enter small and shallow terminals.',
    cargo: 'Specialty chemicals, acids, solvents, vegetable oils, lubricants, aromatics',
    trades: 'Intra-Europe, intra-Asia, Northwest Europe to the US, the Middle East to India',
    hull: 'Double hull, 18–26 stainless steel tanks',
    gear: 'A deepwell pump in every tank, about 200–300 m³ an hour',
    engine: 'One two-stroke or medium-speed diesel engine of about 5–6 MW',
    fuel: 'Heavy fuel oil, 0.5% sulphur fuel or marine gasoil',
    ports: 'Small terminals, rivers and estuaries',
    hist: 'Many are owned by European and Japanese specialists and traded in pools.',
    play: 'A steady, contract-based business with low volatility, a high cost per tonne and a premium on reputation.',
    mw: [5, 6], crew: 19, spaces: '18–26 stainless tanks',
  },
  VLGC: {
    aka: 'Very Large Gas Carrier, 75–93k cbm (standard about 84k cbm)',
    what: 'A fully refrigerated gas carrier that carries liquefied propane and butane (LPG) at about −42 °C from the US Gulf and the Middle East to Asia and India.',
    cargo: 'Propane and butane (LPG); some carry ammonia',
    trades: 'The US Gulf to Japan, China, Korea and India, through Panama or round the Cape; the Arabian Gulf to India, China and Japan',
    hull: '4 independent prismatic tanks (IMO type A) for temperatures down to about −50 °C, inside a secondary barrier',
    gear: 'Two deepwell pumps per tank and a reliquefaction plant that turns boil-off gas back into liquid',
    engine: 'One two-stroke diesel engine of about 12–14 MW',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel; since 2020 many new and converted ships burn LPG from their own cargo',
    ports: 'Calls at refrigerated LPG terminals, at about 11–12 m draft. Too wide for the old Panama locks.',
    hist: 'US shale gas made the US Gulf the largest LPG exporter after 2013, and the larger Panama locks of 2016 opened a short route to Asia.',
    play: 'Fast ships on long hauls, highly sensitive to US–China trade and Panama Canal queues. Orders come in waves, which makes the market lurch.',
    mw: [12, 14], crew: 23, spaces: '4 tanks',
  },
  MGC: {
    aka: 'Medium Gas Carrier, 30–40k cbm',
    what: 'A smaller fully refrigerated gas carrier, the main ship for ammonia as well as LPG and petrochemical gases on medium hauls.',
    cargo: 'Ammonia (carried at −33 °C), LPG, butadiene, propylene, vinyl chloride',
    trades: 'Ammonia from Trinidad, the US Gulf, the Middle East and the Baltic; LPG from West Africa and the Middle East',
    hull: '3–4 independent type A tanks, fully refrigerated',
    gear: 'Deepwell pumps and a reliquefaction plant',
    engine: 'One two-stroke diesel engine of about 8–10 MW',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel; ammonia-fuelled designs are on order',
    ports: 'Fits the old Panama locks',
    hist: 'Demand grows with the fertiliser trade and, in future, with ammonia as a ship fuel and a way to carry hydrogen.',
    play: 'A smaller, steadier market than the VLGC, with long contracts from fertiliser producers.',
    mw: [8, 10], crew: 21, spaces: '3–4 tanks',
  },
  LNG174: {
    aka: 'Two-stroke LNG carrier (MAN ME-GI or WinGD X-DF engines), 170–180k cbm',
    what: 'The modern LNG carrier: a membrane-tank ship whose slow two-stroke dual-fuel engines burn the cargo’s boil-off gas, using far less fuel than the older steam and diesel-electric ships.',
    cargo: 'Liquefied natural gas at about −162 °C',
    trades: 'Qatar, Australia, the US Gulf and West Africa to Japan, China, Korea and Europe',
    hull: '4 membrane tanks (GTT Mark III Flex or NO96). About 0.07–0.1% of the cargo boils off each day.',
    gear: 'Two submerged electric cargo pumps per tank and a partial reliquefaction plant',
    engine: 'Two slow-speed dual-fuel engines of about 12–14 MW each, driving twin propellers',
    fuel: 'Boil-off gas from the cargo, with fuel oil as back-up',
    ports: 'Calls at LNG export and import terminals, at about 12 m draft; fits the Neopanamax locks',
    hist: 'The first ME-GI carrier was delivered in 2016, and by 2020 almost every LNG carrier ordered was a two-stroke design.',
    play: 'The most expensive ship in the game, usually on long charters to energy companies. Her low fuel bill wins charters when the market is slack.',
    mw: [24, 28], crew: 28, spaces: '4 membrane tanks',
  },
  LNG160: {
    aka: 'TFDE (tri-fuel diesel-electric) LNG carrier, 150–170k cbm',
    what: 'An LNG carrier with dual-fuel medium-speed engines that drive generators, which in turn power electric propulsion motors. The standard design from 2006 to about 2015.',
    cargo: 'Liquefied natural gas at about −162 °C',
    trades: 'Qatar, Australia, the US Gulf and West Africa to Japan, China, Korea and Europe',
    hull: '4 membrane tanks; about 0.1–0.15% of the cargo boils off each day',
    gear: 'Submerged electric cargo pumps',
    engine: 'Four dual-fuel medium-speed generator sets of about 34–40 MW in all, driving electric propulsion motors',
    fuel: 'Boil-off gas, marine gasoil or heavy fuel oil',
    ports: 'Calls at LNG terminals, at about 12 m draft; fits the Neopanamax locks',
    hist: 'Gaz de France’s Provalys of 2006 was the first. More efficient than steam turbines, but overtaken by two-stroke designs after 2015.',
    play: 'The middle generation: cheaper to buy second-hand, but she loses charters to two-stroke ships when the market is weak.',
    mw: [34, 40], crew: 28, spaces: '4 membrane tanks',
  },
  LNG145: {
    aka: 'Steam-turbine LNG carrier, 125–150k cbm, with spherical (Moss) or membrane tanks',
    what: 'The classic LNG carrier: boilers burn boil-off gas and fuel oil to drive a steam turbine. Reliable and simple, but the least efficient ship in the LNG fleet.',
    cargo: 'Liquefied natural gas at about −162 °C',
    trades: 'Long-standing contracts from Qatar, Malaysia, Indonesia, Brunei and Nigeria to Japan, Korea and Europe',
    hull: 'Moss type: 4–5 spherical aluminium tanks under domes; or 4 membrane tanks. About 0.15% of the cargo boils off each day.',
    gear: 'Submerged cargo pumps',
    engine: 'A steam turbine of about 26–29 MW driving one propeller',
    fuel: 'Boil-off gas and heavy fuel oil burned in the boilers',
    ports: 'Calls at LNG terminals, at about 11–12 m draft',
    hist: 'The standard design from the first LNG trades in the 1960s until about 2008. Since 2020 many have been laid up or scrapped, and carbon rules (EEXI and CII from 2023) weigh on them most.',
    play: 'Cheap to buy but losing value every year as charterers prefer efficient ships. A short-term trading bet rather than a long-term asset.',
    mw: [26, 29], crew: 32, spaces: '4–5 Moss spheres',
  },
  FEED: {
    aka: 'Feeder containership, 1,000–3,000 TEU',
    what: 'A small containership that links the big hub ports with smaller ports and runs short-sea and regional services.',
    cargo: 'Containers, including refrigerated (reefer) boxes',
    trades: 'Intra-Asia, Northern Europe and the Baltic, the Mediterranean and the Caribbean, feeding hubs such as Singapore, Rotterdam and Algeciras',
    hull: 'Box-shaped holds with cell guides and hatch covers; many are ice-classed',
    gear: 'Often geared, with 2–3 cranes of about 40–45 t for ports without container gantries',
    engine: 'One two-stroke diesel engine of about 10–13 MW',
    fuel: 'Heavy fuel oil, 0.5% sulphur fuel or marine gasoil in emission control areas',
    ports: 'Small ports, rivers and ports without container cranes',
    hist: 'Most feeders belong to independent owners who charter them to liner companies; before 2008 many were financed by German KG investment funds.',
    play: 'Only on time charter to liner companies. Little capital, many charterers, steady but thin earnings.',
    mw: [10, 13], crew: 19, spaces: '6–8 holds',
  },
  PMAX: {
    aka: 'Panamax containership, 3,000–5,100 TEU',
    what: 'The largest containership that fits the old Panama locks, 13 boxes wide. Once the mainline workhorse, she now runs regional and north–south services.',
    cargo: 'Containers',
    trades: 'Asia to Latin America, Africa and the Middle East; across the Atlantic; intra-Asia',
    hull: '7–8 holds with hatch covers, about 13 container rows across',
    gear: 'Gearless',
    engine: 'One two-stroke diesel engine of about 34–40 MW, designed for 24–25 knots; most now sail much slower',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel; scrubbers on some ships',
    ports: 'Fits most container ports',
    hist: 'The main design for trades through Panama from the mid-1980s to 2010. After the 2016 canal expansion bigger ships took over her trades, and many were scrapped young in 2016–17.',
    play: 'Exposed to “cascading”: each delivery of bigger ships pushes Panamaxes out of their trades. High fuel use at speed.',
    mw: [34, 40], crew: 21, spaces: '7–8 holds',
  },
  NPMX: {
    aka: 'Neo-Panamax containership, about 8,000–14,000 TEU and up to 51 m wide',
    what: 'A wide-beam containership that fits the larger Panama locks opened in 2016. The backbone of services to the Americas and of many east–west trades.',
    cargo: 'Containers',
    trades: 'Asia to the US East and Gulf coasts through Panama, Asia to Latin America and the Middle East, across the Atlantic',
    hull: 'About 10 holds and 19–20 container rows across',
    gear: 'Gearless',
    engine: 'One two-stroke diesel engine of about 30–45 MW, designed for 21–23 knots',
    fuel: 'Heavy fuel oil or 0.5% sulphur fuel; scrubbers or LNG and methanol dual-fuel engines on newer ships',
    ports: 'Needs large container terminals with ship-to-shore gantry cranes',
    hist: 'Ships of this size served Asia–Europe in the 2000s; once the larger Panama locks opened in 2016 they became the standard for services to the US East Coast.',
    play: 'Long charters, often 5–10 years, to the top liner companies. Charter rates exploded in the container boom of 2021–22.',
    mw: [30, 45], crew: 23, spaces: 'About 10 holds',
  },
  ULCV: {
    aka: 'Ultra-large containership (ULCV), about 14,500–24,000 TEU',
    what: 'The largest containerships afloat. They carry a box more cheaply than any other ship, but only when they sail full between the biggest ports.',
    cargo: 'Containers',
    trades: 'Far East to Northern Europe and the Mediterranean',
    hull: 'Twin-island design with the bridge forward of the funnel, 23–24 container rows across',
    gear: 'Gearless',
    engine: 'One two-stroke diesel engine of about 45–60 MW, designed for 20–23 knots',
    fuel: 'Heavy fuel oil with scrubbers or 0.5% sulphur fuel; many newer ships burn LNG',
    ports: 'Only deep-water hubs with cranes that reach 24 rows; too wide for the Panama Canal',
    hist: 'The first ship above 14,500 TEU entered service in 2006. Each size step lowered the cost per slot, and since 2015 this size has dominated the Asia–Europe trade.',
    play: 'Built for your own mainline service: lowest cost per container, highest risk when the ship sails half empty. Feeder lines help to fill her.',
    mw: [45, 60], crew: 25, spaces: '11–12 holds',
  },
};

// ---------- helpers ----------
U.st = U.st || { seg: null, id: null, view: 'cards', k: 'dwt', dir: -1 };
const cap = c => `${F.n(c.cap)} ${c.unit === 't' ? 't' : c.unit}`;
const t0 = v => F.n(Math.round(v));
const m1 = v => v.toFixed(1);
const dims = c => `${m1(c.loa)} × ${m1(c.beam)} m`;
const speedOf = c => { const box = c.seg === 'box'; return { eco: c.speed - (box ? 4 : 1.5), service: c.speed, full: c.speed + (box ? 2 : 1) }; };
const burn = (c, v, laden) => c.cons * Math.pow(v / c.speed, 3) * (laden ? 1 : 0.82);
const lanesOf = c => c.seg === 'box' ? [] : SG.LANES[c.seg === 'lng' ? 'LNG' : c.id] || [];
const fleetOf = (g, id) => g.rv ? g.rv.cos.reduce((a, co) => { const f = co.f[id] || {}; for (const y in f) a += f[y]; return a; }, 0) : 0;
const mineOf = (g, id) => g.ships.filter(s => s.cls === id && s.st !== 'sold').length;
const BASIS = { pt: 'Voyage charters quoted in dollars per tonne of cargo, or trip and period time charters', ws: 'Voyage charters quoted in Worldscale points, or time charters', trip: 'Trip and period time charters in dollars a day, mostly to energy companies', tc: 'Time charters to liner companies only' };
// "Dec–Feb" for a run of months (0-11), which may wrap round the year end
const months = a => { const st = a.find(m => !a.includes((m + 11) % 12)) ?? a[0], en = a.find(m => !a.includes((m + 1) % 12)) ?? a[a.length - 1]; return SG.MON[st] + (st === en ? '' : '–' + SG.MON[en]); };
// how much the 1-year charter rate moved from year to year in 2000-2025: average change, lowest and highest yearly rate ($000/day)
const swing = c => { const a = (c.seg === 'lng' ? SG.LNG.tc1 : c.tc1).filter(Number.isFinite); let s = 0; for (let i = 1; i < a.length; i++) s += Math.abs(Math.log(a[i] / a[i - 1])); return { v: Math.exp(s / (a.length - 1)) - 1, lo: Math.min(...a), hi: Math.max(...a) }; };
const volWord = v => v >= .35 ? 'High' : v >= .22 ? 'Medium' : 'Low';
const bar = (w, col) => `<span class="bar"><i style="width:${Math.max(2, Math.min(100, w * 100)).toFixed(0)}%;background:${col}"></i></span>`;

// What happens in each narrow waterway: [label, css class, note]
const fits = (g, c, key) => {
  const w = SG.WAYS[key], m = g.mk.cur.m, lim = w.lim(c, m, false), full = SG.draftOf(c, 1), bal = SG.draftOf(c, null);
  if (lim <= 0) {
    const why = key === 'bosp' ? `${m1(c.loa)} m long: ships of 300 m and more do not trade through the Bosporus` : key === 'panama' ? (c.beam > (m >= 221 ? 51.25 : 49) ? `${m1(c.beam)} m wide: too wide for any Panama lock` : m < 198 ? `${m1(c.beam)} m wide: too wide for the old locks (the larger locks open in June 2016)` : 'too long for the locks') : 'too large';
    return ['Cannot pass', 'neg', why];
  }
  const dry = key === 'panama' && m >= 198 && c.loa <= 366 ? w.lim(c, m, true) : null;
  const drought = dry && dry < full ? ` In a drought (${m1(dry)} m) about ${Math.floor(SG.intakeAt(c, dry) * 100)}%.` : '';
  const lock = key === 'panama' ? (m >= 198 && lim > 12.1 ? 'Neopanamax locks: ' : 'Old locks: ') : '';
  if (lim >= 90) return ['Passes', 'pos', `${lock}no size limit for a ship of this length.`];
  if (lim >= full - 1e-6) return ['Full cargo', 'pos', `${lock}limit ${m1(lim)} m; she draws ${m1(full)} m full.${drought}`];
  const f = SG.intakeAt(c, lim);
  return [`About ${Math.floor(f * 100)}% of a full cargo`, f >= 0.75 ? 'warn' : 'neg', `${lock}limit ${m1(lim)} m; she draws ${m1(full)} m full and ${m1(bal)} m in ballast, so she ${bal <= lim ? 'passes freely in ballast' : 'cannot pass even in ballast'}.${drought}`];
};
// how the game's own ships of the type use the canals (commercial practice, not only physics)
const use = (g, c, key) => {
  if (key === 'suez') return c.suez ? '' : 'Laden ships of this type go round the Cape: the toll and the draft limit cost more than the shorter route saves. In ballast she may use the canal.';
  if (key === 'panama') return c.beam > 51.25 ? '' : c.panama === 'no' ? 'Not used by ships of this type: her trades do not need it, and a part cargo through the canal rarely pays.' : c.panama === 'neo' && !E.panamaOk(g, c) ? 'Only after the larger locks open in June 2016.' : '';
  return '';
};

// ---------- card list ----------
const card = (g, c) => {
  const q = g.mk.cur[c.id], i = SG.SHIPINFO[c.id], av = E.nbAvail(g, c.id);
  return `<div class="card stcard"><button class="pic" data-a="stsel" data-k="${c.id}" aria-label="${esc(c.name)} details">${SP.side(c.id, SG.LK.of(g), true)}</button>
  <div class="ch"><b>${esc(c.name)}</b><span class="tag" style="--c:${SG.SEGMENTS[c.seg].color}">${esc(SG.SEGMENTS[c.seg].short)}</span></div>
  <p class="mute small">${esc(c.size)} · ${esc(i.spaces)}</p>
  <dl class="facts st3"><div><dt>Length</dt><dd>${t0(c.loa)} m</dd></div><div><dt>Beam</dt><dd>${m1(c.beam)} m</dd></div><div><dt>Draft</dt><dd>${m1(c.tmax)} m</dd></div>
  <div><dt>Deadweight</dt><dd>${F.n(Math.round(c.dwt / 1000))}k t</dd></div><div><dt>Speed</dt><dd>${c.speed} kn</dd></div><div><dt>Fuel</dt><dd>${c.cons} t/day</dd></div></dl>
  <p class="small">${c.basis === 'tc' ? '1-yr charter' : 'Earnings'} today <b>${F.d(q.spot * 1000)}/day</b> · new ${av ? `<span class="mute">${esc(av.toLowerCase())}</span>` : `<b>${F.m(q.nb * 1e6)}</b>`}</p>
  <div class="row"><button class="ghost" data-a="stsel" data-k="${c.id}">Details</button></div></div>`;
};
const listView = g => {
  const segs = Object.keys(SG.SEGMENTS).filter(s => U.st.seg === 'all' || U.st.seg === s);
  return segs.map(s => `<section class="stseg"><h2>${segDot(s)}${esc(SG.SEGMENTS[s].name)}</h2><p class="mute">${esc(SG.SEGINFO[s])}</p>
    <div class="cards">${SG.CLASSES.filter(c => c.seg === s).map(c => card(g, c)).join('')}</div></section>`).join('');
};

// ---------- comparison table ----------
const COLS = [
  { k: 'seg', l: 'Segment', v: c => Object.keys(SG.SEGMENTS).indexOf(c.seg), f: c => esc(SG.SEGMENTS[c.seg].short), asc: true },
  { k: 'loa', l: 'Length, m', v: c => c.loa, f: c => t0(c.loa) },
  { k: 'beam', l: 'Beam, m', v: c => c.beam, f: c => m1(c.beam) },
  { k: 'tmax', l: 'Draft, m', v: c => c.tmax, f: c => m1(c.tmax) },
  { k: 'dwt', l: 'Deadweight, t', v: c => c.dwt, f: c => F.n(c.dwt) },
  { k: 'cap', l: 'Capacity', v: c => c.cap * (c.unit === 'TEU' ? 11 : c.unit === 'cbm' ? .46 : 1), f: cap },
  { k: 'speed', l: 'Speed, kn', v: c => c.speed, f: c => String(c.speed) },
  { k: 'cons', l: 'Fuel, t/day', v: c => c.cons, f: c => String(c.cons) },
  { k: 'mw', l: 'Engine, MW', t: 'Typical installed power', v: c => SG.SHIPINFO[c.id].mw[1], f: c => SG.SHIPINFO[c.id].mw.join('–') },
  { k: 'crew', l: 'Crew', t: 'Typical', v: c => SG.SHIPINFO[c.id].crew, f: c => String(SG.SHIPINFO[c.id].crew) },
  { k: 'nb', l: 'Newbuild, $m', v: (c, g) => g.mk.cur[c.id].nb, f: (c, g) => E.nbAvail(g, c.id) ? `<span class="mute">${F.m(g.mk.cur[c.id].nb * 1e6)}</span>` : F.m(g.mk.cur[c.id].nb * 1e6) },
  { k: 'v5', l: '5-yr-old, $m', v: (c, g) => M.value(g, c.id, 5), f: (c, g) => F.m(M.value(g, c.id, 5) * 1e6) },
  { k: 'tc1', l: '1-yr TC, $/day', v: (c, g) => g.mk.cur[c.id].tc1, f: (c, g) => F.d(g.mk.cur[c.id].tc1 * 1000) },
  { k: 'opex', l: 'Running cost, $/day', t: 'New ship: crew, repairs, stores, insurance and management', v: c => c.run, f: (c, g) => F.d(c.run * E.idx(g)) },
  { k: 'world', l: 'World fleet', v: (c, g) => R.world(g, c.id), f: (c, g) => F.n(Math.round(R.world(g, c.id))) },
  { k: 'panama', l: 'Panama', t: 'Which locks she fits today', v: (c, g) => SG.WAYS.panama.lim(c, g.mk.cur.m, false), f: (c, g) => { const x = fits(g, c, 'panama'); return `<span class="${x[1]}">${x[1] === 'neg' ? 'No' : x[0] === 'Full cargo' ? 'Yes' : x[0].replace('About ', '').replace(' of a full cargo', ' load')}</span>`; } },
  { k: 'suez', l: 'Suez, laden', v: c => c.suez ? 1 : 0, f: c => c.suez ? 'Yes' : '<span class="mute">Round the Cape</span>' },
];
const tableView = g => {
  const rows = SG.CLASSES.filter(c => U.st.seg === 'all' || c.seg === U.st.seg), col = COLS.find(x => x.k === U.st.k) || COLS[4];
  rows.sort((a, b) => (col.v(a, g) - col.v(b, g)) * U.st.dir || a.dwt - b.dwt);
  const th = x => `<th${x.t ? ` title="${esc(x.t)}"` : ''} aria-sort="${x.k === U.st.k ? (U.st.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button class="link" data-a="stsort" data-k="${x.k}">${esc(x.l)}${x.k === U.st.k ? (U.st.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
  const max = Math.max(...rows.map(c => c.loa));
  let h = `<div class="panel"><h3>All ship types side by side</h3><p class="mute small">Click a heading to sort and a name to open the ship type.</p>
  <div class="tablewrap"><table class="num sttab"><thead><tr><th>Ship type</th>${COLS.map(th).join('')}</tr></thead><tbody>${rows.map(c => `<tr><th scope="row">${segDot(c.seg)}<button class="link" data-a="stsel" data-k="${c.id}">${esc(c.name)}</button><br><span class="mute small">${esc(c.size)}</span></th>${COLS.map(x => `<td>${x.f(c, g)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
  h += `<div class="panel"><h3>Lengths to scale</h3><p class="mute small">Drawn to scale by length; the longest here is ${t0(max)} m.</p><div class="stscale">${rows.slice().sort((a, b) => b.loa - a.loa).map(c => `<div class="strow"><span><button class="link" data-a="stsel" data-k="${c.id}">${esc(c.name)}</button><br><span class="mute small">${t0(c.loa)} m · ${m1(c.beam)} m wide</span></span><div class="stpic" style="width:${(c.loa / max * 100).toFixed(1)}%">${SP.side(c.id, SG.LK.of(g), true).replace('viewBox="0 0 300 90"', 'viewBox="10 0 282 76"')}</div></div>`).join('')}</div></div>`;
  return h;
};

// ---------- one ship type ----------
const detail = (g, c) => {
  const i = SG.SHIPINFO[c.id], q = g.mk.cur[c.id], m = g.mk.cur.m, sp = speedOf(c), av = E.nbAvail(g, c.id), s = SG.SEGMENTS[c.seg];
  const all = SG.CLASSES, k = all.indexOf(c), prev = all[(k + all.length - 1) % all.length], next = all[(k + 1) % all.length];
  const v5 = M.value(g, c.id, 5), v10 = M.value(g, c.id, 10), v15 = M.value(g, c.id, 15), scrap = c.ldt * g.mk.cur.scrap / 1e6, opex = c.run * E.idx(g);
  const world = R.world(g, c.id), riv = fleetOf(g, c.id), mine = mineOf(g, c.id), ob = M.obRatio(g, c.seg, m);
  const sn = M.season(c), lanes = lanesOf(c), y = E.year(g), sw = swing(c);
  const dock = c.dd * (0.55 + 0.07 * 10) * E.idx(g);
  let h = `<div class="row wrap between stnav"><button class="ghost" data-a="stback">← All ship types</button><div class="row"><button class="ghost" data-a="stsel" data-k="${prev.id}" aria-label="Previous: ${esc(prev.name)}">← ${esc(prev.name)}</button><button class="ghost" data-a="stsel" data-k="${next.id}" aria-label="Next: ${esc(next.name)}">${esc(next.name)} →</button></div></div>
  <div class="panel sthead" id="stdet"><div class="pic">${SP.side(c.id, SG.LK.of(g), true)}</div><div>
    <p class="row wrap"><span class="tag" style="--c:${s.color}">${esc(s.name)}</span><span class="mute small">${esc(i.aka)}</span></p>
    <h1>${esc(c.name)} <span class="mute">· ${esc(c.size)}</span></h1><p>${esc(i.what)}</p>
    <div class="row wrap"><button data-a="stmk" data-k="${c.id}">Her market</button>${av ? `<button class="ghost" disabled title="${esc(av)}">Order a newbuilding</button>` : `<button class="ghost" data-a="stnb" data-k="${c.id}">Order a newbuilding</button>`}<button class="ghost" data-a="tab" data-t="snp">Buy second-hand</button></div>
    ${av ? `<p class="mute small">${esc(av)}${c.nbFrom ? '' : '; second-hand ships are still for sale'}.</p>` : ''}</div></div>`;
  const tabs = [['tech', 'Size and engine'], ['trade', 'Routes and cargoes'], ['market', 'Trading and market'], ['bg', 'Background']], dt = U.subOf('types', tabs);
  h += U.subNav('types', tabs, dt, 'About this ship type');
  if (dt === 'tech') h += `
<div class="kpis five">
    <div><span>Deadweight</span><b>${F.n(c.dwt)} t</b><small>cargo, fuel, water and stores</small></div>
    <div><span>Cargo capacity</span><b>${cap(c)}</b><small>${c.unit === 't' ? 'a full cargo' : c.unit === 'cbm' ? 'cubic metres of tank space' : 'twenty-foot boxes'}</small></div>
    <div><span>Length × beam</span><b>${dims(c)}</b><small>${t0(c.loa)} m is ${(c.loa / 105).toFixed(1)} football pitches</small></div>
    <div><span>Draft, fully laden</span><b>${m1(SG.draftOf(c, 1))} m</b><small>${m1(SG.draftOf(c, null))} m in ballast</small></div>
    <div><span>Service speed</span><b>${c.speed} kn</b><small>${t0(c.speed * 24)} nautical miles a day</small></div></div>
  <div class="grid2">
    <div class="panel"><h3>Size and hull</h3><dl class="facts wide">
      <div><dt>Length overall</dt><dd>${m1(c.loa)} m</dd></div><div><dt>Beam</dt><dd>${m1(c.beam)} m</dd></div>
      <div><dt>Summer draft (design)</dt><dd>${m1(c.tmax)} m</dd></div><div><dt>Deadweight</dt><dd>${F.n(c.dwt)} t</dd></div>
      <div><dt>Cargo capacity</dt><dd>${cap(c)}</dd></div><div><dt>Lightweight (steel and machinery)</dt><dd>${F.n(c.ldt)} t</dd></div>
      <div><dt>Gross tonnage</dt><dd>${F.n(c.gt)}</dd></div><div><dt>Holds or tanks</dt><dd>${esc(i.spaces)}</dd></div></dl>
      <p>${esc(i.hull)}</p><h4>Cargo handling</h4><p>${esc(i.gear)}</p></div>
    <div class="panel"><h3>Engine and fuel</h3><p>${esc(i.engine)}.</p><dl class="facts wide">
      <div><dt>Engine power (typical)</dt><dd>${i.mw.join('–')} MW</dd></div><div><dt>Crew (typical)</dt><dd>${i.crew}</dd></div>
      <div><dt>Slow steaming</dt><dd>${m1(sp.eco)} kn · ${t0(burn(c, sp.eco, true))} t/day</dd></div><div><dt>Service speed</dt><dd>${c.speed} kn · ${t0(c.cons)} t/day</dd></div>
      <div><dt>Full speed</dt><dd>${m1(sp.full)} kn · ${t0(burn(c, sp.full, true))} t/day</dd></div><div><dt>In ballast, service speed</dt><dd>${t0(burn(c, c.speed, false))} t/day</dd></div>
      <div><dt>Fuel bill a day at service speed</dt><dd>${F.d(c.cons * g.mk.cur.comp * (c.seg === 'lng' ? 0.75 : 1))}</dd></div><div><dt>Fuel per 1,000 t of cargo a day</dt><dd>${(c.cons / ((c.unit === 't' ? c.cap : c.unit === 'cbm' ? c.cap * .46 : c.cap * 11) / 1000)).toFixed(2)} t</dd></div></dl>
      <p class="small">${esc(i.fuel)}.</p><p class="mute small">Fuel use rises with the cube of speed: 10% faster costs about a third more fuel a day. Eco designs, energy-saving devices and good crews use less.</p></div>
  </div>`;
  // canals and straits
  if (dt === 'trade') h += `<div class="panel"><h3>Canals and straits</h3><p class="mute small">What fits through the narrow waters on her routes today (${F.date(g.day)}). A ship too long or wide cannot pass; one too deep must load less or go round.</p>
    <div class="tablewrap"><table class="stways"><thead><tr><th>Waterway</th><th>Result</th><th>Why</th></tr></thead><tbody>${Object.keys(SG.WAYS).map(key => { const x = fits(g, c, key), u = use(g, c, key); return `<tr><th scope="row">${esc(SG.WAYS[key].name)}</th><td><span class="tag ${x[1]}">${esc(x[0])}</span></td><td>${esc(x[2])}${u ? `<br><span class="mute small">${esc(u)}</span>` : ''}</td></tr>`; }).join('')}</tbody></table></div>
    <p class="small">Canal tolls today, laden: Suez ${F.d(E.canalToll(g, c, 'suez', true))}${fits(g, c, 'panama')[1] !== 'neg' ? `, Panama ${F.d(E.canalToll(g, c, 'panama', true))}` : ''}.</p></div>`;
  // cargo and trades
  const laneRows = lanes.map(l => { const on = (!l[4] || y >= l[4]) && (!l[5] || y <= l[5]), p = E.passage(g, c, l[0], l[1], true, E.defaultAvoid(g)); return `<li class="${on ? '' : 'mute'}"><b>${esc(F.pn(l[0]))} → ${esc(F.pn(l[1]))}</b> · ${esc(l[3])} · ${F.n(Math.round(p.rt.nm))} nm${p.f < 1 ? ` · loads ${Math.round(p.f * 100)}% (${esc(SG.WAYS[p.by].name)})` : ''}${l[4] && y < l[4] ? ` · from ${l[4]}` : ''}${l[5] && y > l[5] ? ` · until ${l[5]}` : ''}</li>`; }).join('');
  if (dt === 'trade') h += `<div class="panel"><h3>Cargoes and trades</h3><dl class="facts wide one"><div><dt>Cargoes</dt><dd>${esc(i.cargo)}</dd></div><div><dt>Main trades</dt><dd>${esc(i.trades)}</dd></div><div><dt>Ports</dt><dd>${esc(i.ports)}</dd></div></dl>
    ${lanes.length ? `<h4>Routes in Bluewater</h4><ul class="stlanes">${laneRows}</ul>` : `<h4>Services in Bluewater</h4><p class="small">Liner companies charter her for services between the hubs ${SG.BOX_HUBS.map(p => esc(F.pn(p))).join(', ')}.</p>`}</div>`;
  if (dt === 'market') h += `
<div class="panel"><h3>How she trades in Bluewater</h3><dl class="facts wide one">
      <div><dt>Contracts</dt><dd>${esc(BASIS[c.basis])}</dd></div>
      <div><dt>Period charters</dt><dd>${['dry', 'crude', 'product', 'lpg'].includes(c.seg) ? 'Fixed or index-linked hire, with floors, ceilings or profit shares' : 'Fixed hire only'}${c.seg === 'lng' || c.seg === 'box' ? '; long charters index the running costs' : ''}; time charter or bareboat</dd></div>
      <div><dt>Market swings</dt><dd>${volWord(sw.v)}: from 2000 to 2025 the one-year charter rate${c.seg === 'lng' ? ' for LNG carriers' : ''} changed by ${Math.round(sw.v * 100)}% a year on average, between ${F.d(sw.lo * 1000)} and ${F.d(sw.hi * 1000)} a day</dd></div>
      ${sn ? `<div><dt>Season</dt><dd>Usually strongest in ${months(sn.hiM)}, weakest in ${months(sn.loM)}</dd></div>` : ''}
      ${c.ffa ? `<div><dt>Hedging</dt><dd>Freight futures (FFA) on route or basket ${esc(c.ffa)}</dd></div>` : ''}
      <div><dt>Economic life</dt><dd>About ${c.life} years, then scrap, or up to ${c.life + SG.E.LIFEX_MAX} after life-extension refits</dd></div>
      <div><dt>Dry dock at 10 years</dt><dd>About ${F.m(dock * 1e6)} every five years, plus an intermediate survey</dd></div>
      <div><dt>Ships afloat</dt><dd>Yours ${mine} · competitors ${F.n(riv)} · ${world < 1 ? 'none built yet in the world' : `world about ${F.n(Math.round(world))}`}</dd></div></dl>
      <p>${esc(i.play)}</p></div>`;
  // market
  if (dt === 'market') h += `<div class="panel"><h3>Her market today</h3><div class="kpis five">
    <div><span>${c.basis === 'tc' ? '1-yr time charter' : 'Spot earnings'}</span><b>${F.d(q.spot * 1000)}</b><small>a day${c.basis === 'tc' ? '' : ' after voyage costs'}</small></div>
    <div><span>1-yr time charter</span><b>${F.d(q.tc1 * 1000)}</b><small>long-run about ${F.d(q.lr * 1000)}</small></div>
    <div><span>Running cost</span><b>${F.d(opex)}</b><small>a day when new, with insurance and management</small></div>
    <div><span>Newbuild price</span><b>${F.m(q.nb * 1e6)}</b><small>${av ? esc(av) : `world orderbook ${F.p(ob)} of the ${esc(s.short.toLowerCase())} fleet`}</small></div>
    <div><span>Second-hand</span><b>${F.m(v5 * 1e6)}</b><small>5 years old; 10 yrs ${F.m(v10 * 1e6)}, 15 yrs ${F.m(v15 * 1e6)}, scrap ${F.m(scrap * 1e6)}</small></div></div>
    <p class="small">A one-year charter ${q.tc1 * 1000 > opex ? `earns ${F.d(q.tc1 * 1000 - opex)} a day above running costs, before dry docking, interest and repayments` : `does not cover the running costs: she loses ${F.d(opex - q.tc1 * 1000)} a day before dry docking and interest`}.</p>
    <div class="grid2 plain"><div><h4>Earnings since 2000, $ a day</h4><div id="stc1" class="chartbox"></div></div><div><h4>Newbuild and scrap value, $m</h4><div id="stc2" class="chartbox"></div></div></div></div>`;
  if (dt === 'bg') h += `<div class="panel"><h3>Background</h3><p>${esc(i.hist)}</p></div>`;
  return h;
};

// ---------- the tab ----------
U.views.types = () => {
  const g = G(), st = U.st, c = st.id && SG.CLASS[st.id];
  let h = `<section class="head"><h1>Ship types</h1><p class="mute">Every ship type you can own: what she carries, how she is built and driven, where she fits and what she earns today.</p></section>`;
  if (c) return h + detail(g, c);
  // opens on the segment of your first ship, so the page is one segment long; All shows every type
  if (!st.seg) { const s0 = g.ships.find(s => SG.CLASS[s.cls]); st.seg = s0 ? SG.CLASS[s0.cls].seg : Object.keys(SG.SEGMENTS)[0]; }
  h += `<div class="row wrap between stbar"><nav class="sub scroll" aria-label="Segments"><button data-a="stseg" data-k="all" aria-pressed="${st.seg === 'all'}">All</button>${Object.entries(SG.SEGMENTS).map(([k, v]) => `<button data-a="stseg" data-k="${k}" aria-pressed="${st.seg === k}">${segDot(k)}${esc(v.short)}</button>`).join('')}</nav>
    <nav class="sub" aria-label="View"><button data-a="stview" data-k="cards" aria-pressed="${st.view === 'cards'}">Cards</button><button data-a="stview" data-k="table" aria-pressed="${st.view === 'table'}">Compare</button></nav></div>`;
  return h + (st.view === 'table' ? tableView(g) : listView(g));
};
U.after.types = () => {
  const g = G(), id = U.st.id; if (!id || !$('#stc1')) return;
  const c = SG.CLASS[id], m1 = g.mk.cur.m, col = SG.SEGMENTS[c.seg].color, band = g.mk.simStart <= m1 ? [g.mk.simStart, m1] : null;
  const rng = f => { const o = []; for (let m = 0; m <= m1; m++) o.push([m, f(m)]); return o; };
  const s1 = [{ name: c.basis === 'tc' ? '1-yr TC' : 'Spot', color: col, pts: rng(m => M.c(g, id, 'spot', m) * 1000) }];
  if (c.basis !== 'tc') s1.push({ name: '1-yr TC', color: 'var(--ink)', w: 1.4, pts: rng(m => M.c(g, id, 'tc1', m) * 1000) });
  s1.push({ name: 'Running cost', color: 'var(--mute)', dash: true, w: 1, pts: rng(m => c.run * M.g(g, 'opexIdx', m)) });
  SG.CH.line($('#stc1'), s1, { band, marker: m1, yMin: 0, yFmt: v => '$' + (v / 1000).toFixed(0) + 'k', h: 220 });
  SG.CH.line($('#stc2'), [{ name: 'Newbuild', color: col, pts: rng(m => M.c(g, id, 'nb', m)) }, { name: 'Scrap', color: 'var(--mute)', pts: rng(m => c.ldt * M.g(g, 'scrap', m) / 1e6) }], { band, marker: m1, yMin: 0, h: 220 });
};
// redrawn when the choice changes and once a month for the prices
U.keep.types = () => { const g = G(); return JSON.stringify([U.st, g.mk.cur.m, g.startDay, g.name, g.ships.length]); };

// ---------- actions ----------
const top = () => window.scrollTo({ top: 0, behavior: 'auto' });
A.stseg = d => { U.st.seg = d.k; U.render(true); };
A.stview = d => { U.st.view = d.k; U.render(true); };
A.stsort = d => { if (U.st.k === d.k) U.st.dir = -U.st.dir; else { U.st.k = d.k; const x = COLS.find(c => c.k === d.k); U.st.dir = x && x.asc ? 1 : -1; } U.render(true); };
A.stsel = d => { U.st.id = d.k; if (U.modal) U.close(); if (U.tab !== 'types') U.go('types'); else { U.render(true); top(); } };
A.stback = () => { U.st.id = null; U.render(true); top(); };
A.stmk = d => { U.mkCls = d.k; U.mkTab = 'freight'; U.go('markets'); };
A.stnb = d => { U.nb.cls = d.k; U.sub.nb = 'order'; U.go('nb'); };
// a link that opens a ship type from anywhere
U.typeLink = (id, label) => `<button class="link" data-a="stsel" data-k="${id}">${esc(label || 'About the ' + SG.CLASS[id].name)}</button>`;
})();
