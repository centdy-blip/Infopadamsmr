import { useMemo } from "react";
import { motion } from "motion/react";
import { Clock3, Radio, Zap } from "lucide-react";
import { STATUS_CONFIG } from "../data/outages.js";
import {
  formatDotTime,
  formatIndonesianDate,
  getDurationLabel,
  getTimeHours,
  getWitaClockInfo,
} from "../utils/dateFormatter.js";

const TIMELINE_TICKS = [0, 6, 12, 18, 24];

const SEGMENT_STYLES = {
  scheduled: {
    bar: "bg-amber-500/90 hover:bg-amber-500 border-amber-300 text-amber-950 dark:border-amber-400/50",
    pill: "border-amber-200/90 bg-amber-50/80 text-amber-900 hover:bg-amber-100/80 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-900/50",
    icon: Zap,
  },
  citizen_report: {
    bar: "bg-red-500/90 hover:bg-red-500 border-red-300 text-white dark:border-red-400/50",
    pill: "border-red-200/90 bg-red-50/80 text-red-900 hover:bg-red-100/80 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200 dark:hover:bg-red-900/50",
    icon: Radio,
  },
};

export default function ScheduleTimeline({
  outages,
  nowDate,
  activeOutageId,
  onSelectOutage,
}) {
  const witaClock = getWitaClockInfo(nowDate);
  const groupedByDate = useMemo(() => {
    const groups = new Map();
    for (const item of outages) {
      const dateKey = item.date || "unknown";
      if (!groups.has(dateKey)) {
        groups.set(dateKey, []);
      }
      groups.get(dateKey).push(item);
    }

    return Array.from(groups.entries()).map(([dateKey, items]) => {
      const sorted = [...items].sort((a, b) =>
        String(a.start_time || "").localeCompare(String(b.start_time || ""))
      );

      const laneEndHours = [];
      const itemsWithLane = sorted.map((item) => {
        const startH = getTimeHours(item.start_time);
        const endH = Math.max(startH + 0.5, getTimeHours(item.end_time));
        let laneIndex = laneEndHours.findIndex((lastEnd) => lastEnd <= startH);
        if (laneIndex === -1) {
          laneIndex = laneEndHours.length;
          laneEndHours.push(endH);
        } else {
          laneEndHours[laneIndex] = endH;
        }
        return { item, startH, endH, laneIndex };
      });

      return {
        dateKey,
        dateLabel: formatIndonesianDate(dateKey, sorted[0]?.timezone),
        items: sorted,
        itemsWithLane,
        laneCount: Math.max(1, laneEndHours.length),
      };
    });
  }, [outages]);

  if (outages.length === 0) {
    return null;
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Visualisasi lini masa pemadaman harian WITA"
      className="civic-card flex h-full flex-col justify-between rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4 transition-colors sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950/65 dark:text-amber-300">
            <Clock3 className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--pls-text)] sm:text-base">
              Lini Masa Jadwal Aktif (WITA)
            </h2>
            <p className="text-xs text-[var(--pls-text-muted)]">
              Ketuk rentang waktu untuk menuju rincian jadwal &amp; daftar jalan
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--pls-text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" aria-hidden="true" />
            <span>Terjadwal</span>
          </span>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {groupedByDate.map((group) => {
          const trackHeightPx = group.laneCount * 40 + 4;
          const isTodayGroup = group.dateKey === witaClock.dateIso;
          const nowLeftPct = Math.min(
            100,
            Math.max(0, (witaClock.hoursDecimal / 24) * 100)
          );
          return (
            <div key={group.dateKey} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--pls-text)]">
                  {group.dateLabel}
                </span>
                <span className="font-mono text-[var(--pls-text-subtle)] tabular-nums">
                  {isTodayGroup ? `Sekarang ${witaClock.formattedClock} · ` : ""}
                  {group.items.length} rentang waktu
                </span>
              </div>

              {/* Track 24 jam (Desktop & Tablet) */}
              <div className="hidden sm:block">
                <div
                  style={{ height: `${trackHeightPx}px` }}
                  className="relative overflow-hidden rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] p-1"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 grid grid-cols-4"
                  >
                    <div className="border-r border-[var(--pls-divider)]" />
                    <div className="border-r border-[var(--pls-divider)]" />
                    <div className="border-r border-[var(--pls-divider)]" />
                    <div />
                  </div>

                  {isTodayGroup && (
                    <div
                      aria-hidden="true"
                      title={`Waktu sekarang: ${witaClock.formattedClock}`}
                      style={{ left: `${nowLeftPct}%` }}
                      className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-[var(--pls-brand)]"
                    />
                  )}

                  {group.itemsWithLane.map(({ item, startH, endH, laneIndex }) => {
                    const leftPct = (startH / 24) * 100;
                    const widthPct = Math.min(
                      100 - leftPct,
                      ((endH - startH) / 24) * 100
                    );
                    const style =
                      SEGMENT_STYLES[item.status] || SEGMENT_STYLES.scheduled;
                    const isSelected = activeOutageId === item.id;

                    return (
                      <motion.button
                        key={item.id}
                        type="button"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => onSelectOutage?.(item.id)}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          top: `${laneIndex * 40 + 4}px`,
                          height: "34px",
                        }}
                        title={`${STATUS_CONFIG[item.status]?.label || ""} · ${formatDotTime(item.start_time)}–${formatDotTime(item.end_time)} WITA (${item.areas.length} wilayah)`}
                        className={`absolute flex items-center justify-between gap-1 overflow-hidden rounded-lg border px-2 text-left text-xs font-semibold shadow-xs transition-colors ${style.bar} ${
                          isSelected ? "ring-2 ring-[var(--pls-text)] ring-offset-1" : ""
                        }`}
                      >
                        <span className="truncate font-mono tabular-nums">
                          {formatDotTime(item.start_time)}–
                          {formatDotTime(item.end_time)}
                        </span>
                        <span className="hidden shrink-0 rounded bg-white/40 px-1.5 py-0.5 font-mono text-[10px] tabular-nums md:inline">
                          {item.areas.length} lok.
                        </span>
                      </motion.button>
                    );
                  })}
                </div>

                <div className="mt-1 flex justify-between font-mono text-[11px] text-[var(--pls-text-subtle)] tabular-nums">
                  {TIMELINE_TICKS.map((tick) => (
                    <span key={tick}>{String(tick).padStart(2, "0")}.00</span>
                  ))}
                </div>
              </div>

              {/* Daftar blok waktu interaktif (Mobile) */}
              <div className="grid grid-cols-2 gap-2 sm:hidden">
                {group.items.map((item) => {
                  const style =
                    SEGMENT_STYLES[item.status] || SEGMENT_STYLES.scheduled;
                  const IconComponent = style.icon;
                  const duration = getDurationLabel(
                    item.start_time,
                    item.end_time
                  );
                  const isSelected = activeOutageId === item.id;

                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => onSelectOutage?.(item.id)}
                      className={`flex min-h-[54px] flex-col justify-between rounded-xl border p-3 text-left transition-colors ${style.pill} ${
                        isSelected ? "ring-2 ring-[var(--pls-brand)]" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-xs font-bold tabular-nums">
                          {formatDotTime(item.start_time)}–
                          {formatDotTime(item.end_time)}
                        </span>
                        <IconComponent
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] opacity-85">
                        <span>{duration}</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {item.areas.length} lok.
                        </span>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}
