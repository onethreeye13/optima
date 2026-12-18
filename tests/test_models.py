import math
import pytest
from fastapi.testclient import TestClient
from backend.main import app, demo
from backend.service import queue, simulate, needed
from backend.planning import inventory, plan, process
from backend.roster import solve
from backend.forecast import metrics, forecast
from backend.schema import Item, Stage, Plan, History, Roster

client = TestClient(app)
unit = demo()[0]


def common():
    return {k: unit[k] for k in ("minutes", "hours", "stations", "wage", "target")}


def roster(**patch):
    fields = {
        k: unit[k]
        for k in (
            "team",
            "start",
            "minimum",
            "skill",
            "rest",
            "fairness",
            "locks",
            "overrides",
        )
    }
    return Roster(**{**common(), **fields, "rates": [40] * 14, **patch})


def planning(**patch):
    return Plan(
        **{
            **common(),
            "items": unit["items"],
            "stages": unit["stages"],
            "daily": 350,
            "rate": 48,
            "sigma": 20,
            "overhead": 400,
            "level": 0.95,
            **patch,
        }
    )


@pytest.mark.parametrize(
    "dist,wait", [("Exponential", 5), ("Fixed", 2.5), ("Erlang", 3.75)]
)
def test_single_server(dist, wait):
    q = queue(6, 5, 1, dist, 2)
    assert q["wait"] == pytest.approx(wait)
    assert q["length"] == pytest.approx(wait / 10)
    assert q["prob"] == 0.5
    assert q["total"] == wait + 5


def test_erlang_c():
    r = queue(12, 5, 2)
    assert r["prob"] == pytest.approx(1 / 3)
    assert r["wait"] == pytest.approx(5 / 3)
    assert needed(12, 5, 2) == 2


@pytest.mark.parametrize("rate", [12, 15])
def test_overload(rate):
    assert queue(rate, 5, 1)["wait"] is None
    assert not queue(rate, 5, 1)["stable"]


@pytest.mark.parametrize(
    "dist,c", [("Exponential", 1), ("Exponential", 2), ("Erlang", 1), ("Fixed", 1)]
)
def test_warmed_simulation(dist, c):
    q = queue(6 * c, 5, c, dist)
    sim = simulate(6 * c, 5, c, dist, 2, 200, runs=60, warm=10)
    assert sum(sim["hist"]) == sim["count"]
    assert sim["wait"] == pytest.approx(q["wait"], rel=0.06)
    assert sim["length"] == pytest.approx(q["length"], rel=0.06)


def test_eoq_safety():
    i = Item(
        sku="A",
        name="cups",
        stock=14,
        usage=1,
        price=1,
        lead=4,
        deviation=0,
        order=25,
        holding=2,
    )
    r = inventory([i], 10, 2, 0.95)[0]
    assert r["eoq"] == pytest.approx(math.sqrt(3650 * 25))
    assert r["safety"] == pytest.approx(1.644854 * 4)
    assert r["rop"] == pytest.approx(40 + 1.644854 * 4)
    assert r["buy"] == math.ceil(r["eoq"] + r["rop"] - 14)
    assert r["cost"] <= r["monthly"]
    assert inventory([i], 10, 2, 0.95, delay=5)[0]["rop"] > r["rop"]
    assert inventory([i], 0, 0, 0.95)[0]["buy"] == 0


def test_metrics_and_zeros():
    r = metrics([10, 0, 20], [12, 2, 18])
    assert r == dict(cfe=-2, mad=2, mse=4, rmse=2, mape=pytest.approx(15), excluded=1)
    assert metrics([0], [3])["mape"] is None


def test_holdout():
    data = unit["days"][-56:]
    out = forecast(History(days=data))
    assert out["test"] == 14
    score = next(x for x in out["scores"] if x["method"] == "Naive")
    assert score["cfe"] == sum(d["demand"] - data[-15]["demand"] for d in data[-14:])
    assert out["rows"][0]["date"] == "2026-11-30"
    assert out["method"] == out["scores"][0]["method"]


def test_parallel_process():
    steps = [
        Stage(name=k, minutes=m, resources=r, group=g)
        for k, m, r, g in [("A", 2, 1, 1), ("B", 6, 2, 2), ("C", 1, 1, 2)]
    ]
    p = process(steps, 15)
    assert (p["capacity"], p["time"], p["cycle"], p["wip"]) == (20, 8, 3, 2)
    assert p["stages"][1]["gain"] == 10
    assert process(steps, 20)["wip"] is None


def test_schedule():
    r = roster(locks={"0-3": True, "1-4": False}, rest=14)
    out = solve(r)
    assert out["ok"], out
    assert out["grid"][0][3] and not out["grid"][1][4]
    for j, a in enumerate(out["assigned"]):
        assert a >= out["required"][j]
        assert any(out["grid"][i][j] and x.role == "Lead" for i, x in enumerate(r.team))
    for x, row, h in zip(r.team, out["grid"], out["hours"]):
        assert x.minimum <= h <= x.maximum
        for j, y in enumerate(row):
            if y:
                assert not row[j ^ 1]
                assert x.availability[j // 2] in ("Both", "Late" if j % 2 else "Early")
                if j % 2 and j < 13:
                    assert not row[j + 1]
    assert out["cost"] == sum(x.wage * h for x, h in zip(r.team, out["hours"]))


@pytest.mark.parametrize(
    "patch,word",
    [
        ({"skill": "Welder"}, "Welder"),
        ({"locks": {"0-0": True}}, "availability"),
        ({"minimum": 10}, "shifts"),
        ({"locks": {"1-4": True, "1-5": True}}, "locked"),
    ],
)
def test_explain_infeasibility(patch, word):
    out = solve(roster(**patch))
    assert not out["ok"] and "grid" not in out
    assert word in str(out["issues"])


def test_scenarios():
    change = dict(
        name="Rush",
        demand=30,
        wage=15,
        delay=5,
        speed=0,
        extra=0,
        hours=0,
        absent="",
        ordering=0,
        loss=0,
    )
    req = planning(changes=[change])
    baseline, stress = plan(req)["scenarios"]
    assert stress["wait"] is None
    assert stress["required"] > baseline["required"]
    assert stress["risk"] > baseline["risk"]
    assert stress["cost"] > baseline["cost"]
    assert stress["low"] <= stress["output"] <= stress["high"]
    assert stress == plan(req)["scenarios"][1]


@pytest.mark.parametrize(
    "days",
    [
        [],
        unit["days"][:27],
        unit["days"][:30] + unit["days"][:1],
        [{**unit["days"][0], "demand": -1}] + unit["days"][1:],
        [{**unit["days"][0], "hourly": [1]}] + unit["days"][1:],
    ],
)
def test_bad_data(days):
    assert client.post("/api/forecast", json={"days": days}).status_code == 422


def test_api():
    assert client.get("/api/demo").json() == demo()
    for path, payload, field in [
        ("plan", planning().model_dump(), "items"),
        ("schedule", roster().model_dump(), "grid"),
        ("queue", dict(**common(), rate=25, dist="Erlang", shape=3), "rows"),
        ("forecast", {"days": unit["days"]}, "scores"),
    ]:
        response = client.post("/api/" + path, json=payload)
        assert response.status_code == 200 and field in response.json()
    assert client.post("/api/queue", json={}).status_code == 422


def test_order_cap():
    r = plan(planning())["items"]
    milk = next(x for x in r if x["sku"] == "MLK")
    assert milk["limited"] and milk["buy"] == int(milk["daily"] * 4)
    assert milk["policy"] >= milk["cost"]
