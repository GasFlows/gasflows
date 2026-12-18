# Bluewater test scripts

Node scripts that run the game engine without a browser. Run them from the `shipping-sim` folder, for example
`node tools/cash-audit.js`. Each loads the engine through `load.js`, in the order `index.html` uses; a new engine
file must be added there too. None needs packages: Node 18 or later is enough.

**After most changes:** `speed`, `finance-scorecard`, `cash-audit` and `load-saves`. After work on one area, also run
that area's scripts below.

| Script | Checks | Time |
|---|---|---|
| `speed.js` | Milliseconds per game day and the size of a save (about 3 ms and 600 kB) | 5 s |
| `cash-audit.js` | Every day of six games, two of them 31 years: the change in cash equals what the ledger booked, and book equity equals profit plus money from and to shareholders | 1–2 min |
| `finance-scorecard.js` | The financial health scorecard over nine years in four segments: no bad values, equity identity holds | 25 s |
| `load-saves.js [folder]` | Old saves in `saves/early` and `saves/later` load and play on for about three years with sound prices | 20 s |
| `make-saves.js <folder>` | Writes fresh `save-sim.json` and `save-hist.json` to use as fixtures | 1 min |
| `private-equity.js` | Private equity deals: exit terms, buyouts, IPO exits, puts and drag-along | 45 s |
| `pe-early-ipo.js` | Listing early with a fund on board, then an early buyout | 10 s |
| `pe-old-saves.js` | Saves from before exit terms get them added | 1 s |
| `refits.js` | Life-extension refits: cost, extra life, value and running costs against an unrefitted ship | 10 s |
| `stock-market.js` | Index history against the data, simulated runs with investments, equity identity | 1 min |
| `stock-sim.js` | Returns, falls and volatility of the simulated stock market over many seeds | 4 min |
| `stock-exploits.js` | No easy money: volatility, autocorrelation, trading rules against buy-and-hold, borrowing to invest | 5 s |
| `stock-listing.js` | IPO price and first day, follow-on and buyback prices, the 25% cap on share funds, covering a cash shortfall | 2 s |
| `scenarios-run.js [seg year mode years seeds rate]` | World events in a full engine run: which fired, decisions raised, errors | varies |
| `future-scenarios.js` | Future scenarios respect their start years, dependencies and forced starts | 3 min |
| `waterways.js` | Every route the game uses fits each class through narrow waterways, laden and in ballast | 1 s |
| `rival-ships-waterways.js [year mode]` | Competitors' ships at sea fit the waterways on their routes | 2 s |
| `seasons.js [year mode years seeds]` | Seasonality in simulated markets and fair prices for short charters by month | varies |
| `rate-spread.js [year mode years seeds]` | Spread of simulated spot rates against the long-run rate, per segment | varies |
| `rivals.js [year mode years seeds]` | Competitors over time: fleets, orders, failures, new entrants | varies |
| `charters.js [year]` | Charter enquiries and the terms charterers offer | 1 s |
| `same-game.js <js folder>` | Plays fixed-seed games and prints a hash, to compare two versions of the code after a refactor | 1 min |
| `topo2land.js` | Builds `js/land.js` for the map from a TopoJSON land file | – |

Defaults for the optional arguments are at the top of each script. `mode` is `hist` (history to 2025, then
simulated) or `sim` (simulated from the start year).
