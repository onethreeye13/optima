# Data contract and API

## Preparing data

All examples are synthetic. Run **python data/generate.py** to regenerate both locations using NumPy seeds 476 and 477. The files with suffix 1 correspond to Queen West and suffix 2 to Harbourfront. Each has 140 days beginning July 13, 2026, 14 fictitious employees, six inventory items and four stages. Hourly Poisson counts use separate weekend and weekday profiles with a gradual trend, a seasonal wave and daily noise. Revenue and historical cost inputs are synthetic aggregates. Service settings and stock snapshots are explicit assumptions in demo.json.

Use UTF-8 comma-separated files with one header. The browser accepts a maximum of 2 MB per upload. Templates are available in Settings. Use the files in data as populated examples. A successful import replaces the chosen table for the active unit. A failed validation leaves the previous workspace active. Replacing staff clears shift locks and removes absence scenarios that refer to missing aliases.

| File | Fields and units |
| --- | --- |
| days | date in YYYY-MM-DD, integer demand, sales in CAD, labor in CAD, other in CAD excluding labor and annualized ordering/holding costs. Optional hourly column contains pipe-separated nonnegative counts from opening, summing to demand. |
| team | Unique name or alias, role, pipe-separated skills, wage per hour, minimum and maximum weekly hours, availability. Supply seven pipe-separated values beginning on forecast day one. Each is Both, Early, Late or Off. |
| items | Unique sku, name including unit, stock on hand, usage per visit, price per unit, lead in days, deviation of lead time in days, fixed order fee, annual holding cost per unit, cover in days. Set cover to 0 for no cap. |
| stages | Unique name, positive integer group, minutes per job, positive integer resources. Equal group numbers denote parallel tasks for the same job. |

A unit holds one contiguous history. Create or select separate units for different locations or departments. Switching history does not infer any team's availability or product usage. Verify these manually. Opening times use local hours and cannot cross midnight.

## HTTP interface

Use the interactive schema at /docs or fetch /openapi.json for field bounds and request types. Send JSON to POST routes. A schema error returns HTTP 422. Infeasible staffing is a valid calculation with ok set to false.

| Route | Request | Response |
| --- | --- | --- |
| GET /api/demo | None | Both seeded workspaces |
| POST /api/forecast | days as an array of daily objects and optional method | 31 dated rows with lower and upper estimates, scores, selected method, skipped fits, trend and weekly correlation |
| POST /api/queue | rate in arrivals/hour, minutes per job, stations, hours, wage, target in minutes, dist and shape | Comparable analytical and simulated results, histogram counts and replications |
| POST /api/schedule | Service settings plus team, 14 peak rates, opening start, rest, minimum, skill, fairness, 14 overrides and locks | Coverage targets, grid, assigned hours and cost or conflict reasons |
| POST /api/plan | Service settings plus items, stages, level, daily forecast, sigma, peak rate, daily overhead and changes | Inventory, process, service and scenario estimates |

Service settings contain minutes, stations, hours, wage and target. Lock keys are zero-based employee index and block index separated by a hyphen. True forces assignment, false excludes it, and missing keys allow optimization. A zero block override uses forecast-driven coverage. Use the schema for the full scenario contract. The app allows up to 50 workers, 100 items, 50 stages and 10 saved alternatives per unit.

### Queue example

~~~sh
curl -X POST http://127.0.0.1:8000/api/queue \
  -H 'Content-Type: application/json' \
  -d '{"rate":12,"minutes":5,"stations":2,"hours":8,"wage":20,"target":2,"dist":"Exponential","shape":2}'
~~~

The row for two stations gives 50% utilization and mean analytical queue wait of 1.667 minutes. The single station is unstable at this arrival rate. A simulated day can still return a finite observed delay.
