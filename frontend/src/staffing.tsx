import { useState, useEffect } from "react";
import { Download, Plus, LockKeyhole } from "lucide-react";
import { type Props, Table, Panel, Field, Select, Stats, Form } from "./ui";
import {
  type Comparison,
  api,
  service,
  shifts,
  csv,
  num,
  money,
  pct,
  date,
  clock,
  sum,
} from "./core";
export function QueuePage({ s, b, save }: Props) {
  const [q, set] = useState({
    ...service(s),
    rate: +b.rate.toFixed(3) || 0.01,
    dist: "Exponential",
    shape: 2,
  });
  const [data, result] = useState<Comparison>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [active, show] = useState(q);
  async function run() {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const r = await api<Comparison>("queue", q);
      result(r);
      show(q);
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    run();
  }, []);
  const row = data?.rows.find((x) => x.stations === active.stations);
  const target = data?.rows.find(
    (x) => x.stable && (x.wait ?? x.sim.wait ?? Infinity) <= active.target,
  );
  return (
    <>
      <Panel title="Service assumptions">
        <p>
          Start with the forecast peak. Test a standalone arrival rate or apply
          service settings to the entire workspace. Integrated planning uses
          M/M/c and forecast rates.
        </p>
        <Form submit={run} action={busy ? "Simulating…" : "Run simulation"}>
          <Field
            label="Arrivals / hour"
            value={q.rate}
            min={0.001}
            onChange={(rate) => set({ ...q, rate })}
          />
          <Field
            label="Service minutes"
            value={q.minutes}
            min={0.1}
            onChange={(minutes) => set({ ...q, minutes })}
          />
          <Field
            label="Stations"
            min={1}
            step={1}
            value={q.stations}
            onChange={(stations) => set({ ...q, stations })}
          />
          <Field
            label="Hours open"
            min={2}
            max={24}
            step={2}
            value={q.hours}
            onChange={(hours) => set({ ...q, hours })}
          />
          <Field
            label="Hourly wage"
            min={0.01}
            value={q.wage}
            onChange={(wage) => set({ ...q, wage })}
          />
          <Field
            label="Target wait (min)"
            min={0.01}
            value={q.target}
            onChange={(target) => set({ ...q, target })}
          />
          <Select
            label="Service distribution"
            value={q.dist}
            options={["Exponential", "Fixed", "Erlang"]}
            onChange={(dist) => set({ ...q, dist })}
          />
          {q.dist === "Erlang" && (
            <Field
              label="Erlang shape"
              step={1}
              min={1}
              value={q.shape}
              onChange={(shape) => set({ ...q, shape })}
            />
          )}
        </Form>
        {error && <p role="alert">{error}</p>}
      </Panel>
      {row && data && (
        <>
          <Stats
            items={[
              [active.stations + " stations · utilization", pct(row.rho)],
              ["Capacity / hour", num(row.capacity, 1)],
              ["Simulated mean wait", num(row.sim.wait, 2) + " min"],
              ["Simulated P90 wait", num(row.sim.p90, 2) + " min"],
            ]}
          />
          <Panel
            title="Staffing comparison"
            aside={
              <button
                disabled={busy}
                onClick={() =>
                  save({
                    minutes: active.minutes,
                    hours: active.hours,
                    stations: active.stations,
                    wage: active.wage,
                    target: active.target,
                  })
                }
              >
                Apply service settings
              </button>
            }
          >
            <p>
              {active.rate} arrivals/h · {active.dist} service ·{" "}
              {active.minutes} min · {data.runs} simulated days per option.{" "}
              {target
                ? "Lowest-cost tested option meeting the " +
                  active.target +
                  " min target is " +
                  target.stations +
                  " station(s)."
                : "No tested option meets the target."}
            </p>
            <Table
              headers={[
                "Servers",
                "Load",
                "Wait · min",
                "Sim. wait",
                "In system · min",
                "P(wait)",
                "Avg. queue",
                "Payroll/day",
              ]}
              rows={data.rows.map((x) => [
                <b className={x === row ? "purple" : ""}>
                  {x.stations}
                  {x === row ? " •" : ""}
                </b>,
                <span className={x.stable ? "" : "orange"}>{pct(x.rho)}</span>,
                x.stable ? num(x.wait, 2) : "Unstable",
                num(x.sim.wait, 2),
                x.stable ? num(x.total, 2) : "—",
                x.stable && x.prob != null ? pct(x.prob) : "—",
                num(x.length, 2),
                money(x.cost),
              ])}
            />
            <p>
              One shared line, Poisson arrivals. At or above 100% load, no
              steady state exists. Fixed and Erlang service with multiple
              servers use simulated waits for comparison. Dashes mark
              unavailable theoretical results.
            </p>
          </Panel>
          <Panel title="Wait distribution">
            <small>
              {row.sim.count.toLocaleString()} arrivals · starts empty each day.
              Simulated mean queue {num(row.sim.length, 2)} · probability of
              waiting {row.sim.prob == null ? "—" : pct(row.sim.prob)}. Finite
              days can understate congestion.
            </small>
            {row.sim.hist.map((x, i) => (
              <div className="bar" key={i}>
                <span>
                  {["< 1", "1 – 2", "2 – 5", "5 – 10", "10 – 20", "20+"][i]}{" "}
                  minutes<b>{num(x)}</b>
                </span>
                <div>
                  <i
                    style={{ width: (100 * x) / (row.sim.count || 1) + "%" }}
                  />
                </div>
              </div>
            ))}
          </Panel>
        </>
      )}
    </>
  );
}
export function RosterPage({ s, b, save }: Props) {
  const { f, r } = b;
  const [emp, edit] = useState(-1),
    [person, view] = useState("All staff"),
    [mode, set] = useState("Weekly schedule");
  const [rules, update] = useState({
    start: s.start,
    hours: s.hours,
    rest: s.rest,
    minimum: s.minimum,
    skill: s.skill,
    fairness: s.fairness,
    overrides: s.overrides,
  });
  const blank = {
    name: "",
    role: "Barista",
    skills: [],
    wage: 20,
    minimum: 0,
    maximum: 30,
    availability: Array(7).fill("Both"),
  };
  const [e, change] = useState(s.team[0] || blank);
  const dates = f.rows.slice(0, 7).map((x) => date(x.date, true)),
    h = s.hours / 2;
  const lockCount = Object.keys(s.locks).length;
  function toggle(i: number, j: number) {
    const k = i + "-" + j,
      locks = { ...s.locks };
    if (locks[k] !== undefined) delete locks[k];
    else locks[k] = !r.grid?.[i]?.[j];
    save({ locks });
  }
  return (
    <>
      <div className="tabs">
        {["Weekly schedule", "Team", "Rules & coverage"].map((x) => (
          <button
            key={x}
            className={mode === x ? "selected" : ""}
            onClick={() => set(x)}
          >
            {x}
          </button>
        ))}
      </div>
      {mode === "Weekly schedule" ? (
        <>
          {r.ok ? (
            <Stats
              items={[
                [
                  r.optimal ? "Weekly payroll" : "Feasible payroll",
                  money(r.cost),
                ],
                ["Total hours", num(sum(r.hours))],
                ["Required shifts", num(sum(r.required))],
                ["Surplus shifts", num(sum(r.assigned) - sum(r.required))],
              ]}
            />
          ) : (
            <Panel title="No verified schedule">
              <div role="alert">
                {r.issues.map((x, i) => (
                  <p key={i}>{x}</p>
                ))}
              </div>
              <button onClick={() => set("Rules & coverage")}>
                Review coverage
              </button>
            </Panel>
          )}
          <Panel
            title="Weekly schedule"
            aside={
              <div className="tools">
                {!!lockCount && (
                  <button onClick={() => save({ locks: {} })}>
                    Clear {lockCount} locks
                  </button>
                )}
                {r.ok && (
                  <button
                    onClick={() =>
                      csv(
                        "schedule",
                        shifts(s, b).filter(
                          (x) => person === "All staff" || x.name === person,
                        ),
                      )
                    }
                  >
                    <Download />
                    Export CSV
                  </button>
                )}
              </div>
            }
          >
            <p>
              Early {clock(s.start)}–{clock(s.start + h)} · Late{" "}
              {clock(s.start + h)}–{clock(s.start + 2 * h)}. Click a filled
              block to exclude it or an open block to assign it. Click a lock
              again to release it. Other shifts are recalculated automatically.
            </p>
            <Select
              label="Employee view"
              options={["All staff", ...s.team.map((x) => x.name)]}
              value={person}
              onChange={view}
            />
            <Table
              headers={["Team", ...dates, "Hours"]}
              rows={[
                [
                  <b>Staff / need</b>,
                  ...dates.map((_, d) => (
                    <div className="coverage">
                      {[2 * d, 2 * d + 1].map((j) => (
                        <span
                          key={j}
                          className={
                            !r.ok
                              ? "orange"
                              : r.assigned[j] > r.required[j]
                                ? "purple"
                                : "green"
                          }
                        >
                          {r.ok ? r.assigned[j] : "—"}/
                          {r.required[j] > 50 ? ">50" : r.required[j]}
                        </span>
                      ))}
                    </div>
                  )),
                  "",
                ],
                ...s.team.flatMap((x, i) =>
                  person !== "All staff" && x.name !== person
                    ? []
                    : [
                        [
                          <>
                            <b>{x.name}</b>
                            <small>{x.role}</small>
                          </>,
                          ...dates.map((day, d) => (
                            <div className="blocks">
                              {[2 * d, 2 * d + 1].map((j) => {
                                const key = i + "-" + j,
                                  locked = s.locks[key] !== undefined,
                                  on = locked
                                    ? s.locks[key]
                                    : !!r.grid?.[i]?.[j],
                                  label = j % 2 ? "Late" : "Early";
                                return (
                                  <button
                                    key={key}
                                    aria-label={
                                      x.name +
                                      " " +
                                      day +
                                      " " +
                                      label +
                                      (locked
                                        ? " unlock"
                                        : on
                                          ? " exclude"
                                          : " assign")
                                    }
                                    title={
                                      locked
                                        ? "Release lock"
                                        : on
                                          ? "Exclude shift"
                                          : "Assign shift"
                                    }
                                    className={
                                      on ? (j % 2 ? "late" : "early") : ""
                                    }
                                    onClick={() => toggle(i, j)}
                                  >
                                    {locked && <LockKeyhole />}
                                    {on ? label : locked ? "Off" : "+"}
                                  </button>
                                );
                              })}
                            </div>
                          )),
                          r.ok ? r.hours[i] : "—",
                        ],
                      ],
                ),
              ]}
            />
            <small>
              Each cell shows early then late. Coverage and availability are
              hard constraints. Verify all breaks, labor rules and prior-week
              rest before use.
            </small>
          </Panel>
        </>
      ) : mode === "Team" ? (
        <>
          <Panel
            title="Employees"
            aside={
              <button
                onClick={() => {
                  edit(s.team.length);
                  change(blank);
                }}
              >
                <Plus />
                Employee
              </button>
            }
          >
            {emp >= 0 && (
              <div className="edit" key={emp}>
                <Form
                  action="Save employee"
                  submit={async () => {
                    const team = [...s.team];
                    team[emp] = e;
                    if (
                      await save({
                        team,
                        changes: s.changes.map((v) =>
                          v.absent && v.absent === s.team[emp]?.name
                            ? { ...v, absent: e.name.trim() }
                            : v,
                        ),
                      })
                    ) {
                      edit(-1);
                      view("All staff");
                    }
                  }}
                >
                  <label>
                    Name or alias
                    <input
                      required
                      value={e.name}
                      onChange={(x) => change({ ...e, name: x.target.value })}
                    />
                  </label>
                  <label>
                    Role
                    <input
                      required
                      value={e.role}
                      onChange={(x) => change({ ...e, role: x.target.value })}
                    />
                  </label>
                  <label>
                    Skills · comma separated
                    <input
                      defaultValue={e.skills.join(", ")}
                      onChange={(x) =>
                        change({
                          ...e,
                          skills: x.target.value
                            .split(",")
                            .map((y) => y.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                  </label>
                  {(["wage", "minimum", "maximum"] as const).map((k, i) => (
                    <Field
                      key={k}
                      label={["Hourly wage", "Min hours", "Max hours"][i]}
                      value={e[k]}
                      onChange={(v) => change({ ...e, [k]: v })}
                    />
                  ))}
                  {dates.map((day, d) => (
                    <Select
                      key={day}
                      label={day}
                      options={["Both", "Early", "Late", "Off"]}
                      value={e.availability[d]}
                      onChange={(v) =>
                        change({
                          ...e,
                          availability: e.availability.map((x, i) =>
                            i === d ? v : x,
                          ),
                        })
                      }
                    />
                  ))}
                </Form>
                <button onClick={() => edit(-1)}>Cancel</button>
              </div>
            )}
            <Table
              headers={[
                "Employee",
                "Role",
                "Skills",
                "Wage",
                "Hours",
                "Actions",
              ]}
              rows={s.team.map((x, i) => [
                x.name,
                x.role,
                x.skills.join(", "),
                money(x.wage),
                x.minimum + "–" + x.maximum,
                <div className="tools">
                  <button
                    onClick={() => {
                      edit(i);
                      change(x);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    disabled={s.team.length === 1}
                    onClick={async () => {
                      if (
                        confirm(
                          "Remove " +
                            x.name +
                            ", clear shift locks and remove scenarios using this absence?",
                        ) &&
                        (await save({
                          team: s.team.filter((_, j) => j !== i),
                          locks: {},
                          changes: s.changes.filter((v) => v.absent !== x.name),
                        }))
                      ) {
                        edit(-1);
                        view("All staff");
                      }
                    }}
                  >
                    Remove
                  </button>
                </div>,
              ])}
            />
          </Panel>
        </>
      ) : (
        <Panel title="Scheduling rules">
          <p>
            Two equal shifts per day, at most one per worker. Each needs one
            person with the specified role or skill. Fairness adds a dollar
            penalty per hour away from equal required hours. Zero overrides use
            M/M/c peak requirements.
          </p>
          <Form submit={() => save(rules)} action="Optimize week">
            {(["start", "hours", "rest", "minimum", "fairness"] as const).map(
              (k, i) => (
                <Field
                  key={k}
                  label={
                    [
                      "Opening hour",
                      "Hours open (even)",
                      "Min rest (h)",
                      "Min people / block",
                      "Fairness ($/h)",
                    ][i]
                  }
                  value={rules[k]}
                  step={k === "hours" ? 2 : 1}
                  onChange={(v) => update({ ...rules, [k]: v })}
                />
              ),
            )}
            <label>
              Required skill
              <input
                value={rules.skill}
                onChange={(e) => update({ ...rules, skill: e.target.value })}
              />
            </label>
            {rules.overrides.map((v, j) => (
              <Field
                key={j}
                label={
                  dates[Math.floor(j / 2)] +
                  " · " +
                  (j % 2 ? "late" : "early") +
                  " (" +
                  num(b.rates[j]) +
                  "/h)"
                }
                value={v}
                step={1}
                onChange={(v) =>
                  update({
                    ...rules,
                    overrides: rules.overrides.map((x, i) => (i === j ? v : x)),
                  })
                }
              />
            ))}
          </Form>
        </Panel>
      )}
    </>
  );
}
