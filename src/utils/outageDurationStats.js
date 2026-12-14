import { INITIAL_OUTAGES, STATUS_CONFIG } from "../data/outages.js";
import { getAreaMarkerCoordinate } from "../services/geocodingService.js";
import {
  formatCountdownMinutes,
  formatIndonesianDate,
  formatShortDateId,
  formatTimeRangeWita,
  getRestorationVariance,
  getTimeHours,
} from "./dateFormatter.js";

/**
 * Menghitung durasi terencana pemadaman dalam menit berdasarkan jam mulai dan jam selesai (WITA).
 */
export function computePlannedDurationMinutes(startTime, endTime) {
  const startMins = Math.round(getTimeHours(startTime || "00:00") * 60);
  const rawEndMins = Math.round(getTimeHours(endTime || "00:00") * 60);
  if (rawEndMins > startMins) return rawEndMins - startMins;
  if (rawEndMins < startMins) return 1440 - startMins + rawEndMins;
  return 60;
}

/**
 * Menghitung durasi aktual (menit) apabila admin mencatat jam/waktu realisasi listrik pulih.
 */
export function computeActualDurationMinutes(outage) {
  const plannedMinutes = computePlannedDurationMinutes(
    outage?.start_time,
    outage?.end_time
  );
  if (!outage?.actual_restored_at || !/^\d{4}-\d{2}-\d{2}$/.test(outage?.date || "")) {
    return outage?.status === "completed" ? plannedMinutes : null;
  }

  const variance = getRestorationVariance(
    outage.date,
    outage.start_time,
    outage.end_time,
    outage.actual_restored_at
  );
  if (!variance) {
    return outage?.status === "completed" ? plannedMinutes : null;
  }

  // Abaikan selisih ekstrem (> 3 hari) karena penandaan selesai massal hari berikutnya
  if (Math.abs(variance.varianceMinutes) > 3 * 1440) {
    return plannedMinutes;
  }

  return Math.max(15, plannedMinutes + variance.varianceMinutes);
}

export function formatMinutesReadable(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  if (mins === 0) return "0 menit";
  return formatCountdownMinutes(mins);
}

/**
 * Menggabungkan catatan riwayat awal aplikasi dibangun (INITIAL_OUTAGES sejak 17 Nov 2026)
 * dengan dokumen live Firestore agar history durasi lengkap sejak hari pertama aplikasi dirilis.
 */
export function buildAdminOutageHistory(firestoreOutages = [], isSyncedFromFirestore = false) {
  const byId = new Map();

  // Baseline awal aplikasi dibangun (17–19 Nov 2026)
  for (const seed of INITIAL_OUTAGES) {
    const areaPins = (seed.areas || [])
      .map((area) => getAreaMarkerCoordinate(area))
      .filter(Boolean);
    byId.set(seed.id, {
      ...seed,
      areaPins,
      sourceOrigin: "baseline",
    });
  }

  // Dokumen Firestore menimpa baseline jika ID sama, atau menambah entri baru
  if (Array.isArray(firestoreOutages)) {
    for (const item of firestoreOutages) {
      if (!item || !item.id) continue;
      byId.set(item.id, {
        ...item,
        sourceOrigin: isSyncedFromFirestore ? "firestore" : "cached",
      });
    }
  }

  const merged = Array.from(byId.values()).map((item) => {
    const plannedMinutes = computePlannedDurationMinutes(
      item.start_time,
      item.end_time
    );
    const actualMinutes = computeActualDurationMinutes(item);
    const effectiveMinutes = actualMinutes ?? plannedMinutes;
    const variance =
      item.status === "completed"
        ? getRestorationVariance(
            item.date,
            item.start_time,
            item.end_time,
            item.actual_restored_at
          )
        : null;

    return {
      ...item,
      plannedMinutes,
      actualMinutes,
      effectiveMinutes,
      plannedHours: Number((plannedMinutes / 60).toFixed(2)),
      actualHours:
        actualMinutes !== null ? Number((actualMinutes / 60).toFixed(2)) : null,
      effectiveHours: Number((effectiveMinutes / 60).toFixed(2)),
      variance,
      formattedDate: formatIndonesianDate(item.date, item.timezone),
      shortDate: formatShortDateId(item.date),
      formattedTime: formatTimeRangeWita(item.start_time, item.end_time),
      statusLabel: STATUS_CONFIG[item.status]?.label || item.status,
      areasCount: Array.isArray(item.areas) ? item.areas.length : 0,
    };
  });

  merged.sort((a, b) => {
    if (a.date !== b.date) {
      return String(b.date || "").localeCompare(String(a.date || ""));
    }
    return String(b.start_time || "").localeCompare(String(a.start_time || ""));
  });

  return merged;
}

/**
 * Menghitung KPI & seri grafik Recharts untuk riwayat lama durasi pemadaman sejak awal aplikasi dibangun.
 */
export function summarizeOutageDurationHistory(historyRecords = []) {
  const totalIncidents = historyRecords.length;
  let completedIncidents = 0;
  let activeIncidents = 0;
  let citizenIncidents = 0;
  let totalPlannedMinutes = 0;
  let totalEffectiveMinutes = 0;
  let longestRecord = null;
  let earliestDate = null;
  let latestDate = null;

  const byDateMap = new Map();

  for (const rec of historyRecords) {
    if (rec.status === "completed") completedIncidents += 1;
    else activeIncidents += 1;
    if (rec.status === "citizen_report") citizenIncidents += 1;

    totalPlannedMinutes += rec.plannedMinutes || 0;
    totalEffectiveMinutes += rec.effectiveMinutes || 0;

    if (
      !longestRecord ||
      (rec.effectiveMinutes || 0) > (longestRecord.effectiveMinutes || 0)
    ) {
      longestRecord = rec;
    }

    if (rec.date) {
      if (!earliestDate || rec.date < earliestDate) earliestDate = rec.date;
      if (!latestDate || rec.date > latestDate) latestDate = rec.date;

      if (!byDateMap.has(rec.date)) {
        byDateMap.set(rec.date, {
          date: rec.date,
          dateLabel: formatShortDateId(rec.date),
          plannedMinutes: 0,
          actualMinutes: 0,
          incidentsCount: 0,
          areasCount: 0,
        });
      }
      const bucket = byDateMap.get(rec.date);
      bucket.plannedMinutes += rec.plannedMinutes || 0;
      bucket.actualMinutes += rec.effectiveMinutes || 0;
      bucket.incidentsCount += 1;
      bucket.areasCount += rec.areasCount || 0;
    }
  }

  const chartSeries = Array.from(byDateMap.values())
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((entry) => ({
      date: entry.date,
      dateLabel: entry.dateLabel,
      plannedHours: Number((entry.plannedMinutes / 60).toFixed(2)),
      actualHours: Number((entry.actualMinutes / 60).toFixed(2)),
      incidentsCount: entry.incidentsCount,
      areasCount: entry.areasCount,
    }));

  const avgMinutes =
    totalIncidents > 0 ? Math.round(totalEffectiveMinutes / totalIncidents) : 0;

  return {
    totalIncidents,
    completedIncidents,
    activeIncidents,
    citizenIncidents,
    totalPlannedHours: Number((totalPlannedMinutes / 60).toFixed(1)),
    totalEffectiveHours: Number((totalEffectiveMinutes / 60).toFixed(1)),
    avgDurationMinutes: avgMinutes,
    avgDurationLabel: formatMinutesReadable(avgMinutes),
    longestRecord,
    earliestDate,
    latestDate,
    chartSeries,
  };
}
