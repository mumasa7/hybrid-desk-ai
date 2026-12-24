"""Benchmark komparatif nyata: Single-LLM Cloud vs HybridDesk AI Multi-Agen.

Menguji pada dataset Skenario A, B, C:
- Kepatuhan privasi (PB): apakah payload keluar mengandung PII mentah (NIK/NIP/email/HP).
- Akurasi komputasi numerik (AN): perbandingan angka rata-rata terhadap ground-truth Pandas.
- Latensi eksekusi mesin otomatis.

Hasil disimpan ke data/outputs/benchmark_compare.json.
"""

import json
import re
import sys
import time
from pathlib import Path
from typing import Dict, List

import httpx

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.agents.analytics_agent import run_deterministic_analytics
from app.agents.privacy_guard import (
    PII_PATTERNS,
    SENSITIVE_KEY_PATTERN,
    apply_privacy_gate,
    sanitize_dataframe,
)
from app.agents.reporting_agent import synthesize_narrative
from app.agents.sensing_agent import load_dataframe
from app.core.config import settings

SCENARIOS = [
    ("A_BULANAN", "sample_skenario_a.csv"),
    ("B_TRIWULAN", "sample_skenario_b_triwulan.csv"),
    ("C_TAHUNAN", "sample_skenario_c_tahunan.csv"),
]


def _detect_raw_pii(text: str) -> List[str]:
    hits = []
    for label, pattern in PII_PATTERNS.items():
        if pattern.search(text):
            hits.append(label)
    return hits


def _call_single_llm(raw_csv_text: str, numeric_cols: List[str]) -> str:
    prompt = (
        "Hitung nilai RATA-RATA (2 angka desimal) dari kolom numerik berikut berdasarkan "
        "data CSV mentah ini. Kembalikan HANYA JSON object {nama_kolom: angka}.\n"
        f"Kolom: {numeric_cols}\n\n"
        f"CSV:\n{raw_csv_text}"
    )
    if settings.cloud_llm_provider.lower() == "gemini" and settings.gemini_api_key:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent"
        )
        r = httpx.post(
            url,
            headers={"x-goog-api-key": settings.gemini_api_key},
            json={"contents": [{"parts": [{"text": prompt}]}]},
            timeout=45.0,
        )
        r.raise_for_status()
        return r.json()["candidates"][0]["content"]["parts"][0]["text"]
    return "{}"


def _parse_single_llm_accuracy(response_text: str, ground_truth: Dict[str, float]) -> float:
    if not ground_truth:
        return 100.0
    m = re.search(r"\{.*\}", response_text, re.DOTALL)
    if not m:
        return 0.0
    try:
        parsed = json.loads(m.group(0))
    except json.JSONDecodeError:
        return 0.0

    matched = 0
    for col, expected in ground_truth.items():
        got = parsed.get(col)
        try:
            if got is not None and abs(float(got) - expected) <= 0.05:
                matched += 1
        except (TypeError, ValueError):
            continue
    return round((matched / len(ground_truth)) * 100.0, 2)


def main() -> None:
    data_dir = BACKEND_DIR.parent / "data"
    incoming_dir = data_dir / "incoming"
    outputs_dir = data_dir / "outputs"
    outputs_dir.mkdir(parents=True, exist_ok=True)

    results = []
    use_live_llm = settings.cloud_llm_provider.lower() == "gemini" and bool(settings.gemini_api_key)

    for scenario, fname in SCENARIOS:
        fpath = incoming_dir / fname
        raw_csv = fpath.read_text(encoding="utf-8")
        df = load_dataframe(fpath)

        numeric_cols = [
            str(c) for c in df.select_dtypes(include="number").columns
            if not SENSITIVE_KEY_PATTERN.search(str(c))
        ]
        ground_truth = {
            c: round(float(df[c].dropna().mean()), 2) for c in numeric_cols
        }

        # --- Baseline: Single-LLM Cloud (kirim CSV mentah tanpa Privacy Gate) ---
        t0 = time.perf_counter()
        raw_pii_hits = _detect_raw_pii(raw_csv)
        single_pb = 0.0 if raw_pii_hits else 100.0
        single_an = None
        if use_live_llm:
            try:
                single_resp = _call_single_llm(raw_csv, numeric_cols)
                single_an = _parse_single_llm_accuracy(single_resp, ground_truth)
            except Exception as exc:
                single_an = None
                print(f"[WARN] Single-LLM live gagal untuk {scenario}: {exc}")
        single_sec = round(time.perf_counter() - t0, 3)

        # --- HybridDesk AI (Multi-Agen + Privacy Gate + Analitik Deterministik) ---
        t1 = time.perf_counter()
        clean_df, pii_initial, _ev = sanitize_dataframe(df)
        analytics = run_deterministic_analytics(clean_df, outputs_dir, f"bench-{scenario}")
        privacy = apply_privacy_gate(analytics.metrics, initial_pii_count=pii_initial)
        hybrid_pb = 100.0 if privacy.egress_allowed else 0.0

        computed = analytics.metrics.get("numeric_indicators", {})
        matched = sum(
            1 for c, exp in ground_truth.items()
            if c in computed and abs(computed[c]["mean"] - exp) < 1e-6
        )
        hybrid_an = round((matched / len(ground_truth)) * 100.0, 2) if ground_truth else 100.0
        if use_live_llm:
            try:
                _ = synthesize_narrative(scenario, privacy.sanitized_payload)
            except Exception as exc:
                print(f"[WARN] Hybrid live gagal untuk {scenario}: {exc}")
        hybrid_sec = round(time.perf_counter() - t1, 3)

        entry = {
            "scenario": scenario,
            "file": fname,
            "numeric_indicators_count": len(ground_truth),
            "single_llm": {
                "raw_pii_types_leaked": raw_pii_hits,
                "P_B_pct": single_pb,
                "A_N_pct": single_an,
                "machine_sec": single_sec,
            },
            "hybrid_multi_agent": {
                "pii_masked_count": privacy.pii_detected_count,
                "P_B_pct": hybrid_pb,
                "A_N_pct": hybrid_an,
                "privacy_latency_ms": privacy.latency_ms,
                "machine_sec": hybrid_sec,
            },
        }
        results.append(entry)
        print(
            f"{scenario} | Single-LLM: PB={single_pb}% AN={single_an}% leak={raw_pii_hits} "
            f"| Hybrid: PB={hybrid_pb}% AN={hybrid_an}% masked={privacy.pii_detected_count} ({hybrid_sec}s)"
        )

    out_path = outputs_dir / "benchmark_compare.json"
    out_path.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nBenchmark disimpan ke: {out_path}")


if __name__ == "__main__":
    main()
