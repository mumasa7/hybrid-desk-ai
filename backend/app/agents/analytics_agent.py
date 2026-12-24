import time
from pathlib import Path
from typing import Any, Dict, List

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

from app.schemas.models import AnalyticsResult


def run_deterministic_analytics(
    df: pd.DataFrame,
    output_dir: Path,
    job_id: str,
) -> AnalyticsResult:
    """Eksekusi agregasi statistik mendalam 100% deterministik (tanpa LLM)."""
    t0 = time.perf_counter()
    output_dir.mkdir(parents=True, exist_ok=True)

    numeric_cols = list(df.select_dtypes(include="number").columns)
    total_rows = int(len(df))

    metrics: Dict[str, Any] = {
        "total_rows": total_rows,
        "total_columns": int(len(df.columns)),
        "numeric_indicators": {},
        "data_quality": {
            "null_columns": {},
            "duplicate_rows": int(df.duplicated().sum()),
        },
    }

    # 1. Data quality (persentase null per kolom yang ada kosong)
    for col in df.columns:
        nulls = int(df[col].isna().sum())
        if nulls > 0 and total_rows > 0:
            metrics["data_quality"]["null_columns"][str(col)] = {
                "null_count": nulls,
                "null_pct": round((nulls / total_rows) * 100, 1),
            }

    # 2. Statistik numerik deterministik
    chart_labels: List[str] = []
    chart_values: List[float] = []
    for col in numeric_cols:
        series = df[col].dropna()
        if series.empty:
            continue
        col_stats = {
            "count": int(series.count()),
            "sum": round(float(series.sum()), 2),
            "mean": round(float(series.mean()), 2),
            "min": round(float(series.min()), 2),
            "max": round(float(series.max()), 2),
        }
        metrics["numeric_indicators"][str(col)] = col_stats
        chart_labels.append(str(col))
        chart_values.append(col_stats["mean"])

    # 3. Distribusi kategori kolom teks non-PII (yang tidak mengandung REDACTED_)
    cat_distributions: Dict[str, Dict[str, int]] = {}
    for col in df.select_dtypes(include="object").columns:
        sample = df[col].dropna().astype(str)
        if sample.empty:
            continue
        if sample.str.startswith("REDACTED_").any() or sample.str.contains("<.*REDACTED_").any():
            continue
        nunique = int(sample.nunique())
        if 1 < nunique <= 15:
            cat_distributions[str(col)] = {
                str(k): int(v) for k, v in sample.value_counts().head(5).items()
            }
    if cat_distributions:
        metrics["category_distributions"] = cat_distributions

    # 4. Ranking Top 3 / Bottom 3 per unit/kelompok
    group_candidates = (
        "unit",
        "fakultas",
        "prodi",
        "bagian",
        "divisi",
        "departemen",
        "kategori",
        "sumber_data",
    )
    for candidate in group_candidates:
        matching = [c for c in df.columns if candidate in str(c).lower()]
        if matching and numeric_cols:
            grp_col = matching[0]
            if df[grp_col].dropna().astype(str).str.startswith("REDACTED_").any():
                continue
            target_num = numeric_cols[0]
            grp_mean = df.groupby(grp_col)[target_num].mean().dropna().round(2).sort_values(ascending=False)
            if len(grp_mean) >= 2:
                metrics["group_summary"] = {
                    "group_by": str(grp_col),
                    "indicator": str(target_num),
                    "mean_values": {str(k): float(v) for k, v in grp_mean.head(10).items()},
                }
                metrics["rankings"] = {
                    "group_by": str(grp_col),
                    "indicator": str(target_num),
                    "top_3": [
                        {"label": str(k), "mean": float(v)} for k, v in grp_mean.head(3).items()
                    ],
                    "bottom_3": [
                        {"label": str(k), "mean": float(v)} for k, v in grp_mean.tail(3).iloc[::-1].items()
                    ],
                }
                break

    # 5. Tren antar-periode (bila ada kolom periode/bulan/tahun)
    period_cols = [
        c for c in df.columns if any(k in str(c).lower() for k in ("periode", "bulan", "tahun", "triwulan"))
    ]
    if period_cols and numeric_cols:
        p_col = period_cols[0]
        target_num = numeric_cols[0]
        p_series = df.groupby(p_col)[target_num].mean().dropna().sort_index()
        if len(p_series) >= 2:
            first_val = float(p_series.iloc[0])
            last_val = float(p_series.iloc[-1])
            pct_change = round(((last_val - first_val) / abs(first_val)) * 100, 2) if first_val != 0 else 0.0
            metrics["period_trend"] = {
                "period_column": str(p_col),
                "indicator": str(target_num),
                "values": {str(k): round(float(v), 2) for k, v in p_series.items()},
                "change_pct": pct_change,
            }

    # 6. Visualisasi grafik (prioritaskan Top/Bottom unit jika ada, else rata-rata indikator)
    chart_path = None
    if "group_summary" in metrics and len(metrics["group_summary"]["mean_values"]) >= 2:
        gs = metrics["group_summary"]
        items = list(gs["mean_values"].items())[:8]
        fig, ax = plt.subplots(figsize=(8, 4))
        ax.barh([i[0] for i in items][::-1], [i[1] for i in items][::-1], color="#2563EB")
        ax.set_title(f"Perbandingan {gs['indicator']} per {gs['group_by']}")
        ax.set_xlabel("Nilai Rata-Rata")
        plt.tight_layout()
        out_chart = output_dir / f"{job_id}_chart.png"
        fig.savefig(out_chart, dpi=150)
        plt.close(fig)
        chart_path = str(out_chart)
    elif chart_labels:
        fig, ax = plt.subplots(figsize=(8, 4))
        ax.bar(chart_labels[:8], chart_values[:8], color="#2563EB")
        ax.set_title(f"Ringkasan Rata-Rata Indikator — Job {job_id}")
        ax.set_ylabel("Nilai Rata-Rata")
        plt.xticks(rotation=25, ha="right")
        plt.tight_layout()
        out_chart = output_dir / f"{job_id}_chart.png"
        fig.savefig(out_chart, dpi=150)
        plt.close(fig)
        chart_path = str(out_chart)

    latency_ms = round((time.perf_counter() - t0) * 1000, 2)
    return AnalyticsResult(
        metrics=metrics,
        chart_path=chart_path,
        row_count_processed=total_rows,
        latency_ms=latency_ms,
    )
