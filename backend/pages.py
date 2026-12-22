"""Build a self-contained Pages data pack only from the two public examples."""

import json
from pathlib import Path
import numpy as np
from .forecast import forecast
from .schema import History

ROOT = Path(__file__).resolve().parents[1]


def build():
    units = json.loads((ROOT / "data/demo.json").read_text(encoding="utf-8"))
    assert len(units) == 2 and all(u["demo"] for u in units)
    models = []
    for unit in units:
        request = History(days=unit["days"])
        auto = forecast(request)
        projections = {
            row["method"]: forecast(
                request.model_copy(update={"method": row["method"]})
            )["rows"]
            for row in auto["scores"]
        }
        models.append({"auto": auto, "projections": projections})
    dest = ROOT / "frontend/.pages"
    dest.mkdir(exist_ok=True)
    # Reuse exactly the same standard normal draws as the Python scenario engine.
    draws = np.random.default_rng(44).normal(0, 1, 2000).tolist()
    (dest / "examples.json").write_text(
        json.dumps(
            dict(units=units, models=models, draws=draws),
            allow_nan=False,
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )
    (dest / "THIRD_PARTY_NOTICES.txt").write_bytes(
        (ROOT / "THIRD_PARTY_NOTICES.txt").read_bytes()
    )


if __name__ == "__main__":
    build()
