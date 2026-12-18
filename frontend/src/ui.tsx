import { useState, type ReactNode, type FormEvent } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
} from "recharts";
import {
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  ChartNoAxesCombined,
  UsersRound,
  Wallet,
  Timer,
  Download,
  ChevronRight,
  Package,
  GitFork,
  CalendarDays,
  Clock3,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import {
  type Bundle,
  type Store,
  type Action,
  advice,
  num,
  date,
  money,
  pct,
  sum,
  fmtWait,
  download,
  report,
  csv,
} from "./core";
export type Props = {
  s: Store;
  b: Bundle;
  save: (patch: Partial<Store>) => Promise<boolean>;
  go: (index: number) => void;
};
export function Field({
  label,
  value,
  onChange,
  min = 0,
  max,
  step = "any",
  hint,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number | string;
  hint?: string;
}) {
  return (
    <label title={hint}>
      {label}
      <input
        type="number"
        required
        min={min}
        max={max}
        step={step}
        defaultValue={value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </label>
  );
}
export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (x: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((x) => (
          <option key={x} value={x}>
            {x || "None"}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Panel({
  title,
  aside,
  children,
  cls = "",
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  cls?: string;
}) {
  return (
    <section className={"panel " + cls}>
      <header>
        <h2>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}
export function Form({
  children,
  submit,
  action = "Apply changes",
}: {
  children: ReactNode;
  submit: () => unknown;
  action?: string;
}) {
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="fields">{children}</div>
      <button className="primary">
        {action}
        <ArrowRight />
      </button>
    </form>
  );
}
export function Stats({ items }: { items: [string, ReactNode, string?][] }) {
  return (
    <div className="stats">
      {items.map(([label, v, n]) => (
        <section className="panel stat" key={label}>
          <span>{label}</span>
          <strong>{v}</strong>
          {n && <small>{n}</small>}
        </section>
      ))}
    </div>
  );
}
export function Table({
  headers,
  rows,
}: {
  headers: string[];
  rows: ReactNode[][];
}) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {headers.map((v, i) => (
              <th key={i}>{v}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Spark({ values, color }: { values: number[]; color: string }) {
  const hi = Math.max(...values),
    lo = Math.min(...values);
  const line = values
    .map(
      (v, i) =>
        (i ? "L" : "M") +
        (i * 100) / (values.length - 1) +
        "," +
        (33 - (29 * (v - lo)) / (hi - lo || 1)),
    )
    .join(" ");
  return (
    <svg
      className="spark"
      viewBox="0 0 100 42"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={"s" + color} x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".3" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={line + " L100,42 L0,42Z"} fill={"url(#s" + color + ")"} />
      <path
        d={line}
        stroke={color}
        strokeWidth="1.9"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}
export function DemandChart({
  s,
  b,
  n,
  horizon = 7,
}: {
  s: Store;
  b: Bundle;
  n: number;
  horizon?: number;
}) {
  const rows = [
    ...s.days.slice(-n).map((d, i) => ({
      day: d.date,
      actual: d.demand,
      future: i === n - 1 ? d.demand : undefined,
      band: i === n - 1 ? [d.demand, d.demand] : undefined,
    })),
    ...b.f.rows.slice(0, horizon).map((d) => ({
      day: d.date,
      actual: undefined,
      future: d.demand,
      band: [d.low, d.high],
    })),
  ];
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={rows}
          margin={{ top: 14, right: 17, left: -16, bottom: 0 }}
        >
          <defs>
            <linearGradient id="lav" x2="0" y2="1">
              <stop stopColor="#a995ff" stopOpacity=".34" />
              <stop offset="1" stopColor="#8871ff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="#313343"
            strokeDasharray="4 5"
          />
          <XAxis
            tickFormatter={(x) => date(x)}
            tickMargin={12}
            dataKey="day"
            minTickGap={30}
            tickLine={false}
            axisLine={false}
            height={33}
          />
          <YAxis
            tickFormatter={(v) => num(v)}
            width={62}
            domain={[
              (v: number) => Math.max(0, Math.floor((v * 0.9) / 10) * 10),
              "auto",
            ]}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ stroke: "#77758b", strokeDasharray: "3 4" }}
            content={({ active, payload }) => {
              const d = payload?.[0]?.payload;
              return active && d ? (
                <div className="tip">
                  {date(d.day, true)}
                  <b>
                    {num(d.actual ?? d.future)}{" "}
                    {d.actual != null ? "visits" : "forecast"}
                  </b>
                  {d.band && (
                    <small>
                      Range {num(d.band[0])}–{num(d.band[1])}
                    </small>
                  )}
                </div>
              ) : null;
            }}
          />
          <ReferenceLine
            x={s.days.at(-1)!.date}
            stroke="#838095"
            strokeDasharray="4 4"
          />
          <Area
            isAnimationActive={false}
            type="monotone"
            dataKey="band"
            stroke="none"
            fill="#52d7ce"
            fillOpacity={0.11}
          />
          <Area
            isAnimationActive={false}
            type="monotone"
            dataKey="actual"
            fill="url(#lav)"
            stroke="#ac95ff"
            strokeWidth={2.6}
          />
          <Area
            isAnimationActive={false}
            type="monotone"
            dataKey="future"
            fill="none"
            strokeDasharray="5 5"
            stroke="#55d8ca"
            strokeWidth={2.4}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Legend() {
  return (
    <div className="legend">
      <i />
      Actual <i />
      Forecast
    </div>
  );
}
export function Actions({
  actions,
  go,
}: {
  actions: Action[];
  go: Props["go"];
}) {
  return (
    <div>
      {actions.map((a, i) => {
        const Icon =
          a.page === 4
            ? Package
            : a.page === 5
              ? GitFork
              : a.page === 2
                ? CalendarDays
                : Clock3;
        return (
          <button className="action" key={i} onClick={() => go(a.page)}>
            <span className={"ico c" + a.page}>
              <Icon />
            </span>
            <div>
              <b>{a.title}</b>
              <small>{a.body}</small>
            </div>
            <ChevronRight />
          </button>
        );
      })}
    </div>
  );
}
function Gauge({ rho }: { rho: number }) {
  return (
    <div className="gauge">
      <svg viewBox="0 0 260 142" aria-hidden>
        <defs>
          <linearGradient id="arc">
            <stop stopColor="#7463f9" />
            <stop offset=".65" stopColor="#b597ff" />
            <stop offset="1" stopColor="#dac1ff" />
          </linearGradient>
        </defs>
        {Array.from({ length: 54 }, (_, i) => (
          <path
            key={i}
            d="M 19 128 L 5 128"
            strokeWidth="4.5"
            strokeLinecap="round"
            transform={"rotate(" + (i * 180) / 53 + " 130 128)"}
            stroke={
              i / 54 < rho ? (rho >= 1 ? "#ff9574" : "url(#arc)") : "#333549"
            }
            style={
              i / 54 < rho && rho < 1
                ? {
                    stroke:
                      "hsl(" +
                      (248 + i * 0.5) +
                      " 95% " +
                      (67 + i * 0.36) +
                      "%)",
                  }
                : {}
            }
          />
        ))}
      </svg>
      <div>
        <strong>{pct(rho)}</strong>
        <small>Peak utilization</small>
      </div>
    </div>
  );
}
export function Overview({
  s,
  b,
  go,
}: {
  s: Store;
  b: Bundle;
  go: Props["go"];
}) {
  const [period, set] = useState(7),
    [end, setEnd] = useState(s.days.length);
  const { p } = b,
    a = advice(s, b),
    q = p.service;
  const days = s.days.slice(0, end),
    n = Math.min(period, days.length);
  const stats = [
    {
      label: "Total demand",
      key: "demand",
      icon: UsersRound,
      color: "#b49aff",
    },
    { label: "Revenue", key: "sales", icon: Wallet, color: "#58d5bb" },
    { label: "Labor cost", key: "labor", icon: ShoppingBag, color: "#75b3ff" },
    {
      label: "Operating cost",
      key: "cost",
      icon: ChartNoAxesCombined,
      color: "#f2ae78",
    },
  ] as const;
  return (
    <>
      <div className="heading">
        <div>
          <h1>Operations overview</h1>
          <p>
            {s.name} <em>·</em> {date(days.at(-n)!.date)} –{" "}
            {date(days.at(-1)!.date)}, {days.at(-1)!.date.slice(0, 4)}
          </p>
        </div>
        <div className="tools">
          <div
            className="dater"
            title="Click the calendar to choose an end date"
          >
            <CalendarDays />
            <select
              aria-label="Reporting period"
              value={period}
              onChange={(e) => set(+e.target.value)}
            >
              <option value="1">Daily</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
            </select>
            <input
              aria-label="End date"
              type="date"
              min={s.days[0].date}
              max={s.days.at(-1)!.date}
              value={days.at(-1)!.date}
              onChange={(e) => {
                const k = s.days.findIndex((x) => x.date === e.target.value);
                if (k >= 0) setEnd(k + 1);
              }}
            />
          </div>
          <button
            className="primary"
            onClick={() => download("decision-report.txt", report(s, b))}
          >
            <Download />
            Weekly report
          </button>
        </div>
      </div>
      <div className="stats">
        {stats.map(({ label, key, icon: Icon, color }) => {
          const values = days.map((d) =>
              key === "cost" ? d.labor + d.other : d[key],
            ),
            now = sum(values.slice(-n)),
            then = sum(values.slice(-2 * n, -n)),
            delta = then && days.length >= 2 * n ? now / then - 1 : null;
          const Arrow = delta! >= 0 ? ArrowUpRight : ArrowDownRight;
          return (
            <section className="panel kpi" key={key}>
              <div>
                <Icon style={{ color }} />
                {label}
              </div>
              <strong>{key === "demand" ? num(now) : money(now)}</strong>
              {delta != null ? (
                <small>
                  <span
                    className={
                      delta >= 0 === (key === "sales" || key === "demand")
                        ? "green"
                        : "orange"
                    }
                  >
                    <Arrow />
                    {pct(Math.abs(delta))}
                  </span>{" "}
                  vs prior
                </small>
              ) : (
                <small>No comparison</small>
              )}
              {values.length > 1 && (
                <Spark values={values.slice(-14)} color={color} />
              )}
            </section>
          );
        })}
      </div>
      {end !== s.days.length && (
        <p className="note">
          The date filter applies to the four historical totals above. Planning
          views and the weekly report use the latest data through{" "}
          {s.days.at(-1)!.date}.
        </p>
      )}
      <div className="split">
        <Panel title="Demand outlook" aside={<Legend />}>
          <small>Daily visits · 21 days of history and a 7-day forecast</small>
          <DemandChart s={s} b={b} n={21} />
          <button className="foot" onClick={() => go(1)}>
            <TrendingUp />
            <span>
              <b>{num(b.daily * 7)} visits</b> expected next week
            </span>
            <ArrowRight />
          </button>
        </Panel>
        <Panel
          title="Service capacity"
          aside={
            <button
              className="link"
              aria-label="Explore queue"
              onClick={() => go(3)}
            >
              <ArrowUpRight />
            </button>
          }
        >
          <small>
            {s.stations} stations · {num(b.rate, 1)} arrivals per hour at peak
          </small>
          <Gauge rho={q.rho} />
          <div className="pairs">
            <span>
              Mean wait <b>{fmtWait(q.wait)}</b>
            </span>
            <span>
              Max capacity <b>{num(q.capacity, 1)}/hr</b>
            </span>
          </div>
          <button className="foot" onClick={() => go(3)}>
            <Timer />
            Simulate staffing
            <ArrowRight />
          </button>
        </Panel>
      </div>
      <div className="split">
        <Panel
          title="Recommended actions"
          aside={
            <button className="link" onClick={() => go(7)}>
              View all ({a.length}) <ArrowRight />
            </button>
          }
        >
          <Actions actions={a.slice(0, 3)} go={go} />
        </Panel>
        <Panel
          title="Inventory watch"
          aside={
            <button
              aria-label="View inventory"
              className="link"
              onClick={() => go(4)}
            >
              <ArrowUpRight />
            </button>
          }
        >
          <small>On hand as a share of reorder point</small>
          {[...p.items]
            .sort((a, b) => b.risk - a.risk)
            .slice(0, 4)
            .map((i) => (
              <div className="bar" key={i.sku}>
                <span>
                  {i.name}
                  <b>
                    {num(i.stock)} / {num(i.rop)}
                  </b>
                </span>
                <div>
                  <i
                    style={{
                      width:
                        Math.min(100, (100 * i.stock) / (i.rop || 1)) + "%",
                      background: i.buy ? "#f4ac77" : "#63cbb6",
                    }}
                  />
                </div>
              </div>
            ))}
        </Panel>
      </div>
      <Panel
        title="Weekly efficiency"
        aside={
          <button className="link" onClick={() => go(2)}>
            View schedule <ArrowRight />
          </button>
        }
      >
        <Table
          headers={[
            "Planned payroll",
            "Scheduled hours",
            "Visits / labor hour",
            "Service workload / paid hours",
            "SKUs to reorder",
            "Max stockout risk",
          ]}
          rows={[
            [
              b.r.ok ? money(b.r.cost) : "No feasible plan",
              b.r.ok ? num(sum(b.r.hours)) : "—",
              b.r.ok ? num((b.daily * 7) / sum(b.r.hours), 2) : "—",
              b.r.ok
                ? pct((b.daily * 7 * s.minutes) / 60 / sum(b.r.hours))
                : "—",
              p.items.filter((v) => v.buy).length,
              pct(Math.max(...p.items.map((i) => i.risk))),
            ],
          ]}
        />
        <small>
          Workload assumes every forecast visit needs {s.minutes} minutes of
          direct service. Paid hours include all scheduled roles.
        </small>
      </Panel>
    </>
  );
}
export function ForecastPage({ s, b, save }: Props) {
  const { f } = b,
    [h, setH] = useState(7),
    [n, setN] = useState(28);
  const rows = f.rows.slice(0, h),
    best = f.scores.find((z) => z.method === f.method)!,
    top = rows.reduce((a, z) => (a.demand >= z.demand ? a : z));
  return (
    <>
      <Stats
        items={[
          [
            h + "-day forecast",
            num(sum(rows.map((x) => x.demand))) + " visits",
          ],
          ["Peak · " + date(top.date), num(top.demand)],
          ["Trend / day", num(f.trend, 2)],
          ["7-day correlation", num(f.weekly, 2)],
        ]}
      />
      <Panel title="Demand forecast" aside={<Legend />}>
        <div className="tools">
          <Select
            label="Model"
            value={s.method}
            options={["Auto", ...f.scores.map((x) => x.method)]}
            onChange={(x) => save({ method: x })}
          />
          <Select
            label="Historical days"
            value={String(n)}
            options={["28", "56", "140"].filter((x) => +x <= s.days.length)}
            onChange={(x) => setN(+x)}
          />
          <Select
            label="Forecast days"
            value={String(h)}
            options={["1", "7", "30", "31"]}
            onChange={(x) => setH(+x)}
          />
          <button onClick={() => csv("forecast", rows)}>
            <Download />
            Export CSV
          </button>
        </div>
        <DemandChart s={s} b={b} n={n} horizon={h} />
        <p>
          Shading uses the 90th percentile of absolute holdout errors. This is
          an indicative range, without a coverage guarantee. Higher 7-day
          correlation suggests stronger weekly repetition.
        </p>
      </Panel>
      <Panel title="Model comparison">
        <p>
          Auto picks the lowest RMSE over the final {f.test} days. {f.method}{" "}
          missed by {num(best.mad, 1)} visits per day on average and{" "}
          {best.cfe === 0
            ? "had no net bias"
            : best.cfe < 0
              ? "overforecast overall"
              : "underforecast overall"}
          .{" "}
          {import.meta.env.MODE === "pages"
            ? "Demo forecasts were fitted on the full sample history during publication."
            : "Refit on all days for the live plan."}
        </p>
        <Table
          headers={["Method", "CFE", "MAD", "MSE", "RMSE", "MAPE"]}
          rows={f.scores.map((x) => [
            <b className={x.method === f.method ? "purple" : ""}>{x.method}</b>,
            num(x.cfe, 1),
            num(x.mad, 2),
            num(x.mse, 1),
            num(x.rmse, 2),
            x.mape == null ? "—" : num(x.mape, 2) + "%",
          ])}
        />
        <small>
          CFE sums actual minus predicted. MAD is mean absolute error. MSE and
          its square root RMSE penalize larger misses. MAPE excludes{" "}
          {best.excluded} zero days.{" "}
          {f.skipped.length
            ? "Skipped unstable fits: " + f.skipped.join(", ")
            : ""}
        </small>
      </Panel>
      <Panel title="Daily projection">
        <Table
          headers={["Date", "Visits", "Lower range", "Upper range"]}
          rows={rows.map((x) => [
            date(x.date, true),
            num(x.demand),
            num(x.low),
            num(x.high),
          ])}
        />
      </Panel>
    </>
  );
}
