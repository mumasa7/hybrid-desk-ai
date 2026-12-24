"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Calculator,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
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

const STATUS_BADGE: Record<string, string> = {
  AWAITING_HITL: "bg-amber-100 text-amber-800 border-amber-200",
  APPROVED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  REVISION: "bg-orange-100 text-orange-800 border-orange-200",
  FAILED: "bg-red-100 text-red-800 border-red-200",
  RUNNING: "bg-blue-100 text-blue-800 border-blue-200",
};

const INSTRUCTION_PRESETS: { label: string; text: string }[] = [
  {
    label: "Ringkasan Eksekutif",
    text: "Buat ringkasan eksekutif singkat maksimal 3 paragraf untuk pimpinan, soroti capaian tertinggi dan terendah.",
  },
  {
    label: "Masalah & Solusi",
    text: "Identifikasi 3 indikator yang paling perlu perbaikan dari data ini, jelaskan risikonya, dan beri rencana aksi konkret 30 hari ke depan.",
  },
  {
    label: "Poin Presentasi",
    text: "Susun materi dalam bentuk poin-poin slide presentasi rapat (5 slide) yang padat, jelas, dan mudah dibacakan.",
  },
  {
    label: "Bandingkan Unit",
    text: "Bandingkan performa antar unit/kelompok secara objektif, urutkan dari yang terbaik hingga yang perlu pendampingan.",
  },
  {
    label: "Risiko & Kepatuhan",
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
          ? `${e.message} Pastikan backend FastAPI berjalan di http://127.0.0.1:8000.`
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

  const agents = [
    {
      name: "1. Sensing Agent",
      zone: health?.watcher_running ? "WATCHING" : "LOCAL",
      desc: "Validasi skema, tanggal, null, duplikat, outlier IQR & folder watcher",
      icon: Activity,
    },
    {
      name: "2. Analytics Agent",
      zone: "LOCAL",
      desc: "Agregasi statistik deterministik (Pandas)",
      icon: Calculator,
    },
    {
      name: "3. Privacy Gate",
      zone: "LOCAL",
      desc: health?.enable_presidio_ner ? "Regex ID + Presidio NER" : "Regex ID + Hashing HMAC",
      icon: ShieldCheck,
    },
    {
      name: "4. Reporting Agent",
      zone: health?.cloud_llm_provider === "mock" ? "MOCK" : "CLOUD",
      desc: `Sintesis narasi (${health?.cloud_llm_provider ?? "mock"}) + DOCX`,
      icon: Sparkles,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Monitoring Agen
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pantau arsitektur multi-agen hibrida dan jalankan pipeline pelaporan otomatis.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Muat Ulang
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {reportNotice && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 shadow-sm">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <div className="text-sm font-bold text-emerald-900">
                {reportNotice.reviewStatus === "APPROVED"
                  ? `Laporan Disetujui & DOCX Diperbarui — ${reportNotice.job.job_id}`
                  : `Catatan Revisi Tersimpan — ${reportNotice.job.job_id}`}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-emerald-800">
                <span>
                  Berkas: <strong>{reportNotice.job.source_file}</strong>
                </span>
                <span>
                  Waktu siklus:{" "}
                  <strong>
                    {reportNotice.job.cycle_time_minutes != null
                      ? `${(reportNotice.job.cycle_time_minutes * 60).toFixed(1)} dtk`
                      : "—"}
                  </strong>
                </span>
                {reportNotice.piiMasked != null && (
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {reportNotice.piiMasked} PII disamarkan di lokal
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/review/${reportNotice.job.job_id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Eye className="h-3.5 w-3.5" />
              Review HITL
            </Link>
            {reportNotice.job.report_path && (
              <a
                href={getDownloadUrl(reportNotice.job.job_id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh DOCX
              </a>
            )}
            <button
              onClick={() => setReportNotice(null)}
              title="Tutup laporan"
              className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Status 4 Agen */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {agents.map((a) => {
          const Icon = a.icon;
          const isCloud = a.zone === "CLOUD";
          return (
            <div
              key={a.name}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Icon className="h-5 w-5" />
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    isCloud
                      ? "bg-purple-100 text-purple-700"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {a.zone}
                </span>
              </div>
              <h2 className="mt-3 text-sm font-semibold text-slate-900">{a.name}</h2>
              <p className="mt-1 text-xs text-slate-500">{a.desc}</p>
            </div>
          );
        })}
      </section>

      {/* Pemicu Pipeline */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          Jalankan Pipeline Pelaporan Baru
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Unggah berkas data Anda (CSV, XLSX, atau PDF), lalu tentukan instruksi analisis untuk AI.
        </p>

        <div className="mt-4">
          <label className="block text-xs font-medium text-slate-700">
            Berkas Data (bisa lebih dari 1 berkas)
          </label>
          <label className="mt-1 flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700 transition hover:border-blue-400 hover:bg-blue-50/50">
            <span className="flex min-w-0 items-center gap-2">
              <Upload className="h-4 w-4 shrink-0 text-blue-600" />
              <span className="truncate font-medium">
                {selectedFiles.length > 0
                  ? `${selectedFiles.length} berkas dipilih — klik untuk tambah berkas lain`
                  : "Klik untuk upload 1 atau beberapa berkas CSV / XLSX / PDF"}
              </span>
            </span>
            <span className="shrink-0 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200">
              {selectedFiles.length > 0 ? "+ Tambah" : "Pilih File"}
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
            <div className="mt-2 flex flex-wrap gap-1.5">
              {selectedFiles.map((fname) => (
                <span
                  key={fname}
                  className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800"
                >
                  <FileText className="h-3 w-3" />
                  {fname}
                  <button
                    type="button"
                    onClick={() => removeSelectedFile(fname)}
                    className="ml-0.5 rounded-full p-0.5 hover:bg-blue-200"
                    title="Hapus berkas"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Dynamic Instruction Box */}
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700">
              Instruksi untuk AI (bebas &amp; dinamis)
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
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  + {preset.label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            rows={2}
            placeholder="Contoh: Fokus analisis kekurangan SDM & sarpras IT dari data ini, buat rekomendasi prioritas untuk rapat pimpinan dalam 5 poin..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />
          <p className="text-[11px] text-slate-500">
            Kosongkan jika ingin memakai format standar 3 bagian (Ringkasan Eksekutif, Analisis
            Tren, Rekomendasi Strategis).
          </p>
        </div>

        {/* Bottom Action Row */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-end">
          <div className="flex items-center gap-2">
            <label className="whitespace-nowrap text-xs font-medium text-slate-600">
              Jenis / Preset Laporan
            </label>
            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              <option value="CUSTOM">Dinamis (Ikuti Instruksi)</option>
              <option value="A_BULANAN">Skenario A — Bulanan</option>
              <option value="B_TRIWULAN">Skenario B — Triwulanan</option>
              <option value="C_TAHUNAN">Skenario C — Tahunan</option>
            </select>
          </div>

          <button
            onClick={handleRun}
            disabled={running || selectedFiles.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {running ? "Memproses..." : "Jalankan"}
          </button>
        </div>
      </section>

      {/* Riwayat Jobs */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Riwayat Pekerjaan Pelaporan</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Job ID</th>
                <th className="px-5 py-3">Skenario</th>
                <th className="px-5 py-3">Berkas Sumber</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Waktu Siklus</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {jobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    Belum ada laporan diproses. Klik <strong>Jalankan</strong> untuk memulai demo.
                  </td>
                </tr>
              ) : (
                jobs.map((job) => (
                  <tr key={job.job_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs font-medium text-slate-800">
                      {job.job_id}
                    </td>
                    <td className="px-5 py-3 text-slate-700">{job.scenario_type}</td>
                    <td className="px-5 py-3 text-slate-700">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-slate-400" />
                        {job.source_file}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          STATUS_BADGE[job.status] || "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {job.cycle_time_minutes != null
                        ? `${(job.cycle_time_minutes * 60).toFixed(1)} dtk`
                        : "—"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={`/review/${job.job_id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Review
                        </Link>
                        {job.report_path && (
                          <a
                            href={getDownloadUrl(job.job_id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                          >
                            <Download className="h-3.5 w-3.5" />
                            DOCX
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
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
