"""SPEC §3.5 — daily aggregation, deltas and alerts."""

from datetime import date

from app.services.weather import aggregate_hourly, build_alerts, demo_scenario, round_coord


def hourly_payload(days: dict[str, tuple[float, float]]) -> dict:
    """Fake Open-Meteo response: per day (max temperature, mean pressure)."""
    time, temp, app, hum, pres = [], [], [], [], []
    for day, (t_max, p_mean) in days.items():
        for hour in range(24):
            time.append(f"{day}T{hour:02d}:00")
            temp.append(t_max - 10 + (10 if hour == 15 else 0))
            app.append(t_max + 1 if hour == 15 else t_max - 9)
            hum.append(60.0)
            pres.append(p_mean)
    return {
        "hourly": {
            "time": time,
            "temperature_2m": temp,
            "apparent_temperature": app,
            "relative_humidity_2m": hum,
            "surface_pressure": pres,
        }
    }


def test_aggregation_and_deltas():
    payload = hourly_payload(
        {"2026-12-11": (16.0, 1015.0), "2026-12-12": (16.0, 1015.0), "2026-12-13": (24.0, 1007.0)}
    )
    days = aggregate_hourly(payload)
    assert [d.date for d in days] == [date(2026, 12, 11), date(2026, 12, 12), date(2026, 12, 13)]
    tomorrow = days[-1]
    assert tomorrow.temp_max == 24.0
    assert tomorrow.temp_min == 14.0
    assert tomorrow.apparent_temp_max == 25.0
    assert tomorrow.temp_max_delta == 8.0
    assert tomorrow.abrupt_temp_change is True
    assert tomorrow.pressure_delta == -8.0
    assert tomorrow.pressure_drop is True
    assert days[0].temp_max_delta is None  # no previous day


def test_alerts_are_weather_facts():
    days = aggregate_hourly(
        hourly_payload({"2026-07-01": (25.0, 1015.0), "2026-07-02": (32.0, 1014.0)})
    )
    codes = {a["code"]: a["value"] for a in build_alerts(days[-1])}
    assert codes == {"temp_up": 7, "heat": 32}


def test_no_alerts_on_a_calm_day():
    days = aggregate_hourly(
        hourly_payload({"2026-07-01": (25.0, 1015.0), "2026-07-02": (26.0, 1014.0)})
    )
    assert build_alerts(days[-1]) == []


def test_demo_scenario_has_plus_8_tomorrow():
    today = date(2026, 12, 12)
    days = {d.date: d for d in demo_scenario(today)}
    assert days[date(2026, 12, 13)].temp_max_delta == 8.0


def test_coordinates_are_rounded_to_two_decimals():
    assert round_coord(37.388912) == 37.39
    assert round_coord(-5.982331) == -5.98
