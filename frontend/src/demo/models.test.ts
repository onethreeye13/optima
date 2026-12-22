import { expect, test } from "vitest";
import { queue, needed, compare, plan, type Planning } from "./models";
const service = { stations: 3, minutes: 3.1, target: 2, hours: 12, wage: 20.5 };
test("Erlang C stability and minimum crews", () => {
  expect(queue(12, 5, 1).wait).toBeNull();
  expect(queue(12, 5, 2).wait).toBeCloseTo(5 / 3, 8);
  expect(needed(49.2, 3.1, 2)).toBe(4);
  expect(needed(10000, 5, 2)).toBe(51);
});
test("single-server service distributions", () => {
  expect(queue(6, 5, 1, "Fixed").wait).toBeCloseTo(2.5);
  expect(queue(6, 5, 1, "Erlang", 2).wait).toBeCloseTo(3.75);
});
test("simulation reuses arrivals and counts all waits", () => {
  const rows = compare({
    ...service,
    rate: 32,
    dist: "Exponential",
    shape: 2,
  }).rows;
  for (const [i, row] of rows.entries()) {
    expect(row.sim.count).toBe(rows[0].sim.count);
    expect(row.sim.hist.reduce((a, b) => a + b, 0)).toBe(row.sim.count);
    if (i) expect(row.sim.wait!).toBeLessThanOrEqual(rows[i - 1].sim.wait!);
  }
});
const p: Planning = {
  ...service,
  rate: 48,
  daily: 350,
  sigma: 20,
  level: 0.95,
  overhead: 400,
  items: [
    {
      sku: "A",
      name: "Milk",
      usage: 0.085,
      price: 2,
      stock: 54,
      lead: 2,
      deviation: 0.4,
      order: 18,
      holding: 0.8,
      cover: 4,
    },
  ],
  stages: [
    { name: "Order", group: 1, minutes: 1, resources: 1 },
    { name: "Coffee", group: 2, minutes: 2.6, resources: 2 },
    { name: "Milk", group: 2, minutes: 1, resources: 1 },
  ],
  changes: [
    {
      name: "Rush",
      demand: 30,
      wage: 15,
      delay: 5,
      speed: 0,
      extra: 0,
      hours: 0,
      absent: "",
      ordering: 0,
      loss: 0,
    },
  ],
};
test("inventory cap, parallel stages and scenario stress", () => {
  const a = plan(p, [-1, 0, 1]);
  expect(a.items[0].buy).toBe(119);
  expect(a.items[0].safety).toBeCloseTo(
    1.644854 * Math.sqrt(2 * 1.7 ** 2 + (29.75 * 0.4) ** 2),
    4,
  );
  expect(a.flow.time).toBeCloseTo(3.6);
  expect(a.flow.capacity).toBeCloseTo(120 / 2.6);
  expect(a.flow.wip).toBeNull();
  const [base, rush] = a.scenarios;
  expect(rush.cost).toBeGreaterThan(base.cost);
  expect(rush.wait).toBeNull();
  expect(rush.required).toBeGreaterThan(base.required);
  expect(rush.risk).toBeGreaterThan(base.risk);
});
test("invalid service or scenario choices cannot enter a plan", () => {
  expect(() => plan({ ...p, hours: 3 }, [0])).toThrow();
  expect(() => plan({ ...p, stations: 0 }, [0])).toThrow();
  expect(() =>
    plan({ ...p, changes: [{ ...p.changes[0], extra: -3 }] }, [0]),
  ).toThrow();
});
