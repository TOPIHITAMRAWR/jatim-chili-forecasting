"""Merge East Java chili price CSV files into a daily master dataset."""

import csv
import json
import math
from datetime import date, timedelta
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[1]
RAW_DATA_DIR = PROJECT_ROOT / "data" / "raw"
PROCESSED_DATA_DIR = PROJECT_ROOT / "data" / "processed"

SOURCES = {
    "Cabai_Merah_Tradisional": {
        "filename": "final_komoditas_tradisional_cabai_merah_2022_2026.csv",
        "market": "Pasar Tradisional",
        "commodity": "Cabai Merah",
    },
    "Cabai_Merah_Modern": {
        "filename": "final_komoditas_modern_cabai_merah_2022_2026.csv",
        "market": "Pasar Modern",
        "commodity": "Cabai Merah",
    },
    "Cabai_Rawit_Tradisional": {
        "filename": "final_komoditas_tradisional_cabai_rawit_2022_2026.csv",
        "market": "Pasar Tradisional",
        "commodity": "Cabai Rawit",
    },
    "Cabai_Rawit_Modern": {
        "filename": "final_komoditas_modern_cabai_rawit_2022_2026.csv",
        "market": "Pasar Modern",
        "commodity": "Cabai Rawit",
    },
}

OUTPUT_COLUMNS = [
    "Cabai_Merah_Tradisional",
    "Cabai_Merah_Modern",
    "Cabai_Rawit_Tradisional",
    "Cabai_Rawit_Modern",
]


def read_source(path: Path) -> dict[date, float | None]:
    """Read only Date_Param and Jawa Timur, rejecting ambiguous duplicate dates."""
    with path.open("r", encoding="utf-8-sig", newline="") as source_file:
        reader = csv.DictReader(source_file)
        if not reader.fieldnames or not {"Date_Param", "Jawa Timur"}.issubset(
            reader.fieldnames
        ):
            raise ValueError(f"{path.name} must contain Date_Param and Jawa Timur")

        values = {}
        for row in reader:
            row_date = date.fromisoformat(row["Date_Param"])
            if row_date in values:
                raise ValueError(f"{path.name} contains duplicate date {row_date}")

            raw_value = row["Jawa Timur"].strip()
            value = float(raw_value) if raw_value else None
            values[row_date] = None if value is not None and math.isnan(value) else value
    return values


def main() -> None:
    PROCESSED_DATA_DIR.mkdir(parents=True, exist_ok=True)

    source_data = {}
    source_audit = {}
    for column, details in SOURCES.items():
        path = RAW_DATA_DIR / details["filename"]
        values = read_source(path)
        source_data[column] = values
        source_audit[details["filename"]] = {
            "market": details["market"],
            "commodity": details["commodity"],
            "rows": len(values),
            "unique_dates": len(values),
            "date_start": min(values).isoformat(),
            "date_end": max(values).isoformat(),
        }

    calendar_start = min(min(values) for values in source_data.values())
    calendar_end = max(max(values) for values in source_data.values())
    calendar_dates = []
    current_date = calendar_start
    while current_date <= calendar_end:
        calendar_dates.append(current_date)
        current_date += timedelta(days=1)

    master_rows = []
    for row_date in calendar_dates:
        row = {"Date": row_date.isoformat()}
        for column in OUTPUT_COLUMNS:
            row[column] = source_data[column].get(row_date)
        master_rows.append(row)

    output_path = PROCESSED_DATA_DIR / "jatim_cabai_merged.csv"
    with output_path.open("w", encoding="utf-8", newline="") as output_file:
        writer = csv.DictWriter(output_file, fieldnames=["Date", *OUTPUT_COLUMNS])
        writer.writeheader()
        writer.writerows(
            {
                column: "NaN" if value is None else value
                for column, value in row.items()
            }
            for row in master_rows
        )

    nan_counts = {
        column: sum(row[column] is None for row in master_rows)
        for column in OUTPUT_COLUMNS
    }
    market_row_counts = {
        market: sum(
            details["rows"]
            for details in source_audit.values()
            if details["market"] == market
        )
        // 2
        for market in ("Pasar Tradisional", "Pasar Modern")
    }
    audit = {
        "source_files": source_audit,
        "row_count_comparison": {
            "pasar_tradisional_rows_per_file": market_row_counts["Pasar Tradisional"],
            "pasar_modern_rows_per_file": market_row_counts["Pasar Modern"],
            "full_calendar_days": len(calendar_dates),
            "calendar_start": calendar_start.isoformat(),
            "calendar_end": calendar_end.isoformat(),
        },
        "master_rows": len(master_rows),
        "missing_calendar_days_per_column": nan_counts,
        "imputation_performed": False,
    }
    audit_path = PROCESSED_DATA_DIR / "merge_audit.json"
    audit_path.write_text(
        json.dumps(audit, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    print(f"Master dataset: {output_path}")
    print(f"Rows: {len(master_rows)}")
    print(
        "Calendar: "
        f"{calendar_start.isoformat()} through {calendar_end.isoformat()} "
        f"({len(calendar_dates)} days)"
    )
    print(
        "Source rows per file: "
        f"Pasar Tradisional={market_row_counts['Pasar Tradisional']}, "
        f"Pasar Modern={market_row_counts['Pasar Modern']}"
    )
    print("First 5 rows:")
    for row in master_rows[:5]:
        print(row)
    print("Last 5 rows:")
    for row in master_rows[-5:]:
        print(row)
    print(f"NaN counts: {nan_counts}")
    print(f"Audit report: {audit_path}")


if __name__ == "__main__":
    main()
