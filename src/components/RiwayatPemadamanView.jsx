import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowUpRight,
  BarChart3,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  History,
  MapPin,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { STATUS_CONFIG } from "../data/outages.js";
import {
  addDaysToIsoDate,
  formatCountdownMinutes,
  formatDotTime,
  formatIndonesianDate,
  formatShortDateId,
  getDurationLabel,
  getRestorationVariance,
  getTimeHours,
  getWitaClockInfo,
  getWitaHourSlot,
} from "../utils/dateFormatter.js";
import {
  DISTRICT_LIST,
  getOutageDistrictBreakdown,
  outageMatchesDistrict,
  SAMARINDA_DISTRICTS,
} from "../utils/districtMatcher.js";
import { exportOutagesToCsv } from "../utils/outageExport.js";
import OutageDurationStatsDashboard from "./OutageDurationStatsDashboard.jsx";

function computeDurationHours(startTime, endTime) {
  const start = getTimeHours(startTime);
  const end = getTimeHours(endTime);
  const diff = end >= start ? end - start : 24 - start + end;
  return Math.max(0, Number(diff.toFixed(2)));
}

function isPastOutageWita(item, clock) {
  if (!item) return false;
  if (item.status === "completed") return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date || "")) return false;
  if (item.date < clock.dateIso) return true;
  if (item.date > clock.dateIso) return false;

  const startMinutes = Math.round(getTimeHours(item.start_time) * 60);
  const rawEndMinutes = Math.round(getTimeHours(item.end_time) * 60);
  const endMinutes =
    rawEndMinutes > startMinutes
      ? rawEndMinutes
      : Math.min(1440, startMinutes + 60);

  return clock.minutesOfDay >= endMinutes;
}

function DistrictDailyTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const activeEntries = DISTRICT_LIST.map((d) => ({
    ...d,
    count: Number(row[d.id] || 0),
    areas: Number(row[`${d.id}__areas`] || 0),
  })).filter((entry) => entry.count > 0);

  return (
    <div className="min-w-[230px] rounded-xl border border-slate-200/90 bg-white/95 p-3 text-xs text-slate-900 shadow-lg backdrop-blur-md">
      <p className="font-bold text-slate-900">{row.fullDateLabel}</p>
      <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
        {row.totalEvents} kejadian · {row.totalAreas} lokasi ·{" "}
        {row.totalHours.toFixed(1).replace(".", ",")} jam
      </p>

      {activeEntries.length > 0 ? (
        <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
          {activeEntries.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-4"
            >
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span
                  className="h-2 w-2 rounded-xs"
                  style={{ backgroundColor: entry.color }}
                />
                <span>{entry.label}</span>
              </span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {entry.count} ({entry.areas} lok.)
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
          Tidak ada catatan pemadaman pada tanggal ini.
        </p>
      )}
    </div>
  );
}

function DistrictRankTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="min-w-[210px] rounded-xl border border-slate-200/90 bg-white/95 p-3 text-xs text-slate-900 shadow-lg backdrop-blur-md">
      <div className="flex items-center gap-2 font-bold text-slate-900">
        <span
          className="h-2.5 w-2.5 rounded-xs"
          style={{ backgroundColor: row.color }}
        />
        <span>{row.label}</span>
      </div>
      <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Frekuensi kejadian</span>
          <span className="font-mono font-semibold tabular-nums">
            {row.events} kali
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Lokasi terdampak</span>
          <span className="font-mono font-semibold tabular-nums">
            {row.areas} titik
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Akumulasi durasi</span>
          <span className="font-mono font-semibold tabular-nums">
            {row.hours.toFixed(1).replace(".", ",")} jam
          </span>
        </div>
      </div>
    </div>
  );
}

export default function RiwayatPemadamanView({
  outages,
  isSyncedFromFirestore = false,
  hasLoadedFirestore = true,
  nowDate = new Date(),
  onSelectOutageInMain,
  onSelectAreaInMain,
}) {
  const [scopeMode, setScopeMode] = useState("past"); // "past" | "all30"
  const [trendChartType, setTrendChartType] = useState("bar"); // "bar" | "area"
  const [rankMetric, setRankMetric] = useState("events"); // "events" | "areas" | "hours"
  const [selectedDistrict, setSelectedDistrict] = useState("all");
  const [expandedRowId, setExpandedRowId] = useState(null);

  const analytics = useMemo(() => {
    const clock = getWitaClockInfo(nowDate);
    const windowEnd = clock.dateIso;
    const windowStart = addDaysToIsoDate(windowEnd, -29);

    const inWindow = (Array.isArray(outages) ? outages : []).filter((item) => {
      const d = item?.date;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d || "")) return false;
      if (d < windowStart || d > windowEnd) return false;
      if (scopeMode === "past") {
        return isPastOutageWita(item, clock);
      }
      return true;
    });

    const filteredRecords = inWindow
      .filter((item) => outageMatchesDistrict(item, selectedDistrict))
      .sort((a, b) => {
        if (a.date !== b.date) return String(b.date).localeCompare(String(a.date));
        return String(b.start_time || "").localeCompare(String(a.start_time || ""));
      });

    // Inisialisasi data harian 30 hari dengan 0 untuk seluruh kecamatan
    const dailyMap = new Map();
    for (let offset = 0; offset < 30; offset += 1) {
      const isoDate = addDaysToIsoDate(windowStart, offset);
      const row = {
        date: isoDate,
        shortLabel: formatShortDateId(isoDate),
        fullDateLabel: formatIndonesianDate(isoDate, "Asia/Makassar"),
        totalEvents: 0,
        totalAreas: 0,
        totalHours: 0,
      };
      for (const d of DISTRICT_LIST) {
        row[d.id] = 0;
        row[`${d.id}__areas`] = 0;
      }
      dailyMap.set(isoDate, row);
    }

    // Inisialisasi peringkat per kecamatan
    const districtMap = new Map(
      DISTRICT_LIST.map((d) => [
        d.id,
        {
          id: d.id,
          label: d.label,
          shortLabel: d.shortLabel,
          color: d.color,
          events: 0,
          areas: 0,
          hours: 0,
        },
      ])
    );

    let totalHoursSum = 0;
    let totalAreasSum = 0;

    for (const item of inWindow) {
      const breakdown = getOutageDistrictBreakdown(item);
      const durationHours = computeDurationHours(item.start_time, item.end_time);
      const itemAreasCount = Array.isArray(item.areas) ? item.areas.length : 0;

      if (selectedDistrict === "all" || breakdown.districtIds.includes(selectedDistrict)) {
        totalHoursSum += durationHours;
        totalAreasSum +=
          selectedDistrict === "all"
            ? itemAreasCount
            : breakdown.areaCountByDistrict[selectedDistrict] || itemAreasCount;
      }

      const dayRow = dailyMap.get(item.date);
      if (dayRow) {
        if (selectedDistrict === "all" || breakdown.districtIds.includes(selectedDistrict)) {
          dayRow.totalEvents += 1;
          dayRow.totalHours += durationHours;
          dayRow.totalAreas +=
            selectedDistrict === "all"
              ? itemAreasCount
              : breakdown.areaCountByDistrict[selectedDistrict] || itemAreasCount;
        }
      }

      for (const dId of breakdown.districtIds) {
        const dAreaCount = breakdown.areaCountByDistrict[dId] || 0;
        const dStat = districtMap.get(dId);
        if (dStat) {
          dStat.events += 1;
          dStat.areas += dAreaCount;
          dStat.hours = Number((dStat.hours + durationHours).toFixed(2));
        }
        if (dayRow) {
          dayRow[dId] = (dayRow[dId] || 0) + 1;
          dayRow[`${dId}__areas`] = (dayRow[`${dId}__areas`] || 0) + dAreaCount;
        }
      }
    }

    const dailySeries = Array.from(dailyMap.values());
    const districtStats = Array.from(districtMap.values()).sort((a, b) => {
      if (b[rankMetric] !== a[rankMetric]) return b[rankMetric] - a[rankMetric];
      return b.events - a.events;
    });

    const activeDistricts = DISTRICT_LIST.filter(
      (d) => (districtMap.get(d.id)?.events || 0) > 0
    );

    const topDistrict = [...districtMap.values()]
      .filter((d) => d.events > 0)
      .sort((a, b) => b.events - a.events || b.areas - a.areas)[0];

    // Jam rawan pemadaman (4 slot WITA) + Top 5 kawasan paling sering terdampak + akurasi pemulihan
    const hourSlotsMap = new Map([
      ["00-06", { id: "00-06", label: "00–06 WITA", desc: "Dini Hari", events: 0, hours: 0 }],
      ["06-12", { id: "06-12", label: "06–12 WITA", desc: "Pagi", events: 0, hours: 0 }],
      ["12-18", { id: "12-18", label: "12–18 WITA", desc: "Siang–Sore", events: 0, hours: 0 }],
      ["18-24", { id: "18-24", label: "18–24 WITA", desc: "Malam", events: 0, hours: 0 }],
    ]);
    const areaFreqMap = new Map();
    let varianceMeasuredCount = 0;
    let varianceSumMinutes = 0;

    for (const item of filteredRecords) {
      const durHours = computeDurationHours(item.start_time, item.end_time);
      const slot = getWitaHourSlot(item.start_time);
      const slotEntry = hourSlotsMap.get(slot.id);
      if (slotEntry) {
        slotEntry.events += 1;
        slotEntry.hours = Number((slotEntry.hours + durHours).toFixed(1));
      }

      const seenInRecord = new Set();
      for (const rawArea of Array.isArray(item.areas) ? item.areas : []) {
        const cleanArea = String(rawArea || "").trim();
        if (!cleanArea) continue;
        const key = cleanArea.toLowerCase();
        if (seenInRecord.has(key)) continue;
        seenInRecord.add(key);

        if (!areaFreqMap.has(key)) {
          areaFreqMap.set(key, { name: cleanArea, events: 0, hours: 0 });
        }
        const aStat = areaFreqMap.get(key);
        aStat.events += 1;
        aStat.hours = Number((aStat.hours + durHours).toFixed(1));
      }

      if (item.status === "completed" && item.actual_restored_at) {
        const v = getRestorationVariance(
          item.date,
          item.start_time,
          item.end_time,
          item.actual_restored_at
        );
        if (v && Math.abs(v.varianceMinutes) <= 720) {
          varianceMeasuredCount += 1;
          varianceSumMinutes += v.varianceMinutes;
        }
      }
    }

    const hourSlotStats = Array.from(hourSlotsMap.values());
    const topAreas = Array.from(areaFreqMap.values())
      .sort((a, b) => b.events - a.events || b.hours - a.hours)
      .slice(0, 5);
    const avgVarianceMinutes =
      varianceMeasuredCount > 0
        ? Math.round(varianceSumMinutes / varianceMeasuredCount)
        : null;

    return {
      windowStart,
      windowEnd,
      rangeLabel: `${formatShortDateId(windowStart)} – ${formatShortDateId(windowEnd)} ${windowEnd.slice(0, 4)}`,
      dailySeries,
      districtStats,
      activeDistricts,
      filteredRecords,
      totalEventsCount: filteredRecords.length,
      totalAreasSum,
      totalHoursSum,
      topDistrict,
      activeDaysCount: dailySeries.filter((day) => day.totalEvents > 0).length,
      hourSlotStats,
      topAreas,
      varianceMeasuredCount,
      avgVarianceMinutes,
    };
  }, [outages, nowDate, scopeMode, selectedDistrict, rankMetric]);

  const visibleDistrictSeries = useMemo(() => {
    if (selectedDistrict !== "all") {
      return DISTRICT_LIST.filter((d) => d.id === selectedDistrict);
    }
    return analytics.activeDistricts.length > 0
      ? analytics.activeDistricts
      : DISTRICT_LIST.slice(0, 4);
  }, [selectedDistrict, analytics.activeDistricts]);

  const metricLabelMap = {
    events: "Frekuensi Kejadian",
    areas: "Lokasi Terdampak",
    hours: "Durasi (Jam)",
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Riwayat Pemadaman 30 hari terakhir per kecamatan Samarinda"
      className="space-y-4 sm:space-y-5"
    >
      {/* Header & Filter Kontrol Riwayat */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#007A91] to-[#00A4BF] text-white">
              <History className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                Riwayat Pemadaman per Kecamatan
              </h2>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <CalendarRange className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
                  <span>{analytics.rangeLabel} · 30 Hari Terakhir (WITA)</span>
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Cakupan data riwayat"
              className="flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-1"
            >
              {[
                { id: "past", label: "Riwayat Berlalu" },
                { id: "all30", label: "Semua 30 Hari" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={scopeMode === tab.id}
                  onClick={() => setScopeMode(tab.id)}
                  className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                    scopeMode === tab.id
                      ? "bg-white text-cyan-950 shadow-xs"
                      : "text-slate-600 hover:text-cyan-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="history-district-select" className="sr-only">
                Filter kecamatan pada riwayat pemadaman
              </label>
              <select
                id="history-district-select"
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#007A91] focus:outline-none"
              >
                {SAMARINDA_DISTRICTS.map((district) => (
                  <option key={district.id} value={district.id}>
                    {district.label}
                  </option>
                ))}
              </select>

              {selectedDistrict !== "all" && (
                <button
                  type="button"
                  onClick={() => setSelectedDistrict("all")}
                  title="Tampilkan semua kecamatan"
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-cyan-200 bg-cyan-50 px-2.5 py-1.5 text-xs font-semibold text-cyan-900 hover:bg-cyan-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={analytics.filteredRecords.length === 0}
              onClick={() => exportOutagesToCsv(analytics.filteredRecords)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50/75 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-cyan-950 transition-colors hover:bg-cyan-100 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
              <span>Ekspor CSV</span>
            </button>
          </div>
        </div>

        {/* 4 Metrik Ringkas 30 Hari */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Kejadian</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {analytics.totalEventsCount}
            </p>
            <p className="text-[11px] text-slate-500">
              {analytics.activeDaysCount} hari tercatat padam
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500">
              Kecamatan Terbanyak
            </p>
            <p className="mt-1 truncate text-lg font-bold text-slate-900 sm:text-xl">
              {analytics.topDistrict ? analytics.topDistrict.label : "Belum ada"}
            </p>
            <p className="font-mono text-[11px] text-slate-500 tabular-nums">
              {analytics.topDistrict
                ? `${analytics.topDistrict.events} kejadian · ${analytics.topDistrict.areas} lokasi`
                : "0 catatan"}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500">
              Titik Terdampak
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {analytics.totalAreasSum}
            </p>
            <p className="text-[11px] text-slate-500">
              Jalan &amp; perumahan
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500">
              Akumulasi Durasi
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {analytics.totalHoursSum.toFixed(1).replace(".", ",")} jam
            </p>
            <p className="text-[11px] text-slate-500">
              Total estimasi padam
            </p>
          </div>
        </div>
      </div>

      {/* Dua Grafik Recharts: Tren Harian 30 Hari per Kecamatan + Peringkat Kecamatan */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-12">
        {/* Grafik 1: Tren Frekuensi Harian 30 Hari per Kecamatan */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 xl:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Tren Frekuensi Harian per Kecamatan (30 Hari)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Jumlah jadwal pemadaman per hari menurut kecamatan di Samarinda
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Jenis grafik tren harian"
              className="flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={trendChartType === "bar"}
                onClick={() => setTrendChartType("bar")}
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  trendChartType === "bar"
                    ? "bg-white font-semibold text-cyan-950 shadow-xs"
                    : "text-slate-600 hover:text-cyan-900"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Batang</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={trendChartType === "area"}
                onClick={() => setTrendChartType("area")}
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  trendChartType === "area"
                    ? "bg-white font-semibold text-cyan-950 shadow-xs"
                    : "text-slate-600 hover:text-cyan-900"
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Garis Area</span>
              </button>
            </div>
          </div>

          <div className="mt-4 h-[250px] w-full min-w-0 sm:h-[280px]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              {trendChartType === "bar" ? (
                <BarChart
                  data={analytics.dailySeries}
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
                    tickLine={false}
                    axisLine={{ stroke: "#cbd5e1" }}
                    minTickGap={22}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(148, 163, 184, 0.14)" }}
                    content={<DistrictDailyTooltip />}
                  />
                  {visibleDistrictSeries.map((d, idx) => (
                    <Bar
                      key={d.id}
                      dataKey={d.id}
                      name={d.label}
                      stackId="districtDaily"
                      fill={d.color}
                      maxBarSize={18}
                      radius={
                        idx === visibleDistrictSeries.length - 1
                          ? [4, 4, 0, 0]
                          : [0, 0, 0, 0]
                      }
                    />
                  ))}
                </BarChart>
              ) : (
                <AreaChart
                  data={analytics.dailySeries}
                  margin={{ top: 8, right: 10, left: -18, bottom: 4 }}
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
                    tickLine={false}
                    axisLine={{ stroke: "#cbd5e1" }}
                    minTickGap={22}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip content={<DistrictDailyTooltip />} />
                  {visibleDistrictSeries.map((d) => (
                    <Area
                      key={d.id}
                      type="monotone"
                      dataKey={d.id}
                      name={d.label}
                      stroke={d.color}
                      strokeWidth={2}
                      fill={d.color}
                      fillOpacity={0.14}
                    />
                  ))}
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>

          {/* Legenda interaktif per kecamatan */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
            {analytics.activeDistricts.map((d) => {
              const isSelected = selectedDistrict === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() =>
                    setSelectedDistrict(isSelected ? "all" : d.id)
                  }
                  aria-pressed={isSelected}
                  className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    isSelected
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-white"
                  }`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-xs"
                    style={{ backgroundColor: d.color }}
                  />
                  <span>{d.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Grafik 2: Peringkat Frekuensi per Kecamatan (30 Hari) */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 xl:col-span-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Sebaran per Kecamatan
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Klik batang untuk menyaring tabel riwayat
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Metrik peringkat kecamatan"
              className="flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5"
            >
              {[
                { id: "events", label: "Kejadian" },
                { id: "areas", label: "Lokasi" },
                { id: "hours", label: "Jam" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={rankMetric === m.id}
                  onClick={() => setRankMetric(m.id)}
                  className={`min-h-[30px] rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    rankMetric === m.id
                      ? "bg-white font-semibold text-cyan-950 shadow-xs"
                      : "text-slate-600 hover:text-cyan-900"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 h-[265px] w-full min-w-0 sm:h-[295px]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={240}>
              <BarChart
                data={analytics.districtStats}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 6, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                  stroke="#cbd5e1"
                  strokeOpacity={0.55}
                />
                <XAxis
                  type="number"
                  allowDecimals={rankMetric === "hours"}
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: "#cbd5e1" }}
                />
                <YAxis
                  type="category"
                  dataKey="shortLabel"
                  width={84}
                  tick={{ fill: "#334155", fontSize: 11, fontWeight: 600 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(148, 163, 184, 0.14)" }}
                  content={<DistrictRankTooltip />}
                />
                <Bar
                  dataKey={rankMetric}
                  name={metricLabelMap[rankMetric]}
                  radius={[0, 6, 6, 0]}
                  maxBarSize={22}
                  className="cursor-pointer"
                  onClick={(barData) => {
                    const clickedId = barData?.payload?.id;
                    if (!clickedId) return;
                    setSelectedDistrict((prev) =>
                      prev === clickedId ? "all" : clickedId
                    );
                  }}
                >
                  {analytics.districtStats.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={entry.color}
                      fillOpacity={
                        selectedDistrict === "all" || selectedDistrict === entry.id
                          ? 0.92
                          : 0.28
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Analitik Jam Rawan WITA & Top 5 Kawasan Paling Sering Terdampak */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 xl:col-span-6">
          <div>
            <h3 className="text-sm font-bold text-slate-900 sm:text-base">
              Distribusi Jam Rawan Pemadaman (WITA)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Pola jam mulai pemadaman pada 30 hari terakhir berdasarkan catatan di atas
            </p>
          </div>

          <div className="mt-4 h-[210px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
              <BarChart
                data={analytics.hourSlotStats}
                margin={{ top: 8, right: 12, left: -18, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#cbd5e1"
                  strokeOpacity={0.55}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#334155", fontSize: 11, fontWeight: 600 }}
                  tickLine={false}
                  axisLine={{ stroke: "#cbd5e1" }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(148, 163, 184, 0.14)" }}
                  formatter={(val, _name, props) => [
                    `${val} kejadian (${props?.payload?.hours ?? 0} jam)`,
                    props?.payload?.desc || "Slot",
                  ]}
                />
                <Bar
                  dataKey="events"
                  fill="#007A91"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 xl:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Top 5 Kawasan Paling Sering Terdampak
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Klik kawasan untuk langsung menyaring di daftar pantauan utama
              </p>
            </div>
            {analytics.varianceMeasuredCount > 0 && (
              <span className="font-mono text-[11px] font-semibold text-emerald-700 tabular-nums">
                {analytics.avgVarianceMinutes === 0
                  ? "Rata-rata pulih sesuai estimasi"
                  : analytics.avgVarianceMinutes < 0
                    ? `Rata-rata pulih ${formatCountdownMinutes(Math.abs(analytics.avgVarianceMinutes))} lebih cepat`
                    : `Rata-rata pulih +${formatCountdownMinutes(analytics.avgVarianceMinutes)}`}
              </span>
            )}
          </div>

          {analytics.topAreas.length === 0 ? (
            <p className="mt-6 text-xs text-slate-500">
              Belum ada kawasan terdampak tercatat pada filter ini.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {analytics.topAreas.map((area, idx) => (
                <li key={area.name} className="py-2 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => onSelectAreaInMain?.(area.name)}
                    className="flex min-h-[38px] w-full items-center justify-between gap-3 rounded-xl px-2 py-1 text-left text-xs transition-colors hover:bg-cyan-50/70"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#007A91] tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="truncate font-semibold text-slate-900">
                        {area.name}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                      {area.events}x · {area.hours.toFixed(1).replace(".", ",")} jam
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Dasbor Statistik Tren Durasi Mingguan & Bulanan (Firestore) */}
      <OutageDurationStatsDashboard
        outages={outages}
        isSyncedFromFirestore={isSyncedFromFirestore}
        hasLoadedFirestore={hasLoadedFirestore}
        nowDate={nowDate}
      />

      {/* Daftar Log Riwayat Pemadaman 30 Hari */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 sm:text-base">
              Catatan Riwayat Pemadaman ({analytics.filteredRecords.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {selectedDistrict === "all"
                ? "Menampilkan seluruh kecamatan pada jendela 30 hari terakhir"
                : `Disaring untuk kecamatan ${
                    SAMARINDA_DISTRICTS.find((d) => d.id === selectedDistrict)
                      ?.label || selectedDistrict
                  }`}
            </p>
          </div>
        </div>

        {analytics.filteredRecords.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
            <p className="text-sm font-semibold text-slate-800">
              Tidak ada catatan riwayat pemadaman pada filter ini
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Coba ubah pilihan kecamatan atau ganti cakupan ke Semua 30 Hari.
            </p>
            {selectedDistrict !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedDistrict("all")}
                className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Tampilkan Semua Kecamatan
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {analytics.filteredRecords.map((item) => {
              const breakdown = getOutageDistrictBreakdown(item);
              const districtLabels = breakdown.districtIds
                .map((id) => DISTRICT_LIST.find((d) => d.id === id)?.label)
                .filter(Boolean);
              const isExpanded = expandedRowId === item.id;
              const isCompleted = item.status === "completed";
              const durationText = getDurationLabel(
                item.start_time,
                item.end_time
              );

              return (
                <li key={item.id} className="py-3.5 first:pt-3 last:pb-1">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            isCompleted ? "text-emerald-700" : "text-amber-800"
                          }`}
                        >
                          {isCompleted ? (
                            <CheckCircle2
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <Clock
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span>
                            {isCompleted
                              ? STATUS_CONFIG.completed.label
                              : "Terjadwal (Berlalu)"}
                          </span>
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatIndonesianDate(item.date, item.timezone)} ·{" "}
                          {formatDotTime(item.start_time)}–
                          {formatDotTime(item.end_time)} WITA
                          {durationText ? ` (${durationText})` : ""}
                        </span>
                      </div>

                      <p className="text-sm font-bold text-slate-900">
                        {item.title}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                        <span className="font-medium text-slate-700">
                          {item.unit}
                        </span>
                        {districtLabels.length > 0 && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span>
                              Kecamatan: {districtLabels.join(", ")}
                            </span>
                          </>
                        )}
                        {(() => {
                          const v = isCompleted
                            ? getRestorationVariance(
                                item.date,
                                item.start_time,
                                item.end_time,
                                item.actual_restored_at
                              )
                            : null;
                          if (!v) return null;
                          return (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-semibold text-emerald-700">
                                {v.label}
                              </span>
                            </>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRowId(isExpanded ? null : item.id)
                        }
                        aria-expanded={isExpanded}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-800 transition-colors hover:bg-slate-50"
                      >
                        <MapPin
                          className="h-3.5 w-3.5 text-[#007A91]"
                          aria-hidden="true"
                        />
                        <span>{item.areas.length} Lokasi</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                      </button>

                      {onSelectOutageInMain && (
                        <button
                          type="button"
                          onClick={() => onSelectOutageInMain(item.id)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-cyan-200 bg-cyan-50/80 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-cyan-950 transition-colors hover:bg-cyan-100"
                        >
                          <span>Lihat Rincian</span>
                          <ArrowUpRight
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-2.5 rounded-xl border border-slate-200/80 bg-slate-50/75 p-3">
                      <p className="mb-1.5 text-xs font-semibold text-slate-700">
                        Daftar jalan / wilayah terdampak:
                      </p>
                      <ul className="grid grid-cols-1 gap-1 text-xs leading-relaxed text-slate-700 sm:grid-cols-2 lg:grid-cols-3">
                        {item.areas.map((area, idx) => (
                          <li key={area} className="flex items-start gap-1.5">
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {String(idx + 1).padStart(2, "0")}.
                            </span>
                            <span>{area}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </motion.section>
  );
}
