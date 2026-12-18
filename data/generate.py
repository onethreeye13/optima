"""Generate fictional locations for the demo with no outside data."""

from pathlib import Path
from datetime import date, timedelta
import json, csv
import numpy as np

folder = Path(__file__).parent


def build(idx):
    rng = np.random.default_rng(476 + idx)
    days = []
    for i in range(140):
        day = date(2026, 7, 13) + timedelta(days=i)
        weekend = day.weekday() >= 5
        wave = 1 + 0.08 * i / 140 + 0.055 * np.sin(i / 10) + 0.02 * rng.normal()
        hourly = rng.poisson(
            np.array(
                [13, 19, 25, 34, 39, 42, 35, 29, 28, 24, 20, 15]
                if weekend
                else [19, 33, 41, 32, 22, 29, 36, 25, 20, 18, 15, 12]
            )
            * wave
            * (0.78 if idx else 1)
        )
        d = int(hourly.sum())
        days.append(
            dict(
                date=day.isoformat(),
                demand=d,
                sales=round(d * rng.normal(8.55, 0.32), 2),
                labor=round((38 + weekend * 5 + rng.integers(0, 4)) * 20.5, 2),
                other=round(d * 2.25 + 210, 2),
                hourly=hourly.tolist(),
            )
        )
    team = []
    for j, name in enumerate(
        (
            "Avery,Ellis,Mika,Sam,Jamie,Robin,Nico,Riley,Casey,Taylor,Jo,Indy,Kai,Noa"
            if not idx
            else "Jean,Alex,Drew,Marley,Sage,Jules,Morgan,Blair,Ari,Cam,Ali,Quinn,Kris,Lee"
        ).split(",")
    ):
        avail = ["Both"] * 7
        avail[j % 7] = "Off"
        avail[(j + 1) % 7] = "Early" if j % 2 else "Late"
        team.append(
            dict(
                name=name,
                role="Lead" if j < 5 else "Barista",
                skills=["Barista", "Register"] if j < 5 else ["Register"],
                wage=23 + j % 3 if j < 5 else 18 + j % 4,
                minimum=12,
                maximum=30,
                availability=avail,
            )
        )
    items = [
        dict(
            sku=sku,
            name=name,
            stock=q,
            usage=u,
            price=v,
            lead=l,
            deviation=0.4,
            order=18,
            holding=h,
            cover={"BEA": 14, "MLK": 4, "OAT": 7}.get(sku, 0),
        )
        for sku, name, q, u, v, l, h in [
            ("BEA", "Espresso beans · kg", 13, 0.015, 24, 3, 6),
            ("OAT", "Oat milk · L", 48, 0.042, 3.3, 2, 0.95),
            ("CUP", "Takeaway cups", 1680, 0.78, 0.16, 4, 0.06),
            ("MLK", "Whole milk · L", 54, 0.085, 2, 2, 0.8),
            ("TEA", "Tea sachets", 580, 0.14, 0.27, 6, 0.11),
            ("LID", "Cup lids", 2220, 0.74, 0.08, 5, 0.03),
        ]
    ]
    stages = [
        dict(name=name, minutes=m, resources=r, group=g)
        for name, m, r, g in [
            ("Order", 1, 1, 1),
            ("Espresso", 2.6, 2, 2),
            ("Milk", 1, 1, 2),
            ("Handoff", 0.7, 1, 3),
        ]
    ]
    return dict(
        name=["Queen West", "Harbourfront"][idx],
        demo=True,
        days=days,
        team=team,
        items=items,
        stages=stages,
        minutes=3.1 - idx * 0.35,
        stations=3,
        wage=20.5,
        target=2,
        hours=12,
        start=7,
        rest=11,
        minimum=2,
        skill="Lead",
        fairness=2,
        level=0.95,
        overrides=[0] * 14,
        locks={},
        changes=[],
        method="Auto",
    )


if __name__ == "__main__":
    units = [build(i) for i in range(2)]
    (folder / "demo.json").write_text(
        json.dumps(units, ensure_ascii=False), encoding="utf8"
    )
    for i, unit in enumerate(units):
        for key in ["days", "team", "items", "stages"]:
            rows = unit[key]
            with (folder / f"{key}-{i + 1}.csv").open(
                "w", newline="", encoding="utf8"
            ) as f:
                w = csv.DictWriter(f, fieldnames=rows[0], lineterminator="\n")
                w.writeheader()
                for row in rows:
                    w.writerow(
                        {
                            k: "|".join(map(str, v)) if isinstance(v, list) else v
                            for k, v in row.items()
                        }
                    )
    with (folder / "template.csv").open("w", encoding="utf-8") as f:
        f.write("date,demand,sales,labor,other,hourly\n")
