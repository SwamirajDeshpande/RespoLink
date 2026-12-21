"""
Database engine and sessions (SQLAlchemy).

The connection string comes from settings.DATABASE_URL (environment variable
DATABASE_URL). Examples:
    sqlite:///network.sqlite3                      (default, local file)
    postgresql+psycopg://user:pass@localhost/routes
    mysql+pymysql://user:pass@localhost/routes
"""

from __future__ import annotations

from contextlib import contextmanager
from typing import Iterator

from sqlalchemy import create_engine, event, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from .models import Base, Location

_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None


def configure(database_url: str, auto_seed: bool = False) -> Engine:
    """Create the engine, create missing tables and optionally seed demo data."""
    global _engine, _session_factory

    kwargs: dict = {}
    if database_url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
        if database_url in ("sqlite://", "sqlite:///:memory:"):
            kwargs["poolclass"] = StaticPool  # one shared in-memory DB (tests)

    engine = create_engine(database_url, **kwargs)

    if engine.dialect.name == "sqlite":
        # SQLite only enforces FOREIGN KEY constraints when asked to.
        @event.listens_for(engine, "connect")
        def _enable_sqlite_foreign_keys(dbapi_connection, _record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    if _engine is not None:
        _engine.dispose()
    _engine = engine
    _session_factory = sessionmaker(bind=engine, expire_on_commit=False)
    Base.metadata.create_all(engine)

    if auto_seed:
        from .seed_data import seed_database

        with session_scope() as session:
            if session.scalars(select(Location).limit(1)).first() is None:
                seed_database(session)
    return engine


def _ensure_configured() -> None:
    if _session_factory is None:
        from django.conf import settings

        configure(settings.DATABASE_URL, auto_seed=settings.AUTO_SEED_DEMO_DATA)


@contextmanager
def session_scope() -> Iterator[Session]:
    """Open a session, commit on success, roll back on error."""
    _ensure_configured()
    assert _session_factory is not None
    session = _session_factory()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
