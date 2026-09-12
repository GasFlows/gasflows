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
| LNGC time charter fixtures | Curated from trade press / earnings | Point-in-time sample, irregularly updated |
| LNGC newbuild / secondhand values | Curated from trade press / earnings | Point-in-time sample, irregularly updated |

The freight index is **not** a market rate forecast — it's a transparent fundamentals model
(ton-mile export demand vs. the active LNGC fleet + orderbook). See the `methodology` field
in `/api/freight/index` for the exact definition.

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
            a common schema; REST endpoints under /api/* serve the frontend.
frontend/   Vite + React + Tailwind + Recharts dashboard, single page.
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
- `EIA_API_KEY` / `COMTRADE_API_KEY` — reserved for future US-specific and bilateral-flow
  detail; not required by the current endpoints.

No key is needed for the company stock/financials panel — it talks to Yahoo Finance directly
(see `backend/app/sources/stocks.py` for why it bypasses the `yfinance` package).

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

## Refreshing the curated data

`backend/app/sources/terminals_seed.py` and `projects_seed.py` are hand-curated from IGU's
*World LNG Report* (published annually, free PDF). When next year's edition comes out, update
those two files' data tuples against the new report's Appendix 1 (operating plants) and
Appendix 2 (sanctioned/under construction) — the seed job re-runs and upserts automatically
on backend startup.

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
