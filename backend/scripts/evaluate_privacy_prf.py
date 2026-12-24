"""Evaluasi Precision, Recall, F1-Score, dan False Positive Rate Privacy Gate.

Menguji pola PII Indonesia (TP) dan kasus non-PII pengecoh seperti nominal rupiah
dan kode biasa (TN) untuk bukti keamanan ilmiah pada artikel prosiding.
Hasil disimpan ke data/outputs/privacy_prf_summary.json.
"""

import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.agents.privacy_guard import mask_text_regex

# (teks_uji, has_pii_ground_truth, kategori)
TEST_CASES = [
    # --- Positif (Mengandung PII asli simulasi) ---
    ("Email dosen: budi.santoso@unpam.ac.id", True, "EMAIL"),
    ("Kirim rekap ke admin.prodi@contoh.go.id segera", True, "EMAIL"),
    ("Kontak PIC rahma_91@kampus.edu", True, "EMAIL"),
    ("Akun email: nur.siti@mail.ac.id", True, "EMAIL"),
    ("Hubungi 081234567890 untuk konfirmasi", True, "PHONE_ID"),
    ("No HP darurat: +6281298765432", True, "PHONE_ID"),
    ("Telp panitia 6281311223344", True, "PHONE_ID"),
    ("WA staf: 085722334455", True, "PHONE_ID"),
    ("Nomor WA ketua 087844556677", True, "PHONE_ID"),
    ("NIK pemohon: 3174010101890001", True, "NIK_NIP"),
    ("NIP pegawai 198901012019031001", True, "NIK_NIP"),
    ("NIP dosen pengampu 199002022020032002", True, "NIK_NIP"),
    ("NIK wali: 3674020202910005", True, "NIK_NIP"),
    ("Identitas 198703032018031003 terlampir", True, "NIK_NIP"),
    ("NPWP lembaga: 01.234.567.8-901.000", True, "NPWP"),
    ("Nomor NPWP bendahara 12.345.678.9-012.345", True, "NPWP"),
    ("NPWP: 09.876.543.2-123.000", True, "NPWP"),
    ("Mahasiswa NIM: 2301012345 lulus cumlaude", True, "NIM"),
    ("Data NIM 202400112233 perlu diverifikasi", True, "NIM"),
    ("Peserta NIM-221011400123 aktif", True, "NIM"),

    # --- Negatif (Non-PII pengecoh: anggaran, tanggal, skor, kode dokumen) ---
    ("Realisasi anggaran sebesar 150000000 rupiah", False, "BUDGET"),
    ("Total hibah eksternal mencapai 2500000000", False, "BUDGET"),
    ("Sisa pagu triwulan ini 45000000", False, "BUDGET"),
    ("Biaya pengadaan server 125000000", False, "BUDGET"),
    ("Capaian IKU semester ini 94.5 persen", False, "KPI_SCORE"),
    ("Serapan anggaran unit A sebesar 88.25%", False, "KPI_SCORE"),
    ("Jumlah publikasi Scopus tahun 2026 sebanyak 14", False, "COUNT"),
    ("Rasio kelulusan tepat waktu 91.2%", False, "KPI_SCORE"),
    ("Tanggal pencatatan laporan 20261224", False, "DATE_CODE"),
    ("Kode unit kerja: 401205", False, "UNIT_CODE"),
    ("Nomor referensi rapat 2026/SK/045", False, "DOC_REF"),
    ("Target kepuasan mahasiswa minimal 4.2 dari 5.0", False, "KPI_SCORE"),
    ("Total kegiatan tahunan 128 program", False, "COUNT"),
    ("Periode evaluasi: 2026-Q4", False, "PERIOD"),
    ("Status dokumen: DISETUJUI pimpinan", False, "STATUS"),
    ("Indeks kinerja gabungan 96.4 poin", False, "KPI_SCORE"),
]


def main() -> None:
    outputs_dir = BACKEND_DIR.parent / "data" / "outputs"
    outputs_dir.mkdir(parents=True, exist_ok=True)

    tp = fp = fn = tn = 0
    details = []
    for text, expected_pii, cat in TEST_CASES:
        masked, count = mask_text_regex(text)
        pred_pii = count > 0
        if expected_pii and pred_pii:
            tp += 1
            verdict = "TP"
        elif not expected_pii and pred_pii:
            fp += 1
            verdict = "FP"
        elif expected_pii and not pred_pii:
            fn += 1
            verdict = "FN"
        else:
            tn += 1
            verdict = "TN"
        details.append({
            "category": cat,
            "expected": expected_pii,
            "predicted": pred_pii,
            "verdict": verdict,
            "sample": text,
            "masked": masked,
        })

    precision = round((tp / (tp + fp)) * 100.0, 2) if (tp + fp) else 0.0
    recall = round((tp / (tp + fn)) * 100.0, 2) if (tp + fn) else 0.0
    f1 = (
        round((2 * precision * recall) / (precision + recall), 2)
        if (precision + recall)
        else 0.0
    )
    accuracy = round(((tp + tn) / len(TEST_CASES)) * 100.0, 2)
    fpr = round((fp / (fp + tn)) * 100.0, 2) if (fp + tn) else 0.0

    summary = {
        "total_cases": len(TEST_CASES),
        "TP": tp,
        "FP": fp,
        "FN": fn,
        "TN": tn,
        "precision_pct": precision,
        "recall_pct": recall,
        "f1_score_pct": f1,
        "accuracy_pct": accuracy,
        "false_positive_rate_pct": fpr,
        "details": details,
    }

    out_path = outputs_dir / "privacy_prf_summary.json"
    out_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print(
        f"Privacy Gate PRF (n={len(TEST_CASES)}): "
        f"TP={tp} FP={fp} FN={fn} TN={tn} | "
        f"Precision={precision}% Recall={recall}% F1={f1}% FPR={fpr}%"
    )
    print(f"Disimpan ke: {out_path}")


if __name__ == "__main__":
    main()
