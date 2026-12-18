# Optima

**[Open the interactive demo ↗](https://onethreeye13.github.io/optima/)** · [Model validation](docs/methods.md) · [Run locally](#run-the-local-demo)

**Operations planning for small teams.** Turn daily traffic into a demand forecast, identify the service levels a shift must support, assign qualified staff and decide which supplies to reorder.

![Optima overview for the fictional Queen West location](docs/overview.png)

A café can have enough people on the payroll and still leave customers waiting. Optima connects the forecast to the busiest hour in each half-day, checks a waiting-time target, then tests whether the team can actually cover those shifts. Managers can change the assumptions and inspect the result. All included data describe two fictional Juniper Coffee locations. No account or paid API is required.

## Explore in the browser

[Try the GitHub Pages edition](https://onethreeye13.github.io/optima/) with two synthetic café locations. No installation or sign-in is needed. Start at Queen West, open **Queue simulator**, change **Stations** to 4, select **Run simulation** and then **Apply service settings**. Return to Overview to see the revised peak wait. Try locking a shift in **Workforce** or changing a lead time in **Inventory**.

For the public site, the Python forecast engine fits the example histories during the build. Switching methods selects the corresponding projections. The queue, stock, process and scenario models run in the browser. A Web Worker uses HiGHS WebAssembly to optimize the schedule. The published site accepts no CSV imports. Use fictional edits only, as settings are stored locally in the browser. Select **Demo info** to reset the examples. [Build and verification notes](docs/pages.md).

## Run the local demo

**Windows release archive.** Extract the entire archive. Install 64-bit Python 3.12 with the Python launcher for Windows, then double-click **start-windows.cmd**. The script creates a local virtual environment, installs dependencies and opens [Optima](http://127.0.0.1:8000) in your browser. Keep the terminal open. Stop with Ctrl+C. The prebuilt archive includes the web bundle. From a source checkout, install Node.js 24 as well.

**From source.** Use Python 3.12, Node.js 24 and npm. Run from the repository root in a POSIX shell.

~~~sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
cd frontend
npm ci
npm run build
cd ..
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
~~~

Open [the app](http://127.0.0.1:8000) or [interactive API documentation](http://127.0.0.1:8000/docs). For development, run the API with --reload and run npm run dev inside frontend in a second terminal. Vite proxies /api to port 8000. Different browser origins have separate local workspaces.

**Docker option.** Build and run locally with the following commands.

~~~sh
docker build -t optima .
docker run --rm -p 127.0.0.1:8000:8000 optima
~~~

## Five-minute walkthrough

1. Open **Overview** at Queen West. Click the calendar icon to set the historical end date. Historical totals can cover 1, 7 or 30 days. The weekly report and forward plans always use the latest observation.
2. Under **Demand forecast**, compare six candidate methods. Switch to seasonal naive and inspect how the next seven days change. Choose Auto again to restore the lowest holdout RMSE.
3. Open **Queue simulator**. Compare three and four stations under the same arrival rate. Inspect payroll, mean delay and the simulated tail. Applying the service settings updates the planning assumptions. A custom arrival rate stays in the simulator.
4. Under **Workforce**, try assigning an unavailable employee. The solver explains the conflict. Clear the lock, change the rules and export a feasible week. Filter by worker to see one person's shifts.
5. Inspect **Inventory** and **Process analysis**. Compare capped orders with unconstrained EOQ. Select a stage to change its time, step or resource count.
6. In **Scenario lab**, save an option with 30% more demand and one extra station. Compare output, queueing, inventory exposure and daily cost. Open **Decision assistant** to trace the active plan's actions to their inputs. Scenarios are comparisons and do not overwrite the baseline.
7. Download the decision report or individual CSVs under **Reports**. In **Settings**, import another unit's data or reset the demo. Reset discards all local edits and imported units after confirmation.

![Optimized weekly roster with coverage and employee view](docs/workforce.png)

## Architecture

~~~mermaid
flowchart TD
  A[CSV or seeded demo] --> B[React workspace]
  B <--> C[Browser storage]
  B --> D[FastAPI validation]
  D --> E[Forecast and validation]
  E --> F[Peak rates by block]
  F --> G[Queue and staffing targets]
  G --> H[Mixed integer roster]
  E --> I[Inventory policy]
  G --> J[Scenario comparison]
  I --> J
  K[Process capacity] --> J
  H --> L[Advice and exports]
  J --> L
~~~

The browser orchestrates API calls and builds hourly profiles, recommendations and exports. Python isolates models from the UI. Each API request carries the necessary inputs. Server-side business accounts and a database are unnecessary for this single-user release.

| Directory | What to look for |
| --- | --- |
| backend | Pydantic constraints, forecasting, FCFS simulation, SciPy MILP and planning logic |
| frontend/src | Typed React views, CSV handling, Recharts, decision rules and local persistence |
| data | Reproducible generator, two sample units, per-table CSVs and daily template |
| tests | Python, API, simulation benchmarks and an end-to-end Playwright workflow |
| docs | [Methods and validation](docs/methods.md), [input contract and API](docs/data-api.md) and screenshots |

## Verification

~~~sh
python -m pip install -r requirements-dev.txt
python -m pytest -q
python -m tests.benchmark
cd frontend
npm ci
npm test
npm run build
cd ..
python -m playwright install chromium
~~~

Start the built application on port 8000. In a second terminal with the same virtual environment, run **python tests/browser.py**. Set BROWSER_PATH to a Chromium executable if needed. Set CAPTURE=1 to regenerate both screenshots. The workflow uses a temporary browser profile and exercises edits, infeasibility, downloads, CSV import, persistence and navigation at mobile width. CI configuration also includes a Docker build.

## Local edition privacy and deployment boundaries

The app stores workspace inputs, shift locks, the active roster and scenario settings in unencrypted localStorage. The active schedule is recalculated on load and may change between equally good assignments. Export CSV for a fixed record. Use aliases for employees. Access to an individual schedule filter is not an access control. Clearing site data erases local changes.

Inputs travel to the configured FastAPI server. It keeps a bounded in-memory cache of the latest 16 distinct demand series and fitted results. Restarting the process clears it. No analytics SDK, external data feed or LLM is used. The development setup is for one trusted operator. Keep real data on a trusted local instance. Before exposing an Internet service, add authentication, authorization, transport protection, request and compute limits, logging controls and a retention policy. Explicitly review wage, rest and break rules for the intended jurisdiction.

## Scope and next work

- The two equal daily blocks trade flexibility for understandable coverage rules. Planned improvements include staggered shifts, skills by task, break windows and rolling multiweek rest.
- Current demand aggregation uses rolling 7-, 30- or 31-day totals. Extend validation to multiple rolling origins with horizon-specific intervals, holiday effects and calendar-month aggregation.
- Add receipt and expiry tracking, independent SKU demand histories, purchase orders and supplier calendars. Existing consumption estimates use per-visit coefficients.
- Extend scenario evaluation to full roster reoptimization and network simulation. Current cost, flow and risk estimates are screening tools.
- Optional multi-user persistence and deployment hardening should precede real shared use.

## License

Original code and synthetic data are provided under the [MIT License](LICENSE). Third-party packages retain their own terms. See [frontend notices](THIRD_PARTY_NOTICES.txt) for bundled runtime components, including Lucide and Inter.
