# Forecasting Harga Cabai Rawit Jawa Timur

Proyek Praktikum Analisis Statistika Terapan: komparasi dinamika harga, evaluasi multi-horizon, dan proyeksi musiman **Pasar Tradisional vs Pasar Modern** di Jawa Timur (2022–2026) berbasis data **PIHPS Nasional Bank Indonesia**.

## Demo Interaktif (GitHub Pages)

Buka dashboard secara langsung di browser tanpa instalasi:

- **Live Dashboard:** [https://topihitamrawr.github.io/jatim-chili-forecasting/dashboard/](https://topihitamrawr.github.io/jatim-chili-forecasting/dashboard/)

### Fitur Dashboard
Filter segmen global (**Semua Pasar**, **Tradisional**, **Modern**) tersinkronisasi ke seluruh 5 tab:
1. **Ringkasan & Audit Data** — ringkasan dataset, cakupan kalender, dan perbandingan harga lintas pasar.
2. **EDA & Stasioneritas** — statistik deskriptif, deteksi outlier, uji stasioneritas, serta analisis ACF/PACF.
3. **CV & Seleksi Model** — perbandingan kandidat model melalui rolling-origin cross-validation.
4. **Peramalan & Evaluasi Test** — evaluasi out-of-sample, perbandingan aktual vs prediksi, interval prediksi, serta proyeksi ke depan.
5. **Diagnostik & Metodologi** — diagnostik residual, kebijakan split/imputasi kausal, dan dokumentasi metodologi.

## Ringkasan Dataset

Data harian harga cabai di Jawa Timur periode **1 Januari 2022 – 12 Februari 2026** (**1.504 hari kalender**):

| Seri | Sumber Mentah | Baris Tersedia | Hari Kalender Kosong |
| :--- | :--- | :---: | :---: |
| `Cabai_Rawit_Tradisional` | `final_komoditas_tradisional_cabai_rawit_2022_2026.csv` | 1.417 | 87 |
| `Cabai_Rawit_Modern` | `final_komoditas_modern_cabai_rawit_2022_2026.csv` | 1.493 | 11 |
| `Cabai_Merah_Tradisional` | `final_komoditas_tradisional_cabai_merah_2022_2026.csv` | 1.417 | 87 |
| `Cabai_Merah_Modern` | `final_komoditas_modern_cabai_merah_2022_2026.csv` | 1.493 | 11 |

### Pembagian Data (Train / Test Split)
- **Train:** `2022-01-01` s.d. `2025-01-31` (**1.127 hari**)
- **Test (Holdout):** `2025-02-01` s.d. `2026-02-12` (**377 hari**, target `NaN` dipertahankan; tidak digunakan saat seleksi model)
- **Evaluasi Bulanan Simetris:** `2025-02` s.d. `2026-01` (bulan parsial Februari 2026 / 12 hari dikecualikan)

## Ringkasan Model Terbaik

Seleksi model dilakukan berdasarkan **rata-rata MAE rolling-origin CV** pada data train (tanpa membuka data test):

| Seri | Model Terbaik | CV MAE | CV RMSE | CV MAPE | Test MAE (`static_377day`) | Test RMSE | Test MAPE | Test sMAPE |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `Cabai_Rawit_Tradisional` | Ridge annual Fourier `K=2, alpha=1` + causal lags | 4.082,77 | 4.917,50 | 12,15% | 10.675,28 | 14.748,59 | 25,55% | 27,23% |
| `Cabai_Rawit_Modern` | Ridge annual Fourier `K=3, alpha=10` + causal lags | 5.286,12 | 6.171,40 | 7,10% | 8.985,06 | 11.487,53 | 11,98% | 12,58% |

> Catatan: `n` evaluasi harian test adalah **364** hari (`Cabai_Rawit_Tradisional`, 13 target kosong) dan **376** hari (`Cabai_Rawit_Modern`, 1 target kosong). Interval prediksi 95% menggunakan pendekatan normal berbasis RMSE rolling-origin CV tanpa kalibrasi ke data test.

## Struktur Direktori

```text
jatim-chili-forecasting/
├── data/
│   ├── raw/                        # 4 CSV mentah PIHPS Nasional (2022–2026)
│   └── processed/                  # Data gabungan, bersih, split train/test, prediksi test & audit JSON
├── notebooks/
│   ├── 01_eda_and_preprocessing.ipynb   # Audit kalender, imputasi kausal, EDA, outlier, stasioneritas & ACF/PACF
│   └── 02_modeling_and_evaluation.ipynb # Kandidat model, CV, evaluasi test, diagnostik residual & ekspor JSON
├── src/
│   └── data_merger.py              # Penggabungan CSV mentah menjadi master dataset harian
├── dashboard/
│   ├── index.html                  # Halaman utama dashboard interaktif
│   ├── styles.css                  # Styling antarmuka
│   ├── app.js                      # Logika visualisasi & sinkronisasi filter
│   ├── forecast_addon.json         # Data tambahan proyeksi
│   └── data/                       # JSON & JS hasil EDA dan pemodelan untuk dashboard
├── generate_future_forecast.py     # Pembangkit proyeksi rekursif Ridge 360 hari ke depan
├── requirements.txt                # Daftar dependensi Python
└── README.md
```

## Cara Menjalankan Secara Lokal

1. **Instal dependensi Python:**
   ```bash
   pip install -r requirements.txt
   ```
2. *(Opsional)* **Bangun ulang dataset gabungan:**
   ```bash
   python src/data_merger.py
   ```
3. *(Opsional)* **Bangun ulang proyeksi 360 hari untuk dashboard:**
   ```bash
   python generate_future_forecast.py
   ```
4. **Jalankan server lokal dashboard:**
   ```bash
   cd dashboard
   python -m http.server 8765
   ```
5. Buka `http://localhost:8765` di browser.

## Metodologi Singkat
- **Tanpa kebocoran data (*zero leakage*):** imputasi pada master dataset tidak dilakukan di tahap merge (`imputation_performed: false`); imputasi kausal diterapkan secara terpisah, dan data test baru dibuka setelah seleksi model selesai.
- **Fitur musiman & lag kausal:** model Ridge memanfaatkan harmonik Fourier tahunan (`K=2` untuk Pasar Tradisional, `K=3` untuk Pasar Modern), lag `(1, 2, 3, 7, 14, 21, 28)`, serta *rolling window* `(7, 30)` hari.
- **Kebijakan rolling:** histori berkembang (*expanding*), parameter model di-refit pada batas bulan, dan blok evaluasi 7-hari bersifat non-overlapping (dipotong pada batas bulan).

## Sumber Data
- [Indonesia PIHPS Food Commodity Prices Dataset](https://www.kaggle.com/datasets/muhyusuf1112/indonesia-commodity-price-based-piphs-source) (Kaggle) — bersumber dari **PIHPS Nasional (Pusat Informasi Harga Pangan Strategis) Bank Indonesia**, periode 2022–2026, wilayah Jawa Timur.
