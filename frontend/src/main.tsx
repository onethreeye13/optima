import { useState, useEffect, useRef } from "react";
import { ConfigFiles } from "./files";
import { createRoot } from "react-dom/client";
import {
  LayoutGrid,
  ChartSpline,
  CalendarDays,
  Timer,
  Package,
  Workflow,
  FlaskConical,
  Sparkles,
  FileText,
  Settings2,
  MapPin,
  ChevronDown,
  Menu,
  Download,
  Upload,
  Database,
  Check,
  ChevronsUpDown,
  Coffee,
  PanelLeft,
  ChevronRight,
  X,
  RotateCcw,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import {
  type Store,
  type Bundle,
  analyze,
  api,
  report,
  download,
  parseCSV,
  csv,
  shifts,
  advice,
} from "./core";
import { type Props, Panel, Actions, Overview, ForecastPage, Form } from "./ui";
import { QueuePage, RosterPage } from "./staffing";
import { Inventory, Process, Scenarios } from "./planning";
const demoSite = import.meta.env.MODE === "pages";
const key = demoSite ? "optima-pages-v1" : "optima-workspace-v1";
const repoURL = "https://github.com/onethreeye13/optima";

const pages = [
  "Overview",
  "Demand forecast",
  "Workforce",
  "Queue simulator",
  "Inventory",
  "Process analysis",
  "Scenario lab",
  "Decision assistant",
  "Reports",
  "Settings",
];
const icons = [
  LayoutGrid,
  ChartSpline,
  CalendarDays,
  Timer,
  Package,
  Workflow,
  FlaskConical,
  Sparkles,
  FileText,
  Settings2,
];
const subs = [
  "",
  "Compare forecasts and inspect out-of-sample errors.",
  "Plan coverage for the next seven days.",
  "Find a staffing level that meets your wait target.",
  "Balance replenishment cost and stockout risk.",
  "Find the stages that limit throughput.",
  "Test changes before committing resources.",
  "Recommendations drawn from your current plan.",
  "Download calculations and assumptions.",
  demoSite
    ? "Explore the two fictional cafés or reset your changes."
    : "Manage business units, imports and local data.",
];
function Reports({ s, b }: Props) {
  return (
    <>
      <Panel
        title="Weekly decision report"
        aside={
          <button
            className="primary"
            onClick={() => download("decision-report.txt", report(s, b))}
          >
            <Download />
            Download report
          </button>
        }
      >
        <pre>{report(s, b)}</pre>
      </Panel>
      <Panel title="CSV exports">
        <div className="tools">
          <button onClick={() => csv("forecast", b.f.rows)}>Forecast</button>
          <button onClick={() => csv("validation", b.f.scores)}>
            Model validation
          </button>
          {b.r.ok && (
            <button onClick={() => csv("schedule", shifts(s, b))}>
              Schedule
            </button>
          )}
          <button onClick={() => csv("inventory", b.p.items)}>Inventory</button>
          <button onClick={() => csv("scenarios", b.p.scenarios)}>
            Scenarios
          </button>
          <button onClick={() => csv("process", b.p.flow.stages)}>
            Process stages
          </button>
        </div>
      </Panel>
    </>
  );
}
function Settings({
  s,
  save,
  reset,
  create,
}: {
  s: Store;
  save: Props["save"];
  reset: () => void;
  create: (name: string) => void;
}) {
  const [name, rename] = useState(s.name),
    [unit, set] = useState(""),
    [error, fail] = useState("");
  const input = useRef<HTMLInputElement>(null);
  if (demoSite)
    return (
      <>
        <Panel title="Try Optima">
          <p>
            Switch between Queen West and Harbourfront in the location menu.
            Forecasts for both cafés were computed from synthetic histories when
            this site was built. Changes to staffing, costs, queueing and
            inventory are calculated in your browser.
          </p>
          <p>
            Try comparing three and four stations in Queue simulator. Then
            change a shift in Workforce or increase demand in Scenario lab.
          </p>
          <a
            className="repoLink"
            href={repoURL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Get the full version on GitHub ↗
          </a>
        </Panel>
        <Panel title="Demo data & privacy">
          <p>
            Only use fictional names and settings here. Imports are available in
            the local edition. This demo saves edits in this browser when
            storage is available. No operational inputs are submitted to a
            server.
          </p>
          <div className="tools">
            <button
              onClick={() =>
                csv(
                  "history",
                  s.days.map((d) => ({ ...d, hourly: d.hourly.join("|") })),
                )
              }
            >
              <Download />
              Export sample history
            </button>
            <button onClick={reset}>
              <RotateCcw />
              Reset all demo data
            </button>
          </div>
        </Panel>
      </>
    );
  async function load(file: File) {
    try {
      fail("");
      if (file.size > 2e6) throw Error("File exceeds 2 MB");
      const days = parseCSV(await file.text());
      if (
        confirm(
          "Replace this unit’s history and clear shift locks? Staff, inventory, process and scenarios will stay in place.",
        )
      )
        await save({ days, demo: false, method: "Auto", locks: {} });
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <>
      <Panel title="Import daily operations">
        <p>
          One row per date, ascending. Include 28–1,095 complete days. Use CAD
          for sales, labor and all other operating costs. Hourly counts start at
          opening and use | between values. They must sum to demand.
        </p>
        <div className="tools">
          <input
            hidden
            ref={input}
            type="file"
            accept=".csv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) load(f);
              e.target.value = "";
            }}
          />
          <button className="primary" onClick={() => input.current?.click()}>
            <Upload />
            Import CSV
          </button>
          <button
            onClick={() =>
              download(
                "template.csv",
                "date,demand,sales,labor,other,hourly\n",
                "text/csv",
              )
            }
          >
            <Download />
            CSV template
          </button>
          <button
            onClick={() =>
              csv(
                "history",
                s.days.map((d) => ({ ...d, hourly: d.hourly.join("|") })),
              )
            }
          >
            Export history
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <p>
          Import replaces history only. Check staff, inventory, stages and
          service parameters before relying on a new plan.
        </p>
      </Panel>
      <ConfigFiles s={s} save={save} />
      <Panel title="Locations & departments">
        <p>
          Use a separate unit for each department or site. A new unit begins
          with a copy of this configuration and history.
        </p>
        <div className="fields">
          <Form submit={() => save({ name: name.trim() })} action="Rename">
            <label>
              Current unit
              <input
                value={name}
                required
                onChange={(e) => rename(e.target.value)}
              />
            </label>
          </Form>
          <Form submit={() => create(unit.trim())} action="Create unit">
            <label>
              New unit
              <input
                required
                maxLength={50}
                value={unit}
                onChange={(e) => set(e.target.value)}
              />
            </label>
          </Form>
        </div>
      </Panel>
      <Panel title="Privacy & storage">
        <p>
          Settings, history, team aliases, shift locks, the calculated schedule
          and scenarios are stored unencrypted in this browser. Calculations
          send inputs to the connected Optima server. The server holds up to 16
          demand series in memory for repeated forecasts. Use a local server for
          sensitive information. Refreshing can recalculate equivalent
          schedules. Download a CSV to preserve an exact roster.
        </p>
        <button onClick={reset}>
          <RotateCcw />
          Reset all demo data
        </button>
      </Panel>
    </>
  );
}
function Logo() {
  return (
    <div className="brand">
      <svg width="34" height="34" viewBox="0 0 40 40" fill="none" aria-hidden>
        {Array.from({ length: 8 }, (_, i) => (
          <ellipse
            key={i}
            cx="20"
            cy="10"
            rx="5.5"
            ry="10"
            fill="currentColor"
            transform={`rotate(${i * 45} 20 20)`}
          />
        ))}
        <circle cx="20" cy="20" r="6" fill="#451126" />
      </svg>
      Optima
    </div>
  );
}
function App() {
  const [persistent, setPersistent] = useState(true);
  const [units, store] = useState<Store[]>([]),
    [index, select] = useState(0),
    [b, setB] = useState<Bundle>(),
    [page, nav] = useState(0);
  const [busy, wait] = useState(true),
    [error, fail] = useState(""),
    [open, toggle] = useState(false),
    [saved, flash] = useState(false),
    [revision, revise] = useState(0);
  useEffect(() => {
    if (!open) return;
    const closeMenu = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        toggle(false);
        document.querySelector<HTMLButtonElement>(".mobile")?.focus();
      }
    };
    window.addEventListener("keydown", closeMenu);
    return () => window.removeEventListener("keydown", closeMenu);
  }, [open]);
  const s = units[index];
  function go(n: number) {
    nav(n);
    toggle(false);
    fail("");
    window.scrollTo(0, 0);
  }
  async function apply(all: Store[], idx: number, refresh = false) {
    wait(true);
    fail("");
    try {
      const unit = all[idx];
      if (
        !unit.name ||
        unit.name.length > 60 ||
        all.some(
          (x, i) =>
            i !== idx && x.name.toLowerCase() === unit.name.toLowerCase(),
        )
      )
        throw Error("Use a unique unit name of 1–60 characters.");
      if (unit.team.some((x) => x.name.trim() === "All staff"))
        throw Error("Choose a distinct employee alias.");
      if (unit.changes.some((x) => x.name.trim().toLowerCase() === "baseline"))
        throw Error("Choose a scenario name other than Baseline.");
      if (unit.team.some((x) => x.name !== x.name.trim()))
        throw Error("Remove spaces at the start or end of employee aliases.");
      const next = await analyze(unit);
      try {
        localStorage.setItem(
          key,
          JSON.stringify({ units: all, index: idx, roster: next.r }),
        );
        setPersistent(true);
      } catch (err) {
        if (!demoSite) throw err;
        setPersistent(false);
      }
      store(all);
      select(idx);
      setB(next);
      if (refresh) revise((x) => x + 1);
      else {
        flash(true);
        window.setTimeout(() => flash(false), 1600);
      }
      return true;
    } catch (e) {
      fail((e as Error).message);
      return false;
    } finally {
      wait(false);
    }
  }
  async function init(reset = false) {
    try {
      wait(true);
      let cached = null;
      if (!reset)
        try {
          cached = localStorage.getItem(key);
        } catch (err) {
          if (!demoSite) throw err;
        }
      const prior = !reset && cached ? JSON.parse(cached) : null;
      await apply(
        prior?.units ?? (await api<Store[]>("demo")),
        prior?.index ?? 0,
        true,
      );
    } catch (e) {
      fail(String(e));
      wait(false);
    }
  }
  useEffect(() => {
    init();
  }, []);
  const reset = () => {
    if (
      confirm(
        "Erase all local units, imported histories and schedules and restore both demonstration locations?",
      )
    )
      init(true);
  };
  if (!b || !s)
    return (
      <div className="welcome">
        <Logo />
        {busy ? (
          "Analyzing demand and staffing…"
        ) : (
          <>
            <p role="alert">{error}</p>
            <button onClick={() => init()}>Retry</button>
            <button onClick={reset}>Restore demo</button>
          </>
        )}
      </div>
    );
  const props: Props = {
    s,
    b,
    go,
    save: (patch) =>
      apply(
        units.map((x, i) => (i === index ? { ...s, ...patch } : x)),
        index,
      ),
  };
  const views = [
    null,
    ForecastPage,
    RosterPage,
    QueuePage,
    Inventory,
    Process,
    Scenarios,
    null,
    Reports,
    null,
  ];
  const Page = views[page],
    actions = advice(s, b);
  return (
    <div className={"app " + (open ? "open" : "")} aria-busy={busy}>
      {open && (
        <button
          aria-label="Dismiss navigation"
          className="shade"
          onClick={() => toggle(false)}
        />
      )}
      <aside>
        <Logo />
        <nav id="workspace-nav">
          {pages.map((x, i) => {
            const Icon = icons[i];
            return (
              <div key={x}>
                {[0, 1, 6, 8].includes(i) && (
                  <h3>
                    {i === 0
                      ? "Workspace"
                      : i === 1
                        ? "Operations"
                        : i === 6
                          ? "Intelligence"
                          : "Manage"}
                  </h3>
                )}
                <button
                  aria-current={page === i ? "page" : undefined}
                  className={page === i ? "active" : ""}
                  onClick={() => go(i)}
                >
                  <Icon />
                  {x}
                  {i === 7 && <span className="counter">{actions.length}</span>}
                </button>
              </div>
            );
          })}
        </nav>
        <button className="business" onClick={() => go(9)}>
          <span className="ico">
            <Coffee />
          </span>
          <div>
            <b>{s.demo ? "Juniper Coffee" : s.name}</b>
            <small>{units.length} business units</small>
          </div>
          <ChevronsUpDown />
        </button>
      </aside>
      <main>
        <div className="top">
          <button
            className="mobile"
            aria-label="Open navigation"
            aria-expanded={open}
            aria-controls="workspace-nav"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <div className="crumb">
            <PanelLeft /> Workspace <ChevronRight /> <b>{pages[page]}</b>
          </div>
          <div className="grow" />
          <span className="badge">
            <i />
            {s.demo ? "Demo data" : "Imported history"}
          </span>
          <label className="location">
            <MapPin />
            <select
              aria-label="Location or department"
              value={index}
              onChange={(e) => apply(units, +e.target.value, true)}
            >
              {units.map((x, i) => (
                <option value={i} key={i}>
                  {x.name}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
          <button
            className="data"
            onClick={() => go(9)}
            aria-label="Manage data"
          >
            <Database />
            <span>{demoSite ? "Demo info" : "Data"}</span>
          </button>
        </div>
        <article key={revision + "-" + page}>
          {!persistent && (
            <p className="note">
              Browser storage is unavailable. Changes will last only for this
              session.
            </p>
          )}
          {page > 0 && (
            <div className="heading">
              <div>
                <h1>{pages[page]}</h1>
                <p>{subs[page]}</p>
              </div>
              <small>Data through {s.days.at(-1)!.date}</small>
            </div>
          )}
          {s.days.slice(-56).some((d) => d.hourly.length !== s.hours) && (
            <p className="note">
              Missing or mismatched hours. Forecast peaks use matching profiles
              where available and uniform traffic otherwise. Check hours in
              Workforce.
            </p>
          )}
          {!s.demo && (
            <p className="note">
              History imported · staff, stock and capacity remain user settings
              or demo defaults. Verify before use.
            </p>
          )}
          {Page ? (
            <Page {...props} />
          ) : page === 0 ? (
            <Overview {...props} />
          ) : page === 7 ? (
            <Panel title="Plan priorities">
              <Actions actions={actions} go={go} />
              <p>
                Rule-based advice uses the current forecast, service target,
                inventory thresholds and process capacity. Click a
                recommendation to inspect the inputs.
              </p>
            </Panel>
          ) : (
            <Settings
              {...props}
              reset={reset}
              create={(name) =>
                apply([...units, { ...s, name }], units.length, true)
              }
            />
          )}
          <footer>
            {s.demo
              ? "Synthetic demonstration · Juniper Coffee"
              : "Imported daily operations"}{" "}
            · CAD · {s.days.length} days of history
            {demoSite && (
              <>
                {" "}
                ·{" "}
                <a
                  href={repoURL}
                  className="repoLink"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View source ↗
                </a>
              </>
            )}
          </footer>
        </article>
      </main>
      {busy && (
        <div className="busy">
          <span>Updating plan…</span>
        </div>
      )}
      {saved && !busy && !error && (
        <div className="toast" role="status">
          <Check />
          {persistent ? "Saved locally" : "Updated for this session"}
        </div>
      )}
      {error && (
        <div className="toast error" role="alert">
          {error}
          <button aria-label="Close error" onClick={() => fail("")}>
            <X />
          </button>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
