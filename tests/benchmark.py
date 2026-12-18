"""Reproduce the queue validation table with python -m tests.benchmark."""

from backend.service import queue, simulate

if __name__ == "__main__":
    for dist, c in [
        ("Exponential", 1),
        ("Exponential", 2),
        ("Fixed", 1),
        ("Erlang", 1),
    ]:
        expected = queue(6 * c, 5, c, dist)["wait"]
        observed = simulate(6 * c, 5, c, dist, 2, 200, runs=60, warm=10)["wait"]
        print(
            f"{dist:<12} {c} {expected:.4f} {observed:.4f} {(observed / expected - 1):+.2%}"
        )
