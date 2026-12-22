import warnings
from functools import lru_cache
import numpy as np
from datetime import timedelta
from statsmodels.tsa.holtwinters import ExponentialSmoothing, SimpleExpSmoothing
from statsmodels.tsa.arima.model import ARIMA
from statsmodels.tools.sm_exceptions import ConvergenceWarning
from .schema import History


def metrics(actual, predicted):
    y = np.array(actual, dtype=float)
    e = y - np.array(predicted)
    nz = y != 0
    return dict(
        cfe=e.sum(),
        mad=np.abs(e).mean(),
        mse=(e**2).mean(),
        rmse=np.sqrt((e**2).mean()),
        mape=100 * np.abs(e[nz] / y[nz]).mean() if nz.any() else None,
        excluded=int((~nz).sum()),
    )


def predict(method, y, n):
    if method == "Naive":
        return np.repeat(y[-1], n)
    if method == "Seasonal naive":
        return np.resize(y[-7:], n)
    if method == "Moving average":
        return np.repeat(y[-7:].mean(), n)
    if method == "SES":
        model = SimpleExpSmoothing(y, initialization_method="estimated").fit()
    elif method == "Holt-Winters":
        model = ExponentialSmoothing(
            y,
            trend="add",
            seasonal="add",
            seasonal_periods=7,
            damped_trend=True,
            initialization_method="estimated",
        ).fit()
    else:
        model = ARIMA(y, order=(1, 1, 1)).fit()
    out = np.array(model.forecast(n))
    if not np.isfinite(out).all():
        raise ValueError("Invalid fit")
    return np.maximum(0, out)


@lru_cache(maxsize=16)
def fits(series):
    y = np.array(series, dtype=float)
    n = min(28, len(y) // 4)
    scores = []
    forecasts = {}
    skipped = []
    for method in [
        "Naive",
        "Seasonal naive",
        "Moving average",
        "SES",
        "Holt-Winters",
        "ARIMA",
    ]:
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore", RuntimeWarning)
                warnings.simplefilter("error", ConvergenceWarning)
                test = predict(method, y[:-n], n)
                pred = predict(method, y, 31)
            err = np.abs(y[-n:] - test)
            forecasts[method] = (pred, np.quantile(err, 0.9, method="higher"))
            scores.append(dict(method=method, **metrics(y[-n:], test)))
        except (
            ValueError,
            RuntimeError,
            ConvergenceWarning,
            np.linalg.LinAlgError,
            ZeroDivisionError,
            FloatingPointError,
        ):
            skipped.append(method)
    return sorted(scores, key=lambda s: s["rmse"]), forecasts, n, skipped


def forecast(req: History):
    series = tuple(d.demand for d in req.days)
    scores, forecasts, n, skipped = fits(series)
    chosen = scores[0]["method"] if req.method == "Auto" else req.method
    if chosen not in forecasts:
        raise ValueError("Selected model did not converge. Choose Auto or a baseline.")
    values, band = forecasts[chosen]
    dates = [req.days[-1].date + timedelta(days=n + 1) for n in range(len(values))]
    rows = [
        dict(date=d.isoformat(), demand=v, low=max(0, v - band), high=v + band)
        for d, v in zip(dates, values)
    ]
    y = np.array(series)
    corr = np.corrcoef(y[:-7], y[7:])[0, 1] if y[:-7].std() and y[7:].std() else 0
    return dict(
        scores=scores,
        method=chosen,
        test=n,
        skipped=skipped,
        rows=rows,
        weekly=float(corr),
        trend=np.polyfit(np.arange(len(y)), y, 1)[0],
        sigma=y[-56:].std(ddof=1),
    )
