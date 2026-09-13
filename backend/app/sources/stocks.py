"""Live stock quotes + key comparison metrics for LNG shipping companies.

Uses Yahoo Finance's undocumented but free `quoteSummary` API directly via
`requests`, rather than the `yfinance` package - that package's internal
session/crumb handling was failing outright in this environment (a known
class of yfinance issue: https://github.com/ranaroussi/yfinance/issues,
"Expecting value: line 1 column 1"), while a plain `requests.Session` with
Yahoo's own cookie + crumb handshake works reliably. If Yahoo changes this
handshake, `_get_session_and_crumb` is the one place to fix.

Quotes are exchange-delayed (typically ~15-20 min for free Yahoo data), not
literally real-time, and Yahoo can rate-limit a burst of requests - hence a
small delay between tickers in run_ingest.

Confirmed via a real production log (Sept 2026): Yahoo returns HTTP 429 on
the crumb endpoint itself when hosted on Render's free tier, before this
code ever gets to a single ticker - Yahoo's unofficial API is known to rate-
limit shared cloud/datacenter IP ranges more aggressively than a residential
IP (plausibly from unrelated traffic sharing the same IP pool, not our own
request volume), so this may not be fixable purely by retrying. The retry
in _get_session_and_crumb only helps if the block is an intermittent
window rather than a sustained one.
"""

from __future__ import annotations

import logging
import time
from datetime import date, datetime

import requests
from sqlalchemy import select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.models import Company, CompanyFinancials, StockQuote

logger = logging.getLogger(__name__)

_MODULES = "defaultKeyStatistics,financialData,summaryDetail,price"


_CRUMB_RETRY_DELAYS_SECONDS = [5, 15, 30]


def _get_session_and_crumb() -> tuple[requests.Session, str]:
    last_error: requests.RequestException | None = None
    for attempt, delay in enumerate([0, *_CRUMB_RETRY_DELAYS_SECONDS]):
        if delay:
            logger.warning("Yahoo crumb fetch failed, retrying in %ds (attempt %d)", delay, attempt + 1)
            time.sleep(delay)
        session = requests.Session()
        session.headers.update({"User-Agent": "Mozilla/5.0"})
        try:
            session.get("https://fc.yahoo.com", timeout=15)  # seeds session cookies
            crumb_resp = session.get("https://query2.finance.yahoo.com/v1/test/getcrumb", timeout=15)
            crumb_resp.raise_for_status()
            return session, crumb_resp.text
        except requests.RequestException as e:
            last_error = e
    raise last_error


def fetch_quote_summary(session: requests.Session, crumb: str, ticker: str) -> dict | None:
    resp = session.get(
        f"https://query1.finance.yahoo.com/v10/finance/quoteSummary/{ticker}",
        params={"modules": _MODULES, "crumb": crumb},
        timeout=15,
    )
    if resp.status_code != 200:
        logger.warning("Yahoo quoteSummary %s -> HTTP %d", ticker, resp.status_code)
        return None
    payload = resp.json()
    results = payload.get("quoteSummary", {}).get("result")
    if not results:
        logger.warning("Yahoo quoteSummary %s -> no result (%s)", ticker, payload.get("quoteSummary", {}).get("error"))
        return None
    return results[0]


def _raw(field: dict | None) -> float | None:
    if not isinstance(field, dict):
        return None
    return field.get("raw")


def fetch_usd_fx_rates(currencies: set[str]) -> dict[str, float]:
    """Units of each currency per 1 USD (e.g. {"JPY": 153.5}), so market caps
    reported in different currencies can be ranked on a common basis. Uses
    the same public chart endpoint as quotes - no crumb needed for FX."""
    rates = {"USD": 1.0}
    for currency in currencies:
        if currency == "USD" or not currency:
            continue
        try:
            resp = requests.get(
                f"https://query1.finance.yahoo.com/v8/finance/chart/{currency}=X",
                headers={"User-Agent": "Mozilla/5.0"},
                timeout=15,
            )
            resp.raise_for_status()
            rate = resp.json()["chart"]["result"][0]["meta"]["regularMarketPrice"]
            rates[currency] = rate
        except (requests.RequestException, KeyError, IndexError, TypeError):
            logger.warning("Could not fetch USD/%s FX rate", currency, exc_info=True)
    return rates


def fetch_daily_closes(ticker: str, range_: str = "1y") -> list[tuple[date, float]]:
    """Free daily closing-price history for one ticker, via the same public
    chart endpoint used by fetch_usd_fx_rates - no crumb needed. Used to
    backfill app/analytics/upi_index.py's tracker further back than a live
    day-change figure alone could reach. Trading-day timestamps are
    exchange-local but converted to a plain UTC date here, which can be off
    by a day for some non-US exchanges - an acceptable approximation for a
    best-effort free tracker, not a precision figure."""
    try:
        resp = requests.get(
            f"https://query1.finance.yahoo.com/v8/finance/chart/{ticker}",
            params={"range": range_, "interval": "1d"},
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=15,
        )
        resp.raise_for_status()
        result = resp.json()["chart"]["result"][0]
        timestamps = result["timestamp"]
        closes = result["indicators"]["quote"][0]["close"]
    except (requests.RequestException, KeyError, IndexError, TypeError, ValueError):
        logger.warning("Could not fetch historical closes for %s", ticker, exc_info=True)
        return []

    out = []
    for ts, close in zip(timestamps, closes):
        if close is None:
            continue
        out.append((datetime.utcfromtimestamp(ts).date(), close))
    return out


def normalize_quote(ticker: str, data: dict, fx_rates: dict[str, float]) -> dict:
    price = data.get("price", {})
    summary = data.get("summaryDetail", {})
    currency = price.get("currency")
    market_cap = _raw(price.get("marketCap"))
    fx_rate = fx_rates.get(currency)
    return {
        "ticker": ticker,
        "price": _raw(price.get("regularMarketPrice")),
        "currency": currency,
        "market_cap": market_cap,
        "market_cap_usd": (market_cap / fx_rate) if market_cap is not None and fx_rate else market_cap,
        "day_change_pct": _raw(price.get("regularMarketChangePercent")),
        "fifty_two_week_high": _raw(summary.get("fiftyTwoWeekHigh")),
        "fifty_two_week_low": _raw(summary.get("fiftyTwoWeekLow")),
        "as_of": datetime.utcnow(),
    }


def _pct(field: dict | None) -> float | None:
    value = _raw(field)
    return value * 100 if value is not None else None


def normalize_financials(ticker: str, data: dict) -> dict:
    stats = data.get("defaultKeyStatistics", {})
    fin = data.get("financialData", {})
    summary = data.get("summaryDetail", {})

    most_recent_quarter = None
    mrq_raw = stats.get("mostRecentQuarter", {})
    if isinstance(mrq_raw, dict) and mrq_raw.get("raw"):
        most_recent_quarter = date.fromtimestamp(mrq_raw["raw"])

    dividend_yield = _raw(summary.get("dividendYield"))
    ebitda = _raw(fin.get("ebitda"))
    revenue = _raw(fin.get("totalRevenue"))
    ebitda_margin_pct = (ebitda / revenue * 100) if ebitda is not None and revenue else None

    return {
        "ticker": ticker,
        "pe_ratio": _raw(summary.get("trailingPE")) or _raw(stats.get("forwardPE")),
        "price_to_book": _raw(stats.get("priceToBook")),
        "dividend_yield_pct": dividend_yield * 100 if dividend_yield is not None else None,
        "ev_to_ebitda": _raw(stats.get("enterpriseToEbitda")),
        "return_on_equity_pct": _pct(fin.get("returnOnEquity")),
        "debt_to_equity": _raw(fin.get("debtToEquity")),
        "revenue_ttm": revenue,
        "ebitda_ttm": ebitda,
        "net_income_ttm": _raw(stats.get("netIncomeToCommon")),
        "eps_ttm": _raw(stats.get("trailingEps")),
        "most_recent_quarter": most_recent_quarter,
        # Credit/liquidity - the numbers a credit analyst reaches for first.
        "current_ratio": _raw(fin.get("currentRatio")),
        "quick_ratio": _raw(fin.get("quickRatio")),
        "total_debt": _raw(fin.get("totalDebt")),
        "total_cash": _raw(fin.get("totalCash")),
        "free_cashflow": _raw(fin.get("freeCashflow")),
        "operating_cashflow": _raw(fin.get("operatingCashflow")),
        # Profitability margins.
        "profit_margin_pct": _pct(stats.get("profitMargins")),
        "operating_margin_pct": _pct(fin.get("operatingMargins")),
        "ebitda_margin_pct": ebitda_margin_pct,
        "return_on_assets_pct": _pct(fin.get("returnOnAssets")),
        # Growth.
        "revenue_growth_pct": _pct(fin.get("revenueGrowth")),
        "earnings_growth_pct": _pct(fin.get("earningsGrowth")),
        # Extra valuation/size/risk.
        "peg_ratio": _raw(stats.get("pegRatio")),
        "forward_pe": _raw(stats.get("forwardPE")),
        "enterprise_value": _raw(stats.get("enterpriseValue")),
        "book_value_per_share": _raw(stats.get("bookValue")),
        "payout_ratio_pct": _pct(summary.get("payoutRatio")),
        "beta": _raw(stats.get("beta")) or _raw(summary.get("beta")),
        "fetched_at": datetime.utcnow(),
    }


def _upsert(session: Session, model, rows: list[dict], pk_col: str) -> None:
    if not rows:
        return
    stmt = sqlite_insert(model).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c != pk_col}
    stmt = stmt.on_conflict_do_update(index_elements=[pk_col], set_=update_cols)
    session.execute(stmt)
    session.commit()


# Cached across calls to run_ingest (every 30 minutes) so a normal run
# doesn't touch Yahoo's crumb endpoint at all - that endpoint specifically
# is the one that's been getting HTTP 429'd in production, and re-fetching
# a fresh session+crumb every single run was hitting it far more often than
# necessary, since a crumb doesn't need to be single-use or short-lived.
# Only refreshed when the cached one actually stops working.
_cached_session: requests.Session | None = None
_cached_crumb: str | None = None


def _get_cached_session_and_crumb(force_refresh: bool = False) -> tuple[requests.Session, str]:
    global _cached_session, _cached_crumb
    if force_refresh or _cached_session is None or _cached_crumb is None:
        _cached_session, _cached_crumb = _get_session_and_crumb()
    return _cached_session, _cached_crumb


def _fetch_all(tickers, yahoo_session: requests.Session, crumb: str) -> dict[str, dict]:
    raw_data: dict[str, dict] = {}
    for ticker in tickers:
        try:
            data = fetch_quote_summary(yahoo_session, crumb, ticker)
            if data:
                raw_data[ticker] = data
        except requests.RequestException:
            logger.warning("Failed to fetch %s from Yahoo Finance", ticker, exc_info=True)
        time.sleep(0.5)  # be polite - avoid tripping Yahoo's rate limiting
    return raw_data


def run_ingest(session: Session) -> tuple[int, int]:
    global _cached_session, _cached_crumb
    tickers = session.scalars(select(Company.ticker)).all()
    if not tickers:
        return 0, 0

    had_cache = _cached_session is not None
    try:
        yahoo_session, crumb = _get_cached_session_and_crumb()
    except requests.RequestException:
        logger.exception("Could not establish a Yahoo Finance session/crumb")
        return 0, 0

    raw_data = _fetch_all(tickers, yahoo_session, crumb)

    # An all-tickers-failed result on a *cached* session could mean the
    # crumb went stale (rare) rather than every single ticker independently
    # failing - worth one retry with a freshly established session before
    # giving up for this run. A session that was already freshly fetched
    # this run failing isn't worth retrying again immediately.
    if not raw_data and had_cache:
        logger.warning("All tickers failed on a cached Yahoo session - retrying with a fresh one")
        _cached_session, _cached_crumb = None, None
        try:
            yahoo_session, crumb = _get_cached_session_and_crumb(force_refresh=True)
            raw_data = _fetch_all(tickers, yahoo_session, crumb)
        except requests.RequestException:
            logger.exception("Could not re-establish a Yahoo Finance session/crumb")
            return 0, 0

    currencies = {d.get("price", {}).get("currency") for d in raw_data.values()}
    fx_rates = fetch_usd_fx_rates(currencies)

    quote_rows = [normalize_quote(ticker, data, fx_rates) for ticker, data in raw_data.items()]
    financial_rows = [normalize_financials(ticker, data) for ticker, data in raw_data.items()]

    _upsert(session, StockQuote, quote_rows, "ticker")
    _upsert(session, CompanyFinancials, financial_rows, "ticker")
    return len(quote_rows), len(financial_rows)
