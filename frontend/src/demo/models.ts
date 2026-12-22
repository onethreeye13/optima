import type {
  Comparison,
  Service,
  Plan,
  Stock,
  Store,
  Scenario,
} from "../core";
export type ServiceConfig = Pick<
  Store,
  "minutes" | "wage" | "hours" | "stations" | "target"
>;
export type QueueConfig = ServiceConfig & {
  rate: number;
  shape: number;
  dist: string;
};
export type Planning = ServiceConfig &
  Pick<Store, "items" | "level" | "stages" | "changes"> & {
    rate: number;
    daily: number;
    sigma: number;
    overhead: number;
  };
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export function check(
  n: number,
  label: string,
  min: number,
  max: number,
  integer = false,
) {
  if (
    !Number.isFinite(n) ||
    n < min ||
    n > max ||
    (integer && !Number.isInteger(n))
  )
    throw Error(
      label +
        " must be " +
        (integer ? "a whole number " : "") +
        "between " +
        min +
        " and " +
        max +
        ".",
    );
}
export function unique(names: string[], label: string, max: number) {
  check(names.length, label + " count", label === "Scenario" ? 0 : 1, max);
  const keys = names.map((v) => v.trim().toLowerCase());
  if (
    keys.some((v) => !v || v.length > 60) ||
    new Set(keys).size !== keys.length
  )
    throw Error(
      "Use unique " + label.toLowerCase() + " values of 1–60 characters.",
    );
}
export function validateService(q: ServiceConfig) {
  check(q.minutes, "Service time", 0.1, 120);
  check(q.wage, "Wage", 0.000001, 1e6);
  check(q.stations, "Stations", 1, 30, true);
  check(q.hours, "Hours", 2, 24, true);
  if (q.hours % 2)
    throw Error("Use an even number of hours for two equal shifts.");
  check(q.target, "Target wait", 0.01, 120);
}
export function queue(
  rate: number,
  m: number,
  c: number,
  dist = "Exponential",
  k = 2,
): Service {
  const rho = (rate * m) / (60 * c);
  const q = {
    rho,
    stations: c,
    capacity: (c * 60) / m,
    stable: rho < 1,
    wait: null,
    total: null,
    length: null,
    prob: null,
  };
  if (!q.stable) return q;
  let prob = rho,
    wait: number;
  if (dist === "Exponential") {
    const a = rho * c;
    let b = 1;
    for (let i = 1; i <= c; i++) b = (a * b) / (i + a * b);
    prob = b / (1 - rho + rho * b);
    wait = (prob * m) / (c * (1 - rho));
  } else if (c === 1)
    wait = (rho * m * (1 + (dist === "Fixed" ? 0 : 1 / k))) / (2 * (1 - rho));
  else return q;
  return { ...q, wait, prob, total: wait + m, length: (rate * wait) / 60 };
}
export function needed(rate: number, m: number, target: number) {
  for (let c = 1; c <= 50; c++)
    if ((queue(rate, m, c).wait ?? Infinity) <= target) return c;
  return 51;
}
function quantile(sorted: number[], p: number) {
  const f = (sorted.length - 1) * p,
    i = Math.floor(f);
  return sorted[i] + (sorted[Math.ceil(f)] - sorted[i]) * (f - i);
}
// Use identical Poisson arrivals and service draws for every staffing alternative.
export function compare(q: QueueConfig): Comparison {
  validateService(q);
  check(q.rate, "Arrivals per hour", 0.001, 10000);
  check(q.shape, "Erlang shape", 1, 50, true);
  const runs = Math.max(
    2,
    Math.min(40, Math.floor(40000 / (q.rate * q.hours))),
  );
  const counts = [
    ...new Set([
      1,
      2,
      3,
      4,
      5,
      q.stations,
      Math.max(1, q.stations - 1),
      Math.min(30, q.stations + 1),
    ]),
  ].sort((a, b) => a - b);
  const results = counts.map((c) => ({
    c,
    waits: [] as number[],
    area: 0,
    free: new Array<number>(c).fill(0),
  }));
  let seed = 73;
  const exp = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return -Math.log((seed + 0.5) / 4294967296);
  };
  for (let run = 0; run < runs; run++) {
    for (const row of results) row.free.fill(0);
    const end = 60 * q.hours;
    for (let t = (60 * exp()) / q.rate; t < end; t += (60 * exp()) / q.rate) {
      let duration = q.minutes;
      if (q.dist === "Exponential") duration *= exp();
      if (q.dist === "Erlang") {
        duration = 0;
        for (let j = 0; j < q.shape; j++)
          duration += (exp() * q.minutes) / q.shape;
      }
      for (const row of results) {
        let i = 0;
        for (let j = 1; j < row.c; j++) if (row.free[j] < row.free[i]) i = j;
        const start = Math.max(t, row.free[i]);
        row.free[i] = start + duration;
        row.waits.push(start - t);
        row.area += Math.min(start, end) - t;
      }
    }
  }
  return {
    runs,
    rows: results.map(({ c, waits, area }) => {
      const count = waits.length;
      const hist = [0, 0, 0, 0, 0, 0];
      let delayed = 0;
      for (const w of waits) {
        hist[w < 1 ? 0 : w < 2 ? 1 : w < 5 ? 2 : w < 10 ? 3 : w < 20 ? 4 : 5]++;
        if (w > 0) delayed++;
      }
      return {
        ...queue(q.rate, q.minutes, c, q.dist, q.shape),
        cost: q.wage * q.hours * c,
        sim: {
          count,
          wait: count ? sum(waits) / count : null,
          p90: count
            ? quantile(
                waits.sort((a, b) => a - b),
                0.9,
              )
            : null,
          prob: count ? delayed / count : null,
          hist,
          length: area / (60 * q.hours * runs),
        },
      };
    }),
  };
}
// Approximate the standard normal CDF. Invert it by bisection for the service target.
function cdf(z: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail =
    (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) *
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - tail : tail;
}
function inventory(p: Planning, factor = 1, delay = 0, ordering = 1, loss = 0) {
  let lo = 0,
    hi = 5;
  for (let j = 0; j < 40; j++) {
    const mid = (lo + hi) / 2;
    if (cdf(mid) < p.level) lo = mid;
    else hi = mid;
  }
  const rows = p.items.map((s) => {
    const daily = p.daily * factor * s.usage,
      annual = 365 * daily,
      lead = s.lead + delay,
      fee = ordering * s.order;
    const stock = s.stock * (1 - loss),
      std = Math.sqrt(
        lead * (p.sigma * factor * s.usage) ** 2 + (daily * s.deviation) ** 2,
      );
    const safety = lo * std,
      rop = daily * lead + safety,
      risk = std
        ? cdf((daily * lead - stock) / std)
        : Number(stock < daily * lead);
    const eoq = Math.sqrt((2 * annual * fee) / s.holding);
    const cost = (batch: number) =>
      batch ? (annual * fee) / batch + s.holding * (batch / 2 + safety) : 0;
    const cap = s.cover ? Math.max(1, Math.floor(daily * s.cover)) : Infinity;
    const order = stock <= rop && daily ? Math.ceil(rop - stock + eoq) : 0;
    return {
      sku: s.sku,
      name: s.name,
      value: annual * s.price,
      daily,
      stock,
      safety,
      rop,
      risk,
      eoq,
      buy: Math.min(cap, order),
      limited: order > cap,
      policy: cost(Math.min(cap, eoq)),
      cost: cost(eoq),
      monthly: cost(annual / 12),
      abc: "C",
      due: daily ? (stock - rop) / daily : null,
    };
  });
  const total = sum(rows.map((r) => r.value));
  let acc = 0;
  for (const r of [...rows].sort((a, b) => b.value - a.value)) {
    r.abc = acc < total * 0.8 ? "A" : acc < total * 0.95 ? "B" : "C";
    acc += r.value;
  }
  return rows satisfies Stock[];
}
export function plan(p: Planning, draws: number[]): Plan {
  validateService(p);
  check(p.level, "Service level", 0.5, 0.9999);
  unique(
    p.items.map((x) => x.sku),
    "SKU",
    100,
  );
  unique(
    p.stages.map((x) => x.name),
    "Stage",
    50,
  );
  unique(
    p.changes.map((x) => x.name),
    "Scenario",
    10,
  );
  for (const x of p.items) {
    if (!x.name.trim()) throw Error("Enter an item name.");
    check(x.stock, "Stock", 0, 1e8);
    check(x.usage, "Usage", 0.000001, 100);
    check(x.lead, "Lead time", 0, 365);
    check(x.deviation, "Lead time deviation", 0, 120);
    check(x.cover, "Order limit", 0, 365);
    for (const v of [x.order, x.price, x.holding])
      check(v, "Unit, ordering and holding costs", 0.000001, 1e6);
  }
  const groups = new Map<number, number>();
  const caps = p.stages.map((s) => {
    check(s.group, "Step", 1, 50, true);
    check(s.minutes, "Task time", 0.01, 1440);
    check(s.resources, "Resources", 1, 100, true);
    groups.set(s.group, Math.max(groups.get(s.group) ?? 0, s.minutes));
    return (60 * s.resources) / s.minutes;
  });
  const time = sum([...groups.values()]),
    capacity = Math.min(...caps),
    throughput = Math.min(capacity, p.rate);
  const flow = {
    capacity,
    throughput,
    time,
    wip: p.rate < capacity ? (p.rate * time) / 60 : null,
    cycle: 60 / capacity,
    stages: p.stages.map((s, i) => ({
      name: s.name,
      cap: caps[i],
      util: throughput / caps[i],
      bottleneck: caps[i] === capacity,
      gain:
        Math.min(...caps.map((v, j) => (i === j ? v + 60 / s.minutes : v))) -
        capacity,
    })),
  };
  const items = inventory(p);
  const scenarios: Scenario[] = [null, ...p.changes].map((x) => {
    if (x) {
      for (const v of [x.demand, x.wage, x.speed, x.ordering])
        check(v, "Percentage change", -95, 500);
      check(x.delay, "Delivery delay", 0, 365);
      check(x.loss, "Stock loss", 0, 100);
      check(x.extra, "Station change", -29, 29, true);
      check(x.hours, "Hours change", -22, 22, true);
    }
    const factor = 1 + (x?.demand ?? 0) / 100,
      h = p.hours + (x?.hours ?? 0),
      stations = p.stations + (x?.extra ?? 0) - Number(!!x?.absent);
    check(h, "Hours in " + x?.name, 1, 24, true);
    check(stations, "Stations in " + x?.name, 1, 30, true);
    const m = p.minutes * (1 + (x?.speed ?? 0) / 100),
      rate = (p.rate * factor * p.hours) / h;
    const inv = x
      ? inventory(p, factor, x.delay, 1 + x.ordering / 100, x.loss / 100)
      : items;
    const service = queue(rate, m, stations);
    const cost =
      stations * h * p.wage * (1 + (x?.wage ?? 0) / 100) +
      p.overhead +
      sum(inv.map((i) => i.policy)) / 365;
    const max = Math.min(capacity, service.capacity) * h;
    const values = draws
      .map((z) => Math.min(max, Math.max(0, (p.daily + p.sigma * z) * factor)))
      .sort((a, b) => a - b);
    return {
      name: x?.name ?? "Baseline",
      rate,
      stations,
      hours: h,
      required: needed(rate, m, p.target),
      cost,
      wait: service.wait,
      risk: Math.max(...inv.map((i) => i.risk)),
      output: sum(values) / values.length,
      low: quantile(values, 0.05),
      high: quantile(values, 0.95),
      bottleneck: rate >= capacity,
      orders: inv.filter((i) => i.buy).length,
      saving: 0,
      efficient: false,
    };
  });
  for (const a of scenarios) {
    a.saving = scenarios[0].cost - a.cost;
    const w = a.wait;
    a.efficient =
      w !== null &&
      !scenarios.some(
        (b) =>
          b.wait !== null &&
          b.wait <= w &&
          b.cost <= a.cost &&
          (b.wait < w || b.cost < a.cost),
      );
  }
  return {
    items,
    flow,
    service: queue(p.rate, p.minutes, p.stations),
    required: scenarios[0].required,
    scenarios,
  };
}
