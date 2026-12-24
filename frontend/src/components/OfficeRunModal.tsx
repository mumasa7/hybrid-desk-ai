"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import AgentScene3D, {
  CameraPreset,
  PacketCommand,
  WorkerRuntimeState,
  WORKERS_CONFIG,
} from "@/components/AgentScene3D";
import MarkdownPreview from "@/components/MarkdownPreview";
import {
  AuditLog,
  fetchHitlHistory,
  fetchJobAudit,
  getChartUrl,
  getDownloadUrl,
  HitlHistoryItem,
  Job,
  submitHitlReview,
} from "@/lib/api";

interface NumericIndicatorStats {
  count: number;
  sum: number;
  mean: number;
  min: number;
  max: number;
}

interface OfficeRunModalProps {
  open: boolean;
  sourceFile: string;
  scenario: string;
  completedJob: Job | null;
  error: string;
  onClose: () => void;
  onFinished?: (job: Job, piiMasked: number | null, reviewStatus: "APPROVED" | "REVISION") => void;
}

function makeIdleStates(): Record<number, WorkerRuntimeState> {
  return {
    0: { isActive: false, statusText: WORKERS_CONFIG[0].standbyText },
    1: { isActive: false, statusText: WORKERS_CONFIG[1].standbyText },
    2: { isActive: false, statusText: WORKERS_CONFIG[2].standbyText },
    3: { isActive: false, statusText: WORKERS_CONFIG[3].standbyText },
  };
}

export default function OfficeRunModal({
  open,
  sourceFile,
  scenario,
  completedJob,
  error,
  onClose,
  onFinished,
}: OfficeRunModalProps) {
  const [phase, setPhase] = useState<"working" | "review">("working");
  const [workerStates, setWorkerStates] = useState<Record<number, WorkerRuntimeState>>(
    makeIdleStates
  );
  const [selectedWorkerId, setSelectedWorkerId] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("overview");
  const [packetCmd, setPacketCmd] = useState<PacketCommand | null>(null);
  const [stepLabel, setStepLabel] = useState<string>("Menyiapkan kantor 3D...");
  const [animDone, setAnimDone] = useState<boolean>(false);

  // Review state (Stage 2)
  const [audits, setAudits] = useState<AuditLog[]>([]);
  const [history, setHistory] = useState<HitlHistoryItem[]>([]);
  const [piiMasked, setPiiMasked] = useState<number | null>(null);
  const [narrative, setNarrative] = useState<string>("");
  const [narrativeMode, setNarrativeMode] = useState<"preview" | "edit">("preview");
  const [reviewerName, setReviewerName] = useState<string>("Staf Evaluasi");
  const [feedbackNotes, setFeedbackNotes] = useState<string>("");
  const [savingReview, setSavingReview] = useState<boolean>(false);
  const [reviewNotice, setReviewNotice] = useState<string>("");
  const [reviewError, setReviewError] = useState<string>("");

  const nonceRef = useRef(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Stage 1: Reset and run 3D office animation when modal opens
  useEffect(() => {
    if (!open) return;

    setPhase("working");
    setWorkerStates(makeIdleStates());
    setSelectedWorkerId(0);
    setCameraPreset("overview");
    setPacketCmd(null);
    setAnimDone(false);
    setAudits([]);
    setHistory([]);
    setPiiMasked(null);
    setNarrative("");
    setFeedbackNotes("");
    setReviewNotice("");
    setReviewError("");
    setStepLabel(`Bilik 1 (Sensing): Memindai ${sourceFile}...`);

    const setW = (id: number, isActive: boolean, statusText: string) =>
      setWorkerStates((prev) => ({ ...prev, [id]: { isActive, statusText } }));

    const sendPkt = (
      fromId: number,
      toId: number,
      colorHex: number,
      duration: number,
      crossesGate = false
    ) => {
      nonceRef.current += 1;
      setPacketCmd({ nonce: nonceRef.current, fromId, toId, colorHex, duration, crossesGate });
    };

    setW(0, true, `Memindai ${sourceFile}...`);

    const t = [
      setTimeout(() => sendPkt(0, 1, 0xf97316, 1000), 900),
      setTimeout(() => {
        setW(0, false, "Pemindaian selesai ✓");
        setW(1, true, "Merutekan & audit PII...");
        setSelectedWorkerId(1);
        setStepLabel("Bilik 2 (Orkestrator): Menahan data sensitif di Zona Lokal...");
      }, 1900),
      setTimeout(() => sendPkt(1, 2, 0xef4444, 1000), 2800),
      setTimeout(() => {
        setW(1, false, "Menjaga Privacy Gate ✓");
        setW(2, true, "Python deterministik & masking...");
        setSelectedWorkerId(2);
        setStepLabel("Bilik 3 (Analitik): Komputasi Pandas & menyamarkan atribut PII...");
      }, 3800),
      setTimeout(() => {
        setW(2, false, "Agregat anonim terkirim ✓");
        setStepLabel("Privacy Gate: Lolos (0 PII)! Mengirim agregat anonim ke Cloud...");
        sendPkt(2, 3, 0xf97316, 1300, true);
      }, 5000),
      setTimeout(() => {
        setW(3, true, "Sintesis Gemini Cloud...");
        setSelectedWorkerId(3);
        setStepLabel("Bilik 4 (Gemini Cloud): Menyusun narasi eksekutif & berkas DOCX...");
      }, 6300),
      setTimeout(() => {
        setAnimDone(true);
      }, 7200),
    ];

    timersRef.current = t;
    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };
  }, [open, sourceFile]);

  // Fetch audit logs & revision history once backend job completes
  useEffect(() => {
    if (!open || !completedJob) return;
    setNarrative(completedJob.narrative_draft || "");
    fetchJobAudit(completedJob.job_id)
      .then((logs) => {
        setAudits(logs);
        const pg = logs.find((l) => l.agent_name === "PrivacyGate");
        if (pg) setPiiMasked(pg.pii_detected_count);
      })
      .catch(() => {});
    fetchHitlHistory(completedJob.job_id)
      .then(setHistory)
      .catch(() => {});
  }, [open, completedJob]);

  // Transition smoothly into Stage 2 (HITL Review) right inside the same modal
  useEffect(() => {
    if (!open || !animDone || !completedJob || phase !== "working") return;
    setWorkerStates((prev) => ({
      ...prev,
      3: { isActive: false, statusText: "Siap verifikasi HITL ✓" },
    }));
    setStepLabel("Selesai! Membuka Review Side-by-Side (HITL)...");
    const switchTimer = setTimeout(() => {
      setPhase("review");
    }, 900);
    return () => clearTimeout(switchTimer);
  }, [open, animDone, completedJob, phase]);

  function runRevision3DAnimation(note: string) {
    const setW = (id: number, isActive: boolean, statusText: string) =>
      setWorkerStates((prev) => ({ ...prev, [id]: { isActive, statusText } }));
    const sendPkt = (
      fromId: number,
      toId: number,
      colorHex: number,
      duration: number,
      crossesGate = false
    ) => {
      nonceRef.current += 1;
      setPacketCmd({ nonce: nonceRef.current, fromId, toId, colorHex, duration, crossesGate });
    };

    setWorkerStates(makeIdleStates());
    setCameraPreset("overview");
    setSelectedWorkerId(3);
    setW(3, true, "Mengirim catatan revisi HITL...");
    setStepLabel(`Umpan Balik HITL: "${note.slice(0, 60)}${note.length > 60 ? "..." : ""}"`);

    const t = [
      setTimeout(() => sendPkt(3, 1, 0xef4444, 1100), 300),
      setTimeout(() => {
        setW(3, false, "Menunggu hasil revisi...");
        setW(1, true, "Meneruskan revisi ke Cloud...");
        setSelectedWorkerId(1);
        setStepLabel("Bilik 2 (Orkestrator): Memvalidasi catatan revisi & menjaga Privacy Gate...");
      }, 1450),
      setTimeout(() => sendPkt(1, 3, 0x10b981, 1200, true), 2300),
      setTimeout(() => {
        setW(1, false, "Menjaga Privacy Gate ✓");
        setW(3, true, "Menyusun ulang narasi Gemini...");
        setSelectedWorkerId(3);
        setStepLabel("Bilik 4 (Gemini Cloud): Merevisi draf sesuai catatan Anda...");
      }, 3550),
    ];
    timersRef.current.push(...t);
  }

  async function handleReviewSubmit(status: "APPROVED" | "REVISION") {
    if (!completedJob) return;
    if (status === "REVISION" && !feedbackNotes.trim()) {
      setReviewError(
        "Isi Catatan Umpan Balik terlebih dahulu agar AI tahu apa yang harus direvisi."
      );
      return;
    }
    setSavingReview(true);
    setReviewError("");
    setReviewNotice("");

    const noteSnapshot = feedbackNotes.trim();
    if (status === "REVISION") {
      setPhase("working");
      runRevision3DAnimation(noteSnapshot);
    }

    try {
      const [res] = await Promise.all([
        submitHitlReview(completedJob.job_id, {
          reviewer_name: reviewerName,
          edited_narrative: narrative,
          status,
          feedback_notes: feedbackNotes,
        }),
        status === "REVISION"
          ? new Promise((resolve) => setTimeout(resolve, 4100))
          : Promise.resolve(),
      ]);

      if (status === "REVISION" && res.revised) {
        setNarrative(res.revised_narrative || narrative);
        setNarrativeMode("preview");
        setFeedbackNotes("");
        setWorkerStates((prev) => ({
          ...prev,
          3: { isActive: false, statusText: "Revisi selesai ✓" },
        }));
        setPhase("review");
        setReviewNotice(
          "Draf sudah direvisi AI sesuai catatan Anda & DOCX diperbarui. Silakan tinjau lalu klik Approve."
        );
        fetchJobAudit(completedJob.job_id).then(setAudits).catch(() => {});
        fetchHitlHistory(completedJob.job_id).then(setHistory).catch(() => {});
        return;
      }

      onFinished?.(
        { ...completedJob, status, narrative_draft: res.revised_narrative || narrative },
        piiMasked,
        status
      );
      onClose();
    } catch (e) {
      if (status === "REVISION") setPhase("review");
      setReviewError(e instanceof Error ? e.message : "Gagal menyimpan verifikasi HITL.");
    } finally {
      setSavingReview(false);
    }
  }

  if (!open) return null;

  const isError = Boolean(error);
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

  const parsedSummary = (() => {
    if (!completedJob?.summary_json) return null;
    try {
      return JSON.parse(completedJob.summary_json) as {
        total_rows?: number;
        numeric_indicators?: Record<string, NumericIndicatorStats>;
      };
    } catch {
      return null;
    }
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm">
      <div className="flex h-[88vh] w-[95vw] max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isError
                  ? "bg-red-100 text-red-700"
                  : phase === "review"
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-blue-100 text-blue-700"
              }`}
            >
              {isError ? (
                "GAGAL"
              ) : phase === "review" ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  REVIEW HITL
                </>
              ) : (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  BEKERJA
                </>
              )}
            </span>
            <div>
              <div className="text-sm font-bold text-slate-900">
                {phase === "review"
                  ? `Review Side-by-Side (HITL) — ${completedJob?.job_id ?? ""}`
                  : `HybridDesk AI — Kantor 3D Live (${scenario})`}
              </div>
              <div className="text-xs text-slate-500">
                Berkas: <code className="font-mono">{sourceFile}</code>
                {phase === "review" && completedJob?.cycle_time_minutes != null
                  ? ` • ${(completedJob.cycle_time_minutes * 60).toFixed(1)} dtk`
                  : ""}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {phase === "working" ? (
              <div className="hidden items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 sm:flex">
                {(
                  [
                    ["overview", "Overview"],
                    ["bilik0", "Bilik 1"],
                    ["bilik1", "Bilik 2"],
                    ["bilik2", "Bilik 3"],
                    ["bilik3", "Bilik 4"],
                  ] as [CameraPreset, string][]
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    onClick={() => setCameraPreset(id)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                      cameraPreset === id
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-white"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            ) : (
              completedJob?.report_path && (
                <a
                  href={getDownloadUrl(completedJob.job_id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh DOCX
                </a>
              )
            )}

            <button
              onClick={onClose}
              title="Tutup"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Modal Body: Stage 1 (3D Office) OR Stage 2 (Side-by-Side HITL Review) */}
        {phase === "working" ? (
          <>
            <div className="relative flex-1 bg-[#e9eff6] p-3">
              <AgentScene3D
                workerStates={workerStates}
                selectedWorkerId={selectedWorkerId}
                cameraPreset={cameraPreset}
                packetCommand={packetCmd}
                onSelectWorker={(id) => {
                  setSelectedWorkerId(id);
                  setCameraPreset(`bilik${id}` as CameraPreset);
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <div className="text-xs font-medium text-slate-700">
                {isError ? (
                  <span className="font-semibold text-red-600">{error}</span>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <span>{stepLabel}</span>
                    {piiMasked != null && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {piiMasked} PII Masked
                      </span>
                    )}
                  </div>
                )}
              </div>

              <button
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {isError ? "Tutup" : "Sembunyikan"}
              </button>
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto bg-slate-50 p-5">
            {reviewError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                {reviewError}
              </div>
            )}
            {reviewNotice && (
              <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
                {reviewNotice}
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-2">
              {/* Kiri: Data Terverifikasi Lokal */}
              <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    Data Terverifikasi (Zona Lokal)
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Deterministik
                  </span>
                </div>

                {privacyAudit && (
                  <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                    <div>
                      <strong>Privacy Gate:</strong> Mesin <code>{privacyAudit.local_engine}</code>{" "}
                      • <strong>{privacyAudit.pii_detected_count}</strong> entitas PII disamarkan •
                      Latensi {privacyAudit.latency_ms} ms • Status:{" "}
                      <strong>{privacyAudit.status}</strong>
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

                {completedJob?.chart_path && (
                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-white p-2">
                    <img
                      src={getChartUrl(completedJob.job_id)}
                      alt="Grafik Analitik Deterministik"
                      className="h-auto w-full rounded"
                    />
                  </div>
                )}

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
                  <p className="text-xs text-slate-500">
                    Tidak ada indikator numerik untuk ditampilkan.
                  </p>
                )}

                <div className="pt-1">
                  <h3 className="text-[11px] font-bold uppercase text-slate-500">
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
                    <h3 className="text-[11px] font-bold uppercase text-slate-500">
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
                              v{h.version} • {h.reviewer_name}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setNarrative(h.edited_narrative);
                                setNarrativeMode("preview");
                              }}
                              className="text-[10px] font-semibold text-blue-600 hover:underline"
                            >
                              Lihat versi
                            </button>
                          </div>
                          {h.feedback_notes && (
                            <p className="mt-0.5 text-[11px] text-slate-600">
                              “{h.feedback_notes}”
                            </p>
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
                  <h2 className="text-sm font-bold text-slate-900">
                    Draf Narasi (Zona Cloud / Anonim)
                  </h2>
                  <div className="flex items-center gap-2">
                    <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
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
                </div>

                {narrativeMode === "preview" ? (
                  <div className="max-h-[380px] flex-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                    <MarkdownPreview content={narrative} />
                  </div>
                ) : (
                  <textarea
                    value={narrative}
                    onChange={(e) => setNarrative(e.target.value)}
                    rows={13}
                    className="w-full flex-1 rounded-lg border border-slate-300 p-3 font-mono text-xs leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Nama Peninjau
                    </label>
                    <input
                      type="text"
                      value={reviewerName}
                      onChange={(e) => setReviewerName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Catatan Umpan Balik
                    </label>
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
                    onClick={() => handleReviewSubmit("APPROVED")}
                    disabled={savingReview}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {savingReview ? "Menyimpan..." : "Approve & Perbarui DOCX"}
                  </button>
                  <button
                    onClick={() => handleReviewSubmit("REVISION")}
                    disabled={savingReview}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" />
                    {savingReview ? "Merevisi..." : "Minta Revisi"}
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
