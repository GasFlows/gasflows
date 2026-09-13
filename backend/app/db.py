from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import DATABASE_URL

# This app writes from several sources that can genuinely overlap in time -
# APScheduler jobs on their own threads, the AIS ingestor's 20s flush loop,
# and FastAPI request handlers - all against one SQLite file. Without this,
# two writers landing close together (confirmed in production: a scheduled
# job's run colliding with that same job's one-shot startup run seconds
# apart, right after a fresh deploy) raise "database is locked" immediately,
# since SQLite's default busy behavior is to fail fast rather than wait.
# WAL mode lets readers proceed without blocking on a writer at all, and the
# busy_timeout makes a genuine writer-vs-writer collision retry for a while
# instead of erroring out - both are the standard fix for this, not
# something specific to this app's structure.
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False, "timeout": 30})


@event.listens_for(engine, "connect")
def _set_sqlite_pragmas(dbapi_connection, _record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA busy_timeout=30000")
    cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_session() -> Session:
    return SessionLocal()


def _add_missing_columns() -> None:
    """No migration framework here (SQLite, single-file dev DB) - this adds
    any model column that doesn't exist yet on an existing table, so adding
    a nullable column to a model doesn't require deleting the DB (and losing
    accumulated AIS/port-visit history, which can take days to rebuild)."""
    inspector = inspect(engine)
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if not inspector.has_table(table.name):
                continue
            existing_cols = {c["name"] for c in inspector.get_columns(table.name)}
            for column in table.columns:
                if column.name in existing_cols:
                    continue
                col_type = column.type.compile(engine.dialect)
                conn.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN "{column.name}" {col_type}'))


def init_db() -> None:
    from app import models  # noqa: F401  (ensure models are registered)

    Base.metadata.create_all(bind=engine)
    _add_missing_columns()
