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
    source: Mapped[str] = mapped_column(String(32), default="GIIGNL")
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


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
    aggregation of reported annual/quarterly figures (not the raw filings)."""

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
    fetched_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    source: Mapped[str] = mapped_column(String(32), default="Yahoo Finance")


class TimeCharterRate(Base):
    """Curated, indicative LNGC time charter rate levels by vessel segment and
    term. Baltic Exchange / Clarksons / Fearnleys actual assessments are
    subscription-only - these are representative figures compiled from public
    reporting (company earnings commentary, trade press), not a live feed."""

    __tablename__ = "time_charter_rates"
    __table_args__ = (UniqueConstraint("vessel_segment", "term", "as_of", name="uq_charter_segment_term_period"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    vessel_segment: Mapped[str] = mapped_column(String(48))  # e.g. "Modern (X-DF/ME-GI, 174k+ cbm)"
    term: Mapped[str] = mapped_column(String(16))  # "spot" | "1-year" | "3-year" | "5-year"
    rate_usd_per_day: Mapped[float] = mapped_column(Float)
    as_of: Mapped[date] = mapped_column(Date)
    note: Mapped[str | None] = mapped_column(String(256), nullable=True)
    source: Mapped[str] = mapped_column(String(64))
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class FreightIndex(Base):
    """Fundamentals-derived LNGC freight tightness index (not a market price quote)."""

    __tablename__ = "freight_index"
    __table_args__ = (UniqueConstraint("period", name="uq_freight_period"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    period: Mapped[date] = mapped_column(Date, index=True)
    ton_mile_demand_index: Mapped[float] = mapped_column(Float)
    fleet_supply_index: Mapped[float] = mapped_column(Float)
    tightness_index: Mapped[float] = mapped_column(Float)
    computed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
