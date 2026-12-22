# Forecasting Harga Cabai Rawit Jawa Timur

Proyek Praktikum Analisis Statistika Terapan: Komparasi dinamika harga, evaluasi multi-horizon, dan proyeksi musiman Pasar Tradisional vs Pasar Modern di Jawa Timur (2022–2026) berbasis data PIHPS Nasional Bank Indonesia.

## Struktur Direktori
- `data/` : Dataset mentah dan hasil prapemrosesan harga cabai rawit Jawa Timur.
- `notebooks/` : Jupyter Notebook eksplorasi data, uji stasioneritas, 6-fold CV, evaluasi holdout, dan diagnostik.
- `src/` : Modul penggabungan data (`data_merger.py`).
- `generate_future_forecast.py` : Skrip pembangkit proyeksi ex-ante hingga 360 hari ke depan.
- `dashboard/` : Aplikasi dashboard analitik interaktif berbasis web.

## Cara Menjalankan
1. Instal dependensi: `pip install -r requirements.txt`
2. Jalankan server lokal dashboard:
   ```bash
   cd dashboard
   python -m http.server 8765
   ```
3. Buka `http://localhost:8765` di browser.