import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Building2,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  ImageDown,
  Info,
  Landmark,
  MapPin,
  MessageCircle,
  Pencil,
  Radio,
  Star,
  Timer,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import {
  computeCitizenConsensus,
  inferAffectedFacilities,
  inferOutageCategory,
  RESTORATION_STAGE_CONFIG,
  SCHEDULE_CHANGE_NOTE,
  STATUS_CONFIG,
} from "../data/outages.js";
import {
  buildOutageSummaryText,
  buildWhatsAppShareUrl,
} from "../services/outageService.js";
import { formatVerificationRelativeTime } from "../services/verificationService.js";
import {
  downloadOutageCalendarIcs,
  downloadOutagePosterCard,
} from "../utils/outageExport.js";
import { sanitizeHttpUrl } from "../utils/urlSanitizer.js";
import { PlnPadamIcon } from "./PlnIcons.jsx";
import {
  formatIndonesianDate,
  formatLastUpdated,
  formatTimeRangeWita,
  getDurationLabel,
  getRestorationVariance,
  getTimeHours,
  getWitaClockInfo,
  getWitaLiveStatus,
  getWitaRemainingDuration,
} from "../utils/dateFormatter.js";

const PREVIEW_LOCATION_LIMIT = 6;

const STATUS_VISUAL_MAP = {
  scheduled: {
    icon: Zap,
    barClass: "bg-amber-500",
    trackClass: "bg-amber-100/80",
    labelClass: "text-amber-800",
  },
  citizen_report: {
    icon: Radio,
    barClass: "bg-red-500",
    trackClass: "bg-red-100/80",
    labelClass: "text-red-700",
  },
  completed: {
    icon: CheckCircle2,
    barClass: "bg-emerald-500",
    trackClass: "bg-emerald-100/80",
    labelClass: "text-emerald-700",
  },
};

function highlightMatch(text, query) {
  if (!query) return text;
  const trimmed = query.trim();
  if (!trimmed) return text;

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const splitRegex = new RegExp(`(${escaped})`, "gi");
  const lowerTrimmed = trimmed.toLowerCase();
  const parts = text.split(splitRegex);

  return parts.map((part, index) =>
    part.toLowerCase() === lowerTrimmed ? (
      <mark
        key={`${part}-${index}`}
        className="rounded bg-amber-200/80 px-0.5 text-slate-900"
      >
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export default function OutageCard({
  outage,
  verifications = [],
  nowDate,
  searchQuery,
  canManage,
  isFromFirestore,
  isHighlighted,
  favoriteAreas = [],
  onToggleFavoriteArea,
  onFocusPin,
  onEditOutage,
  onMarkCompleted,
  onChangeRestorationStage,
  onDeleteOutage,
  onOpenVerification,
}) {
  const [showAllLocations, setShowAllLocations] = useState(false);
  const [isExpandedCompleted, setIsExpandedCompleted] = useState(false);
  const [copyStatus, setCopyStatus] = useState("idle");
  const [downloadStatus, setDownloadStatus] = useState("idle");
  const [calendarStatus, setCalendarStatus] = useState("idle");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [actionError, setActionError] = useState("");
  const copyTimerRef = useRef(null);
  const downloadTimerRef = useRef(null);
  const calendarTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (downloadTimerRef.current) {
        window.clearTimeout(downloadTimerRef.current);
      }
      if (calendarTimerRef.current) {
        window.clearTimeout(calendarTimerRef.current);
      }
    };
  }, []);

  const statusMeta = STATUS_CONFIG[outage.status] || STATUS_CONFIG.scheduled;
  const categoryMeta = inferOutageCategory(outage);
  const isCompleted = outage.status === "completed";
  const visualMeta =
    STATUS_VISUAL_MAP[outage.status] || STATUS_VISUAL_MAP.scheduled;
  const StatusIcon = visualMeta.icon;
  const stageMeta =
    outage.restoration_stage &&
    outage.restoration_stage !== "outage" &&
    outage.restoration_stage !== "restored"
      ? RESTORATION_STAGE_CONFIG[outage.restoration_stage]
      : null;
  const facilitiesInfo = inferAffectedFacilities(outage);
  const citizenConsensus = computeCitizenConsensus(
    outage,
    verifications,
    nowDate
  );
  const restorationVariance = isCompleted
    ? getRestorationVariance(
        outage.date,
        outage.start_time,
        outage.end_time,
        outage.actual_restored_at
      )
    : null;

  const formattedDate = formatIndonesianDate(outage.date, outage.timezone);
  const formattedTime = formatTimeRangeWita(
    outage.start_time,
    outage.end_time
  );
  const durationLabel = getDurationLabel(outage.start_time, outage.end_time);
  const lastUpdatedText = formatLastUpdated(
    outage.last_updated,
    outage.timezone
  );

  // Hitung posisi segmen pada bar 24 jam WITA & estimasi sisa durasi real-time
  const startH = getTimeHours(outage.start_time);
  const endH = Math.max(startH + 0.5, getTimeHours(outage.end_time));
  const leftPct = (startH / 24) * 100;
  const widthPct = Math.min(100 - leftPct, ((endH - startH) / 24) * 100);
  const witaClock = getWitaClockInfo(nowDate);
  const liveStatus = getWitaLiveStatus(
    outage.date,
    outage.start_time,
    outage.end_time,
    outage.status,
    nowDate
  );
  const remainingDuration = getWitaRemainingDuration(
    outage.date,
    outage.start_time,
    outage.end_time,
    outage.status,
    nowDate
  );
  const isTodayWita = outage.date === witaClock.dateIso;
  const nowMarkerPct = isTodayWita
    ? Math.min(100, Math.max(0, (witaClock.hoursDecimal / 24) * 100))
    : null;

  const pinLookup = new Map(
    (outage.areaPins || []).map((pin) => [pin.name, pin])
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchedAreaSubset = normalizedQuery
    ? outage.areas.filter((area) =>
        area.toLowerCase().includes(normalizedQuery)
      )
    : outage.areas;

  const isAreaLevelMatch = Boolean(
    normalizedQuery && matchedAreaSubset.length > 0
  );
  const effectiveAreas = isAreaLevelMatch ? matchedAreaSubset : outage.areas;

  const visibleAreas =
    showAllLocations || isAreaLevelMatch
      ? effectiveAreas
      : effectiveAreas.slice(0, PREVIEW_LOCATION_LIMIT);

  const hasHiddenLocations =
    !isAreaLevelMatch && effectiveAreas.length > PREVIEW_LOCATION_LIMIT;

  const isCollapsedCompleted =
    isCompleted && !isExpandedCompleted && !isHighlighted && !isAreaLevelMatch;

  async function handleCopySummary() {
    const summaryText = buildOutageSummaryText(outage);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(summaryText);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = summaryText;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "absolute";
        textarea.style.left = "-9999px";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    } finally {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(
        () => setCopyStatus("idle"),
        2500
      );
    }
  }

  function handleDownloadCard() {
    const ok = downloadOutagePosterCard(outage);
    setDownloadStatus(ok ? "downloaded" : "error");
    if (downloadTimerRef.current) {
      window.clearTimeout(downloadTimerRef.current);
    }
    downloadTimerRef.current = window.setTimeout(
      () => setDownloadStatus("idle"),
      2500
    );
  }

  function handleDownloadCalendar() {
    const ok = downloadOutageCalendarIcs(outage);
    setCalendarStatus(ok ? "saved" : "error");
    if (calendarTimerRef.current) {
      window.clearTimeout(calendarTimerRef.current);
    }
    calendarTimerRef.current = window.setTimeout(
      () => setCalendarStatus("idle"),
      2500
    );
  }

  async function handleToggleGradualStage() {
    if (!onChangeRestorationStage) return;
    setIsMutating(true);
    setActionError("");
    const nextStage =
      outage.restoration_stage === "gradual_restoration"
        ? "outage"
        : "gradual_restoration";
    try {
      await onChangeRestorationStage(outage.id, nextStage);
    } catch {
      setActionError("Gagal memperbarui tahap pemulihan. Coba lagi.");
    } finally {
      setIsMutating(false);
    }
  }

  async function handleCompleteClick() {
    if (!onMarkCompleted) return;
    setIsMutating(true);
    setActionError("");
    try {
      await onMarkCompleted(outage.id);
    } catch {
      setActionError("Gagal memperbarui status pengumuman. Coba lagi.");
    } finally {
      setIsMutating(false);
    }
  }

  async function handleDeleteClick() {
    if (!onDeleteOutage) return;
    setIsMutating(true);
    setActionError("");
    try {
      await onDeleteOutage(outage.id);
      setConfirmDelete(false);
    } catch {
      setActionError("Gagal menghapus pengumuman dari database.");
    } finally {
      setIsMutating(false);
    }
  }

  // Tampilan ringkas otomatis untuk jadwal berstatus "Selesai"
  if (isCollapsedCompleted) {
    return (
      <motion.article
        id={`outage-${outage.id}`}
        layout
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition-colors hover:border-cyan-300/70 sm:px-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{statusMeta.label}</span>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="font-mono text-slate-600 tabular-nums">
                {formattedDate} · {formattedTime}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="font-mono text-slate-500 tabular-nums">
                {outage.areas.length} lokasi
              </span>
            </div>
            <h2 className="truncate text-sm font-bold text-slate-900 sm:text-base">
              {outage.title}
            </h2>
            <p className="truncate text-xs text-slate-500">
              {outage.unit}
              {restorationVariance ? ` · ${restorationVariance.label}` : ""}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {canManage && isFromFirestore && (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => onEditOutage?.(outage)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsExpandedCompleted(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-800 transition-colors hover:border-cyan-300 hover:bg-cyan-50/60"
            >
              <span>Lihat Rincian</span>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </motion.article>
    );
  }

  return (
    <motion.article
      id={`outage-${outage.id}`}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={`rounded-2xl border bg-white p-4 shadow-xs transition-all sm:p-5 ${
        isHighlighted
          ? "border-[#007A91] ring-2 ring-[#007A91]/25"
          : "border-slate-200/90 hover:border-cyan-300/80"
      }`}
    >
      {/* Bar atas: Status kategori + hitung mundur real-time + aksi pengelola */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm">
          <span
            className={`inline-flex items-center gap-1.5 font-bold ${visualMeta.labelClass}`}
          >
            {outage.status === "scheduled" ? (
              <PlnPadamIcon className="h-4 w-4 shrink-0" />
            ) : (
              <StatusIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{statusMeta.label}</span>
          </span>

          <span className="text-slate-300" aria-hidden="true">·</span>

          <span className={`text-xs font-semibold ${categoryMeta.textClass}`}>
            {categoryMeta.label}
          </span>

          {stageMeta && !isCompleted && (
            <>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className={`text-xs font-bold ${stageMeta.textClass}`}>
                {stageMeta.label}
              </span>
            </>
          )}

          <span className="text-slate-300" aria-hidden="true">·</span>

          <span
            className={`inline-flex items-center gap-1 font-medium ${
              liveStatus.phase === "active"
                ? "text-red-700"
                : liveStatus.phase === "upcoming"
                  ? "text-amber-800"
                  : liveStatus.phase === "completed"
                    ? "text-emerald-700"
                    : "text-slate-600"
            }`}
          >
            <Timer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="font-mono text-xs font-semibold tabular-nums">
              {liveStatus.badgeText} — {liveStatus.detailText}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isCompleted && (
            <button
              type="button"
              onClick={() => setIsExpandedCompleted(false)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <span>Ringkas</span>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {canManage && isFromFirestore && (
            <button
              type="button"
              disabled={isMutating}
              onClick={() => onEditOutage?.(outage)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50/85 px-2.5 py-1 text-xs font-semibold text-cyan-900 transition-colors hover:bg-cyan-100 disabled:opacity-60"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
          )}
          {canManage &&
            isFromFirestore &&
            !isCompleted &&
            onChangeRestorationStage && (
              <button
                type="button"
                disabled={isMutating}
                onClick={handleToggleGradualStage}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-60 ${
                  outage.restoration_stage === "gradual_restoration"
                    ? "border-amber-300 bg-amber-100 text-amber-950"
                    : "border-amber-200 bg-amber-50/80 text-amber-900 hover:bg-amber-100"
                }`}
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {outage.restoration_stage === "gradual_restoration"
                    ? "Pemulihan Aktif"
                    : "Pemulihan Bertahap"}
                </span>
              </button>
            )}
          {canManage && isFromFirestore && outage.status !== "completed" && (
            <button
              type="button"
              disabled={isMutating}
              onClick={handleCompleteClick}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/90 px-2.5 py-1 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tandai Selesai</span>
            </button>
          )}
          {canManage && isFromFirestore && !confirmDelete && (
            <button
              type="button"
              disabled={isMutating}
              onClick={() => setConfirmDelete(true)}
              aria-label="Hapus pengumuman"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {canManage && isFromFirestore && confirmDelete && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={isMutating}
                onClick={handleDeleteClick}
                className="min-h-[34px] rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                Konfirmasi Hapus
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setConfirmDelete(false)}
                className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900"
        >
          {actionError}
        </div>
      )}

      {/* Judul + Highlight Tanggal & Jam WITA yang langsung terbaca */}
      <div className="mt-3.5 space-y-2.5">
        <h2 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
          {outage.title}
        </h2>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-semibold text-slate-900">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-[#007A91]" aria-hidden="true" />
            <span>{formattedDate}</span>
          </span>
          <span className="font-mono text-[#006B80] tabular-nums">
            {formattedTime}
            {durationLabel ? ` (${durationLabel})` : ""}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <Building2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>{outage.unit}</span>
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span>Diperbarui {lastUpdatedText}</span>
        </div>

        {outage.reason && (
          <p className="text-sm leading-relaxed text-slate-600">
            {outage.reason}
          </p>
        )}

        {restorationVariance && (
          <p
            className={`text-xs font-semibold ${
              restorationVariance.tone === "faster" ||
              restorationVariance.tone === "ontime"
                ? "text-emerald-700"
                : restorationVariance.tone === "later"
                  ? "text-amber-800"
                  : "text-slate-700"
            }`}
          >
            Realisasi pemulihan: {restorationVariance.label}
          </p>
        )}

        {/* Progres real-time saat pemadaman sedang berlangsung */}
        {liveStatus.phase === "active" && (
          <div className="space-y-1.5 rounded-xl border border-red-200/80 bg-red-50/60 px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-red-900">
                Progres estimasi pemadaman
              </span>
              <span className="font-mono font-bold text-red-700 tabular-nums">
                {remainingDuration.compactTag} · {liveStatus.progressPct}% berlalu
              </span>
            </div>
            <div
              aria-hidden="true"
              className="h-2 w-full overflow-hidden rounded-full bg-red-100"
            >
              <div
                style={{ width: `${liveStatus.progressPct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-red-500 to-amber-500 transition-all"
              />
            </div>
          </div>
        )}

        {/* Konsensus Verifikasi Warga di sekitar area jadwal ini */}
        {citizenConsensus.total > 0 && (
          <div className="space-y-1.5 rounded-xl border border-slate-200/90 bg-slate-50/75 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                <Users className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
                <span>Konsensus Warga Sekitar</span>
                {citizenConsensus.isMixedGradual && (
                  <span className="font-semibold text-amber-800">
                    · Indikasi pemulihan bertahap
                  </span>
                )}
              </span>
              <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                {citizenConsensus.outageCount} padam · {citizenConsensus.powerOnCount}{" "}
                menyala
                {citizenConsensus.latestAtIso
                  ? ` · ${formatVerificationRelativeTime(citizenConsensus.latestAtIso, nowDate)}`
                  : ""}
              </span>
            </div>
            <div
              aria-hidden="true"
              className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
            >
              <div
                style={{
                  width: `${Math.round(
                    (citizenConsensus.outageCount / citizenConsensus.total) * 100
                  )}%`,
                }}
                className="h-full bg-red-500"
              />
              <div
                style={{
                  width: `${Math.round(
                    (citizenConsensus.powerOnCount / citizenConsensus.total) * 100
                  )}%`,
                }}
                className="h-full bg-emerald-500"
              />
            </div>
          </div>
        )}

        {/* Bar visualisasi jendela waktu 24 jam WITA */}
        <div className="pt-1">
          <div
            aria-hidden="true"
            className={`relative h-2 w-full overflow-hidden rounded-full ${visualMeta.trackClass}`}
          >
            <div
              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              className={`absolute top-0 bottom-0 rounded-full ${visualMeta.barClass}`}
            />
            {nowMarkerPct !== null && (
              <div
                style={{ left: `${nowMarkerPct}%` }}
                className="absolute top-0 bottom-0 w-0.5 bg-cyan-950"
              />
            )}
          </div>
          <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
            <span>00.00</span>
            <span>06.00</span>
            <span>12.00</span>
            <span>18.00</span>
            <span>24.00 WITA</span>
          </div>
        </div>
      </div>

      {/* Daftar lokasi terdampak */}
      <div className="mt-4 border-t border-slate-100 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <MapPin className="h-4 w-4 text-[#007A91]" aria-hidden="true" />
            <span>Wilayah Terdampak</span>
          </h3>
          <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
            {isAreaLevelMatch
              ? `${matchedAreaSubset.length} dari ${outage.areas.length} lokasi cocok`
              : isCompleted
                ? `${outage.areas.length} lokasi · Selesai`
                : `${outage.areas.length} lokasi · ${pinLookup.size} pin`}
          </span>
        </div>

        <ul className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {visibleAreas.map((area, index) => {
            const pinInfo = pinLookup.get(area);
            const hasPin = Boolean(pinInfo) && !isCompleted;
            const isInitialPin = Boolean(pinInfo?.isInitialCenterMarker);
            const isFavorited = favoriteAreas.some(
              (fav) => fav.toLowerCase() === area.toLowerCase()
            );
            return (
              <li key={area} className="flex items-stretch gap-1.5">
                {hasPin ? (
                  <button
                    type="button"
                    onClick={() => onFocusPin?.(`${outage.id}::${area}`)}
                    title={
                      isInitialPin
                        ? "Penanda awal di titik pusat Samarinda — klik untuk sorot di peta"
                        : "Klik untuk sorot titik lokasi ini di peta"
                    }
                    className="flex min-h-[42px] flex-1 items-start justify-between gap-2 rounded-xl border border-slate-200/85 bg-slate-50/60 px-3 py-2 text-left text-[13.5px] leading-snug text-slate-800 transition-colors hover:border-cyan-300 hover:bg-cyan-50/70"
                  >
                    <span className="flex items-start gap-2">
                      <span className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                        {String(index + 1).padStart(2, "0")}.
                      </span>
                      <span className="font-medium">
                        {highlightMatch(area, searchQuery)}
                      </span>
                    </span>
                    <MapPin
                      className={`mt-1 h-3.5 w-3.5 shrink-0 ${
                        isInitialPin ? "text-slate-400" : "text-[#007A91]"
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <div className="flex min-h-[42px] flex-1 items-start gap-2 rounded-xl border border-slate-200/75 bg-slate-50/40 px-3 py-2 text-[13.5px] leading-snug text-slate-700">
                    <span className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                      {String(index + 1).padStart(2, "0")}.
                    </span>
                    <span>{highlightMatch(area, searchQuery)}</span>
                  </div>
                )}

                {onToggleFavoriteArea && (
                  <button
                    type="button"
                    onClick={() => onToggleFavoriteArea(area)}
                    aria-pressed={isFavorited}
                    aria-label={
                      isFavorited
                        ? `Hapus ${area} dari Wilayah Saya`
                        : `Simpan ${area} ke Wilayah Saya`
                    }
                    title={
                      isFavorited
                        ? "Tersimpan di Wilayah Saya"
                        : "Simpan ke Wilayah Saya"
                    }
                    className={`flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-xl border transition-colors ${
                      isFavorited
                        ? "border-amber-300 bg-amber-50 text-amber-500"
                        : "border-slate-200/85 bg-white text-slate-400 hover:border-amber-200 hover:text-amber-500"
                    }`}
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${isFavorited ? "fill-amber-400" : ""}`}
                      aria-hidden="true"
                    />
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        {hasHiddenLocations && !showAllLocations && (
          <p className="mt-2.5 text-xs text-slate-500">
            Menampilkan {PREVIEW_LOCATION_LIMIT} dari {outage.areas.length}{" "}
            lokasi.{" "}
            {isCompleted
              ? "Riwayat lokasi tetap tercatat di database."
              : "Klik nama lokasi berikon pin untuk sorot posisinya di peta."}
          </p>
        )}

        {facilitiesInfo.items.length > 0 && (
          <p className="mt-3 flex flex-wrap items-start gap-1.5 border-t border-slate-100 pt-2.5 text-xs leading-relaxed text-slate-600">
            <Landmark
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007A91]"
              aria-hidden="true"
            />
            <span>
              <strong className="text-slate-800">
                {facilitiesInfo.isExplicit
                  ? "Fasilitas publik terdampak:"
                  : "Fasilitas umum di koridor lokasi:"}
              </strong>{" "}
              {facilitiesInfo.items.join(" · ")}
            </span>
          </p>
        )}
      </div>

      {outage.advisory && (
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-700">
          <span className="font-semibold text-slate-900">Imbauan PLN:</span>{" "}
          {outage.advisory}
        </p>
      )}

      {/* Sumber data & catatan ringkas */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>{outage.source_label}</span>
          {(() => {
            const safeSourceUrl = sanitizeHttpUrl(outage.source_url);
            if (!safeSourceUrl) return null;
            return (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={safeSourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#007A91] underline decoration-cyan-300 underline-offset-2 hover:text-cyan-950"
                >
                  <span>Saluran WhatsApp PLN</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </>
            );
          })()}
        </div>

        {outage.schedule_may_change && (
          <span
            className="inline-flex items-center gap-1 text-[11px] text-slate-500"
            title={outage.schedule_change_note || SCHEDULE_CHANGE_NOTE}
          >
            <Info className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
            <span>Jadwal dapat berubah sewaktu-waktu</span>
          </span>
        )}
      </div>

      {/* Tombol aksi */}
      <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => setShowAllLocations((prev) => !prev)}
          aria-expanded={showAllLocations || isAreaLevelMatch}
          disabled={isAreaLevelMatch}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {showAllLocations ? (
            <>
              <ChevronUp className="h-4 w-4 text-slate-600" aria-hidden="true" />
              <span>Tampilkan lebih ringkas</span>
            </>
          ) : (
            <>
              <ChevronDown
                className="h-4 w-4 text-slate-600"
                aria-hidden="true"
              />
              <span>Lihat semua lokasi ({outage.areas.length})</span>
            </>
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenVerification && (
            <button
              type="button"
              onClick={() =>
                onOpenVerification({
                  areaName: outage.areas?.[0] || "",
                  candidateAreas: outage.areas || [],
                  relatedScheduleTitle: `${outage.title} (${formattedDate})`,
                })
              }
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/85 px-3 py-2 text-xs font-semibold whitespace-nowrap text-amber-950 transition-colors hover:bg-amber-100 sm:flex-initial"
            >
              <Radio className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
              <span>Konfirmasi Kondisi</span>
            </button>
          )}

          {!isCompleted && (
            <button
              type="button"
              onClick={handleDownloadCalendar}
              title="Simpan pengingat ke Google Calendar / kalender perangkat (alarm 30 menit sebelumnya)"
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold whitespace-nowrap text-slate-800 transition-colors hover:border-cyan-300 hover:bg-cyan-50/70 sm:flex-initial"
            >
              {calendarStatus === "saved" ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>Kalender Tersimpan</span>
                </>
              ) : (
                <>
                  <CalendarPlus className="h-3.5 w-3.5 shrink-0 text-[#007A91]" aria-hidden="true" />
                  <span>Kalender (.ics)</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadCard}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50/85 px-3 py-2 text-xs font-semibold whitespace-nowrap text-cyan-950 transition-colors hover:bg-cyan-100 sm:flex-initial"
          >
            {downloadStatus === "downloaded" ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>Kartu Terunduh</span>
              </>
            ) : (
              <>
                <ImageDown className="h-3.5 w-3.5 shrink-0 text-[#007A91]" aria-hidden="true" />
                <span>Unduh Kartu</span>
              </>
            )}
          </button>

          <a
            href={buildWhatsAppShareUrl(outage)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-xs font-semibold whitespace-nowrap text-emerald-900 transition-colors hover:bg-emerald-100 sm:flex-initial"
          >
            <MessageCircle className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>Bagikan WA</span>
          </a>

          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={handleCopySummary}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition-all hover:from-[#005B6E] hover:to-[#007A91] sm:w-auto"
          >
            {copyStatus === "copied" ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {copyStatus === "error"
                    ? "Gagal salin"
                    : "Salin ringkasan"}
                </span>
              </>
            )}
          </motion.button>
        </div>
      </div>
    </motion.article>
  );
}
