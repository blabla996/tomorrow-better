"""Create (or recreate) the demo account used in the hackathon demo (SPEC §11, step 8).

Run from the backend folder:  uv run python -m scripts.seed_demo
"""

import json
import random
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlmodel import Session, select

from app.config import settings
from app.db import engine, init_db
from app.models import (
    AidApplication,
    CheckinSymptom,
    ConsentRecord,
    DailyCheckin,
    Event,
    Expense,
    User,
    UserProfile,
)
from app.queries import refresh_streak
from app.routers.prediction import sync_demo_wristband
from app.security import hash_password
from app.services.weather import DEMO_RISE_OFFSETS

TZ = "Europe/Madrid"
HISTORY_DAYS = 400  # more than a year: Lucía is in level 2 (2 € per day)
PERSONAL_SYMPTOMS = ["tingling", "balance", "cognitive"]
# Days with a temperature rise (demo weather) where Lucía still felt fine: 2 of 8.
# On the other 6 she had a hard day, so the prediction learns "rises -> more fatigue".
CALM_RISE_OFFSETS = (-41, -19)


def at_local(day: date, hour: int) -> str:
    """UTC ISO timestamp for a local day and hour."""
    local = datetime.combine(day, time(hour, 0), tzinfo=ZoneInfo(TZ))
    return local.astimezone(ZoneInfo("UTC")).isoformat(timespec="seconds")


def seed() -> None:
    init_db()
    rng = random.Random(42)
    today = datetime.now(ZoneInfo(TZ)).date()

    with Session(engine) as session:
        old = session.exec(select(User).where(User.email == settings.demo_email)).first()
        if old:
            session.delete(old)  # cascades to all their rows
            session.commit()

        user = User(
            email=settings.demo_email,
            password_hash=hash_password(settings.demo_password),
            is_demo=True,
        )
        session.add(user)
        session.flush()  # insert the user before rows that reference it
        session.add(
            UserProfile(
                user_id=user.id,
                display_name="Lucía",
                condition="MS",
                municipality="Sevilla",
                latitude=37.39,
                longitude=-5.99,
                timezone=TZ,
                ui_prefs=json.dumps({"onboarded": True}),
            )
        )
        for scope, granted in (
            ("essential", True),
            ("weather_location", True),
            ("wearable", True),
            ("reward_program", True),
            ("research_anonymized", False),
        ):
            session.add(
                ConsentRecord(
                    user_id=user.id,
                    scope=scope,
                    granted=granted,
                    policy_version=settings.policy_version,
                    recorded_at=at_local(today - timedelta(days=HISTORY_DAYS + 1), 19),
                )
            )
        session.commit()

        # ── Check-ins: the last 400 days, today left empty for the live demo ──
        previous: DailyCheckin | None = None
        for offset in range(HISTORY_DAYS, 0, -1):
            day = today - timedelta(days=offset)
            roll = rng.random()
            if -offset in DEMO_RISE_OFFSETS:
                hard = -offset not in CALM_RISE_OFFSETS
                checkin = DailyCheckin(
                    user_id=user.id,
                    date=day.isoformat(),
                    mode="full",
                    overall=2 if hard else 4,
                    fatigue=rng.choice([3, 4]) if hard else 1,
                    sleep_quality=rng.choice([1, 2]) if hard else 3,
                    stress=2,
                    activity=rng.choice([0, 1]) if hard else 2,
                )
            elif roll < 0.05:
                checkin = DailyCheckin(user_id=user.id, date=day.isoformat(), mode="minimal")
            elif roll < 0.15 and previous is not None and previous.mode != "minimal":
                checkin = DailyCheckin(
                    user_id=user.id,
                    date=day.isoformat(),
                    mode="same_as_yesterday",
                    overall=previous.overall,
                    fatigue=previous.fatigue,
                    sleep_quality=previous.sleep_quality,
                    stress=previous.stress,
                    activity=previous.activity,
                )
            else:
                overall = rng.choice([2, 3, 3, 4, 4, 4, 5])
                checkin = DailyCheckin(
                    user_id=user.id,
                    date=day.isoformat(),
                    mode="full",
                    overall=overall,
                    fatigue=max(0, min(4, 5 - overall + rng.choice([-1, 0, 0, 1]))),
                    sleep_quality=rng.choice([1, 2, 2, 3, 3]),
                    stress=rng.choice([1, 1, 2, 2, 3]),
                    activity=rng.choice([0, 1, 1, 2, 2, 3]),
                )
            checkin.first_saved_at = at_local(day, 20)
            checkin.updated_at = checkin.first_saved_at
            checkin.duration_ms = rng.randint(9000, 28000)
            checkin.tap_count = 1 if checkin.mode == "minimal" else rng.randint(2, 8)
            session.add(checkin)
            session.commit()
            session.refresh(checkin)
            if checkin.mode != "minimal":
                for code in PERSONAL_SYMPTOMS:
                    if rng.random() < (0.5 if (checkin.overall or 3) <= 2 else 0.2):
                        session.add(CheckinSymptom(checkin_id=checkin.id, symptom_code=code))  # type: ignore[arg-type]
            session.commit()
            previous = checkin

        refresh_streak(session, user, backfill=True)

        # ── Simulated wristband (real data of a person with MS, research dataset) ──
        sync_demo_wristband(session, user, connect=True)

        # ── Agenda ──
        tomorrow = today + timedelta(days=1)
        for title, kind, day, start, minutes in (
            ("Clase de pilates", "class", tomorrow, "10:00", 60),
            ("Comida con Marta", "meetup", tomorrow, "14:00", 90),
            ("Fisioterapia", "therapy", tomorrow, "18:00", 60),
            ("Consulta con la neuróloga", "medical", today + timedelta(days=3), "11:00", 30),
            ("Cine con amigos", "meetup", today + timedelta(days=5), "20:00", 120),
        ):
            session.add(
                Event(
                    user_id=user.id,
                    title=title,
                    event_type=kind,
                    date=day.isoformat(),
                    start_time=start,
                    duration_min=minutes,
                )
            )

        # ── Aid applications and expenses ──
        dependency = AidApplication(
            user_id=user.id,
            aid_type="dependency",
            title="Ley de Dependencia",
            application_date=(today - timedelta(days=412)).isoformat(),
            status="in_review",
        )
        disability = AidApplication(
            user_id=user.id,
            aid_type="disability_certificate",
            title="Grado de discapacidad",
            application_date=(today - timedelta(days=700)).isoformat(),
            resolution_date=(today - timedelta(days=430)).isoformat(),
            payment_start_date=(today - timedelta(days=430)).isoformat(),
            status="granted",
            retroactive_amount_cents=0,
        )
        session.add(dependency)
        session.add(disability)
        session.commit()
        session.refresh(dependency)
        session.refresh(disability)

        # Weekly physiotherapy (45 €) since 6 weeks before applying for dependency.
        day = date.fromisoformat(dependency.application_date) - timedelta(weeks=6)
        while day <= today:
            session.add(
                Expense(
                    user_id=user.id,
                    date=day.isoformat(),
                    amount_cents=4500,
                    category="physiotherapy",
                    description="Sesión semanal",
                    aid_application_id=dependency.id,
                )
            )
            day += timedelta(weeks=1)

        session.add(
            Expense(
                user_id=user.id,
                date=(today - timedelta(days=520)).isoformat(),
                amount_cents=32000,
                category="assistive_products",
                description="Andador",
                aid_application_id=disability.id,
            )
        )
        for month_back in range(12):
            month_day = (today.replace(day=5) - timedelta(days=30 * month_back)).replace(day=5)
            session.add(
                Expense(
                    user_id=user.id,
                    date=month_day.isoformat(),
                    amount_cents=3000,
                    category="transport",
                    description="Taxi al hospital",
                )
            )
            session.add(
                Expense(
                    user_id=user.id,
                    date=(month_day + timedelta(days=10)).isoformat(),
                    amount_cents=2500 + rng.randint(0, 1500),
                    category="medication_uncovered",
                )
            )
        session.add(
            Expense(
                user_id=user.id,
                date=(today - timedelta(days=200)).isoformat(),
                amount_cents=120000,
                category="home_adaptation",
                description="Barras en el baño",
            )
        )
        session.commit()

    print(f"Demo user ready: {settings.demo_email} / {settings.demo_password}")  # noqa: T201


if __name__ == "__main__":
    seed()
