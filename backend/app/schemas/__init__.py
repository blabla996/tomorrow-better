"""Request/response models (Pydantic). Kept in one file because the MVP is small."""

import datetime as dt
from typing import Literal

from pydantic import BaseModel, Field, field_validator

# ── Auth / profile ───────────────────────────────────────────────────


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=8, max_length=200)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        value = value.strip().lower()
        if "@" not in value or value.startswith("@") or value.endswith("@"):
            raise ValueError("invalid_email")
        return value


Condition = Literal["MS", "ALS", "OTHER"]


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=60)
    condition: Condition | None = None
    ui_prefs: dict[str, object] | None = None


class LocationUpdate(BaseModel):
    municipality: str = Field(min_length=1, max_length=120)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class ConsentUpdate(BaseModel):
    granted: bool


# ── Check-ins ───────────────────────────────────────────────────────

CheckinMode = Literal["full", "same_as_yesterday", "minimal"]


class CheckinIn(BaseModel):
    mode: CheckinMode
    overall: int | None = Field(default=None, ge=1, le=5)
    fatigue: int | None = Field(default=None, ge=0, le=4)
    sleep_quality: int | None = Field(default=None, ge=1, le=3)
    stress: int | None = Field(default=None, ge=1, le=3)
    activity: int | None = Field(default=None, ge=0, le=3)
    symptoms: list[str] = Field(default_factory=list, max_length=20)
    duration_ms: int | None = Field(default=None, ge=0)
    tap_count: int | None = Field(default=None, ge=0)


class CheckinOut(BaseModel):
    date: dt.date
    mode: CheckinMode
    overall: int | None
    fatigue: int | None
    sleep_quality: int | None
    stress: int | None
    activity: int | None
    symptoms: list[str]


class StreakOut(BaseModel):
    streak_days: int
    level: int
    grace_left: int
    next_level_at: int | None
    registered_today: bool


class CheckinSaved(BaseModel):
    date: dt.date
    streak: StreakOut
    reward_cents: int
    reward_enabled: bool
    message_key: str


# ── Agenda ──────────────────────────────────────────────────────────

EventType = Literal["class", "meetup", "medical", "therapy", "other"]
EventStatus = Literal["confirmed", "cancelled"]
TIME_PATTERN = r"^([01]\d|2[0-3]):[0-5]\d$"


class EventIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    event_type: EventType
    date: dt.date
    start_time: str | None = Field(default=None, pattern=TIME_PATTERN)
    duration_min: int | None = Field(default=None, ge=5, le=24 * 60)


class EventPatch(BaseModel):
    date: dt.date | None = None
    status: EventStatus | None = None


class EventOut(BaseModel):
    id: int
    title: str
    event_type: EventType
    date: dt.date
    start_time: str | None
    duration_min: int | None
    status: EventStatus


# ── Costs ───────────────────────────────────────────────────────────

ExpenseCategory = Literal[
    "physiotherapy",
    "speech_therapy",
    "psychology",
    "transport",
    "home_adaptation",
    "assistive_products",
    "medication_uncovered",
    "professional_care",
    "other",
]
AidType = Literal[
    "disability_certificate",
    "dependency",
    "regional_aid",
    "municipal_aid",
    "work_incapacity",
    "other",
]
AidStatus = Literal["submitted", "in_review", "granted", "denied"]
AmountPeriod = Literal["one_off", "monthly", "yearly"]


class ExpenseIn(BaseModel):
    date: dt.date
    amount_cents: int = Field(gt=0, le=100_000_000)
    category: ExpenseCategory
    description: str | None = Field(default=None, max_length=200)
    aid_application_id: int | None = None


class ExpenseOut(ExpenseIn):
    id: int


class AidIn(BaseModel):
    aid_type: AidType
    title: str = Field(min_length=1, max_length=120)
    application_date: dt.date
    resolution_date: dt.date | None = None
    payment_start_date: dt.date | None = None
    status: AidStatus
    amount_granted_cents: int | None = Field(default=None, ge=0)
    amount_period: AmountPeriod | None = None
    retroactive_amount_cents: int | None = Field(default=None, ge=0)


class AidMetricsOut(BaseModel):
    wait_end: dt.date
    wait_days: int
    is_waiting: bool
    cost_before_application_cents: int
    cost_during_wait_cents: int
    cost_before_aid_cents: int
    net_cost_cents: int
    linked_expenses: int


class AidOut(AidIn):
    id: int
    metrics: AidMetricsOut
