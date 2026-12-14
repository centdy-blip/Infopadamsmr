import { useMemo } from "react";
import { motion } from "motion/react";
import { CalendarClock, Radio, Timer } from "lucide-react";
import {
  getTimeHours,
  getWitaClockInfo,
  getWitaLiveStatus,
} from "../utils/dateFormatter.js";
import { getOutageDistrictBreakdown } from "../utils/districtMatcher.js";
import { PlnAreaTileIcon, PlnScheduleTileIcon } from "./PlnIcons.jsx";

export default function SummaryCards({
  outages = [],
  verifications = [],
  nowDate = new Date(),
  scheduledCount,
  totalAreasCount,
  matchedAreasCount,
  hasSearchQuery,
  activeFilter = "all",
  onQuickFilter,
  onJumpToMap,
}) {
  const liveStats = useMemo(() => {
    const clock = getWitaClockInfo(nowDate);
    let activeNowCount = 0;
    let upcomingTodayCount = 0;
    let citizenOutageReports = 0;
    let totalPlannedHours = 0;
    const districtSet = new Set();

    for (const item of outages) {
      if (!item || item.status === "completed") continue;
      if (item.status === "citizen_report") citizenOutageReports += 1;
      const breakdown = getOutageDistrictBreakdown(item);
      for (const distId of breakdown.districtIds) {
        districtSet.add(distId);
      }
      const startH = getTimeHours(item.start_time);
      const endH = getTimeHours(item.end_time);
      const dur = endH >= startH ? endH - startH : 24 - startH + endH;
      if (dur > 0) totalPlannedHours += dur;

      const live = getWitaLiveStatus(
        item.date,
        item.start_time,
        item.end_time,
        item.status,
        nowDate
      );
      if (live.phase === "active") {
        activeNowCount += 1;
      } else if (live.phase === "upcoming" && item.date === clock.dateIso) {
        upcomingTodayCount += 1;
      }
    }

    let verifOutage = 0;
    let verifPowerOn = 0;
    let verifVerified = 0;
    for (const v of verifications) {
      if (!v || v.adminStatus === "rejected") continue;
      if (v.adminStatus === "verified") verifVerified += 1;
      if (v.condition === "power_on") verifPowerOn += 1;
      else verifOutage += 1;
    }

    const totalHoursText = Number.isInteger(totalPlannedHours)
      ? `${totalPlannedHours} jam`
      : `${totalPlannedHours.toFixed(1).replace(".", ",")} jam`;

    return {
      activeNowCount,
      upcomingTodayCount,
      todayTotal: activeNowCount + upcomingTodayCount,
      totalActiveSchedules: outages.length,
      citizenOutageReports,
      districtCount: districtSet.size,
      totalHoursText,
      verifTotal: verifOutage + verifPowerOn,
      verifOutage,
      verifPowerOn,
      verifVerified,
    };
  }, [outages, verifications, nowDate]);

  const cards = [
    {
      id: "live-today",
      label: liveStats.activeNowCount > 0 ? "Sedang Padam" : "Jadwal Hari Ini",
      value:
        liveStats.activeNowCount > 0
          ? liveStats.activeNowCount
          : liveStats.todayTotal,
      detail:
        liveStats.activeNowCount > 0
          ? `${liveStats.upcomingTodayCount} menyusul hari ini`
          : liveStats.upcomingTodayCount > 0
            ? "Pemeliharaan terencana hari ini"
            : "Tidak ada padam jam ini",
      icon: liveStats.activeNowCount > 0 ? Timer : CalendarClock,
      accentClass:
        liveStats.activeNowCount > 0
          ? "text-red-600 bg-red-50 dark:text-red-300 dark:bg-red-950/60"
          : "text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/55",
      isSelected: activeFilter === "scheduled",
      onClick: () =>
        onQuickFilter?.(activeFilter === "scheduled" ? "all" : "scheduled"),
      title: "Saring jadwal pemadaman aktif",
    },
    {
      id: "active-schedules",
      label: "Total Jadwal Aktif",
      value: liveStats.totalActiveSchedules,
      detail:
        liveStats.citizenOutageReports > 0
          ? `${scheduledCount} PLN · ${liveStats.citizenOutageReports} laporan`
          : `${scheduledCount} jadwal · total ${liveStats.totalHoursText}`,
      icon: PlnScheduleTileIcon,
      accentClass:
        "text-[#006B80] bg-cyan-50 dark:text-cyan-300 dark:bg-cyan-950/60",
      isSelected: activeFilter === "all" && liveStats.totalActiveSchedules > 0,
      onClick: () => onQuickFilter?.("all"),
      title: "Tampilkan seluruh pengumuman aktif",
    },
    {
      id: "areas",
      label: "Titik Lokasi Aktif",
      value: hasSearchQuery ? matchedAreasCount : totalAreasCount,
      detail: hasSearchQuery
        ? `Cocok dari ${totalAreasCount} titik`
        : liveStats.districtCount > 0
          ? `Tersebar di ${liveStats.districtCount} kecamatan`
          : `${scheduledCount} pengumuman aktif`,
      icon: PlnAreaTileIcon,
      accentClass:
        "text-[var(--pls-brand)] bg-[var(--pls-brand-soft)]",
      isSelected: false,
      onClick: () => onJumpToMap?.(),
      title: "Lihat sebaran titik lokasi pada peta satelit",
    },
    {
      id: "verifications",
      label: "Verifikasi Warga",
      value: liveStats.verifTotal,
      detail:
        liveStats.verifTotal > 0
          ? liveStats.verifVerified > 0
            ? `${liveStats.verifOutage} padam · ${liveStats.verifVerified} terverifikasi`
            : `${liveStats.verifOutage} padam · ${liveStats.verifPowerOn} menyala`
          : "Belum ada laporan warga",
      icon: Radio,
      accentClass:
        "text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-950/60",
      isSelected: false,
      onClick: () => onJumpToMap?.(),
      title: "Lihat sebaran verifikasi warga di peta",
    },
  ];

  return (
    <section
      aria-label="Ringkasan informasi kelistrikan"
      className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
    >
      {cards.map((card, index) => {
        const IconComponent = card.icon;
        return (
          <motion.button
            key={card.id}
            type="button"
            onClick={card.onClick}
            title={card.title}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.18,
              delay: index * 0.025,
              ease: [0.16, 1, 0.3, 1],
            }}
            className={`civic-card group flex min-h-[88px] items-start justify-between gap-2.5 rounded-2xl border bg-[var(--pls-surface)] p-3.5 text-left transition-all sm:min-h-[98px] sm:p-4 ${
              card.isSelected
                ? "border-[var(--pls-brand)] ring-2 ring-[var(--pls-brand)]/20"
                : "border-[var(--pls-border)] hover:-translate-y-0.5 hover:border-[var(--pls-brand)]/60"
            }`}
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--pls-text-muted)]">
                {card.label}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-[var(--pls-text)] tabular-nums sm:text-[28px]">
                {card.value}
              </p>
              <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--pls-text-subtle)] sm:text-xs">
                {card.detail}
              </p>
            </div>
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105 ${card.accentClass}`}
            >
              <IconComponent className="h-4.5 w-4.5" />
            </div>
          </motion.button>
        );
      })}
    </section>
  );
}
