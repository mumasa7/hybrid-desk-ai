from datetime import datetime
from pathlib import Path

from sqlalchemy import (
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
)
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import settings

if settings.database_url.startswith("sqlite:///"):
    db_path = settings.database_url.replace("sqlite:///", "", 1)
    Path(db_path).parent.mkdir(parents=True, exist_ok=True)
    connect_args = {"check_same_thread": False}
else:
    connect_args = {}

engine = create_engine(settings.database_url, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


class DataSource(Base):
    __tablename__ = "data_sources"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False, unique=True)
    source_path = Column(String(255), nullable=False)
    sensitivity_level = Column(String(32), default="RESTRICTED")  # PUBLIC | INTERNAL | RESTRICTED
    required_columns = Column(Text, default="")  # comma-separated
    created_at = Column(DateTime, default=datetime.utcnow)


class ReportingJob(Base):
    __tablename__ = "reporting_jobs"

    job_id = Column(String(64), primary_key=True, index=True)
    scenario_type = Column(String(32), nullable=False)  # A_BULANAN | B_TRIWULAN | C_TAHUNAN
    source_file = Column(String(255), nullable=False)
    status = Column(String(32), default="PENDING")  # PENDING | RUNNING | AWAITING_HITL | APPROVED | REVISION | FAILED
    report_path = Column(String(255), nullable=True)
    chart_path = Column(String(255), nullable=True)
    summary_json = Column(Text, nullable=True)
    narrative_draft = Column(Text, nullable=True)
    started_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)
    cycle_time_minutes = Column(Float, nullable=True)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    log_id = Column(Integer, primary_key=True, index=True)
    job_id = Column(String(64), ForeignKey("reporting_jobs.job_id"), nullable=False, index=True)
    agent_name = Column(String(64), nullable=False)
    zone = Column(String(16), nullable=False)  # LOCAL | CLOUD
    local_engine = Column(String(32), default="NONE")  # REGEX | PRESIDIO | SLM | DETERMINISTIC | NONE
    payload_hash = Column(String(64), nullable=True)
    payload_preview = Column(Text, nullable=True)
    pii_detected_count = Column(Integer, default=0)
    latency_ms = Column(Float, default=0.0)
    status = Column(String(32), default="OK")  # OK | BLOCKED | WARNING
    timestamp = Column(DateTime, default=datetime.utcnow)


class HitlReview(Base):
    __tablename__ = "hitl_reviews"

    review_id = Column(Integer, primary_key=True, index=True)
    job_id = Column(String(64), ForeignKey("reporting_jobs.job_id"), nullable=False, index=True)
    reviewer_name = Column(String(120), nullable=False)
    original_narrative = Column(Text, nullable=False)
    edited_narrative = Column(Text, nullable=False)
    status = Column(String(32), nullable=False)  # APPROVED | REVISION
    feedback_notes = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)


def init_db() -> None:
    Base.metadata.create_all(bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
