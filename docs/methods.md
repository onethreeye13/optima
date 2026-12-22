# Models and validation

## Demand

Each unit provides 28–1,095 consecutive daily values. The final min(28, floor(n/4)) observations are held out in a single contiguous block. A model predicts that entire block from the earlier observations, without updating from held-out actuals. A successful candidate is refit on the full history for 31 forward days. Auto selects the lowest holdout RMSE. The same holdout is used for selection and comparison, so its score is not an independent final evaluation.

| Method | Specification |
| --- | --- |
| Naive | Repeat last observation |
| Seasonal naive | Repeat final seven observations |
| Moving average | Constant mean of last seven days |
| SES | Fitted single exponential smoothing |
| Holt-Winters | Additive damped trend and additive weekly seasonality |
| ARIMA | Fixed order (1,1,1), without a hyperparameter search |

Forecasts are floored at zero. Unstable fits are omitted. With error e = actual − forecast, CFE = Σe, MAD = mean(abs(e)), MSE = mean(e²) and RMSE = √MSE. Negative CFE means overforecasting in aggregate. MAPE averages absolute percentage errors on positive actuals only. It is undefined if all actuals in the holdout are zero. An indicative range adds and subtracts the 90th percentile of absolute holdout errors, rounded to the higher order statistic. The band pools horizons and has no calibrated coverage guarantee. The trend is a least-squares slope and the weekly statistic is lag-seven correlation.

Hourly profiles average hourly shares on matching weekdays over the last 56 days. The peak within each half of the opening window drives that block's staffing requirement. Days without matching profiles use uniform demand. Altering hours can invalidate historical profiles. The overview uses the peak across 14 blocks. Service workload divides forecast visits times mean service minutes by total paid minutes.

## Queue and simulation

One FCFS line serves c identical stations. Arrivals follow a Poisson process. With hourly arrival rate λ and mean service duration m minutes, μ = 60/m and ρ = λ/(cμ). At ρ ≥ 1 the steady-state metrics are undefined. Capacity is cμ.

For exponential service set a = λ/μ, B₀ = 1 and Bₖ = aBₖ₋₁/(k + aBₖ₋₁). The Erlang C delay probability is Bc/(1 − ρ + ρBc). Wq in minutes equals this probability times m/[c(1 − ρ)]. For M/D/1 and M/Ek/1, Wq = ρm(1 + CV²)/[2(1 − ρ)], with CV² of 0 and 1/k respectively. P(wait) = ρ for one server. Lq = λWq/60. Time in system equals Wq + m. The staffing rule selects the smallest stable integer crew with mean wait at or below target, reporting above 50 when the search limit is exceeded.

The event simulator samples a Poisson number of arrivals and sorts uniform event times conditional on the count. Each customer takes the next free station. It records actual queue durations and integrates the queue over the observation window. The interactive runs start empty, stop admitting at closing and count waiting time for all admitted customers. Daily payroll excludes any overtime spent clearing the line. Finite-day estimates, particularly under overload, differ from steady state. Multiple fixed or Erlang servers are simulation-only.

### Reproducible check

Run python -m tests.benchmark. Each row uses 60 replications, 10 hours of warm-up per run and 200 measured hours, with a five-minute mean service time, 6 arrivals per hour per station and seed 73. Erlang shape is 2. Units are minutes.

| Model | Analytical wait | Simulated wait | Relative difference |
| --- | ---: | ---: | ---: |
| M/M/1 | 5.0000 | 5.0569 | +1.14% |
| M/M/2 | 1.6667 | 1.6499 | −1.00% |
| M/D/1 | 2.5000 | 2.4891 | −0.44% |
| M/E₂/1 | 3.7500 | 3.7544 | +0.12% |

Finite random samples produce small deviations. The tests allow a 6% relative tolerance on the mean queue length and wait in these four cases. Results do not establish accuracy for real shops.

## Workforce

SciPy MILP with HiGHS uses a binary assignment for every employee and half-day block and a nonnegative continuous deviation per employee. Each block lasts h hours. Weekly hours Hᵢ equal h times assigned blocks. Required staffing Rⱼ is the larger of the minimum and the queue requirement, unless a positive manual override replaces the queue requirement.

Minimize Σ wageᵢ Hᵢ + fairness × Σ |Hᵢ − h Σ Rⱼ / team size|. Two linear inequalities per employee represent the absolute value. The fairness penalty is a preference. Displayed payroll excludes that penalty.

Hard constraints include availability, shift locks, weekly bounds, one shift per day, rest between successive days, coverage and at least one worker with the designated skill or role per block. No jurisdiction-specific compliance is claimed. No previous-week schedule is assumed. A four-second solver budget and 0.1% gap tolerance bound the main search. A feasible incumbent can be returned with its gap and status. A missing incumbent never yields an invented assignment.

Direct checks identify conflicting locks, missing skills, insufficient availability and impossible bounds. If the solver proves infeasibility, a second solve removes coverage and skill minimums to distinguish individual restrictions from collective coverage conflicts. This diagnostic is not a minimal conflict set.

## Inventory

For usage u, d = u times forecast mean daily visits for the next seven days. Demand deviation σ is u times the sample standard deviation of the last 56 observed days, or all observations when fewer exist. Annual demand D = 365d. For fixed order fee K and yearly holding cost H, EOQ = √(2DK/H).

Assuming independent demand increments and lead time L with standard deviation s, lead-time variance is Lσ² + d²s². Safety stock is the normal target quantile times its square root. ROP = dL + safety stock. Risk is the normal upper tail above current stock. Risk is deterministic at zero variance. At or below ROP the proposed order covers one EOQ plus any shortfall, rounded up and subject to an optional days-of-use limit. The minimum active cap is one unit. Review perishability, storage and outstanding orders manually.

Annual policy cost = DK/Q + H(Q/2 + safety stock). Compare EOQ, capped batch and D/12. Policy cost assumes repeated stationary batches. A one-time recovery purchase can differ. ABC uses declining annual usage value, assigning the item that crosses the 80% or 95% boundary to the earlier class.

## Process and scenarios

A numbered step can contain simultaneous tasks. Every job needs all tasks within each step. Stage capacity equals 60 times resources divided by minutes per job. Line capacity is the minimum. Cycle time equals 60 divided by line capacity. No-queue throughput time sums the longest duration of each step. Little's Law yields a no-queue WIP estimate below capacity only. Variable arrivals, queues and rework can increase WIP. The gain column increases each stage’s resource count by one in isolation and recomputes the minimum.

All scenarios reuse 2,000 standard normal draws with seed 44. Demand factors scale both historical volatility and forecast mean. Daily completions are clipped to zero and the smaller of process and station capacity times open hours. P5–P95 describes simulated variation under those assumptions. Resizing the day spreads the same visits across the new duration. An absence removes one station rather than triggering a shift-level reoptimization.

Daily cost includes crew × hours × wage, average non-labor spend over the last 28 days and annual inventory policy cost divided by 365. Avoid double counting ordering and holding costs when preparing non-labor inputs. Savings are baseline minus option cost. The Pareto test uses peak mean queue wait and daily cost among stable queues. Stockouts and process saturation are shown separately. Throughput bounds do not model lost sales or stockouts. These estimates are conditional projections.
