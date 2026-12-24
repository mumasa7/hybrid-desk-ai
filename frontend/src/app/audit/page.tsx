"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, ShieldCheck } from "lucide-react";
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
      setError(e instanceof Error ? e.message : "Gagal memuat audit log.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Audit Log &amp; Bukti Privasi</h1>
          <p className="mt-1 text-sm text-slate-600">
            Riwayat setiap transaksi antar-agen, mesin lokal yang digunakan, jumlah PII yang
            disamarkan, dan <em>egress payload</em>.
          </p>
        </div>

        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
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

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">Job ID</th>
                <th className="px-4 py-3">Agen</th>
                <th className="px-4 py-3">Zona</th>
                <th className="px-4 py-3">Engine Lokal</th>
                <th className="px-4 py-3">PII Masked</th>
                <th className="px-4 py-3">Latensi</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Preview Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    Belum ada jejak audit. Jalankan pipeline terlebih dahulu di Dashboard.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.log_id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                      {new Date(log.timestamp).toLocaleString("id-ID")}
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <Link
                        href={`/review/${log.job_id}`}
                        className="text-blue-600 hover:underline"
                      >
                        {log.job_id}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">{log.agent_name}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          log.zone === "CLOUD"
                            ? "bg-purple-100 text-purple-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {log.zone}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">{log.local_engine}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {log.pii_detected_count}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{log.latency_ms} ms</td>
                    <td className="px-4 py-3 font-semibold text-slate-700">{log.status}</td>
                    <td className="max-w-xs truncate px-4 py-3 font-mono text-[11px] text-slate-500">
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
