"""Single pooled FCFS line. Time in minutes, arrivals per hour."""

import numpy as np
from .schema import Queue


def queue(rate, minutes, c, dist="Exponential", shape=2):
    rho = rate * minutes / (60 * c)
    out = dict(
        stations=c,
        rho=rho,
        capacity=c * 60 / minutes,
        wait=None,
        length=None,
        total=None,
        prob=None,
        stable=rho < 1,
    )
    if rho >= 1:
        return out
    if dist == "Exponential":
        a = rho * c
        b = 1.0
        for k in range(1, c + 1):
            b = a * b / (k + a * b)
        p = b / (1 - rho + rho * b)
        wait = p * minutes / (c * (1 - rho))
    elif c == 1:
        p = rho
        wait = (
            rho
            * minutes
            * (1 + (0 if dist == "Fixed" else 1 / shape))
            / (2 * (1 - rho))
        )
    else:
        return out
    return dict(out, wait=wait, prob=p, length=wait * rate / 60, total=wait + minutes)


def needed(rate, minutes, target):
    for c in range(1, 51):
        w = queue(rate, minutes, c)["wait"]
        if w is not None and w <= target:
            return c
    return 51


def simulate(rate, minutes, c, dist, shape, hours, seed=73, runs=30, warm=0):
    rng = np.random.default_rng(seed)
    waits = []
    area = 0
    window = 60 * hours
    for _ in range(runs):
        count = rng.poisson(rate * (hours + warm))
        arrivals = np.sort(rng.uniform(-60 * warm, window, count))
        duration = (
            rng.exponential(minutes, count)
            if dist == "Exponential"
            else np.full(count, minutes)
            if dist == "Fixed"
            else rng.gamma(shape, minutes / shape, count)
        )
        free = [-60 * warm] * c
        for t, s in zip(arrivals, duration):
            i = free.index(min(free))
            start = max(t, free[i])
            free[i] = start + s
            area += max(0, min(window, start) - max(0, t))
            if t >= 0:
                waits.append(start - t)
    w = np.asarray(waits)
    counts = np.histogram(w, bins=[0, 1, 2, 5, 10, 20, np.inf])[0]
    return dict(
        count=len(w),
        wait=w.mean() if len(w) else None,
        p90=np.quantile(w, 0.9) if len(w) else None,
        prob=(w > 0).mean() if len(w) else None,
        length=area / (window * runs),
        hist=counts.tolist(),
    )


def compare(q: Queue):
    runs = max(2, min(40, int(40000 / (q.rate * q.hours))))
    results = []
    for c in sorted(
        set(
            [1, 2, 3, 4, 5, q.stations, max(1, q.stations - 1), min(30, q.stations + 1)]
        )
    ):
        a = queue(q.rate, q.minutes, c, q.dist, q.shape)
        sim = simulate(q.rate, q.minutes, c, q.dist, q.shape, q.hours, runs=runs)
        results.append(dict(a, sim=sim, cost=q.wage * q.hours * c))
    return dict(rows=results, runs=runs)
