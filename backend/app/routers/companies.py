from fastapi import APIRouter
from sqlalchemy import select

from app.analytics import upi_index
from app.db import get_session
from app.models import Company, CompanyFinancials, StockQuote

router = APIRouter()

SOURCE_NOTE = "Yahoo Finance (free, exchange-delayed ~15-20min) - company list curated Sept 2026"


@router.get("/list")
def list_companies():
    """Comparison table: live-ish quote + key metrics per listed LNG shipping company."""
    session = get_session()
    try:
        companies = session.scalars(select(Company)).all()
        quotes = {q.ticker: q for q in session.scalars(select(StockQuote)).all()}
        financials = {f.ticker: f for f in session.scalars(select(CompanyFinancials)).all()}

        rows = []
        for c in companies:
            q = quotes.get(c.ticker)
            f = financials.get(c.ticker)

            debt_to_ebitda = None
            net_debt_to_ebitda = None
            if f and f.total_debt is not None and f.ebitda_ttm:
                debt_to_ebitda = f.total_debt / f.ebitda_ttm
                if f.total_cash is not None:
                    net_debt_to_ebitda = (f.total_debt - f.total_cash) / f.ebitda_ttm

            rows.append(
                {
                    "ticker": c.ticker,
                    "name": c.name,
                    "exchange": c.exchange,
                    "segment": c.segment,
                    "notes": c.notes,
                    "upi_weight_pct": c.upi_weight_pct,
                    "price": q.price if q else None,
                    "currency": q.currency if q else c.currency,
                    "market_cap": q.market_cap if q else None,
                    "market_cap_usd": q.market_cap_usd if q else None,
                    "day_change_pct": q.day_change_pct if q else None,
                    "fifty_two_week_high": q.fifty_two_week_high if q else None,
                    "fifty_two_week_low": q.fifty_two_week_low if q else None,
                    "as_of": q.as_of.isoformat() if q else None,
                    "pe_ratio": f.pe_ratio if f else None,
                    "forward_pe": f.forward_pe if f else None,
                    "peg_ratio": f.peg_ratio if f else None,
                    "price_to_book": f.price_to_book if f else None,
                    "book_value_per_share": f.book_value_per_share if f else None,
                    "dividend_yield_pct": f.dividend_yield_pct if f else None,
                    "payout_ratio_pct": f.payout_ratio_pct if f else None,
                    "ev_to_ebitda": f.ev_to_ebitda if f else None,
                    "enterprise_value": f.enterprise_value if f else None,
                    "return_on_equity_pct": f.return_on_equity_pct if f else None,
                    "return_on_assets_pct": f.return_on_assets_pct if f else None,
                    "profit_margin_pct": f.profit_margin_pct if f else None,
                    "operating_margin_pct": f.operating_margin_pct if f else None,
                    "ebitda_margin_pct": f.ebitda_margin_pct if f else None,
                    "revenue_growth_pct": f.revenue_growth_pct if f else None,
                    "earnings_growth_pct": f.earnings_growth_pct if f else None,
                    "debt_to_equity": f.debt_to_equity if f else None,
                    "current_ratio": f.current_ratio if f else None,
                    "quick_ratio": f.quick_ratio if f else None,
                    "total_debt": f.total_debt if f else None,
                    "total_cash": f.total_cash if f else None,
                    "debt_to_ebitda": debt_to_ebitda,
                    "net_debt_to_ebitda": net_debt_to_ebitda,
                    "free_cashflow": f.free_cashflow if f else None,
                    "operating_cashflow": f.operating_cashflow if f else None,
                    "beta": f.beta if f else None,
                    "revenue_ttm": f.revenue_ttm if f else None,
                    "ebitda_ttm": f.ebitda_ttm if f else None,
                    "net_income_ttm": f.net_income_ttm if f else None,
                    "eps_ttm": f.eps_ttm if f else None,
                    "most_recent_quarter": f.most_recent_quarter.isoformat() if f and f.most_recent_quarter else None,
                }
            )
        # Rank by USD-equivalent market cap (companies report in USD, JPY, KRW,
        # HKD, MYR, QAR, NOK - comparing raw native-currency figures would be
        # meaningless).
        rows.sort(key=lambda r: r["market_cap_usd"] or 0, reverse=True)
        return {
            "source": SOURCE_NOTE,
            "methodology": (
                "debt_to_ebitda and net_debt_to_ebitda are computed here (total debt, and total debt minus "
                "total cash, divided by trailing EBITDA) - standard leverage ratios credit analysts use, not "
                "themselves a field Yahoo Finance publishes directly. Every other ratio is Yahoo's own "
                "as-reported figure. Diversified carriers' ratios reflect the whole company, not just its LNG "
                "segment - see each row's notes."
            ),
            "companies": rows,
        }
    finally:
        session.close()


@router.get("/upi-index")
def upi_index_tracker():
    """GasFlows' own tracker of UP Indices' "UP World LNG Shipping Index"
    (UPI) - see app/analytics/upi_index.py for why this isn't the real
    licensed feed and how it's actually computed."""
    session = get_session()
    try:
        history = upi_index.get_history(session)
        return {
            "methodology": upi_index.METHODOLOGY,
            "latest": history[-1] if history else None,
            "history": history,
            "top_movers_today": upi_index.get_top_movers(session),
        }
    finally:
        session.close()
