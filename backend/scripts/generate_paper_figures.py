"""Generator grafik 300-DPI siap masukkan ke artikel prosiding & slide seminar.

Membaca:
- data/outputs/benchmark_compare.json
- data/outputs/privacy_prf_summary.json

Menghasilkan:
- data/outputs/paper_figures/fig_benchmark_comparison.png
- data/outputs/paper_figures/fig_privacy_confusion_prf.png
"""

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

BACKEND_DIR = Path(__file__).resolve().parent.parent
OUTPUTS_DIR = BACKEND_DIR.parent / "data" / "outputs"
FIG_DIR = OUTPUTS_DIR / "paper_figures"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "axes.edgecolor": "#CBD5E1",
    "axes.linewidth": 0.8,
})


def make_benchmark_figure() -> Path:
    data = json.loads((OUTPUTS_DIR / "benchmark_compare.json").read_text(encoding="utf-8"))
    labels = ["Skenario A\n(Bulanan)", "Skenario B\n(Triwulanan)", "Skenario C\n(Tahunan)"]
    single_an = [d["single_llm"]["A_N_pct"] or 0 for d in data]
    hybrid_an = [d["hybrid_multi_agent"]["A_N_pct"] for d in data]
    single_pb = [d["single_llm"]["P_B_pct"] for d in data]
    hybrid_pb = [d["hybrid_multi_agent"]["P_B_pct"] for d in data]

    x = np.arange(len(labels))
    w = 0.34

    fig, axes = plt.subplots(1, 2, figsize=(10.5, 4.2), dpi=300)
    fig.patch.set_facecolor("white")

    # (a) Akurasi Numerik
    ax = axes[0]
    b1 = ax.bar(x - w / 2, single_an, w, label="Single-LLM Cloud (Gemini)", color="#94A3B8")
    b2 = ax.bar(x + w / 2, hybrid_an, w, label="HybridDesk Multi-Agen", color="#2563EB")
    ax.set_title("(a) Akurasi Komputasi Numerik ($A_N$)", fontsize=11, fontweight="bold", pad=10)
    ax.set_ylabel("Persentase (%)")
    ax.set_xticks(x)
    ax.set_xticklabels(labels, fontsize=9)
    ax.set_ylim(0, 118)
    ax.grid(axis="y", linestyle="--", alpha=0.45, color="#CBD5E1")
    ax.set_axisbelow(True)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    for bar in list(b1) + list(b2):
        h = bar.get_height()
        ax.text(bar.get_x() + bar.get_width() / 2, h + 2.2, f"{h:.1f}%", ha="center", va="bottom", fontsize=8, fontweight="bold", color="#0F172A")

    # (b) Kepatuhan Privasi
    ax2 = axes[1]
    c1 = ax2.bar(x - w / 2, single_pb, w, label="Single-LLM Cloud (Gemini)", color="#94A3B8")
    c2 = ax2.bar(x + w / 2, hybrid_pb, w, label="HybridDesk Multi-Agen", color="#2563EB")
    ax2.set_title("(b) Kepatuhan Batas Privasi ($P_B$)", fontsize=11, fontweight="bold", pad=10)
    ax2.set_ylabel("Persentase (%)")
    ax2.set_xticks(x)
    ax2.set_xticklabels(labels, fontsize=9)
    ax2.set_ylim(0, 118)
    ax2.grid(axis="y", linestyle="--", alpha=0.45, color="#CBD5E1")
    ax2.set_axisbelow(True)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    for bar in list(c1) + list(c2):
        h = bar.get_height()
        ax2.text(bar.get_x() + bar.get_width() / 2, h + 2.2, f"{h:.0f}%", ha="center", va="bottom", fontsize=8, fontweight="bold", color="#0F172A")

    handles, leg_labels = axes[0].get_legend_handles_labels()
    fig.legend(
        handles,
        ["Single-LLM Cloud (Tanpa Privacy Gate)", "HybridDesk Multi-Agen (Lokal + Cloud Anonim)"],
        loc="lower center",
        ncol=2,
        frameon=False,
        fontsize=9,
        bbox_to_anchor=(0.5, -0.02),
    )
    plt.tight_layout(rect=[0, 0.05, 1, 1])
    out = FIG_DIR / "fig_benchmark_comparison.png"
    fig.savefig(out, dpi=300, bbox_inches="tight")
    plt.close(fig)
    return out


def make_privacy_prf_figure() -> Path:
    prf = json.loads((OUTPUTS_DIR / "privacy_prf_summary.json").read_text(encoding="utf-8"))
    cm = np.array([[prf["TP"], prf["FN"]], [prf["FP"], prf["TN"]]])

    fig, axes = plt.subplots(1, 2, figsize=(10.0, 4.0), dpi=300)
    fig.patch.set_facecolor("white")

    # (a) Confusion Matrix
    ax = axes[0]
    ax.imshow(cm, cmap="Blues", vmin=0, vmax=max(cm.max(), 1))
    ax.set_xticks([0, 1])
    ax.set_yticks([0, 1])
    ax.set_xticklabels(["Prediksi: PII", "Prediksi: Non-PII"], fontsize=9)
    ax.set_yticklabels(["Aktual: PII", "Aktual: Non-PII"], fontsize=9)
    ax.set_title("(a) Confusion Matrix Privacy Gate", fontsize=11, fontweight="bold", pad=10)
    cell_labels = [["TP", "FN"], ["FP", "TN"]]
    for i in range(2):
        for j in range(2):
            val = cm[i, j]
            color = "white" if val > cm.max() * 0.55 else "#0F172A"
            ax.text(j, i, f"{cell_labels[i][j]}\n{val}", ha="center", va="center", fontsize=12, fontweight="bold", color=color)

    # (b) Precision / Recall / F1 / Accuracy
    ax2 = axes[1]
    metric_names = ["Precision", "Recall", "F1-Score", "Akurasi"]
    metric_vals = [prf["precision_pct"], prf["recall_pct"], prf["f1_score_pct"], prf["accuracy_pct"]]
    colors = ["#2563EB", "#059669", "#0F172A", "#4F46E5"]
    bars = ax2.bar(metric_names, metric_vals, color=colors, width=0.58)
    ax2.set_title(f"(b) Kinerja Deteksi PII (n = {prf['total_cases']} kasus uji)", fontsize=11, fontweight="bold", pad=10)
    ax2.set_ylabel("Persentase (%)")
    ax2.set_ylim(0, 118)
    ax2.grid(axis="y", linestyle="--", alpha=0.45, color="#CBD5E1")
    ax2.set_axisbelow(True)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    for bar in bars:
        h = bar.get_height()
        ax2.text(bar.get_x() + bar.get_width() / 2, h + 2.2, f"{h:.1f}%", ha="center", va="bottom", fontsize=9, fontweight="bold", color="#0F172A")

    plt.tight_layout()
    out = FIG_DIR / "fig_privacy_confusion_prf.png"
    fig.savefig(out, dpi=300, bbox_inches="tight")
    plt.close(fig)
    return out


def main() -> None:
    FIG_DIR.mkdir(parents=True, exist_ok=True)
    f1 = make_benchmark_figure()
    f2 = make_privacy_prf_figure()
    print("Generated:", f1)
    print("Generated:", f2)


if __name__ == "__main__":
    main()
