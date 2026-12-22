import Papa from "papaparse";
export type Day = {
  date: string;
  demand: number;
  sales: number;
  labor: number;
  other: number;
  hourly: number[];
};
export type Member = {
  name: string;
  role: string;
  skills: string[];
  wage: number;
  minimum: number;
  maximum: number;
  availability: string[];
};
export type Item = {
  sku: string;
  name: string;
  stock: number;
  usage: number;
  price: number;
  lead: number;
  deviation: number;
  order: number;
  holding: number;
  cover: number;
};
export type Stage = {
  group: number;
  name: string;
  minutes: number;
  resources: number;
};
export type Change = {
  name: string;
  demand: number;
  wage: number;
  delay: number;
  speed: number;
  extra: number;
  hours: number;
  absent: string;
  ordering: number;
  loss: number;
};
export type Store = {
  name: string;
  demo: boolean;
  days: Day[];
  method: string;
  minutes: number;
  wage: number;
  target: number;
  hours: number;
  start: number;
  stations: number;
  rest: number;
  minimum: number;
  skill: string;
  fairness: number;
  team: Member[];
  level: number;
  items: Item[];
  stages: Stage[];
  overrides: number[];
  locks: Record<string, boolean>;
  changes: Change[];
};
export type Future = {
  date: string;
  demand: number;
  low: number;
  high: number;
};
export type Forecast = {
  rows: Future[];
  method: string;
  test: number;
  weekly: number;
  trend: number;
  sigma: number;
  skipped: string[];
  scores: {
    method: string;
    mad: number;
    rmse: number;
    mse: number;
    cfe: number;
    mape: number | null;
    excluded: number;
  }[];
};
export type Service = {
  stations: number;
  capacity: number;
  wait: number | null;
  total: number | null;
  rho: number;
  prob: number | null;
  length: number | null;
  stable: boolean;
};
export type Comparison = {
  runs: number;
  rows: (Service & {
    cost: number;
    sim: {
      wait: number | null;
      prob: number | null;
      p90: number | null;
      hist: number[];
      length: number;
      count: number;
    };
  })[];
};
export type Stock = {
  sku: string;
  name: string;
  stock: number;
  daily: number;
  safety: number;
  eoq: number;
  rop: number;
  risk: number;
  buy: number;
  cost: number;
  monthly: number;
  policy: number;
  limited: boolean;
  abc: string;
  due: number | null;
};
export type Scenario = {
  name: string;
  rate: number;
  stations: number;
  required: number;
  cost: number;
  wait: number | null;
  risk: number;
  output: number;
  low: number;
  high: number;
  saving: number;
  efficient: boolean;
  bottleneck: boolean;
  orders: number;
};
export type Plan = {
  service: Service;
  items: Stock[];
  required: number;
  flow: {
    stages: {
      name: string;
      cap: number;
      util: number;
      bottleneck: boolean;
      gain: number;
    }[];
    capacity: number;
    cycle: number;
    time: number;
    wip: number | null;
    throughput: number;
  };
  scenarios: Scenario[];
};
export type Roster = {
  ok: boolean;
  required: number[];
  issues: string[];
  assigned: number[];
  grid: number[][];
  hours: number[];
  cost: number;
  gap: number;
  optimal: boolean;
};
export type Bundle = {
  f: Forecast;
  p: Plan;
  r: Roster;
  rates: number[];
  daily: number;
  rate: number;
  overhead: number;
};
export const num = (n: number | null | undefined, d = 0) =>
  n == null
    ? "—"
    : n.toLocaleString("en-CA", {
        maximumFractionDigits: d,
        minimumFractionDigits: d,
      });
export const money = (n: number) => "$" + num(n);
export const pct = (n: number) => num(n * 100, 1) + "%";
export const date = (s: string, weekday = false) =>
  new Date(s + "T12:00:00").toLocaleDateString(
    "en-US",
    weekday
      ? { weekday: "short", day: "numeric", month: "short" }
      : { day: "numeric", month: "short" },
  );
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs: number[]) => sum(xs) / xs.length;
export const fmtWait = (n: number | null) =>
  n === null ? "Unstable" : num(n, 1) + " min";
export const peak = (rates: number[]) => rates.indexOf(Math.max(...rates));
export const clock = (h: number) => String(h).padStart(2, "0") + ":00";
export function profile(s: Store, rows: Future[]) {
  return rows.slice(0, 7).flatMap((row, k) => {
    const past = s.days
      .slice(-56)
      .filter(
        (d, i, a) =>
          (a.length - i + k) % 7 === 0 &&
          d.hourly.length === s.hours &&
          d.demand > 0,
      );
    const hourly = Array.from(
      { length: s.hours },
      (_, i) =>
        row.demand *
        (past.length
          ? mean(past.map((d) => d.hourly[i] / d.demand))
          : 1 / s.hours),
    );
    return [
      Math.max(...hourly.slice(0, s.hours / 2)),
      Math.max(...hourly.slice(s.hours / 2)),
    ];
  });
}
export async function api<T>(path: string, body?: unknown): Promise<T> {
  if (import.meta.env.MODE === "pages")
    return (await import("./demo/client")).request<T>(path, body);
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!res.ok) {
    const detail = (await res.json().catch(() => ({}))).detail;
    throw Error(
      Array.isArray(detail)
        ? detail
            .slice(0, 3)
            .map((e) => e.loc.slice(1).join(" · ") + " " + e.msg)
            .join(" / ")
        : detail ||
            "Could not calculate this plan. Check the server and try again.",
    );
  }
  return res.json();
}
export const service = (s: Store) => ({
  minutes: s.minutes,
  wage: s.wage,
  stations: s.stations,
  hours: s.hours,
  target: s.target,
});
export async function analyze(s: Store): Promise<Bundle> {
  const f = await api<Forecast>("forecast", { days: s.days, method: s.method });
  const rates = profile(s, f.rows),
    daily = mean(f.rows.slice(0, 7).map((x) => x.demand)),
    rate = Math.max(...rates),
    overhead = mean(s.days.slice(-28).map((d) => d.other));
  const [p, r] = await Promise.all([
    api<Plan>("plan", {
      ...service(s),
      daily,
      rate,
      overhead,
      sigma: f.sigma,
      changes: s.changes,
      items: s.items,
      stages: s.stages,
      level: s.level,
    }),
    api<Roster>("schedule", {
      ...service(s),
      rates,
      team: s.team,
      start: s.start,
      rest: s.rest,
      minimum: s.minimum,
      skill: s.skill,
      fairness: s.fairness,
      locks: s.locks,
      overrides: s.overrides,
    }),
  ]);
  return { p, r, f, rates, daily, rate, overhead };
}
export function parseCSV(content: string): Day[] {
  const data = Papa.parse<Record<string, string>>(content.trim(), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (x) => x.trim().toLowerCase(),
  });
  if (data.errors.length)
    throw Error("Malformed CSV. " + data.errors[0].message);
  const keys = ["date", "demand", "sales", "labor", "other"];
  if (!keys.every((k) => data.meta.fields?.includes(k)))
    throw Error("Required columns are " + keys.join(", "));
  if (data.data.length < 28 || data.data.length > 1095)
    throw Error("Include 28 to 1,095 daily rows.");
  let last = 0;
  return data.data.map((r, i) => {
    const error = (s: string) => Error("Row " + (i + 2) + " · " + s);
    const t = Date.parse(r.date + "T00:00:00Z");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
      !Number.isFinite(t) ||
      new Date(t).toISOString().slice(0, 10) !== r.date ||
      (i && t - last !== 86400000)
    )
      throw error("Expected a unique, consecutive date in YYYY-MM-DD format.");
    last = t;
    const val = (x: string) => {
      if (!x?.trim() || !Number.isFinite(+x) || +x < 0)
        throw error("Use non-negative numbers.");
      return +x;
    };
    const demand = val(r.demand),
      hourly = r.hourly?.trim() ? r.hourly.split("|").map(val) : [];
    if (
      !Number.isInteger(demand) ||
      (hourly.length &&
        (hourly.some((x) => !Number.isInteger(x)) || sum(hourly) !== demand))
    )
      throw error("Check whole counts and hourly totals.");
    return {
      date: r.date,
      demand,
      sales: val(r.sales),
      labor: val(r.labor),
      other: val(r.other),
      hourly,
    };
  });
}
export function download(name: string, text: string, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: type + ";charset=utf-8" }),
  );
  a.download = "optima-" + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function csv(name: string, data: object[]) {
  download(
    name + ".csv",
    Papa.unparse(data, { escapeFormulae: true }),
    "text/csv",
  );
}
export function shifts(s: Store, b: Bundle) {
  return b.r.ok
    ? s.team.flatMap((e, i) =>
        b.r.grid[i].flatMap((x, j) =>
          x
            ? [
                {
                  name: e.name,
                  role: e.role,
                  date: b.f.rows[Math.floor(j / 2)].date,
                  start: clock(s.start + ((j % 2) * s.hours) / 2),
                  end: clock(s.start + ((1 + (j % 2)) * s.hours) / 2),
                  hours: s.hours / 2,
                  cost: (e.wage * s.hours) / 2,
                },
              ]
            : [],
        ),
      )
    : [];
}
export type Action = { title: string; body: string; page: number; tag: string };
export function advice(s: Store, b: Bundle): Action[] {
  const { p, f, r, rates } = b,
    j = peak(rates),
    t = s.start + ((j % 2) * s.hours) / 2;
  const a: Action[] = [];
  if (!r.ok)
    a.push({
      title: "Resolve schedule conflicts",
      body: r.issues[0],
      page: 2,
      tag: "Staffing",
    });
  if (p.required !== s.stations)
    a.push({
      title:
        p.required > 50
          ? "Review service capacity"
          : (p.required > s.stations ? "Add " : "Test removing ") +
            Math.abs(s.stations - p.required) +
            " peak station" +
            (Math.abs(s.stations - p.required) === 1 ? "" : "s"),
      body:
        date(f.rows[Math.floor(j / 2)].date, true) +
        " · " +
        clock(t) +
        "–" +
        clock(t + s.hours / 2) +
        " needs " +
        (p.required > 50 ? "over 50" : p.required) +
        " servers to meet the " +
        s.target +
        " min mean wait target at peak.",
      tag: "Queue",
      page: 3,
    });
  for (const i of [...p.items].sort((a, b) => b.risk - a.risk))
    if (i.buy)
      a.push({
        title: "Reorder " + num(i.buy) + " · " + i.name,
        body:
          num(i.stock, 1) +
          " on hand, reorder point " +
          num(i.rop, 1) +
          ". Estimated lead-time stockout risk " +
          pct(i.risk) +
          "." +
          (i.limited ? " Order cap applied." : ""),
        page: 4,
        tag: "Inventory",
      });
  for (const x of p.flow.stages.filter((x) => x.bottleneck))
    a.push({
      title: "Review " + x.name + " capacity",
      body:
        "The line handles " +
        num(x.cap, 1) +
        "/h. " +
        (x.gain
          ? "One more resource would add " + num(x.gain, 1) + "/h in capacity."
          : "Other stages also limit output. Expand them together."),
      tag: "Process",
      page: 5,
    });
  if (r.ok && r.assigned.some((v, i) => v > r.required[i]))
    a.push({
      title: "Check surplus shifts",
      body: "Weekly limits or locks may require extra staff. Compare coverage before changing assignments.",
      page: 2,
      tag: "Staffing",
    });
  return a;
}
export function report(s: Store, b: Bundle) {
  const { p, r, f } = b;
  const week = s.days.slice(-7);
  return [
    "OPTIMA   /   Operations decision report",
    s.name +
      " · " +
      (s.demo
        ? "Synthetic demo"
        : "Imported history · verify planning assumptions") +
      " · CAD",
    "History through " +
      s.days.at(-1)!.date +
      " · planning week starts " +
      f.rows[0].date,
    "",
    "Executive summary",
    "Last 7 days: " +
      num(sum(week.map((x) => x.demand))) +
      " visits, " +
      money(sum(week.map((x) => x.sales))) +
      " revenue, " +
      money(sum(week.map((x) => x.labor + x.other))) +
      " total operating costs.",
    "Next 7 days: " +
      num(b.daily * 7) +
      " forecast visits. Peak " +
      num(b.rate, 1) +
      "/hour. Current peak wait: " +
      fmtWait(p.service.wait) +
      ". Required peak servers: " +
      (p.required > 50 ? ">50" : p.required) +
      ".",
    r.ok
      ? "Optimized weekly payroll: " +
        money(r.cost) +
        " for " +
        sum(r.hours) +
        " hours."
      : "Schedule unavailable. " + r.issues.join(" "),
    "Process capacity: " +
      num(p.flow.capacity, 1) +
      "/h. " +
      p.items.filter((i) => i.buy).length +
      " items at or below reorder point.",
    "",
    "Actions & expected effects",
    ...advice(s, b).map((x) => x.title + " — " + x.body),
    "",
    "Alternatives · daily estimates",
    ...p.scenarios.map(
      (x) =>
        x.name +
        " · " +
        money(x.cost) +
        " · " +
        fmtWait(x.wait) +
        " peak wait · " +
        pct(x.risk) +
        " worst SKU risk · " +
        num(x.output) +
        " mean jobs (" +
        num(x.low) +
        "–" +
        num(x.high) +
        " simulated P5–P95)",
    ),
    "",
    "Assumptions & limitations",
    f.method +
      " · chronological " +
      f.test +
      "-day holdout, RMSE " +
      num(f.scores.find((x) => x.method === f.method)!.rmse, 2) +
      ". Historical errors may not repeat.",
    "M/M/c peak model, mean service " +
      s.minutes +
      " min, target " +
      s.target +
      " min. Missing or incompatible hourly profiles use flat demand.",
    "Two equal blocks/day, minimum " +
      s.minimum +
      " staff, one shift per person/day. Verify compliance, breaks and prior-week rest manually.",
    "Independent demand and lead time, service level " +
      pct(s.level) +
      ", no outstanding orders. Order caps take precedence over EOQ. Validate consumption rates and shelf life.",
    "Scenario costs assume constant crews, historical non-labor costs and annual ordering/holding cost divided by 365. Throughput is a daily capacity bound. No guaranteed savings.",
  ].join("\n");
}
