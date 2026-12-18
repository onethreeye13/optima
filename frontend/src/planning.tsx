import { useState } from "react";
import { Download, Plus, ArrowRight } from "lucide-react";
import { type Props, Table, Panel, Field, Select, Stats, Form } from "./ui";
import { type Change, csv, num, money, pct, fmtWait, sum } from "./core";
export function Inventory({ s, b, save }: Props) {
  const { items } = b.p;
  const [idx, edit] = useState(-1),
    [x, set] = useState(s.items[0]),
    [level, setLevel] = useState(s.level * 100);
  const fields = {
    stock: "On hand",
    usage: "Units per visit",
    price: "Unit value ($)",
    lead: "Lead time (days)",
    deviation: "Lead time SD (days)",
    order: "Cost per order ($)",
    holding: "Holding ($/unit/year)",
    cover: "Max order days (0 = off)",
  };
  return (
    <>
      <Stats
        items={[
          ["Tracked SKUs", items.length],
          ["Reorder now", items.filter((x) => x.buy).length],
          ["Stock value", money(sum(s.items.map((x) => x.price * x.stock)))],
          ["Target service", pct(s.level)],
        ]}
      />
      <Panel
        title="Stock & replenishment"
        aside={
          <div className="tools">
            <button onClick={() => csv("inventory", items)}>
              <Download />
              CSV
            </button>
            <button
              onClick={() => {
                set({
                  name: "",
                  sku: "",
                  stock: 0,
                  usage: 1,
                  price: 1,
                  lead: 3,
                  deviation: 0,
                  order: 10,
                  holding: 1,
                  cover: 0,
                });
                edit(items.length);
              }}
            >
              <Plus />
              SKU
            </button>
          </div>
        }
      >
        {idx >= 0 && (
          <div key={idx} className="edit">
            <Form
              action="Save SKU"
              submit={async () => {
                const items = [...s.items];
                items[idx] = x;
                if (await save({ items })) edit(-1);
              }}
            >
              <label>
                SKU
                <input
                  required
                  value={x.sku}
                  onChange={(e) => set({ ...x, sku: e.target.value })}
                />
              </label>
              <label>
                Item & unit
                <input
                  required
                  value={x.name}
                  onChange={(e) => set({ ...x, name: e.target.value })}
                />
              </label>
              {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
                <Field
                  key={k}
                  label={fields[k]}
                  value={x[k]}
                  onChange={(v) => set({ ...x, [k]: v })}
                />
              ))}
            </Form>
            <div className="tools">
              <button onClick={() => edit(-1)}>Cancel</button>
              {idx < items.length && items.length > 1 && (
                <button
                  onClick={async () => {
                    if (
                      confirm("Remove this SKU?") &&
                      (await save({
                        items: s.items.filter((_, j) => j !== idx),
                      }))
                    )
                      edit(-1);
                  }}
                >
                  Remove SKU
                </button>
              )}
            </div>
          </div>
        )}
        <Table
          headers={[
            "Item",
            "ABC",
            "On hand",
            "Daily use",
            "Safety",
            "ROP",
            "Stockout risk",
            "Order now",
            "",
          ]}
          rows={items.map((v, i) => [
            <>
              {v.name}
              <small>{v.sku}</small>
            </>,
            v.abc,
            num(v.stock, 1),
            num(v.daily, 1),
            num(v.safety, 1),
            num(v.rop, 1),
            <span className={v.buy ? "orange" : "green"}>{pct(v.risk)}</span>,
            v.buy
              ? num(v.buy) + (v.limited ? " · capped" : "")
              : v.due == null
                ? "—"
                : "Review in " + Math.floor(v.due) + "d",
            <button
              onClick={() => {
                edit(i);
                set(s.items[i]);
              }}
            >
              Edit
            </button>,
          ])}
        />
        <p>
          Demand uses next week’s forecast × units per visit. Stockout risk is
          the chance of running out before a new delivery. At or below the
          reorder point (ROP), order a batch plus the shortfall. An optional
          per-order cap limits purchases to a whole number of units based on
          days of usage. Check shelf life and open orders.
        </p>
        <Form
          action="Update target"
          submit={() => save({ level: level / 100 })}
        >
          <Field
            label="Cycle service level (%)"
            value={level}
            min={50}
            max={99.99}
            onChange={setLevel}
          />
        </Form>
      </Panel>
      <Panel title="Annual ordering & holding costs">
        <Table
          headers={[
            "SKU",
            "Historical use/day",
            "Economic order quantity",
            "EOQ cost",
            "Capped policy",
            "Monthly orders",
          ]}
          rows={items.map((v, i) => [
            v.sku,
            num(
              (sum(s.days.map((d) => d.demand)) * s.items[i].usage) /
                s.days.length,
              1,
            ),
            num(v.eoq, 1),
            money(v.cost),
            money(v.policy),
            money(v.monthly),
          ])}
        />
        <p>
          Historical usage is inferred from visits. EOQ balances annual order
          and storage costs. ABC classes prioritize estimated annual consumption
          value.
        </p>
      </Panel>
    </>
  );
}
export function Process({ s, b, save }: Props) {
  const { flow } = b.p;
  const [idx, edit] = useState(0),
    [x, set] = useState(s.stages[0]);
  const groups = [...new Set(s.stages.map((x) => x.group))].sort(
    (a, b) => a - b,
  );
  return (
    <>
      <Stats
        items={[
          ["Line capacity", num(flow.capacity, 1) + "/h"],
          ["Cycle time", num(flow.cycle, 2) + " min"],
          ["No-queue flow time", num(flow.time, 2) + " min"],
          ["In process", flow.wip == null ? "Unstable" : num(flow.wip, 1)],
        ]}
      />
      <Panel
        title="Process flow"
        aside={
          <button
            onClick={() => {
              set({
                name: "",
                minutes: 1,
                resources: 1,
                group: Math.min(50, groups.at(-1)! + 1),
              });
              edit(s.stages.length);
            }}
          >
            <Plus />
            Stage
          </button>
        }
      >
        <p>
          Click a stage to edit. Steps run in numeric order. Tasks with the same
          step run in parallel and must all finish before the next step starts.
        </p>
        <div className="flow">
          {groups.map((g, k) => (
            <div key={g}>
              {!!k && <ArrowRight />}
              <div>
                <small>Step {g}</small>
                {s.stages.map(
                  (a, i) =>
                    a.group === g && (
                      <button
                        key={i}
                        className={
                          (flow.stages[i].bottleneck ? "bottle " : "") +
                          (idx === i ? "focus" : "")
                        }
                        onClick={() => {
                          edit(i);
                          set(a);
                        }}
                      >
                        <strong>{a.name}</strong>
                        {num(flow.stages[i].cap, 1)}/h · {a.resources} units
                        <small>
                          {flow.stages[i].bottleneck
                            ? "Bottleneck"
                            : pct(flow.stages[i].util) + " busy"}
                        </small>
                      </button>
                    ),
                )}
              </div>
            </div>
          ))}
        </div>
        <div key={idx} className="edit">
          <Form
            action="Save stage"
            submit={async () => {
              const stages = [...s.stages];
              stages[idx] = x;
              await save({ stages });
            }}
          >
            <label>
              Stage name
              <input
                required
                value={x.name}
                onChange={(e) => set({ ...x, name: e.target.value })}
              />
            </label>
            {(["group", "minutes", "resources"] as const).map((k, i) => (
              <Field
                key={k}
                label={["Step", "Minutes per job", "Parallel resources"][i]}
                value={x[k]}
                onChange={(v) => set({ ...x, [k]: v })}
              />
            ))}
          </Form>
          {idx < s.stages.length && s.stages.length > 1 && (
            <button
              onClick={async () => {
                const stages = s.stages.filter((_, i) => i !== idx);
                if (await save({ stages })) {
                  edit(0);
                  set(stages[0]);
                }
              }}
            >
              Remove stage
            </button>
          )}
        </div>
      </Panel>
      <Panel title="What would one more resource change?">
        <Table
          headers={[
            "Stage",
            "Utilization",
            "Current line capacity",
            "Capacity gain / hour",
          ]}
          rows={flow.stages.map((x) => [
            x.name,
            pct(x.util),
            num(flow.capacity, 2),
            num(x.gain, 2),
          ])}
        />
        <p>
          At {num(b.rate, 1)} peak arrivals/h, the line can complete{" "}
          {num(flow.throughput, 1)}/h. Little’s Law uses a no-queue flow time
          only when demand is below capacity.
        </p>
      </Panel>
    </>
  );
}
export function Scenarios({ s, b, save }: Props) {
  const blank: Change = {
    name: "Morning rush",
    demand: 30,
    wage: 0,
    delay: 0,
    speed: 0,
    extra: 1,
    hours: 0,
    absent: "",
    ordering: 0,
    loss: 0,
  };
  const [x, set] = useState(blank);
  const labels = {
    demand: "Demand change (%)",
    wage: "Wage change (%)",
    delay: "Extra lead days",
    speed: "Service time change (%)",
    extra: "Added stations",
    hours: "Added hours",
    ordering: "Order fee change (%)",
    loss: "Stock loss (%)",
  };
  return (
    <>
      <Panel title="New scenario">
        <p>
          Compare a constant daily crew against the baseline. Each selected
          absence removes one station all day. Negative changes reduce duration,
          cost or capacity.
        </p>
        <Form
          action="Save & compare"
          submit={async () => {
            if (await save({ changes: [...s.changes, x] }))
              set({ ...x, name: "" });
          }}
        >
          <label>
            Scenario name
            <input
              required
              value={x.name}
              onChange={(e) => set({ ...x, name: e.target.value })}
            />
          </label>
          {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
            <Field
              key={k}
              label={labels[k]}
              min={["delay", "loss"].includes(k) ? 0 : -95}
              value={x[k]}
              onChange={(v) => set({ ...x, [k]: v })}
            />
          ))}
          <Select
            label="Unavailable worker"
            value={x.absent}
            options={["", ...s.team.map((e) => e.name)]}
            onChange={(absent) => set({ ...x, absent })}
          />
        </Form>
      </Panel>
      <Panel
        title="Scenario comparison"
        aside={
          <button onClick={() => csv("scenarios", b.p.scenarios)}>
            <Download />
            CSV
          </button>
        }
      >
        <Table
          headers={[
            "Option",
            "Cost/day",
            "Savings",
            "Staff / target",
            "Peak wait",
            "Max SKU risk",
            "Output · P5–P95",
            "",
          ]}
          rows={b.p.scenarios.map((v, i) => [
            <b>
              {v.name}
              {v.efficient && <small className="green">Pareto efficient</small>}
            </b>,
            money(v.cost),
            money(v.saving),
            v.stations + " / " + (v.required > 50 ? ">50" : v.required),
            fmtWait(v.wait),
            pct(v.risk),
            num(v.output) + " · " + num(v.low) + "–" + num(v.high),
            i > 0 && (
              <button
                onClick={() =>
                  save({ changes: s.changes.filter((_, j) => j !== i - 1) })
                }
              >
                Remove
              </button>
            ),
          ])}
        />
        {b.p.scenarios.map((v, i) => (
          <p key={i}>
            <b>{v.name}</b> ·{" "}
            {v.required > v.stations
              ? "Increase peak staff to " +
                (v.required > 50 ? ">50" : v.required) +
                "."
              : "Peak wait target met."}{" "}
            {v.bottleneck ? "Process capacity limits peak flow. " : ""}
            {v.orders} SKUs need replenishment.
          </p>
        ))}
        <small>
          2,000 shared demand draws, capped by daily service and process
          capacity. Costs include payroll, historical non-labor spending and
          daily inventory costs. Pareto labels compare stable options on cost
          and mean queue wait only. Absences model capacity, without rerunning
          individual shifts.
        </small>
      </Panel>
    </>
  );
}
