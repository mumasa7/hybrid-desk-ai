import json
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd
from sqlalchemy.orm import Session

from app.agents.analytics_agent import run_deterministic_analytics
from app.agents.privacy_guard import apply_privacy_gate, sanitize_dataframe
from app.agents.reporting_agent import assemble_docx_report, synthesize_narrative
from app.agents.sensing_agent import extract_pdf_structured, load_dataframe, run_sensing
from app.core.config import settings
from app.core.database import AuditLog, ReportingJob


def _record_audit(
    db: Session,
    job_id: str,
    agent_name: str,
    zone: str,
    local_engine: str = "NONE",
    payload_hash: Optional[str] = None,
    payload_preview: Optional[str] = None,
    pii_detected_count: int = 0,
    latency_ms: float = 0.0,
    status: str = "OK",
) -> None:
    log = AuditLog(
        job_id=job_id,
        agent_name=agent_name,
        zone=zone,
        local_engine=local_engine,
        payload_hash=payload_hash,
        payload_preview=(payload_preview or "")[:1000],
        pii_detected_count=pii_detected_count,
        latency_ms=latency_ms,
        status=status,
    )
    db.add(log)
    db.commit()


def resolve_source_path(source_file: str) -> Path:
    uploaded = Path(settings.data_uploaded_dir) / source_file
    if uploaded.exists():
        return uploaded
    return Path(settings.data_incoming_dir) / source_file


def run_hybrid_pipeline(
    db: Session,
    source_file: str = "",
    scenario_type: str = "A_BULANAN",
    required_columns: Optional[List[str]] = None,
    instruction: str = "",
    source_files: Optional[List[str]] = None,
) -> ReportingJob:
    files = [f for f in (source_files or []) if f]
    if not files and source_file:
        files = [source_file]
    if not files:
        raise ValueError("Minimal 1 berkas sumber wajib diberikan.")

    job_id = f"job-{uuid.uuid4().hex[:8]}"
    started_at = datetime.utcnow()
    source_label = ", ".join(files) if len(files) <= 2 else f"{files[0]} (+{len(files)-1} berkas)"
    output_dir = Path(settings.data_outputs_dir)

    job = ReportingJob(
        job_id=job_id,
        scenario_type=scenario_type,
        source_file=source_label[:250],
        status="RUNNING",
        started_at=started_at,
    )
    db.add(job)
    db.commit()

    # 1. Agentic Sensing untuk seluruh berkas (LOCAL)
    sensing_reports = []
    any_invalid = False
    for fname in files:
        fpath = resolve_source_path(fname)
        s = run_sensing(fpath, required_columns=required_columns)
        sensing_reports.append(s.model_dump())
        if s.status == "INVALID":
            any_invalid = True

    _record_audit(
        db=db,
        job_id=job_id,
        agent_name="SensingAgent",
        zone="LOCAL",
        local_engine="DETERMINISTIC",
        payload_preview=json.dumps({"files": len(files), "reports": sensing_reports}, ensure_ascii=False),
        status="OK" if not any_invalid else "BLOCKED",
    )
    if any_invalid:
        job.status = "FAILED"
        job.summary_json = json.dumps({"sensing_reports": sensing_reports}, ensure_ascii=False)
        db.commit()
        return job

    # 2. Konsolidasi Multi-File + Analytics + Sanitization (LOCAL)
    tabular_dfs: List[pd.DataFrame] = []
    pdf_meta_list: List[Dict[str, Any]] = []
    pdf_excerpts: List[str] = []

    for fname in files:
        fpath = resolve_source_path(fname)
        if fpath.suffix.lower() == ".pdf":
            parsed = extract_pdf_structured(fpath)
            pdf_meta_list.append({
                "file": fname,
                "total_pages": parsed["total_pages"],
                "tables_found": parsed["tables_found"],
            })
            if parsed["text"]:
                pdf_excerpts.append(f"[{fname}]\n{parsed['text']}")
            if parsed["dataframe"] is not None and not parsed["dataframe"].empty:
                tdf = parsed["dataframe"].copy()
                if len(files) > 1:
                    tdf["sumber_berkas"] = fname
                tabular_dfs.append(tdf)
        else:
            df = load_dataframe(fpath)
            if len(files) > 1:
                df["sumber_berkas"] = fname
            tabular_dfs.append(df)

    initial_pii = 0
    masking_evidence: List[Dict[str, str]] = []
    chart_path = None

    if tabular_dfs:
        combined_df = pd.concat(tabular_dfs, ignore_index=True, sort=False)
        clean_df, initial_pii, masking_evidence = sanitize_dataframe(combined_df)
        analytics = run_deterministic_analytics(clean_df, output_dir, job_id)
        raw_summary: Dict[str, Any] = analytics.metrics
        chart_path = analytics.chart_path
        engine_label = "MULTI_FILE_DETERMINISTIC" if len(files) > 1 else "DETERMINISTIC"
        _record_audit(
            db=db,
            job_id=job_id,
            agent_name="AnalyticsAgent",
            zone="LOCAL",
            local_engine=engine_label,
            payload_preview=json.dumps(raw_summary, ensure_ascii=False),
            pii_detected_count=initial_pii,
            latency_ms=analytics.latency_ms,
        )
    else:
        raw_summary = {
            "total_rows": sum(len(ex.splitlines()) for ex in pdf_excerpts),
            "numeric_indicators": {},
        }

    if len(files) > 1:
        raw_summary["consolidated_files"] = files
    if pdf_meta_list:
        raw_summary["pdf_meta"] = pdf_meta_list
    if pdf_excerpts:
        combined_excerpt = "\n\n".join(pdf_excerpts)
        raw_summary["pdf_excerpt"] = combined_excerpt[:6000]

    # 3. Privacy Gate & Egress Payload Inspector (LOCAL)
    privacy = apply_privacy_gate(raw_summary, initial_pii_count=initial_pii)
    gate_audit_preview = json.dumps(
        {
            "masking_evidence": masking_evidence,
            "egress_allowed": privacy.egress_allowed,
            "sanitized_keys": list(privacy.sanitized_payload.keys()),
        },
        ensure_ascii=False,
    )
    _record_audit(
        db=db,
        job_id=job_id,
        agent_name="PrivacyGate",
        zone="LOCAL",
        local_engine=privacy.local_engine,
        payload_hash=privacy.payload_hash,
        payload_preview=gate_audit_preview,
        pii_detected_count=privacy.pii_detected_count,
        latency_ms=privacy.latency_ms,
        status="OK" if privacy.egress_allowed else "BLOCKED",
    )
    if not privacy.egress_allowed:
        job.status = "FAILED"
        job.summary_json = json.dumps({"blocked_reasons": privacy.blocked_reasons})
        db.commit()
        return job

    # 4. Narrative Synthesis (CLOUD / mock)
    narrative = synthesize_narrative(
        scenario_type,
        privacy.sanitized_payload,
        instruction=instruction,
    )
    _record_audit(
        db=db,
        job_id=job_id,
        agent_name="ReportingAgent",
        zone="CLOUD" if settings.cloud_llm_provider.lower() != "mock" else "LOCAL",
        local_engine="NONE" if settings.cloud_llm_provider.lower() != "mock" else "MOCK_CLOUD",
        payload_hash=privacy.payload_hash,
        payload_preview=narrative[:500],
    )

    # 5. Report Assembly (LOCAL DOCX Profesional)
    report_path = assemble_docx_report(
        job_id=job_id,
        scenario_type=scenario_type,
        narrative=narrative,
        metrics=privacy.sanitized_payload,
        chart_path=chart_path,
        output_dir=output_dir,
        status="AWAITING_HITL",
        pii_masked_count=privacy.pii_detected_count,
        source_file=", ".join(files),
    )

    completed_at = datetime.utcnow()
    job.status = "AWAITING_HITL"
    job.report_path = report_path
    job.chart_path = chart_path
    job.summary_json = json.dumps(privacy.sanitized_payload, ensure_ascii=False)
    job.narrative_draft = narrative
    job.completed_at = completed_at
    job.cycle_time_minutes = round((completed_at - started_at).total_seconds() / 60.0, 4)
    db.commit()
    db.refresh(job)
    return job
