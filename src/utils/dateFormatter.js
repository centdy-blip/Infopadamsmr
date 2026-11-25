/**
 * Utilitas pemformatan tanggal dan waktu Indonesia pada zona waktu WITA (Asia/Makassar).
 */

const WITA_TIMEZONE = "Asia/Makassar";

const INDONESIAN_DAYS = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

const INDONESIAN_MONTHS = [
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

/**
 * Memformat tanggal ISO (YYYY-MM-DD) menjadi format Indonesia, contoh:
 * "2026-11-17" -> "Selasa, 17 November 2026"
 */
export function formatIndonesianDate(dateString, timeZone = WITA_TIMEZONE) {
  if (!dateString) {
    return "Tanggal belum tersedia";
  }

  // Gunakan tengah hari pada offset +08:00 (WITA) agar tidak tergeser oleh timezone perangkat
  const isoCandidate = /^\d{4}-\d{2}-\d{2}$/.test(dateString)
    ? `${dateString}T12:00:00+08:00`
    : dateString;

  const date = new Date(isoCandidate);
  if (Number.isNaN(date.getTime())) {
    return dateString;
  }

  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone || WITA_TIMEZONE,
      weekday: "short",
      year: "numeric",
      month: "numeric",
      day: "numeric",
    }).formatToParts(date);

    const weekdayMap = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };

    const partValues = Object.fromEntries(
      parts.map((part) => [part.type, part.value])
    );

    const dayName = INDONESIAN_DAYS[weekdayMap[partValues.weekday]];
    const dayNumber = Number(partValues.day);
    const monthName = INDONESIAN_MONTHS[Number(partValues.month) - 1];
    const yearNumber = partValues.year;

    if (dayName && dayNumber && monthName && yearNumber) {
      return `${dayName}, ${dayNumber} ${monthName} ${yearNumber}`;
    }
  } catch {
    // Fallback ke Intl standar bahasa Indonesia jika formatToParts gagal
  }

  return new Intl.DateTimeFormat("id-ID", {
    timeZone: timeZone || WITA_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/**
 * Mengubah format jam "HH:MM" menjadi "HH.MM" sesuai kaidah penulisan waktu Indonesia.
 */
export function formatDotTime(timeString) {
  if (!timeString) return "";
  return String(timeString).trim().replace(":", ".");
}

/**
 * Memformat rentang waktu pemadaman ke format WITA, contoh:
 * ("09:00", "13:00") -> "09.00–13.00 WITA"
 */
export function formatTimeRangeWita(startTime, endTime) {
  if (!startTime && !endTime) {
    return "Waktu belum tersedia";
  }

  const start = formatDotTime(startTime);
  const end = formatDotTime(endTime);

  if (start && end) {
    return `${start}–${end} WITA`;
  }

  return `${start || end} WITA`;
}

/**
 * Memformat timestamp pembaruan terakhir ke zona waktu WITA.
 * Jika null/kosong, mengembalikan "Waktu pembaruan belum tersedia".
 */
export function formatLastUpdated(lastUpdated, timeZone = WITA_TIMEZONE) {
  if (!lastUpdated) {
    return "Waktu pembaruan belum tersedia";
  }

  const date = new Date(lastUpdated);
  if (Number.isNaN(date.getTime())) {
    return "Waktu pembaruan belum tersedia";
  }

  const formattedDate = new Intl.DateTimeFormat("id-ID", {
    timeZone: timeZone || WITA_TIMEZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);

  const formattedTime = new Intl.DateTimeFormat("id-ID", {
    timeZone: timeZone || WITA_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(":", ".");

  return `${formattedDate}, ${formattedTime} WITA`;
}

/**
 * Mengonversi "HH:MM" menjadi angka jam desimal (0..24), contoh "13:30" -> 13.5
 */
export function getTimeHours(timeString) {
  if (!timeString) return 0;
  const match = String(timeString).trim().match(/^(\d{1,2})[.:](\d{2})$/);
  if (!match) return 0;
  const hours = Math.min(24, Math.max(0, Number(match[1])));
  const minutes = Math.min(59, Math.max(0, Number(match[2])));
  return hours + minutes / 60;
}

/**
 * Menghitung durasi rentang waktu dalam format Bahasa Indonesia yang ringkas.
 */
export function getDurationLabel(startTime, endTime) {
  const start = getTimeHours(startTime);
  const end = getTimeHours(endTime);
  const diff = end >= start ? end - start : 24 - start + end;
  if (diff <= 0) return "";
  const hours = Math.floor(diff);
  const minutes = Math.round((diff - hours) * 60);
  if (hours > 0 && minutes > 0) return `${hours} jam ${minutes} menit`;
  if (hours > 0) return `${hours} jam`;
  return `${minutes} menit`;
}

/**
 * Mengembalikan tanggal hari ini pada zona waktu WITA dalam format YYYY-MM-DD.
 */
export function getWitaTodayIso(now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: WITA_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const values = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    if (values.year && values.month && values.day) {
      return `${values.year}-${values.month}-${values.day}`;
    }
  } catch {
    // Fallback offset +08:00
  }
  const witaDate = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return witaDate.toISOString().slice(0, 10);
}

/**
 * Menambah atau mengurangi jumlah hari pada string tanggal ISO YYYY-MM-DD secara aman.
 */
export function addDaysToIsoDate(isoDate, deltaDays) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate || "")) {
    return isoDate || "";
  }
  const [y, m, d] = isoDate.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d + deltaDays);
  return new Date(utc).toISOString().slice(0, 10);
}

const SHORT_INDONESIAN_MONTHS = [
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

/**
 * Memformat "2026-11-17" -> "17 Nov" untuk label sumbu grafik.
 */
export function formatShortDateId(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate || "")) {
    return isoDate || "";
  }
  const [, m, d] = isoDate.split("-").map(Number);
  const monthLabel = SHORT_INDONESIAN_MONTHS[m - 1] || String(m);
  return `${d} ${monthLabel}`;
}

/**
 * Mengembalikan tanggal ISO, menit harian (0..1440), dan jam HH.MM saat ini pada zona WITA.
 */
export function getWitaClockInfo(now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: WITA_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const v = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const hh = Number(v.hour === "24" ? 0 : v.hour);
    const mm = Number(v.minute || 0);
    const dateIso = `${v.year}-${v.month}-${v.day}`;
    const minutesOfDay = hh * 60 + mm;

    return {
      dateIso,
      minutesOfDay,
      hoursDecimal: minutesOfDay / 60,
      formattedClock: `${String(hh).padStart(2, "0")}.${String(mm).padStart(2, "0")} WITA`,
    };
  } catch {
    const witaDate = new Date(now.getTime() + 8 * 60 * 60 * 1000);
    const hh = witaDate.getUTCHours();
    const mm = witaDate.getUTCMinutes();
    const minutesOfDay = hh * 60 + mm;
    return {
      dateIso: witaDate.toISOString().slice(0, 10),
      minutesOfDay,
      hoursDecimal: minutesOfDay / 60,
      formattedClock: `${String(hh).padStart(2, "0")}.${String(mm).padStart(2, "0")} WITA`,
    };
  }
}

export function formatCountdownMinutes(totalMinutes) {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  if (safeMinutes <= 0) return "kurang dari 1 menit";
  const days = Math.floor(safeMinutes / 1440);
  const remAfterDays = safeMinutes % 1440;
  const hours = Math.floor(remAfterDays / 60);
  const minutes = remAfterDays % 60;

  if (days > 0) {
    return hours > 0 ? `${days} hari ${hours} jam` : `${days} hari`;
  }
  if (hours > 0 && minutes > 0) {
    return `${hours} jam ${minutes} menit`;
  }
  if (hours > 0) {
    return `${hours} jam`;
  }
  return `${minutes} menit`;
}

/**
 * Menghitung status real-time & hitung mundur pemadaman berdasarkan waktu WITA sekarang.
 */
export function getWitaLiveStatus(
  dateIso,
  startTime,
  endTime,
  status,
  now = new Date()
) {
  if (status === "completed") {
    return {
      phase: "completed",
      badgeText: "Aliran sudah pulih",
      detailText: "Pemulihan tercatat selesai oleh pengelola",
      progressPct: 100,
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso || "")) {
    return {
      phase: "scheduled",
      badgeText: "Terjadwal",
      detailText: "Mengikuti jadwal resmi PLN WITA",
      progressPct: null,
    };
  }

  const clock = getWitaClockInfo(now);
  const startMinutes = Math.round(getTimeHours(startTime) * 60);
  const rawEndMinutes = Math.round(getTimeHours(endTime) * 60);
  const endMinutes =
    rawEndMinutes > startMinutes ? rawEndMinutes : Math.min(1440, startMinutes + 60);

  const [ty, tm, td] = clock.dateIso.split("-").map(Number);
  const [oy, om, od] = dateIso.split("-").map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const targetUtc = Date.UTC(oy, om - 1, od);
  const dayDiff = Math.round((targetUtc - todayUtc) / 86_400_000);

  if (dayDiff === 0) {
    if (clock.minutesOfDay < startMinutes) {
      const diff = startMinutes - clock.minutesOfDay;
      return {
        phase: "upcoming",
        badgeText: "Akan dimulai",
        detailText: `Mulai padam dalam ${formatCountdownMinutes(diff)}`,
        progressPct: 0,
      };
    }
    if (clock.minutesOfDay < endMinutes) {
      const remaining = endMinutes - clock.minutesOfDay;
      const totalDuration = Math.max(1, endMinutes - startMinutes);
      const elapsed = clock.minutesOfDay - startMinutes;
      return {
        phase: "active",
        badgeText: "Sedang berlangsung",
        detailText: `Estimasi menyala ±${formatCountdownMinutes(remaining)} lagi`,
        progressPct: Math.min(100, Math.max(4, Math.round((elapsed / totalDuration) * 100))),
      };
    }
    return {
      phase: "elapsed",
      badgeText: "Melewati estimasi selesai",
      detailText: "Menunggu pembaruan status pemulihan PLN",
      progressPct: 100,
    };
  }

  if (dayDiff > 0) {
    const minutesUntilStart = dayDiff * 1440 + startMinutes - clock.minutesOfDay;
    if (dayDiff === 1 && minutesUntilStart <= 48 * 60) {
      return {
        phase: "upcoming",
        badgeText: "Jadwal besok",
        detailText: `Mulai dalam ${formatCountdownMinutes(minutesUntilStart)}`,
        progressPct: 0,
      };
    }
    return {
      phase: "upcoming",
      badgeText: `${dayDiff} hari lagi`,
      detailText: `Dijadwalkan mulai pukul ${formatDotTime(startTime)} WITA`,
      progressPct: 0,
    };
  }

  return {
    phase: "past",
    badgeText: "Jadwal telah berlalu",
    detailText: "Rentang tanggal jadwal sudah lewat",
    progressPct: 100,
  };
}

export function formatCompactDuration(totalMinutes) {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe < 1) return "<1m";
  if (safe < 60) return `${safe}m`;
  if (safe < 1440) {
    const hours = Math.floor(safe / 60);
    const minutes = safe % 60;
    return minutes > 0 ? `${hours}j ${minutes}m` : `${hours}j`;
  }
  const days = Math.floor(safe / 1440);
  const hours = Math.floor((safe % 1440) / 60);
  return hours > 0 ? `${days}h ${hours}j` : `${days}h`;
}

/**
 * Menghitung estimasi sisa durasi pemadaman secara dinamis pada zona WITA
 * berdasarkan tanggal, waktu mulai, dan durasi yang ditetapkan (start_time–end_time).
 */
export function getWitaRemainingDuration(
  dateIso,
  startTime,
  endTime,
  status,
  now = new Date()
) {
  if (status === "completed") {
    return {
      phase: "completed",
      totalDurationMinutes: 0,
      remainingMinutes: 0,
      elapsedMinutes: 0,
      overdueMinutes: 0,
      minutesUntilStart: 0,
      remainingRatio: 0,
      elapsedRatio: 1,
      compactTag: "Selesai",
      headline: "Aliran sudah pulih",
      detailText: "Pemadaman dinyatakan selesai oleh pengelola",
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso || "") || !startTime) {
    return {
      phase: "scheduled",
      totalDurationMinutes: 0,
      remainingMinutes: 0,
      elapsedMinutes: 0,
      overdueMinutes: 0,
      minutesUntilStart: 0,
      remainingRatio: 1,
      elapsedRatio: 0,
      compactTag: "Terjadwal",
      headline: "Jadwal resmi PLN",
      detailText: "Menunggu rincian waktu mulai dan selesai",
    };
  }

  const startMinutes = Math.round(getTimeHours(startTime) * 60);
  const rawEndMinutes = endTime
    ? Math.round(getTimeHours(endTime) * 60)
    : startMinutes + 60;
  const totalDurationMinutes =
    rawEndMinutes > startMinutes
      ? rawEndMinutes - startMinutes
      : rawEndMinutes < startMinutes
        ? 1440 - startMinutes + rawEndMinutes
        : 60;

  const [y, m, d] = dateIso.split("-").map(Number);
  const witaMidnightUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0) - 8 * 60 * 60 * 1000;
  const startUtcMs = witaMidnightUtcMs + startMinutes * 60_000;
  const endUtcMs = startUtcMs + totalDurationMinutes * 60_000;
  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  const durationLabel = formatCountdownMinutes(totalDurationMinutes);

  if (nowMs >= startUtcMs && nowMs < endUtcMs) {
    const remainingMs = endUtcMs - nowMs;
    const remainingMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));
    const elapsedMinutes = Math.max(0, Math.floor((nowMs - startUtcMs) / 60_000));
    const remainingRatio = Math.min(
      1,
      Math.max(0, remainingMs / (totalDurationMinutes * 60_000))
    );

    return {
      phase: "active",
      totalDurationMinutes,
      remainingMinutes,
      elapsedMinutes,
      overdueMinutes: 0,
      minutesUntilStart: 0,
      remainingRatio,
      elapsedRatio: 1 - remainingRatio,
      compactTag: `Sisa ${formatCompactDuration(remainingMinutes)}`,
      headline: "Sedang berlangsung",
      detailText: `Estimasi sisa ${formatCountdownMinutes(remainingMinutes)} dari durasi ${durationLabel}`,
    };
  }

  if (nowMs < startUtcMs) {
    const minutesUntilStart = Math.max(
      1,
      Math.ceil((startUtcMs - nowMs) / 60_000)
    );
    const compactStart = formatCompactDuration(minutesUntilStart);
    const compactDur = formatCompactDuration(totalDurationMinutes);

    return {
      phase: "upcoming",
      totalDurationMinutes,
      remainingMinutes: totalDurationMinutes,
      elapsedMinutes: 0,
      overdueMinutes: 0,
      minutesUntilStart,
      remainingRatio: 1,
      elapsedRatio: 0,
      compactTag:
        minutesUntilStart <= 12 * 60
          ? `Mulai ${compactStart} · ${compactDur}`
          : `Durasi ${compactDur}`,
      headline: "Akan berlangsung",
      detailText: `Mulai dalam ${formatCountdownMinutes(minutesUntilStart)} · Durasi terencana ${durationLabel}`,
    };
  }

  const overdueMinutes = Math.max(1, Math.floor((nowMs - endUtcMs) / 60_000));
  return {
    phase: "elapsed",
    totalDurationMinutes,
    remainingMinutes: 0,
    elapsedMinutes: totalDurationMinutes,
    overdueMinutes,
    minutesUntilStart: 0,
    remainingRatio: 0,
    elapsedRatio: 1,
    compactTag:
      overdueMinutes < 24 * 60
        ? `Lewat ${formatCompactDuration(overdueMinutes)}`
        : "Lewat jadwal",
    headline: "Melewati estimasi selesai",
    detailText: `Durasi ${durationLabel} berakhir ${formatCountdownMinutes(overdueMinutes)} lalu`,
  };
}

/**
 * Membandingkan estimasi jam selesai (WITA) dengan waktu realisasi pemulihan aktual.
 */
export function getRestorationVariance(
  dateIso,
  startTime,
  endTime,
  actualRestoredAt
) {
  if (!actualRestoredAt || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso || "") || !endTime) {
    return null;
  }

  const startMinutes = Math.round(getTimeHours(startTime || "00:00") * 60);
  const rawEndMinutes = Math.round(getTimeHours(endTime) * 60);
  const totalDurationMinutes =
    rawEndMinutes > startMinutes
      ? rawEndMinutes - startMinutes
      : rawEndMinutes < startMinutes
        ? 1440 - startMinutes + rawEndMinutes
        : 60;

  const [y, m, d] = dateIso.split("-").map(Number);
  const witaMidnightUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0) - 8 * 60 * 60 * 1000;
  const plannedEndMs = witaMidnightUtcMs + (startMinutes + totalDurationMinutes) * 60_000;

  let actualMs = NaN;
  let actualTimeWita = "";
  const rawStr = String(actualRestoredAt).trim();

  if (/^([01]\d|2[0-4]):[0-5]\d$/.test(rawStr)) {
    const actualMins = Math.round(getTimeHours(rawStr) * 60);
    actualMs = witaMidnightUtcMs + actualMins * 60_000;
    actualTimeWita = `${formatDotTime(rawStr)} WITA`;
  } else {
    const parsed = Date.parse(rawStr);
    if (!Number.isNaN(parsed)) {
      actualMs = parsed;
      const clock = getWitaClockInfo(new Date(parsed));
      actualTimeWita = clock.formattedClock;
    }
  }

  if (!Number.isFinite(actualMs)) return null;

  const diffMinutes = Math.round((actualMs - plannedEndMs) / 60_000);
  if (Math.abs(diffMinutes) > 7 * 1440) {
    return {
      actualTimeWita,
      varianceMinutes: diffMinutes,
      tone: "neutral",
      label: `Pulih tercatat ${actualTimeWita}`,
    };
  }

  if (Math.abs(diffMinutes) <= 5) {
    return {
      actualTimeWita,
      varianceMinutes: 0,
      tone: "ontime",
      label: `Pulih ${actualTimeWita} (sesuai estimasi)`,
    };
  }

  if (diffMinutes < 0) {
    const faster = Math.abs(diffMinutes);
    return {
      actualTimeWita,
      varianceMinutes: diffMinutes,
      tone: "faster",
      label: `Pulih ${actualTimeWita} (${formatCountdownMinutes(faster)} lebih cepat)`,
    };
  }

  return {
    actualTimeWita,
    varianceMinutes: diffMinutes,
    tone: "later",
    label: `Pulih ${actualTimeWita} (+${formatCountdownMinutes(diffMinutes)} dari estimasi)`,
  };
}

/**
 * Mengelompokkan jam mulai pemadaman (WITA) ke dalam 4 slot waktu harian.
 */
export function getWitaHourSlot(startTime) {
  const hour = Math.floor(getTimeHours(startTime)) % 24;
  if (hour < 6) return { id: "00-06", label: "00–06 WITA", desc: "Dini Hari" };
  if (hour < 12) return { id: "06-12", label: "06–12 WITA", desc: "Pagi" };
  if (hour < 18) return { id: "12-18", label: "12–18 WITA", desc: "Siang–Sore" };
  return { id: "18-24", label: "18–24 WITA", desc: "Malam" };
}


