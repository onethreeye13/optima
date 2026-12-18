from statistics import NormalDist
from math import sqrt, ceil, floor
from collections import defaultdict
import numpy as np
from .service import queue, needed
from .schema import Plan


def inventory(items, daily, sigma, level, delay=0, ordering=1, loss=0):
    z = NormalDist().inv_cdf(level)
    rows = []
    for s in items:
        d = s.usage * daily
        annual = 365 * d
        fee = ordering * s.order
        q = sqrt(2 * annual * fee / s.holding)
        lead = s.lead + delay
        std = sqrt(lead * (sigma * s.usage) ** 2 + (d * s.deviation) ** 2)
        safety = z * std
        rop = d * lead + safety
        available = s.stock * (1 - loss)
        risk = (
            1 - NormalDist(d * lead, std).cdf(available)
            if std
            else float(available < d * lead)
        )
        due = (available - rop) / d if d else None

        def cost(batch):
            return (
                (annual * fee / batch + s.holding * (batch / 2 + safety))
                if batch
                else 0
            )

        buy = ceil(max(q, rop - available + q)) if available <= rop and d else 0
        limit = max(1, floor(d * s.cover)) if s.cover else None
        policy = min(q, limit) if limit else q
        limited = bool(limit and buy > limit)
        if limited:
            buy = limit
        rows.append(
            dict(
                limited=limited,
                policy=cost(policy),
                sku=s.sku,
                name=s.name,
                stock=available,
                daily=d,
                value=annual * s.price,
                eoq=q,
                rop=rop,
                safety=safety,
                risk=risk,
                due=due,
                buy=buy,
                cost=cost(q),
                monthly=cost(annual / 12),
            )
        )
    total = sum(s["value"] for s in rows)
    acc = 0
    for r in sorted(rows, key=lambda s: -s["value"]):
        r["abc"] = "A" if acc < 0.8 * total else "B" if acc < 0.95 * total else "C"
        acc += r["value"]
    return rows


def process(stages, rate):
    groups = defaultdict(list)
    for s in stages:
        groups[s.group].append(s)
    flowtime = sum(max(s.minutes for s in group) for group in groups.values())
    caps = [s.resources * 60 / s.minutes for s in stages]
    cap = min(caps)
    actual = min(rate, cap)
    details = []
    for i, s in enumerate(stages):
        new = caps.copy()
        new[i] += 60 / s.minutes
        details.append(
            dict(
                name=s.name,
                cap=caps[i],
                util=actual / caps[i],
                bottleneck=caps[i] == cap,
                gain=min(new) - cap,
            )
        )
    return dict(
        stages=details,
        capacity=cap,
        cycle=60 / cap,
        time=flowtime,
        wip=rate * flowtime / 60 if rate < cap else None,
        throughput=actual,
    )


def plan(p: Plan):
    flow = process(p.stages, p.rate)
    items = inventory(p.items, p.daily, p.sigma, p.level)
    base = queue(p.rate, p.minutes, p.stations)
    samples = np.random.default_rng(44).normal(0, 1, 2000)
    results = []
    for x in [None, *p.changes]:
        factor = 1 + x.demand / 100 if x else 1
        h = p.hours + x.hours if x else p.hours
        c = p.stations + x.extra - int(bool(x.absent)) if x else p.stations
        m = p.minutes * (1 + x.speed / 100) if x else p.minutes
        wage = p.wage * (1 + x.wage / 100) if x else p.wage
        rate = p.rate * factor * p.hours / h
        inv = (
            inventory(
                p.items,
                p.daily * factor,
                p.sigma * factor,
                p.level,
                x.delay,
                1 + x.ordering / 100,
                x.loss / 100,
            )
            if x
            else items
        )
        a = queue(rate, m, c)
        cost = c * wage * h + p.overhead + sum(i["policy"] for i in inv) / 365
        cap = min(flow["capacity"], a["capacity"])
        draws = np.clip((p.daily + p.sigma * samples) * factor, 0, cap * h)
        results.append(
            dict(
                name=x.name if x else "Baseline",
                rate=rate,
                stations=c,
                hours=h,
                required=needed(rate, m, p.target),
                cost=cost,
                wait=a["wait"],
                risk=max(i["risk"] for i in inv),
                output=draws.mean(),
                low=np.quantile(draws, 0.05),
                high=np.quantile(draws, 0.95),
                bottleneck=rate >= flow["capacity"],
                orders=sum(bool(i["buy"]) for i in inv),
            )
        )
    for a in results:
        a["saving"] = results[0]["cost"] - a["cost"]
        a["efficient"] = a["wait"] is not None and not any(
            b["wait"] is not None
            and b["wait"] <= a["wait"]
            and b["cost"] <= a["cost"]
            and (b["wait"] < a["wait"] or b["cost"] < a["cost"])
            for b in results
        )
    return dict(
        flow=flow,
        items=items,
        service=base,
        required=results[0]["required"],
        scenarios=results,
    )
