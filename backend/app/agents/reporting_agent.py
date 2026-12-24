import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, Optional

import httpx
from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

from app.core.config import settings


def _set_cell_shading(cell, fill_hex: str) -> None:
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill_hex)
    tcPr.append(shd)


def _add_formatted_runs(paragraph, text: str) -> None:
    """Parse **bold** dan `code` sederhana menjadi run Word yang rapi."""
    parts = re.split(r"(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)", text)
    for part in parts:
        if not part:
            continue
        if part.startswith("**") and part.endswith("**") and len(part) > 4:
            run = paragraph.add_run(part[2:-2])
            run.bold = True
        elif part.startswith("*") and part.endswith("*") and len(part) > 2:
            run = paragraph.add_run(part[1:-1])
            run.italic = True
        elif part.startswith("`") and part.endswith("`") and len(part) > 2:
            run = paragraph.add_run(part[1:-1])
            run.font.name = "Courier New"
        else:
            paragraph.add_run(part)


def _build_prompt(
    scenario_type: str,
    sanitized_summary: Dict[str, Any],
    instruction: str = "",
) -> str:
    clean_instruction = instruction.strip()
    if clean_instruction:
        task_block = (
            f"INSTRUKSI KHUSUS PENGGUNA (WAJIB DIIKUTI):\n{clean_instruction}\n\n"
            "Susun keluaran dalam bahasa Indonesia yang rapi, terstruktur, dan langsung menjawab "
            "instruksi di atas menggunakan Markdown bersih (heading ##, poin bullet, **tebal**). "
            "Jangan mengarang angka di luar JSON terverifikasi berikut."
        )
    else:
        task_block = (
            "Format keluaran wajib terdiri dari 3 bagian:\n"
            "1. Ringkasan Eksekutif\n"
            "2. Analisis Tren & Capaian Indikator\n"
            "3. Rekomendasi Strategis"
        )

    return (
        "Anda adalah analis data & kinerja institusi yang fleksibel dan adaptif. "
        "Gunakan HANYA DATA AGREGAT ANONIM terverifikasi berikut (jangan mengarang angka baru). "
        "PENTING: Jangan membuat grafik ASCII/teks (seperti karakter █, ▓, ░, atau blok ```text), "
        "karena grafik visual resolusi tinggi sudah dibuat otomatis oleh mesin lokal di panel kiri dan dokumen DOCX. "
        "Gunakan tabel Markdown sederhana atau poin terstruktur bila menyajikan perbandingan angka.\n\n"
        f"Konteks/Skenario: {scenario_type}\n"
        f"Data Terverifikasi:\n{json.dumps(sanitized_summary, indent=2, ensure_ascii=False)}\n\n"
        f"{task_block}"
    )


def _mock_narrative(
    scenario_type: str,
    sanitized_summary: Dict[str, Any],
    instruction: str = "",
) -> str:
    total_rows = sanitized_summary.get("total_rows", 0)
    indicators = sanitized_summary.get("numeric_indicators", {})
    lines = [
        f"## 1. Ringkasan Eksekutif ({scenario_type})",
    ]
    if instruction.strip():
        lines.append(f"**Instruksi Pengguna:** {instruction.strip()}")
    lines.extend([
        (
            f"Laporan ini dihasilkan secara otomatis dari {total_rows} rekaman data terverifikasi "
            f"yang telah melewati Privacy Gate lokal. Sebanyak {len(indicators)} indikator numerik "
            "telah dihitung secara deterministik."
        ),
        "",
        "## 2. Analisis Tren & Capaian Indikator",
    ])
    if indicators:
        for name, stats in indicators.items():
            lines.append(
                f"- **{name}**: rata-rata {stats['mean']}, total {stats['sum']}, "
                f"rentang {stats['min']}–{stats['max']} (n={stats['count']})."
            )
    else:
        lines.append("- Belum ada indikator numerik pada berkas yang diproses.")

    lines.extend([
        "",
        "## 3. Rekomendasi Strategis",
        "1. Tinjau indikator dengan variasi rentang paling lebar pada rapat evaluasi unit.",
        "2. Pertahankan konsistensi skema data pada periode pelaporan berikutnya.",
        "3. Lakukan verifikasi akhir melalui antarmuka Human-in-the-Loop sebelum distribusi resmi.",
        "",
        "*(Catatan: Narasi dihasilkan pada mode `mock` lokal. Ubah `CLOUD_LLM_PROVIDER` ke `openai` atau `gemini` di `.env` untuk sintesis Cloud LLM.)*",
    ])
    return "\n".join(lines)


def synthesize_narrative(
    scenario_type: str,
    sanitized_summary: Dict[str, Any],
    instruction: str = "",
) -> str:
    provider = settings.cloud_llm_provider.lower()
    if provider == "mock":
        return _mock_narrative(scenario_type, sanitized_summary, instruction)

    prompt = _build_prompt(scenario_type, sanitized_summary, instruction)

    if provider == "openai" and settings.openai_api_key:
        resp = httpx.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {settings.openai_api_key}"},
            json={
                "model": settings.openai_model,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.2,
            },
            timeout=60.0,
        )
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"]

    if provider == "gemini" and settings.gemini_api_key:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent"
        )
        resp = httpx.post(
            url,
            headers={"x-goog-api-key": settings.gemini_api_key},
            json={"contents": [{"parts": [{"text": prompt}]}]},
            timeout=60.0,
        )
        resp.raise_for_status()
        return resp.json()["candidates"][0]["content"]["parts"][0]["text"]

    # Fallback aman ke mode mock bila API key belum diisi
    return _mock_narrative(scenario_type, sanitized_summary, instruction)


def revise_narrative(
    scenario_type: str,
    sanitized_summary: Dict[str, Any],
    previous_narrative: str,
    feedback_notes: str,
) -> str:
    """Revisi draf narasi sesuai catatan umpan balik manusia (HITL), tetap terikat data lokal."""
    provider = settings.cloud_llm_provider.lower()
    if provider == "mock":
        return (
            f"{previous_narrative}\n\n"
            "---\n"
            f"## Catatan Revisi HITL (Mode Mock)\n"
            f"- Umpan balik peninjau yang telah diterapkan: **{feedback_notes.strip()}**"
        )

    prompt = (
        "Anda adalah analis kinerja institusi yang sedang merevisi draf laporan berdasarkan "
        "umpan balik peninjau manusia (Human-in-the-Loop).\n\n"
        f"CATATAN REVISI DARI PENINJAU (WAJIB DITERAPKAN):\n{feedback_notes.strip()}\n\n"
        f"DRAF SEBELUMNYA:\n{previous_narrative}\n\n"
        f"DATA AGREGAT ANONIM TERVERIFIKASI (jangan mengarang angka di luar JSON ini):\n"
        f"{json.dumps(sanitized_summary, indent=2, ensure_ascii=False)}\n\n"
        "Tulis ulang draf lengkap dalam bahasa Indonesia dengan format Markdown rapi "
        "(heading ##, poin bullet, **tebal**) yang sudah menerapkan seluruh catatan revisi di atas."
    )

    if provider == "openai" and settings.openai_api_key:
        resp = httpx.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {settings.openai_api_key}"},
            json={
                "model": settings.openai_model,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.2,
            },
            timeout=60.0,
        )
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"]

    if provider == "gemini" and settings.gemini_api_key:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent"
        )
        resp = httpx.post(
            url,
            headers={"x-goog-api-key": settings.gemini_api_key},
            json={"contents": [{"parts": [{"text": prompt}]}]},
            timeout=60.0,
        )
        resp.raise_for_status()
        return resp.json()["candidates"][0]["content"]["parts"][0]["text"]

    return (
        f"{previous_narrative}\n\n"
        "---\n"
        f"## Catatan Revisi HITL\n- {feedback_notes.strip()}"
    )


def assemble_docx_report(
    job_id: str,
    scenario_type: str,
    narrative: str,
    metrics: Dict[str, Any],
    chart_path: Optional[str],
    output_dir: Path,
    status: str = "AWAITING_HITL",
    reviewer_name: Optional[str] = None,
    pii_masked_count: int = 0,
    source_file: str = "",
) -> str:
    output_dir.mkdir(parents=True, exist_ok=True)
    doc = Document()

    # Header / Kop Laporan Institusi
    brand_p = doc.add_paragraph()
    brand_run = brand_p.add_run("HYBRIDDESK AI  •  EKOSISTEM PELAPORAN HIBRIDA")
    brand_run.bold = True
    brand_run.font.size = Pt(9)
    brand_run.font.color.rgb = RGBColor(0x1E, 0x3A, 0x8A)

    title = doc.add_heading(f"Laporan Kinerja Institusional ({scenario_type})", level=0)
    for r in title.runs:
        r.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)

    status_label = "FINAL — DISETUJUI (APPROVED)" if status == "APPROVED" else f"DRAF — {status}"
    meta_rows = [
        ("ID Pekerjaan", job_id),
        ("Tanggal Cetak", datetime.now().strftime("%d %B %Y, %H:%M WIB")),
        ("Sumber Data", source_file or "-"),
        ("Status Dokumen", status_label),
        ("Peninjau (HITL)", reviewer_name or "Menunggu verifikasi"),
        ("Kepatuhan Privasi", f"{pii_masked_count} atribut PII disamarkan di Zona Lokal (0 PII ke Cloud)"),
    ]
    meta_table = doc.add_table(rows=len(meta_rows), cols=2)
    meta_table.style = "Table Grid"
    for i, (label, val) in enumerate(meta_rows):
        row = meta_table.rows[i].cells
        row[0].text = label
        row[1].text = str(val)
        _set_cell_shading(row[0], "F1F5F9")
        for run in row[0].paragraphs[0].runs:
            run.bold = True
            run.font.size = Pt(9)
        for run in row[1].paragraphs[0].runs:
            run.font.size = Pt(9)
        if label == "Status Dokumen":
            _set_cell_shading(row[1], "DCFCE7" if status == "APPROVED" else "FEF3C7")

    doc.add_paragraph()

    doc.add_heading("Ringkasan & Narasi Eksekutif", level=1)
    for raw_line in narrative.splitlines():
        line = raw_line.strip()
        if not line or re.match(r"^[-*_]{3,}$", line):
            continue
        if line.startswith("### "):
            doc.add_heading(line[4:].strip(), level=3)
        elif line.startswith("## "):
            doc.add_heading(line[3:].strip(), level=2)
        elif line.startswith("# "):
            doc.add_heading(line[2:].strip(), level=1)
        elif re.match(r"^[-*]\s+", line):
            p = doc.add_paragraph(style="List Bullet")
            _add_formatted_runs(p, re.sub(r"^[-*]\s+", "", line))
        elif re.match(r"^\d+\.\s+", line):
            p = doc.add_paragraph(style="List Number")
            _add_formatted_runs(p, re.sub(r"^\d+\.\s+", "", line))
        else:
            p = doc.add_paragraph()
            _add_formatted_runs(p, line)

    indicators = metrics.get("numeric_indicators", {})
    if indicators:
        doc.add_heading("Tabel Metrik Terverifikasi (Zona Lokal)", level=1)
        table = doc.add_table(rows=1, cols=5)
        table.style = "Table Grid"
        headers = ["Indikator", "Jumlah (n)", "Rata-Rata", "Total", "Min–Max"]
        for i, h in enumerate(headers):
            cell = table.rows[0].cells[i]
            cell.text = h
            _set_cell_shading(cell, "1E3A8A")
            for run in cell.paragraphs[0].runs:
                run.bold = True
                run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
                run.font.size = Pt(9.5)
        for r_idx, (name, st) in enumerate(indicators.items()):
            row = table.add_row().cells
            row[0].text = str(name)
            row[1].text = str(st["count"])
            row[2].text = str(st["mean"])
            row[3].text = str(st["sum"])
            row[4].text = f"{st['min']}–{st['max']}"
            if r_idx % 2 == 1:
                for c in row:
                    _set_cell_shading(c, "F8FAFC")
            for c in row:
                for run in c.paragraphs[0].runs:
                    run.font.size = Pt(9)

    if chart_path and Path(chart_path).exists():
        doc.add_heading("Visualisasi Grafik", level=1)
        doc.add_picture(chart_path, width=Inches(5.9))
        cap = doc.add_paragraph("Gambar 1. Visualisasi agregasi deterministik dari Zona Lokal.")
        for run in cap.runs:
            run.italic = True
            run.font.size = Pt(8.5)
            run.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

    out_path = output_dir / f"{job_id}_laporan.docx"
    doc.save(out_path)
    return str(out_path)
