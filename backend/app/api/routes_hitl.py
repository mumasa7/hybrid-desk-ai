import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.agents.reporting_agent import assemble_docx_report, revise_narrative
from app.core.config import settings
from app.core.database import AuditLog, HitlReview, ReportingJob, get_db
from app.schemas.models import HitlReviewRequest

router = APIRouter(prefix="/hitl", tags=["HITL Review"])


@router.get("/{job_id}/history")
def get_review_history(job_id: str, db: Session = Depends(get_db)):
    reviews = (
        db.query(HitlReview)
        .filter(HitlReview.job_id == job_id)
        .order_by(HitlReview.created_at.asc(), HitlReview.review_id.asc())
        .all()
    )
    return [
        {
            "version": idx + 1,
            "review_id": r.review_id,
            "job_id": r.job_id,
            "reviewer_name": r.reviewer_name,
            "status": r.status,
            "feedback_notes": r.feedback_notes or "",
            "edited_narrative": r.edited_narrative or "",
            "created_at": r.created_at.isoformat(),
        }
        for idx, r in enumerate(reviews)
    ]


@router.post("/{job_id}/review")
def submit_review(job_id: str, req: HitlReviewRequest, db: Session = Depends(get_db)):
    job = db.query(ReportingJob).filter(ReportingJob.job_id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job tidak ditemukan.")

    original_text = job.narrative_draft or ""
    metrics = json.loads(job.summary_json) if job.summary_json else {}
    revised = False
    final_narrative = req.edited_narrative

    if req.status == "REVISION" and req.feedback_notes.strip():
        final_narrative = revise_narrative(
            scenario_type=job.scenario_type,
            sanitized_summary=metrics,
            previous_narrative=req.edited_narrative or original_text,
            feedback_notes=req.feedback_notes,
        )
        revised = True
        db.add(
            AuditLog(
                job_id=job_id,
                agent_name="ReportingAgent",
                zone="CLOUD" if settings.cloud_llm_provider.lower() != "mock" else "LOCAL",
                local_engine="REVISION_HITL",
                payload_preview=f"Revisi HITL: {req.feedback_notes[:200]}",
                pii_detected_count=0,
                status="OK",
            )
        )

    review = HitlReview(
        job_id=job_id,
        reviewer_name=req.reviewer_name,
        original_narrative=original_text,
        edited_narrative=final_narrative,
        status=req.status,
        feedback_notes=req.feedback_notes,
    )
    db.add(review)

    job.narrative_draft = final_narrative
    job.status = "APPROVED" if req.status == "APPROVED" else ("AWAITING_HITL" if revised else "REVISION")

    # Perbarui DOCX setiap kali disetujui atau selesai direvisi AI
    if req.status == "APPROVED" or revised:
        pg_log = (
            db.query(AuditLog)
            .filter(AuditLog.job_id == job_id, AuditLog.agent_name == "PrivacyGate")
            .first()
        )
        job.report_path = assemble_docx_report(
            job_id=job.job_id,
            scenario_type=job.scenario_type,
            narrative=final_narrative,
            metrics=metrics,
            chart_path=job.chart_path,
            output_dir=Path(settings.data_outputs_dir),
            status=job.status,
            reviewer_name=req.reviewer_name,
            pii_masked_count=pg_log.pii_detected_count if pg_log else 0,
            source_file=job.source_file,
        )

    db.commit()
    db.refresh(job)
    return {
        "job_id": job.job_id,
        "status": job.status,
        "report_path": job.report_path,
        "review_id": review.review_id,
        "revised": revised,
        "revised_narrative": final_narrative,
    }
