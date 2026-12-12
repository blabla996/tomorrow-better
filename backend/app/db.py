"""Database engine, session dependency and initial setup."""

from collections.abc import Iterator

from sqlalchemy import event
from sqlmodel import Session, SQLModel, create_engine, select

from app.config import DATA_DIR, settings

engine = create_engine(settings.database_url, connect_args={"check_same_thread": False})


@event.listens_for(engine, "connect")
def _sqlite_pragmas(dbapi_connection, _record) -> None:  # type: ignore[no-untyped-def]
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.close()


# (code, i18n key, conditions, sort order) — SPEC §1.2
SYMPTOMS: list[tuple[str, list[str]]] = [
    ("tingling", ["MS", "ALS"]),
    ("vision", ["MS"]),
    ("balance", ["MS"]),
    ("weakness", ["MS", "ALS"]),
    ("spasticity", ["MS", "ALS"]),
    ("pain", ["MS", "ALS"]),
    ("bladder", ["MS"]),
    ("cognitive", ["MS"]),
    ("mood", ["MS", "ALS"]),
    ("fever", ["MS", "ALS"]),
]


def init_db() -> None:
    """Create tables and the symptom catalog if they do not exist."""
    import json

    from app import models  # noqa: F401  (registers the tables)
    from app.models import SymptomCatalog

    if settings.database_url.startswith("sqlite:///") and ":memory:" not in settings.database_url:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
    SQLModel.metadata.create_all(engine)

    with Session(engine) as session:
        existing = set(session.exec(select(SymptomCatalog.code)).all())
        for order, (code, conditions) in enumerate(SYMPTOMS):
            if code not in existing:
                session.add(
                    SymptomCatalog(
                        code=code,
                        label_key=f"symptom.{code}",
                        conditions=json.dumps(conditions),
                        sort_order=order,
                    )
                )
        session.commit()


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session
