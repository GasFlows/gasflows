from fastapi import APIRouter
from sqlalchemy import select

from app.db import get_session
from app.models import GasBenchmarkPrice

router = APIRouter()

BENCHMARK_LABELS = {
    "henry_hub": "Henry Hub (US)",
    "europe": "Europe (TTF-linked import price)",
    "japan_lng": "Japan LNG (JKM-linked import price)",
}

METHODOLOGY = (
    "Free public gas price benchmarks for market context alongside the freight tightness index, not "
    "a substitute for licensed TTF/JKM spot quotes. Henry Hub is EIA's daily spot price (RNGWHHD). "
    "Europe and Japan LNG are World Bank Pink Sheet monthly import-price averages, which track the "
    "same underlying markets as ICE TTF and Platts JKM respectively but are customs-derived monthly "
    "averages, not those proprietary daily benchmarks themselves."
)


@router.get("/benchmarks")
def benchmarks():
    session = get_session()
    try:
        rows = session.scalars(
            select(GasBenchmarkPrice).order_by(GasBenchmarkPrice.benchmark, GasBenchmarkPrice.period)
        ).all()
        series: dict[str, list[dict]] = {}
        source_by_benchmark: dict[str, str] = {}
        for r in rows:
            series.setdefault(r.benchmark, []).append(
                {
                    "period": r.period.isoformat(),
                    "period_type": r.period_type,
                    "price_usd_per_mmbtu": r.price_usd_per_mmbtu,
                }
            )
            source_by_benchmark[r.benchmark] = r.source
        latest = {
            benchmark: points[-1] | {"label": BENCHMARK_LABELS.get(benchmark, benchmark), "source": source_by_benchmark[benchmark]}
            for benchmark, points in series.items()
            if points
        }
        return {"methodology": METHODOLOGY, "series": series, "latest": latest}
    finally:
        session.close()
