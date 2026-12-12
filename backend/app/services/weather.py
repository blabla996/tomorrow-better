"""Weather from Open-Meteo (SPEC §3).

Pure functions (aggregation, alerts, demo scenario) plus two small HTTP helpers.
Only coordinates rounded to 2 decimals are ever sent; never any user identifier.
"""

import asyncio
from dataclasses import asdict, dataclass
from datetime import date, timedelta
from statistics import mean

import httpx

ABRUPT_TEMP_DELTA_C = 5.0
PRESSURE_DROP_HPA = -6.0
HEAT_TEMP_C = 30.0

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
HOURLY_VARS = "temperature_2m,apparent_temperature,relative_humidity_2m,surface_pressure"


def round_coord(value: float) -> float:
    return round(value, 2)


@dataclass
class DailyWeather:
    date: date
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

    def as_dict(self) -> dict[str, object]:
        data = asdict(self)
        data["date"] = self.date.isoformat()
        return data


def _r1(value: float | None) -> float | None:
    return None if value is None else round(value, 1)


def _clean(values: list[float | None]) -> list[float]:
    return [v for v in values if v is not None]


def add_deltas(days: list[DailyWeather]) -> list[DailyWeather]:
    """Fill the day-over-day deltas and flags. `days` must be sorted by date."""
    previous: DailyWeather | None = None
    for day in days:
        if previous is not None and previous.date == day.date - timedelta(days=1):
            if day.temp_max is not None and previous.temp_max is not None:
                day.temp_max_delta = _r1(day.temp_max - previous.temp_max)
                day.abrupt_temp_change = abs(day.temp_max_delta or 0) >= ABRUPT_TEMP_DELTA_C
            if day.pressure_mean is not None and previous.pressure_mean is not None:
                day.pressure_delta = _r1(day.pressure_mean - previous.pressure_mean)
                day.pressure_drop = (day.pressure_delta or 0) <= PRESSURE_DROP_HPA
        previous = day
    return days


def aggregate_hourly(payload: dict) -> list[DailyWeather]:
    """Turn the Open-Meteo hourly response (local time, timezone=auto) into daily rows."""
    hourly = payload["hourly"]
    buckets: dict[str, dict[str, list[float | None]]] = {}
    for i, timestamp in enumerate(hourly["time"]):
        day_key = timestamp[:10]
        bucket = buckets.setdefault(day_key, {"t": [], "a": [], "h": [], "p": []})
        bucket["t"].append(hourly["temperature_2m"][i])
        bucket["a"].append(hourly["apparent_temperature"][i])
        bucket["h"].append(hourly["relative_humidity_2m"][i])
        bucket["p"].append(hourly["surface_pressure"][i])

    days: list[DailyWeather] = []
    for day_key in sorted(buckets):
        b = {k: _clean(v) for k, v in buckets[day_key].items()}
        if not b["t"]:
            continue
        days.append(
            DailyWeather(
                date=date.fromisoformat(day_key),
                temp_min=_r1(min(b["t"])),
                temp_max=_r1(max(b["t"])),
                temp_mean=_r1(mean(b["t"])),
                apparent_temp_max=_r1(max(b["a"])) if b["a"] else None,
                humidity_mean=_r1(mean(b["h"])) if b["h"] else None,
                pressure_mean=_r1(mean(b["p"])) if b["p"] else None,
            )
        )
    return add_deltas(days)


def build_alerts(tomorrow: DailyWeather | None) -> list[dict[str, object]]:
    """Plain weather facts for the "Mañana" screen. Not health predictions."""
    if tomorrow is None:
        return []
    alerts: list[dict[str, object]] = []
    delta = tomorrow.temp_max_delta
    if delta is not None and delta >= ABRUPT_TEMP_DELTA_C:
        alerts.append({"code": "temp_up", "value": round(delta)})
    if delta is not None and delta <= -ABRUPT_TEMP_DELTA_C:
        alerts.append({"code": "temp_down", "value": round(abs(delta))})
    if tomorrow.pressure_drop:
        alerts.append({"code": "pressure_drop", "value": round(abs(tomorrow.pressure_delta or 0))})
    if tomorrow.temp_max is not None and tomorrow.temp_max >= HEAT_TEMP_C:
        alerts.append({"code": "heat", "value": round(tomorrow.temp_max)})
    return alerts


DEMO_HISTORY_DAYS = 62
# Past days (offsets from today) with a temperature rise of about +7 °C in the demo.
# scripts/seed_demo.py gives Lucía more fatigue on most of them, so the personal layer
# of the prediction (SPEC §4) finds the pattern.
DEMO_RISE_OFFSETS = (-55, -48, -41, -33, -26, -19, -12, -5)


def demo_temp_max(offset: int) -> float:
    if offset == 1:
        return 24.0  # tomorrow: +8 °C
    if offset == 2:
        return 25.0
    for rise in DEMO_RISE_OFFSETS:
        since = offset - rise
        if 0 <= since <= 2:
            return 23.0 - since * 2.5  # rise, then back down slowly (no abrupt drop)
    return 16.0 + (offset % 2) * 0.5


def demo_scenario(today: date) -> list[DailyWeather]:
    """Fixed weather for the demo user: two calm months with some rises, +8 °C tomorrow."""
    days: list[DailyWeather] = []
    for offset in range(-DEMO_HISTORY_DAYS, 3):
        d = today + timedelta(days=offset)
        t_max = demo_temp_max(offset)
        days.append(
            DailyWeather(
                date=d,
                temp_min=t_max - 9,
                temp_max=t_max,
                temp_mean=t_max - 4.5,
                apparent_temp_max=t_max + 1,
                humidity_mean=62.0,
                pressure_mean=1016.0 - (3.0 if offset >= 1 else 0.0),
            )
        )
    return add_deltas(days)


async def fetch_forecast(lat: float, lon: float) -> dict:
    params = {
        "latitude": f"{round_coord(lat):.2f}",
        "longitude": f"{round_coord(lon):.2f}",
        "hourly": HOURLY_VARS,
        "past_days": 7,
        "forecast_days": 3,
        "timezone": "auto",
    }
    last_error: Exception | None = None
    async with httpx.AsyncClient(timeout=8.0) as client:
        for attempt in range(3):
            try:
                response = await client.get(FORECAST_URL, params=params)
                response.raise_for_status()
                return response.json()
            except httpx.HTTPError as exc:
                last_error = exc
                await asyncio.sleep(0.5 * (2**attempt))
    raise RuntimeError("weather_unavailable") from last_error


async def search_municipality(query: str) -> list[dict[str, object]]:
    params = {"name": query, "count": 5, "language": "es", "countryCode": "ES"}
    async with httpx.AsyncClient(timeout=8.0) as client:
        response = await client.get(GEOCODING_URL, params=params)
        response.raise_for_status()
        results = response.json().get("results") or []
    return [
        {
            "name": r.get("name"),
            "province": r.get("admin2") or r.get("admin1"),
            "region": r.get("admin1"),
            "latitude": round_coord(r["latitude"]),
            "longitude": round_coord(r["longitude"]),
        }
        for r in results
    ]
