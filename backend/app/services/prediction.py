"""Tomorrow's fatigue risk and its reasons (SPEC §4). Pure functions, no database.

Three pieces, each doing what it does well:
1. Base model (app/ml/hrv_model.py): today's fatigue estimated from the wristband.
2. Personal layer (here): counts in the user's own history how often a "hard day"
   (fatigue "Mucha" or "Agotador/a", or "Hoy no tengo fuerzas") came with each factor
   (temperature rise, heat, pressure drop...) compared with the other days.
3. Combination (here): start from how the user is today and add one level for each
   factor expected tomorrow that, in their data, tends to go with hard days.

Language is associative ("en tus datos, ... suele ir seguido de ..."), never causal,
and there is no medical advice.
"""

from dataclasses import dataclass, field
from datetime import date, timedelta

from app.services.wearable import fatigue_band
from app.services.weather import ABRUPT_TEMP_DELTA_C, HEAT_TEMP_C, DailyWeather

HARD_DAY_FATIGUE = 3  # 3 = «Mucha», 4 = «Agotador/a» (SPEC §1.1)
INTENSE_ACTIVITY = 3  # «Intensa»
MIN_EXPOSED_DAYS = 5  # fewer days with the factor: "aún no lo sabemos"
MIN_RATE_DIFFERENCE = 0.25  # hard days must be 25 points more frequent with the factor
MIN_EXPOSED_RATE = 0.5  # ... and happen at least half of the times

LEVELS = ("very_low", "low", "medium", "high", "very_high")  # score 0..4
FACTORS = ("temp_rise", "temp_drop", "heat", "pressure_drop", "intense_activity")
BAND_SCORE = {band: score for score, band in enumerate(LEVELS)}


@dataclass
class DayData:
    """What we know about one past day."""

    date: date
    fatigue: int | None = None  # 0-4, None when not answered
    minimal: bool = False  # «Hoy no tengo fuerzas»
    activity: int | None = None  # 0-3
    weather: DailyWeather | None = None


@dataclass
class Sensitivity:
    factor: str
    exposed_days: int = 0
    exposed_hard: int = 0
    other_days: int = 0
    other_hard: int = 0
    status: str = "not_enough_data"  # sensitive | not_sensitive | not_enough_data


@dataclass
class TodayState:
    wearable_estimate: float | None = None  # 1-10, latest reading of the last 24 h
    wearable_at: str | None = None  # UTC ISO end of that reading
    checkin_fatigue: int | None = None  # 0-4
    checkin_minimal: bool = False


@dataclass
class Reason:
    code: str
    params: dict[str, object] = field(default_factory=dict)


@dataclass
class Prediction:
    level: str  # very_low | low | medium | high | very_high
    reasons: list[Reason]
    learned: list[Sensitivity]  # factors the user is sensitive to (for "Lo que vemos")
    has_today_data: bool


def is_hard_day(day: DayData) -> bool | None:
    """True/False, or None when the day has no fatigue information."""
    if day.minimal:
        return True
    if day.fatigue is None:
        return None
    return day.fatigue >= HARD_DAY_FATIGUE


def day_factors(weather: DailyWeather | None, activity_day_before: int | None) -> dict[str, int]:
    """Factors present on a day, with a number to explain them (°C, hPa...)."""
    found: dict[str, int] = {}
    if weather is not None:
        delta = weather.temp_max_delta
        if delta is not None and delta >= ABRUPT_TEMP_DELTA_C:
            found["temp_rise"] = round(delta)
        if delta is not None and delta <= -ABRUPT_TEMP_DELTA_C:
            found["temp_drop"] = round(abs(delta))
        if weather.temp_max is not None and weather.temp_max >= HEAT_TEMP_C:
            found["heat"] = round(weather.temp_max)
        if weather.pressure_drop:
            found["pressure_drop"] = round(abs(weather.pressure_delta or 0))
    if activity_day_before is not None and activity_day_before >= INTENSE_ACTIVITY:
        found["intense_activity"] = 1
    return found


def learn_sensitivities(days: list[DayData]) -> dict[str, Sensitivity]:
    """Compare hard days with and without each factor in the user's own history."""
    by_date = {d.date: d for d in days}
    result = {factor: Sensitivity(factor=factor) for factor in FACTORS}
    for day in days:
        hard = is_hard_day(day)
        if hard is None:
            continue
        before = by_date.get(day.date - timedelta(days=1))
        present = day_factors(day.weather, before.activity if before else None)
        for factor, s in result.items():
            # Weather factors need the weather of that day; activity needs the day before.
            if factor == "intense_activity":
                if before is None or before.activity is None:
                    continue
            elif day.weather is None:
                continue
            if factor in present:
                s.exposed_days += 1
                s.exposed_hard += int(hard)
            else:
                s.other_days += 1
                s.other_hard += int(hard)

    for s in result.values():
        if s.exposed_days < MIN_EXPOSED_DAYS or s.other_days == 0:
            s.status = "not_enough_data"
            continue
        exposed_rate = s.exposed_hard / s.exposed_days
        other_rate = s.other_hard / s.other_days
        sensitive = (
            exposed_rate - other_rate >= MIN_RATE_DIFFERENCE and exposed_rate >= MIN_EXPOSED_RATE
        )
        s.status = "sensitive" if sensitive else "not_sensitive"
    return result


def today_score(today: TodayState) -> int | None:
    """0 (very low) .. 4 (very high) from today's wristband and check-in; None without data.

    The check-in fatigue answer (0 «Nada» .. 4 «Agotador/a») maps one to one;
    «Hoy no tengo fuerzas» counts as 4.
    """
    scores: list[int] = []
    if today.wearable_estimate is not None:
        scores.append(BAND_SCORE[fatigue_band(today.wearable_estimate)])
    if today.checkin_minimal:
        scores.append(4)
    elif today.checkin_fatigue is not None:
        scores.append(today.checkin_fatigue)
    return max(scores) if scores else None


def predict_tomorrow(
    today: TodayState,
    tomorrow_weather: DailyWeather | None,
    today_activity: int | None,
    sensitivities: dict[str, Sensitivity],
) -> Prediction:
    reasons: list[Reason] = []

    if today.wearable_estimate is not None:
        reasons.append(
            Reason(
                "wearable_today",
                {
                    "estimate": round(today.wearable_estimate, 1),
                    "band": fatigue_band(today.wearable_estimate),
                    "at": today.wearable_at,
                },
            )
        )
    if today.checkin_minimal:
        reasons.append(Reason("checkin_minimal"))
    elif today.checkin_fatigue is not None:
        reasons.append(Reason("checkin_today", {"fatigue": today.checkin_fatigue}))

    base = today_score(today)
    if base is None:
        reasons.append(Reason("no_today_data"))
    score = base or 0

    for factor, value in day_factors(tomorrow_weather, today_activity).items():
        s = sensitivities[factor]
        params: dict[str, object] = {"factor": factor, "value": value}
        if s.status == "sensitive":
            score += 1
            params.update(
                hits=s.exposed_hard,
                total=s.exposed_days,
                other_hits=s.other_hard,
                other_total=s.other_days,
            )
            reasons.append(Reason("factor_sensitive", params))
        elif s.status == "not_sensitive":
            reasons.append(Reason("factor_no_effect", params))
        else:
            reasons.append(Reason("factor_unknown", params))

    learned = [s for s in sensitivities.values() if s.status == "sensitive"]
    return Prediction(
        level=LEVELS[min(score, len(LEVELS) - 1)],
        reasons=reasons,
        learned=learned,
        has_today_data=base is not None,
    )
