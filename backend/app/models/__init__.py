"""Database tables (SPEC §8)."""

import uuid

from sqlmodel import Field, SQLModel, UniqueConstraint

from app.timeutils import utc_now_iso


class User(SQLModel, table=True):
    __tablename__ = "users"

    id: str = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    email: str = Field(unique=True, index=True)
    password_hash: str
    is_demo: bool = False
    created_at: str = Field(default_factory=utc_now_iso)


class UserProfile(SQLModel, table=True):
    __tablename__ = "user_profiles"

    user_id: str = Field(primary_key=True, foreign_key="users.id", ondelete="CASCADE")
    display_name: str | None = None
    condition: str = "MS"  # MS | ALS | OTHER
    municipality: str | None = None
    latitude: float | None = None  # rounded to 2 decimals
    longitude: float | None = None
    timezone: str = "Europe/Madrid"
    ui_prefs: str = "{}"  # JSON
    updated_at: str = Field(default_factory=utc_now_iso)


class SymptomCatalog(SQLModel, table=True):
    __tablename__ = "symptom_catalog"

    code: str = Field(primary_key=True)
    label_key: str
    conditions: str  # JSON list, e.g. ["MS","ALS"]
    sort_order: int


class DailyCheckin(SQLModel, table=True):
    __tablename__ = "daily_checkins"
    __table_args__ = (UniqueConstraint("user_id", "date"),)

    id: int | None = Field(default=None, primary_key=True)
    user_id: str = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    date: str
    mode: str  # full | same_as_yesterday | minimal
    overall: int | None = None
    fatigue: int | None = None
    sleep_quality: int | None = None
    stress: int | None = None
    activity: int | None = None
    duration_ms: int | None = None
    tap_count: int | None = None
    first_saved_at: str = Field(default_factory=utc_now_iso)
    updated_at: str = Field(default_factory=utc_now_iso)


class CheckinSymptom(SQLModel, table=True):
    __tablename__ = "checkin_symptoms"

    checkin_id: int = Field(primary_key=True, foreign_key="daily_checkins.id", ondelete="CASCADE")
    symptom_code: str = Field(primary_key=True, foreign_key="symptom_catalog.code")


class RewardLedger(SQLModel, table=True):
    __tablename__ = "reward_ledger"

    user_id: str = Field(primary_key=True, foreign_key="users.id", ondelete="CASCADE")
    date: str = Field(primary_key=True)
    streak_days: int
    level: int
    amount_cents: int
    created_at: str = Field(default_factory=utc_now_iso)


class WeatherDaily(SQLModel, table=True):
    __tablename__ = "weather_daily"

    lat: float = Field(primary_key=True)
    lon: float = Field(primary_key=True)
    date: str = Field(primary_key=True)
    kind: str = Field(primary_key=True)  # observed | forecast
    temp_min: float | None = None
    temp_max: float | None = None
    temp_mean: float | None = None
    apparent_temp_max: float | None = None
    humidity_mean: float | None = None
    pressure_mean: float | None = None
    temp_max_delta: float | None = None
    pressure_delta: float | None = None
    abrupt_temp_change: bool | None = None
    pressure_drop: bool | None = None
    fetched_at: str = Field(default_factory=utc_now_iso)


class WearableWindow(SQLModel, table=True):
    """6 hours of wristband data summarised in the 99 model features (SPEC §4).

    Health data: never logged, deleted with the account or when `wearable` is revoked.
    """

    __tablename__ = "wearable_windows"

    id: int | None = Field(default=None, primary_key=True)
    user_id: str = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    window_end: str  # UTC ISO 8601; the window covers the 6 hours before it
    source: str = "demo_replay"  # demo_replay = simulated wristband (research dataset)
    features: str  # JSON {feature_name: value or null}
    fatigue_estimate: float  # model output, 1-10 scale
    created_at: str = Field(default_factory=utc_now_iso)


class Event(SQLModel, table=True):
    __tablename__ = "events"

    id: int | None = Field(default=None, primary_key=True)
    user_id: str = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    title: str
    event_type: str  # class | meetup | medical | therapy | other
    date: str
    start_time: str | None = None  # 'HH:MM'; None = all day
    duration_min: int | None = None
    status: str = "confirmed"  # confirmed | cancelled
    created_at: str = Field(default_factory=utc_now_iso)
    updated_at: str = Field(default_factory=utc_now_iso)


class AidApplication(SQLModel, table=True):
    __tablename__ = "aid_applications"

    id: int | None = Field(default=None, primary_key=True)
    user_id: str = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    aid_type: str
    title: str
    application_date: str
    resolution_date: str | None = None
    payment_start_date: str | None = None
    status: str  # submitted | in_review | granted | denied
    amount_granted_cents: int | None = None
    amount_period: str | None = None  # one_off | monthly | yearly
    retroactive_amount_cents: int | None = None
    created_at: str = Field(default_factory=utc_now_iso)
    updated_at: str = Field(default_factory=utc_now_iso)


class Expense(SQLModel, table=True):
    __tablename__ = "expenses"

    id: int | None = Field(default=None, primary_key=True)
    user_id: str = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    date: str
    amount_cents: int
    category: str
    description: str | None = None
    aid_application_id: int | None = Field(
        default=None, foreign_key="aid_applications.id", ondelete="SET NULL"
    )
    created_at: str = Field(default_factory=utc_now_iso)
    updated_at: str = Field(default_factory=utc_now_iso)


class ConsentRecord(SQLModel, table=True):
    """Append-only. The current consent is the last row per (user_id, scope)."""

    __tablename__ = "consent_records"

    id: int | None = Field(default=None, primary_key=True)
    user_id: str = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    scope: str
    granted: bool
    policy_version: str
    recorded_at: str = Field(default_factory=utc_now_iso)
