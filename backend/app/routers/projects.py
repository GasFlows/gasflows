from fastapi import APIRouter
from sqlalchemy import func, select

from app.db import get_session
from app.models import Project

router = APIRouter()

SOURCE_NOTE = "IGU World LNG Report 2026 (Appendix 2, sanctioned/under construction, end-2025) - curated annual snapshot, not live"


@router.get("/list")
def list_projects():
    session = get_session()
    try:
        rows = session.scalars(select(Project).order_by(Project.expected_start_year, Project.capacity_mtpa.desc())).all()
        return {
            "source": SOURCE_NOTE,
            "projects": [
                {
                    "name": r.name,
                    "country": r.country,
                    "capacity_mtpa": r.capacity_mtpa,
                    "status": r.status,
                    "expected_start_year": r.expected_start_year,
                    "operator": r.operator,
                }
                for r in rows
            ],
        }
    finally:
        session.close()


@router.get("/by-country")
def upcoming_capacity_by_country():
    """Total sanctioned/under-construction capacity per country - future supply additions."""
    session = get_session()
    try:
        rows = session.execute(
            select(Project.country, func.sum(Project.capacity_mtpa))
            .group_by(Project.country)
            .order_by(func.sum(Project.capacity_mtpa).desc())
        ).all()
        return {
            "source": SOURCE_NOTE,
            "countries": [{"country": c, "capacity_mtpa": round(cap, 2)} for c, cap in rows],
        }
    finally:
        session.close()


@router.get("/by-year")
def upcoming_capacity_by_year():
    """New liquefaction capacity coming online per year - the supply-growth curve."""
    session = get_session()
    try:
        rows = session.execute(
            select(Project.expected_start_year, func.sum(Project.capacity_mtpa))
            .group_by(Project.expected_start_year)
            .order_by(Project.expected_start_year)
        ).all()
        return {
            "source": SOURCE_NOTE,
            "years": [{"year": y, "capacity_mtpa": round(cap, 2)} for y, cap in rows],
        }
    finally:
        session.close()
