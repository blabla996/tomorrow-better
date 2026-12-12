"""Date and time helpers. Days are local 'YYYY-MM-DD'; timestamps are UTC ISO 8601."""

from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo


def utc_now() -> datetime:
    return datetime.now(UTC)


def utc_now_iso() -> str:
    return utc_now().isoformat(timespec="seconds")


def local_today(tz_name: str) -> date:
    return datetime.now(ZoneInfo(tz_name)).date()


def local_date_of(utc_iso: str, tz_name: str) -> date:
    """Local calendar day of a stored UTC timestamp."""
    return datetime.fromisoformat(utc_iso).astimezone(ZoneInfo(tz_name)).date()
