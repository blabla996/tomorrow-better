"""Weather for the user's municipality (SPEC §3)."""

import datetime as dt
import logging

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, select

from app.config import settings
from app.consent import require_consent
from app.db import get_session
from app.models import User, UserProfile, WeatherDaily
from app.queries import get_profile
from app.services.weather import (
    DailyWeather,
    aggregate_hourly,
    build_alerts,
    demo_scenario,
    fetch_forecast,
    search_municipality,
)
from app.timeutils import local_today, utc_now, utc_now_iso

router = APIRouter(tags=["weather"])
log = logging.getLogger("mejorate.weather")
weather_consent = require_consent("weather_location")
CACHE_HOURS = 3


@router.get("/geo/search")
async def geo_search(
    q: str = Query(min_length=2, max_length=80), _: User = Depends(weather_consent)
):
    try:
        return await search_municipality(q)
    except Exception as exc:
        log.warning("geocoding_failed")
        raise HTTPException(status_code=503, detail="geocoding_unavailable") from exc


def _row_to_daily(row: WeatherDaily) -> DailyWeather:
    return DailyWeather(
        date=dt.date.fromisoformat(row.date),
        temp_min=row.temp_min,
        temp_max=row.temp_max,
        temp_mean=row.temp_mean,
        apparent_temp_max=row.apparent_temp_max,
        humidity_mean=row.humidity_mean,
        pressure_mean=row.pressure_mean,
        temp_max_delta=row.temp_max_delta,
        pressure_delta=row.pressure_delta,
        abrupt_temp_change=row.abrupt_temp_change,
        pressure_drop=row.pressure_drop,
    )


def _cached_days(session: Session, lat: float, lon: float) -> dict[dt.date, DailyWeather]:
    """Latest row per date for this location (observed wins over forecast)."""
    rows = session.exec(
        select(WeatherDaily).where(WeatherDaily.lat == lat, WeatherDaily.lon == lon)
    ).all()
    days: dict[dt.date, DailyWeather] = {}
    for row in sorted(rows, key=lambda r: r.kind != "observed"):  # observed first
        days.setdefault(dt.date.fromisoformat(row.date), _row_to_daily(row))
    return days


def _is_fresh(session: Session, lat: float, lon: float, tomorrow: dt.date) -> bool:
    row = session.exec(
        select(WeatherDaily).where(
            WeatherDaily.lat == lat,
            WeatherDaily.lon == lon,
            WeatherDaily.date == tomorrow.isoformat(),
            WeatherDaily.kind == "forecast",
        )
    ).first()
    if row is None:
        return False
    age = utc_now() - dt.datetime.fromisoformat(row.fetched_at)
    return age < dt.timedelta(hours=CACHE_HOURS)


async def ensure_weather(session: Session, profile: UserProfile, today: dt.date) -> bool:
    """Make sure the cache has fresh data. Returns False if Open-Meteo is unreachable."""
    lat, lon = profile.latitude, profile.longitude
    assert lat is not None and lon is not None
    if _is_fresh(session, lat, lon, today + dt.timedelta(days=1)):
        return True
    try:
        payload = await fetch_forecast(lat, lon)
    except RuntimeError:
        log.warning("weather_fetch_failed")
        return False
    fetched_at = utc_now_iso()
    for day in aggregate_hourly(payload):
        values = day.as_dict()  # includes "date" as 'YYYY-MM-DD'
        values.update(
            lat=lat,
            lon=lon,
            kind="observed" if day.date < today else "forecast",
            fetched_at=fetched_at,
        )
        session.merge(WeatherDaily(**values))
    session.commit()
    return True


async def load_days(
    session: Session, user: User, profile: UserProfile
) -> tuple[dict[dt.date, DailyWeather], str, bool]:
    today = local_today(profile.timezone)
    if user.is_demo and settings.demo_weather:
        return {d.date: d for d in demo_scenario(today)}, "demo", True
    ok = await ensure_weather(session, profile, today)
    return _cached_days(session, profile.latitude, profile.longitude), "open-meteo", ok  # type: ignore[arg-type]


@router.get("/weather/tomorrow")
async def weather_tomorrow(
    user: User = Depends(weather_consent), session: Session = Depends(get_session)
):
    profile = get_profile(session, user.id)
    if profile.latitude is None or profile.longitude is None:
        return {"available": False, "reason": "no_location", "municipality": None}
    days, source, fresh = await load_days(session, user, profile)
    today = local_today(profile.timezone)
    today_w = days.get(today)
    tomorrow_w = days.get(today + dt.timedelta(days=1))
    if tomorrow_w is None:
        return {"available": False, "reason": "unavailable", "municipality": profile.municipality}
    return {
        "available": True,
        "fresh": fresh,
        "source": source,
        "municipality": profile.municipality,
        "today": today_w.as_dict() if today_w else None,
        "tomorrow": tomorrow_w.as_dict(),
        "alerts": build_alerts(tomorrow_w),
    }


@router.get("/weather")
async def weather_range(
    date_from: dt.date = Query(alias="from"),
    date_to: dt.date = Query(alias="to"),
    user: User = Depends(weather_consent),
    session: Session = Depends(get_session),
):
    profile = get_profile(session, user.id)
    if profile.latitude is None:
        return []
    days, _, _ = await load_days(session, user, profile)
    return [d.as_dict() for day, d in sorted(days.items()) if date_from <= day <= date_to]
