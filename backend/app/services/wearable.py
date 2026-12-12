"""Simulated wristband (SPEC §4.3).

There is no real wristband in the MVP. We "replay" real 6-hour windows of one person
with MS from the research dataset (model/demo_wearable.csv, built by
model/build_features.py) as if they were recorded by the user's wristband.

The recorded day DEMO_ANCHOR_DAY becomes the user's today; the days before it become
the previous days. Local clock times are kept. Windows that would end in the future
are left out, so during the demo the "latest reading" moves forward with the clock.
"""

import csv
import math
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

DEMO_FILE = "demo_wearable.csv"
DEMO_ANCHOR_DAY = date(2021, 3, 30)  # recorded day shown as "today"
RECORDING_TZ = "Europe/Zurich"  # the study took place in Switzerland
LATEST_MAX_AGE = timedelta(hours=24)  # older readings are not "today's" reading

# Five bands of the 1-10 fatigue scale, to explain the estimate in words:
# below 3 very low, 3-3.9 low, 4-4.9 medium, 5-5.9 high, 6 or more very high.
BANDS = ((6.0, "very_high"), (5.0, "high"), (4.0, "medium"), (3.0, "low"))


@dataclass
class Window:
    window_end: datetime  # aware, UTC
    features: dict[str, float | None]


def read_demo_file(model_dir: Path) -> list[tuple[datetime, dict[str, float | None]]]:
    """Rows of the demo file: (recorded end time in UTC, features)."""
    rows: list[tuple[datetime, dict[str, float | None]]] = []
    with (model_dir / DEMO_FILE).open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            end = datetime.fromtimestamp(int(row["window_end"]), UTC)
            features: dict[str, float | None] = {}
            for key, value in row.items():
                if key in ("participant", "window_end", "fatigue_vas"):
                    continue
                features[key] = float(value) if value not in ("", None) else None
            rows.append((end, features))
    return rows


def replay_windows(
    recorded: list[tuple[datetime, dict[str, float | None]]],
    today: date,
    now: datetime,
    tz_name: str,
) -> list[Window]:
    """Move the recorded windows so that DEMO_ANCHOR_DAY falls on `today` (pure function)."""
    recording_tz = ZoneInfo(RECORDING_TZ)
    user_tz = ZoneInfo(tz_name)
    shift = today - DEMO_ANCHOR_DAY
    windows: list[Window] = []
    for end_utc, features in recorded:
        local = end_utc.astimezone(recording_tz)
        moved = datetime.combine(local.date() + shift, local.time(), tzinfo=user_tz)
        moved_utc = moved.astimezone(UTC)
        if moved_utc > now:
            continue
        clean = {k: (None if v is None or math.isnan(v) else v) for k, v in features.items()}
        windows.append(Window(window_end=moved_utc, features=clean))
    return sorted(windows, key=lambda w: w.window_end)


def fatigue_band(estimate: float) -> str:
    """very_low | low | medium | high | very_high, for the 1-10 fatigue scale."""
    for lower_limit, band in BANDS:
        if estimate >= lower_limit:
            return band
    return "very_low"


def is_recent(window_end: datetime, now: datetime) -> bool:
    return now - window_end <= LATEST_MAX_AGE
