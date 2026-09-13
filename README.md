# GasFlows — LNG Trade Flow & Freight Dashboard

An analyst-facing dashboard for the global seaborne LNG market, built entirely on free public
data sources: monthly trade flows, daily EU terminal storage, liquefaction capacity and the
upcoming project pipeline, a fundamentals-derived LNG carrier freight tightness index, live
quotes and comparison metrics for publicly listed LNG shipping companies, a curated list of
recently reported LNGC time charter fixtures, and current average newbuild/secondhand asset
values by vessel size class. Storage, export, and import country rows are clickable — each
opens a timeline chart of that country's history for the metric shown, with a filter to
shorten or extend the displayed time range. Vessel value bars are clickable too — each opens
the individual vessels/assessments behind that segment's average.

A second page, **Trade Flow Map** (top nav), shows dominant LNG trade routes as arrows on a
world map, live LNG carrier positions and laden/ballast/idle status from free AIS data, and
observed route travel times — see
[Trade Flow Map & AIS tracking](#trade-flow-map--ais-tracking) below for what's real-time here
and what structurally can't be for free.

A third page, **Ports** (top nav), lists every tracked LNG terminal (export/liquefaction and
import/regasification) with country, capacity and a live "vessels in port now" count, filterable
by type and country and sortable on any column — modeled on the ports overview pages that
tanker-tracking sites like tankermap.com publish, rebuilt here from our own AIS-derived arrival/
departure log rather than a live proximity check. A heatmap above the table plots exactly the
filtered rows currently shown in it — same numbers, same filters, one source of truth instead of
a separately-computed map. Click a terminal row to see which vessels are there and since when.

A fourth page, **News** (top nav), aggregates LNG shipping news from free public RSS feeds of
maritime and energy trade publications — see [LNG News Feed](#lng-news-feed) below for the
curated source list and how articles are filtered to the LNG sector.

A fifth page, **Fleet** (top nav), lists all ~800 vessels in the IGU World LNG Report 2026 fleet
reference — name, IMO, capacity, vessel type, propulsion, delivery year/age — filterable by type
and propulsion, searchable by name or IMO, and sortable on any column. Every vessel is enriched
with whatever we can attribute to it by IMO: live AIS position/laden-ballast-idle state when
currently visible, and its most recent recorded arrival/departure at a tracked terminal
otherwise. Click a vessel to expand full detail. See
[LNG Fleet](#lng-fleet) below for why charter fixtures and vessel values aren't joined in here
too.

A sixth page, **Fundamentals** (top nav), holds the LNGC freight tightness index and the LNG
supply-demand equilibrium model - two separate fundamentals models (shipping tightness vs. the
LNG molecule market itself), both improved after reviewing FTI Consulting's ACCC-commissioned
"LNG Freight Rate Estimates" report (June 2024) - see
[Freight index & LNG supply-demand equilibrium model](#freight-index--lng-supply-demand-equilibrium-model)
below for what changed and why. Neither is a market rate/price forecast.

## What's real-time vs. periodic

No free source gives live AIS ship tracking or a live freight rate index (those are
subscription-only: Kpler, Vortexa, Spire, Baltic Exchange). This dashboard is upfront about
each panel's actual cadence:

| Panel | Source | Cadence |
|---|---|---|
| EU LNG terminal storage | [GIE ALSI](https://alsi.gie.eu/) | Daily |
| Top exporters / importers | [JODI-Gas](https://www.jodidata.org/gas/) | Monthly (~1 month lag) |
| Liquefaction capacity by country | IGU World LNG Report 2026 | Annual snapshot |
| Upcoming project pipeline | IGU World LNG Report 2026 | Annual snapshot |
| Freight tightness index | Computed from the above | Monthly, model-derived |
| Listed company quotes & metrics | Yahoo Finance (free, unofficial) | ~15-20min delayed, refreshed every 30min |
| Henry Hub gas price | [EIA API](https://www.eia.gov/opendata/) (RNGWHHD) | Daily |
| Europe / Japan LNG gas price benchmarks | [World Bank Pink Sheet](https://www.worldbank.org/en/research/commodity-markets) | Monthly |
| LNGC time charter fixtures | Curated from trade press / earnings | Point-in-time sample, irregularly updated |
| LNGC newbuild / secondhand values | Curated from trade press / earnings | Point-in-time sample, irregularly updated |
| Dominant trade route arrows | 2 cited to IGU voyage counts; rest estimated | Annual snapshot |
| LNG carrier positions / laden-ballast-idle | [AISstream.io](https://aisstream.io) (free) | Live, but coastal-only (see below) |
| Route travel times | Derived from matched AIS arrival/departure events | Builds up over weeks, not instant |
| Ports page table + congestion heatmap | Derived from the AIS feed above (arrival/departure log) | Live while the backend runs; a lower bound, not a census |
| LNG shipping news | RSS feeds of trade publications (see below) | Polled every 20 minutes |
| Fleet page (list + per-vessel detail) | IGU fleet reference (annual) + the AIS feed above (live/derived parts) | Reference list is a snapshot; position/activity match the cadences above |
| Fleet page newbuild orderbook | IGU World LNG Report 2026, Section 6.4 (annual) | Annual snapshot; auto-seeds on every backend startup, no live orderbook API exists |
| LNG supply-demand equilibrium (molecule market) | JODI imports + IGU terminal/project data | Monthly (with JODI), recomputed alongside the freight index |

The freight index is **not** a market rate forecast — it's a transparent fundamentals model
(ton-mile export demand vs. the active LNGC fleet + orderbook). See the `methodology` field
in `/api/freight/index` for the exact definition.

**Auto-refresh**: the backend ingests/recomputes on the schedules above regardless of whether
anyone has the site open, but until now the frontend only ever fetched once per page load - a
browser tab left open never saw any of that without a manual reload. `frontend/src/useApi.js`
(the one hook every panel uses) now re-fetches every panel's data automatically once an hour, so
an open tab stays current on its own. A failed background refresh doesn't blank out a working
panel - it keeps showing the last good data with a small "failed to load" note alongside it,
rather than clearing everything on a transient network blip.

Backend-side, every scheduled job already runs at least hourly except three daily cron jobs -
GIE ALSI, JODI (+ the freight/equilibrium recompute that rides on it), and the EIA/World Bank gas
benchmarks - and those are daily on purpose: ALSI and EIA's own source data is daily at best,
JODI is monthly, and World Bank is monthly, so polling any of them hourly would hit their servers
more often for no new data. The curated reference tables (terminals, projects, companies, charter
fixtures, vessel values, the LNG fleet list, dominant routes) only seed once at startup by
design - they're point-in-time/annual snapshots meant to be refreshed by editing the seed files
(see [Refreshing the curated data](#refreshing-the-curated-data)), not tracked live.

The charter fixtures panel is **not** a live feed and **not** a comprehensive fixture list —
Baltic Exchange, Clarksons SIN, Fearnleys, and Poten fixture reports are all subscription-only.
It originally showed an average rate per vessel class/term, but too few fixtures are ever
publicly reported for that average to be statistically meaningful, so it now lists individual,
named fixtures instead (charterer, owner/vessel, rate, duration, route) and lets the reader
judge comparability themselves (see `backend/app/sources/charter_fixtures_seed.py` for each
fixture's source).

## Project layout

```
backend/    FastAPI + SQLite. ETL jobs (APScheduler) pull each source and normalize it into
            a common schema; REST endpoints under /api/* serve the frontend. A separate
            long-lived asyncio task (not an APScheduler job - see app/sources/ais.py)
            maintains the AIS websocket connection.
frontend/   Vite + React + Tailwind + Recharts + Leaflet dashboard, seven routed pages
            (react-router-dom): "/" the main dashboard, "/map" the trade flow map, "/ports" the
            ports & terminals overview, "/market" gas price benchmarks and listed-company stock
            data, "/fundamentals" the freight tightness index and LNG supply-demand equilibrium
            model, "/news" the LNG shipping news feed, "/fleet" the full vessel list.
```

## Running it

### Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # or `source .venv/bin/activate` on macOS/Linux
pip install -r requirements.txt
copy .env.example .env        # then fill in API keys below
uvicorn app.main:app --reload --port 8000
```

Free API keys (both take a couple of minutes to register):

- `GIE_API_KEY` — register at [alsi.gie.eu/account](https://alsi.gie.eu/account). Without it,
  the EU storage panel stays empty (everything else still works).
- `AIS_API_KEY` — register at [aisstream.io/authenticate](https://aisstream.io/authenticate)
  (GitHub or email login, no payment info, no paid tier exists). Without it, the trade flow
  map page still shows the curated route arrows but no live vessels/travel times, and the
  Ports page's "vessels in port" counts and heatmap stay empty.
- `EIA_API_KEY` — register at [eia.gov/opendata/register.php](https://www.eia.gov/opendata/register.php).
  Powers the Henry Hub gas price panel; falls back to EIA's shared `DEMO_KEY` (tighter rate limit)
  if unset, so the panel still works without registering.
- `COMTRADE_API_KEY` — reserved for future bilateral-flow detail; not required by the current
  endpoints.

No key is needed for the Europe/Japan LNG gas price benchmarks — the World Bank Pink Sheet is
public with no registration.

No key is needed for the company stock/financials panel — it talks to Yahoo Finance directly
(see `backend/app/sources/stocks.py` for why it bypasses the `yfinance` package).

No key is needed for the news feed either — it's plain public RSS (see
[LNG News Feed](#lng-news-feed) for the source list).

On first startup the backend also downloads and ingests JODI's full trade-flow dataset and
seeds the curated terminal/project/company/charter-rate tables — this can take ~20-30 seconds.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Visit http://localhost:5173. It talks to the backend at `http://127.0.0.1:8000` by default
(see `frontend/.env.development`, `VITE_API_BASE`).

### Embedding on a website

Build a static bundle and host it, then embed via iframe:

```bash
cd frontend
npm run build      # outputs frontend/dist
```

```html
<iframe src="https://your-dashboard-host.example/" style="width:100%;height:900px;border:0"></iframe>
```

Before deploying, point `VITE_API_BASE` (a production `.env.production`) at wherever the
FastAPI backend is actually hosted, and tighten `allow_origins` in `backend/app/main.py`
from `"*"` to your embedding domain.

## Deployment (free hosting)

`render.yaml` deploys both halves on [Render](https://render.com)'s free tier: `gasflows-backend`
(the FastAPI app, unchanged - APScheduler keeps running its existing schedules exactly as they do
locally) and `gasflows-frontend` (the static Vite build, pointed at the backend via `VITE_API_BASE`).

1. Push this repo to GitHub.
2. In the Render dashboard: **New → Blueprint**, pick the repo. Render reads `render.yaml`
   automatically and creates both services.
3. Render will prompt for the three secret env vars (`GIE_API_KEY`, `EIA_API_KEY`,
   `AIS_API_KEY`) since they're marked `sync: false` in the blueprint rather than committed —
   same free keys as [above](#backend).
4. Check the backend service's actual URL in the Render dashboard. If `gasflows-backend` was
   already taken by someone else, Render will have suffixed it — update the hardcoded URL in
   both `render.yaml`'s `VITE_API_BASE` and `.github/workflows/keepalive.yml` to match, then
   redeploy.

**Keeping the automatic data updates alive**: Render's free web services sleep after ~15 minutes
with no inbound requests, which would otherwise stop every APScheduler job along with it.
`.github/workflows/keepalive.yml` is a free GitHub Actions cron (every 10 minutes, no billing,
no separate account needed beyond GitHub itself) that just pings `/api/health` — that's enough
to keep the backend continuously awake, so every job keeps running on exactly the cadence
documented in [What's real-time vs. periodic](#whats-real-time-vs-periodic) above. Nothing about
the ingest/scheduling code itself changes for this to work.

**The one real tradeoff**: Render's free tier has no persistent disk, so the SQLite file
(`gasflows.db`) resets on every redeploy — anything the backend had built up over time (the
freight index's accumulated history, the UPI tracker's backfilled series, the AIS-derived
port-visit log) starts over from scratch on the next deploy, rather than growing forever. Since
almost everything here is re-ingested or recomputed from its original free source on startup
anyway, this is a cosmetic reset rather than a functional break — the one exception is the
port-visit log, which only builds real history by watching AIS live, so a redeploy sets the
Ports/Fleet "last activity" data back to empty until it accumulates again. If that matters more
than "free and simple," swap in a persistent SQLite host (e.g. [Turso](https://turso.tech), a
free-tier libSQL service) or a host with a real free persistent volume instead.

## Refreshing the curated data

`backend/app/sources/terminals_seed.py`, `projects_seed.py`, `lng_fleet_seed.py`, and
`orderbook_seed.py` are all hand-curated from IGU's *World LNG Report* (published annually, free
PDF). When next year's edition comes out, update each against the new report's corresponding
section (Appendix 1 for operating plants, Appendix 2 for sanctioned/under construction, Appendix
3 for the active fleet, Section 6.4 for the orderbook) — every seed job re-runs and upserts
automatically on backend startup, so there's nothing else to wire up once the source data is
updated. (`orderbook_seed.py`'s numbers also feed directly into the freight tightness index's
forward fleet-supply projection — see [LNG Fleet](#lng-fleet) — so a stale orderbook silently
makes that projection stale too; don't forget it in the same pass as the others.)

`companies_seed.py` needs periodic review too — this space consolidates often (GasLog, Hoegh
LNG, Teekay LNG went private 2021-22; Cool Company as recently as January 2026). Check each
ticker is still independently listed before trusting the list blindly.

`charter_fixtures_seed.py` and `vessel_values_seed.py` are point-in-time samples, not something
to "refresh" on a schedule — add newly reported fixtures/transactions as you find them, keeping
the old ones (each row is dated, so a growing set of dated points is more honest than
overwriting history). Vessel values intentionally excludes some ship sizes: Q-Flex (~210-216k
cbm) and Q-Max (~263-266k cbm) have no secondhand market and no distinct current newbuild
pricing — confirmed via research, not a search gap, since all such vessels remain Nakilat/
QatarEnergy-controlled and the newbuild program has moved on to the 271k cbm QC-Max standard.
Mid-scale (~40-100k cbm) is a genuine gap in public reporting — no price of any kind has
surfaced for it anywhere.

## Trade Flow Map & AIS tracking

The map page (`/map`) has three panels, each with a genuinely different relationship to
"real-time" (the port congestion heatmap that used to live here has moved to the Ports page,
described below):

- **Trade flow arrows** — curated, not live. Two routes (Australia→Japan, US→Netherlands) cite
  IGU's actual 2025 most-frequent-voyage counts; the rest are estimated from known export
  capacity and publicly-known buyer relationships, clearly marked as such in each route's note
  (see `backend/app/sources/dominant_routes_seed.py`). Real bilateral trade-flow data (UN
  Comtrade) isn't integrated yet.
- **Vessel positions / laden-ballast-idle** — genuinely live, via a persistent websocket
  connection to AISstream.io (see `backend/app/sources/ais.py`), but with a structural
  limitation that no free source escapes: AISstream aggregates *terrestrial* AIS receivers
  (~40nm/75km range from shore). A vessel mid-Pacific or mid-Atlantic is invisible to it -
  global real-time satellite AIS coverage (Spire, exactEarth, ORBCOMM) is paid-only, full stop.
  What you see here is a partial, coastal-biased sample: vessels near a port, strait, or
  coastline. AIS also has no ship-type code specific to "LNG carrier" (tanker hazard categories
  don't distinguish LNG from oil/chemical tankers), so contacts are matched by name against
  `backend/app/data/lng_fleet.json` (~800 vessels, parsed from IGU's fleet appendix) - a
  same-name coincidence with an unrelated vessel is a real, observed failure mode; when AIS
  does broadcast an IMO number (often it doesn't), a mismatch against the fleet list's IMO gets
  the match rejected. Laden/ballast is a best-effort heuristic off a single draught threshold,
  not authoritative - AIS's draught field is meant to be updated by the crew per voyage but
  often isn't.
- **Route travel times** — computed from real matched AIS departure/arrival events for the
  same vessel (not a distance/speed model), but this needs the ingestion pipeline to have
  actually seen a vessel leave one tracked terminal and later arrive at another - for a
  multi-week LNG voyage, expect this panel to stay empty for a while after first deploying,
  then fill in gradually. That's expected, not a bug.

The **Ports page** (`/ports`) is the strongest AIS use case here, precisely because terminals
are coastal and well within free AIS range, unlike open-ocean transit - its table and heatmap
both read from one number per terminal: `app/analytics/port_activity.py`'s
`vessels_currently_in_port`, where "in port" means a vessel's own latest recorded AIS event is
an arrival at that terminal with no departure yet (an event-based definition, not a live
anchor/moor proximity check - an earlier separate `/congestion` endpoint did that; it's been
retired in favor of this single shared figure so the map can never disagree with the table).
Terminal-proximity matching for these events uses `PROXIMITY_THRESHOLD_KM` (50km - see the same
file), widened from an initial 30km after live data showed real anchored vessels sitting 35-48km
from their obvious nearest terminal (designated waiting anchorages are often well offshore); the
terminal list itself was also expanded (97 terminals now, up from 71) after several tracked
vessels turned up nowhere near any of them. Both are still non-exhaustive - there are ~170+ LNG
import terminals globally and this covers a curated subset of the major ones. The count only
updates while the backend's 10-minute port-visit job is running, so it goes stale (not wrong,
just frozen) if the backend has been stopped - and like everything else here, it only sees
vessels within free AIS's coastal coverage, so it's a lower bound on real port traffic, not a
census.

## Comparison against TankerMap (tankermap.com)

Investigated tankermap.com/data (a tanker/LNG-tracking competitor's public data catalog) to
cross-check our numbers and look for better free sources. Findings:

- **Fleet size cross-check**: TankerMap's LNG tanker hub reports 879 vessels in their database
  segment vs. our 799 (IGU 2026 fleet). Reasonably close (91%) — TankerMap's figure likely
  includes small-scale/regional LNG carriers and gas tankers below IGU's inclusion threshold.
  This is a useful independent sanity check that our fleet reference isn't badly wrong.
- **Why our live AIS vessel count is so much lower**: TankerMap reports 533 of 879 LNG vessels
  "currently moving" (~61%) vs. our ~34 of 799 simultaneously visible (~4%). That gap is too
  large to be explained by fleet-list quality — it strongly implies TankerMap blends in
  satellite AIS (paid; Spire/exactEarth/ORBCOMM-class coverage), on top of terrestrial feeds.
  That's consistent with, not contradictory to, our documented coverage limitation: free
  terrestrial-only AIS (this project's approach) is structurally capped well below what a
  satellite-augmented paid feed can show, and TankerMap doesn't disclose or offer that blend for
  free.
- **TankerMap doesn't name its actual free data sources** — its `/data` catalog describes
  sources only as generic categories ("AIS provider categories", "public maritime reference
  categories") and explicitly states it "does not expose ... internal ingestion details". Its
  market data (Brent, WTI, TTF, JKM, Henry Hub, etc.) comes from a named paid vendor ("KuzTerm
  daily bars"), not a free feed. So no specific new free AIS or market source was found to adopt
  directly from them.
- **Their own displayed data looked thin/stale in places despite "real-time" claims** — e.g.
  their Strait of Hormuz page listed vessels last seen 11, 22, 54 and 71 days ago as being "in
  zone", and some of their market benchmark levels (e.g. Brent above $100/bbl alongside a JKM
  figure implying roughly an 8x premium to Henry Hub) look internally inconsistent. Take this as
  a reminder that a polished UI doesn't guarantee better underlying data, not as something to
  emulate.
- **What we added as a result**: not a copy of anything TankerMap uses, but a genuinely free
  market-context panel inspired by seeing their Brent/TTF/JKM/Henry Hub layout — EIA's real
  Henry Hub daily spot price (a previously-provisioned but unused API key slot) and World Bank
  Pink Sheet monthly Europe/Japan LNG import-price benchmarks, which independently cross-validate
  against each other (World Bank's Henry Hub column and EIA's daily series agree to within a few
  cents) and show economically sensible regional spreads — see the Gas Price Benchmarks panel.

## LNG News Feed

The `/news` page aggregates recent LNG shipping/energy news from a curated list of free public
RSS feeds — no paid news API (NewsAPI-style aggregators gate meaningful volume behind a paid
tier). Two kinds of source, both handled in `backend/app/sources/news.py`:

- **Dedicated LNG feeds** — a few publications already publish an LNG-only RSS feed, so their
  articles are trusted as published, no keyword filtering needed: [LNG Prime](https://lngprime.com/)
  (LNG-only site), and the LNG-scoped tag/category feeds of [gCaptain](https://gcaptain.com/),
  [Hellenic Shipping News](https://www.hellenicshippingnews.com/) and
  [Offshore Energy](https://www.offshore-energy.biz/).
- **General shipping/energy feeds** — [gCaptain](https://gcaptain.com/), [Splash247](https://splash247.com/),
  [Hellenic Shipping News](https://www.hellenicshippingnews.com/), [Offshore Energy](https://www.offshore-energy.biz/),
  [Seatrade Maritime](https://www.seatrade-maritime.com/), [MarineLink](https://www.marinelink.com/),
  [Natural Gas Intelligence](https://www.naturalgasintel.com/), [TradeWinds](https://www.tradewindsnews.com/)
  and [Lloyd's List](https://www.lloydslist.com/) cover all cargo types or all of gas (not just
  LNG shipping), so every entry is checked against `LNG_KEYWORDS` (a word-boundary regex for
  "LNG", "liquefied natural gas", "liquefaction", "regasification", "FSRU", "Q-Flex", "Q-Max",
  "methane carrier") and only kept on a title/summary match. This is what "filter for LNG-sector
  articles" means in practice — these sites publish mostly non-LNG shipping/energy content, so
  most of what they publish is correctly excluded. In practice TradeWinds and Lloyd's List (both
  subscription trade papers, but their RSS still carries a free headline + teaser) turn out to be
  the single richest LNG-relevant sources here — TradeWinds runs a dedicated "Gas" desk, so a
  large share of its general feed is already LNG shipping content once filtered.
- Both TradeWinds (`services.tradewindsnews.com/api/feed/rss`) and Lloyd's List
  (`feeds.feedblitz.com/lloyds-list`, a FeedBlitz-hosted mirror reachable without the
  subscriber login their own `/rss-feeds` page requires) were checked directly — HTTP 200,
  real current headlines — before being added; no LNG-only variant of either could be found
  despite trying, so both are filtered like any other general feed. Lloyd's List's feed appends
  a "Related Stories" block of unrelated headlines and social-share links to every description,
  which was a real, observed source of false-positive keyword matches (one article's only "LNG"
  hit turned out to be inside an unrelated stock photo's filename) until keyword matching and the
  displayed summary were both switched to run on HTML-stripped, block-stripped text only.

Feeds are polled every 20 minutes; articles are deduplicated by URL (the same story often
appears in both a publication's general feed and its own LNG tag feed) and pruned after 60 days,
since a news tab only needs recent items. Riviera Maritime Media and The Maritime Executive don't
publish a free/working RSS feed as of this writing — checked directly, not assumed — so they
aren't included; add them if that changes.

## Freight index & LNG supply-demand equilibrium model

Investigated FTI Consulting's "LNG Freight Rate Estimates - Results" (ACCC, June 2024,
[PDF](https://www.accc.gov.au/system/files/fti-consulting-lng-report-june-2024.pdf)) - a real
supply/demand equilibrium model FTI built for the Australian energy regulator to forecast LNG
freight rates. Read the full report (all 27 pages, not just the summary) to extract the actual
methodology: FTI estimates annual LNG shipping demand (tonne-miles, via a route-dispatch
optimisation over projected liquefaction/regasification capacity) and shipping supply (a
per-vessel merit order of the fleet + orderbook, with modelled investment and three exit
mechanisms - age, economic, and regulatory), then finds the equilibrium price where they
intersect, explicitly framed as alternating "tight" (reserve margin below a historical threshold,
scarcity pricing) and "loose" (reserve margin above it, price set by marginal cost) periods. They
also found shipping prices correlate with both that reserve margin and prevailing LNG prices.

Their model needs licensed data we don't have (ICIS/HRP per-vessel costs, route distances,
fixture data) - replicating it fully is out of scope for a free-data build. Two of its concepts
were directly adoptable with data already in this project, though:

- **Age-based fleet exits** (`backend/app/analytics/freight_model.py`). FTI models vessel
  retirements at an assumed 35-year average lifespan (revised from 37, "upon discussions with
  market players and shipbrokers"). Fleet supply for ANY year (including 2026+) is a real
  per-vessel count: today's fleet reference (LngVessel), aged forward and retiring vessels that
  cross 35 years old by that year, plus the newbuild orderbook's cumulative deliveries on top
  (`fleet_size_for_year()`) - not a single hardcoded aggregate figure, and retirements are netted
  against new deliveries for every projected year, not just years within the fleet snapshot's own
  2025 coverage. See [LNG Fleet](#lng-fleet) for a real bug this caught (an earlier version added
  gross orderbook deliveries with zero retirements modelled, overstating future supply).
- **Forward-looking projection** (`project_forward_series()`, exposed as `projected` points on
  `/api/freight/index` and a `forward_signal` on `/api/freight/latest`, shown as a dashed
  continuation of the chart). Rather than a generic trend extrapolation, this uses the known,
  committed liquefaction project pipeline (`Project` - every row has already reached FID) to
  compute exactly how much NEW ton-mile shipping demand each project implies (its capacity x its
  country's representative distance, the same convention the historical index already uses), and
  pairs it with `fleet_size_for_year()`'s forward fleet supply. This was added specifically to
  check a user hypothesis - that upcoming liquefaction capacity implies more vessel demand than
  the orderbook delivers, tightening freight over the next few years - and the model does support
  it: reserve margin is projected to fall from the current (loose) ~40% to roughly zero/slightly
  negative by 2028-2029 as ~188 Mtpa of new capacity comes online (much of it long-haul US Gulf
  Coast supply, which needs disproportionately more ships per Mtpa than shorter-haul trades),
  before roughly plateauing as deliveries and retirements balance out. This is directionally
  consistent with FTI's own real model, which independently found 2026-2029 becoming "tight" for
  the same structural reason (new capacity commissioning outpacing shipping investment). Treat
  this as a direction-and-rough-scale signal, not a precise vessel count or rate forecast - it
  inherits every simplification of the historical index (one representative distance per
  exporter, no utilization/idle-time modelling) applied to speculative future volumes on top, and
  an early version of it had a real unit-conversion bug (comparing an annualised demand figure
  against a monthly baseline) that inflated the effect roughly 10x before being caught and fixed.
- **Reserve margin / tight-loose regime.** The freight index now reports `reserve_margin_pct`
  (how far the fleet-supply index exceeds the demand index) and a `regime` of "tight" or "loose",
  split at the window's own median - the same framing FTI uses, on our simpler indices. We do
  NOT fit FTI's 2-factor price regression (that needs years of matched freight-rate/LNG-price
  history we don't have) - instead, `/api/freight/latest` reports the ACTUAL computed Pearson
  correlation between our tightness index and real LNG price benchmarks (Japan LNG, Europe - see
  Gas Price Benchmarks), with its sample size, as an honest statistic rather than a fabricated
  regression weight. At the time of writing this correlation is modest and negative for both
  benchmarks (small sample, ~22 months) - reported as computed, not adjusted to match FTI's own
  (positive, shipping-market) finding, since our indices measure something different (LNG
  molecule shipping tightness, not price) over a much shorter, non-overlapping history.

**LNG Supply-Demand Equilibrium** (`backend/app/analytics/supply_demand_model.py`,
`/api/equilibrium/lng-balance`, shown on the Fundamentals page) is a genuinely separate model, per
FTI's equilibrium framing but applied to the LNG COMMODITY market instead of shipping:

- **Supply**: cumulative operating liquefaction capacity (Mtpa), reconstructed from each tracked
  terminal's start year (`Terminal.start_year`) - not a time series GIE/IGU publish directly, but
  a reasonable reconstruction since LNG terminals essentially never decommission.
- **Demand**: global JODI import volumes (Mt), annualised for comparison against Mtpa capacity.
- **utilization_pct** = demand run-rate / supply capacity; **reserve_margin_pct** = 100 -
  utilization_pct; tight/loose split at the series' own median, same convention as the freight
  index.
- **Forward outlook**: extends supply using the known committed project pipeline (`Project` -
  every row already has an FID per `projects_seed.py`, matching FTI's own "only FID'd or
  imminently-FID projects" approach) and extends demand using a simple trailing-CAGR
  extrapolation (not a bottom-up regional model like FTI/IGU's - genuinely out of scope without
  licensed regional data). This produces a directional signal only (tightening / loosening /
  broadly balanced) - **no specific future price is estimated anywhere in this panel.**
- Real computed correlation against Japan LNG, Europe, and Henry Hub price benchmarks, same
  honest-statistic approach as the freight index above (Henry Hub's is usually `null` - its free
  ingest window is only the trailing 30 days, rarely enough overlapping months with the balance
  series' longer history to compute a meaningful correlation).

**Known limitation**: JODI's import-side country coverage is incomplete (not every importing
country reports every month), so the model's demand figure - and therefore utilization_pct's
absolute level - is likely biased low versus true global utilization (this dashboard's own
computed figures run ~50-70%, well below the 85-90%+ that published industry sources report for
recent years). Treat the trend and tight/loose regime as the signal, not the exact percentage.

## LNG Fleet

The `/fleet` page (`backend/app/routers/fleet.py`) lists every vessel in the IGU fleet reference
(`LngVessel`, ~800 rows) with the reference data itself (capacity, vessel type, propulsion,
delivery year/age) plus whatever we can attach to it by IMO - the one join key we trust, for the
same reason `app/sources/ais.py` matches AIS contacts by IMO confirmation rather than name alone:

- **Live AIS position** - latitude/longitude, speed, navigational status, draught, inferred
  laden/ballast/idle state, AIS-reported destination - when the vessel is currently visible
  (see the AIS coverage caveats above; most of the fleet won't be, at any given moment).
- **Last known port activity** - the vessel's most recent recorded arrival/departure at a
  tracked terminal (`PortVisitEvent`, the same log the Ports page uses), for vessels not
  currently AIS-visible but seen at some point since the pipeline started.
- **Name-ambiguity flag** - a vessel whose name collides with another fleet vessel's (see the
  AIS name-collision caveat below) is marked with a warning icon, since any AIS contact under
  that name can only be confidently attributed once AIS itself broadcasts a matching IMO.

**Charter fixtures and vessel values are deliberately NOT joined into the fleet list**, even
though both tables carry a `vessel_name` field - those are free-text from press releases (single
names, "A / B" rename pairs, "X (renamed Y)", multi-vessel averages like "SK Summit / SK Supreme
/ SK Splendor / SK Stellar (4-vessel average)") and reliably resolving that text back to one
specific IMO would mean repeating the exact kind of fragile name-matching that caused the AIS
collision bug documented below. See the Charter Rates and Vessel Values panels on the main
dashboard for that data instead - shown at the segment/fixture level, not attached to a specific
hull.

**Newbuild orderbook** (`backend/app/sources/orderbook_seed.py`, `/api/fleet/orderbook`, shown as
a panel on the Fleet page): 301 vessels were under construction at end-2025 per IGU World LNG
Report 2026 Section 6.4, broken down by delivery year (2026-2031), propulsion, and shipbuilder,
plus a few notable individual orders (QatarEnergy's 24 QC-Max vessels, the Arctic LNG 2
icebreaker programme disrupted by sanctions, etc.) - all cross-checked against each other while
building this (the delivery-year breakdown sums to exactly 301; the shipbuilder breakdown also
sums to exactly 301 once Zvezda's 15 sanctioned Arctic LNG 2 icebreakers are counted as the
remainder; the propulsion breakdown sums to 278 of 301, since the report gives no figure for the
rest). This orderbook isn't just a static display - it's the same data the freight tightness
index uses to project fleet supply in upcoming years (see below), auto-seeded on every backend
startup alongside every other curated dataset (terminals, projects, etc. - idempotent upsert), so
editing `orderbook_seed.py` and restarting picks it up automatically, the same as any other
curated table; there's no live orderbook API to poll (no free source publishes one).

A real gap this surfaced and fixed: the freight tightness index previously added the orderbook's
gross per-year deliveries on top of a single static end-2025 fleet count, with **no retirements
modelled at all** during 2026-2031. IGU's own report notes vessels already being scrapped after
as little as 25 years, and our own fleet reference's oldest vessel (delivered 1977) is already 49
years old by 2026 - so that overstated future fleet supply. `fleet_size_for_year()` now ages
*today's* fleet forward using the same 35-year retirement assumption for every projected year,
*then* adds cumulative orderbook deliveries on top - retirements are netted against new
deliveries for every year, not just years within the fleet snapshot's own coverage. This lowered
the projected fleet size by 2031 from 1,105 (gross additions only) to 1,076 (net of retirements) -
a real, checkable difference, not a cosmetic one.

**No flag/registry field, and no flag-distribution chart** - checked directly (not assumed):
IGU's Appendix 3 fleet table (`backend/app/data/lng_fleet.json`'s source) has no Flag column at
all - confirmed by reading the actual source PDF's column headers (IMO, Name, Shipowner,
Shipbuilder, Capacity, Cargo Type, Vessel Type, Propulsion, Delivery Year only). The only flag
signal available for free is AIS: a vessel's MMSI encodes its flag state in its first 3 digits
(a public ITU MID allocation table), but we only have an MMSI for vessels actually observed via
AIS - 39 of 799 at the time this was checked (~5%), too small and geographically biased (by
which terminals happen to have coverage) to represent as "the fleet's" flag distribution.
Deferred rather than built on a misleading sample; revisit if AIS coverage grows substantially,
or if a legitimately fleet-wide free flag dataset turns up.

## Known data-quality caveats

- JODI is self-reported and voluntary; some countries' month-to-month figures are inconsistent
  (e.g. Qatar's reported exports look understated in some recent months). This is a source
  limitation, not a bug in the aggregation.
- Liquefaction/project figures are aggregated to plant level from per-train source data and
  will not sum to IGU's published global total to the last decimal (a few ambiguous/unnamed
  source rows were intentionally dropped rather than guessed at).
- The freight index's per-exporter haul distances are single representative figures, not a
  full origin-destination matrix — a deliberate simplification for a "simple fundamentals
  model," documented in `backend/app/analytics/freight_model.py`.
- ALSI's storage fullness % is derived (inventory / technical capacity), not a field GIE
  returns directly — its "dtmi" field is actually each terminal's technical (tank) capacity,
  confirmed against GIE's own website (the numbers match their "Technical Capacity / DTMI"
  column), not "days till minimum inventory" as the field name and some community write-ups
  suggest. An earlier send-out-capacity-utilization proxy was tried and dropped after it
  produced nonsensical results (>1900% for France) — see `backend/app/sources/alsi.py`.
- `backend/app/data/lng_fleet.json`'s original one-off PDF parse mis-extracted some vessel
  names — for owners whose brand word is also literally the first word of their ships' real
  names (BW, Celsius, Flex, Hoegh, Maran, MOL, Seapeak...), the parser sometimes cut the name
  down to just the bare brand, causing e.g. 19 different "BW" ships to collide on one name.
  Recovered 93 of these from the row's preserved `raw_identity` text (see
  `backend/app/sources/ais.py`'s `load_fleet_lookup` docstring); 109 vessels (mostly Maran Gas,
  GasLog, and Diamond Gas-owned ships) still share a name with a fleet-mate because the original
  parse never captured a usable ship name for those specific rows at all — not recoverable
  without re-parsing the source PDF. AIS matching handles this honestly rather than guessing:
  a same-named contact is only attributed to one specific vessel once AIS broadcasts a
  confirming IMO number; until then it's left unresolved (not silently assigned to whichever
  same-named vessel loaded last, which was the actual bug before this fix).
