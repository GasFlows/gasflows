// Competing shipping companies. Every company name here is invented; fleets are sized so that each segment has a
// realistic structure (dry bulk scattered over many owners, container lines and LNG concentrated in a few).
(function () {
const SG = window.SG;

// World fleet by ship class, number of ships. Round figures for orientation, not statistics.
SG.WORLD = {
  CAPE:  [[2000, 550], [2005, 700], [2010, 1150], [2015, 1650], [2020, 1850], [2025, 2080]],
  KMAX:  [[2000, 950], [2005, 1250], [2010, 1700], [2015, 2400], [2020, 2800], [2025, 3400]],
  UMAX:  [[2000, 1500], [2005, 1800], [2010, 2200], [2015, 3300], [2020, 3800], [2025, 4300]],
  HANDY: [[2000, 2800], [2005, 2700], [2010, 2900], [2015, 3100], [2020, 3200], [2025, 3500]],
  VLCC:  [[2000, 435], [2005, 470], [2010, 545], [2015, 640], [2020, 810], [2025, 910]],
  SUEZ:  [[2000, 270], [2005, 330], [2010, 410], [2015, 490], [2020, 590], [2025, 670]],
  AFRA:  [[2000, 500], [2005, 570], [2010, 660], [2015, 640], [2020, 680], [2025, 700]],
  LR2:   [[2000, 60], [2005, 110], [2010, 220], [2015, 270], [2020, 380], [2025, 480]],
  LR1:   [[2000, 70], [2005, 150], [2010, 330], [2015, 340], [2020, 370], [2025, 390]],
  MR:    [[2000, 700], [2005, 900], [2010, 1350], [2015, 1480], [2020, 1700], [2025, 1900]],
  CH38:  [[2000, 250], [2005, 360], [2010, 550], [2015, 650], [2020, 800], [2025, 900]],
  CH19:  [[2000, 500], [2005, 650], [2010, 900], [2015, 1000], [2020, 1150], [2025, 1250]],
  VLGC:  [[2000, 100], [2005, 110], [2010, 145], [2015, 195], [2020, 310], [2025, 410]],
  MGC:   [[2000, 90], [2005, 105], [2010, 130], [2015, 170], [2020, 220], [2025, 260]],
  LNG174: [[2013, 0], [2016, 20], [2018, 75], [2020, 160], [2022, 250], [2025, 420]],
  LNG160: [[2002, 0], [2008, 60], [2010, 120], [2013, 160], [2016, 220], [2025, 220]],
  LNG145: [[2000, 125], [2005, 190], [2010, 290], [2015, 290], [2020, 260], [2025, 200], [2035, 60]],
  FEED:  [[2000, 1900], [2005, 2300], [2010, 2800], [2015, 2700], [2020, 2900], [2025, 3200]],
  PMAX:  [[2000, 650], [2005, 950], [2010, 1500], [2015, 1400], [2020, 1200], [2025, 1250]],
  NPMX:  [[2000, 15], [2005, 70], [2010, 320], [2015, 760], [2020, 1180], [2025, 1750]],
  ULCV:  [[2006, 0], [2010, 10], [2015, 95], [2020, 240], [2025, 430]],
};

// How a company behaves. ltv: debt target; cov: share of ships on period charter; lag: months its charter book takes to
// reprice; ord: appetite for newbuildings; sp: ship trading; cyc: buys into strength (+) or weakness (-); pay: share of
// spare cash paid out; age: usual fleet age; rep: starting reputation.
SG.STRATS = {
  cons:     { name: 'Conservative owner', ltv: .40, cov: .55, lag: 18, ord: 1.0, sp: .7, cyc: -.4, pay: .35, age: 8, rep: 74, txt: 'Low debt and steady renewal, with about half the fleet on period charters.' },
  asset:    { name: 'Asset player', ltv: .50, cov: .25, lag: 10, ord: .9, sp: 1.8, cyc: -1, pay: .2, age: 10, rep: 64, txt: 'Trades ships as much as it trades cargoes: buys in weak markets and sells in strong ones.' },
  growth:   { name: 'Growth company', ltv: .62, cov: .35, lag: 12, ord: 1.4, sp: 1.2, cyc: .8, pay: .05, age: 7, rep: 60, txt: 'Expands quickly with borrowed money and tends to order when markets are strong.' },
  yield:    { name: 'Spot and dividend company', ltv: .45, cov: .2, lag: 10, ord: .9, sp: 1, cyc: 0, pay: .75, age: 8, rep: 68, txt: 'Keeps its ships on the spot market and pays most of the spare cash to shareholders.' },
  oper:     { name: 'Operator', ltv: .35, cov: .15, lag: 8, ord: .8, sp: .8, cyc: .3, pay: .4, age: 8, rep: 67, txt: 'Controls far more ships than it owns: charters tonnage in and earns a margin on cargo contracts.' },
  contract: { name: 'Long-term charter owner', ltv: .60, cov: .85, lag: 54, ord: 1.1, sp: .4, cyc: 0, pay: .4, age: 8, rep: 72, txt: 'Fixes nearly every ship for years, so its income hardly follows the spot market.' },
  state:    { name: 'State-backed group', ltv: .50, cov: .6, lag: 24, ord: 1.2, sp: .5, cyc: .1, pay: .2, age: 9, rep: 66, txt: 'Carries national trade; the state stands behind its balance sheet.' },
  trad:     { name: 'Traditional family owner', ltv: .25, cov: .4, lag: 14, ord: .5, sp: 1, cyc: -.6, pay: .4, age: 13, rep: 62, txt: 'Little debt and older ships, run for the long haul.' },
  fund:     { name: 'Investor-owned fleet', ltv: .62, cov: .35, lag: 12, ord: .7, sp: 1.8, cyc: -.5, pay: .4, age: 9, rep: 60, txt: 'Owned by financial investors who buy ships for resale when values rise.' },
  shadow:   { name: 'Opaque tanker trader', ltv: .1, cov: .1, lag: 6, ord: 0, sp: 1.6, cyc: .2, pay: .3, age: 18, rep: 34, txt: 'Buys old tankers for cash and trades outside the mainstream; major charterers avoid it.' },
  liner:    { name: 'Container line', ltv: .50, cov: 0, lag: 24, ord: 1.1, sp: .5, cyc: .5, pay: .4, age: 11, rep: 70, txt: 'Runs scheduled container services with its own and chartered ships, and is a charterer for box-ship owners.' },
};

// The first 114 companies are in every game; the ones after them join older saves when they load (see R.get).
// name | home | founded | strategy | listed | fleet around 2025: CLASS:owned or CLASS:owned+chartered in
const T = `
Huayang Strait Shipping Group|Shanghai, China|1961|state|1|CAPE:75 KMAX:90 UMAX:95 HANDY:45 VLCC:50 SUEZ:12 AFRA:18 LR2:12 LR1:14 MR:40 LNG174:14 LNG160:6
Minato Shosen|Tokyo, Japan|1884|cons|1|CAPE:62+38 KMAX:34+42 UMAX:20+38 HANDY:22+24 VLCC:32 AFRA:6 LR2:6 MR:12 CH38:26 CH19:30 VLGC:12 MGC:2 LNG145:20 LNG160:12 LNG174:30
Kobe Kisen|Kobe, Japan|1919|cons|1|CAPE:48+24 KMAX:30+26 UMAX:14+20 VLCC:7 VLGC:6 LNG145:12 LNG160:8 LNG174:20 MR:8
Jiaolong Ocean Transport|Dalian, China|1978|state|1|VLCC:48 AFRA:10 CAPE:38 UMAX:24 LR1:8
Travemünder Bulk Carriers|Lübeck, Germany|1921|oper|0|CAPE:34+46 KMAX:30+100 UMAX:28+150 HANDY:20+70
Lantau Peak Shipping|Hong Kong|1987|cons|1|UMAX:52+70 HANDY:72+60
Ormos Bulk Carriers|Athens, Greece|2006|yield|1|CAPE:32 KMAX:46 UMAX:66
Fjellhavn Bulk|Oslo, Norway|2004|yield|1|CAPE:56 KMAX:34
Tsurukame Kisen|Imabari, Japan|1953|contract|0|CAPE:22 KMAX:34 UMAX:46 HANDY:40 MR:10 FEED:12 PMAX:6 NPMX:14
Suzhou Creek Ship Leasing|Shanghai, China|2008|contract|0|CAPE:44 KMAX:40 UMAX:38 NPMX:34 VLCC:12 LR2:14 MR:16 LNG174:6
Jade Mountain Marine|Taipei, Taiwan|1990|cons|1|CAPE:12 KMAX:26 UMAX:34 HANDY:52
Pearl Estuary Bulk|Guangzhou, China|1995|growth|0|KMAX:28 UMAX:36 HANDY:14
Han River Shipping|Seoul, South Korea|1984|growth|1|CAPE:32 KMAX:16+20 UMAX:10+14 HANDY:6 VLCC:9 MR:12 LNG174:10
Baekdu Merchant Marine|Busan, South Korea|1976|asset|0|CAPE:20 KMAX:12 VLCC:26 SUEZ:4 MR:10
Kuroshio Senpaku|Tokyo, Japan|1927|cons|1|KMAX:14 UMAX:18 HANDY:20 CH38:12 CH19:16 VLGC:9 MGC:5
Hellenic Star Maritime|Athens, Greece|1962|trad|0|CAPE:24 KMAX:20 VLCC:14 SUEZ:12 AFRA:10
Perivolas Dry Cargo|Athens, Greece|1979|asset|0|CAPE:30 KMAX:18
Karavella Shipping|Piraeus, Greece|1986|asset|0|CAPE:16 KMAX:30 UMAX:12
Aegis Bulk|Piraeus, Greece|1974|trad|0|KMAX:26 UMAX:20 HANDY:6
Kymata Bulk|Athens, Greece|2010|growth|1|KMAX:22 UMAX:12
Kattegat Dry Cargo|Copenhagen, Denmark|1989|oper|1|KMAX:4+55 UMAX:10+90 HANDY:6+40
Oceanbridge Chartering|Copenhagen, Denmark|1997|oper|0|KMAX:2+40 UMAX:4+75 HANDY:2+45
Cabo Branco Navegação|Rio de Janeiro, Brazil|1977|contract|0|CAPE:26 KMAX:4
Laurentide Bulk|Montreal, Canada|1958|cons|0|HANDY:48+12 UMAX:18
Bass Strait Bulk|Melbourne, Australia|1983|contract|0|HANDY:14 CAPE:4
Konkan Coast Shipping|Mumbai, India|1961|state|1|KMAX:12 UMAX:8 SUEZ:7 AFRA:8 VLCC:5 LR1:6 MR:9 VLGC:4 MGC:1
Marmara Yildiz Shipping|Istanbul, Türkiye|1982|trad|0|HANDY:26 UMAX:18 KMAX:8
Harbour Gate Maritime|New York, USA|2005|fund|1|CAPE:14 UMAX:34
Straits Merchant Shipping|Singapore|1978|asset|0|HANDY:22 UMAX:16 MR:18
Velebit Shipping|Rijeka, Croatia|1956|trad|0|HANDY:10 UMAX:10 KMAX:4
Cat Ba Ocean Shipping|Hai Phong, Vietnam|1984|trad|0|HANDY:24 UMAX:5
Tagus Ship Investors|Lisbon, Portugal|2009|fund|0|KMAX:8 UMAX:12 PMAX:5 FEED:10
Argostoli Tankers|Athens, Greece|1970|asset|0|VLCC:42 SUEZ:28 AFRA:14
Kalypso Crude Carriers|Athens, Greece|1998|growth|0|VLCC:20 SUEZ:22 AFRA:16
Vardhaven Tankers|Oslo, Norway|1985|yield|1|VLCC:41 SUEZ:22 LR2:18
Scheldt Crude Carriers|Antwerp, Belgium|1995|cons|1|VLCC:34 SUEZ:20
Najd Marine Transport|Riyadh, Saudi Arabia|1978|state|1|VLCC:44 MR:8 CH38:34
Gulf Falcon Tankers|Abu Dhabi, UAE|1979|state|1|VLCC:16 SUEZ:6 AFRA:8 LR2:12 MR:8 VLGC:8
Neva Polar Tankers|St Petersburg, Russia|1992|state|0|SUEZ:16 AFRA:52 LR2:10 MR:28 LNG145:2 LNG160:6 LNG174:6
Bermuda Crown Tankers|Hamilton, Bermuda|1996|yield|1|SUEZ:20
Chesapeake Tanker Corp|New York, USA|1971|yield|1|VLCC:13 SUEZ:12 AFRA:6 LR1:8 MR:38
Selat Petroleum Shipping|Kuala Lumpur, Malaysia|1968|state|1|VLCC:12 SUEZ:6 AFRA:34 LNG145:18 LNG160:4 LNG174:8 CH38:8
Kizkulesi Tankers|Istanbul, Türkiye|1991|trad|0|SUEZ:10 AFRA:10 MR:6
Halden Tankers|Gothenburg, Sweden|1983|cons|0|SUEZ:8 AFRA:6 MR:22
Phalarope Shipping|Monaco|2003|asset|0|VLCC:10 SUEZ:8 LR2:14 MR:12
Lion City Tankers|Singapore|1988|growth|0|VLCC:26 AFRA:16 LR2:24 MR:32 CH38:10
Sable Horizon Maritime|Dubai, UAE|2019|shadow|0|VLCC:26 SUEZ:14 AFRA:30 MR:16
Oresund Product Tankers|Copenhagen, Denmark|1889|yield|1|LR2:18 LR1:12 MR:62
Sealark Tankers|Monaco|2009|growth|1|LR2:39 MR:60
Nordfjord Shipowning|Bergen, Norway|1951|asset|1|LR2:10 LR1:26 MR:48 CH38:14
Liguria Cisterne|Genoa, Italy|1952|cons|1|LR1:6 MR:26
Cobh Tankers|Cork, Ireland|2010|yield|1|MR:20 CH38:6
Levant Clean Tankers|Limassol, Cyprus|1996|asset|0|LR1:10 MR:24
Amber Coast Tankers|Riga, Latvia|1991|trad|0|LR1:4 MR:16
Cyclades Product Carriers|Athens, Greece|2003|asset|0|LR2:12 LR1:8 MR:34
Brazos Point Tankers|Houston, USA|2012|fund|0|MR:22
Medway Clean Tankers|London, UK|2013|fund|0|LR2:8 MR:18
Maasvlakte Parcel Tankers|Rotterdam, Netherlands|1959|cons|1|CH38:48+12 CH19:52
Hardanger Chemical Carriers|Bergen, Norway|1914|cons|1|CH38:36+14 CH19:32+6
Tuas Chemical Tankers|Singapore|1990|asset|0|CH38:10 CH19:34
Ulsan Bay Chemical Carriers|Busan, South Korea|1996|growth|0|CH38:12 CH19:38
Holstein Chemietanker|Hamburg, Germany|1963|cons|0|CH38:4 CH19:26
Sorrento Chimica Navigazione|Naples, Italy|1969|trad|0|CH38:6 CH19:20
Korfez Chemical Tankers|Istanbul, Türkiye|1999|trad|0|CH19:24
Housatonic Parcel Tankers|Norwalk, USA|1983|fund|0|CH38:14 CH19:20
Jebel Chemical Carriers|Dubai, UAE|2007|growth|0|CH38:20 CH19:6
Shuntian Chemical Shipping|Shanghai, China|2003|growth|0|CH38:10 CH19:30
Innoshima Chemical Tankers|Onomichi, Japan|1964|contract|0|CH38:8 CH19:36
Frostfjord Gas|Oslo, Norway|1935|yield|1|VLGC:46
Blue Ridge Gas Carriers|Stamford, USA|2013|yield|1|VLGC:22
Bayou Gas Carriers|Houston, USA|2014|contract|0|VLGC:14
Yamabuki Gas Carriers|Tokyo, Japan|1962|contract|0|VLGC:28
Zhoushan Gas Carriers|Ningbo, China|2012|growth|0|VLGC:22 MGC:6
Monsoon Gas Carriers|Singapore|2001|asset|0|VLGC:20 MGC:8
Ventoux Gas Shipping|Monaco|1980|oper|0|VLGC:16+6 MGC:10+6
Khaleej Gas Transport|Kuwait City, Kuwait|1982|state|0|VLGC:14
Jindo Gas Shipping|Seoul, South Korea|1994|contract|0|VLGC:14 MGC:4
Stavern Gas Carriers|Oslo, Norway|1936|cons|0|VLGC:6 MGC:26
Meuse Gas Shipping|Antwerp, Belgium|1981|cons|1|VLGC:4 MGC:24 LNG145:2 LNG174:2
Astakos Gas|Athens, Greece|2004|growth|1|VLGC:4 MGC:14
Dukhan Gas Transport|Doha, Qatar|2004|contract|1|LNG145:12 LNG160:50 LNG174:26
Taygetos LNG|Athens, Greece|2006|growth|0|LNG160:18 LNG174:24
Tromsdal LNG|Haugesund, Norway|1971|contract|0|LNG145:6 LNG160:8 LNG174:26
Clyde LNG Carriers|Glasgow, UK|1973|contract|1|LNG145:8 LNG160:18 LNG174:12
Hesperus LNG|Piraeus, Greece|2001|growth|1|LNG145:4 LNG160:10 LNG174:16
Aurora Strait LNG|Oslo, Norway|2014|yield|1|LNG174:14
Namhae LNG|Seoul, South Korea|1993|contract|0|LNG145:12 LNG160:3 LNG174:12
Toyosu LNG Transport|Tokyo, Japan|1992|contract|0|LNG145:10 LNG160:2 LNG174:12
Zhujiang LNG Shipping|Shenzhen, China|2004|state|0|LNG145:5 LNG160:4 LNG174:16
Pelican Island LNG|London, UK|2018|fund|0|LNG160:4 LNG174:12
Mare Nostrum Lines|Geneva, Switzerland|1970|liner|0|FEED:170+140 PMAX:130+70 NPMX:240+90 ULCV:78+22
Nordlys Container Line|Copenhagen, Denmark|1904|liner|1|FEED:80+110 PMAX:110+70 NPMX:170+70 ULCV:52+8
Rhône Atlantic Lines|Marseille, France|1978|liner|0|FEED:70+130 PMAX:60+60 NPMX:130+60 ULCV:46+18
Yangtze Crown Container Lines|Shanghai, China|1997|liner|1|FEED:60+70 PMAX:70+20 NPMX:170+60 ULCV:62+10
Hanseatic Crown Line|Hamburg, Germany|1847|liner|1|FEED:20+70 PMAX:45+25 NPMX:90+40 ULCV:32+4
Sakura Ocean Lines|Tokyo, Japan|1964|liner|0|FEED:10+40 PMAX:30+30 NPMX:70+50 ULCV:20+18
Taroko Marine Lines|Taipei, Taiwan|1968|liner|1|FEED:55+20 PMAX:20+6 NPMX:80+35 ULCV:22+14
Hanseo Shipping|Seoul, South Korea|1977|liner|1|FEED:4+14 PMAX:14+12 NPMX:38+10 ULCV:20
Keelung Star Line|Keelung, Taiwan|1972|liner|1|FEED:20+10 PMAX:14+10 NPMX:34+8
Pacific Orient Lines|Singapore|1967|liner|0|FEED:34+14 PMAX:24+8 NPMX:14+4
Gulf Box Express|Dubai, UAE|1976|liner|0|FEED:6+14 PMAX:8+10 NPMX:12+6
Andes Feeder Services|Valparaíso, Chile|1989|liner|0|FEED:16+18 PMAX:4+6
Selayar Feeder Lines|Jakarta, Indonesia|1987|liner|0|FEED:28+14
Ege Feeder Line|Izmir, Türkiye|1978|liner|0|FEED:24+20
Norrland Short Sea|Gothenburg, Sweden|1975|liner|0|FEED:10+34
Burrard Containerships|Vancouver, Canada|2000|contract|0|FEED:14 PMAX:48 NPMX:95
Sifnos Containerships|Athens, Greece|1993|contract|1|CAPE:8 FEED:6 PMAX:26 NPMX:44
Kastellani Box Carriers|Piraeus, Greece|1974|asset|1|KMAX:8 UMAX:16 FEED:10 PMAX:24 NPMX:34
Baltic Hansa Reederei|Hamburg, Germany|1926|trad|0|HANDY:8 FEED:30 PMAX:22 NPMX:10
Elbmarsch Reederei|Hamburg, Germany|1949|trad|0|HANDY:16 UMAX:8 FEED:28 PMAX:6
Alsterufer Schiffsfonds|Hamburg, Germany|1996|fund|0|FEED:26 PMAX:18 NPMX:8
Wesermünder Schiffahrt|Bremerhaven, Germany|1932|trad|0|FEED:36 PMAX:8
Thames Box Leasing|London, UK|2007|fund|1|FEED:14 PMAX:34 NPMX:20
Oslofjord Box Investors|Oslo, Norway|2017|yield|1|FEED:48 PMAX:10
Zakynthos Grain Carriers|Piraeus, Greece|1971|trad|0|KMAX:14 UMAX:10 HANDY:8
Thermaikos Bulk|Thessaloniki, Greece|1988|asset|0|CAPE:8 KMAX:12
Pelagos Dry Carriers|Athens, Greece|2005|growth|1|CAPE:10 KMAX:18 UMAX:14
Mykali Shipping|Athens, Greece|1993|trad|0|UMAX:12 HANDY:16
Messinia Bulk Partners|Piraeus, Greece|2011|fund|1|KMAX:16 UMAX:20
Lofoten Bulk|Bergen, Norway|1999|yield|1|CAPE:14 KMAX:6
Skagerrak Dry Bulk|Kristiansand, Norway|1958|cons|0|UMAX:14 HANDY:18
Weserbogen Bulk|Hamburg, Germany|1979|trad|0|KMAX:10 UMAX:8 HANDY:6
Fujinami Kaiun|Imabari, Japan|1948|contract|0|CAPE:10 KMAX:18 UMAX:24 HANDY:20
Setouchi Bulk Lines|Onomichi, Japan|1962|contract|0|KMAX:12 UMAX:16 HANDY:14
Laizhou Bay Bulk|Tianjin, China|1992|growth|0|CAPE:12 KMAX:24 UMAX:20
Qiantang River Shipping|Hangzhou, China|2002|growth|0|UMAX:18 HANDY:14
Xiamen Coast Bulk Carriers|Xiamen, China|1997|asset|0|KMAX:16 UMAX:12
Tolo Harbour Bulk|Hong Kong|1981|cons|1|UMAX:30+20 HANDY:40+30
Changi Point Bulk|Singapore|2009|oper|0|KMAX:4+30 UMAX:6+40
Gyeongju Maritime|Busan, South Korea|1983|cons|0|CAPE:18 KMAX:8
Hooghly Delta Shipping|Kolkata, India|1990|trad|0|UMAX:8 HANDY:12
Malabar Bulk Carriers|Mumbai, India|1978|state|1|CAPE:6 KMAX:14 UMAX:10 HANDY:6
Kapadokya Dry Cargo|Istanbul, Türkiye|1985|trad|0|UMAX:10 HANDY:14
Üsküdar Bulk Carriers|Istanbul, Türkiye|2004|asset|0|KMAX:12 UMAX:8
Miramare Bulk Navigazione|Trieste, Italy|1967|trad|0|KMAX:6 UMAX:8 HANDY:6
Nieuwe Maas Ore Carriers|Rotterdam, Netherlands|1952|cons|0|CAPE:16
Pilbara Coast Shipping|Perth, Australia|2007|contract|0|CAPE:14
Saguenay Bulk Shipping|Montreal, Canada|1969|cons|0|UMAX:6 HANDY:16
Lafourche Dry Bulk|New Orleans, USA|2012|fund|1|KMAX:14 UMAX:16
Tijuca Bulk Carriers|Rio de Janeiro, Brazil|1996|contract|0|CAPE:8 KMAX:6
Agulhas Bank Shipping|Durban, South Africa|1987|oper|0|UMAX:4+18 HANDY:4+16
Palisades Dry Bulk Partners|New York, USA|2014|yield|1|CAPE:10 KMAX:12 UMAX:6
Akrotiri Bulk|Limassol, Cyprus|2001|asset|0|KMAX:10 UMAX:12 HANDY:4
Valletta Bulk Carriers|Valletta, Malta|1991|asset|0|KMAX:8 UMAX:10
Mekong Delta Bulk|Ho Chi Minh City, Vietnam|1999|trad|0|UMAX:6 HANDY:10
Spetses Crude Carriers|Athens, Greece|1997|growth|1|VLCC:10 SUEZ:8
Kythira Tankers|Piraeus, Greece|1976|trad|0|SUEZ:8 AFRA:10
Bergenhus Tankers|Bergen, Norway|1959|cons|1|VLCC:12 SUEZ:6
Musandam Tankers|Muscat, Oman|1993|state|1|VLCC:14 AFRA:4
Bight of Benin Tankers|Lagos, Nigeria|2003|state|0|SUEZ:6 AFRA:4
Wapping Ship Partners|London, UK|2010|fund|1|SUEZ:10 AFRA:8
Kuala Selangor Tankers|Kuala Lumpur, Malaysia|1998|asset|0|AFRA:12 LR2:4
Gatun Lake Tankers|Panama City, Panama|2006|asset|0|AFRA:10 SUEZ:4
Daewon Tanker Shipping|Busan, South Korea|1988|contract|0|VLCC:10
Kanmon Tankers|Tokyo, Japan|1955|contract|0|VLCC:8 AFRA:4 MR:6
Skiathos Product Tankers|Athens, Greece|2008|asset|1|MR:18 LR1:4
Naxos Clean Carriers|Piraeus, Greece|1995|trad|0|MR:12
Hvide Sande Tankers|Copenhagen, Denmark|1984|cons|1|MR:16 LR2:6
Fredrikstad Product Tankers|Oslo, Norway|2005|yield|1|LR2:10 LR1:6
Sentosa Clean Tankers|Singapore|2012|growth|1|MR:14 LR2:8
Kathiawar Clean Carriers|Mumbai, India|1981|state|1|MR:10 LR1:6 AFRA:4
Galveston Bay Tankers|Houston, USA|2009|fund|1|MR:16
Firth of Forth Tankers|Edinburgh, UK|1974|cons|0|MR:10 CH38:6
Chikugo Product Tankers|Fukuoka, Japan|1967|contract|0|MR:12 LR1:4
Liaodong Product Shipping|Dalian, China|2006|growth|0|MR:14 LR2:6
Khor Fakkan Clean Tankers|Sharjah, UAE|2000|asset|0|MR:10 LR1:4
Hamble Tanker Partners|Southampton, UK|2016|fund|0|LR2:8 MR:6
Westerschelde Chemical Tankers|Vlissingen, Netherlands|1963|cons|0|CH38:8 CH19:14
Nidaros Parcel Carriers|Trondheim, Norway|1970|cons|1|CH38:14 CH19:10
Mersey Chemical Shipping|Liverpool, UK|1986|trad|0|CH19:12
Hakata Chemical Tankers|Fukuoka, Japan|1972|contract|0|CH19:16 CH38:4
Yeosu Chemical Shipping|Yeosu, South Korea|1991|growth|0|CH19:14 CH38:6
Huangpu Chemical Tankers|Shanghai, China|2004|growth|0|CH19:12 CH38:8
Pulau Bukom Chemical Carriers|Singapore|1999|asset|0|CH38:10 CH19:6
Sabine Pass Chemical Carriers|Houston, USA|2011|fund|1|CH38:12
Tirreno Chimica|Genoa, Italy|1977|trad|0|CH19:10
Aliağa Chemical Tankers|Izmir, Türkiye|1995|trad|0|CH19:8 CH38:4
Kvitsøy Gas Carriers|Stavanger, Norway|1985|cons|1|VLGC:8 MGC:6
Tanjong Gas Shipping|Singapore|2006|growth|0|VLGC:10
Ortygia Gas Carriers|Athens, Greece|2013|growth|1|VLGC:12
Mizushima Gas Kaiun|Okayama, Japan|1966|contract|0|VLGC:8 MGC:4
Posillipo Gas Navigazione|Naples, Italy|1980|trad|0|MGC:8
Nueces Gas Shipping|Houston, USA|2015|fund|0|VLGC:8
Al Wakra Gas Carriers|Doha, Qatar|1997|state|0|VLGC:10 MGC:4
Nordstjerne LNG|Oslo, Norway|2004|yield|1|LNG160:6 LNG174:8
Geoje LNG Carriers|Seoul, South Korea|1994|contract|0|LNG145:6 LNG160:4 LNG174:6
Antikythera LNG|Athens, Greece|2012|growth|0|LNG174:10
Bintulu LNG Shipping|Kuala Lumpur, Malaysia|1983|state|1|LNG145:10 LNG174:6
Tamar LNG Partners|London, UK|2018|fund|0|LNG174:8
Kalamata Box Carriers|Athens, Greece|1998|asset|1|PMAX:10 NPMX:12
Fischland Reederei|Rostock, Germany|1973|trad|0|FEED:20 PMAX:6
Stade Containerschiff Fonds|Hamburg, Germany|2002|fund|0|FEED:16 PMAX:10
Karmsund Box Owners|Haugesund, Norway|2011|yield|1|NPMX:14 FEED:8
Lamma Island Containerships|Hong Kong|1990|contract|0|NPMX:16 PMAX:8
Daejeo Box Shipping|Busan, South Korea|2007|contract|0|NPMX:10 FEED:10
Cijin Box Owners|Kaohsiung, Taiwan|1986|cons|0|FEED:18 PMAX:6
Biscay Box Leasing|Bilbao, Spain|2009|fund|1|FEED:12 PMAX:8
Oinousses Box Carriers|Chios, Greece|1983|trad|0|FEED:10 PMAX:10
Arabian Sea Feeder Line|Karachi, Pakistan|1981|liner|0|FEED:14+12
Coral Sea Feeders|Brisbane, Australia|1992|liner|0|FEED:10+14
`;
const fleet = s => Object.fromEntries(s.split(' ').map(x => { const [c, n] = x.split(':'), [a, b] = n.split('+'); return [c, [+a, +(b || 0)]]; }));
SG.RIVALS = T.trim().split('\n').map((l, i) => { const [n, hq, fy, st, ls, f] = l.trim().split('|'); return { id: 'r' + i, n, hq, fy: +fy, st, ls: +ls, p: fleet(f) }; });

// Newcomers: names and homes for companies founded during a game
SG.NEWCOMERS = `Emerald Sound Shipping|Dublin, Ireland
Calder Point Maritime|London, UK
Quill Bay Shipping|Vancouver, Canada
Silverthorn Marine|Limassol, Cyprus
Halyard Ocean Partners|New York, USA
Windlass Shipping Capital|Oslo, Norway
Bowline Maritime|Singapore
Fairlead Marine|Hamburg, Germany
Ironbark Shipping|Perth, Australia
Juniper Sea Transport|Copenhagen, Denmark
Cinnabar Shipping|Hong Kong
Saffron Coast Shipping|Mumbai, India
Mangrove Bay Carriers|Singapore
Basalt Coast Maritime|Reykjavik, Iceland
Larkspur Shipping|Athens, Greece
Lanterna Navigazione|Genoa, Italy
Orkney Sound Carriers|Aberdeen, UK
Marram Shipping|Rotterdam, Netherlands
Tamarisk Maritime|Athens, Greece
Kingfisher Strait Shipping|Hong Kong
Copper Quay Shipping|Valparaíso, Chile
Wattle Creek Marine|Sydney, Australia
Hazel Point Shipping|Piraeus, Greece
Cloudberry Maritime|Bergen, Norway
Moonlit Harbour Shipping|Shanghai, China
Driftstone Carriers|Monaco
Osmanthus Shipping|Qingdao, China
Thistle Sound Maritime|Glasgow, UK
Verbena Shipping|Lisbon, Portugal
Yarrow Ocean Transport|Dubai, UAE`.split('\n').map(l => l.split('|'));

// The larger container lines also charter ships in, so they join the list of charterers for box-ship owners
for (const [name, rating] of [['Rhône Atlantic Lines', 'BBB'], ['Yangtze Crown Container Lines', 'A'], ['Hanseatic Crown Line', 'BBB'], ['Sakura Ocean Lines', 'BBB'], ['Taroko Marine Lines', 'BBB'], ['Keelung Star Line', 'BB'], ['Selayar Feeder Lines', 'BB'], ['Ege Feeder Line', 'BB'], ['Norrland Short Sea', 'BB'], ['Arabian Sea Feeder Line', 'BB'], ['Coral Sea Feeders', 'BB']])
  SG.CHARTERERS.push({ id: 'C' + SG.CHARTERERS.length, name, rating, kind: 'liner', segs: ['box'] });
})();
