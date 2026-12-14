import { useMemo } from "react";
import { motion } from "motion/react";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  MapPin,
  PhoneCall,
  Radio,
  Zap,
  ZapOff,
} from "lucide-react";
import { RESTORATION_STAGE_CONFIG } from "../data/outages.js";
import {
  formatDotTime,
  formatIndonesianDate,
  getWitaClockInfo,
  getWitaLiveStatus,
  getWitaRemainingDuration,
} from "../utils/dateFormatter.js";

export default function RealTimeStatusBanner({
  isSyncedFromFirestore,
  nowDate = new Date(),
  outages = [],
  verifications = [],
  onJumpToMap,
  onOpenVerificationModal,
}) {
  const clock = getWitaClockInfo(nowDate);
  const todayFormatted = formatIndonesianDate(clock.dateIso, "Asia/Makassar");

  const situation = useMemo(() => {
    let activeNowCount = 0;
    let activeAreasCount = 0;
    let upcomingTodayCount = 0;
    let upcomingTodayAreas = 0;
    let totalUpcomingAreas = 0;
    let nextHighlight = null;

    const candidates = [];

    for (const item of outages) {
      if (!item || item.status === "completed") continue;
      const live = getWitaLiveStatus(
        item.date,
        item.start_time,
        item.end_time,
        item.status,
        nowDate
      );
      const timing = getWitaRemainingDuration(
        item.date,
        item.start_time,
        item.end_time,
        item.status,
        nowDate
      );
      const areaLen = Array.isArray(item.areas) ? item.areas.length : 0;

      if (live.phase === "active") {
        activeNowCount += 1;
        activeAreasCount += areaLen;
        candidates.push({ item, timing, live, priority: 0 });
      } else if (live.phase === "upcoming" || live.phase === "scheduled") {
        totalUpcomingAreas += areaLen;
        if (item.date === clock.dateIso) {
          upcomingTodayCount += 1;
          upcomingTodayAreas += areaLen;
        }
        candidates.push({
          item,
          timing,
          live,
          priority: item.date === clock.dateIso ? 1 : 2,
        });
      }
    }

    candidates.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return `${a.item.date} ${a.item.start_time}`.localeCompare(
        `${b.item.date} ${b.item.start_time}`
      );
    });

    if (candidates.length > 0) {
      const top = candidates[0];
      const stageMeta =
        top.item.restoration_stage &&
        top.item.restoration_stage !== "restored"
          ? RESTORATION_STAGE_CONFIG[top.item.restoration_stage]
          : null;
      nextHighlight = {
        title: top.item.title,
        dateLabel: formatIndonesianDate(top.item.date, top.item.timezone),
        timeLabel: `${formatDotTime(top.item.start_time)}–${formatDotTime(
          top.item.end_time
        )} WITA`,
        endTimeDot: formatDotTime(top.item.end_time),
        compactTag: top.timing.compactTag,
        progressPct:
          top.live.phase === "active" ? top.live.progressPct : null,
        stageLabel: stageMeta ? stageMeta.label : null,
        areaCount: Array.isArray(top.item.areas) ? top.item.areas.length : 0,
        areaPreview: (top.item.areas || []).slice(0, 3).join(", "),
        extraCount: Math.max(0, (top.item.areas || []).length - 3),
        isActiveNow: top.live.phase === "active",
      };
    }

    let verifPadam = 0;
    let verifMenyala = 0;
    let verifVerified = 0;
    for (const v of verifications) {
      if (!v || v.adminStatus === "rejected") continue;
      if (v.adminStatus === "verified") verifVerified += 1;
      if (v.condition === "power_on") {
        verifMenyala += 1;
      } else {
        verifPadam += 1;
      }
    }

    let headline = "Kelistrikan Samarinda Ilir Terpantau Normal";
    let subline =
      totalUpcomingAreas > 0
        ? `Tidak ada pemadaman aktif pada jam ini. Tersedia jadwal terencana berikutnya untuk ${totalUpcomingAreas} titik wilayah.`
        : "Belum ada jadwal pemadaman aktif pada jam ini. Gunakan Cek Lokasi atau laporkan kondisi bila terjadi padam mendadak.";
    let tone = "calm";

    if (activeNowCount > 0) {
      headline = `${activeNowCount} Pemadaman Sedang Berlangsung`;
      subline = `${activeAreasCount} jalan/kawasan tercatat dalam rentang padam saat ini (${clock.formattedClock}).`;
      tone = "active";
    } else if (upcomingTodayCount > 0) {
      headline = `${upcomingTodayCount} Jadwal Pemeliharaan Hari Ini`;
      subline = `${upcomingTodayAreas} jalan/kawasan dijadwalkan mendapat pemeliharaan pada tanggal ini.`;
      tone = "upcoming";
    }

    return {
      activeNowCount,
      upcomingTodayCount,
      verifPadam,
      verifMenyala,
      verifVerified,
      headline,
      subline,
      tone,
      nextHighlight,
    };
  }, [outages, verifications, nowDate, clock.dateIso, clock.formattedClock]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Ringkasan situasi kelistrikan PLN ULP Samarinda Ilir"
      className="relative overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br from-[var(--pls-hero-from)] via-[var(--pls-hero-via)] to-[var(--pls-hero-to)] p-4 text-white shadow-[0_18px_40px_-14px_rgba(4,43,55,0.46)] transition-colors sm:p-6"
    >
      {/* Aksen garis listrik khas PLN Mobile di tepi atas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#FACC15] via-[#22D3EE] to-[#FACC15] opacity-90"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 h-60 w-60 rounded-full bg-cyan-300/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-amber-300/15 blur-3xl"
      />

      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <div className="flex min-w-0 items-start gap-3 sm:gap-3.5">
          <div
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-white/25 sm:h-11 sm:w-11 ${
              situation.tone === "active"
                ? "bg-red-500 text-white"
                : situation.tone === "upcoming"
                  ? "bg-[#FACC15] text-slate-950"
                  : "bg-emerald-400 text-slate-950"
            }`}
          >
            {situation.tone === "active" ? (
              <ZapOff className="h-5 w-5" aria-hidden="true" />
            ) : situation.tone === "upcoming" ? (
              <Zap className="h-5 w-5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            {/* Baris meta tanpa kotak pill */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-cyan-100">
              <span className="font-semibold text-[#FDE047]">
                PLN ULP Samarinda Ilir
              </span>
              <span className="text-cyan-200/40" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-white/95">
                <Clock className="h-3 w-3 shrink-0 text-[#FDE047]" aria-hidden="true" />
                {todayFormatted} · {clock.formattedClock}
              </span>
              <span className="text-cyan-200/40" aria-hidden="true">·</span>
              <span className="text-cyan-100/90">
                {isSyncedFromFirestore ? "Sinkron Langsung" : "Data Tersimpan"}
              </span>
            </div>

            <h1 className="font-display text-lg font-bold tracking-tight text-white sm:text-[22px]">
              {situation.headline}
            </h1>

            <p className="text-xs leading-relaxed text-cyan-50/90 sm:text-sm">
              {situation.subline}
            </p>

            {/* Sorotan jadwal terdekat / aktif agar pengguna langsung melihat lokasi, progres & perkiraan pulih */}
            {situation.nextHighlight && (
              <div className="pt-1 text-xs text-cyan-50">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-white/15 pt-2">
                  <span className="font-semibold text-[#FDE047]">
                    {situation.nextHighlight.isActiveNow
                      ? "Sedang berlangsung:"
                      : "Jadwal berikutnya:"}
                  </span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {situation.nextHighlight.dateLabel} · {situation.nextHighlight.timeLabel}
                  </span>
                  {situation.nextHighlight.compactTag && (
                    <>
                      <span className="text-cyan-200/40" aria-hidden="true">·</span>
                      <span className="font-mono font-bold text-[#FDE047] tabular-nums">
                        {situation.nextHighlight.compactTag}
                      </span>
                    </>
                  )}
                  {situation.nextHighlight.isActiveNow && (
                    <>
                      <span className="text-cyan-200/40" aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-emerald-200 tabular-nums">
                        Perkiraan pulih {situation.nextHighlight.endTimeDot} WITA
                      </span>
                    </>
                  )}
                  {situation.nextHighlight.stageLabel && (
                    <>
                      <span className="text-cyan-200/40" aria-hidden="true">·</span>
                      <span className="font-semibold text-cyan-100">
                        {situation.nextHighlight.stageLabel}
                      </span>
                    </>
                  )}
                </div>

                {typeof situation.nextHighlight.progressPct === "number" && (
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <div
                      aria-hidden="true"
                      className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20"
                    >
                      <div
                        style={{ width: `${situation.nextHighlight.progressPct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-[#FACC15] to-emerald-300 transition-all"
                      />
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[#FDE047] tabular-nums">
                      {situation.nextHighlight.progressPct}% durasi berlalu
                    </span>
                  </div>
                )}

                {situation.nextHighlight.areaPreview && (
                  <p className="mt-1 truncate text-[11px] text-cyan-100/90 sm:text-xs">
                    Cakupan ({situation.nextHighlight.areaCount} lokasi):{" "}
                    {situation.nextHighlight.areaPreview}
                    {situation.nextHighlight.extraCount > 0
                      ? ` (+${situation.nextHighlight.extraCount} lainnya)`
                      : ""}
                  </p>
                )}
              </div>
            )}

            {(situation.verifPadam > 0 || situation.verifMenyala > 0) && (
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={onJumpToMap}
                  className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#FDE047] underline decoration-[#FDE047]/45 underline-offset-2 hover:text-white"
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Laporan warga di peta: {situation.verifPadam} padam ·{" "}
                    {situation.verifMenyala} menyala
                    {situation.verifVerified > 0
                      ? ` (${situation.verifVerified} terverifikasi admin)`
                      : ""}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Kanal darurat & tindakan cepat warga bergaya PLN Mobile */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center lg:shrink-0 lg:flex-col lg:items-stretch">
          {onOpenVerificationModal && (
            <button
              type="button"
              onClick={() => onOpenVerificationModal(null)}
              className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold whitespace-nowrap text-[#005B6E] shadow-xs transition-colors hover:bg-cyan-50 sm:hidden"
            >
              <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Konfirmasi Padam / Menyala</span>
            </button>
          )}

          <a
            href="tel:0541741531"
            title="Telepon pengaduan PLN Samarinda 24 jam"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#FACC15] px-3.5 py-2 font-mono text-xs font-bold whitespace-nowrap text-slate-950 shadow-xs transition-colors hover:bg-[#FDE047]"
          >
            <PhoneCall className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>0541-741531</span>
          </a>

          <div className="flex items-center gap-2">
            <a
              href="tel:123"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-white/25 bg-white/10 px-3 py-2 font-mono text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-white/20"
            >
              PLN 123
            </a>

            <a
              href="https://whatsapp.com/channel/0029VbD0FDnFi8xfWspaXi46"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-white/20"
            >
              <span>Saluran WA</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
