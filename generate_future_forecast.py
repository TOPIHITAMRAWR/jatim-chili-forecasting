#!/usr/bin/env python3
"""Generate recursive 360-day Ridge forecasts and update dashboard model data."""

from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path

import numpy as np
import pandas as pd


ROOT = Path(__file__).resolve().parent
EDA_PATH = ROOT / "dashboard" / "data" / "eda_preprocessing.js"
RESULTS_PATH = ROOT / "dashboard" / "data" / "modeling_results.js"
EDA_PREFIX = "window.EDA_DATA = "
RESULTS_PREFIX = "window.MODELING_RESULTS = "
BASE_DATE = pd.Timestamp("2022-01-01")
FORECAST_DAYS = 360
LAGS = (1, 2, 3, 7, 14, 21, 28)
ROLLING_WINDOWS = (7, 30)

SERIES_CONFIG = {
    "Cabai_Rawit_Tradisional": {
        "K": 2,
        "alpha": 1.0,
        "champion": "Ridge annual Fourier K=2, alpha=1 + causal lags",
    },
    "Cabai_Rawit_Modern": {
        "K": 3,
        "alpha": 10.0,
        "champion": "Ridge annual Fourier K=3, alpha=10 + causal lags",
    },
}


def load_window_json(path: Path, prefix: str) -> dict:
    text = path.read_text(encoding="utf-8")
    if not text.startswith(prefix):
        raise ValueError(f"{path} tidak diawali prefix yang diharapkan: {prefix!r}")

    payload = text[len(prefix) :].strip()
    if payload.endswith(";"):
        payload = payload[:-1].rstrip()
    return json.loads(payload)


def fourier_frame(index: pd.DatetimeIndex, k: int) -> pd.DataFrame:
    """Match the annual Fourier and day-of-week features in the modeling notebook."""
    idx = pd.DatetimeIndex(index)
    elapsed = (idx - BASE_DATE).days.to_numpy(dtype=float)
    frame = pd.DataFrame(index=idx)
    for harmonic in range(1, k + 1):
        angle = 2 * np.pi * harmonic * elapsed / 365.25
        frame[f"annual_sin_{harmonic}"] = np.sin(angle)
        frame[f"annual_cos_{harmonic}"] = np.cos(angle)
    for day in range(1, 7):
        frame[f"dow_{day}"] = (idx.day_of_week == day).astype(float)
    return frame.astype(float)


def feature_row(history: np.ndarray, date: pd.Timestamp, k: int) -> pd.DataFrame:
    values = np.asarray(history, dtype=float)
    row = {f"lag_{lag}": values[-lag] for lag in LAGS}
    for window in ROLLING_WINDOWS:
        recent = values[-window:]
        row[f"rolling_mean_{window}"] = float(np.mean(recent))
        row[f"rolling_std_{window}"] = float(np.std(recent, ddof=1))
    row.update(
        fourier_frame(pd.DatetimeIndex([date]), k).iloc[0].to_dict()
    )
    return pd.DataFrame([row], index=pd.DatetimeIndex([date]))


def ridge_training_frame(
    series: pd.Series, k: int
) -> tuple[pd.DataFrame, pd.Series]:
    y = series.astype(float).asfreq("D")
    x = pd.DataFrame(index=y.index)
    for lag in LAGS:
        x[f"lag_{lag}"] = y.shift(lag)
    prior = y.shift(1)
    for window in ROLLING_WINDOWS:
        x[f"rolling_mean_{window}"] = prior.rolling(
            window, min_periods=window
        ).mean()
        x[f"rolling_std_{window}"] = prior.rolling(
            window, min_periods=window
        ).std()
    x = x.join(fourier_frame(y.index, k))
    frame = x.join(y.rename("target")).dropna()
    return frame.drop(columns="target"), frame["target"]


def fit_ridge(series: pd.Series, k: int, alpha: float) -> dict:
    x, target = ridge_training_frame(series, k)
    if len(target) < 60:
        raise ValueError("Observasi supervised Ridge tidak cukup.")
    mean = x.mean(axis=0)
    scale = x.std(axis=0, ddof=0).replace(0, 1).fillna(1)
    z = ((x - mean) / scale).to_numpy(dtype=float)
    y_mean = float(target.mean())
    centered_target = target.to_numpy(dtype=float) - y_mean
    identity = np.eye(z.shape[1])
    coef = np.linalg.solve(
        z.T @ z + alpha * identity,
        z.T @ centered_target,
    )
    return {"mean": mean, "scale": scale, "coef": coef, "y_mean": y_mean, "K": k}


def predict_ridge(state: dict, features: pd.DataFrame) -> np.ndarray:
    x = features.reindex(columns=state["mean"].index)
    z = ((x - state["mean"]) / state["scale"]).to_numpy(dtype=float)
    return state["y_mean"] + z @ state["coef"]


def forecast_recursive(
    state: dict, history: pd.Series, future_index: pd.DatetimeIndex
) -> pd.Series:
    safe_history = history.astype(float).copy()
    predictions = []
    for date in future_index:
        row = feature_row(safe_history.to_numpy(), date, state["K"])
        prediction = float(predict_ridge(state, row)[0])
        predictions.append(prediction)
        safe_history.loc[date] = prediction
    return pd.Series(predictions, index=future_index, dtype=float)


def historical_series(eda: dict, name: str) -> pd.Series:
    rows = eda["series_before_preprocessing"]
    if len(rows) != 1504:
        raise ValueError(f"Data historis harus 1.504 hari; ditemukan {len(rows)}.")

    frame = pd.DataFrame(rows)
    frame["Date"] = pd.to_datetime(frame["Date"], errors="raise")
    frame = frame.set_index("Date").sort_index()
    expected_index = pd.date_range("2022-01-01", "2026-02-12", freq="D")
    if not frame.index.equals(expected_index):
        raise ValueError("Tanggal historis harus lengkap dari 2022-01-01 s.d. 2026-02-12.")
    if name not in frame.columns:
        raise KeyError(f"Seri {name!r} tidak ditemukan pada data historis.")

    # Forward-fill is causal: each missing value uses only the last prior observation.
    series = pd.to_numeric(frame[name], errors="coerce").ffill()
    if series.isna().any() or not np.isfinite(series.to_numpy(dtype=float)).all():
        raise ValueError(f"Seri {name} masih memiliki nilai kosong/non-finite setelah ffill.")
    return series.astype(float)


def build_forecasts(eda: dict, results: dict) -> dict[str, list[dict]]:
    if eda.get("metadata", {}).get("calendar_days") != 1504:
        raise ValueError("metadata EDA tidak menyatakan 1.504 hari kalender.")

    last_date = pd.Timestamp(eda["series_before_preprocessing"][-1]["Date"])
    future_index = pd.date_range(
        last_date + pd.Timedelta(days=1), periods=FORECAST_DAYS, freq="D"
    )
    if future_index[0] != pd.Timestamp("2026-02-13") or future_index[-1] != pd.Timestamp(
        "2027-02-07"
    ):
        raise ValueError("Rentang forecast tidak sesuai dengan tanggal yang diminta.")

    champions = results.get("cv", {}).get("champions", {})
    forecasts = {}
    for name, config in SERIES_CONFIG.items():
        champion = champions.get(name)
        if not champion or champion.get("model") != config["champion"]:
            raise ValueError(f"Juara Ridge untuk {name} tidak cocok dengan konfigurasi.")
        cv_rmse = float(champion["cv_metrics"]["RMSE"])
        if not np.isfinite(cv_rmse) or cv_rmse < 0:
            raise ValueError(f"cv_rmse tidak valid untuk {name}: {cv_rmse}")

        history = historical_series(eda, name)
        state = fit_ridge(history, config["K"], config["alpha"])
        predictions = forecast_recursive(state, history, future_index)
        margin = 1.96 * cv_rmse
        forecasts[name] = [
            {
                "date": date.strftime("%Y-%m-%d"),
                "prediction": float(prediction),
                "lower_95": float(prediction - margin),
                "upper_95": float(prediction + margin),
            }
            for date, prediction in predictions.items()
        ]
    return forecasts


def build_insample_fit(eda: dict) -> dict[str, list[dict]]:
    fitted_by_series = {}
    expected_index = pd.date_range("2022-01-31", "2025-01-31", freq="D")

    for name, config in SERIES_CONFIG.items():
        training_history = historical_series(eda, name).loc[:"2025-01-31"]
        features, target = ridge_training_frame(training_history, config["K"])
        if not features.index.equals(expected_index) or len(target) != 1097:
            raise ValueError(
                f"Fitur in-sample {name} harus mencakup 1.097 hari "
                "dari 2022-01-31 s.d. 2025-01-31."
            )

        state = fit_ridge(training_history, config["K"], config["alpha"])
        fitted = predict_ridge(state, features)
        fitted_by_series[name] = [
            {"date": date.strftime("%Y-%m-%d"), "fitted": float(value)}
            for date, value in zip(features.index, fitted)
        ]
    return fitted_by_series


def save_window_json(path: Path, prefix: str, data: dict) -> None:
    serialized = prefix + json.dumps(data, ensure_ascii=False, indent=2) + ";\n"
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="\n",
            dir=path.parent,
            suffix=".tmp",
            delete=False,
        ) as temp_file:
            temp_file.write(serialized)
            temp_path = Path(temp_file.name)
        os.replace(temp_path, path)
    finally:
        if temp_path is not None and temp_path.exists():
            temp_path.unlink()


def main() -> None:
    eda = load_window_json(EDA_PATH, EDA_PREFIX)
    results = load_window_json(RESULTS_PATH, RESULTS_PREFIX)
    forecasts = build_forecasts(eda, results)
    results["insample_fit"] = build_insample_fit(eda)
    results["future_forecast_360d"] = forecasts
    save_window_json(RESULTS_PATH, RESULTS_PREFIX, results)

    for name, rows in forecasts.items():
        print(
            f"{name}: {len(rows)} hari, {rows[0]['date']} s.d. {rows[-1]['date']}; "
            f"cv_rmse={results['cv']['champions'][name]['cv_metrics']['RMSE']:.2f}"
        )
    print(f"Updated {RESULTS_PATH}")


if __name__ == "__main__":
    main()
