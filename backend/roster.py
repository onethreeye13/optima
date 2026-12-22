"""Binary block assignment with hard coverage and L1 workload preferences."""

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp
from scipy.sparse import csr_matrix
from .schema import Roster
from .service import needed


def solve(req: Roster):
    team = req.team
    n = len(team)
    h = req.hours // 2
    demands = [
        max(req.minimum, o or needed(r, req.minutes, req.target))
        for r, o in zip(req.rates, req.overrides)
    ]
    skill = req.skill.strip().casefold()
    qualified = [
        i
        for i, x in enumerate(team)
        if not skill or skill in [s.casefold() for s in [x.role, *x.skills]]
    ]
    size = 15 * n
    lower = np.zeros(size)
    upper = np.ones(size)
    upper[14 * n :] = np.inf
    rows = []
    bounds = []
    issues = []

    def add(pairs, low=-np.inf, high=np.inf):
        row = np.zeros(size)
        for k, v in pairs:
            row[k] += v
        rows.append(row)
        bounds.append((low, high))

    def label(j):
        return f"Day {1 + j // 2} {'late' if j % 2 else 'early'}"

    goal = h * sum(demands) / n
    cost = np.zeros(size)
    cost[14 * n :] = req.fairness
    for i, x in enumerate(team):
        base = i * 14
        cost[base : base + 14] = h * x.wage
        for j in range(14):
            k = base + j
            available = x.availability[j // 2] in ["Both", "Late" if j % 2 else "Early"]
            lock = req.locks.get(f"{i}-{j}")
            upper[k] = int(available and lock != False)
            lower[k] = int(lock == True)
            if lower[k] > upper[k]:
                issues.append(f"{label(j)} · {x.name} is locked outside availability.")
        for j in range(0, 14, 2):
            add([(base + j, 1), (base + j + 1, 1)], high=1)
            for a in range(j, j + 2):
                for b in range(j + 2, min(j + 4, 14)):
                    if 24 + (b % 2 - a % 2 - 1) * h < req.rest:
                        add([(base + a, 1), (base + b, 1)], high=1)
                        if lower[base + a] and lower[base + b]:
                            issues.append(f"{x.name} needs more rest after {label(a)}.")
            if lower[base + j] + lower[base + j + 1] > 1:
                issues.append(f"{x.name} has two locked shifts on day {1 + j // 2}.")
        cap = sum(max(upper[base + j : base + j + 2]) for j in range(0, 14, 2))
        if (
            np.ceil(x.minimum / h) > min(cap, x.maximum // h)
            or sum(lower[base : base + 14]) * h > x.maximum
        ):
            issues.append(
                f"{x.name} cannot meet hour bounds with {h} h shifts, availability and locks."
            )
        hours = [(base + j, h) for j in range(14)]
        add(hours, x.minimum, x.maximum)
        add(hours + [(14 * n + i, -1)], high=goal)
        add(hours + [(14 * n + i, 1)], low=goal)
    for j, d in enumerate(demands):
        possible = [
            i
            for i in range(n)
            if upper[14 * i + j]
            and not lower[14 * i + (j ^ 1)]
            and team[i].maximum >= h
        ]
        if d > len(possible):
            issues.append(
                f"{label(j)} needs {d if d <= 50 else 'over 50'} people, {len(possible)} available."
            )
        if not set(qualified).intersection(possible):
            issues.append(f"{label(j)} needs a {req.skill or 'qualified worker'}.")
        if j % 2 and sum(demands[j - 1 : j + 1]) > sum(
            max(upper[14 * i + j - 1 : 14 * i + j + 1]) for i in range(n)
        ):
            issues.append(
                f"Day {1 + j // 2} needs more distinct staff than available. One shift per person per day."
            )
        add([(14 * i + j, 1) for i in range(n)], low=d)
        add([(14 * i + j, 1) for i in qualified], low=1)
    if sum(demands) > sum(min(7, x.maximum // h) for x in team):
        issues.append("Total required shifts exceed weekly hour limits.")

    def failed(msg):
        return dict(ok=False, issues=msg, required=demands)

    if issues:
        return failed(issues)
    lo, hi = np.array(bounds).T
    mat = csr_matrix(rows)
    res = milp(
        cost,
        integrality=np.r_[np.ones(14 * n), np.zeros(n)],
        bounds=Bounds(lower, upper),
        constraints=LinearConstraint(mat, lo, hi),
        options={"time_limit": 4, "mip_rel_gap": 0.001},
    )
    if res.x is None:
        if res.status != 2:
            return failed(
                [
                    "Solver reached its limit without a verified schedule. Reduce team size or remove locks."
                ]
            )
        # Relax minimum coverage only, identify blocks where combined constraints bind.
        relaxed = lo.copy()
        relaxed[-28:] = 0
        check = milp(
            cost,
            integrality=np.r_[np.ones(14 * n), np.zeros(n)],
            bounds=Bounds(lower, upper),
            constraints=LinearConstraint(mat, relaxed, hi),
            options={"time_limit": 2},
        )
        if check.status == 2:
            return failed(
                [
                    "Even without coverage, weekly minimums conflict with availability, rest or locked shifts. Reduce minimum hours or unlock shifts."
                ]
            )
        return failed(
            [
                "Coverage and skill requirements conflict with weekly hours, rest or availability. Add qualified availability or lower coverage."
            ]
        )
    x = np.rint(res.x[: 14 * n]).reshape(n, 14).astype(int)
    verified = np.r_[x.flatten(), res.x[14 * n :]]
    if (
        np.any(x.flatten() < lower[: 14 * n])
        or np.any(x.flatten() > upper[: 14 * n])
        or np.any(mat @ verified < lo - 1e-5)
        or np.any(mat @ verified > hi + 1e-5)
    ):
        return failed(["No verified feasible solution."])
    hours = x.sum(axis=1) * h
    return dict(
        ok=True,
        required=demands,
        assigned=x.sum(axis=0).tolist(),
        grid=x.tolist(),
        hours=hours.tolist(),
        cost=float(hours @ [e.wage for e in team]),
        gap=res.mip_gap,
        optimal=res.success,
    )
