"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { AuditLog, fetchAllAuditLogs } from "@/lib/api";

export default function AuditPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setLogs(await fetchAllAuditLogs());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat log audit.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Log Audit</h1>
          <p className="mt-1 text-sm text-slate-500">
            Catatan setiap tahap pemrosesan, penyaringan data sensitif, dan durasi eksekusi.
          </p>
        </div>

        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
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

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Waktu</th>
                <th className="px-4 py-2.5">ID</th>
                <th className="px-4 py-2.5">Tahap</th>
                <th className="px-4 py-2.5">Lokasi</th>
                <th className="px-4 py-2.5">Metode</th>
                <th className="px-4 py-2.5">Disamarkan</th>
                <th className="px-4 py-2.5">Durasi</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Ringkasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-400">
                    Belum ada catatan audit.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.log_id} className="hover:bg-slate-50/70">
                    <td className="tabular-nums whitespace-nowrap px-4 py-2.5 text-slate-500">
                      {new Date(log.timestamp).toLocaleString("id-ID")}
                    </td>
                    <td className="px-4 py-2.5 font-mono">
                      <Link
                        href={`/review/${log.job_id}`}
                        className="text-slate-800 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-700"
                      >
                        {log.job_id}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800">{log.agent_name}</td>
                    <td className="px-4 py-2.5">
                      <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        {log.zone === "CLOUD" ? "Eksternal" : "Lokal"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                      {log.local_engine}
                    </td>
                    <td className="tabular-nums px-4 py-2.5 font-medium text-slate-700">
                      {log.pii_detected_count}
                    </td>
                    <td className="tabular-nums px-4 py-2.5 text-slate-600">
                      {log.latency_ms} ms
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-700">{log.status}</td>
                    <td className="max-w-xs truncate px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {log.payload_preview || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
