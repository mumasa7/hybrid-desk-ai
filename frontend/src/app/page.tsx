"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Play,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import {
  fetchHealth,
  fetchJobs,
  getDownloadUrl,
  HealthResponse,
  Job,
  runJob,
  uploadIncomingFile,
} from "@/lib/api";
import OfficeRunModal from "@/components/OfficeRunModal";

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  AWAITING_HITL: {
    label: "Menunggu tinjauan",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
  },
  APPROVED: {
    label: "Disetujui",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  REVISION: {
    label: "Perlu revisi",
    cls: "bg-slate-100 text-slate-700 border-slate-300",
  },
  FAILED: {
    label: "Gagal",
    cls: "bg-red-50 text-red-700 border-red-200",
  },
  RUNNING: {
    label: "Diproses",
    cls: "bg-sky-50 text-sky-700 border-sky-200",
  },
};

const INSTRUCTION_PRESETS: { label: string; text: string }[] = [
  {
    label: "Ringkasan eksekutif",
    text: "Buat ringkasan eksekutif singkat maksimal 3 paragraf untuk pimpinan, soroti capaian tertinggi dan terendah.",
  },
  {
    label: "Masalah & rencana aksi",
    text: "Identifikasi 3 indikator yang paling perlu perbaikan dari data ini, jelaskan risikonya, dan beri rencana aksi konkret 30 hari ke depan.",
  },
  {
    label: "Poin rapat",
    text: "Susun materi dalam bentuk poin-poin presentasi rapat (5 bagian) yang padat, jelas, dan mudah dibacakan.",
  },
  {
    label: "Bandingkan unit",
    text: "Bandingkan performa antar unit/kelompok secara objektif, urutkan dari yang terbaik hingga yang perlu pendampingan.",
  },
  {
    label: "Risiko & kepatuhan",
    text: "Evaluasi potensi risiko operasional dan rekomendasi kepatuhan/tata kelola berdasarkan variasi angka pada data ini.",
  },
];

export default function DashboardPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [scenario, setScenario] = useState<string>("CUSTOM");
  const [instruction, setInstruction] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [running, setRunning] = useState<boolean>(false);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [modalJob, setModalJob] = useState<Job | null>(null);
  const [modalError, setModalError] = useState<string>("");
  const [reportNotice, setReportNotice] = useState<{
    job: Job;
    piiMasked: number | null;
    reviewStatus: "APPROVED" | "REVISION";
  } | null>(null);
  const [error, setError] = useState<string>("");

  async function loadData() {
    setLoading(true);
    setError("");
    try {
      const [h, j] = await Promise.all([fetchHealth(), fetchJobs()]);
      setHealth(h);
      setJobs(j);
    } catch (e) {
      setError(
        e instanceof Error
          ? `${e.message} Pastikan layanan backend aktif di http://127.0.0.1:8000.`
          : "Gagal terhubung ke backend."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleRun() {
    if (selectedFiles.length === 0) return;
    setRunning(true);
    setError("");
    setModalError("");
    setModalJob(null);
    setModalOpen(true);
    try {
      const created = await runJob(selectedFiles[0], scenario, instruction, selectedFiles);
      setModalJob(created);
      await loadData();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Gagal memproses berkas.";
      setModalError(msg);
      setError(msg);
    } finally {
      setRunning(false);
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = Array.from(e.target.files || []);
    if (fileList.length === 0) return;
    setError("");
    try {
      const uploadedNames: string[] = [];
      for (const file of fileList) {
        const res = await uploadIncomingFile(file);
        uploadedNames.push(res.filename);
      }
      setSelectedFiles((prev) => Array.from(new Set([...prev, ...uploadedNames])));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengunggah berkas.");
    } finally {
      e.target.value = "";
    }
  }

  function removeSelectedFile(name: string) {
    setSelectedFiles((prev) => prev.filter((f) => f !== name));
  }

  const pipelineStages = [
    {
      step: "01",
      name: "Pemindaian Berkas",
      tag: health?.watcher_running ? "Memantau" : "Siap",
      live: Boolean(health?.watcher_running),
      desc: "Validasi skema, tanggal, nilai kosong, dan duplikasi.",
      icon: Activity,
    },
    {
      step: "02",
      name: "Perhitungan Metrik",
      tag: "Lokal",
      live: false,
      desc: "Agregasi statistik, peringkat unit, dan tren periode.",
      icon: BarChart3,
    },
    {
      step: "03",
      name: "Penyaringan Privasi",
      tag: "Lokal",
      live: false,
      desc: health?.enable_presidio_ner
        ? "Masking pola ID dan pengenalan entitas."
        : "Masking pola NIK, NIP, email, dan kontak.",
      icon: Lock,
    },
    {
      step: "04",
      name: "Penyusunan Dokumen",
      tag: health?.cloud_llm_provider === "mock" ? "Simulasi" : "Eksternal",
      live: false,
      desc: "Menyusun narasi dari agregat anonim ke DOCX.",
      icon: FileText,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Ringkasan</h1>
          <p className="mt-1 text-sm text-slate-500">
            Unggah berkas operasional, tentukan fokus analisis, lalu tinjau hasil sebelum diekspor.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Segarkan
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {reportNotice && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <div>
              <div className="text-sm font-medium text-emerald-950">
                {reportNotice.reviewStatus === "APPROVED"
                  ? `Laporan disetujui — ${reportNotice.job.job_id}`
                  : `Catatan revisi disimpan — ${reportNotice.job.job_id}`}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-emerald-800">
                <span>{reportNotice.job.source_file}</span>
                <span className="tabular-nums">
                  {reportNotice.job.cycle_time_minutes != null
                    ? `${(reportNotice.job.cycle_time_minutes * 60).toFixed(1)} dtk`
                    : "—"}
                </span>
                {reportNotice.piiMasked != null && (
                  <span>{reportNotice.piiMasked} data sensitif disamarkan</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/review/${reportNotice.job.job_id}`}
              className="rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-50"
            >
              Tinjau
            </Link>
            {reportNotice.job.report_path && (
              <a
                href={getDownloadUrl(reportNotice.job.job_id)}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh DOCX
              </a>
            )}
            <button
              onClick={() => setReportNotice(null)}
              aria-label="Tutup pemberitahuan"
              className="rounded-md p-1 text-emerald-800 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Alur Pemrosesan */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {pipelineStages.map((stage) => {
          const Icon = stage.icon;
          return (
            <div
              key={stage.name}
              className="surface-card group p-4 transition duration-150 hover:-translate-y-0.5 hover:border-slate-300"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 ring-1 ring-slate-200/70 transition group-hover:bg-blue-50 group-hover:text-blue-700 group-hover:ring-blue-100">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="font-mono text-[10px] font-medium text-slate-400">
                    {stage.step}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                    stage.live
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-slate-50 text-slate-600"
                  }`}
                >
                  {stage.live && (
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  )}
                  {stage.tag}
                </span>
              </div>
              <h2 className="mt-3 text-[13.5px] font-semibold text-slate-900">{stage.name}</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{stage.desc}</p>
            </div>
          );
        })}
      </section>

      {/* Buat Laporan Baru */}
      <section className="surface-card p-6">
        <div className="border-b border-slate-100 pb-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Buat Laporan Baru</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Mendukung penggabungan beberapa berkas CSV, XLSX, atau PDF dalam satu laporan.
          </p>
        </div>

        <div className="mt-4">
          <label className="block text-xs font-medium text-slate-700">Berkas data</label>
          <label className="mt-1.5 flex cursor-pointer items-center justify-between gap-3 rounded-md border border-dashed border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-700 transition hover:border-slate-400 hover:bg-slate-50">
            <span className="flex min-w-0 items-center gap-2">
              <Upload className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="truncate text-[13px] text-slate-600">
                {selectedFiles.length > 0
                  ? `${selectedFiles.length} berkas dipilih — klik untuk menambah`
                  : "Pilih satu atau beberapa berkas CSV, XLSX, atau PDF"}
              </span>
            </span>
            <span className="shrink-0 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
              {selectedFiles.length > 0 ? "Tambah" : "Pilih berkas"}
            </span>
            <input
              type="file"
              multiple
              accept=".csv,.xlsx,.xls,.pdf"
              onChange={handleUpload}
              className="hidden"
            />
          </label>

          {selectedFiles.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {selectedFiles.map((fname) => (
                <span
                  key={fname}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700"
                >
                  <FileText className="h-3 w-3 text-slate-400" />
                  {fname}
                  <button
                    type="button"
                    onClick={() => removeSelectedFile(fname)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                    aria-label={`Hapus ${fname}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-medium text-slate-700">
              Catatan / fokus analisis
            </label>
            <div className="flex flex-wrap gap-1.5">
              {INSTRUCTION_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setInstruction(preset.text);
                    setScenario("CUSTOM");
                  }}
                  className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 transition hover:border-slate-400 hover:text-slate-900"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            rows={2}
            placeholder="Contoh: Fokus evaluasi kekurangan SDM dan sarana IT, susun 5 prioritas tindak lanjut untuk rapat pimpinan."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[13px] text-slate-800 placeholder:text-slate-400 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
          />
          <p className="text-[11px] text-slate-400">
            Biarkan kosong untuk format standar: Ringkasan Eksekutif, Analisis Tren, dan Rekomendasi.
          </p>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-end">
          <div className="flex items-center gap-2">
            <label className="whitespace-nowrap text-xs text-slate-500">Format</label>
            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] text-slate-800 focus:border-slate-500 focus:outline-none"
            >
              <option value="CUSTOM">Sesuai catatan</option>
              <option value="A_BULANAN">Laporan bulanan</option>
              <option value="B_TRIWULAN">Evaluasi triwulanan</option>
              <option value="C_TAHUNAN">Laporan tahunan</option>
            </select>
          </div>

          <button
            onClick={handleRun}
            disabled={running || selectedFiles.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2 text-[13px] font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? "Memproses..." : "Proses Laporan"}
          </button>
        </div>
      </section>

      {/* Riwayat Laporan */}
      <section className="surface-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Riwayat Laporan</h2>
          <span className="tabular-nums text-xs text-slate-400">{jobs.length} entri</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium text-slate-500">
              <tr>
                <th className="px-5 py-2.5">ID</th>
                <th className="px-5 py-2.5">Jenis</th>
                <th className="px-5 py-2.5">Berkas</th>
                <th className="px-5 py-2.5">Status</th>
                <th className="px-5 py-2.5">Durasi</th>
                <th className="px-5 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {jobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-400">
                    Belum ada laporan yang diproses.
                  </td>
                </tr>
              ) : (
                jobs.map((job) => {
                  const badge = STATUS_BADGE[job.status] || {
                    label: job.status,
                    cls: "bg-slate-100 text-slate-700 border-slate-200",
                  };
                  return (
                    <tr key={job.job_id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs text-slate-600">{job.job_id}</td>
                      <td className="px-5 py-3 text-slate-700">{job.scenario_type}</td>
                      <td className="px-5 py-3 text-slate-800">{job.source_file}</td>
                      <td className="px-5 py-3">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="tabular-nums px-5 py-3 text-xs text-slate-500">
                        {job.cycle_time_minutes != null
                          ? `${(job.cycle_time_minutes * 60).toFixed(1)} dtk`
                          : "—"}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/review/${job.job_id}`}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Tinjau
                          </Link>
                          {job.report_path && (
                            <a
                              href={getDownloadUrl(job.job_id)}
                              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
                            >
                              <Download className="h-3 w-3" />
                              DOCX
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <OfficeRunModal
        open={modalOpen}
        sourceFile={
          selectedFiles.length <= 2
            ? selectedFiles.join(", ")
            : `${selectedFiles[0]} (+${selectedFiles.length - 1} berkas)`
        }
        scenario={scenario}
        completedJob={modalJob}
        error={modalError}
        onClose={() => setModalOpen(false)}
        onFinished={(job, piiMasked, reviewStatus) => {
          setReportNotice({ job, piiMasked, reviewStatus });
          loadData();
        }}
      />
    </div>
  );
}
