from datetime import date, datetime

from sqlalchemy import Date, DateTime, Float, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class StorageReading(Base):
    """Daily LNG terminal inventory / send-out, currently sourced from GIE ALSI (EU terminals)."""

    __tablename__ = "storage_readings"
    __table_args__ = (UniqueConstraint("terminal_code", "gas_day", name="uq_storage_terminal_day"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    terminal_code: Mapped[str] = mapped_column(String(32))  # ALSI facility code, or "<COUNTRY>_AGG"
    terminal_name: Mapped[str] = mapped_column(String(128))
    country: Mapped[str] = mapped_column(String(64), index=True)
    gas_day: Mapped[date] = mapped_column(Date, index=True)
    inventory_gwh: Mapped[float | None] = mapped_column(Float, nullable=True)
    technical_capacity_gwh: Mapped[float | None] = mapped_column(Float, nullable=True)  # ALSI's "dtmi" field
    fullness_pct: Mapped[float | None] = mapped_column(Float, nullable=True)  # inventory / technical_capacity
    send_out_gwh: Mapped[float | None] = mapped_column(Float, nullable=True)
    source: Mapped[str] = mapped_column(String(32), default="GIE_ALSI")
    fetched_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class TradeFlow(Base):
    """Country-level LNG import/export volumes, normalized across JODI / UN Comtrade / EIA."""

    __tablename__ = "trade_flows"
    __table_args__ = (
        UniqueConstraint("country", "partner_country", "direction", "period", "source", name="uq_trade_flow"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    country: Mapped[str] = mapped_column(String(64), index=True)
    # "WORLD" for country-aggregate flows (JODI); a specific country name for
    # bilateral flows (Comtrade). Never NULL: SQLite treats each NULL as
    # distinct for uniqueness purposes, which would break the upsert below.
    partner_country: Mapped[str] = mapped_column(String(64), default="WORLD")
    direction: Mapped[str] = mapped_column(String(8))  # "export" | "import"
    period: Mapped[date] = mapped_column(Date, index=True)  # first-of-month or first-of-year
    period_type: Mapped[str] = mapped_column(String(8))  # "monthly" | "annual"
    volume_bcm: Mapped[float | None] = mapped_column(Float, nullable=True)
    volume_mt: Mapped[float | None] = mapped_column(Float, nullable=True)
    source: Mapped[str] = mapped_column(String(32))
    fetched_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Terminal(Base):
    """Curated liquefaction/regasification terminal reference data (GIIGNL / IGU)."""

    __tablename__ = "terminals"
    __table_args__ = (UniqueConstraint("name", "country", name="uq_terminal_name_country"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(128))
    country: Mapped[str] = mapped_column(String(64), index=True)
    facility_type: Mapped[str] = mapped_column(String(16))  # "liquefaction" | "regasification"
    capacity_mtpa: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(24), default="operating")
    start_year: Mapped[int | None] = mapped_column(nullable=True)
    operator: Mapped[str | None] = mapped_column(String(128), nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    source: Mapped[str] = mapped_column(String(32), default="GIIGNL")
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PortActivityDaily(Base):
    """Daily port traffic/throughput from the IMF PortWatch "Daily Port
    Activity Data" feed (free, no key - see app/sources/portwatch.py),
    matched to one of our curated LNG Terminal rows by a hand-verified
    portid mapping.

    PortWatch tracks general commercial shipping, not LNG specifically -
    "tanker" is its closest category, and lumps together oil, product,
    chemical AND LNG carriers (the same AIS ship-type limitation this
    project's own app/sources/ais.py documents - there is no ship-type
    code that means "LNG carrier" alone). So portcalls_tanker/import_tanker/
    export_tanker here are a real but imperfect proxy for LNG-specific
    activity at that port, not an LNG-only figure - surfaced with that
    caveat everywhere it's shown, not presented as if it were LNG-only.

    Also note this is one row per PortWatch portid, and several of our
    Terminal rows share a portid (e.g. three separate Gladstone-based
    Australian LNG projects all match "Gladstone") - a deliberate
    consequence of matching by real physical port rather than by
    plant, documented in TERMINAL_TO_PORTWATCH in portwatch.py."""

    __tablename__ = "port_activity_daily"
    __table_args__ = (UniqueConstraint("portid", "activity_date", name="uq_portwatch_port_date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    portid: Mapped[str] = mapped_column(String(32), index=True)
    portname: Mapped[str] = mapped_column(String(128))
    port_country: Mapped[str] = mapped_column(String(64))
    activity_date: Mapped[date] = mapped_column(Date, index=True)
    portcalls_tanker: Mapped[int | None] = mapped_column(nullable=True)
    portcalls_total: Mapped[int | None] = mapped_column(nullable=True)
    import_tanker_tons: Mapped[float | None] = mapped_column(Float, nullable=True)
    export_tanker_tons: Mapped[float | None] = mapped_column(Float, nullable=True)
    import_total_tons: Mapped[float | None] = mapped_column(Float, nullable=True)
    export_total_tons: Mapped[float | None] = mapped_column(Float, nullable=True)
    source: Mapped[str] = mapped_column(String(32), default="IMF PortWatch")
    fetched_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Project(Base):
    """Curated upcoming liquefaction project pipeline (IGU World LNG Report)."""

    __tablename__ = "projects"
    __table_args__ = (UniqueConstraint("name", "country", name="uq_project_name_country"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(128))
    country: Mapped[str] = mapped_column(String(64), index=True)
    capacity_mtpa: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(24))  # "proposed" | "fid" | "construction" | "commissioning"
    expected_start_year: Mapped[int | None] = mapped_column(nullable=True)
    operator: Mapped[str | None] = mapped_column(String(128), nullable=True)
    source: Mapped[str] = mapped_column(String(32), default="IGU")
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Company(Base):
    """Curated reference list of publicly listed LNG shipping companies."""

    __tablename__ = "companies"

    ticker: Mapped[str] = mapped_column(String(24), primary_key=True)  # Yahoo Finance format, e.g. "FLNG.OL"
    name: Mapped[str] = mapped_column(String(128))
    exchange: Mapped[str] = mapped_column(String(64))
    currency: Mapped[str] = mapped_column(String(8))
    segment: Mapped[str] = mapped_column(String(32))  # "pure-play LNG carrier" | "diversified shipping"
    notes: Mapped[str | None] = mapped_column(String(256), nullable=True)
    # This company's weight (%) in UP Indices' "UP World LNG Shipping Index"
    # (ticker UPI) as of its most recent published quarterly rebalance - see
    # app/analytics/upi_index.py. Null for the small number of names we track
    # that aren't UPI constituents.
    upi_weight_pct: Mapped[float | None] = mapped_column(Float, nullable=True)


class StockQuote(Base):
    """Latest live/delayed quote per company (Yahoo Finance, unofficial free API)."""

    __tablename__ = "stock_quotes"

    ticker: Mapped[str] = mapped_column(String(24), primary_key=True)
    price: Mapped[float | None] = mapped_column(Float, nullable=True)
    currency: Mapped[str | None] = mapped_column(String(8), nullable=True)
    market_cap: Mapped[float | None] = mapped_column(Float, nullable=True)
    market_cap_usd: Mapped[float | None] = mapped_column(Float, nullable=True)  # FX-converted, for fair cross-company ranking
    day_change_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    fifty_two_week_high: Mapped[float | None] = mapped_column(Float, nullable=True)
    fifty_two_week_low: Mapped[float | None] = mapped_column(Float, nullable=True)
    as_of: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    source: Mapped[str] = mapped_column(String(32), default="Yahoo Finance")


class CompanyFinancials(Base):
    """Latest key comparison metrics per company, derived from Yahoo Finance's
    aggregation of reported annual/quarterly figures (not the raw filings).

    The extra credit/liquidity/growth fields (current_ratio through beta)
    come from the same `financialData`/`defaultKeyStatistics`/`summaryDetail`
    modules already being fetched in app/sources/stocks.py for the fields
    above - no extra API calls, just parsing more of what Yahoo already
    returns, so a credit-focused analysis (leverage, coverage, liquidity)
    doesn't have to rely on the equity-focused ratios alone."""

    __tablename__ = "company_financials"

    ticker: Mapped[str] = mapped_column(String(24), primary_key=True)
    pe_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)
    price_to_book: Mapped[float | None] = mapped_column(Float, nullable=True)
    dividend_yield_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    ev_to_ebitda: Mapped[float | None] = mapped_column(Float, nullable=True)
    return_on_equity_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    debt_to_equity: Mapped[float | None] = mapped_column(Float, nullable=True)
    revenue_ttm: Mapped[float | None] = mapped_column(Float, nullable=True)
    ebitda_ttm: Mapped[float | None] = mapped_column(Float, nullable=True)
    net_income_ttm: Mapped[float | None] = mapped_column(Float, nullable=True)
    eps_ttm: Mapped[float | None] = mapped_column(Float, nullable=True)
    most_recent_quarter: Mapped[date | None] = mapped_column(Date, nullable=True)
    # --- Credit/liquidity (for credit-side analysis) ---
    current_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)
    quick_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_debt: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_cash: Mapped[float | None] = mapped_column(Float, nullable=True)
    free_cashflow: Mapped[float | None] = mapped_column(Float, nullable=True)
    operating_cashflow: Mapped[float | None] = mapped_column(Float, nullable=True)
    # --- Profitability margins ---
    profit_margin_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    operating_margin_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    ebitda_margin_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    return_on_assets_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    # --- Growth ---
    revenue_growth_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    earnings_growth_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    # --- Extra valuation/size/risk ---
    peg_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)
    forward_pe: Mapped[float | None] = mapped_column(Float, nullable=True)
    enterprise_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    book_value_per_share: Mapped[float | None] = mapped_column(Float, nullable=True)
    payout_ratio_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    beta: Mapped[float | None] = mapped_column(Float, nullable=True)
    fetched_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    source: Mapped[str] = mapped_column(String(32), default="Yahoo Finance")


class UpiIndexSnapshot(Base):
    """GasFlows' own daily tracker of UP Indices' "UP World LNG Shipping
    Index" (ticker UPI), NOT the licensed index feed itself - UP Indices'
    real-time value and full price history are Professional/Corporate
    subscription-only (see up-indices.com/pricing), so there is no free way
    to pull the actual published series.

    Instead this is seeded with the one real, freely-published index level
    we could find (239.62 on 2026-09-11, from up-indices.com) as an anchor,
    then evolved forward once per stocks-ingest cycle using our own
    constituent day_change_pct figures (Yahoo Finance) weighted by each
    constituent's real published UPI weight (Company.upi_weight_pct, from
    up-indices.com's July 31, 2026 rebalance) - see
    app/analytics/upi_index.py. Diverges from the true UPI value over time
    (different constituent universe coverage, no intra-quarter reweighting,
    Yahoo's delayed quotes vs UPI's real-time feed) - a tracker for directional
    comparison, not a substitute for the real index."""

    __tablename__ = "upi_index_snapshots"

    snapshot_date: Mapped[date] = mapped_column(Date, primary_key=True)
    index_level: Mapped[float] = mapped_column(Float)
    daily_return_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    constituents_with_data: Mapped[int] = mapped_column(default=0)
    source: Mapped[str] = mapped_column(String(64), default="GasFlows tracker (see methodology)")
    computed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class VesselValue(Base):
    """Curated LNGC newbuild and secondhand asset values by vessel segment.

    Clarksons SIN / VesselsValue / Fearnleys assess these values, but all
    are subscription-only. Rows here are either a benchmark assessment that
    surfaced in free trade press or a company disclosure (vessel_name/buyer/
    seller left null), or a specific reported sale/order (those filled in).
    Not a live feed and not comprehensive - treat as indicative."""

    __tablename__ = "vessel_values"

    id: Mapped[int] = mapped_column(primary_key=True)
    vessel_segment: Mapped[str] = mapped_column(String(64))  # e.g. "174,000 cbm modern 2-stroke (X-DF/ME-GI)"
    value_type: Mapped[str] = mapped_column(String(16))  # "newbuild" | "secondhand"
    age_years: Mapped[int | None] = mapped_column(nullable=True)  # secondhand only; null/0 for newbuild
    price_usd_million: Mapped[float] = mapped_column(Float)
    vessel_name: Mapped[str | None] = mapped_column(String(128), nullable=True)  # set for a specific transaction
    buyer: Mapped[str | None] = mapped_column(String(128), nullable=True)
    seller: Mapped[str | None] = mapped_column(String(128), nullable=True)
    as_of: Mapped[date] = mapped_column(Date)
    # False for deliberately-historical comparison points (e.g. a cited 2023
    # peak) that should still show up in the per-segment drill-down list but
    # would skew a "current average" chart if included in it.
    include_in_average: Mapped[bool] = mapped_column(default=True)
    note: Mapped[str | None] = mapped_column(String(256), nullable=True)
    source: Mapped[str] = mapped_column(String(64))
    source_url: Mapped[str | None] = mapped_column(String(256), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class CharterFixture(Base):
    """Curated list of individually-reported LNGC time charter fixtures.

    Replaces an earlier "average rate by vessel segment/term" depiction -
    with only a handful of publicly-reported data points, an average implied
    more statistical confidence than the sample supports. A list of actual
    named fixtures is more honest about what's really known and lets an
    analyst judge comparability (route, duration, vessel type) themselves.

    Baltic Exchange / Clarksons / Fearnleys / Poten fixture reporting is
    subscription-only - these are individual fixtures that surfaced in free
    trade press or company disclosures, not a comprehensive fixture list."""

    __tablename__ = "charter_fixtures"

    id: Mapped[int] = mapped_column(primary_key=True)
    charterer: Mapped[str] = mapped_column(String(128))
    owner: Mapped[str | None] = mapped_column(String(128), nullable=True)
    vessel_name: Mapped[str | None] = mapped_column(String(128), nullable=True)
    vessel_capacity_cbm: Mapped[int | None] = mapped_column(nullable=True)
    propulsion: Mapped[str | None] = mapped_column(String(32), nullable=True)  # e.g. "X-DF", "ME-GI", "DFDE", "Steam"
    rate_usd_per_day: Mapped[float | None] = mapped_column(Float, nullable=True)
    rate_note: Mapped[str | None] = mapped_column(String(128), nullable=True)  # e.g. "~$45,000/day" when only approximate
    duration: Mapped[str] = mapped_column(String(64))  # e.g. "3 years", "12 months", "spot/single voyage"
    route: Mapped[str | None] = mapped_column(String(128), nullable=True)
    fixture_date: Mapped[date] = mapped_column(Date)
    source: Mapped[str] = mapped_column(String(64))
    source_url: Mapped[str | None] = mapped_column(String(256), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class FreightIndex(Base):
    """Fundamentals-derived LNGC freight tightness index (not a market price quote).

    reserve_margin_pct and regime were added after reviewing FTI Consulting's
    ACCC-commissioned LNG freight rate methodology (June 2024) - see
    app/analytics/freight_model.py for how they're derived from our own
    (much simpler) indices."""

    __tablename__ = "freight_index"
    __table_args__ = (UniqueConstraint("period", name="uq_freight_period"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    period: Mapped[date] = mapped_column(Date, index=True)
    ton_mile_demand_index: Mapped[float] = mapped_column(Float)
    fleet_supply_index: Mapped[float] = mapped_column(Float)
    tightness_index: Mapped[float] = mapped_column(Float)
    reserve_margin_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    regime: Mapped[str | None] = mapped_column(String(8), nullable=True)  # "tight" | "loose"
    computed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class GasBenchmarkPrice(Base):
    """Free public gas/LNG price benchmarks, for market context alongside
    the freight fundamentals model (large regional price spreads are a real
    driver of LNGC routing/charter decisions, which the tightness index
    itself doesn't capture).

    - "henry_hub": EIA daily spot price (US), $/MMBtu.
    - "europe" / "japan_lng": World Bank Pink Sheet monthly averages -
      genuine free benchmarks but NOT the same instrument as ICE TTF futures
      or Platts JKM (those are proprietary); labelled accordingly.
    """

    __tablename__ = "gas_benchmark_prices"
    __table_args__ = (UniqueConstraint("benchmark", "period", name="uq_gas_benchmark_period"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    benchmark: Mapped[str] = mapped_column(String(32), index=True)  # "henry_hub" | "europe" | "japan_lng"
    period: Mapped[date] = mapped_column(Date, index=True)
    period_type: Mapped[str] = mapped_column(String(8))  # "daily" | "monthly"
    price_usd_per_mmbtu: Mapped[float] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(64))
    source_url: Mapped[str | None] = mapped_column(String(256), nullable=True)
    fetched_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class GasSupplyDemandBalance(Base):
    """LNG commodity supply/demand equilibrium model - a separate model from
    FreightIndex above: that one balances shipping capacity vs shipping
    demand, this one balances liquefaction (molecule) supply vs import
    demand, per app/analytics/supply_demand_model.py. Inspired by the
    supply/demand equilibrium framing in FTI Consulting's ACCC-commissioned
    LNG freight rate report (June 2024), applied here to the gas market
    itself rather than the shipping market.

    period_type "monthly" rows are reconstructed from actual historical
    data (JODI imports, terminal start years); "projected" rows extend the
    series forward using the known committed project pipeline (supply) and
    a simple trend extrapolation (demand) - a directional reading, not a
    price forecast.
    """

    __tablename__ = "gas_supply_demand_balance"
    __table_args__ = (UniqueConstraint("period", "period_type", name="uq_supply_demand_period"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    period: Mapped[date] = mapped_column(Date, index=True)
    period_type: Mapped[str] = mapped_column(String(16))  # "monthly" | "projected"
    supply_capacity_mtpa: Mapped[float] = mapped_column(Float)
    demand_annualized_mtpa: Mapped[float] = mapped_column(Float)
    utilization_pct: Mapped[float] = mapped_column(Float)
    reserve_margin_pct: Mapped[float] = mapped_column(Float)
    regime: Mapped[str] = mapped_column(String(8))  # "tight" | "loose"
    computed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class OrderbookEntry(Base):
    """Curated LNG carrier newbuild orderbook (vessels under construction,
    not yet delivered/no IMO yet - so not in LngVessel). Compiled from IGU
    World LNG Report 2026, Section 6.4 (LNG Orderbook), end-2025: 301
    vessels under construction. This is also the single source of truth
    freight_model.py uses to model fleet-supply growth in upcoming years -
    see app/sources/orderbook_seed.py.

    category: "by_delivery_year" | "by_propulsion" | "by_shipbuilder" |
    "notable_order" - a deliberately flexible schema (label + count + an
    optional free-text note) since the report breaks the same 301-vessel
    orderbook down along several different, only partially-overlapping
    dimensions rather than one clean table."""

    __tablename__ = "orderbook_entries"
    __table_args__ = (UniqueConstraint("category", "label", name="uq_orderbook_category_label"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    category: Mapped[str] = mapped_column(String(24), index=True)
    label: Mapped[str] = mapped_column(String(128))
    vessel_count: Mapped[int] = mapped_column()
    note: Mapped[str | None] = mapped_column(String(256), nullable=True)
    as_of: Mapped[date] = mapped_column(Date)
    source: Mapped[str] = mapped_column(String(64), default="IGU_2026")
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class DominantRoute(Base):
    """Curated major LNG trade lanes for the map's flow-arrow overlay.

    Real-time bilateral vessel-flow volume isn't available for free (see
    app/sources/ais.py's coverage caveats), so route "dominance" here is a
    curated figure from public reporting (e.g. IGU's most-frequent-voyage
    counts) rather than a live-computed flow - refresh manually like the
    other curated datasets, not on a schedule."""

    __tablename__ = "dominant_routes"
    __table_args__ = (UniqueConstraint("origin_country", "destination_country", name="uq_route_pair"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    origin_country: Mapped[str] = mapped_column(String(64))
    origin_lat: Mapped[float] = mapped_column(Float)
    origin_lon: Mapped[float] = mapped_column(Float)
    destination_country: Mapped[str] = mapped_column(String(64))
    destination_lat: Mapped[float] = mapped_column(Float)
    destination_lon: Mapped[float] = mapped_column(Float)
    annual_voyages: Mapped[int | None] = mapped_column(nullable=True)  # e.g. IGU's reported voyage counts
    volume_bcm_per_year: Mapped[float | None] = mapped_column(Float, nullable=True)
    as_of: Mapped[date] = mapped_column(Date)
    note: Mapped[str | None] = mapped_column(String(256), nullable=True)
    source: Mapped[str] = mapped_column(String(64))
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class LngVessel(Base):
    """Reference list of known LNG carriers (IGU World LNG Report 2026,
    Appendix 3: Global Active LNG Fleet) - used to identify which AIS
    contacts are actually LNG carriers, since AIS ship-type codes don't
    distinguish LNG carriers from other tankers."""

    __tablename__ = "lng_vessels"

    imo: Mapped[str] = mapped_column(String(16), primary_key=True)
    name: Mapped[str] = mapped_column(String(128), index=True)
    capacity_cbm: Mapped[int] = mapped_column()
    vessel_type: Mapped[str] = mapped_column(String(32))  # e.g. "Q-Max", "Q-Flex", "Conventional", "FSRU"
    propulsion: Mapped[str] = mapped_column(String(24))
    delivery_year: Mapped[int] = mapped_column()
    source: Mapped[str] = mapped_column(String(32), default="IGU_2026")


class VesselPosition(Base):
    """Latest known AIS position per LNG carrier - a live snapshot, not a
    history (see PortVisitEvent for the derived event log used for travel
    times). Populated only for vessels within free terrestrial AIS coverage
    (AISstream.io) - open-ocean transits are structurally invisible to any
    free AIS source; see app/sources/ais.py."""

    __tablename__ = "vessel_positions"

    imo: Mapped[str] = mapped_column(String(16), primary_key=True)
    mmsi: Mapped[str] = mapped_column(String(16), index=True)
    name: Mapped[str] = mapped_column(String(128))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    speed_over_ground_knots: Mapped[float | None] = mapped_column(Float, nullable=True)
    navigational_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    draught_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    inferred_state: Mapped[str | None] = mapped_column(String(16), nullable=True)  # "laden" | "ballast" | "idle"
    destination: Mapped[str | None] = mapped_column(String(128), nullable=True)
    observed_at: Mapped[datetime] = mapped_column(DateTime)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PortVisitEvent(Base):
    """Derived arrival/departure events near a known terminal, built from
    VesselPosition history - the basis for both the congestion heatmap
    (recent arrivals/vessels-at-anchor) and route travel times (time
    between a departure from one terminal and the next arrival at
    another, for the same vessel)."""

    __tablename__ = "port_visit_events"
    __table_args__ = (UniqueConstraint("imo", "terminal_name", "event_type", "event_time", name="uq_port_visit"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    imo: Mapped[str] = mapped_column(String(16), index=True)
    vessel_name: Mapped[str] = mapped_column(String(128))
    terminal_name: Mapped[str] = mapped_column(String(128))
    country: Mapped[str] = mapped_column(String(64))
    event_type: Mapped[str] = mapped_column(String(16))  # "arrival" | "departure"
    event_time: Mapped[datetime] = mapped_column(DateTime, index=True)
    vessel_state_at_event: Mapped[str | None] = mapped_column(String(16), nullable=True)  # laden/ballast at the time
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class NewsArticle(Base):
    """LNG shipping news, pulled from free public RSS feeds of maritime/
    energy trade publications - see app/sources/news.py for the curated feed
    list and the keyword filter applied to general shipping feeds (a few
    sources publish an LNG-only feed already; those are trusted as-is)."""

    __tablename__ = "news_articles"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(512))
    url: Mapped[str] = mapped_column(String(512), unique=True)
    source: Mapped[str] = mapped_column(String(64), index=True)
    summary: Mapped[str | None] = mapped_column(String(512), nullable=True)
    published_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    matched_keywords: Mapped[str | None] = mapped_column(String(128), nullable=True)
    fetched_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
