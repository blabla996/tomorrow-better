"""Daily check-in (SPEC §1)."""

import datetime as dt
import json
import random

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, col, delete, select

from app.consent import has_consent, require_consent
from app.db import get_session
from app.models import CheckinSymptom, DailyCheckin, SymptomCatalog, User
from app.queries import get_profile, refresh_streak, user_today
from app.schemas import CheckinIn, CheckinOut, CheckinSaved, StreakOut
from app.timeutils import utc_now_iso

router = APIRouter(tags=["checkins"])
essential = require_consent("essential")
THANKS_MESSAGES = 3
PREVIOUS_LOOKBACK_DAYS = 3


def to_out(session: Session, checkin: DailyCheckin) -> CheckinOut:
    codes = session.exec(
        select(CheckinSymptom.symptom_code).where(CheckinSymptom.checkin_id == checkin.id)
    ).all()
    return CheckinOut(
        date=dt.date.fromisoformat(checkin.date),
        mode=checkin.mode,  # type: ignore[arg-type]
        overall=checkin.overall,
        fatigue=checkin.fatigue,
        sleep_quality=checkin.sleep_quality,
        stress=checkin.stress,
        activity=checkin.activity,
        symptoms=list(codes),
    )


def find_checkin(session: Session, user_id: str, day: dt.date) -> DailyCheckin | None:
    return session.exec(
        select(DailyCheckin).where(
            DailyCheckin.user_id == user_id, DailyCheckin.date == day.isoformat()
        )
    ).first()


@router.get("/symptoms/catalog")
def symptom_catalog(user: User = Depends(essential), session: Session = Depends(get_session)):
    condition = get_profile(session, user.id).condition
    rows = session.exec(select(SymptomCatalog).order_by(col(SymptomCatalog.sort_order))).all()
    return [
        {"code": r.code, "label_key": r.label_key}
        for r in rows
        if condition == "OTHER" or condition in json.loads(r.conditions)
    ]


@router.get("/checkins", response_model=list[CheckinOut])
def list_checkins(
    date_from: dt.date = Query(alias="from"),
    date_to: dt.date = Query(alias="to"),
    user: User = Depends(essential),
    session: Session = Depends(get_session),
):
    rows = session.exec(
        select(DailyCheckin)
        .where(
            DailyCheckin.user_id == user.id,
            DailyCheckin.date >= date_from.isoformat(),
            DailyCheckin.date <= date_to.isoformat(),
        )
        .order_by(col(DailyCheckin.date))
    ).all()
    return [to_out(session, r) for r in rows]


@router.get("/checkins/previous", response_model=CheckinOut)
def previous_checkin(
    day: dt.date = Query(alias="date"),
    user: User = Depends(essential),
    session: Session = Depends(get_session),
):
    """Last full check-in of the 3 days before `date` (for «Igual que ayer»)."""
    start = day - dt.timedelta(days=PREVIOUS_LOOKBACK_DAYS)
    row = session.exec(
        select(DailyCheckin)
        .where(
            DailyCheckin.user_id == user.id,
            DailyCheckin.date >= start.isoformat(),
            DailyCheckin.date < day.isoformat(),
            DailyCheckin.mode != "minimal",
        )
        .order_by(col(DailyCheckin.date).desc())
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="no_previous_checkin")
    return to_out(session, row)


@router.get("/checkins/{day}", response_model=CheckinOut)
def get_checkin(
    day: dt.date, user: User = Depends(essential), session: Session = Depends(get_session)
):
    row = find_checkin(session, user.id, day)
    if row is None:
        raise HTTPException(status_code=404, detail="not_found")
    return to_out(session, row)


@router.put("/checkins/{day}", response_model=CheckinSaved)
def save_checkin(
    day: dt.date,
    body: CheckinIn,
    user: User = Depends(essential),
    session: Session = Depends(get_session),
):
    today = user_today(session, user)
    if day > today + dt.timedelta(days=1):  # +1 tolerates device/server timezone mismatch
        raise HTTPException(status_code=422, detail="date_in_future")

    if body.mode == "minimal":
        values: dict[str, int | None] = dict.fromkeys(
            ("overall", "fatigue", "sleep_quality", "stress", "activity")
        )
        symptoms: list[str] = []
    else:
        values = {
            "overall": body.overall,
            "fatigue": body.fatigue,
            "sleep_quality": body.sleep_quality,
            "stress": body.stress,
            "activity": body.activity,
        }
        if any(v is None for v in values.values()):
            raise HTTPException(status_code=422, detail="missing_answers")
        symptoms = sorted(set(body.symptoms))
        known = set(session.exec(select(SymptomCatalog.code)).all())
        if not set(symptoms) <= known:
            raise HTTPException(status_code=422, detail="unknown_symptom")

    checkin = find_checkin(session, user.id, day)
    if checkin is None:
        checkin = DailyCheckin(user_id=user.id, date=day.isoformat(), mode=body.mode)
    checkin.mode = body.mode
    for key, value in values.items():
        setattr(checkin, key, value)
    checkin.duration_ms = body.duration_ms
    checkin.tap_count = body.tap_count
    checkin.updated_at = utc_now_iso()
    session.add(checkin)
    session.commit()
    session.refresh(checkin)

    session.exec(delete(CheckinSymptom).where(col(CheckinSymptom.checkin_id) == checkin.id))
    for code in symptoms:
        session.add(CheckinSymptom(checkin_id=checkin.id, symptom_code=code))  # type: ignore[arg-type]
    session.commit()

    state, created = refresh_streak(session, user)
    reward = sum(e.amount_cents for e in created if e.date == day)
    message_key = (
        "checkin.thanks_hard"
        if body.mode == "minimal"
        else f"checkin.thanks.{random.randint(1, THANKS_MESSAGES)}"
    )
    return CheckinSaved(
        date=day,
        streak=StreakOut(
            streak_days=state.streak_days,
            level=state.level,
            grace_left=state.grace_left,
            next_level_at=state.next_level_at,
            registered_today=state.registered_today,
        ),
        reward_cents=reward,
        reward_enabled=has_consent(session, user.id, "reward_program"),
        message_key=message_key,
    )


@router.delete("/checkins/{day}")
def delete_checkin(
    day: dt.date, user: User = Depends(essential), session: Session = Depends(get_session)
):
    row = find_checkin(session, user.id, day)
    if row is None:
        raise HTTPException(status_code=404, detail="not_found")
    session.delete(row)
    session.commit()
    return {"ok": True}
