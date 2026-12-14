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
  getReadableFirestoreError,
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
    trackClass: "bg-amber-100/80 dark:bg-amber-950/60",
    labelClass: "text-amber-800 dark:text-amber-300",
  },
  citizen_report: {
    icon: Radio,
    barClass: "bg-red-500",
    trackClass: "bg-red-100/80 dark:bg-red-950/60",
    labelClass: "text-red-700 dark:text-red-300",
  },
  completed: {
    icon: CheckCircle2,
    barClass: "bg-emerald-500",
    trackClass: "bg-emerald-100/80 dark:bg-emerald-950/60",
    labelClass: "text-emerald-700 dark:text-emerald-300",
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
        className="rounded bg-amber-200/80 px-0.5 text-slate-900 dark:bg-amber-400/35 dark:text-amber-100"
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
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (downloadTimerRef.current) window.clearTimeout(downloadTimerRef.current);
      if (calendarTimerRef.current) window.clearTimeout(calendarTimerRef.current);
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
  const publicVerifications = verifications.filter(
    (v) => v && v.adminStatus !== "rejected"
  );
  const citizenConsensus = computeCitizenConsensus(
    outage,
    publicVerifications,
    nowDate
  );
  const matchedFavoriteAreas = (outage.areas || []).filter((area) =>
    favoriteAreas.some((fav) =>
      area.toLowerCase().includes(fav.trim().toLowerCase()) ||
      fav.trim().toLowerCase().includes(area.toLowerCase())
    )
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
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopyStatus("idle"), 2500);
    }
  }

  function handleDownloadCard() {
    const ok = downloadOutagePosterCard(outage);
    setDownloadStatus(ok ? "downloaded" : "error");
    if (downloadTimerRef.current) window.clearTimeout(downloadTimerRef.current);
    downloadTimerRef.current = window.setTimeout(
      () => setDownloadStatus("idle"),
      2500
    );
  }

  function handleDownloadCalendar() {
    const ok = downloadOutageCalendarIcs(outage);
    setCalendarStatus(ok ? "saved" : "error");
    if (calendarTimerRef.current) window.clearTimeout(calendarTimerRef.current);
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
    } catch (error) {
      setActionError(
        getReadableFirestoreError(
          error,
          "Gagal memperbarui tahap pemulihan. Coba lagi."
        )
      );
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
    } catch (error) {
      setActionError(
        getReadableFirestoreError(
          error,
          "Gagal memperbarui status pengumuman. Coba lagi."
        )
      );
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
    } catch (error) {
      setActionError(
        getReadableFirestoreError(
          error,
          "Gagal menghapus pengumuman dari database."
        )
      );
    } finally {
      setIsMutating(false);
    }
  }

  return (
    <motion.article
      id={`outage-${outage.id}`}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={`civic-card rounded-2xl border bg-[var(--pls-surface)] p-4 transition-colors sm:p-5 ${
        isHighlighted
          ? "border-[var(--pls-brand)] ring-2 ring-[var(--pls-brand)]/25"
          : "border-[var(--pls-border)] hover:border-[var(--pls-brand)]/60"
      }`}
    >
      {/* Baris status kicker tanpa pill menumpuk */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--pls-divider)] pb-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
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

          <span className="text-[var(--pls-border)]" aria-hidden="true">·</span>

          <span className={`font-semibold ${categoryMeta.textClass}`}>
            {categoryMeta.label}
          </span>

          {stageMeta && !isCompleted && (
            <>
              <span className="text-[var(--pls-border)]" aria-hidden="true">·</span>
              <span className={`font-bold ${stageMeta.textClass}`}>
                {stageMeta.label}
              </span>
            </>
          )}

          <span className="text-[var(--pls-border)]" aria-hidden="true">·</span>

          <span
            className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
              liveStatus.phase === "active"
                ? "text-red-700 dark:text-red-300"
                : liveStatus.phase === "upcoming"
                  ? "text-amber-800 dark:text-amber-300"
                  : "text-[var(--pls-text-muted)]"
            }`}
          >
            <Timer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {liveStatus.badgeText} — {liveStatus.detailText}
            </span>
          </span>
        </div>

        {canManage && isFromFirestore && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isMutating}
              onClick={() => onEditOutage?.(outage)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50/85 px-2.5 py-1 text-xs font-semibold text-cyan-900 transition-colors hover:bg-cyan-100 disabled:opacity-60 dark:border-cyan-800/60 dark:bg-cyan-950/50 dark:text-cyan-200 dark:hover:bg-cyan-900/60"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>

            {!isCompleted && onChangeRestorationStage && (
              <button
                type="button"
                disabled={isMutating}
                onClick={handleToggleGradualStage}
                className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-60 ${
                  outage.restoration_stage === "gradual_restoration"
                    ? "border-amber-300 bg-amber-100 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/70 dark:text-amber-200"
                    : "border-amber-200 bg-amber-50/80 text-amber-900 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/45 dark:text-amber-300 dark:hover:bg-amber-900/50"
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

            {outage.status !== "completed" && (
              <button
                type="button"
                disabled={isMutating}
                onClick={handleCompleteClick}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/90 px-2.5 py-1 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tandai Selesai</span>
              </button>
            )}

            {!confirmDelete ? (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setConfirmDelete(true)}
                aria-label="Hapus pengumuman"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-2 py-1 text-xs font-medium text-[var(--pls-text-muted)] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:hover:border-red-800/60 dark:hover:bg-red-950/50 dark:hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={handleDeleteClick}
                  className="min-h-[36px] rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  Konfirmasi Hapus
                </button>
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[36px] rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-2.5 py-1 text-xs text-[var(--pls-text-muted)] hover:bg-[var(--pls-surface-hover)]"
                >
                  Batal
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-red-200/80 bg-red-50 px-3 py-2 text-xs font-medium text-red-900 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200"
        >
          {actionError}
        </div>
      )}

      {/* Judul, Waktu WITA & Penyebab */}
      <div className="mt-3.5 space-y-2.5">
        <h2 className="text-base font-bold tracking-tight text-[var(--pls-text)] sm:text-lg">
          {outage.title}
        </h2>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-[var(--pls-text)]">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-[var(--pls-brand)]" aria-hidden="true" />
            <span>{formattedDate}</span>
          </span>
          <span className="font-mono text-[var(--pls-brand-strong)] tabular-nums dark:text-[var(--pls-brand)]">
            {formattedTime}
            {durationLabel ? ` (${durationLabel})` : ""}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--pls-text-muted)]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--pls-text)]">
            <Building2 className="h-3.5 w-3.5 text-[var(--pls-text-subtle)]" aria-hidden="true" />
            <span>{outage.unit}</span>
          </span>
          <span className="text-[var(--pls-border)]" aria-hidden="true">·</span>
          <span>Diperbarui {lastUpdatedText}</span>
        </div>

        {outage.reason && (
          <p className="text-sm leading-relaxed text-[var(--pls-text-muted)]">
            {outage.reason}
          </p>
        )}

        {restorationVariance && (
          <p
            className={`text-xs font-semibold ${
              restorationVariance.tone === "faster" ||
              restorationVariance.tone === "ontime"
                ? "text-emerald-700 dark:text-emerald-400"
                : restorationVariance.tone === "later"
                  ? "text-amber-800 dark:text-amber-300"
                  : "text-[var(--pls-text-muted)]"
            }`}
          >
            Realisasi pemulihan: {restorationVariance.label}
          </p>
        )}

        {matchedFavoriteAreas.length > 0 && !isCompleted && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200">
            <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500" aria-hidden="true" />
            <span>
              <strong className="font-semibold">Terdapat di Wilayah Pantauan Anda:</strong>{" "}
              {matchedFavoriteAreas.slice(0, 2).join(", ")}
              {matchedFavoriteAreas.length > 2
                ? ` (+${matchedFavoriteAreas.length - 2} lainnya)`
                : ""}
            </span>
          </div>
        )}

        {/* Tahap pemulihan aliran bertahap */}
        {!isCompleted &&
          (liveStatus.phase === "active" ||
            outage.restoration_stage === "gradual_restoration" ||
            outage.restoration_stage === "testing") && (
            <div className="rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-3.5 py-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--pls-text)]">
                  Tahap Pemulihan Aliran
                </span>
                <span className="font-mono text-[11px] font-semibold text-[var(--pls-brand-strong)] dark:text-[var(--pls-brand)]">
                  {RESTORATION_STAGE_CONFIG[outage.restoration_stage || "outage"]?.label ||
                    "Sedang Penanganan"}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {[
                  { id: "outage", label: "1. Penanganan" },
                  { id: "gradual_restoration", label: "2. Bertahap / Uji" },
                  { id: "restored", label: "3. Pulih" },
                ].map((step, idx) => {
                  const stageOrder =
                    outage.restoration_stage === "restored"
                      ? 2
                      : outage.restoration_stage === "gradual_restoration" ||
                          outage.restoration_stage === "testing"
                        ? 1
                        : 0;
                  const isDoneOrActive = idx <= stageOrder;
                  return (
                    <div key={step.id} className="space-y-1">
                      <div
                        className={`h-1.5 rounded-full transition-colors ${
                          isDoneOrActive
                            ? idx === 1
                              ? "bg-amber-500"
                              : idx === 2
                                ? "bg-emerald-500"
                                : "bg-[var(--pls-brand)]"
                            : "bg-[var(--pls-border)]"
                        }`}
                      />
                      <span
                        className={`block truncate text-[10.5px] ${
                          isDoneOrActive
                            ? "font-semibold text-[var(--pls-text)]"
                            : "text-[var(--pls-text-subtle)]"
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        {/* Progres real-time tanpa kotak bersarang */}
        {liveStatus.phase === "active" && (
          <div className="space-y-1.5 rounded-xl border border-red-200/70 bg-red-50/75 px-3.5 py-2.5 dark:border-red-800/60 dark:bg-red-950/45">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-red-900 dark:text-red-200">
                Progres estimasi pemadaman
              </span>
              <span className="font-mono font-bold text-red-700 tabular-nums dark:text-red-300">
                {remainingDuration.compactTag} · {liveStatus.progressPct}% berlalu
              </span>
            </div>
            <div
              aria-hidden="true"
              className="h-2 w-full overflow-hidden rounded-full bg-red-100 dark:bg-red-950"
            >
              <div
                style={{ width: `${liveStatus.progressPct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-red-500 to-amber-500 transition-all"
              />
            </div>
          </div>
        )}

        {/* Konsensus Verifikasi Warga tanpa kotak bersarang */}
        {citizenConsensus.total > 0 && (
          <div className="space-y-1.5 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--pls-text)]">
                <Users className="h-3.5 w-3.5 text-[var(--pls-brand)]" aria-hidden="true" />
                <span>Konsensus Warga Sekitar</span>
                {citizenConsensus.isMixedGradual && (
                  <span className="font-semibold text-amber-800 dark:text-amber-300">
                    · Pemulihan bertahap
                  </span>
                )}
              </span>
              <span className="font-mono text-[11px] font-semibold text-[var(--pls-text-muted)] tabular-nums">
                {citizenConsensus.outageCount} padam · {citizenConsensus.powerOnCount}{" "}
                menyala
                {citizenConsensus.latestAtIso
                  ? ` · ${formatVerificationRelativeTime(citizenConsensus.latestAtIso, nowDate)}`
                  : ""}
              </span>
            </div>
            <div
              aria-hidden="true"
              className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--pls-border)]"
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
                className="absolute top-0 bottom-0 w-0.5 bg-[var(--pls-text)]"
              />
            )}
          </div>
          <div className="mt-1 flex justify-between font-mono text-[10px] text-[var(--pls-text-subtle)] tabular-nums">
            <span>00.00</span>
            <span>06.00</span>
            <span>12.00</span>
            <span>18.00</span>
            <span>24.00 WITA</span>
          </div>
        </div>
      </div>

      {/* Daftar lokasi terdampak */}
      <div className="mt-4 border-t border-[var(--pls-divider)] pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--pls-text)]">
            <MapPin className="h-4 w-4 text-[var(--pls-brand)]" aria-hidden="true" />
            <span>Wilayah Terdampak</span>
          </h3>
          <span className="font-mono text-xs font-medium text-[var(--pls-text-subtle)] tabular-nums">
            {isAreaLevelMatch
              ? `${matchedAreaSubset.length} dari ${outage.areas.length} lokasi cocok`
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
              <li key={`${area}-${index}`} className="flex items-stretch gap-1.5">
                {hasPin ? (
                  <button
                    type="button"
                    onClick={() => onFocusPin?.(`${outage.id}::${area}`)}
                    title={
                      isInitialPin
                        ? "Penanda awal di titik pusat Samarinda — klik untuk sorot di peta"
                        : "Klik untuk sorot titik lokasi ini di peta"
                    }
                    className="flex min-h-[44px] flex-1 items-start justify-between gap-2 rounded-xl border border-[var(--pls-border)]/70 bg-[var(--pls-surface-muted)] px-3 py-2.5 text-left text-[13.5px] leading-snug text-[var(--pls-text)] transition-colors hover:bg-[var(--pls-surface-hover)]"
                  >
                    <span className="flex items-start gap-2">
                      <span className="mt-0.5 font-mono text-xs text-[var(--pls-text-subtle)] tabular-nums">
                        {String(index + 1).padStart(2, "0")}.
                      </span>
                      <span className="font-medium">
                        {highlightMatch(area, searchQuery)}
                      </span>
                    </span>
                    <MapPin
                      className={`mt-1 h-3.5 w-3.5 shrink-0 ${
                        isInitialPin
                          ? "text-[var(--pls-text-subtle)]"
                          : "text-[var(--pls-brand)]"
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <div className="flex min-h-[44px] flex-1 items-start gap-2 rounded-xl border border-[var(--pls-border)]/60 bg-[var(--pls-surface-muted)] px-3 py-2.5 text-[13.5px] leading-snug text-[var(--pls-text-muted)]">
                    <span className="mt-0.5 font-mono text-xs text-[var(--pls-text-subtle)] tabular-nums">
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
                    className={`flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl transition-colors ${
                      isFavorited
                        ? "bg-amber-50 text-amber-500 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-700/60"
                        : "bg-[var(--pls-surface-muted)] text-[var(--pls-text-subtle)] hover:bg-amber-50/60 hover:text-amber-500 dark:hover:bg-amber-950/50 dark:hover:text-amber-300"
                    }`}
                  >
                    <Star
                      className={`h-4 w-4 ${isFavorited ? "fill-amber-400" : ""}`}
                      aria-hidden="true"
                    />
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        {hasHiddenLocations && !showAllLocations && (
          <p className="mt-2.5 text-xs text-[var(--pls-text-subtle)]">
            Menampilkan {PREVIEW_LOCATION_LIMIT} dari {outage.areas.length}{" "}
            lokasi. Ketuk nama lokasi berikon pin untuk menyorot posisinya di peta.
          </p>
        )}

        {facilitiesInfo.items.length > 0 && (
          <p className="mt-3 flex items-start gap-1.5 border-t border-[var(--pls-divider)] pt-2.5 text-xs leading-relaxed text-[var(--pls-text-muted)]">
            <Landmark
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--pls-brand)]"
              aria-hidden="true"
            />
            <span>
              <strong className="text-[var(--pls-text)]">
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
        <p className="mt-4 border-t border-[var(--pls-divider)] pt-3 text-xs leading-relaxed text-[var(--pls-text-muted)]">
          <span className="font-semibold text-[var(--pls-text)]">Imbauan PLN:</span>{" "}
          {outage.advisory}
        </p>
      )}

      {/* Sumber data & catatan ringkas */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-[var(--pls-divider)] pt-3 text-xs text-[var(--pls-text-subtle)]">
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
                  className="inline-flex items-center gap-1 font-medium text-[var(--pls-brand)] underline decoration-cyan-300 underline-offset-2 hover:text-[var(--pls-brand-strong)]"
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
            className="inline-flex items-center gap-1 text-[11px] text-[var(--pls-text-subtle)]"
            title={outage.schedule_change_note || SCHEDULE_CHANGE_NOTE}
          >
            <Info className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Jadwal dapat berubah sewaktu-waktu</span>
          </span>
        )}
      </div>

      {/* Tombol aksi responsif nyaman di jempol mobile */}
      <div className="mt-4 flex flex-col gap-2 border-t border-[var(--pls-divider)] pt-3.5">
        {hasHiddenLocations && (
          <button
            type="button"
            onClick={() => setShowAllLocations((prev) => !prev)}
            aria-expanded={showAllLocations || isAreaLevelMatch}
            disabled={isAreaLevelMatch}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-3.5 py-2 text-xs font-semibold text-[var(--pls-text)] transition-colors hover:bg-[var(--pls-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {showAllLocations ? (
              <>
                <ChevronUp className="h-4 w-4 text-[var(--pls-text-muted)]" aria-hidden="true" />
                <span>Tampilkan lebih ringkas</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4 text-[var(--pls-text-muted)]" aria-hidden="true" />
                <span>Lihat semua lokasi ({outage.areas.length})</span>
              </>
            )}
          </button>
        )}

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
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
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/85 px-3 py-2 text-xs font-semibold whitespace-nowrap text-amber-950 transition-colors hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-900/55"
            >
              <Radio className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
              <span>Konfirmasi</span>
            </button>
          )}

          {!isCompleted && (
            <button
              type="button"
              onClick={handleDownloadCalendar}
              title="Simpan pengingat ke Google Calendar / kalender perangkat (alarm 30 menit sebelumnya)"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-2 text-xs font-semibold whitespace-nowrap text-[var(--pls-text)] transition-colors hover:border-[var(--pls-brand)] hover:bg-[var(--pls-surface-hover)]"
            >
              {calendarStatus === "saved" ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Tersimpan</span>
                </>
              ) : (
                <>
                  <CalendarPlus className="h-3.5 w-3.5 shrink-0 text-[var(--pls-brand)]" aria-hidden="true" />
                  <span>Kalender</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadCard}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50/85 px-3 py-2 text-xs font-semibold whitespace-nowrap text-cyan-950 transition-colors hover:bg-cyan-100 dark:border-cyan-800/60 dark:bg-cyan-950/50 dark:text-cyan-200 dark:hover:bg-cyan-900/60"
          >
            {downloadStatus === "downloaded" ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Terunduh</span>
              </>
            ) : (
              <>
                <ImageDown className="h-3.5 w-3.5 shrink-0 text-[var(--pls-brand)]" aria-hidden="true" />
                <span>Poster Info</span>
              </>
            )}
          </button>

          <a
            href={buildWhatsAppShareUrl(outage)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-xs font-semibold whitespace-nowrap text-emerald-900 transition-colors hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
          >
            <MessageCircle className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>Bagikan WA</span>
          </a>

          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={handleCopySummary}
            className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-4 py-2 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition-all hover:from-[#005B6E] hover:to-[#007A91] sm:ml-auto"
          >
            {copyStatus === "copied" ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                <span>Ringkasan Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {copyStatus === "error"
                    ? "Gagal salin"
                    : "Salin Ringkasan"}
                </span>
              </>
            )}
          </motion.button>
        </div>
      </div>
    </motion.article>
  );
}
