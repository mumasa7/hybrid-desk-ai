import re
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd
import pdfplumber

from app.schemas.models import SensingReport

SENSITIVE_COL_PATTERNS = re.compile(
    r"(nama|name|nik|nip|nim|ktp|email|e-mail|telp|phone|hp|no_hp|alamat|address|npwp|rekening|gaji|salary)",
    re.IGNORECASE,
)


def load_dataframe(file_path: Path) -> pd.DataFrame:
    suffix = file_path.suffix.lower()
    if suffix == ".csv":
        return pd.read_csv(file_path)
    if suffix in {".xlsx", ".xls"}:
        return pd.read_excel(file_path)
    raise ValueError(f"Format tabular belum didukung: {suffix}")


def extract_pdf_text(file_path: Path) -> str:
    chunks: List[str] = []
    with pdfplumber.open(file_path) as pdf:
        for page in pdf.pages:
            chunks.append(page.extract_text() or "")
    return "\n".join(chunks).strip()


def extract_pdf_structured(file_path: Path, max_chars: int = 6000) -> Dict[str, Any]:
    """Ekstraksi teks multi-halaman & tabel PDF menjadi DataFrame bila ada."""
    text_chunks: List[str] = []
    dataframes: List[pd.DataFrame] = []
    total_pages = 0

    with pdfplumber.open(file_path) as pdf:
        total_pages = len(pdf.pages)
        for idx, page in enumerate(pdf.pages, start=1):
            page_text = (page.extract_text() or "").strip()
            if page_text:
                text_chunks.append(f"[Halaman {idx}]\n{page_text}")

            for raw_table in page.extract_tables() or []:
                if not raw_table or len(raw_table) < 2:
                    continue
                header = [
                    str(c).strip() if c is not None and str(c).strip() else f"kolom_{i+1}"
                    for i, c in enumerate(raw_table[0])
                ]
                rows = raw_table[1:]
                tdf = pd.DataFrame(rows, columns=header)
                tdf = tdf.dropna(how="all")
                if tdf.empty:
                    continue
                # Konversi kolom yang bernilai numerik (mendukung format koma/titik)
                for col in tdf.columns:
                    cleaned = (
                        tdf[col]
                        .astype(str)
                        .str.replace("%", "", regex=False)
                        .str.replace(",", ".", regex=False)
                        .str.strip()
                    )
                    converted = pd.to_numeric(cleaned, errors="coerce")
                    if converted.notna().sum() >= max(1, int(len(tdf) * 0.6)):
                        tdf[col] = converted
                dataframes.append(tdf)

    full_text = "\n\n".join(text_chunks)
    if len(full_text) > max_chars:
        full_text = full_text[:max_chars] + "\n...[teks dipotong aman untuk efisiensi konteks]..."

    combined_df: Optional[pd.DataFrame] = None
    if dataframes:
        # Gabungkan tabel dengan skema kolom sama; kalau beda, pakai tabel terbesar
        largest = max(dataframes, key=lambda d: len(d) * len(d.columns))
        same_schema = [d for d in dataframes if list(d.columns) == list(largest.columns)]
        combined_df = pd.concat(same_schema, ignore_index=True)

    return {
        "total_pages": total_pages,
        "text": full_text,
        "tables_found": len(dataframes),
        "dataframe": combined_df,
    }


def detect_outliers_iqr(df: pd.DataFrame) -> List[str]:
    outlier_cols: List[str] = []
    for col in df.select_dtypes(include="number").columns:
        series = df[col].dropna()
        if len(series) < 4:
            continue
        q1, q3 = series.quantile(0.25), series.quantile(0.75)
        iqr = q3 - q1
        if iqr == 0:
            continue
        lower, upper = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        if ((series < lower) | (series > upper)).any():
            outlier_cols.append(col)
    return outlier_cols


def detect_date_anomalies(df: pd.DataFrame) -> List[str]:
    issues: List[str] = []
    date_col_re = re.compile(r"(tanggal|date|tgl)", re.IGNORECASE)
    for col in df.columns:
        if not date_col_re.search(str(col)):
            continue
        series = df[col].dropna().astype(str)
        if series.empty:
            continue
        parsed = pd.to_datetime(series, errors="coerce")
        invalid_count = int(parsed.isna().sum())
        if invalid_count > 0:
            issues.append(f"Kolom tanggal '{col}' memiliki {invalid_count} nilai format tidak valid.")
    return issues


def run_sensing(file_path: Path, required_columns: List[str] | None = None) -> SensingReport:
    if not file_path.exists():
        return SensingReport(
            source_file=str(file_path),
            file_type="unknown",
            status="INVALID",
            notes=[f"Berkas tidak ditemukan: {file_path}"],
        )

    suffix = file_path.suffix.lower()
    required_columns = required_columns or []
    notes: List[str] = []

    if suffix == ".pdf":
        parsed = extract_pdf_structured(file_path)
        if not parsed["text"] and parsed["tables_found"] == 0:
            return SensingReport(
                source_file=file_path.name,
                file_type="pdf",
                status="WARNING",
                notes=[
                    f"PDF ({parsed['total_pages']} hal) tanpa teks/tabel terbaca. "
                    "Kemungkinan dokumen hasil scan — perlukan OCR ringan."
                ],
            )
        df_pdf = parsed["dataframe"]
        cols = [str(c) for c in df_pdf.columns] if df_pdf is not None else []
        sensitive = [c for c in cols if SENSITIVE_COL_PATTERNS.search(c)]
        pdf_notes = [
            f"Ekstraksi PDF lokal berhasil: {parsed['total_pages']} halaman, "
            f"{parsed['tables_found']} tabel terdeteksi (pdfplumber)."
        ]
        if sensitive:
            pdf_notes.append(f"Terdeteksi kolom sensitif/PII pada tabel PDF: {sensitive}")
        return SensingReport(
            source_file=file_path.name,
            file_type="pdf",
            row_count=len(df_pdf) if df_pdf is not None else len(parsed["text"].splitlines()),
            columns=cols,
            sensitive_columns=sensitive,
            status="VALID",
            notes=pdf_notes,
        )

    df = load_dataframe(file_path)
    cols = [str(c) for c in df.columns]
    missing = [c for c in required_columns if c not in cols]
    null_count = int(df.isna().sum().sum())
    dup_count = int(df.duplicated().sum())
    outliers = detect_outliers_iqr(df)
    date_issues = detect_date_anomalies(df)
    sensitive = [c for c in cols if SENSITIVE_COL_PATTERNS.search(c)]

    status = "VALID"
    if missing:
        status = "INVALID"
        notes.append(f"Kolom wajib hilang: {missing}")
    elif null_count > 0 or dup_count > 0 or outliers or date_issues:
        status = "WARNING"
        if null_count:
            notes.append(f"Ditemukan {null_count} nilai kosong (null).")
        if dup_count:
            notes.append(f"Ditemukan {dup_count} baris duplikat.")
        if outliers:
            notes.append(f"Potensi outlier (IQR) pada kolom: {outliers}")
        notes.extend(date_issues)

    if sensitive:
        notes.append(f"Terdeteksi kolom sensitif/PII untuk dimasking: {sensitive}")

    return SensingReport(
        source_file=file_path.name,
        file_type=suffix.lstrip("."),
        row_count=len(df),
        columns=cols,
        missing_columns=missing,
        null_count=null_count,
        duplicate_count=dup_count,
        outlier_columns=outliers,
        sensitive_columns=sensitive,
        status=status,
        notes=notes,
    )
