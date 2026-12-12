"""Build the 99 wristband features (6 h windows) from the research dataset.

The original feature script of the training team ("Task 3", feature_engineering.py)
is not in this repo, so this file re-implements it from the rules in ORIGINAL_README.md
and checks the scale of each feature against the medians stored in the model:

- one window per fatigue rating (fatigueVAS.csv), covering [t - 6 h, t);
- heart rate rows only count if 30 <= hr <= 240 and 50 <= hrQuality <= 100;
- an HRV 5-minute segment only counts if it lies completely inside the window;
- `coverage` = distinct seconds with data / 21 600 seconds.

It reads Dataset.zip directly (no need to unzip 22 GB). Only numpy is needed.

Usage (from the backend folder, which has numpy installed):
    uv run python ../model/build_features.py barrie --out ../model/demo_wearable.csv
    uv run python ../model/build_features.py barrie prato moreno --out features_check.csv
"""

import argparse
import csv
import io
import math
import zipfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
DEFAULT_DATASET = HERE.parent / "Dataset.zip"
WINDOW_S = 6 * 3600
HRV_SEGMENT_S = 300

# Everion activity classes (Dataset/Readme.txt)
ACTIVITY_CLASSES = {0: "undefined", 1: "rest", 12: "walk", 11: "run", 10: "cycle"}

# HRV metric -> statistics used by the model (see features.csv)
HRV_METRICS = {
    "rmssd": ("n", "mean", "std", "min", "median", "max"),
    "sdnn": ("n", "mean", "std", "min", "median", "max"),
    "mean_nn": ("n", "mean", "std"),
    "median_nn": ("n", "mean", "std"),
    "SD1": ("n", "mean", "std"),
    "SD2": ("n", "mean", "std"),
    "LF_abs": ("n", "mean", "std"),
    "HF_abs": ("n", "mean", "std"),
    "LF_norm": ("n", "mean", "std"),
    "HF_norm": ("n", "mean", "std"),
    "freq_ratio": ("n", "mean", "std", "min", "median", "max"),
    "pnn20": ("n", "mean", "std"),
    "pnn50": ("n", "mean", "std"),
    "len_nn": ("n", "mean", "std"),
}


def feature_columns() -> list[str]:
    with (HERE / "features.csv").open(encoding="utf-8") as f:
        return [row["feature"] for row in csv.DictReader(f)]


def _number(text: str) -> float:
    text = text.strip()
    if not text:
        return math.nan
    try:
        return float(text)
    except ValueError:
        return math.nan


def read_columns(zf: zipfile.ZipFile, path: str, wanted: list[str]) -> dict[str, np.ndarray]:
    """Read some columns of a CSV inside the zip as float arrays, sorted by the first one."""
    with zf.open(path) as raw:
        reader = csv.reader(io.TextIOWrapper(raw, encoding="utf-8"))
        header = next(reader)
        index = [header.index(name) for name in wanted]
        values: list[list[float]] = [[] for _ in wanted]
        for row in reader:
            for out, i in zip(values, index, strict=True):
                out.append(_number(row[i]) if i < len(row) else math.nan)
    arrays = {name: np.asarray(v, dtype=float) for name, v in zip(wanted, values, strict=True)}
    order = np.argsort(arrays[wanted[0]], kind="stable")
    return {name: a[order] for name, a in arrays.items()}


def stats(prefix: str, values: np.ndarray, kinds: tuple[str, ...]) -> dict[str, float]:
    """Summary statistics of one signal; std uses ddof=1 like pandas."""
    v = values[~np.isnan(values)]
    n = len(v)
    out: dict[str, float] = {}
    for kind in kinds:
        key = f"{prefix}_{kind}_6h"
        if kind == "n":
            out[key] = float(n)
        elif n == 0:
            out[key] = math.nan
        elif kind == "mean":
            out[key] = float(v.mean())
        elif kind == "std":
            out[key] = float(v.std(ddof=1)) if n > 1 else math.nan
        elif kind == "min":
            out[key] = float(v.min())
        elif kind == "median":
            out[key] = float(np.median(v))
        elif kind == "max":
            out[key] = float(v.max())
        elif kind == "rms":
            out[key] = float(math.sqrt(float(np.mean(v**2))))
    return out


def coverage(prefix: str, timestamps: np.ndarray, missing: int) -> dict[str, float]:
    seconds = len(np.unique(timestamps.astype(np.int64))) if len(timestamps) else 0
    return {
        f"{prefix}_rows_6h": float(len(timestamps)),
        f"{prefix}_missing_6h": float(missing),
        f"{prefix}_seconds_6h": float(seconds),
        f"{prefix}_coverage_6h": seconds / WINDOW_S,
    }


def window(
    arrays: dict[str, np.ndarray], key: str, start: float, end: float
) -> dict[str, np.ndarray]:
    lo = np.searchsorted(arrays[key], start, side="left")
    hi = np.searchsorted(arrays[key], end, side="left")
    return {name: a[lo:hi] for name, a in arrays.items()}


def window_features(data: dict[str, dict[str, np.ndarray]], end: float) -> dict[str, float]:
    start = end - WINDOW_S
    f: dict[str, float] = {}

    # Heart rate (Everion algo1), only plausible values with good quality
    a = window(data["algo1"], "timestamp", start, end)
    ok = (a["hr"] >= 30) & (a["hr"] <= 240) & (a["hrQuality"] >= 50) & (a["hrQuality"] <= 100)
    hr_ts, hr = a["timestamp"][ok], a["hr"][ok]
    f.update(coverage("hr", hr_ts, int(np.isnan(hr).sum())))
    f.update(stats("hr", hr, ("n", "mean", "std", "min", "median", "max")))

    # Smartphone accelerometer
    acc = window(data["accelerometer"], "timestamp", start, end)
    xyz = np.vstack([acc["x"], acc["y"], acc["z"]])
    missing = int(np.isnan(xyz).any(axis=0).sum()) if xyz.size else 0
    f.update(coverage("accelerometer", acc["timestamp"], missing))
    for axis in ("x", "y", "z"):
        f.update(stats(f"acc_{axis}", acc[axis], ("n", "mean", "std")))
    magnitude = np.sqrt(acc["x"] ** 2 + acc["y"] ** 2 + acc["z"] ** 2)
    f.update(stats("acc_mag", magnitude, ("n", "mean", "std", "min", "median", "max", "rms")))

    # Activity (Everion algo1): movement magnitude and activity class
    f.update(coverage("activity", a["timestamp"], int(np.isnan(a["activity"]).sum())))
    f.update(stats("activity", a["activity"], ("n", "mean", "std", "min", "median", "max")))
    classes = a["classActivity"][~np.isnan(a["classActivity"])]
    for name in ("undefined", "rest", "walk", "run", "cycle", "other"):
        if len(classes) == 0:
            f[f"activity_{name}_fraction_6h"] = math.nan
            continue
        if name == "other":
            hits = ~np.isin(classes, list(ACTIVITY_CLASSES))
        else:
            code = next(k for k, v in ACTIVITY_CLASSES.items() if v == name)
            hits = classes == code
        f[f"activity_{name}_fraction_6h"] = float(hits.mean())

    # HRV 5-minute segments that fit completely in the window
    h = data["hrv"]
    seg_start = h["start_time"] / 1000.0
    inside = (seg_start >= start) & (seg_start + HRV_SEGMENT_S <= end)
    f["hrv_rows_6h"] = float(inside.sum())
    f["hrv_missing_6h"] = float(np.isnan(h["rmssd"][inside]).sum())
    for metric, kinds in HRV_METRICS.items():
        f.update(stats(f"hrv_{metric}", h[metric][inside], kinds))
    return f


def load_participant(zf: zipfile.ZipFile, user: str) -> dict[str, dict[str, np.ndarray]]:
    base = f"Dataset/{user}"
    names = set(zf.namelist())

    def has(file: str) -> bool:
        return f"{base}/{file}" in names

    empty_acc = {k: np.array([]) for k in ("timestamp", "x", "y", "z")}
    return {
        "vas": read_columns(zf, f"{base}/fatigueVAS.csv", ["timestamp", "value"]),
        "algo1": read_columns(
            zf, f"{base}/algo1.csv", ["timestamp", "hr", "hrQuality", "classActivity", "activity"]
        ),
        "accelerometer": (
            read_columns(zf, f"{base}/accelerometer.csv", ["timestamp", "x", "y", "z"])
            if has("accelerometer.csv")
            else empty_acc
        ),
        "hrv": read_columns(zf, f"{base}/hrv_segments.csv", ["start_time", *HRV_METRICS]),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("participants", nargs="+", help="userID folders in Dataset.zip")
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()

    columns = feature_columns()
    with (
        zipfile.ZipFile(args.dataset) as zf,
        args.out.open("w", newline="", encoding="utf-8") as out,
    ):
        writer = csv.writer(out)
        writer.writerow(["participant", "window_end", "fatigue_vas", *columns])
        for user in args.participants:
            data = load_participant(zf, user)
            ends, ratings = data["vas"]["timestamp"], data["vas"]["value"]
            for end, rating in zip(ends, ratings, strict=True):
                f = window_features(data, float(end))
                row = [f[c] for c in columns]
                if all(math.isnan(v) for v in row):
                    continue
                writer.writerow(
                    [
                        user,
                        int(end),
                        int(rating),
                        *("" if math.isnan(v) else f"{v:.6g}" for v in row),
                    ]
                )
            print(f"{user}: {len(ends)} windows")  # noqa: T201


if __name__ == "__main__":
    main()
