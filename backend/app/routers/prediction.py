"""Simulated wristband and tomorrow's fatigue risk (SPEC §4, §9).

Health data: no estimate, feature or check-in value is ever written to the logs.
"""

import datetime as dt
import json
import logging

from fastapi import APIRouter, Depends
from sqlmodel import Session, col, select

from app.config import settings
from app.consent import has_consent, require_consent
from app.db import get_session
from app.ml.hrv_model import load_model
from app.models import DailyCheckin, User, WearableWindow
from app.queries import get_profile
from app.routers.weather import load_days
from app.services.prediction import (
    DayData,
    TodayState,
    learn_sensitivities,
    predict_tomorrow,
)
from app.services.wearable import fatigue_band, is_recent, read_demo_file, replay_windows
from app.services.weather import DailyWeather
from app.timeutils import local_today, utc_now

router = APIRouter(tags=["prediction"])
log = logging.getLogger("mejorate.prediction")
wearable_consent = require_consent("wearable")
HISTORY_DAYS = 120


# ── Simulated wristband ─────────────────────────────────────────────


def _stored_windows(session: Session, user_id: str) -> list[WearableWindow]:
    return list(
        session.exec(
            select(WearableWindow)
            .where(WearableWindow.user_id == user_id)
            .order_by(col(WearableWindow.window_end))
        ).all()
    )


def sync_demo_wristband(session: Session, user: User, connect: bool = False) -> None:
    """Store the replayed windows that have "arrived" by now.

    Works like a wristband that syncs when the app opens: readings whose time has
    passed are added, with the base model's fatigue estimate. Does nothing if the
    user has not connected the wristband (unless `connect=True`).
    """
    stored = _stored_windows(session, user.id)
    if not stored and not connect:
        return
    profile = get_profile(session, user.id)
    windows = replay_windows(
        read_demo_file(settings.model_dir),
        today=local_today(profile.timezone),
        now=utc_now(),
        tz_name=profile.timezone,
    )
    known = {w.window_end for w in stored}
    new = [w for w in windows if w.window_end.isoformat(timespec="seconds") not in known]
    if not new:
        return
    estimates = load_model().predict([w.features for w in new])
    for window, estimate in zip(new, estimates, strict=True):
        session.add(
            WearableWindow(
                user_id=user.id,
                window_end=window.window_end.isoformat(timespec="seconds"),
                source="demo_replay",
                features=json.dumps(window.features),
                fatigue_estimate=estimate,
            )
        )
    session.commit()


def latest_reading(session: Session, user_id: str) -> WearableWindow | None:
    stored = _stored_windows(session, user_id)
    if not stored:
        return None
    latest = stored[-1]
    if not is_recent(dt.datetime.fromisoformat(latest.window_end), utc_now()):
        return None
    return latest


def wearable_status(session: Session, user: User) -> dict[str, object]:
    stored = _stored_windows(session, user.id)
    latest = latest_reading(session, user.id)
    return {
        "connected": bool(stored),
        "source": "demo" if stored else None,
        "readings": len(stored),
        "latest": (
            {
                "at": latest.window_end,
                "estimate": round(latest.fatigue_estimate, 1),
                "band": fatigue_band(latest.fatigue_estimate),
            }
            if latest
            else None
        ),
    }


@router.get("/wearable")
def get_wearable(user: User = Depends(wearable_consent), session: Session = Depends(get_session)):
    sync_demo_wristband(session, user)
    return wearable_status(session, user)


@router.post("/wearable/demo")
def connect_demo_wearable(
    user: User = Depends(wearable_consent), session: Session = Depends(get_session)
):
    """Connect the simulated wristband (replays real data from the research dataset)."""
    sync_demo_wristband(session, user, connect=True)
    log.info("wearable_connected source=demo_replay")
    return wearable_status(session, user)


def delete_wearable_data(session: Session, user_id: str) -> None:
    for window in _stored_windows(session, user_id):
        session.delete(window)
    session.commit()


@router.delete("/wearable")
def disconnect_wearable(
    user: User = Depends(require_consent("essential")), session: Session = Depends(get_session)
):
    """Disconnect the wristband and delete all its readings."""
    delete_wearable_data(session, user.id)
    log.info("wearable_disconnected")
    return wearable_status(session, user)


# ── Tomorrow's risk ─────────────────────────────────────────────────


@router.get("/prediction/tomorrow")
async def prediction_tomorrow(
    user: User = Depends(require_consent("essential")),
    session: Session = Depends(get_session),
):
    profile = get_profile(session, user.id)
    today = local_today(profile.timezone)
    tomorrow = today + dt.timedelta(days=1)

    # Weather (only with its consent and a municipality)
    weather: dict[dt.date, DailyWeather] = {}
    weather_ok = False
    if has_consent(session, user.id, "weather_location") and profile.latitude is not None:
        weather, _source, weather_ok = await load_days(session, user, profile)

    # Wristband (only with its consent)
    wearable_on = has_consent(session, user.id, "wearable")
    latest = None
    if wearable_on:
        sync_demo_wristband(session, user)
        latest = latest_reading(session, user.id)

    # Check-ins of the last months
    since = (today - dt.timedelta(days=HISTORY_DAYS)).isoformat()
    checkins = {
        c.date: c
        for c in session.exec(
            select(DailyCheckin).where(
                DailyCheckin.user_id == user.id, col(DailyCheckin.date) >= since
            )
        ).all()
    }

    history: list[DayData] = []
    for offset in range(HISTORY_DAYS, 0, -1):
        day = today - dt.timedelta(days=offset)
        c = checkins.get(day.isoformat())
        history.append(
            DayData(
                date=day,
                fatigue=c.fatigue if c else None,
                minimal=bool(c and c.mode == "minimal"),
                activity=c.activity if c else None,
                weather=weather.get(day),
            )
        )
    sensitivities = learn_sensitivities(history)

    today_checkin = checkins.get(today.isoformat())
    state = TodayState(
        wearable_estimate=latest.fatigue_estimate if latest else None,
        wearable_at=latest.window_end if latest else None,
        checkin_fatigue=today_checkin.fatigue if today_checkin else None,
        checkin_minimal=bool(today_checkin and today_checkin.mode == "minimal"),
    )
    result = predict_tomorrow(
        state,
        tomorrow_weather=weather.get(tomorrow),
        today_activity=today_checkin.activity if today_checkin else None,
        sensitivities=sensitivities,
    )
    return {
        "date": tomorrow.isoformat(),
        "level": result.level,
        "has_today_data": result.has_today_data,
        "reasons": [{"code": r.code, "params": r.params} for r in result.reasons],
        "learned": [
            {
                "factor": s.factor,
                "exposed_days": s.exposed_days,
                "exposed_hard": s.exposed_hard,
                "other_days": s.other_days,
                "other_hard": s.other_hard,
            }
            for s in result.learned
        ],
        "sources": {
            "wearable": "demo" if latest else None,
            "wearable_consent": wearable_on,
            "weather": weather_ok and tomorrow in weather,
            "days_with_checkin": sum(1 for d in history if d.fatigue is not None or d.minimal),
        },
    }
