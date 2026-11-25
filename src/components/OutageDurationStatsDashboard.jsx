import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarRange,
  Clock,
  Download,
  ImageDown,
  MessageCircle,
  Minus,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { subscribeToOutages } from "../services/outageService.js";
import {
  addDaysToIsoDate,
  formatCountdownMinutes,
  formatShortDateId,
  getTimeHours,
  getWitaTodayIso,
} from "../utils/dateFormatter.js";
import {
  buildWeeklySummaryWhatsAppUrl,
  downloadWeeklySummaryCard,
  exportOutagesToCsv,
} from "../utils/outageExport.js";

const SHORT_MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const FULL_MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function formatHoursDecimal(hours) {
  const safe = Number.isFinite(hours) ? hours : 0;
  return `${safe.toFixed(1).replace(".", ",")} jam`;
}

function getOutageDurationMinutes(item) {
  if (!item?.start_time || !item?.end_time) return 0;
  const startMin = Math.round(getTimeHours(item.start_time) * 60);
  const endMin = Math.round(getTimeHours(item.end_time) * 60);
  if (endMin > startMin) return endMin - startMin;
  if (endMin < startMin) return 1440 - startMin + endMin;
  return 0;
}

function getMondayIsoOfWeek(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate || "")) return "";
  const [y, m, d] = isoDate.split("-").map(Number);
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Min .. 6=Sab
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return addDaysToIsoDate(isoDate, offsetToMonday);
}

function shiftMonthKey(monthKey, deltaMonths) {
  const [y, m] = monthKey.split("-").map(Number);
  const totalMonths = y * 12 + (m - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}`;
}

function formatMonthShort(monthKey) {
  const [y, m] = monthKey.split("-").map(Number);
  return `${SHORT_MONTHS_ID[m - 1] || m} '${String(y).slice(2)}`;
}

function formatMonthFull(monthKey) {
  const [y, m] = monthKey.split("-").map(Number);
  return `${FULL_MONTHS_ID[m - 1] || m} ${y}`;
}

function formatWeekShortLabel(mondayIso) {
  return formatShortDateId(mondayIso);
}

function formatWeekRangeLabel(mondayIso) {
  const sundayIso = addDaysToIsoDate(mondayIso, 6);
  return `${formatShortDateId(mondayIso)} – ${formatShortDateId(sundayIso)} ${sundayIso.slice(0, 4)}`;
}

function extractUnitLabel(unitStr) {
  const raw = String(unitStr || "").trim();
  const ulpMatch = raw.match(
    /(?:PLN\s+)?ULP\s+([A-Za-z0-9\s]+?)(?=\s*[·,|/(-]|$)/i
  );
  if (ulpMatch?.[1]) {
    return `ULP ${ulpMatch[1].trim().replace(/\s+/g, " ")}`;
  }
  return raw ? raw.split("·")[0].trim().slice(0, 32) : "Unit Lainnya";
}

function DurationTrendTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="min-w-[235px] rounded-xl border border-slate-200/90 bg-white/95 p-3 text-xs text-slate-900 shadow-lg backdrop-blur-md">
      <p className="font-bold text-slate-900">{row.fullLabel}</p>
      <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
        {row.events} kejadian · {row.affectedAreas} lokasi terdampak
      </p>

      <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-xs bg-[#007A91]" />
            <span>Total durasi</span>
          </span>
          <span className="font-mono font-bold text-slate-900 tabular-nums">
            {formatHoursDecimal(row.totalHours)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-xs bg-amber-600" />
            <span>Terjadwal / Aktif</span>
          </span>
          <span className="font-mono font-semibold text-slate-800 tabular-nums">
            {formatHoursDecimal(row.scheduledHours)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-xs bg-emerald-600" />
            <span>Selesai / Pulih</span>
          </span>
          <span className="font-mono font-semibold text-slate-800 tabular-nums">
            {formatHoursDecimal(row.completedHours)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1.5">
          <span className="text-slate-600">Rata-rata / kejadian</span>
          <span className="font-mono font-semibold text-[#006B80] tabular-nums">
            {row.events > 0 ? formatHoursDecimal(row.avgHours) : "0,0 jam"}
          </span>
        </div>

        {row.maxDurationMinutes > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-600">Durasi terlama</span>
            <span className="font-mono font-semibold text-slate-800 tabular-nums">
              {formatCountdownMinutes(row.maxDurationMinutes)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OutageDurationStatsDashboard({
  outages: propOutages,
  isSyncedFromFirestore: propIsSynced,
  hasLoadedFirestore: propHasLoaded,
  nowDate = new Date(),
}) {
  const [standaloneOutages, setStandaloneOutages] = useState([]);
  const [standaloneLoaded, setStandaloneLoaded] = useState(false);
  const [standaloneError, setStandaloneError] = useState("");

  const isControlled = Array.isArray(propOutages);

  useEffect(() => {
    if (isControlled) return undefined;
    const unsubscribe = subscribeToOutages(
      (items) => {
        setStandaloneOutages(items);
        setStandaloneLoaded(true);
        setStandaloneError("");
      },
      () => {
        setStandaloneLoaded(true);
        setStandaloneError(
          "Tidak dapat memuat data tren durasi langsung dari Firestore saat ini."
        );
      }
    );
    return () => unsubscribe();
  }, [isControlled]);

  const rawOutages = isControlled ? propOutages : standaloneOutages;
  const isSynced = isControlled
    ? Boolean(propIsSynced)
    : standaloneOutages.length > 0;
  const hasLoaded = isControlled ? propHasLoaded !== false : standaloneLoaded;

  const [granularity, setGranularity] = useState("weekly"); // "weekly" | "monthly"
  const [chartType, setChartType] = useState("composed"); // "composed" | "area"
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "scheduled" | "completed"
  const [selectedUnit, setSelectedUnit] = useState("all");

  const unitOptions = useMemo(() => {
    const units = new Set();
    for (const item of rawOutages) {
      units.add(extractUnitLabel(item?.unit));
    }
    return Array.from(units).sort((a, b) => a.localeCompare(b));
  }, [rawOutages]);

  const analytics = useMemo(() => {
    const todayWita = getWitaTodayIso(nowDate);
    const futureBound = addDaysToIsoDate(todayWita, 14);

    let anchorDate = todayWita;
    for (const item of rawOutages) {
      const d = item?.date;
      if (
        /^\d{4}-\d{2}-\d{2}$/.test(d || "") &&
        d > anchorDate &&
        d <= futureBound
      ) {
        anchorDate = d;
      }
    }

    const filteredOutages = rawOutages.filter((item) => {
      if (!item || !/^\d{4}-\d{2}-\d{2}$/.test(item.date || "")) return false;
      if (statusFilter === "scheduled" && item.status === "completed") {
        return false;
      }
      if (statusFilter === "completed" && item.status !== "completed") {
        return false;
      }
      if (
        selectedUnit !== "all" &&
        extractUnitLabel(item.unit) !== selectedUnit
      ) {
        return false;
      }
      return true;
    });

    const buckets = new Map();
    let windowStartIso = "";
    let windowEndIso = "";

    if (granularity === "weekly") {
      const endMonday = getMondayIsoOfWeek(anchorDate);
      const weekCount = 8;
      windowStartIso = addDaysToIsoDate(endMonday, -(weekCount - 1) * 7);
      windowEndIso = addDaysToIsoDate(endMonday, 6);

      for (let i = weekCount - 1; i >= 0; i -= 1) {
        const mondayIso = addDaysToIsoDate(endMonday, -i * 7);
        buckets.set(mondayIso, {
          key: mondayIso,
          label: formatWeekShortLabel(mondayIso),
          fullLabel: `Pekan ${formatWeekRangeLabel(mondayIso)}`,
          totalMinutes: 0,
          scheduledMinutes: 0,
          completedMinutes: 0,
          maxDurationMinutes: 0,
          events: 0,
          affectedAreas: 0,
        });
      }

      for (const item of filteredOutages) {
        const mondayIso = getMondayIsoOfWeek(item.date);
        const bucket = buckets.get(mondayIso);
        if (!bucket) continue;
        const mins = getOutageDurationMinutes(item);
        bucket.totalMinutes += mins;
        if (item.status === "completed") {
          bucket.completedMinutes += mins;
        } else {
          bucket.scheduledMinutes += mins;
        }
        if (mins > bucket.maxDurationMinutes) {
          bucket.maxDurationMinutes = mins;
        }
        bucket.events += 1;
        bucket.affectedAreas += Array.isArray(item.areas) ? item.areas.length : 0;
      }
    } else {
      const endMonthKey = anchorDate.slice(0, 7);
      const monthCount = 6;
      const startMonthKey = shiftMonthKey(endMonthKey, -(monthCount - 1));
      windowStartIso = `${startMonthKey}-01`;
      windowEndIso = anchorDate;

      for (let i = monthCount - 1; i >= 0; i -= 1) {
        const mKey = shiftMonthKey(endMonthKey, -i);
        buckets.set(mKey, {
          key: mKey,
          label: formatMonthShort(mKey),
          fullLabel: formatMonthFull(mKey),
          totalMinutes: 0,
          scheduledMinutes: 0,
          completedMinutes: 0,
          maxDurationMinutes: 0,
          events: 0,
          affectedAreas: 0,
        });
      }

      for (const item of filteredOutages) {
        const mKey = item.date.slice(0, 7);
        const bucket = buckets.get(mKey);
        if (!bucket) continue;
        const mins = getOutageDurationMinutes(item);
        bucket.totalMinutes += mins;
        if (item.status === "completed") {
          bucket.completedMinutes += mins;
        } else {
          bucket.scheduledMinutes += mins;
        }
        if (mins > bucket.maxDurationMinutes) {
          bucket.maxDurationMinutes = mins;
        }
        bucket.events += 1;
        bucket.affectedAreas += Array.isArray(item.areas) ? item.areas.length : 0;
      }
    }

    const series = Array.from(buckets.values()).map((b) => {
      const totalHours = Number((b.totalMinutes / 60).toFixed(2));
      const scheduledHours = Number((b.scheduledMinutes / 60).toFixed(2));
      const completedHours = Number((b.completedMinutes / 60).toFixed(2));
      const avgHours =
        b.events > 0 ? Number((totalHours / b.events).toFixed(2)) : 0;
      return {
        ...b,
        totalHours,
        scheduledHours,
        completedHours,
        avgHours,
      };
    });

    const totalMinutesSum = series.reduce((sum, b) => sum + b.totalMinutes, 0);
    const totalHoursSum = Number((totalMinutesSum / 60).toFixed(1));
    const totalEvents = series.reduce((sum, b) => sum + b.events, 0);
    const avgHoursPerEvent =
      totalEvents > 0 ? Number((totalMinutesSum / 60 / totalEvents).toFixed(1)) : 0;
    const avgMinutesPerEvent =
      totalEvents > 0 ? Math.round(totalMinutesSum / totalEvents) : 0;
    const activePeriodsCount = series.filter((b) => b.events > 0).length;
    const avgHoursPerPeriod =
      activePeriodsCount > 0
        ? Number((totalHoursSum / activePeriodsCount).toFixed(1))
        : 0;

    const peakPeriod = [...series]
      .filter((b) => b.totalMinutes > 0)
      .sort((a, b) => b.totalMinutes - a.totalMinutes)[0];

    const latestBucket = series[series.length - 1];
    const prevBucket = series[series.length - 2];
    const deltaHours =
      latestBucket && prevBucket
        ? Number((latestBucket.totalHours - prevBucket.totalHours).toFixed(1))
        : 0;

    const windowRecords = filteredOutages.filter((item) => {
      if (granularity === "weekly") {
        return item.date >= windowStartIso && item.date <= windowEndIso;
      }
      return item.date.slice(0, 7) >= windowStartIso.slice(0, 7);
    });

    const rangeLabel =
      granularity === "weekly"
        ? `${formatShortDateId(windowStartIso)} – ${formatShortDateId(windowEndIso)} ${windowEndIso.slice(0, 4)} (8 Pekan)`
        : `${formatMonthFull(series[0]?.key || anchorDate.slice(0, 7))} – ${formatMonthFull(series[series.length - 1]?.key || anchorDate.slice(0, 7))} (6 Bulan)`;

    return {
      series,
      totalHoursSum,
      totalMinutesSum,
      totalEvents,
      avgHoursPerEvent,
      avgMinutesPerEvent,
      avgHoursPerPeriod,
      peakPeriod,
      latestBucket,
      prevBucket,
      deltaHours,
      rangeLabel,
      windowRecords,
    };
  }, [rawOutages, nowDate, granularity, statusFilter, selectedUnit]);

  const hasActiveFilters = statusFilter !== "all" || selectedUnit !== "all";

  return (
    <motion.section
      id="statistik-durasi-firestore"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Dasbor statistik tren durasi pemadaman listrik mingguan dan bulanan dari Firestore"
      className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5"
    >
      {/* Bar Header + Kontrol Periode, Tipe Grafik, dan Filter Unit */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#006B80] to-[#0097B2] text-white shadow-xs">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              Statistik Tren Durasi Pemadaman ({granularity === "weekly" ? "Mingguan" : "Bulanan"})
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <CalendarRange
                  className="h-3.5 w-3.5 text-[#007A91]"
                  aria-hidden="true"
                />
                <span>{analytics.rangeLabel}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isSynced
                  ? "Sumber real-time Firestore"
                  : "Data arsip lokal"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sakelar Mingguan vs Bulanan */}
          <div
            role="tablist"
            aria-label="Pilih rentang agregasi mingguan atau bulanan"
            className="flex items-center rounded-xl border border-slate-200/90 bg-slate-100/80 p-1"
          >
            {[
              { id: "weekly", label: "Mingguan" },
              { id: "monthly", label: "Bulanan" },
            ].map((tab) => {
              const isSelected = granularity === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setGranularity(tab.id)}
                  className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                    isSelected
                      ? "bg-white text-[#005B6E] shadow-xs ring-1 ring-slate-200/70"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Sakelar Jenis Grafik */}
          <div
            role="tablist"
            aria-label="Pilih jenis grafik durasi"
            className="flex items-center rounded-xl border border-slate-200/90 bg-slate-100/80 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={chartType === "composed"}
              onClick={() => setChartType("composed")}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                chartType === "composed"
                  ? "bg-white text-[#005B6E] shadow-xs ring-1 ring-slate-200/70"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Batang</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={chartType === "area"}
              onClick={() => setChartType("area")}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                chartType === "area"
                  ? "bg-white text-[#005B6E] shadow-xs ring-1 ring-slate-200/70"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Area</span>
            </button>
          </div>

          {/* Filter Unit ULP */}
          <div>
            <label htmlFor="duration-stats-unit" className="sr-only">
              Saring tren durasi berdasarkan unit PLN
            </label>
            <select
              id="duration-stats-unit"
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#007A91] focus:outline-none"
            >
              <option value="all">Semua Unit / ULP</option>
              {unitOptions.map((unitName) => (
                <option key={unitName} value={unitName}>
                  {unitName}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={analytics.windowRecords.length === 0}
            onClick={() => exportOutagesToCsv(analytics.windowRecords)}
            title="Ekspor catatan durasi pada periode ini ke CSV"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50/75 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-cyan-950 transition-colors hover:bg-cyan-100 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            disabled={analytics.totalEvents === 0}
            onClick={() =>
              downloadWeeklySummaryCard({
                ...analytics,
                granularity,
                selectedUnit,
              })
            }
            title="Unduh kartu gambar ringkasan mingguan/bulanan siap bagikan"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            <ImageDown className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
            <span>Kartu PNG</span>
          </button>

          {analytics.totalEvents > 0 && (
            <a
              href={buildWeeklySummaryWhatsAppUrl({
                ...analytics,
                granularity,
                selectedUnit,
              })}
              target="_blank"
              rel="noopener noreferrer"
              title="Bagikan rekap statistik periode ini ke WhatsApp"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/85 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-emerald-900 transition-colors hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <span>Rekap WA</span>
            </a>
          )}
        </div>
      </div>

      {/* Filter Status & Legenda Ringkas */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-y border-slate-100 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-medium text-slate-500">Status data:</span>
          {[
            { id: "all", label: "Semua Status" },
            { id: "scheduled", label: "Terjadwal / Aktif" },
            { id: "completed", label: "Selesai / Pulih" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusFilter(opt.id)}
              aria-pressed={statusFilter === opt.id}
              className={`min-h-[30px] rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                statusFilter === opt.id
                  ? "border-[#007A91] bg-[#007A91]/10 font-semibold text-[#005B6E]"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {opt.label}
            </button>
          ))}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setSelectedUnit("all");
              }}
              className="ml-1 inline-flex items-center gap-1 font-semibold text-[#007A91] hover:text-cyan-950"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          {chartType === "composed" ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" aria-hidden="true" />
                <span>Terjadwal / Aktif</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
                <span>Selesai</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 bg-[#005B6E]" aria-hidden="true" />
                <span>Rata-rata / kejadian</span>
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#007A91]" aria-hidden="true" />
                <span>Total Durasi (Jam)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 bg-amber-600" aria-hidden="true" />
                <span>Rata-rata / kejadian</span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* 4 Metrik Statistik Durasi (Tabular Numerals, tanpa kotak bersarang) */}
      <div className="mt-3.5 grid grid-cols-2 gap-4 border-b border-slate-100 pb-4 sm:grid-cols-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Total Durasi ({granularity === "weekly" ? "8 Pekan" : "6 Bulan"})
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatHoursDecimal(analytics.totalHoursSum)}
          </p>
          <p className="font-mono text-[11px] text-slate-500 tabular-nums">
            {analytics.totalEvents} kejadian tercatat
          </p>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500">
            Rata-rata per Kejadian
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#006B80] tabular-nums">
            {formatHoursDecimal(analytics.avgHoursPerEvent)}
          </p>
          <p className="font-mono text-[11px] text-slate-500 tabular-nums">
            {analytics.avgMinutesPerEvent > 0
              ? `±${formatCountdownMinutes(analytics.avgMinutesPerEvent)}`
              : "Belum ada catatan"}
          </p>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500">
            {granularity === "weekly" ? "Pekan Puncak" : "Bulan Puncak"}
          </p>
          <p className="mt-1 truncate text-lg font-bold text-slate-900 sm:text-xl">
            {analytics.peakPeriod ? analytics.peakPeriod.label : "Belum ada"}
          </p>
          <p className="font-mono text-[11px] text-slate-500 tabular-nums">
            {analytics.peakPeriod
              ? `${formatHoursDecimal(analytics.peakPeriod.totalHours)} (${analytics.peakPeriod.events} kej.)`
              : "0 jam"}
          </p>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500">
            Perubahan Periode Terbaru
          </p>
          <div className="mt-1 flex items-center gap-1.5">
            {analytics.deltaHours > 0 ? (
              <ArrowUpRight
                className="h-5 w-5 shrink-0 text-amber-600"
                aria-hidden="true"
              />
            ) : analytics.deltaHours < 0 ? (
              <ArrowDownRight
                className="h-5 w-5 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
            ) : (
              <Minus
                className="h-5 w-5 shrink-0 text-slate-400"
                aria-hidden="true"
              />
            )}
            <span
              className={`font-mono text-xl font-bold tabular-nums sm:text-2xl ${
                analytics.deltaHours > 0
                  ? "text-amber-800"
                  : analytics.deltaHours < 0
                    ? "text-emerald-700"
                    : "text-slate-700"
              }`}
            >
              {analytics.deltaHours > 0 ? "+" : ""}
              {analytics.deltaHours.toFixed(1).replace(".", ",")} jam
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            {analytics.deltaHours > 0
              ? "Meningkat vs periode sebelumnya"
              : analytics.deltaHours < 0
                ? "Menurun vs periode sebelumnya"
                : "Sama dengan periode sebelumnya"}
          </p>
        </div>
      </div>

      {/* State Handling: Error, Loading, Empty, Populated */}
      {standaloneError ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900"
        >
          {standaloneError}
        </div>
      ) : !hasLoaded ? (
        <div
          aria-busy="true"
          className="mt-4 space-y-3 py-6"
        >
          <div className="h-4 w-48 rounded bg-slate-200" />
          <div className="h-[240px] w-full rounded-xl bg-slate-100" />
        </div>
      ) : analytics.totalEvents === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
          <p className="text-sm font-semibold text-slate-800">
            Belum ada catatan durasi pemadaman pada rentang ini
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            Coba ubah filter unit/status atau beralih antara tampilan{" "}
            <strong>Mingguan</strong> dan <strong>Bulanan</strong> untuk melihat
            catatan Firestore lainnya.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setSelectedUnit("all");
              }}
              className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Reset Filter Statistik
            </button>
          )}
        </div>
      ) : (
        <div className="mt-4">
          <div className="h-[250px] w-full min-w-0 sm:h-[285px]">
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              minHeight={220}
            >
              {chartType === "composed" ? (
                <ComposedChart
                  data={analytics.series}
                  margin={{ top: 10, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#cbd5e1"
                    strokeOpacity={0.55}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#475569", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "#cbd5e1" }}
                    interval={0}
                  />
                  <YAxis
                    allowDecimals
                    unit=" j"
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(148, 163, 184, 0.14)" }}
                    content={<DurationTrendTooltip />}
                  />
                  {analytics.avgHoursPerPeriod > 0 && (
                    <ReferenceLine
                      y={analytics.avgHoursPerPeriod}
                      stroke="#94a3b8"
                      strokeDasharray="4 4"
                      label={{
                        value: `Rata-rata ${analytics.avgHoursPerPeriod.toFixed(1).replace(".", ",")}j`,
                        position: "insideTopRight",
                        fill: "#64748b",
                        fontSize: 10,
                      }}
                    />
                  )}
                  <Bar
                    dataKey="scheduledHours"
                    name="Terjadwal / Aktif (Jam)"
                    stackId="durationHours"
                    fill="#d97706"
                    maxBarSize={42}
                  />
                  <Bar
                    dataKey="completedHours"
                    name="Selesai / Pulih (Jam)"
                    stackId="durationHours"
                    fill="#16a34a"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                  <Line
                    type="monotone"
                    dataKey="avgHours"
                    name="Rata-rata / Kejadian (Jam)"
                    stroke="#005B6E"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: "#005B6E", strokeWidth: 1.5, stroke: "#ffffff" }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              ) : (
                <AreaChart
                  data={analytics.series}
                  margin={{ top: 10, right: 12, left: -12, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="gradTotalDur" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#007A91" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#007A91" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="gradAvgDur" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#d97706" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#d97706" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#cbd5e1"
                    strokeOpacity={0.55}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#475569", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "#cbd5e1" }}
                    interval={0}
                  />
                  <YAxis
                    allowDecimals
                    unit=" j"
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip content={<DurationTrendTooltip />} />
                  {analytics.avgHoursPerPeriod > 0 && (
                    <ReferenceLine
                      y={analytics.avgHoursPerPeriod}
                      stroke="#94a3b8"
                      strokeDasharray="4 4"
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="totalHours"
                    name="Total Durasi (Jam)"
                    stroke="#007A91"
                    strokeWidth={2.5}
                    fill="url(#gradTotalDur)"
                    activeDot={{ r: 5 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="avgHours"
                    name="Rata-rata / Kejadian (Jam)"
                    stroke="#d97706"
                    strokeWidth={2}
                    fill="url(#gradAvgDur)"
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>

          <p className="mt-2.5 text-xs text-slate-500">
            Durasi dihitung dari selisih jam mulai dan selesai (WITA) pada setiap
            dokumen jadwal atau laporan di Firestore. Arahkan kursor ke batang
            atau titik grafik untuk melihat rincian kejadian, lokasi, dan durasi
            terlama per periode.
          </p>
        </div>
      )}
    </motion.section>
  );
}
