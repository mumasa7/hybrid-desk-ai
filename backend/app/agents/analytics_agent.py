import re
import time
from pathlib import Path
from typing import Any, Dict, List

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

from app.schemas.models import AnalyticsResult

# Kolom angka yang merupakan kode/ID/tahun tidak cocok dijadikan metrik KPI utama pada grafik
ID_OR_CODE_COL = re.compile(
    r"(kode|code|\bid\b|_id$|^id_|nomor|^no_|^no$|tahun|year|bulan|month)",
    re.IGNORECASE,
)


def _format_val(val: float) -> str:
    abs_v = abs(val)
    if abs_v >= 1_000_000_000:
        return f"{val / 1_000_000_000:.2f} M"
    if abs_v >= 1_000_000:
        return f"{val / 1_000_000:.1f} jt"
    if abs_v >= 1_000:
        return f"{val:,.0f}".replace(",", ".")
    if abs_v == int(abs_v):
        return f"{int(val)}"
    return f"{val:.1f}"


def _pick_metric_columns(numeric_cols: List[str]) -> List[str]:
    """Urutkan kolom metrik KPI nyata (abaikan Kode_MAK, ID, Tahun, dsb.)."""
    real = [c for c in numeric_cols if not ID_OR_CODE_COL.search(str(c))]
    return real if real else numeric_cols


def run_deterministic_analytics(
    df: pd.DataFrame,
    output_dir: Path,
    job_id: str,
) -> AnalyticsResult:
    """Eksekusi agregasi statistik mendalam & grafik multi-panel deterministik (tanpa LLM)."""
    t0 = time.perf_counter()
    output_dir.mkdir(parents=True, exist_ok=True)

    numeric_cols = [str(c) for c in df.select_dtypes(include="number").columns]
    metric_cols = _pick_metric_columns(numeric_cols)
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

    # 1. Data quality (persentase null per kolom yang kosong)
    for col in df.columns:
        nulls = int(df[col].isna().sum())
        if nulls > 0 and total_rows > 0:
            metrics["data_quality"]["null_columns"][str(col)] = {
                "null_count": nulls,
                "null_pct": round((nulls / total_rows) * 100, 1),
            }

    # 2. Statistik numerik deterministik (skip kolom kode/ID pada ringkasan utama)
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
        if not ID_OR_CODE_COL.search(col):
            metrics["numeric_indicators"][col] = col_stats
            chart_labels.append(col)
            chart_values.append(col_stats["mean"])

    # 3. Distribusi kategori kolom teks non-PII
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
                str(k): int(v) for k, v in sample.value_counts().head(6).items()
            }
    if cat_distributions:
        metrics["category_distributions"] = cat_distributions

    # 4. Ranking Top 3 / Bottom 3 per unit menggunakan metrik KPI nyata (bukan Kode_MAK!)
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
    primary_metric = metric_cols[0] if metric_cols else None
    secondary_metric = metric_cols[1] if len(metric_cols) > 1 else None

    group_col_chosen = None
    if primary_metric:
        for candidate in group_candidates:
            matching = [c for c in df.columns if candidate in str(c).lower()]
            if matching:
                grp_col = matching[0]
                if df[grp_col].dropna().astype(str).str.startswith("REDACTED_").any():
                    continue
                grp_vals = (
                    df.groupby(grp_col)[primary_metric]
                    .sum()
                    .dropna()
                    .round(2)
                    .sort_values(ascending=False)
                )
                if len(grp_vals) >= 2:
                    group_col_chosen = grp_col
                    metrics["group_summary"] = {
                        "group_by": str(grp_col),
                        "indicator": str(primary_metric),
                        "sum_values": {str(k): float(v) for k, v in grp_vals.head(10).items()},
                    }
                    metrics["rankings"] = {
                        "group_by": str(grp_col),
                        "indicator": str(primary_metric),
                        "top_3": [
                            {"label": str(k), "value": float(v)} for k, v in grp_vals.head(3).items()
                        ],
                        "bottom_3": [
                            {"label": str(k), "value": float(v)}
                            for k, v in grp_vals.tail(3).iloc[::-1].items()
                        ],
                    }
                    break

    # 5. Tren antar-periode
    period_cols = [
        c for c in df.columns if any(k in str(c).lower() for k in ("periode", "bulan", "tahun", "triwulan"))
    ]
    if period_cols and primary_metric:
        p_col = period_cols[0]
        p_series = df.groupby(p_col)[primary_metric].mean().dropna().sort_index()
        if len(p_series) >= 2:
            first_val = float(p_series.iloc[0])
            last_val = float(p_series.iloc[-1])
            pct_change = round(((last_val - first_val) / abs(first_val)) * 100, 2) if first_val != 0 else 0.0
            metrics["period_trend"] = {
                "period_column": str(p_col),
                "indicator": str(primary_metric),
                "values": {str(k): round(float(v), 2) for k, v in p_series.items()},
                "change_pct": pct_change,
            }

    # 6. Grafik Matplotlib Bersih & Modern (multi-panel bila ada kolom status/kategori!)
    status_cat_key = None
    for k in cat_distributions:
        if any(tok in k.lower() for tok in ("status", "kondisi", "hasil", "capaian", "prioritas")):
            status_cat_key = k
            break
    if not status_cat_key and cat_distributions:
        # Ambil kategori non-unit dengan jumlah variasi paling ringkas (<= 8)
        for k, v in cat_distributions.items():
            if group_col_chosen and k == str(group_col_chosen):
                continue
            if 2 <= len(v) <= 8:
                status_cat_key = k
                break

    chart_path = None
    has_group = "group_summary" in metrics and len(metrics["group_summary"]["sum_values"]) >= 2
    has_status = status_cat_key is not None

    plt.rcParams.update({"axes.edgecolor": "#CBD5E1", "axes.linewidth": 0.8})

    if has_group and has_status:
        fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.2, 4.4), dpi=180)
        fig.patch.set_facecolor("white")

        # Panel 1: Perbandingan metrik utama (& sekunder bila ada) per unit
        gs = metrics["group_summary"]
        items = list(gs["sum_values"].items())[:7]
        unit_labels = [i[0] for i in items][::-1]
        y_pos = range(len(unit_labels))

        if secondary_metric:
            sec_map = df.groupby(group_col_chosen)[secondary_metric].sum().to_dict()
            vals_1 = [float(i[1]) for i in items][::-1]
            vals_2 = [float(sec_map.get(u, 0.0)) for u in unit_labels]
            bh = 0.36
            b1 = ax1.barh([y + bh / 2 for y in y_pos], vals_1, height=bh, color="#94A3B8", label=primary_metric)
            b2 = ax1.barh([y - bh / 2 for y in y_pos], vals_2, height=bh, color="#2563EB", label=secondary_metric)
            ax1.set_title(f"{primary_metric} vs {secondary_metric}", fontsize=10.5, fontweight="bold", pad=10)
            ax1.legend(frameon=False, fontsize=8, loc="upper center", ncol=2, bbox_to_anchor=(0.5, -0.10))
            for bar in b2:
                w = bar.get_width()
                ax1.text(w, bar.get_y() + bar.get_height() / 2, f" {_format_val(w)}", va="center", fontsize=7.5, color="#1E293B")
        else:
            vals_1 = [float(i[1]) for i in items][::-1]
            bars = ax1.barh(list(y_pos), vals_1, height=0.58, color="#2563EB")
            ax1.set_title(f"Total {primary_metric} per {gs['group_by']}", fontsize=10.5, fontweight="bold", pad=10)
            for bar in bars:
                w = bar.get_width()
                ax1.text(w, bar.get_y() + bar.get_height() / 2, f" {_format_val(w)}", va="center", fontsize=7.5, color="#1E293B")

        ax1.set_yticks(list(y_pos))
        ax1.set_yticklabels(unit_labels, fontsize=8.5)
        ax1.grid(axis="x", linestyle="--", alpha=0.45, color="#CBD5E1")
        ax1.set_axisbelow(True)
        ax1.spines["top"].set_visible(False)
        ax1.spines["right"].set_visible(False)

        # Panel 2: Distribusi status / kategori
        cat_map = cat_distributions[status_cat_key]
        c_labels = list(cat_map.keys())[::-1]
        c_vals = list(cat_map.values())[::-1]
        palette = ["#94A3B8", "#64748B", "#60A5FA", "#3B82F6", "#2563EB", "#1D4ED8"][-len(c_labels):]
        cbars = ax2.barh(c_labels, c_vals, color=palette, height=0.58)
        ax2.set_title(f"Distribusi {status_cat_key}", fontsize=10.5, fontweight="bold", pad=10)
        ax2.set_xlabel("Jumlah Entri", fontsize=8.5)
        ax2.tick_params(axis="y", labelsize=8.5)
        ax2.grid(axis="x", linestyle="--", alpha=0.45, color="#CBD5E1")
        ax2.set_axisbelow(True)
        ax2.spines["top"].set_visible(False)
        ax2.spines["right"].set_visible(False)
        max_c = max(c_vals) if c_vals else 1
        ax2.set_xlim(0, max_c * 1.2)
        for bar in cbars:
            w = bar.get_width()
            ax2.text(w + max_c * 0.02, bar.get_y() + bar.get_height() / 2, f"{int(w)}", va="center", fontsize=8.5, fontweight="bold", color="#0F172A")

        plt.tight_layout()
        out_chart = output_dir / f"{job_id}_chart.png"
        fig.savefig(out_chart, dpi=180, bbox_inches="tight")
        plt.close(fig)
        chart_path = str(out_chart)
    elif has_group:
        gs = metrics["group_summary"]
        items = list(gs["sum_values"].items())[:8]
        fig, ax = plt.subplots(figsize=(8.5, 4.2), dpi=180)
        fig.patch.set_facecolor("white")
        u_labels = [i[0] for i in items][::-1]
        u_vals = [float(i[1]) for i in items][::-1]
        bars = ax.barh(u_labels, u_vals, color="#2563EB", height=0.58)
        ax.set_title(f"Total {gs['indicator']} per {gs['group_by']}", fontsize=11, fontweight="bold", pad=10)
        ax.grid(axis="x", linestyle="--", alpha=0.45, color="#CBD5E1")
        ax.set_axisbelow(True)
        ax.spines["top"].set_visible(False)
        ax.spines["right"].set_visible(False)
        for bar in bars:
            w = bar.get_width()
            ax.text(w, bar.get_y() + bar.get_height() / 2, f" {_format_val(w)}", va="center", fontsize=8, color="#0F172A")
        plt.tight_layout()
        out_chart = output_dir / f"{job_id}_chart.png"
        fig.savefig(out_chart, dpi=180, bbox_inches="tight")
        plt.close(fig)
        chart_path = str(out_chart)
    elif chart_labels:
        fig, ax = plt.subplots(figsize=(8.5, 4.2), dpi=180)
        fig.patch.set_facecolor("white")
        bars = ax.bar(chart_labels[:8], chart_values[:8], color="#2563EB", width=0.58)
        ax.set_title("Ringkasan Rata-Rata Indikator", fontsize=11, fontweight="bold", pad=10)
        ax.grid(axis="y", linestyle="--", alpha=0.45, color="#CBD5E1")
        ax.set_axisbelow(True)
        ax.spines["top"].set_visible(False)
        ax.spines["right"].set_visible(False)
        plt.xticks(rotation=20, ha="right", fontsize=8.5)
        for bar in bars:
            h = bar.get_height()
            ax.text(bar.get_x() + bar.get_width() / 2, h, _format_val(h), ha="center", va="bottom", fontsize=8, color="#0F172A")
        plt.tight_layout()
        out_chart = output_dir / f"{job_id}_chart.png"
        fig.savefig(out_chart, dpi=180, bbox_inches="tight")
        plt.close(fig)
        chart_path = str(out_chart)

    latency_ms = round((time.perf_counter() - t0) * 1000, 2)
    return AnalyticsResult(
        metrics=metrics,
        chart_path=chart_path,
        row_count_processed=total_rows,
        latency_ms=latency_ms,
    )
