# Bluewater

A sandbox browser game: the player runs a merchant shipping company across dry bulk, crude and product tankers,
chemical, LPG and LNG carriers and containerships. Markets are simulated from the start year (2026 unless the
player picks another). An additional history mode, ticked at the end of the start screen, replays the
real markets of 2000 to 2025 first. The game follows the operations in a shipping operations management textbook:
chartering, technical, crewing, financing and safety decisions.

Plain HTML, CSS and classic JavaScript: no build step, no packages, no server needed. Open `index.html` directly
(the shortcut "Bluewater shipping game" in the project folder does this; recreate it on a new computer with
`powershell -ExecutionPolicy Bypass -File shipping-sim\make-shortcut.ps1`), or start the preview `bluewater` from
`.claude/launch.json` (port 8781).

Work happens on the branch `add-bluewater-shipping-sim`. The user works on two computers: pull at the start of a
session, and push at the end when asked.

## Code

- `index.html` loads the scripts in a fixed order. Engine: data, land, scenarios, market, geo, engine, ops, charter, brand, credit,
  termsheet, finhealth, repay, pe, stocks, stakes, ma, routes, miles, liner, cargo, rivals-data, rivals, traffic. Interface: sprites, map, charts, look, ui, ui2, termsheet-ui, repay-ui,
  rivals-ui, traffic-ui, markets-ui, stocks-ui, ma-ui, brand-ui, liner-ui, shiptypes. A new engine file also goes into `tools/load.js`.
- Everything hangs off the global `SG`: `SG.E` engine, `SG.Market` markets, `SG.CP` charter terms, `SG.CR` lenders' credit desk,
  `SG.TS` loan term sheets, `SG.FH` financial
  health, `SG.RP` repayment plan and payment warnings, `SG.PE` private equity, `SG.SM` stock market, `SG.Inv` investments, `SG.SK` stakes in competitors (`G.stk`), `SG.MA` takeovers and subsidiaries (`G.ma`), `SG.Traffic` competitors' ships,
  `SG.BR` customers, brand and network (`G.br`), `SG.LN` liner services, container cargo and shippers (`G.ln`),
  `SG.LK` company look (house flag `G.logo`, ship colours and design `G.look`), `SG.U` interface.
- The whole game is one plain object `G`, saved as JSON in the browser's localStorage. Long games reach 1 to 4 MB, so
  save slots are packed, and the monthly save too when room runs out: read both through `U.unpack`. Saves move between computers
  through the menu: "Transfer a save" > Copy current game / Load pasted game.
- Interface: buttons use `data-a` (handlers in `U.A`), change handlers `data-c` (`U.C`), inputs `data-i` (`U.I`).
  Tabs open with the `go` action (`data-t`, `data-s`); sub-tabs use `U.subOf` and `U.subNav`. Format money with
  `F.m`, shares with `F.p`; `U.render(true)` redraws, `U.toast` shows a message.
- Design: a homage to shipping data terminals (navy title bars on dark slate blue, white content, soft shadows, 8 px corners, coral for what is
  selected, Montserrat). It borrows the general look only, never a real provider's name, logo or data. Colours are the
  variables at the top of `css/game.css`; elements on navy redefine them (see "terminal frame"). White is the standard
  display, `data-look=dark` on the root the dark one (`U.display`).
- Subtexts tell the player only what helps a decision. No sources, book chapters, precedents (`ref` in `js/scenarios.js`
  stays in the data), formulas by name or notes on how the simulation works.
- Text files are stored with LF line endings (`.gitattributes`). Avoid stray carriage returns.

## Markets

`js/market.js` simulates every month from the start year on, or after 2025 in history mode, which replays 2000 to 2025. What makes each market its own is data in `js/data.js`:

- `SG.DYN` per segment (rate curve, demand shocks, how far and how fast the 1-year rate follows spot, yard time, ordering, scrapping),
  `SG.SVOL` and `SG.AMP` per ship class (size of the swings), `SG.LR` long-run rates, `SG.SEASON` and, for the replay, `SG.SHAPES`.
- Targets, from published statistics, as yearly volatility: spot about 110% Capesize and VLCC, 60 to 75% smaller bulkers and MR, 20 to 35%
  chemical and mid-size gas carriers, under 20% containerships; the 1-year rate a third to a half of that; five-year-old ships 20 to 30% dry
  and about 15% tankers; newbuildings about 8%. An unborrowed ship held ten years earns about 6 to 11% a year on the median, before
  shore costs (steam LNG carriers lose money).
- A 1-year charter must cost about what spot is expected to earn over the year, at market highs and lows alike (within about a tenth).
  Otherwise chartering in or freight futures become free money. Check this after changing `tw`, `ta`, `tau` or `rho`.
- Saves from when all segments shared one curve carry on through `restate` in `market.js` (`G.mk.cal`, `G.mk.calM`).

## Money

Every change to company cash goes through one of these; never change `G.co.cash` directly.

- `E.book(G, key, v)`: cash and a profit and loss line (freight, hire, opex, interest, fees ...).
- `E.cash(G, key, v)`: cash only, a balance-sheet flow kept as `cf_<key>`: `ships` (second-hand purchases and
  deposits), `nb` (newbuilding instalments and refunds), `upgr` (retrofits, life extensions), `sales`, `inv`, `debt`,
  `equity`, `pref`, `div`. Debt, equity, pref and inv are kept as `_in` and `_out`.
- `E.pl(G, key, v)`: profit and loss without cash: `dep`, `gain`, `invgain`.
- `E.noncash(G, key, v)`: a balance-sheet change paid without cash, such as a note issued instead of money.

A ship's running costs are worked out in `E.opexParts` (crew, maintenance and stores, paid daily), `E.mgmtFeeDay` and `E.insYear`
(insurance and flag, a twelfth paid monthly). `E.runCosts` adds them up by item for the opex overview in the ship window
and the fleet cards, so a new running cost belongs there too.

The level comes from published accounts for 2025 (Moore Maritime Index 2026, checked against listed owners). `opex` in
`SG.CLASSES` holds crew, repairs and stores of a new ship in 2020 money. `c.run` (from `SG.runDay`) adds management fee,
insurance and flag, and is what the market, the ship values, the competitors and bareboat hires count with. Ageing raises
repairs and stores, not crew. P&I grows more slowly than size (`SG.piYear`). A 10-year-old with a standard manager should
cost, all in but without dry docking, in $ a day of 2025: Handysize 5,700, Kamsarmax 6,500, Capesize 7,200, MR 7,300,
Aframax 8,200, VLCC 10,300, VLGC 9,200, modern LNG 15,900, feeder 5,800, Neo-Panamax box 7,900. Changing `opex` moves ship
values and returns, and through `fl` in `SG.DYN` how low rates can fall: measure the markets again.

The ledger closes each month into `G.ledHist` (360 months, older months summed in `G.ledOld`). The P&L rows are `PL`
in `ui2.js`; lines below EBITDA are `BELOW` in `finhealth.js`. The cash flow statement (`cfTable` in `ui2.js`) adds up
to the change in cash only if every flow is booked this way: run `tools/cash-audit.js` after touching money.

## Customers and brand

`js/brand.js`. Every charterer keeps an opinion of the company (`G.br.cust`, 0 to 100). `BR.mark` moves it after each voyage, contract
cargo, charter or pool review, `BR.shift` after single events (claims, letters of indemnity, renegotiations, visits). The brand per region is
the root of awareness times image (`BR.brand`): offices, marketing and conferences raise awareness, only service and reputation raise image.

- They act through `BR.vol` (number of offers), `BR.weight` (who calls), `BR.direct` (business without a broker), `BR.terms`, `BR.vet`,
  `BR.pool`, charter renewals and invitations to contracts. A new kind of employment needs a mark at its end and a delay hook (`BR.lost`).
- It has its own random stream (`G.br.rng`). Network costs build up daily and are booked monthly under `mktg`; ending or reducing one costs
  three months' notice, so that switching things on and off gains nothing.
- Balance to keep: a company that ignores all this earns about what it did without the feature. A small network (one office, about $1.9m a year)
  pays for itself from about 12 ships, the full one (about $14m) from about 35 mid-size ships. Freight never moves more than about 2% through it.

## Liner services

`js/liner.js` (engine) and `js/liner-ui.js` (the tab). Containerships sail on lines of type main or feeder: a rotation of ports, a departure
every 7, 10 or 14 days, a price against the market and a share of space for spot cargo.

- Cargo: ports (`LN.P`: exports, imports, largest ship, moves an hour, handling, `ts` = share that comes by feeder) and yearly flows between 14
  regions (`LN.FLOW`, million TEU, 2025). `LN.flow` gives TEU a week between two ports today, with world demand, season and events.
- Freight: `LN.rate` is built from what the ships of the other lines cost on that trade (hire, fuel, canals, port days), so it moves with the
  market. `EDGE` and `CROWD` set how hard lines compete on a trade, `VIA` what a feeder and a hub add for small ports.
- `LN.plan` is the forecast of a line in steady state (cargo, load per leg, money a week); the ships are really sailed by `LN.arrive` and
  `LN.next`, and both must agree. A change to one belongs in the other. Plans are cached: call `LN.dirty(G)` after changing a line.
- Money of a line is booked under `box` (freight) and `hand` (handling, containers, empties), and per month in `L.hist`. What a main line pays a
  feeder line (`xrev`, `LN.thr`) moves between lines only, never through the ledger.
- Contracts (`G.ln.con`), offers (`G.ln.off`), clients `LN.CL` (fictional). Limits: one contract per client and region pair, a share of the flow
  between two ports, and the room on the line. Spot demand falls by what contracts take.
- Targets, earnings per ship and day against the 1-year charter rate in a normal market without contracts: well-planned lines 0.9 to 1.3, the
  best about 1.45, badly planned ones far less; good service and contracts add 0.2 to 0.4. Feeder lines about 0.8 to 1.2, plus what they add to
  the main line. A company that only charters in ships must be able to lose its money. No price level may be best everywhere.

## Rules for content

- All companies, ships, charterers, funds, banks, yards and stock indices are fictional. No IMO numbers, no real
  company names, nothing that imitates a real organisation. Call freight indices "spot index". Historical event texts
  may mention public facts.
- To rename something saves contain, add `[old, new]` to `SG.RENAMED` in `data.js`; `SG.reviveSave` applies it on all
  three load paths.
- Old saves must keep loading: create new state when first needed (as `SM.init` creates `G.sm`), never assume it.
- Realistic, and not exploitable: no risk-free profits from hindsight, timing or borrowing. The stock market has
  realistic volatility, no predictable day-to-day moves, a 25% of NAV cap on share funds and buybacks 2% above market.
- Limits that keep deals realistic: `E.hedgeRoom` (hedges only against what the company owns, burns or owes), `E.coaLoad`
  (cargo contracts its ships can carry), `E.canPay` (a purchase it cannot pay is cancelled and the deposit lost),
  `E.bbRoom` (buybacks), and the caps on bonds and preferred equity. A new way to raise money or bet needs one too.
- New screens must work at phone width (375 px).

## Testing

- Node scripts in `tools/` (see `tools/README.md`). After most changes: `speed`, `finance-scorecard`, `cash-audit`,
  `load-saves`.
- In the browser, use a tab of your own, not one the user is playing in, and turn off saving first so the user's saved
  game is not overwritten: `SG.U.autosave = () => {}; SG.U.store.set = () => true;`. The browser pane cannot run the
  game from a `file://` address; use the `bluewater` preview.
- Port 8765 belongs to another of the user's apps: leave it alone.

## Artifact

The game is also an artifact on claude.ai: slug `5c57d2a9-a035-4629-9e49-f117e4e6c828`, title "Bluewater shipping
sim". After a change to the game, update it with `publish_files` in patch mode, listing the changed files at their
served paths (`index.html`, `css/game.css`, `js/...`). Call `list_files` first in a new session.

## Working with the user

- Reply in the language of the user's latest message (English or German).
- Commit only when asked. Subject in plain English ("Add ... to Bluewater", "Fix ... in Bluewater"), a body that
  explains what changed and why.
