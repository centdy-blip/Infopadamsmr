import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  BarChart3,
  CalendarRange,
  Download,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  addDaysToIsoDate,
  formatShortDateId,
  getWitaTodayIso,
} from "../utils/dateFormatter.js";
import { exportOutagesToCsv } from "../utils/outageExport.js";

const BASELINE_SAMARINDA_ULPS = [
  {
    key: "ULP Samarinda Ilir",
    shortLabel: "Samarinda Ilir",
    searchKeyword: "Samarinda Ilir",
  },
  {
    key: "ULP Samarinda Kota",
    shortLabel: "Samarinda Kota",
    searchKeyword: "Samarinda Kota",
  },
  {
    key: "ULP Samarinda Ulu",
    shortLabel: "Samarinda Ulu",
    searchKeyword: "Samarinda Ulu",
  },
  {
    key: "ULP Samarinda Seberang",
    shortLabel: "Samarinda Seberang",
    searchKeyword: "Samarinda Seberang",
  },
];

function extractUlpInfo(outage) {
  const rawUnit = String(outage?.unit || "").trim();
  const ulpMatch = rawUnit.match(
    /(?:PLN\s+)?ULP\s+([A-Za-z0-9\s]+?)(?=\s*[·,|/(-]|$)/i
  );

  if (ulpMatch?.[1]) {
    const cleanName = ulpMatch[1].trim().replace(/\s+/g, " ");
    const fullKey = `ULP ${cleanName}`;
    return {
      key: fullKey,
      shortLabel: cleanName,
      searchKeyword: cleanName,
    };
  }

  if (rawUnit) {
    const compact = rawUnit.split("·")[0].trim().slice(0, 28);
    return {
      key: compact,
      shortLabel: compact,
      searchKeyword: compact,
    };
  }

  return {
    key: "Unit Lainnya",
    shortLabel: "Lainnya",
    searchKeyword: "",
  };
}

function UlpTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="min-w-[200px] rounded-xl border border-slate-200/90 bg-white/95 p-3 text-xs text-slate-900 shadow-lg backdrop-blur-md">
      <p className="font-semibold text-slate-900">
        {row.key || row.fullDateLabel}
      </p>
      {row.windowNote && (
        <p className="mt-0.5 text-[11px] text-slate-500">{row.windowNote}</p>
      )}
      <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-xs bg-amber-600" />
            Terjadwal
          </span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {row.scheduled ?? 0}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-xs bg-emerald-600" />
            Selesai
          </span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {row.completed ?? 0}
          </span>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5 font-semibold text-slate-900">
        <span>Total kejadian</span>
        <span className="font-mono tabular-nums">
          {row.total ?? 0} ({row.affectedAreas ?? 0} lokasi)
        </span>
      </div>
    </div>
  );
}

export default function UlpOutageFrequencyChart({
  outages,
  activeSearchQuery = "",
  onSelectUlpFilter,
}) {
  const [chartMode, setChartMode] = useState("ulp");

  const analytics = useMemo(() => {
    const todayWita = getWitaTodayIso();
    const upcomingLimit = addDaysToIsoDate(todayWita, 7);

    let windowEnd = todayWita;
    for (const item of outages) {
      const d = item?.date;
      if (
        /^\d{4}-\d{2}-\d{2}$/.test(d || "") &&
        d > windowEnd &&
        d <= upcomingLimit
      ) {
        windowEnd = d;
      }
    }

    const windowStart = addDaysToIsoDate(windowEnd, -29);
    const includesUpcoming = windowEnd > todayWita;

    const windowOutages = outages.filter((item) => {
      const d = item?.date;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d || "")) return false;
      return d >= windowStart && d <= windowEnd;
    });

    // Agregasi per ULP dengan baseline 4 ULP di Samarinda
    const ulpMap = new Map();
    for (const base of BASELINE_SAMARINDA_ULPS) {
      ulpMap.set(base.key, {
        key: base.key,
        shortLabel: base.shortLabel,
        searchKeyword: base.searchKeyword,
        filterStatus: null,
        scheduled: 0,
        citizen_report: 0,
        completed: 0,
        total: 0,
        affectedAreas: 0,
      });
    }

    for (const item of windowOutages) {
      const ulpInfo = extractUlpInfo(item);
      if (!ulpMap.has(ulpInfo.key)) {
        ulpMap.set(ulpInfo.key, {
          key: ulpInfo.key,
          shortLabel: ulpInfo.shortLabel,
          searchKeyword: ulpInfo.searchKeyword,
          filterStatus: ulpInfo.filterStatus || null,
          scheduled: 0,
          citizen_report: 0,
          completed: 0,
          total: 0,
          affectedAreas: 0,
        });
      }

      const bucket = ulpMap.get(ulpInfo.key);
      if (item.status === "completed") {
        bucket.completed += 1;
      } else {
        bucket.scheduled += 1;
      }
      bucket.total += 1;
      bucket.affectedAreas += Array.isArray(item.areas) ? item.areas.length : 0;
    }

    const ulpSeries = Array.from(ulpMap.values());

    // Agregasi tren harian 30 hari (WITA)
    const dailyMap = new Map();
    for (let offset = 0; offset < 30; offset += 1) {
      const isoDate = addDaysToIsoDate(windowStart, offset);
      dailyMap.set(isoDate, {
        date: isoDate,
        shortLabel: formatShortDateId(isoDate),
        fullDateLabel: `${formatShortDateId(isoDate)} ${isoDate.slice(0, 4)}`,
        scheduled: 0,
        citizen_report: 0,
        completed: 0,
        total: 0,
        affectedAreas: 0,
      });
    }

    for (const item of windowOutages) {
      const dayBucket = dailyMap.get(item.date);
      if (!dayBucket) continue;
      if (item.status === "completed") {
        dayBucket.completed += 1;
      } else {
        dayBucket.scheduled += 1;
      }
      dayBucket.total += 1;
      dayBucket.affectedAreas += Array.isArray(item.areas)
        ? item.areas.length
        : 0;
    }

    const dailySeries = Array.from(dailyMap.values());

    const totalEvents = windowOutages.length;
    const totalAffectedAreas = windowOutages.reduce(
      (sum, item) => sum + (Array.isArray(item.areas) ? item.areas.length : 0),
      0
    );

    const topUlp = [...ulpSeries]
      .filter((entry) => entry.total > 0)
      .sort((a, b) => b.total - a.total)[0];

    const activeDaysCount = dailySeries.filter((day) => day.total > 0).length;

    return {
      windowStart,
      windowEnd,
      includesUpcoming,
      rangeLabel: `${formatShortDateId(windowStart)} – ${formatShortDateId(windowEnd)} ${windowEnd.slice(0, 4)}`,
      ulpSeries,
      dailySeries,
      totalEvents,
      totalAffectedAreas,
      topUlp,
      activeDaysCount,
    };
  }, [outages]);

  const normalizedSearch = activeSearchQuery.trim().toLowerCase();
  const hasActiveUlpFilter = analytics.ulpSeries.some(
    (entry) =>
      entry.searchKeyword &&
      entry.searchKeyword.toLowerCase() === normalizedSearch
  );

  function handleBarClick(entry) {
    if (!entry || !onSelectUlpFilter) return;
    if (entry.filterStatus) {
      onSelectUlpFilter({ status: entry.filterStatus, keyword: "" });
      return;
    }
    if (entry.searchKeyword) {
      const isAlreadySelected =
        entry.searchKeyword.toLowerCase() === normalizedSearch;
      onSelectUlpFilter({
        status: "all",
        keyword: isAlreadySelected ? "" : entry.searchKeyword,
      });
    }
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Frekuensi pemadaman per ULP di Samarinda dalam 30 hari terakhir"
      className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#007A91] to-[#00A4BF] text-white shadow-sm shadow-cyan-600/20">
            <BarChart3 className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Frekuensi Pemadaman per ULP (30 Hari Terakhir)
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <CalendarRange className="h-3.5 w-3.5 text-cyan-700/70" aria-hidden="true" />
                {analytics.rangeLabel} · WITA
              </span>
              {analytics.includesUpcoming && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Mencakup jadwal terumumkan terdekat</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          {hasActiveUlpFilter && onSelectUlpFilter && (
            <button
              type="button"
              onClick={() => onSelectUlpFilter({ status: "all", keyword: "" })}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50/80 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-cyan-900 transition-colors hover:bg-cyan-100"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset filter ULP</span>
            </button>
          )}

          <button
            type="button"
            disabled={!Array.isArray(outages) || outages.length === 0}
            onClick={() => exportOutagesToCsv(outages)}
            title="Unduh rekap seluruh jadwal pemadaman dalam format CSV (Excel)"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-cyan-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-cyan-900 transition-colors hover:bg-cyan-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ekspor CSV</span>
          </button>

          <div
            role="tablist"
            aria-label="Mode tampilan grafik frekuensi"
            className="flex items-center gap-1 rounded-xl bg-cyan-950/[0.06] p-1 backdrop-blur-sm"
          >
            <button
              type="button"
              role="tab"
              aria-selected={chartMode === "ulp"}
              onClick={() => setChartMode("ulp")}
              className={`relative inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                chartMode === "ulp"
                  ? "font-semibold text-cyan-950"
                  : "text-slate-600 hover:text-cyan-900"
              }`}
            >
              {chartMode === "ulp" && (
                <motion.span
                  layoutId="ulpChartViewIndicator"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-white shadow-xs ring-1 ring-cyan-900/10"
                />
              )}
              <BarChart3 className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
              <span className="relative z-10">Per ULP</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={chartMode === "trend"}
              onClick={() => setChartMode("trend")}
              className={`relative inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                chartMode === "trend"
                  ? "font-semibold text-cyan-950"
                  : "text-slate-600 hover:text-cyan-900"
              }`}
            >
              {chartMode === "trend" && (
                <motion.span
                  layoutId="ulpChartViewIndicator"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-white shadow-xs ring-1 ring-cyan-900/10"
                />
              )}
              <TrendingUp
                className="relative z-10 h-3.5 w-3.5"
                aria-hidden="true"
              />
              <span className="relative z-10">Tren 30 Hari</span>
            </button>
          </div>
        </div>
      </div>

      {/* Ringkasan metrik ringkas tanpa nested card */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-y border-slate-200/70 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-slate-600">
          <div>
            <span>Total kejadian (30 hari): </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {analytics.totalEvents} pengumuman
            </span>
          </div>
          <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
            |
          </span>
          <div>
            <span>Unit terbanyak: </span>
            <span className="font-semibold text-slate-900">
              {analytics.topUlp
                ? `${analytics.topUlp.key} (${analytics.topUlp.total})`
                : "Belum ada catatan"}
            </span>
          </div>
          <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
            |
          </span>
          <div>
            <span>Cakupan wilayah: </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {analytics.totalAffectedAreas} lokasi · {analytics.activeDaysCount}{" "}
              hari aktif
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-xs bg-amber-600"
              aria-hidden="true"
            />
            <span>Terjadwal</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-xs bg-emerald-600"
              aria-hidden="true"
            />
            <span>Selesai</span>
          </span>
        </div>
      </div>

      {analytics.totalEvents === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center">
          <p className="text-sm font-semibold text-slate-800">
            Belum ada catatan pemadaman dalam rentang 30 hari terakhir
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            Data frekuensi pemadaman per ULP di Samarinda akan otomatis tampil
            di sini saat jadwal tersedia.
          </p>
        </div>
      ) : (
        <div className="mt-4">
          <div className="h-[220px] w-full min-w-0 sm:h-[245px]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
              {chartMode === "ulp" ? (
                <BarChart
                  data={analytics.ulpSeries}
                  margin={{ top: 8, right: 8, left: -18, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#cbd5e1"
                    strokeOpacity={0.55}
                  />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fill: "#475569", fontSize: 11 }}
                    tickFormatter={(val) =>
                      String(val).replace(/^Samarinda\s+/i, "Smd. ")
                    }
                    tickLine={false}
                    axisLine={{ stroke: "#cbd5e1" }}
                    interval={0}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#64748b", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(148, 163, 184, 0.14)" }}
                    content={<UlpTooltip />}
                  />
                  <Bar
                    dataKey="scheduled"
                    name="Terjadwal"
                    stackId="outageStatus"
                    fill="#d97706"
                    maxBarSize={48}
                    className="cursor-pointer"
                    onClick={(barData) => handleBarClick(barData?.payload)}
                  />
                  <Bar
                    dataKey="completed"
                    name="Selesai"
                    stackId="outageStatus"
                    fill="#16a34a"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                    className="cursor-pointer"
                    onClick={(barData) => handleBarClick(barData?.payload)}
                  />
                </BarChart>
              ) : (
                <AreaChart
                  data={analytics.dailySeries}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <defs>
                    <linearGradient
                      id="gradScheduled"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#d97706"
                        stopOpacity={0.35}
                      />
                      <stop
                        offset="95%"
                        stopColor="#d97706"
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                    <linearGradient
                      id="gradCompleted"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#16a34a"
                        stopOpacity={0.3}
                      />
                      <stop
                        offset="95%"
                        stopColor="#16a34a"
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#cbd5e1"
                    strokeOpacity={0.55}
                  />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fill: "#475569", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "#cbd5e1" }}
                    minTickGap={24}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#64748b", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip content={<UlpTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="scheduled"
                    name="Terjadwal"
                    stackId="trend"
                    stroke="#d97706"
                    strokeWidth={2}
                    fill="url(#gradScheduled)"
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="Selesai"
                    stackId="trend"
                    stroke="#16a34a"
                    strokeWidth={2}
                    fill="url(#gradCompleted)"
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>

          <p className="mt-2 text-xs text-slate-500">
            {chartMode === "ulp"
              ? "Klik batang ULP untuk menyaring daftar pengumuman dan pin peta di bawah. Unit dengan nilai 0 belum memiliki catatan pada database dalam 30 hari terakhir."
              : "Menampilkan jumlah pengumuman & laporan per hari selama 30 hari pada zona waktu WITA."}
          </p>
        </div>
      )}
    </motion.section>
  );
}
