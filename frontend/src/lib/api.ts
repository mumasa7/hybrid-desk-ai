export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export interface HealthResponse {
  status: string;
  mode: string;
  watcher_running?: boolean;
  enable_presidio_ner: boolean;
  enable_local_slm: boolean;
  cloud_llm_provider: string;
}

export interface Job {
  job_id: string;
  scenario_type: string;
  source_file: string;
  status: string;
  report_path: string | null;
  chart_path: string | null;
  summary_json: string | null;
  narrative_draft: string | null;
  started_at: string;
  completed_at: string | null;
  cycle_time_minutes: number | null;
}

export interface AuditLog {
  log_id: number;
  job_id: string;
  agent_name: string;
  zone: "LOCAL" | "CLOUD" | string;
  local_engine: string;
  payload_hash: string | null;
  payload_preview: string | null;
  pii_detected_count: number;
  latency_ms: number;
  status: string;
  timestamp: string;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_URL}/health`, { cache: "no-store" });
  if (!res.ok) throw new Error("Backend tidak merespons.");
  return res.json();
}

export async function fetchIncomingFiles(): Promise<string[]> {
  const res = await fetch(`${API_URL}/jobs/files`, { cache: "no-store" });
  if (!res.ok) throw new Error("Gagal mengambil daftar berkas masuk.");
  return res.json();
}

export async function uploadIncomingFile(file: File): Promise<{ filename: string; size_bytes: number }> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_URL}/jobs/upload`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Gagal mengunggah berkas.");
  }
  return res.json();
}

export async function fetchJobs(): Promise<Job[]> {
  const res = await fetch(`${API_URL}/jobs/`, { cache: "no-store" });
  if (!res.ok) throw new Error("Gagal mengambil daftar pekerjaan.");
  return res.json();
}

export async function fetchJob(jobId: string): Promise<Job> {
  const res = await fetch(`${API_URL}/jobs/${jobId}`, { cache: "no-store" });
  if (!res.ok) throw new Error("Job tidak ditemukan.");
  return res.json();
}

export async function runJob(
  source_file: string,
  scenario_type: string,
  instruction: string = "",
  source_files: string[] = []
): Promise<Job> {
  const files = source_files.length > 0 ? source_files : source_file ? [source_file] : [];
  const res = await fetch(`${API_URL}/jobs/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      source_file: files[0] || source_file,
      source_files: files,
      scenario_type,
      instruction,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Gagal menjalankan pipeline.");
  }
  return res.json();
}

export async function fetchJobAudit(jobId: string): Promise<AuditLog[]> {
  const res = await fetch(`${API_URL}/jobs/${jobId}/audit`, { cache: "no-store" });
  if (!res.ok) throw new Error("Gagal mengambil audit log job.");
  return res.json();
}

export async function fetchAllAuditLogs(): Promise<AuditLog[]> {
  const res = await fetch(`${API_URL}/jobs/audit/all`, { cache: "no-store" });
  if (!res.ok) throw new Error("Gagal mengambil audit log.");
  return res.json();
}

export async function submitHitlReview(
  jobId: string,
  payload: {
    reviewer_name: string;
    edited_narrative: string;
    status: "APPROVED" | "REVISION";
    feedback_notes: string;
  }
) {
  const res = await fetch(`${API_URL}/hitl/${jobId}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Gagal menyimpan hasil verifikasi HITL.");
  return res.json();
}

export interface HitlHistoryItem {
  version: number;
  review_id: number;
  job_id: string;
  reviewer_name: string;
  status: string;
  feedback_notes: string;
  edited_narrative: string;
  created_at: string;
}

export async function fetchHitlHistory(jobId: string): Promise<HitlHistoryItem[]> {
  const res = await fetch(`${API_URL}/hitl/${jobId}/history`, { cache: "no-store" });
  if (!res.ok) throw new Error("Gagal mengambil riwayat revisi HITL.");
  return res.json();
}

export function getDownloadUrl(jobId: string): string {
  return `${API_URL}/jobs/${jobId}/download`;
}

export function getChartUrl(jobId: string): string {
  return `${API_URL}/jobs/${jobId}/chart`;
}
