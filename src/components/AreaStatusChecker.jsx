import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  LocateFixed,
  MapPin,
  Radio,
  Search,
  Star,
  X,
} from "lucide-react";
import { haversineDistanceKm } from "../data/outages.js";
import { getAreaMarkerCoordinate } from "../services/geocodingService.js";
import { isWithinSamarindaBounds } from "../services/verificationService.js";
import {
  formatIndonesianDate,
  formatTimeRangeWita,
  getWitaLiveStatus,
  getWitaRemainingDuration,
} from "../utils/dateFormatter.js";

function formatDistLabel(km) {
  if (!Number.isFinite(km)) return "";
  if (km < 1) return `${Math.max(20, Math.round(km * 1000))} m`;
  return `${km.toFixed(1).replace(".", ",")} km`;
}

export default function AreaStatusChecker({
  outages = [],
  verifications = [],
  nowDate = new Date(),
  favoriteAreas = [],
  onAddFavoriteArea,
  onFocusPin,
  onOpenVerificationModal,
}) {
  const [queryText, setQueryText] = useState("");
  const [gpsPoint, setGpsPoint] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState("");

  function handleCheckGps() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("Perangkat atau browser Anda belum mendukung fitur GPS.");
      return;
    }
    setGpsLoading(true);
    setGpsError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude);
        const lng = Number(pos.coords.longitude);
        if (!isWithinSamarindaBounds(lat, lng)) {
          setGpsError(
            "Koordinat GPS Anda berada di luar Samarinda & sekitarnya. Ketik nama jalan secara manual untuk mengecek."
          );
          setGpsLoading(false);
          return;
        }
        setGpsPoint({ lat, lng });
        setQueryText("");
        setGpsLoading(false);
      },
      () => {
        setGpsError(
          "Tidak dapat mengakses GPS. Izinkan akses lokasi atau ketik nama jalan di kolom sebelah."
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
    );
  }

  const evaluation = useMemo(() => {
    const cleanQuery = queryText.trim().toLowerCase();
    if (!cleanQuery && !gpsPoint) return null;

    const activeOutages = outages.filter((item) => item && item.status !== "completed");
    const matchedEntries = [];

    for (const outage of activeOutages) {
      const areas = Array.isArray(outage.areas) ? outage.areas : [];
      const existingByName = new Map(
        (Array.isArray(outage.areaPins) ? outage.areaPins : [])
          .filter((p) => p && p.name)
          .map((p) => [p.name, p])
      );

      let matchedArea = "";
      let distanceKm = Infinity;
      let matchedPinKey = null;

      if (gpsPoint) {
        for (const area of areas) {
          const pin = getAreaMarkerCoordinate(area, existingByName.get(area) || null);
          if (!pin || pin.isInitialCenterMarker) continue;
          const dist = haversineDistanceKm(gpsPoint.lat, gpsPoint.lng, pin.lat, pin.lng);
          if (dist <= 1.6 && dist < distanceKm) {
            distanceKm = dist;
            matchedArea = area;
            matchedPinKey = `${outage.id}::${area}`;
          }
        }
      } else if (cleanQuery.length >= 2) {
        const foundArea = areas.find((area) =>
          area.toLowerCase().includes(cleanQuery)
        );
        if (foundArea) {
          matchedArea = foundArea;
          const pin = getAreaMarkerCoordinate(
            foundArea,
            existingByName.get(foundArea) || null
          );
          if (pin) matchedPinKey = `${outage.id}::${foundArea}`;
        }
      }

      if (matchedArea) {
        const live = getWitaLiveStatus(
          outage.date,
          outage.start_time,
          outage.end_time,
          outage.status,
          nowDate
        );
        const timing = getWitaRemainingDuration(
          outage.date,
          outage.start_time,
          outage.end_time,
          outage.status,
          nowDate
        );
        matchedEntries.push({
          outage,
          matchedArea,
          distanceKm,
          matchedPinKey,
          live,
          timing,
        });
      }
    }

    // Prioritaskan yang sedang padam saat ini, lalu yang terdekat waktunya
    const phasePriority = { active: 0, elapsed: 1, upcoming: 2, scheduled: 3, past: 4 };
    matchedEntries.sort((a, b) => {
      const pa = phasePriority[a.live.phase] ?? 9;
      const pb = phasePriority[b.live.phase] ?? 9;
      if (pa !== pb) return pa - pb;
      if (Number.isFinite(a.distanceKm) || Number.isFinite(b.distanceKm)) {
        return a.distanceKm - b.distanceKm;
      }
      return String(a.outage.date).localeCompare(String(b.outage.date));
    });

    // Cek juga laporan warga terbaru (<= 1.6 km atau cocok kata kunci)
    const nowMs = nowDate instanceof Date ? nowDate.getTime() : Date.now();
    const recentVerifications = (Array.isArray(verifications) ? verifications : []).filter(
      (v) => {
        if (!v) return false;
        const ts = Date.parse(v.updatedAtIso || v.createdAtIso || "");
        if (!Number.isNaN(ts) && nowMs - ts > 18 * 60 * 60 * 1000) return false;
        if (gpsPoint) {
          return haversineDistanceKm(gpsPoint.lat, gpsPoint.lng, v.lat, v.lng) <= 1.6;
        }
        return (
          String(v.areaName || "").toLowerCase().includes(cleanQuery) ||
          String(v.district || "").toLowerCase().includes(cleanQuery)
        );
      }
    );

    const citizenOutageCount = recentVerifications.filter(
      (v) => v.condition !== "power_on"
    ).length;
    const citizenPowerOnCount = recentVerifications.filter(
      (v) => v.condition === "power_on"
    ).length;

    const primary = matchedEntries[0] || null;
    let verdictTone = "safe";
    if (primary) {
      verdictTone =
        primary.live.phase === "active" || primary.live.phase === "elapsed"
          ? "active"
          : "upcoming";
    } else if (citizenOutageCount > citizenPowerOnCount) {
      verdictTone = "citizen_outage";
    }

    return {
      mode: gpsPoint ? "gps" : "text",
      label: gpsPoint
        ? `Sekitar GPS (${gpsPoint.lat.toFixed(4)}, ${gpsPoint.lng.toFixed(4)})`
        : queryText.trim(),
      primary,
      totalMatches: matchedEntries.length,
      verdictTone,
      citizenOutageCount,
      citizenPowerOnCount,
    };
  }, [queryText, gpsPoint, outages, verifications, nowDate]);

  const suggestedAreaName =
    evaluation?.primary?.matchedArea ||
    (evaluation?.mode === "text" ? queryText.trim() : "");

  const alreadyFavorited = Boolean(
    suggestedAreaName &&
      favoriteAreas.some(
        (fav) => fav.toLowerCase() === suggestedAreaName.toLowerCase()
      )
  );

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Cek cepat status listrik di lokasi saya"
      className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-slate-900">
            Cek Cepat: Apakah Lokasi Saya Terdampak?
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Ketik nama jalan/perumahan atau cek otomatis dalam radius 1,6 km dari GPS Anda
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-[230px] flex-1 sm:w-64">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="quick-area-status-input" className="sr-only">
              Cek nama jalan atau perumahan Anda
            </label>
            <input
              id="quick-area-status-input"
              type="text"
              value={queryText}
              onChange={(e) => {
                setQueryText(e.target.value);
                if (gpsPoint) setGpsPoint(null);
                if (gpsError) setGpsError("");
              }}
              placeholder="Cek cepat jalan/perumahan..."
              className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pr-8 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#007A91] focus:bg-white focus:outline-none sm:text-sm"
            />
            {(queryText || gpsPoint) && (
              <button
                type="button"
                onClick={() => {
                  setQueryText("");
                  setGpsPoint(null);
                  setGpsError("");
                }}
                aria-label="Bersihkan cek lokasi"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-800"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleCheckGps}
            disabled={gpsLoading}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition-all hover:from-[#005B6E] hover:to-[#007A91] disabled:opacity-60"
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{gpsLoading ? "Mendeteksi GPS..." : "Cek via GPS Saya"}</span>
          </button>
        </div>
      </div>

      {gpsError && (
        <p role="alert" className="mt-2.5 text-xs font-medium text-amber-800">
          {gpsError}
        </p>
      )}

      {evaluation && (
        <div
          className={`mt-3 flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
            evaluation.verdictTone === "active" ||
            evaluation.verdictTone === "citizen_outage"
              ? "border-red-200 bg-red-50/75"
              : evaluation.verdictTone === "upcoming"
                ? "border-amber-200 bg-amber-50/75"
                : "border-emerald-200 bg-emerald-50/70"
          }`}
        >
          <div className="flex min-w-0 items-start gap-2.5">
            {evaluation.verdictTone === "active" ||
            evaluation.verdictTone === "citizen_outage" ? (
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
                aria-hidden="true"
              />
            ) : evaluation.verdictTone === "upcoming" ? (
              <Clock
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
            )}

            <div className="min-w-0 space-y-0.5 text-xs">
              {evaluation.primary ? (
                <>
                  <p className="font-bold text-slate-900">
                    {evaluation.verdictTone === "active"
                      ? `Sedang Padam — ${evaluation.primary.matchedArea}`
                      : `Masuk Jadwal Pemadaman — ${evaluation.primary.matchedArea}`}
                    {Number.isFinite(evaluation.primary.distanceKm) && (
                      <span className="ml-1.5 font-mono font-semibold text-slate-600 tabular-nums">
                        ({formatDistLabel(evaluation.primary.distanceKm)} dari GPS)
                      </span>
                    )}
                  </p>
                  <p className="text-slate-700">
                    <span className="font-mono font-semibold tabular-nums">
                      {formatIndonesianDate(
                        evaluation.primary.outage.date,
                        evaluation.primary.outage.timezone
                      )}{" "}
                      ·{" "}
                      {formatTimeRangeWita(
                        evaluation.primary.outage.start_time,
                        evaluation.primary.outage.end_time
                      )}
                    </span>{" "}
                    — {evaluation.primary.timing.detailText}
                  </p>
                </>
              ) : evaluation.verdictTone === "citizen_outage" ? (
                <>
                  <p className="font-bold text-red-900">
                    Terdeteksi Laporan Padam Warga di Sekitar Lokasi
                  </p>
                  <p className="text-red-800">
                    Tidak ada jadwal PLN terjadwal, namun {evaluation.citizenOutageCount}{" "}
                    laporan warga di radius lokasi menyebut listrik padam.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-bold text-emerald-950">
                    Aman — Tidak Ada Jadwal Pemadaman Aktif ({evaluation.label})
                  </p>
                  <p className="text-emerald-800">
                    Tidak ditemukan jadwal aktif PLN maupun gangguan sekitar lokasi ini saat ini.
                  </p>
                </>
              )}

              {(evaluation.citizenOutageCount > 0 ||
                evaluation.citizenPowerOnCount > 0) && (
                <p className="font-mono text-[11px] font-medium text-slate-600 tabular-nums">
                  Verifikasi warga sekitar: {evaluation.citizenOutageCount} lapor padam ·{" "}
                  {evaluation.citizenPowerOnCount} masih menyala
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {evaluation.primary?.matchedPinKey && onFocusPin && (
              <button
                type="button"
                onClick={() => onFocusPin(evaluation.primary.matchedPinKey)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <MapPin className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
                <span>Lihat di Peta</span>
              </button>
            )}

            {suggestedAreaName &&
              suggestedAreaName.length >= 2 &&
              !alreadyFavorited &&
              favoriteAreas.length < 5 &&
              onAddFavoriteArea && (
                <button
                  type="button"
                  onClick={() => onAddFavoriteArea(suggestedAreaName)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-50"
                >
                  <Star className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                  <span>Pantau Lokasi Ini</span>
                </button>
              )}

            {onOpenVerificationModal && (
              <button
                type="button"
                onClick={() =>
                  onOpenVerificationModal({
                    areaName: suggestedAreaName || "",
                    lat: gpsPoint?.lat,
                    lng: gpsPoint?.lng,
                  })
                }
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-cyan-300 bg-white px-2.5 py-1 text-xs font-semibold text-cyan-950 hover:bg-cyan-50"
              >
                <Radio className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
                <span>Konfirmasi Kondisi</span>
              </button>
            )}
          </div>
        </div>
      )}
    </motion.section>
  );
}
