# East Java Bird's Eye Chili Price Forecasting

Applied Statistics final project comparing price dynamics, multi-horizon evaluation, and seasonal projections for **Traditional Market vs Modern Market** chili prices in East Java (2022-2026), built on daily data from **Bank Indonesia PIHPS Nasional**.

The original Semester 3 course submission snapshot is preserved under Git tag [`v1.0-uas`](https://github.com/TOPIHITAMRAWR/jatim-chili-forecasting/tree/v1.0-uas).

## Live Demo (GitHub Pages)

Open the interactive dashboard directly in your browser (interface text is in Indonesian):

- **Live Dashboard:** [https://topihitamrawr.github.io/jatim-chili-forecasting/dashboard/](https://topihitamrawr.github.io/jatim-chili-forecasting/dashboard/)

### Dashboard Preview (45s Walkthrough)

<video src="assets/video_dashboard.mp4" controls width="100%">
  Your browser does not support embedded video. <a href="assets/video_dashboard.mp4">Watch or download the demo video</a>.
</video>

### Dashboard Features

The dashboard uses two display modes (`Ringkas` and `Teknis`) with a synchronized global **Market Channel** filter (`Kanal Pasar`: `Semua`, `Pasar Tradisional`, `Pasar Modern`). Series colors distinguish channels without relying on red warning lines: Amber (`#B45309`) for Traditional Market and Deep Petrol Teal (`#0F5C6E`) for Modern Market.

**Simple Mode (`Ringkas`, 3 tabs):**
1. **Ringkasan Harga:** average price, daily volatility (CV and spike count above 20%), forecast accuracy, and the full 1,504-day price history.
2. **Proyeksi Harga:** recursive forward forecast with 95% prediction intervals across 30-, 90-, and 360-day horizons.
3. **Rekomendasi & Simulasi:** channel-level inventory notes, a 12-month seasonal momentum calendar, and a budget calculator with 95% CI risk reserves.

**Technical Mode (`Teknis`, 6 tabs):**
1. **Ringkasan & Audit Data:** calendar coverage, train/test lock audit, and descriptive comparisons before and after causal imputation.
2. **EDA & Stasioneritas:** seasonal profiles, monthly averages, outlier checks, stationarity tests, and ACF/PACF diagnostics.
3. **CV & Seleksi Model:** candidate model comparison via rolling-origin cross-validation.
4. **Peramalan & Evaluasi Test:** static 377-day, rolling 7-day, and rolling 1-step holdout evaluation alongside daily and symmetric monthly views.
5. **Diagnostik & Metodologi:** residual diagnostics, split policy, and causal imputation documentation.
6. **Rekomendasi:** operational summary and 95% CI budget estimator aligned with the selected channel.

## Dataset Summary

Daily chili price observations in East Java from **January 1, 2022 to February 12, 2026** (**1,504 calendar days**):

| Series | Raw File | Available Rows | Missing Calendar Days |
| :--- | :--- | :---: | :---: |
| `Cabai_Rawit_Tradisional` | `final_komoditas_tradisional_cabai_rawit_2022_2026.csv` | 1,417 | 87 |
| `Cabai_Rawit_Modern` | `final_komoditas_modern_cabai_rawit_2022_2026.csv` | 1,493 | 11 |
| `Cabai_Merah_Tradisional` | `final_komoditas_tradisional_cabai_merah_2022_2026.csv` | 1,417 | 87 |
| `Cabai_Merah_Modern` | `final_komoditas_modern_cabai_merah_2022_2026.csv` | 1,493 | 11 |

### Train / Test Split
- **Train:** `2022-01-01` to `2025-01-31` (**1,127 days**)
- **Test (Holdout):** `2025-02-01` to `2026-02-12` (**377 days**, original `NaN` targets preserved; locked during model selection)
- **Symmetric Monthly Evaluation:** `2025-02` to `2026-01` (12 full months; the 12 partial days of February 2026 are excluded)

## Best Model Summary

Model selection was ranked by **mean rolling-origin CV MAE** strictly within the training split before opening the test set:

| Series | Best Model | CV MAE | CV RMSE | CV MAPE | Test MAE (`static_377day`) | Test RMSE | Test MAPE | Test sMAPE |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `Cabai_Rawit_Tradisional` | Ridge annual Fourier `K=2, alpha=1` + causal lags | 4,082.77 | 4,917.50 | 12.15% | 10,675.28 | 14,748.59 | 25.55% | 27.23% |
| `Cabai_Rawit_Modern` | Ridge annual Fourier `K=3, alpha=10` + causal lags | 5,286.12 | 6,171.40 | 7.10% | 8,985.06 | 11,487.53 | 11.98% | 12.58% |

> Notes: Daily test evaluation counts are **n = 364** for `Cabai_Rawit_Tradisional` (13 missing targets) and **n = 376** for `Cabai_Rawit_Modern` (1 missing target). Under short-horizon **rolling 1-step** tracking on the same holdout window, MAE drops to **Rp1,051.7** (MAPE **2.54%**) for Traditional Market and **Rp967.9** (MAPE **1.33%**) for Modern Market. The 95% prediction intervals use a normal approximation derived from rolling-origin CV RMSE without calibration on the test set.

## Repository Structure

```text
jatim-chili-forecasting/
├── assets/                             # README demo media
│   └── video_dashboard.mp4             # 45-second interactive dashboard walkthrough
├── data/
│   ├── raw/                            # 4 raw PIHPS Nasional CSV files (2022-2026)
│   └── processed/                      # Merged dataset, clean splits, test predictions, and audit JSON
├── notebooks/
│   ├── 01_eda_and_preprocessing.ipynb  # Calendar audit, causal imputation, EDA, outliers, ADF/KPSS, ACF/PACF
│   └── 02_modeling_and_evaluation.ipynb# Candidate models, CV, test evaluation, residual diagnostics, JSON export
├── src/
│   └── data_merger.py                  # Merges raw CSV files into the daily master dataset
├── dashboard/
│   ├── index.html                      # Interactive dashboard entry point
│   ├── styles.css                      # Glassmorphic layout and editorial palette
│   ├── app.js                          # Chart rendering, mode toggles, filter sync, and calculator logic
│   ├── forecast_addon.json             # Recursive 360-day future forecast payload
│   └── data/                           # EDA and modeling JSON/JS payloads served to the dashboard
├── generate_future_forecast.py         # Generates recursive 360-day Ridge projections
├── requirements.txt                    # Python dependencies
└── README.md
```

## Running Locally

1. **Install Python dependencies:**
   ```bash
   pip install -r requirements.txt
   ```
2. *(Optional)* **Rebuild the merged master dataset:**
   ```bash
   python src/data_merger.py
   ```
3. *(Optional)* **Regenerate the 360-day forecast payload:**
   ```bash
   python generate_future_forecast.py
   ```
4. **Serve the dashboard locally:**
   ```bash
   cd dashboard
   python -m http.server 8765 --bind 127.0.0.1
   ```
5. Open `http://127.0.0.1:8765` in your browser.

## Methodology & Limitations

- **Zero leakage:** No imputation is performed during dataset merging (`imputation_performed: false`). Causal forward-fill is applied strictly inside the training split, and the holdout set is opened only after model selection finishes.
- **Seasonal and causal lag features:** Ridge regression models use annual Fourier harmonics (`K=2` for Traditional Market, `K=3` for Modern Market), causal lags `(1, 2, 3, 7, 14, 21, 28)`, and rolling windows of `(7, 30)` days.
- **Rolling evaluation policy:** Expanding training history with model refits at month boundaries; 7-day evaluation blocks are non-overlapping and clipped at month boundaries.
- **Limitations:** Forecasts and budget estimates rely solely on historical price patterns and seasonality from January 2022 to February 2026. Weather shocks, logistics disruptions, and religious holiday demand spikes are not modeled.

## Data Source

- [Indonesia PIHPS Food Commodity Prices Dataset](https://www.kaggle.com/datasets/muhyusuf1112/indonesia-commodity-price-based-piphs-source) (Kaggle), sourced from **PIHPS Nasional (Pusat Informasi Harga Pangan Strategis) Bank Indonesia**, East Java region, 2022-2026.