import hashlib
import hmac
import json
import re
import time
from typing import Any, Dict, List, Tuple

import pandas as pd

from app.core.config import settings
from app.schemas.models import PrivacyCheckResult

# Pola PII spesifik konteks Indonesia (diperketat agar nominal anggaran tidak salah sasaran)
PII_PATTERNS: Dict[str, re.Pattern[str]] = {
    "EMAIL": re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),
    "PHONE_ID": re.compile(r"(?<!\d)(?:\+62|62|0)8[1-9][0-9]{7,11}(?!\d)"),
    "NIK_NIP": re.compile(r"(?<!\d)\d{16,18}(?!\d)"),
    "NPWP": re.compile(r"\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b"),
    "NIM": re.compile(r"\bNIM[:\s-]*\d{8,12}\b", re.IGNORECASE),
}

SENSITIVE_KEY_PATTERN = re.compile(
    r"(nama|name|nik|nip|nim|ktp|email|e-mail|telp|phone|hp|no_hp|kontak|alamat|address|npwp|rekening|gaji|salary|\bpic\b|ketua|penanggung_jawab|dosen|koordinator|pegawai|mahasiswa)",
    re.IGNORECASE,
)


def pseudonymize(value: str) -> str:
    digest = hmac.new(
        settings.hash_salt.encode("utf-8"),
        str(value).encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()[:10]
    return f"REDACTED_{digest}"


def _preview_before(value: str) -> str:
    s = str(value)
    if len(s) <= 4:
        return "***"
    return f"{s[:2]}***{s[-2:]}"


def mask_text_regex(text: str) -> Tuple[str, int]:
    """Lapis 1: masking deterministik berbasis Regex Indonesia."""
    count = 0
    masked = text
    for label, pattern in PII_PATTERNS.items():
        def _repl(match: re.Match[str]) -> str:
            nonlocal count
            count += 1
            return f"<{label}_{pseudonymize(match.group(0))}>"

        masked = pattern.sub(_repl, masked)
    return masked, count


def mask_text_presidio_optional(text: str) -> Tuple[str, int, str]:
    """Lapis 2 (opsional): Microsoft Presidio NER jika diaktifkan dan terpasang."""
    masked, count = mask_text_regex(text)
    if not settings.enable_presidio_ner:
        return masked, count, "REGEX"

    try:
        from presidio_analyzer import AnalyzerEngine
        from presidio_anonymizer import AnonymizerEngine

        analyzer = AnalyzerEngine()
        anonymizer = AnonymizerEngine()
        results = analyzer.analyze(text=masked, language="en")
        if results:
            masked = anonymizer.anonymize(text=masked, analyzer_results=results).text
            count += len(results)
        return masked, count, "PRESIDIO"
    except Exception:
        return masked, count, "REGEX"


def sanitize_dataframe(
    df: pd.DataFrame,
) -> Tuple[pd.DataFrame, int, List[Dict[str, str]]]:
    """Pseudonimisasi kolom sensitif & masking isi teks; kumpulkan bukti Sebelum→Sesudah."""
    clean = df.copy()
    pii_count = 0
    evidence: List[Dict[str, str]] = []

    for col in list(clean.columns):
        col_str = str(col)
        if SENSITIVE_KEY_PATTERN.search(col_str):
            non_null = clean[col].dropna()
            pii_count += int(len(non_null))
            if not non_null.empty and len(evidence) < 6:
                sample_val = str(non_null.iloc[0])
                evidence.append({
                    "column": col_str,
                    "before": _preview_before(sample_val),
                    "after": pseudonymize(sample_val),
                })
            clean[col] = clean[col].apply(
                lambda v: pseudonymize(str(v)) if pd.notna(v) else v
            )
        elif clean[col].dtype == "object":
            def _mask_cell(v: Any) -> Any:
                nonlocal pii_count
                if not isinstance(v, str):
                    return v
                m, c = mask_text_regex(v)
                if c > 0:
                    pii_count += c
                    if len(evidence) < 6:
                        evidence.append({
                            "column": col_str,
                            "before": _preview_before(v),
                            "after": m[:32],
                        })
                return m

            clean[col] = clean[col].apply(_mask_cell)

    return clean, pii_count, evidence


def _scan_payload_for_pii(obj: Any) -> List[str]:
    serialized = json.dumps(obj, ensure_ascii=False)
    hits: List[str] = []
    for label, pattern in PII_PATTERNS.items():
        if pattern.search(serialized):
            hits.append(label)
    return hits


def _sanitize_obj(obj: Any) -> Tuple[Any, int, str]:
    total = 0
    engine = "REGEX"
    if isinstance(obj, dict):
        out: Dict[str, Any] = {}
        for k, v in obj.items():
            if SENSITIVE_KEY_PATTERN.search(str(k)):
                total += 1
                out[k] = pseudonymize(str(v))
            else:
                sv, c, eng = _sanitize_obj(v)
                out[k] = sv
                total += c
                if eng == "PRESIDIO":
                    engine = eng
        return out, total, engine
    if isinstance(obj, list):
        items = []
        for item in obj:
            si, c, eng = _sanitize_obj(item)
            items.append(si)
            total += c
            if eng == "PRESIDIO":
                engine = eng
        return items, total, engine
    if isinstance(obj, str):
        return mask_text_presidio_optional(obj)
    return obj, 0, engine


def apply_privacy_gate(payload: Dict[str, Any], initial_pii_count: int = 0) -> PrivacyCheckResult:
    """
    Privacy Gate & Egress Payload Inspector.
    Memastikan tidak ada PII yang keluar dari zona lokal menuju Cloud LLM.
    """
    t0 = time.perf_counter()
    sanitized, extra_pii, engine = _sanitize_obj(payload)
    total_pii = initial_pii_count + extra_pii

    remaining_hits = _scan_payload_for_pii(sanitized)
    egress_allowed = len(remaining_hits) == 0
    blocked_reasons = [f"Pola PII tersisa: {h}" for h in remaining_hits]

    canonical = json.dumps(sanitized, sort_keys=True, ensure_ascii=False)
    payload_hash = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    latency_ms = round((time.perf_counter() - t0) * 1000, 2)

    return PrivacyCheckResult(
        sanitized_payload=sanitized,
        pii_detected_count=total_pii,
        local_engine=engine,
        egress_allowed=egress_allowed,
        blocked_reasons=blocked_reasons,
        payload_hash=payload_hash,
        latency_ms=latency_ms,
    )
