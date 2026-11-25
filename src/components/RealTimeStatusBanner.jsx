import { useMemo } from "react";
import { motion } from "motion/react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  PhoneCall,
  Radio,
  Zap,
  ZapOff,
} from "lucide-react";
import {
  formatIndonesianDate,
  getWitaClockInfo,
  getWitaLiveStatus,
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

    for (const item of outages) {
      if (!item || item.status === "completed") continue;
      const live = getWitaLiveStatus(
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
      } else if (live.phase === "upcoming" && item.date === clock.dateIso) {
        upcomingTodayCount += 1;
        upcomingTodayAreas += areaLen;
      }
    }

    let verifPadam = 0;
    let verifMenyala = 0;
    for (const v of verifications) {
      if (v.condition === "power_on") {
        verifMenyala += 1;
      } else {
        verifPadam += 1;
      }
    }

    let headline = "Kondisi Kelistrikan Samarinda Terpantau Normal";
    let subline =
      "Belum ada jadwal pemadaman aktif pada jam ini. Tetap cek jadwal terdekat di bawah.";
    let tone = "calm";

    if (activeNowCount > 0) {
      headline = `${activeNowCount} jadwal pemadaman sedang berlangsung`;
      subline = `${activeAreasCount} wilayah tercatat terdampak saat ini (${clock.formattedClock}).`;
      tone = "active";
    } else if (upcomingTodayCount > 0) {
      headline = `${upcomingTodayCount} jadwal terencana hari ini`;
      subline = `${upcomingTodayAreas} jalan/perumahan dijadwalkan pemeliharaan pada tanggal ini.`;
      tone = "upcoming";
    }

    return {
      activeNowCount,
      upcomingTodayCount,
      verifPadam,
      verifMenyala,
      headline,
      subline,
      tone,
    };
  }, [outages, verifications, nowDate, clock.dateIso, clock.formattedClock]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Ringkasan situasi kelistrikan Samarinda saat ini"
      className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#005163] via-[#007087] to-[#008EA8] px-4 py-3.5 text-white shadow-[0_8px_24px_rgba(0,91,110,0.16)] sm:px-5 sm:py-4"
    >
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs ring-1 ring-white/25 ${
              situation.tone === "active"
                ? "bg-amber-400 text-slate-950"
                : situation.tone === "upcoming"
                  ? "bg-amber-300 text-slate-950"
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

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="font-mono tabular-nums">
                  {todayFormatted} · {clock.formattedClock}
                </span>
              </span>
              <span className="text-cyan-200/50" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium text-cyan-100">
                {isSyncedFromFirestore ? "Sinkron Real-Time" : "Arsip Lokal"}
              </span>
            </div>

            <h2 className="text-base font-bold tracking-tight text-white sm:text-lg">
              {situation.headline}
            </h2>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-cyan-50/95">
              <span>{situation.subline}</span>
              {(situation.verifPadam > 0 || situation.verifMenyala > 0) && (
                <>
                  <span className="text-cyan-200/50" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={onJumpToMap}
                    className="inline-flex items-center gap-1 font-mono font-semibold text-amber-200 underline decoration-amber-200/50 underline-offset-2 hover:text-white"
                  >
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      Warga: {situation.verifPadam} padam, {situation.verifMenyala}{" "}
                      menyala
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Kanal resmi & tindakan cepat warga */}
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          {onOpenVerificationModal && (
            <button
              type="button"
              onClick={() => onOpenVerificationModal(null)}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold whitespace-nowrap text-[#005B6E] shadow-xs transition-colors hover:bg-cyan-50 sm:hidden"
            >
              <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Konfirmasi Padam / Menyala</span>
            </button>
          )}

          <a
            href="https://whatsapp.com/channel/0029VbD0FDnFi8xfWspaXi46"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-white/20"
          >
            <span>Saluran WA PLN</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>

          <a
            href="tel:0541741531"
            title="Telepon pengaduan PLN Samarinda 24 jam"
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-1.5 font-mono text-xs font-bold whitespace-nowrap text-slate-950 shadow-xs transition-colors hover:bg-amber-300"
          >
            <PhoneCall className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>0541-741531</span>
          </a>

          <a
            href="tel:123"
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 font-mono text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-white/20"
          >
            PLN 123
          </a>
        </div>
      </div>
    </motion.section>
  );
}
