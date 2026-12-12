"""Tests of the prediction (SPEC §4): personal layer, combination, wristband and model."""

from datetime import UTC, date, datetime, timedelta

from app.config import settings
from app.ml.hrv_model import load_model, replace_rng_state
from app.services.prediction import (
    DayData,
    TodayState,
    learn_sensitivities,
    predict_tomorrow,
)
from app.services.wearable import (
    DEMO_ANCHOR_DAY,
    fatigue_band,
    read_demo_file,
    replay_windows,
)
from app.services.weather import DailyWeather

TODAY = date(2026, 12, 12)


def weather(day: date, temp_max: float, delta: float | None = None) -> DailyWeather:
    return DailyWeather(date=day, temp_max=temp_max, temp_max_delta=delta)


def history(rise_days: int, rise_hard: int, other_days: int, other_hard: int) -> list[DayData]:
    """Days with a +7 °C rise and normal days, with a given number of hard days."""
    days: list[DayData] = []
    day = TODAY - timedelta(days=rise_days + other_days)
    for i in range(rise_days):
        days.append(DayData(day, fatigue=4 if i < rise_hard else 1, weather=weather(day, 23, 7)))
        day += timedelta(days=1)
    for i in range(other_days):
        days.append(DayData(day, fatigue=3 if i < other_hard else 1, weather=weather(day, 16, 0)))
        day += timedelta(days=1)
    return days


TOMORROW_RISE = weather(TODAY + timedelta(days=1), 24, 8)


def test_detects_sensitivity_to_temperature_rises():
    s = learn_sensitivities(history(rise_days=8, rise_hard=6, other_days=50, other_hard=10))
    rise = s["temp_rise"]
    assert (rise.exposed_hard, rise.exposed_days) == (6, 8)
    assert (rise.other_hard, rise.other_days) == (10, 50)
    assert rise.status == "sensitive"


def test_no_sensitivity_when_rises_make_no_difference():
    s = learn_sensitivities(history(rise_days=8, rise_hard=2, other_days=50, other_hard=12))
    assert s["temp_rise"].status == "not_sensitive"


def test_not_enough_data_with_few_rises():
    s = learn_sensitivities(history(rise_days=3, rise_hard=3, other_days=50, other_hard=5))
    assert s["temp_rise"].status == "not_enough_data"


def test_minimal_checkin_counts_as_hard_day_and_days_without_data_are_ignored():
    days = history(rise_days=5, rise_hard=0, other_days=20, other_hard=0)
    for d in days[:5]:
        d.fatigue, d.minimal = None, True  # «Hoy no tengo fuerzas» on every rise day
    days.append(DayData(TODAY - timedelta(days=40)))  # no check-in: ignored
    s = learn_sensitivities(days)["temp_rise"]
    assert (s.exposed_hard, s.exposed_days, s.other_days) == (5, 5, 20)
    assert s.status == "sensitive"


def test_intense_activity_looks_at_the_day_before():
    days: list[DayData] = []
    start = TODAY - timedelta(days=30)
    for i in range(30):
        intense = i % 3 == 0
        days.append(DayData(start + timedelta(days=i), activity=3 if intense else 1, fatigue=1))
    for i in range(1, 30):
        if days[i - 1].activity == 3:
            days[i].fatigue = 4
    s = learn_sensitivities(days)["intense_activity"]
    assert s.status == "sensitive"
    assert s.exposed_hard == s.exposed_days


def test_sensitive_factor_raises_the_level_with_its_reason():
    s = learn_sensitivities(history(8, 6, 50, 10))
    result = predict_tomorrow(TodayState(wearable_estimate=4.9), TOMORROW_RISE, None, s)
    assert result.level == "high"  # medium today + sensitive to rises
    codes = [r.code for r in result.reasons]
    assert codes == ["wearable_today", "factor_sensitive"]
    params = result.reasons[1].params
    assert params["factor"] == "temp_rise" and params["value"] == 8
    assert (params["hits"], params["total"]) == (6, 8)
    assert [x.factor for x in result.learned] == ["temp_rise"]


def test_factor_without_effect_does_not_raise_the_level():
    s = learn_sensitivities(history(8, 1, 50, 10))
    result = predict_tomorrow(TodayState(wearable_estimate=4.9), TOMORROW_RISE, None, s)
    assert result.level == "medium"
    assert result.reasons[-1].code == "factor_no_effect"


def test_today_uses_the_highest_of_wristband_and_checkin():
    s = learn_sensitivities([])
    calm = weather(TODAY + timedelta(days=1), 17, 1)
    low_band = TodayState(wearable_estimate=3.2, checkin_fatigue=4)
    assert predict_tomorrow(low_band, calm, None, s).level == "very_high"
    assert predict_tomorrow(TodayState(checkin_minimal=True), calm, None, s).level == "very_high"
    assert predict_tomorrow(TodayState(checkin_fatigue=1), calm, None, s).level == "low"
    assert predict_tomorrow(TodayState(checkin_fatigue=0), calm, None, s).level == "very_low"
    assert predict_tomorrow(TodayState(wearable_estimate=5.4), calm, None, s).level == "high"


def test_without_data_today_says_so():
    result = predict_tomorrow(TodayState(), None, None, learn_sensitivities([]))
    assert result.level == "very_low"
    assert not result.has_today_data
    assert [r.code for r in result.reasons] == ["no_today_data"]


def test_level_never_goes_above_very_high():
    s = learn_sensitivities(history(8, 8, 50, 0))
    result = predict_tomorrow(TodayState(checkin_fatigue=4), TOMORROW_RISE, None, s)
    assert result.level == "very_high"


def test_fatigue_bands():
    assert [fatigue_band(v) for v in (1.0, 2.99, 3.0, 4.0, 4.99, 5.0, 6.0, 10.0)] == [
        "very_low",
        "very_low",
        "low",
        "medium",
        "medium",
        "high",
        "very_high",
        "very_high",
    ]


# ── Simulated wristband and base model ──────────────────────────────


def test_replay_puts_the_anchor_day_on_today_and_hides_the_future():
    recorded = read_demo_file(settings.model_dir)
    noon = datetime(2026, 12, 12, 11, 0, tzinfo=UTC)  # 12:00 in Madrid
    windows = replay_windows(recorded, TODAY, noon, "Europe/Madrid")
    assert windows, "the demo file should have readings before noon"
    assert all(w.window_end <= noon for w in windows)
    assert windows[-1].window_end.date() == TODAY
    first_recorded = min(end for end, _ in recorded).date()
    assert windows[0].window_end.date() == TODAY - (DEMO_ANCHOR_DAY - first_recorded)
    assert len(windows[0].features) == 99


def test_rng_state_replacement_keeps_the_rest_of_the_buffer():
    import struct

    def text(value: bytes) -> bytes:
        return b"SL" + struct.pack(">q", len(value)) + value

    key = b"L" + struct.pack(">q", 9) + b"rng_state"
    buffer = b"{" + key + text(b"mac format") + b"L" + struct.pack(">q", 1) + b"x" + text(b"y}")
    fixed = replace_rng_state(buffer, b"0 1 2")
    assert fixed == b"{" + key + text(b"0 1 2") + buffer[len(b"{" + key + text(b"mac format")) :]


def test_base_model_loads_and_estimates_fatigue_from_wristband_data():
    model = load_model()
    assert len(model.columns) == 99
    recorded = read_demo_file(settings.model_dir)
    estimates = model.predict([features for _, features in recorded])
    assert len(estimates) == len(recorded)
    assert all(1.0 <= e <= 10.0 for e in estimates)
    assert max(estimates) - min(estimates) > 1.5  # it reacts to the data
    empty = model.predict([{}])[0]  # all missing -> close to the training average
    assert 3.0 < empty < 5.0
