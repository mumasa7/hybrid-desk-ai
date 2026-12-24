from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class SensingReport(BaseModel):
    source_file: str
    file_type: str
    row_count: int = 0
    columns: List[str] = Field(default_factory=list)
    missing_columns: List[str] = Field(default_factory=list)
    null_count: int = 0
    duplicate_count: int = 0
    outlier_columns: List[str] = Field(default_factory=list)
    sensitive_columns: List[str] = Field(default_factory=list)
    status: str = "VALID"  # VALID | WARNING | INVALID
    notes: List[str] = Field(default_factory=list)


class AnalyticsResult(BaseModel):
    metrics: Dict[str, Any] = Field(default_factory=dict)
    chart_path: Optional[str] = None
    row_count_processed: int = 0
    latency_ms: float = 0.0


class PrivacyCheckResult(BaseModel):
    sanitized_payload: Dict[str, Any]
    pii_detected_count: int = 0
    local_engine: str = "REGEX"  # REGEX | PRESIDIO | SLM
    egress_allowed: bool = True
    blocked_reasons: List[str] = Field(default_factory=list)
    payload_hash: str = ""
    latency_ms: float = 0.0


class JobRunRequest(BaseModel):
    source_file: str = ""
    source_files: List[str] = Field(default_factory=list)
    scenario_type: str = "A_BULANAN"
    instruction: str = ""
    required_columns: List[str] = Field(default_factory=list)


class JobResponse(BaseModel):
    job_id: str
    scenario_type: str
    source_file: str
    status: str
    report_path: Optional[str] = None
    chart_path: Optional[str] = None
    summary_json: Optional[str] = None
    narrative_draft: Optional[str] = None
    started_at: datetime
    completed_at: Optional[datetime] = None
    cycle_time_minutes: Optional[float] = None


class HitlReviewRequest(BaseModel):
    reviewer_name: str
    edited_narrative: str
    status: str = "APPROVED"  # APPROVED | REVISION
    feedback_notes: str = ""
