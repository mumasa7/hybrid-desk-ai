from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.agents.orchestrator import resolve_source_path, run_hybrid_pipeline
from app.core.config import settings
from app.core.database import AuditLog, ReportingJob, get_db
from app.schemas.models import JobResponse, JobRunRequest

router = APIRouter(prefix="/jobs", tags=["Jobs"])

ALLOWED_UPLOAD_EXT = {".csv", ".xlsx", ".xls", ".pdf"}


@router.get("/files")
def list_incoming_files() -> List[str]:
    incoming = Path(settings.data_incoming_dir)
    incoming.mkdir(parents=True, exist_ok=True)
    return sorted(p.name for p in incoming.iterdir() if p.is_file())


@router.post("/upload")
async def upload_incoming_file(file: UploadFile = File(...)):
    """Simpan upload manual ke data/uploaded/ agar tidak bentrok dengan file_watcher."""
    filename = Path(file.filename or "").name
    suffix = Path(filename).suffix.lower()
    if not filename or suffix not in ALLOWED_UPLOAD_EXT:
        raise HTTPException(
            status_code=400,
            detail=f"Format berkas tidak didukung. Gunakan: {sorted(ALLOWED_UPLOAD_EXT)}",
        )
    uploaded_dir = Path(settings.data_uploaded_dir)
    uploaded_dir.mkdir(parents=True, exist_ok=True)
    target = uploaded_dir / filename
    content = await file.read()
    target.write_bytes(content)
    return {"filename": filename, "size_bytes": len(content)}


@router.post("/run", response_model=JobResponse)
def trigger_job(req: JobRunRequest, db: Session = Depends(get_db)):
    files = [f for f in req.source_files if f]
    if not files and req.source_file:
        files = [req.source_file]
    if not files:
        raise HTTPException(status_code=400, detail="Minimal 1 berkas sumber wajib dipilih.")
    for f in files:
        if not resolve_source_path(f).exists():
            raise HTTPException(status_code=404, detail=f"Berkas tidak ditemukan: {f}")
    return run_hybrid_pipeline(
        db=db,
        source_file=files[0],
        source_files=files,
        scenario_type=req.scenario_type,
        required_columns=req.required_columns,
        instruction=req.instruction,
    )


@router.get("/", response_model=List[JobResponse])
def list_jobs(db: Session = Depends(get_db)):
    return db.query(ReportingJob).order_by(ReportingJob.started_at.desc()).all()


@router.get("/audit/all")
def get_all_audit_logs(db: Session = Depends(get_db)):
    logs = db.query(AuditLog).order_by(AuditLog.timestamp.desc()).limit(200).all()
    return [
        {
            "log_id": log.log_id,
            "job_id": log.job_id,
            "agent_name": log.agent_name,
            "zone": log.zone,
            "local_engine": log.local_engine,
            "payload_hash": log.payload_hash,
            "payload_preview": log.payload_preview,
            "pii_detected_count": log.pii_detected_count,
            "latency_ms": log.latency_ms,
            "status": log.status,
            "timestamp": log.timestamp.isoformat(),
        }
        for log in logs
    ]


@router.get("/{job_id}", response_model=JobResponse)
def get_job(job_id: str, db: Session = Depends(get_db)):
    job = db.query(ReportingJob).filter(ReportingJob.job_id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job tidak ditemukan.")
    return job


@router.get("/{job_id}/audit")
def get_job_audit_logs(job_id: str, db: Session = Depends(get_db)):
    logs = db.query(AuditLog).filter(AuditLog.job_id == job_id).order_by(AuditLog.timestamp.asc()).all()
    return [
        {
            "log_id": log.log_id,
            "job_id": log.job_id,
            "agent_name": log.agent_name,
            "zone": log.zone,
            "local_engine": log.local_engine,
            "payload_hash": log.payload_hash,
            "payload_preview": log.payload_preview,
            "pii_detected_count": log.pii_detected_count,
            "latency_ms": log.latency_ms,
            "status": log.status,
            "timestamp": log.timestamp.isoformat(),
        }
        for log in logs
    ]


@router.get("/{job_id}/chart")
def get_job_chart(job_id: str, db: Session = Depends(get_db)):
    job = db.query(ReportingJob).filter(ReportingJob.job_id == job_id).first()
    if not job or not job.chart_path or not Path(job.chart_path).exists():
        raise HTTPException(status_code=404, detail="Grafik belum tersedia.")
    return FileResponse(path=job.chart_path, media_type="image/png")


@router.get("/{job_id}/download")
def download_report(job_id: str, db: Session = Depends(get_db)):
    job = db.query(ReportingJob).filter(ReportingJob.job_id == job_id).first()
    if not job or not job.report_path or not Path(job.report_path).exists():
        raise HTTPException(status_code=404, detail="Laporan DOCX belum tersedia.")
    return FileResponse(
        path=job.report_path,
        filename=Path(job.report_path).name,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
