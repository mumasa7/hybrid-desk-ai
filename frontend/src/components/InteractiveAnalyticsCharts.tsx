"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface GroupSummary {
  group_by?: string;
  indicator?: string;
  sum_values?: Record<string, number>;
  mean_values?: Record<string, number>;
}

interface PeriodTrend {
  period_column?: string;
  indicator?: string;
  values?: Record<string, number>;
  change_pct?: number;
}

interface AnalyticsSummary {
  numeric_indicators?: Record<
    string,
    { count: number; sum: number; mean: number; min: number; max: number }
  >;
  group_summary?: GroupSummary;
  category_distributions?: Record<string, Record<string, number>>;
  period_trend?: PeriodTrend;
}

function formatCompact(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)} M`;
  if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(1)} jt`;
  if (abs >= 1_000) return val.toLocaleString("id-ID", { maximumFractionDigits: 0 });
  return val.toLocaleString("id-ID", { maximumFractionDigits: 2 });
}

const CAT_COLORS = ["#2563EB", "#3B82F6", "#60A5FA", "#64748B", "#94A3B8", "#CBD5E1"];

export default function InteractiveAnalyticsCharts({
  summary,
}: {
  summary: AnalyticsSummary | null;
}) {
  if (!summary) return null;

  // 1. Data per unit (group_summary) atau rata-rata indikator
  const gs = summary.group_summary;
  const gsMap = gs?.sum_values || gs?.mean_values;
  const unitData = gsMap
    ? Object.entries(gsMap)
        .slice(0, 8)
        .map(([name, value]) => ({
          name: name.length > 18 ? `${name.slice(0, 17)}…` : name,
          fullName: name,
          value,
        }))
    : [];

  const indicatorData =
    unitData.length === 0 && summary.numeric_indicators
      ? Object.entries(summary.numeric_indicators)
          .slice(0, 6)
          .map(([name, st]) => ({
            name: name.length > 16 ? `${name.slice(0, 15)}…` : name,
            fullName: name,
            value: st.mean,
          }))
      : [];

  const primaryData = unitData.length > 0 ? unitData : indicatorData;
  const primaryTitle =
    unitData.length > 0
      ? `${gs?.indicator ?? "Metrik"} per ${gs?.group_by ?? "Unit"}`
      : "Rata-Rata Indikator Utama";

  // 2. Distribusi kategori status (prioritaskan status/kondisi/hasil)
  let statusKey: string | null = null;
  if (summary.category_distributions) {
    const keys = Object.keys(summary.category_distributions);
    statusKey =
      keys.find((k) => /(status|kondisi|hasil|capaian|prioritas)/i.test(k)) ??
      keys.find((k) => k !== gs?.group_by) ??
      null;
  }
  const catData =
    statusKey && summary.category_distributions
      ? Object.entries(summary.category_distributions[statusKey]).map(([name, value]) => ({
          name,
          value,
        }))
      : [];

  // 3. Trend antar-periode
  const trendData = summary.period_trend?.values
    ? Object.entries(summary.period_trend.values).map(([period, value]) => ({
        period,
        value,
      }))
    : [];

  if (primaryData.length === 0 && catData.length === 0 && trendData.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {primaryData.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-800">{primaryTitle}</h3>
            <span className="text-[10px] font-medium text-slate-400">Interaktif • Hover nilai</span>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={primaryData}
                layout="vertical"
                margin={{ top: 2, right: 18, left: 4, bottom: 2 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={formatCompact}
                  tick={{ fontSize: 10, fill: "#64748B" }}
                  axisLine={{ stroke: "#E2E8F0" }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={118}
                  tick={{ fontSize: 10.5, fill: "#334155" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => [formatCompact(Number(v ?? 0)), gs?.indicator ?? "Nilai"]}
                  labelFormatter={(_, payload) =>
                    String(payload?.[0]?.payload?.fullName ?? "")
                  }
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                    boxShadow: "0 4px 12px rgba(15,23,42,0.08)",
                  }}
                />
                <Bar dataKey="value" fill="#2563EB" radius={[0, 5, 5, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {catData.length > 0 && statusKey && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-800">Distribusi {statusKey}</h3>
            <span className="text-[10px] font-medium text-slate-400">
              {catData.reduce((s, d) => s + d.value, 0)} entri
            </span>
          </div>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={catData}
                layout="vertical"
                margin={{ top: 2, right: 18, left: 4, bottom: 2 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: "#64748B" }}
                  axisLine={{ stroke: "#E2E8F0" }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={118}
                  tick={{ fontSize: 10.5, fill: "#334155" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => [`${v} entri`, "Jumlah"]}
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                    boxShadow: "0 4px 12px rgba(15,23,42,0.08)",
                  }}
                />
                <Bar dataKey="value" radius={[0, 5, 5, 0]} maxBarSize={22}>
                  {catData.map((_, idx) => (
                    <Cell key={idx} fill={CAT_COLORS[idx % CAT_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {trendData.length >= 2 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-800">
              Tren {summary.period_trend?.indicator} per {summary.period_trend?.period_column}
            </h3>
            {summary.period_trend?.change_pct != null && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  summary.period_trend.change_pct >= 0
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-red-50 text-red-700"
                }`}
              >
                {summary.period_trend.change_pct >= 0 ? "+" : ""}
                {summary.period_trend.change_pct}%
              </span>
            )}
          </div>
          <div className="h-[170px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData} margin={{ top: 4, right: 12, left: 4, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 10.5, fill: "#334155" }} />
                <YAxis tickFormatter={formatCompact} tick={{ fontSize: 10, fill: "#64748B" }} />
                <Tooltip formatter={(v) => [formatCompact(Number(v ?? 0)), "Rata-Rata"]} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar
                  name={summary.period_trend?.indicator ?? "Nilai"}
                  dataKey="value"
                  fill="#0F172A"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
