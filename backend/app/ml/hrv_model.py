"""Load the base model HRV_6h_XGBoost (model/ folder) and estimate fatigue (SPEC §4).

The model was trained by the team on the research dataset and is used as is (no
retraining). Input: the 99 wristband features of the last 6 hours. Output: the current
self-reported fatigue estimate on a 1-10 scale.

Two details make loading work on every computer:
1. The pickle refers to the module `model_pipeline` (a class needed to rebuild the
   pipeline). We import model/model_pipeline.py under that name.
2. The file was saved on a Mac. XGBoost stores the state of its random number generator
   (`rng_state`) as text, and that text is different on each platform: Windows cannot
   read the Mac one ("input stream corrupted"). The generator is only used for training,
   so we replace that value with the one of the current computer before loading.
   The trees, and so the predictions, do not change.

Only load model files from a trusted source: a joblib file can run code when loaded.
"""

import importlib.util
import json
import math
import struct
import sys
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.config import settings

MODEL_FILE = "hrv_6h_xgb.joblib"
SCALE_MIN, SCALE_MAX = 1.0, 10.0


@dataclass
class HrvModel:
    columns: list[str]
    pipeline: Any  # sklearn Pipeline (clip -> impute -> XGBRegressor)

    def predict(self, rows: list[dict[str, float | None]]) -> list[float]:
        """Fatigue estimate (1-10) for each row. Missing features may be None."""
        import numpy as np

        matrix = np.array(
            [[_as_float(row.get(c)) for c in self.columns] for row in rows], dtype=float
        )
        raw = self.pipeline.predict(matrix)
        # The raw regression output is not limited; the scale of the ratings is 1-10.
        return [round(min(SCALE_MAX, max(SCALE_MIN, float(v))), 2) for v in raw]


def _as_float(value: float | None) -> float:
    if value is None:
        return math.nan
    return float(value)


def _import_model_pipeline(model_dir: Path) -> None:
    if "model_pipeline" in sys.modules:
        return
    spec = importlib.util.spec_from_file_location("model_pipeline", model_dir / "model_pipeline.py")
    if spec is None or spec.loader is None:
        raise RuntimeError("model_pipeline_not_found")
    module = importlib.util.module_from_spec(spec)
    sys.modules["model_pipeline"] = module
    spec.loader.exec_module(module)


def _local_rng_state() -> bytes:
    """The `rng_state` text that this computer's XGBoost can read."""
    import numpy as np
    import xgboost

    tiny = xgboost.train(
        {"nthread": 1},
        xgboost.DMatrix(np.array([[0.0], [1.0]]), label=[0.0, 1.0]),
        num_boost_round=1,
    )
    config = json.loads(tiny.save_config())
    return config["learner"]["generic_param"]["rng_state"].encode()


def replace_rng_state(buffer: bytes, new_state: bytes) -> bytes:
    """Swap the value of "rng_state" inside an XGBoost UBJSON buffer.

    In UBJSON a key is written as  L <8-byte length> name  and a text value as
    S L <8-byte length> text.  We cut out the old text and put the new one.
    """
    key = b"L" + struct.pack(">q", len(b"rng_state")) + b"rng_state"
    start = buffer.find(key)
    if start == -1:
        return buffer
    value_at = start + len(key)
    if buffer[value_at : value_at + 2] != b"SL":
        return buffer
    old_length = struct.unpack(">q", buffer[value_at + 2 : value_at + 10])[0]
    value_end = value_at + 10 + old_length
    new_value = b"SL" + struct.pack(">q", len(new_state)) + new_state
    return buffer[:value_at] + new_value + buffer[value_end:]


@lru_cache(maxsize=1)
def load_model() -> HrvModel:
    """Load the model once (the first call takes about a second)."""
    import joblib
    import xgboost

    model_dir = settings.model_dir
    _import_model_pipeline(model_dir)

    rng_state = _local_rng_state()
    original_setstate = xgboost.core.Booster.__setstate__

    def portable_setstate(self: Any, state: dict[str, Any]) -> None:
        state = dict(state)
        state["handle"] = bytearray(replace_rng_state(bytes(state["handle"]), rng_state))
        original_setstate(self, state)

    xgboost.core.Booster.__setstate__ = portable_setstate  # type: ignore[method-assign]
    try:
        bundle = joblib.load(model_dir / MODEL_FILE)
    finally:
        xgboost.core.Booster.__setstate__ = original_setstate  # type: ignore[method-assign]
    return HrvModel(columns=list(bundle["columns"]), pipeline=bundle["pipeline"])
