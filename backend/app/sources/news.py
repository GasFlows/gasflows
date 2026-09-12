"""LNG shipping news feed, aggregated from free public RSS feeds - no API
key, no paid news aggregator (NewsAPI etc. gate LNG-relevant volume behind
a paid tier).

Two kinds of source:
- **Dedicated LNG feeds** - a few publications already publish an LNG-only
  RSS feed (LNG Prime is LNG-only entirely; gCaptain, Hellenic Shipping
  News and Offshore Energy each publish a tag/category feed scoped to LNG).
  Trusted as-is, no keyword filtering - the publisher has already done the
  curation.
- **General shipping/energy feeds** - cover all cargo types, so every entry
  is checked against LNG_KEYWORDS and only kept on a match. This is what
  "filter for LNG-sector articles" means in practice: these sites publish
  maybe 5-15% LNG-relevant content among all shipping/energy news.

RSS parsing uses the standard library (xml.etree) rather than adding a
feedparser dependency - every feed checked here is standard RSS 2.0
(title/link/pubDate/description), whether WordPress-generated (most of
them), a publisher's own feed API (TradeWinds), or a third-party feed
host (Lloyd's List, via FeedBlitz) - stdlib XML parsing handles all of
them fine; CDATA content comes through as plain .text. Keyword matching
and the displayed summary both run on HTML-stripped, entity-decoded text
(_clean_text), never on raw markup - a raw-HTML match against an image
filename or embedded cross-promotion block (Lloyd's List's feed appends a
"Related Stories" list of unrelated headlines to every description) was a
real, observed false-positive source before this was tightened.
"""

from __future__ import annotations

import html
import logging
import re
from datetime import datetime, timedelta, timezone
from xml.etree import ElementTree

import requests
from dateutil import parser as date_parser
from sqlalchemy.orm import Session

from app.models import NewsArticle

logger = logging.getLogger(__name__)

_HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; GasFlowsBot/1.0; +https://github.com/)"}
_REQUEST_TIMEOUT = 20
_RETENTION_DAYS = 60  # articles older than this are pruned on each ingest - a news tab only needs recent items

# (display name, feed URL, dedicated-to-LNG already)
FEEDS: list[tuple[str, str, bool]] = [
    ("LNG Prime", "https://lngprime.com/feed/", True),
    ("gCaptain — LNG", "https://gcaptain.com/tag/lng/feed/", True),
    ("Hellenic Shipping News — LNG", "https://www.hellenicshippingnews.com/category/lng/feed/", True),
    ("Offshore Energy — LNG", "https://www.offshore-energy.biz/tag/lng/feed/", True),
    ("gCaptain", "https://gcaptain.com/feed/", False),
    ("Splash247", "https://splash247.com/feed/", False),
    ("Hellenic Shipping News", "https://www.hellenicshippingnews.com/feed/", False),
    ("Offshore Energy", "https://www.offshore-energy.biz/feed/", False),
    ("Seatrade Maritime", "https://www.seatrade-maritime.com/rss.xml", False),
    ("MarineLink", "https://www.marinelink.com/news/rss", False),
    ("Natural Gas Intelligence", "https://www.naturalgasintel.com/feed/", False),
    ("TradeWinds", "https://services.tradewindsnews.com/api/feed/rss", False),
    # Lloyd's List paywalls almost everything and its own /rss-feeds page requires
    # a subscriber login, but this FeedBlitz-hosted "All Content" search feed
    # (webmaster contact: lloydslistintelligence.com) is reachable with no
    # authentication and returns real, current headlines - kept as a general
    # feed (headline + teaser only, same as every other source here) since no
    # LNG-specific variant of it could be found.
    ("Lloyd's List", "https://feeds.feedblitz.com/lloyds-list", False),
]

# Applied only to non-dedicated feeds. Word-boundary matches to avoid "lng"
# substring false positives; phrase matches for terms that are always
# LNG-specific regardless of context.
LNG_KEYWORDS = re.compile(
    r"\bLNG\b|liquefied natural gas|liquefaction|regasification|\bFSRU\b|\bQ-Flex\b|\bQ-Max\b|methane carrier",
    re.IGNORECASE,
)

_TAG_RE = re.compile(r"<[^>]+>")
_WHITESPACE_RE = re.compile(r"\s+")
_SUMMARY_MAX_LEN = 280
# Lloyd's List's FeedBlitz-hosted feed appends a "Related Stories" block of
# unrelated headlines (plus social-share links) to every description - left
# in, it would pollute both the displayed summary and the keyword match
# (e.g. an LNG stock photo's filename, or an unrelated related headline
# mentioning "gas", wrongly flagging an article that isn't LNG-relevant at
# all). Cut everything from that marker onward before using the text for
# anything.
_RELATED_STORIES_RE = re.compile(r"Related Stories.*", re.IGNORECASE | re.DOTALL)


def _clean_text(raw_html: str | None) -> str | None:
    """Strips HTML/entities down to the article's own plain-text teaser -
    used both for the displayed summary and as the keyword-matching
    haystack, so a match can never come from markup (URLs, filenames) or
    the Related Stories block rather than the article's actual content."""
    if not raw_html:
        return None
    text = _TAG_RE.sub(" ", raw_html)
    text = html.unescape(text)  # WordPress feeds sometimes double-encode entities (e.g. "&#038;" -> "&")
    text = _RELATED_STORIES_RE.sub("", text)
    text = _WHITESPACE_RE.sub(" ", text).strip()
    return text or None


def _truncate(text: str) -> str:
    if len(text) <= _SUMMARY_MAX_LEN:
        return text
    return text[:_SUMMARY_MAX_LEN].rsplit(" ", 1)[0] + "…"


def _matched_keywords(text: str) -> list[str]:
    return sorted({m.group(0) for m in LNG_KEYWORDS.finditer(text)}, key=str.lower)


def fetch_feed(url: str) -> str:
    resp = requests.get(url, headers=_HEADERS, timeout=_REQUEST_TIMEOUT)
    resp.raise_for_status()
    return resp.text


def parse_items(xml_text: str) -> list[dict]:
    """Extracts title/link/pubDate/description from a standard RSS 2.0
    feed. Returns raw (unfiltered) entries."""
    root = ElementTree.fromstring(xml_text)
    items = []
    for item in root.iter("item"):
        title = html.unescape((item.findtext("title") or "").strip())
        link = html.unescape((item.findtext("link") or "").strip())  # some feeds double-encode "&" in query strings
        pub_date_raw = item.findtext("pubDate")
        description = item.findtext("description")
        if not title or not link:
            continue
        try:
            published_at = date_parser.parse(pub_date_raw).astimezone(timezone.utc).replace(tzinfo=None) if pub_date_raw else None
        except (ValueError, TypeError):
            published_at = None
        items.append({"title": title, "url": link, "description": description, "published_at": published_at})
    return items


def normalize_feed(name: str, xml_text: str, dedicated: bool) -> list[dict]:
    rows = []
    for entry in parse_items(xml_text):
        clean_description = _clean_text(entry["description"])
        haystack = f"{entry['title']} {clean_description or ''}"
        keywords = ["(dedicated LNG feed)"] if dedicated else _matched_keywords(haystack)
        if not keywords:
            continue  # general feed, no LNG-relevant keyword match - not our sector
        rows.append(
            {
                "title": entry["title"],
                "url": entry["url"],
                "source": name,
                "summary": _truncate(clean_description) if clean_description else None,
                "published_at": entry["published_at"] or datetime.utcnow(),
                "matched_keywords": ", ".join(keywords)[:128],
            }
        )
    return rows


def fetch_and_normalize() -> list[dict]:
    rows: list[dict] = []
    for name, url, dedicated in FEEDS:
        try:
            xml_text = fetch_feed(url)
            rows.extend(normalize_feed(name, xml_text, dedicated))
        except (requests.RequestException, ElementTree.ParseError) as exc:
            logger.warning("News feed fetch failed for %s (%s): %s", name, url, exc)
    return rows


def upsert_rows(session: Session, rows: list[dict]) -> int:
    if not rows:
        return 0
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    stmt = sqlite_insert(NewsArticle).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c != "url"}
    stmt = stmt.on_conflict_do_update(index_elements=["url"], set_=update_cols)
    session.execute(stmt)
    session.commit()
    return len(rows)


def prune_old(session: Session) -> int:
    cutoff = datetime.utcnow() - timedelta(days=_RETENTION_DAYS)
    result = session.query(NewsArticle).filter(NewsArticle.published_at < cutoff).delete()
    session.commit()
    return result


def run_ingest(session: Session) -> int:
    rows = fetch_and_normalize()
    count = upsert_rows(session, rows)
    prune_old(session)
    return count
