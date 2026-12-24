"""Skrip evaluasi metrik artikel prosiding (ηT, AN, CS, PB, QR).

Menjalankan 3 skenario (A, B, C) masing-masing 5 pengulangan dan menyimpan
ringkasan evaluasi ke data/outputs/evaluation_summary.json.
"""

import json
import sys
import time
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.agents.analytics_agent import run_deterministic_analytics
from app.agents.privacy_guard import apply_privacy_gate, sanitize_dataframe
from app.agents.reporting_agent import synthesize_narrative
from app.agents.sensing_agent import load_dataframe, run_sensing

SCENARIOS = [
    ("A_BULANAN", "sample_skenario_a.csv", 185.0),
    ("B_TRIWULAN", "sample_skenario_b_triwulan.csv", 340.0),
    ("C_TAHUNAN", "sample_skenario_c_tahunan.csv", 620.0),
]

REQUIRED_SECTIONS = [
    "Ringkasan Eksekutif",
    "Analisis Tren",
    "Rekomendasi Strategis",
]

REPETITIONS = 5


def evaluate_numeric_accuracy(df, computed_indicators) -> float:
    from app.agents.privacy_guard import SENSITIVE_KEY_PATTERN

    numeric_cols = [
        c for c in df.select_dtypes(include="number").columns
        if not SENSITIVE_KEY_PATTERN.search(str(c))
    ]
    if not numeric_cols:
        return 100.0
    matched = 0
    for col in numeric_cols:
        ref_mean = round(float(df[col].dropna().mean()), 2)
        got = computed_indicators.get(col, {}).get("mean")
        if got is not None and abs(got - ref_mean) < 1e-6:
            matched += 1
    return round((matched / len(numeric_cols)) * 100.0, 2)


def evaluate_structural_consistency(narrative: str) -> float:
    hits = sum(1 for sec in REQUIRED_SECTIONS if sec.lower() in narrative.lower())
    return round((hits / len(REQUIRED_SECTIONS)) * 100.0, 2)


def main() -> None:
    data_dir = BACKEND_DIR.parent / "data"
    incoming_dir = data_dir / "incoming"
    outputs_dir = data_dir / "outputs"
    outputs_dir.mkdir(parents=True, exist_ok=True)

    summary = []
    for scenario_type, filename, t_manual_min in SCENARIOS:
        file_path = incoming_dir / filename
        times_sec = []
        acc_list = []
        cs_list = []
        pb_list = []
        pii_counts = []
        privacy_lat_ms = []

        for rep in range(1, REPETITIONS + 1):
            t0 = time.perf_counter()
            run_sensing(file_path)
            df = load_dataframe(file_path)
            clean_df, pii_initial, _evidence = sanitize_dataframe(df)
            analytics = run_deterministic_analytics(clean_df, outputs_dir, f"eval-{scenario_type}-{rep}")
            privacy = apply_privacy_gate(analytics.metrics, initial_pii_count=pii_initial)
            narrative = synthesize_narrative(scenario_type, privacy.sanitized_payload)
            elapsed_sec = time.perf_counter() - t0

            times_sec.append(elapsed_sec)
            acc_list.append(evaluate_numeric_accuracy(df, analytics.metrics.get("numeric_indicators", {})))
            cs_list.append(evaluate_structural_consistency(narrative))
            pb_list.append(100.0 if privacy.egress_allowed else 0.0)
            pii_counts.append(privacy.pii_detected_count)
            privacy_lat_ms.append(privacy.latency_ms)

        avg_sec = sum(times_sec) / len(times_sec)
        avg_min = avg_sec / 60.0
        eta_t = round(((t_manual_min - avg_min) / t_manual_min) * 100.0, 2)
        an = round(sum(acc_list) / len(acc_list), 2)
        cs = round(sum(cs_list) / len(cs_list), 2)
        pb = round(sum(pb_list) / len(pb_list), 2)
        qr = round(0.40 * an + 0.25 * cs + 0.35 * pb, 2)

        row = {
            "scenario": scenario_type,
            "file": filename,
            "repetitions": REPETITIONS,
            "t_manual_min": t_manual_min,
            "t_auto_sec": round(avg_sec, 3),
            "eta_t_auto_only_pct": eta_t,
            "A_N_pct": an,
            "CS_pct": cs,
            "P_B_pct": pb,
            "Q_R": qr,
            "pii_masked_per_run": pii_counts[0],
            "privacy_latency_ms_avg": round(sum(privacy_lat_ms) / len(privacy_lat_ms), 2),
        }
        summary.append(row)
        print(
            f"{scenario_type}: t={row['t_auto_sec']}s | AN={an}% | CS={cs}% | PB={pb}% | QR={qr} | PII={row['pii_masked_per_run']} | priv_lat={row['privacy_latency_ms_avg']}ms"
        )

    out_path = outputs_dir / "evaluation_summary.json"
    out_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nRingkasan evaluasi disimpan ke: {out_path}")


if __name__ == "__main__":
    main()
