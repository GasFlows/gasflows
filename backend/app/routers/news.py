from fastapi import APIRouter
from sqlalchemy import select

from app.db import get_session
from app.models import NewsArticle
from app.sources.news import FEEDS

router = APIRouter()

SOURCE_NOTE = (
    "Free public RSS feeds from maritime/energy trade publications - see /api/news/sources for the curated "
    "list. Dedicated LNG feeds (LNG Prime, and the LNG tag/category feeds of gCaptain, Hellenic Shipping News "
    "and Offshore Energy) are trusted as published; general shipping/energy feeds are kept only when an "
    "article's title or summary matches an LNG-specific keyword."
)


@router.get("/articles")
def articles(limit: int = 100):
    session = get_session()
    try:
        rows = session.scalars(
            select(NewsArticle).order_by(NewsArticle.published_at.desc()).limit(min(limit, 300))
        ).all()
        return {
            "source": SOURCE_NOTE,
            "articles": [
                {
                    "id": r.id,
                    "title": r.title,
                    "url": r.url,
                    "source": r.source,
                    "summary": r.summary,
                    "published_at": r.published_at.isoformat(),
                    "matched_keywords": r.matched_keywords,
                }
                for r in rows
            ],
        }
    finally:
        session.close()


@router.get("/sources")
def sources():
    return {
        "sources": [
            {"name": name, "url": url, "dedicated_to_lng": dedicated}
            for name, url, dedicated in FEEDS
        ]
    }
