from fastapi import APIRouter
from sqlalchemy import select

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
            rows.append(
                {
                    "ticker": c.ticker,
                    "name": c.name,
                    "exchange": c.exchange,
                    "segment": c.segment,
                    "notes": c.notes,
                    "price": q.price if q else None,
                    "currency": q.currency if q else c.currency,
                    "market_cap": q.market_cap if q else None,
                    "market_cap_usd": q.market_cap_usd if q else None,
                    "day_change_pct": q.day_change_pct if q else None,
                    "as_of": q.as_of.isoformat() if q else None,
                    "pe_ratio": f.pe_ratio if f else None,
                    "price_to_book": f.price_to_book if f else None,
                    "dividend_yield_pct": f.dividend_yield_pct if f else None,
                    "ev_to_ebitda": f.ev_to_ebitda if f else None,
                    "return_on_equity_pct": f.return_on_equity_pct if f else None,
                    "debt_to_equity": f.debt_to_equity if f else None,
                    "revenue_ttm": f.revenue_ttm if f else None,
                    "ebitda_ttm": f.ebitda_ttm if f else None,
                    "eps_ttm": f.eps_ttm if f else None,
                    "most_recent_quarter": f.most_recent_quarter.isoformat() if f and f.most_recent_quarter else None,
                }
            )
        # Rank by USD-equivalent market cap (companies report in USD, JPY, KRW,
        # HKD, MYR, QAR, NOK - comparing raw native-currency figures would be
        # meaningless).
        rows.sort(key=lambda r: r["market_cap_usd"] or 0, reverse=True)
        return {"source": SOURCE_NOTE, "companies": rows}
    finally:
        session.close()
