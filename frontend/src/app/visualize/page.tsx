"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, Play, RotateCcw } from "lucide-react";
import AgentScene3D, {
  CameraPreset,
  PacketCommand,
  WorkerRuntimeState,
  WORKERS_CONFIG,
} from "@/components/AgentScene3D";
import { fetchAllAuditLogs, fetchJobs, runJob } from "@/lib/api";

const SCENARIO_META = {
  A: {
    code: "A_BULANAN",
    file: "sample_skenario_a.csv",
    label: "Skenario A: Laporan Bulanan (12 KPI)",
    time: "19 mnt",
    eff: "89,7%",
    acc: "100,0%",
    files: "sample_skenario_a.csv",
    piiCount: 18,
  },
  B: {
    code: "B_TRIWULAN",
    file: "sample_skenario_b_triwulan.csv",
    label: "Skenario B: Evaluasi Triwulan (28 KPI)",
    time: "32 mnt",
    eff: "90,6%",
    acc: "100,0%",
    files: "sample_skenario_b_triwulan.csv",
    piiCount: 52,
  },
  C: {
    code: "C_TAHUNAN",
    file: "sample_skenario_c_tahunan.csv",
    label: "Skenario C: Laporan Tahunan (55 KPI)",
    time: "54 mnt",
    eff: "91,3%",
    acc: "99,8%",
    files: "sample_skenario_c_tahunan.csv",
    piiCount: 33,
  },
} as const;

type ScenarioKey = keyof typeof SCENARIO_META;

interface LogEntry {
  id: number;
  time: string;
  msg: string;
  tone: "info" | "local" | "warn" | "cloud" | "rev";
}

function makeInitialStates(): Record<number, WorkerRuntimeState> {
  return {
    0: { isActive: false, statusText: WORKERS_CONFIG[0].standbyText },
    1: { isActive: false, statusText: WORKERS_CONFIG[1].standbyText },
    2: { isActive: false, statusText: WORKERS_CONFIG[2].standbyText },
    3: { isActive: false, statusText: WORKERS_CONFIG[3].standbyText },
  };
}

export default function VisualizePage() {
  const [scenario, setScenario] = useState<ScenarioKey>("A");
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("overview");
  const [selectedWorkerId, setSelectedWorkerId] = useState<number>(0);
  const [workerStates, setWorkerStates] = useState<Record<number, WorkerRuntimeState>>(
    makeInitialStates
  );
  const [packetCmd, setPacketCmd] = useState<PacketCommand | null>(null);
  const [sysStatus, setSysStatus] = useState<string>("SIAGA");
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [panelOpen, setPanelOpen] = useState<boolean>(true);
  const [lastJobId, setLastJobId] = useState<string | null>(null);
  const [livePiiMasked, setLivePiiMasked] = useState<number | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 1,
      time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      msg: "Kantor 3D HybridDesk AI aktif. Tekan Jalankan Simulasi untuk melihat 4 pekerja AI berkolaborasi lintas zona.",
      tone: "info",
    },
  ]);

  const nonceRef = useRef(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  function clearTimers() {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }

  function pushLog(msg: string, tone: LogEntry["tone"] = "info") {
    const time = new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    setLogs((prev) => [{ id: Date.now() + Math.random(), time, msg, tone }, ...prev].slice(0, 40));
  }

  function setWorker(id: number, isActive: boolean, statusText: string) {
    setWorkerStates((prev) => ({ ...prev, [id]: { isActive, statusText } }));
  }

  function sendPacket(
    fromId: number,
    toId: number,
    colorHex: number,
    duration: number,
    crossesGate = false
  ) {
    nonceRef.current += 1;
    setPacketCmd({ nonce: nonceRef.current, fromId, toId, colorHex, duration, crossesGate });
  }

  useEffect(() => {
    fetchJobs()
      .then((jobs) => {
        if (jobs[0]) setLastJobId(jobs[0].job_id);
      })
      .catch(() => {});
    fetchAllAuditLogs()
      .then((audits) => {
        const pg = audits.find((a) => a.agent_name === "PrivacyGate");
        if (pg) setLivePiiMasked(pg.pii_detected_count);
      })
      .catch(() => {});
    return clearTimers;
  }, []);

  function handleSelectWorker(id: number) {
    setSelectedWorkerId(id);
    setCameraPreset(`bilik${id}` as CameraPreset);
  }

  async function startSimulation(runRealPipeline: boolean) {
    if (isSimulating) return;
    clearTimers();
    setIsSimulating(true);
    setSysStatus("MEMPROSES");

    const sc = SCENARIO_META[scenario];
    pushLog(`Memulai ${runRealPipeline ? "pipeline nyata" : "simulasi"}: ${sc.label}`, "info");

    // Step 1: Bilik 1 (Sensing)
    setWorker(0, true, `Memindai ${sc.files}...`);
    pushLog(`Bilik 1 (Sensing): Memvalidasi skema & memindai PII pada ${sc.files}.`, "local");

    if (runRealPipeline) {
      runJob(sc.file, sc.code)
        .then((job) => {
          setLastJobId(job.job_id);
          pushLog(`Backend selesai membuat job ${job.job_id} (Status: ${job.status}).`, "cloud");
          return fetchAllAuditLogs();
        })
        .then((audits) => {
          const pg = audits.find((a) => a.agent_name === "PrivacyGate");
          if (pg) setLivePiiMasked(pg.pii_detected_count);
        })
        .catch((err) => {
          pushLog(
            `Backend tidak terjangkau (${err instanceof Error ? err.message : "error"}); melanjutkan animasi demo.`,
            "warn"
          );
        });
    }

    timersRef.current.push(
      setTimeout(() => {
        sendPacket(0, 1, 0xf97316, 1250);
      }, 1000)
    );
    timersRef.current.push(
      setTimeout(() => {
        setWorker(0, false, "Pemindaian selesai");
        setWorker(1, true, "Merutekan ke Sandbox Lokal...");
        pushLog("Bilik 2 (Orkestrator): Menahan data sensitif di Zona Lokal & merutekan ke Bilik 3.", "warn");
      }, 2250)
    );
    timersRef.current.push(
      setTimeout(() => {
        sendPacket(1, 2, 0xef4444, 1200);
      }, 3300)
    );
    timersRef.current.push(
      setTimeout(() => {
        setWorker(1, false, "Menjaga Privacy Gate");
        setWorker(2, true, `Masking ${livePiiMasked ?? sc.piiCount} PII & Python...`);
        pushLog(
          `Bilik 3 (Analitik): Komputasi Pandas deterministik (Akurasi ${sc.acc}) & masking PII selesai.`,
          "local"
        );
      }, 4500)
    );
    timersRef.current.push(
      setTimeout(() => {
        setWorker(2, false, "Agregat anonim terkirim");
        pushLog("Privacy Gate: Inspeksi lolos (0 PII). Paket berubah hijau menuju Bilik 4 Cloud.", "cloud");
        sendPacket(2, 3, 0xf97316, 1650, true);
      }, 5900)
    );
    timersRef.current.push(
      setTimeout(() => {
        setWorker(3, true, "Menyusun Ringkasan Eksekutif...");
        pushLog("Bilik 4 (Gemini Cloud): Menyintesis narasi eksekutif dari agregat anonim.", "cloud");
      }, 7550)
    );
    timersRef.current.push(
      setTimeout(() => {
        setWorker(3, false, "Siap verifikasi HITL");
        setSysStatus("SIAP HITL");
        setIsSimulating(false);
        pushLog("Selesai! Draf laporan siap diverifikasi di halaman Review HITL.", "local");
      }, 9200)
    );
  }

  function resetSimulation() {
    clearTimers();
    setIsSimulating(false);
    setSysStatus("SIAGA");
    setWorkerStates(makeInitialStates());
    setPacketCmd(null);
    pushLog("Simulasi kantor 3D direset ke posisi siaga.", "info");
  }

  const sc = SCENARIO_META[scenario];
  const selectedCfg = WORKERS_CONFIG[selectedWorkerId];
  const selectedState = workerStates[selectedWorkerId];

  const toneCls: Record<LogEntry["tone"], string> = {
    info: "bg-white/80 border-slate-200/80 text-slate-700",
    local: "bg-emerald-50/90 border-emerald-200 text-emerald-900",
    warn: "bg-amber-50/90 border-amber-200 text-amber-900",
    cloud: "bg-indigo-50/90 border-indigo-200 text-indigo-900",
    rev: "bg-rose-50/90 border-rose-200 text-rose-900",
  };

  return (
    <div className="space-y-4">
      {/* Control Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
              sysStatus === "MEMPROSES"
                ? "border-emerald-200 bg-emerald-100 text-emerald-700"
                : sysStatus === "SIAP HITL"
                ? "border-indigo-200 bg-indigo-100 text-indigo-700"
                : "border-slate-200 bg-slate-100 text-slate-600"
            }`}
          >
            {sysStatus}
          </span>

          <select
            value={scenario}
            onChange={(e) => setScenario(e.target.value as ScenarioKey)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {(Object.keys(SCENARIO_META) as ScenarioKey[]).map((k) => (
              <option key={k} value={k}>
                {SCENARIO_META[k].label}
              </option>
            ))}
          </select>

          <button
            onClick={() => startSimulation(true)}
            disabled={isSimulating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {isSimulating ? "Memproses..." : "Jalankan Simulasi"}
          </button>

          <button
            onClick={resetSimulation}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>

        {/* Camera Focus Presets */}
        <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-200/80 bg-slate-100 p-1">
          {(
            [
              ["overview", "Overview Kantor"],
              ["bilik0", "Bilik 1"],
              ["bilik1", "Bilik 2"],
              ["bilik2", "Bilik 3"],
              ["bilik3", "Bilik 4"],
            ] as [CameraPreset, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setCameraPreset(id);
                if (id !== "overview") setSelectedWorkerId(parseInt(id.replace("bilik", ""), 10));
              }}
              className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                cameraPreset === id
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3D Stage + Collapsible Side Panel */}
      <div className="relative h-[calc(100vh-230px)] min-h-[540px] w-full">
        <AgentScene3D
          workerStates={workerStates}
          selectedWorkerId={selectedWorkerId}
          cameraPreset={cameraPreset}
          packetCommand={packetCmd}
          onSelectWorker={handleSelectWorker}
        />

        {/* Floating Toggle + Right Sidebar */}
        <div className="pointer-events-none absolute bottom-3 right-3 top-3 flex items-start gap-2">
          <button
            onClick={() => setPanelOpen((v) => !v)}
            title="Minimize / Tampilkan Panel"
            className="pointer-events-auto mt-1 rounded-xl border border-white/80 bg-white/90 p-2 text-slate-700 shadow-md backdrop-blur hover:bg-white"
          >
            <ChevronRight className={`h-4 w-4 transition ${panelOpen ? "" : "rotate-180"}`} />
          </button>

          {panelOpen && (
            <aside className="pointer-events-auto flex h-full w-[335px] max-w-[calc(100vw-4rem)] flex-col gap-3 overflow-hidden rounded-2xl border border-white/80 bg-white/88 p-4 shadow-xl backdrop-blur">
              {/* Metrics */}
              <div className="grid shrink-0 grid-cols-2 gap-2">
                <div className="rounded-xl border border-slate-200/80 bg-white/80 p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-slate-400">
                    Waktu Siklus
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1.5">
                    <span className="text-sm font-extrabold text-slate-900">{sc.time}</span>
                    <span className="text-[10px] font-bold text-emerald-600">{sc.eff}</span>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white/80 p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-slate-400">
                    Akurasi Numerik
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1.5">
                    <span className="text-sm font-extrabold text-slate-900">{sc.acc}</span>
                    <span className="text-[10px] font-medium text-slate-500">Python</span>
                  </div>
                </div>
                <div className="col-span-2 flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/90 px-3 py-2">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-emerald-700">
                      Kepatuhan Privasi (Privacy Gate)
                    </div>
                    <div className="text-[11px] font-medium text-emerald-800">
                      {livePiiMasked != null
                        ? `${livePiiMasked} PII disamarkan di Zona Lokal`
                        : "Data sensitif & PII 100% ditahan lokal"}
                    </div>
                  </div>
                  <span className="rounded-lg border border-emerald-200 bg-white px-2 py-1 text-xs font-extrabold text-emerald-700">
                    100%
                  </span>
                </div>
              </div>

              {/* Selected Worker Card */}
              <div className="shrink-0 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                      selectedCfg.zoneColor === "indigo"
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {selectedCfg.zone}
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      selectedState?.isActive ? "text-emerald-600" : "text-slate-500"
                    }`}
                  >
                    {selectedState?.isActive ? "Aktif Bekerja" : "Standby"}
                  </span>
                </div>
                <h2 className="mt-1.5 text-xs font-extrabold text-slate-900">
                  {selectedCfg.name}
                </h2>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                  {selectedCfg.roleDesc}
                </p>
                <div className="mt-2 flex items-center justify-between border-t border-slate-200/70 pt-2 text-[10px]">
                  <span className="font-medium text-slate-500">Aktivitas Live:</span>
                  <span className="max-w-[180px] truncate font-bold text-indigo-700">
                    {selectedState?.statusText}
                  </span>
                </div>
              </div>

              {/* Link to real HITL Review */}
              {lastJobId && (
                <Link
                  href={`/review/${lastJobId}`}
                  className="shrink-0 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-center text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                >
                  Buka Review HITL ({lastJobId}) →
                </Link>
              )}

              {/* Live Audit Trail */}
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="mb-1.5 flex items-center justify-between">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Live Audit Trail &amp; Masking
                  </h3>
                  <span className="text-[10px] font-semibold text-slate-400">
                    {logs.length} entri
                  </span>
                </div>
                <div className="flex-1 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
                  {logs.map((l) => (
                    <div key={l.id} className={`rounded-lg border p-2 leading-snug ${toneCls[l.tone]}`}>
                      <span className="mr-1 font-mono text-[9px] opacity-60">[{l.time}]</span>
                      {l.msg}
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
