import { useMemo } from "react";
import { motion } from "motion/react";
import { Radio, Timer } from "lucide-react";
import { getWitaClockInfo, getWitaLiveStatus } from "../utils/dateFormatter.js";
import {
  PlnAreaTileIcon,
  PlnRestoredTileIcon,
  PlnScheduleTileIcon,
} from "./PlnIcons.jsx";

export default function SummaryCards({
  outages = [],
  verifications = [],
  nowDate = new Date(),
  totalAnnouncements,
  scheduledCount,
  completedCount,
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

    for (const item of outages) {
      if (!item || item.status === "completed") continue;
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
    for (const v of verifications) {
      if (v.condition === "power_on") verifPowerOn += 1;
      else verifOutage += 1;
    }

    return {
      activeNowCount,
      upcomingTodayCount,
      todayTotal: activeNowCount + upcomingTodayCount,
      verifTotal: verifications.length,
      verifOutage,
      verifPowerOn,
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
          ? `${liveStats.upcomingTodayCount} akan menyusul hari ini`
          : liveStats.upcomingTodayCount > 0
            ? "Dijadwalkan mulai hari ini"
            : "Tidak ada padam jam ini",
      icon: liveStats.activeNowCount > 0 ? Timer : PlnScheduleTileIcon,
      iconTile:
        liveStats.activeNowCount > 0
          ? "bg-red-50 text-red-600 ring-1 ring-red-200"
          : "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
      isSelected: activeFilter === "scheduled",
      onClick: () =>
        onQuickFilter?.(activeFilter === "scheduled" ? "all" : "scheduled"),
      title: "Saring jadwal pemadaman aktif",
    },
    {
      id: "areas",
      label: "Jadwal & Lokasi Aktif",
      value: hasSearchQuery ? matchedAreasCount : totalAreasCount,
      detail: hasSearchQuery
        ? `Cocok dari ${totalAreasCount} titik`
        : `${scheduledCount} pengumuman aktif · ${totalAnnouncements} total`,
      icon: PlnAreaTileIcon,
      iconTile: "bg-[#007A91]/10 text-[#007A91] ring-1 ring-[#007A91]/20",
      isSelected: false,
      onClick: () => onQuickFilter?.("all"),
      title: "Tampilkan semua pengumuman",
    },
    {
      id: "verifications",
      label: "Verifikasi Warga",
      value: liveStats.verifTotal,
      detail:
        liveStats.verifTotal > 0
          ? `${liveStats.verifOutage} padam · ${liveStats.verifPowerOn} menyala`
          : "Belum ada laporan warga",
      icon: Radio,
      iconTile: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
      isSelected: false,
      onClick: () => onJumpToMap?.(),
      title: "Lihat sebaran verifikasi warga di peta",
    },
    {
      id: "completed",
      label: "Selesai / Pulih",
      value: completedCount,
      detail:
        completedCount > 0
          ? "Riwayat tercatat pulih"
          : "Belum ada riwayat selesai",
      icon: PlnRestoredTileIcon,
      iconTile: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
      isSelected: activeFilter === "completed",
      onClick: () =>
        onQuickFilter?.(activeFilter === "completed" ? "all" : "completed"),
      title: "Lihat pengumuman yang telah selesai",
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
            className={`group flex min-h-[92px] items-start justify-between gap-2.5 rounded-2xl border p-3.5 text-left shadow-xs transition-all sm:p-4 ${
              card.isSelected
                ? "border-[#007A91] bg-white ring-2 ring-[#007A91]/20"
                : "border-slate-200/90 bg-white hover:border-cyan-300 hover:shadow-sm"
            }`}
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-600">
                {card.label}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-[28px]">
                {card.value}
              </p>
              <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500 sm:text-xs">
                {card.detail}
              </p>
            </div>
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105 sm:h-10 sm:w-10 ${card.iconTile}`}
            >
              <IconComponent className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
            </div>
          </motion.button>
        );
      })}
    </section>
  );
}
