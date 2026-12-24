"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Download, RotateCcw, ShieldCheck } from "lucide-react";
import {
  AuditLog,
  fetchHitlHistory,
  fetchJob,
  fetchJobAudit,
  getChartUrl,
  getDownloadUrl,
  HitlHistoryItem,
  Job,
  submitHitlReview,
} from "@/lib/api";
import MarkdownPreview from "@/components/MarkdownPreview";
import InteractiveAnalyticsCharts from "@/components/InteractiveAnalyticsCharts";

interface NumericIndicatorStats {
  count: number;
  sum: number;
  mean: number;
  min: number;
  max: number;
}

export default function ReviewJobPage() {
  const params = useParams<{ jobId: string }>();
  const jobId = params.jobId;

  const [job, setJob] = useState<Job | null>(null);
  const [audits, setAudits] = useState<AuditLog[]>([]);
  const [history, setHistory] = useState<HitlHistoryItem[]>([]);
  const [narrative, setNarrative] = useState<string>("");
  const [narrativeMode, setNarrativeMode] = useState<"preview" | "edit">("preview");
  const [reviewerName, setReviewerName] = useState<string>("Staf Evaluasi");
  const [feedbackNotes, setFeedbackNotes] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [message, setMessage] = useState<string>("");
  const [error, setError] = useState<string>("");

  async function load() {
    try {
      const [j, a, h] = await Promise.all([
        fetchJob(jobId),
        fetchJobAudit(jobId),
        fetchHitlHistory(jobId).catch(() => [] as HitlHistoryItem[]),
      ]);
      setJob(j);
      setAudits(a);
      setHistory(h);
      setNarrative(j.narrative_draft || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data job.");
    }
  }

  useEffect(() => {
    if (jobId) load();
  }, [jobId]);

  async function handleReview(status: "APPROVED" | "REVISION") {
    if (status === "REVISION" && !feedbackNotes.trim()) {
      setError(
        "Isi Catatan Umpan Balik terlebih dahulu agar AI tahu apa yang harus direvisi."
      );
      return;
    }
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const res = await submitHitlReview(jobId, {
        reviewer_name: reviewerName,
        edited_narrative: narrative,
        status,
        feedback_notes: feedbackNotes,
      });
      if (status === "REVISION" && res.revised) {
        setNarrative(res.revised_narrative || narrative);
        setNarrativeMode("preview");
        setFeedbackNotes("");
        setMessage(
          "Draf sudah direvisi AI sesuai catatan Anda & DOCX diperbarui. Silakan tinjau lalu klik Approve."
        );
      } else {
        setMessage(
          status === "APPROVED"
            ? "Laporan disetujui & berkas DOCX diperbarui."
            : "Catatan revisi berhasil disimpan."
        );
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan verifikasi.");
    } finally {
      setSaving(false);
    }
  }

  const parsedSummary = (() => {
    if (!job?.summary_json) return null;
    try {
      return JSON.parse(job.summary_json) as {
        total_rows?: number;
        numeric_indicators?: Record<string, NumericIndicatorStats>;
        group_summary?: {
          group_by?: string;
          indicator?: string;
          sum_values?: Record<string, number>;
          mean_values?: Record<string, number>;
        };
        category_distributions?: Record<string, Record<string, number>>;
        period_trend?: {
          period_column?: string;
          indicator?: string;
          values?: Record<string, number>;
          change_pct?: number;
        };
      };
    } catch {
      return null;
    }
  })();

  const privacyAudit = audits.find((a) => a.agent_name === "PrivacyGate");

  const maskingEvidence = (() => {
    if (!privacyAudit?.payload_preview) return [];
    try {
      const parsed = JSON.parse(privacyAudit.payload_preview) as {
        masking_evidence?: { column: string; before: string; after: string }[];
      };
      return parsed.masking_evidence ?? [];
    } catch {
      return [];
    }
  })();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Dashboard
          </Link>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
            Tinjauan Laporan
          </h1>
          <p className="text-sm text-slate-600">
            Job: <span className="font-mono text-xs font-semibold">{jobId}</span>
            {job ? ` • ${job.scenario_type} • Status: ${job.status}` : ""}
          </p>
        </div>

        {job?.report_path && (
          <a
            href={getDownloadUrl(job.job_id)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            Unduh DOCX
          </a>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {/* Side-by-Side Panels */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Kiri: Data Terverifikasi Lokal */}
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Data Terverifikasi (Zona Lokal)
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Deterministik
            </span>
          </div>

          {privacyAudit && (
            <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900">
              <div>
                <strong>Privacy Gate:</strong> Mesin <code>{privacyAudit.local_engine}</code> •{" "}
                <strong>{privacyAudit.pii_detected_count}</strong> entitas PII disamarkan • Latensi{" "}
                {privacyAudit.latency_ms} ms • Status: <strong>{privacyAudit.status}</strong>
              </div>
              {maskingEvidence.length > 0 && (
                <div className="space-y-1 border-t border-emerald-200/80 pt-2">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">
                    Bukti Masking (Sebelum → Sesudah)
                  </div>
                  {maskingEvidence.slice(0, 4).map((m, i) => (
                    <div key={i} className="font-mono text-[10px] text-emerald-900">
                      <span className="font-semibold">{m.column}:</span> {m.before} →{" "}
                      <span className="text-emerald-700">{m.after}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <InteractiveAnalyticsCharts summary={parsedSummary} />

          {parsedSummary?.numeric_indicators ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Indikator</th>
                    <th className="px-3 py-2">n</th>
                    <th className="px-3 py-2">Rata-Rata</th>
                    <th className="px-3 py-2">Total</th>
                    <th className="px-3 py-2">Min–Max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {Object.entries(parsedSummary.numeric_indicators).map(([name, st]) => (
                    <tr key={name}>
                      <td className="px-3 py-2 font-medium text-slate-800">{name}</td>
                      <td className="px-3 py-2">{st.count}</td>
                      <td className="px-3 py-2 font-semibold text-blue-700">{st.mean}</td>
                      <td className="px-3 py-2">{st.sum}</td>
                      <td className="px-3 py-2">
                        {st.min}–{st.max}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Tidak ada indikator numerik untuk ditampilkan.</p>
          )}

          <div className="pt-2">
            <h3 className="text-xs font-semibold uppercase text-slate-500">
              Jejak Audit Job Ini
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs">
              {audits.map((a) => (
                <li
                  key={a.log_id}
                  className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-1.5"
                >
                  <span>
                    <strong>{a.agent_name}</strong> ({a.zone} / {a.local_engine})
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">{a.status}</span>
                </li>
              ))}
            </ul>
          </div>

          {history.length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <h3 className="text-xs font-semibold uppercase text-slate-500">
                Riwayat Revisi ({history.length} versi)
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs">
                {history.map((h) => (
                  <li
                    key={h.review_id}
                    className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">
                        v{h.version} • {h.reviewer_name} ({h.status})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setNarrative(h.edited_narrative);
                          setNarrativeMode("preview");
                        }}
                        className="text-[11px] font-semibold text-blue-600 hover:underline"
                      >
                        Lihat versi
                      </button>
                    </div>
                    {h.feedback_notes && (
                      <p className="mt-0.5 text-[11px] text-slate-600">“{h.feedback_notes}”</p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Kanan: Editor Narasi HITL */}
        <section className="flex flex-col space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Draf Narasi (Zona Cloud / Anonim)
            </h2>
            <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setNarrativeMode("preview")}
                className={`rounded-md px-2.5 py-1 transition ${
                  narrativeMode === "preview"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Rapi (Preview)
              </button>
              <button
                type="button"
                onClick={() => setNarrativeMode("edit")}
                className={`rounded-md px-2.5 py-1 transition ${
                  narrativeMode === "edit"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Edit Teks
              </button>
            </div>
          </div>

          {narrativeMode === "preview" ? (
            <div className="max-h-[420px] flex-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <MarkdownPreview content={narrative} />
            </div>
          ) : (
            <textarea
              value={narrative}
              onChange={(e) => setNarrative(e.target.value)}
              rows={14}
              className="w-full flex-1 rounded-lg border border-slate-300 p-3 font-mono text-xs leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Nama Peninjau</label>
              <input
                type="text"
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Catatan Umpan Balik</label>
              <input
                type="text"
                value={feedbackNotes}
                onChange={(e) => setFeedbackNotes(e.target.value)}
                placeholder="Opsional..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              onClick={() => handleReview("APPROVED")}
              disabled={saving}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-[13px] font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Setujui &amp; Simpan DOCX
            </button>
            <button
              onClick={() => handleReview("REVISION")}
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-[13px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              {saving ? "Merevisi..." : "Kirim Revisi"}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
