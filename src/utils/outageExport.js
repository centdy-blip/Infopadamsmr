import { STATUS_CONFIG } from "../data/outages.js";
import {
  formatIndonesianDate,
  formatLastUpdated,
  formatTimeRangeWita,
  getWitaTodayIso,
} from "./dateFormatter.js";

function escapeCsvCell(value) {
  let str = String(value ?? "").replace(/\r?\n/g, " ");
  if (/^[\t\r ]*[=+\-@|]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",;\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Mengekspor seluruh daftar riwayat pemadaman ke file CSV UTF-8 BOM (kompatibel Microsoft Excel).
 */
export function exportOutagesToCsv(outages) {
  if (!Array.isArray(outages) || outages.length === 0) {
    return false;
  }

  const headers = [
    "ID",
    "Judul",
    "Status",
    "Unit PLN",
    "Tanggal",
    "Jam Mulai (WITA)",
    "Jam Selesai (WITA)",
    "Jumlah Lokasi",
    "Wilayah Terdampak",
    "Keterangan",
    "Imbauan",
    "Sumber",
    "Pembaruan Terakhir",
  ];

  const rows = outages.map((item) => {
    const statusLabel = STATUS_CONFIG[item.status]?.label || item.status || "";
    const areas = Array.isArray(item.areas) ? item.areas : [];
    return [
      item.id || "",
      item.title || "",
      statusLabel,
      item.unit || "",
      item.date || "",
      item.start_time || "",
      item.end_time || "",
      areas.length,
      areas.join("; "),
      item.reason || "",
      item.advisory || "",
      item.source_label || "",
      formatLastUpdated(item.last_updated, item.timezone),
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  const csvContent = `\uFEFF${headers.map(escapeCsvCell).join(",")}\n${rows.join("\n")}`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `rekap-pemadaman-samarinda-${getWitaTodayIso()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Membuat dan mengunduh kartu gambar PNG ringkasan jadwal siap bagikan ke WhatsApp.
 */
export function downloadOutagePosterCard(outage) {
  if (!outage) return false;

  const width = 1080;
  const paddingX = 64;
  const contentWidth = width - paddingX * 2;
  const areas = Array.isArray(outage.areas) ? outage.areas : [];
  const maxVisibleAreas = 14;
  const displayedAreas = areas.slice(0, maxVisibleAreas);
  const extraAreasCount = Math.max(0, areas.length - maxVisibleAreas);

  // Gunakan canvas sementara untuk mengukur tinggi teks dinamis
  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d");
  if (!mCtx) return false;

  mCtx.font = "700 40px 'Plus Jakarta Sans', system-ui, sans-serif";
  const titleLines = wrapCanvasText(mCtx, outage.title || "Info Pemadaman", contentWidth);

  mCtx.font = "500 26px 'Plus Jakarta Sans', system-ui, sans-serif";
  const areaLineCount = displayedAreas.reduce((sum, area, idx) => {
    const lines = wrapCanvasText(
      mCtx,
      `${String(idx + 1).padStart(2, "0")}. ${area}`,
      contentWidth - 48
    );
    return sum + lines.length;
  }, 0);

  const height = Math.max(
    1140,
    540 + titleLines.length * 52 + areaLineCount * 38 + (extraAreasCount > 0 ? 48 : 0) + 210
  );

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  // Latar belakang lembut
  ctx.fillStyle = "#EEF6F9";
  ctx.fillRect(0, 0, width, height);

  // Header gradien PLN Mobile
  const headerGrad = ctx.createLinearGradient(0, 0, width, 240);
  headerGrad.addColorStop(0, "#00596E");
  headerGrad.addColorStop(0.55, "#007B93");
  headerGrad.addColorStop(1, "#00A4BF");
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, width, 236);

  // Lencana petir
  drawRoundedRect(ctx, paddingX, 48, 72, 72, 18);
  ctx.fillStyle = "#FACC15";
  ctx.fill();
  ctx.fillStyle = "#0F172A";
  ctx.beginPath();
  ctx.moveTo(paddingX + 41, 61);
  ctx.lineTo(paddingX + 20, 89);
  ctx.lineTo(paddingX + 35, 89);
  ctx.lineTo(paddingX + 31, 108);
  ctx.lineTo(paddingX + 52, 80);
  ctx.lineTo(paddingX + 37, 80);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 34px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("Pantau Listrik Samarinda", paddingX + 94, 86);
  ctx.fillStyle = "#CFFAFE";
  ctx.font = "500 22px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("Info Pemadaman & Pemetaan Wilayah (WITA)", paddingX + 94, 120);

  // Status baris header
  const isCompleted = outage.status === "completed";
  const statusLabel =
    STATUS_CONFIG[outage.status]?.label || "Pemadaman terjadwal";
  drawRoundedRect(ctx, paddingX, 156, 360, 48, 12);
  ctx.fillStyle = isCompleted ? "#10B981" : "#F59E0B";
  ctx.fill();
  ctx.fillStyle = isCompleted ? "#FFFFFF" : "#0F172A";
  ctx.font = "700 22px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(statusLabel.toUpperCase(), paddingX + 22, 188);

  // Kartu utama
  const cardTop = 264;
  const cardHeight = height - cardTop - 150;
  drawRoundedRect(ctx, paddingX - 16, cardTop, contentWidth + 32, cardHeight, 28);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#BAE6FD";
  ctx.lineWidth = 2;
  ctx.stroke();

  let cursorY = cardTop + 56;
  ctx.fillStyle = "#0F172A";
  ctx.font = "700 40px 'Plus Jakarta Sans', system-ui, sans-serif";
  for (const line of titleLines) {
    ctx.fillText(line, paddingX + 16, cursorY);
    cursorY += 52;
  }

  cursorY += 12;
  // Blok info tanggal, waktu, unit
  drawRoundedRect(ctx, paddingX + 16, cursorY, contentWidth - 32, 178, 18);
  ctx.fillStyle = "#F0F9FF";
  ctx.fill();

  ctx.fillStyle = "#0369A1";
  ctx.font = "600 20px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("TANGGAL", paddingX + 42, cursorY + 38);
  ctx.fillText("ESTIMASI WAKTU", paddingX + 510, cursorY + 38);

  ctx.fillStyle = "#0F172A";
  ctx.font = "700 26px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(
    formatIndonesianDate(outage.date, outage.timezone),
    paddingX + 42,
    cursorY + 76
  );
  ctx.fillText(
    formatTimeRangeWita(outage.start_time, outage.end_time),
    paddingX + 510,
    cursorY + 76
  );

  ctx.fillStyle = "#0369A1";
  ctx.font = "600 20px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("UNIT PLN", paddingX + 42, cursorY + 122);
  ctx.fillStyle = "#334155";
  ctx.font = "600 24px 'Plus Jakarta Sans', system-ui, sans-serif";
  const unitLines = wrapCanvasText(
    ctx,
    outage.unit || "PLN ULP Samarinda Ilir",
    contentWidth - 88
  );
  ctx.fillText(unitLines[0] || "", paddingX + 42, cursorY + 156);

  cursorY += 224;
  ctx.fillStyle = "#0F172A";
  ctx.font = "700 28px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(`Wilayah Terdampak (${areas.length} lokasi)`, paddingX + 16, cursorY);
  cursorY += 42;

  ctx.fillStyle = "#334155";
  ctx.font = "500 25px 'Plus Jakarta Sans', system-ui, sans-serif";
  for (let i = 0; i < displayedAreas.length; i += 1) {
    const label = `${String(i + 1).padStart(2, "0")}. ${displayedAreas[i]}`;
    const lines = wrapCanvasText(ctx, label, contentWidth - 48);
    for (const line of lines) {
      ctx.fillText(line, paddingX + 20, cursorY);
      cursorY += 38;
    }
  }

  if (extraAreasCount > 0) {
    ctx.fillStyle = "#007A91";
    ctx.font = "600 24px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(
      `+ ${extraAreasCount} wilayah lainnya (lihat daftar lengkap di aplikasi)`,
      paddingX + 20,
      cursorY + 8
    );
  }

  // Footer info pengaduan
  ctx.fillStyle = "#0F172A";
  ctx.font = "700 24px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("Pengaduan PLN Samarinda: 0541-741531 / PLN 123", paddingX, height - 82);
  ctx.fillStyle = "#475569";
  ctx.font = "500 20px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(
    "Jadwal dapat berubah sewaktu-waktu sesuai kondisi sistem kelistrikan.",
    paddingX,
    height - 46
  );

  const dataUrl = canvas.toDataURL("image/png");
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = `info-listrik-${outage.date || "samarinda"}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}

function escapeIcsText(value) {
  return String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function formatIcsUtcStamp(ms) {
  const iso = new Date(ms).toISOString();
  return iso.replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function parseStartEndUtcMs(dateIso, startTime, endTime) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso || "")) return null;
  const [y, m, d] = dateIso.split("-").map(Number);
  const startMatch = String(startTime || "09:00").match(/^(\d{1,2})[.:](\d{2})$/);
  const endMatch = String(endTime || "13:00").match(/^(\d{1,2})[.:](\d{2})$/);
  const sH = startMatch ? Number(startMatch[1]) : 9;
  const sM = startMatch ? Number(startMatch[2]) : 0;
  const eH = endMatch ? Number(endMatch[1]) : 13;
  const eM = endMatch ? Number(endMatch[2]) : 0;

  const startMins = sH * 60 + sM;
  const rawEndMins = eH * 60 + eM;
  const endMins = rawEndMins > startMins ? rawEndMins : startMins + (24 * 60 - startMins + rawEndMins);

  const witaMidnightUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0) - 8 * 60 * 60 * 1000;
  return {
    startMs: witaMidnightUtcMs + startMins * 60_000,
    endMs: witaMidnightUtcMs + endMins * 60_000,
  };
}

/**
 * Menghasilkan dan mengunduh file pengingat kalender (.ics) agar warga menerima alarm otomatis
 * di Google Calendar / Apple Calendar meski browser sedang ditutup.
 */
export function downloadOutageCalendarIcs(outage) {
  if (!outage) return false;
  const bounds = parseStartEndUtcMs(outage.date, outage.start_time, outage.end_time);
  if (!bounds) return false;

  const areas = Array.isArray(outage.areas) ? outage.areas : [];
  const description = [
    `Jadwal: ${formatIndonesianDate(outage.date, outage.timezone)} (${formatTimeRangeWita(outage.start_time, outage.end_time)})`,
    `Unit: ${outage.unit || "PLN Samarinda"}`,
    outage.reason ? `Keterangan: ${outage.reason}` : "",
    areas.length > 0 ? `Wilayah terdampak (${areas.length}): ${areas.join(", ")}` : "",
    outage.advisory ? `Imbauan: ${outage.advisory}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const nowStamp = formatIcsUtcStamp(Date.now());
  const uid = `${String(outage.id || "outage").replace(/[^a-zA-Z0-9_-]/g, "")}@infopadamsmr.id`;

  const icsLines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Pantau Listrik Samarinda//Jadwal Pemadaman WITA//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${formatIcsUtcStamp(bounds.startMs)}`,
    `DTEND:${formatIcsUtcStamp(bounds.endMs)}`,
    `SUMMARY:${escapeIcsText(`Pemadaman Listrik PLN — ${outage.title || "Samarinda"}`)}`,
    `LOCATION:${escapeIcsText(areas.slice(0, 3).join(", ") || "Samarinda, Kalimantan Timur")}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    "STATUS:CONFIRMED",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Pengingat pemadaman listrik Samarinda dimulai 30 menit lagi",
    "TRIGGER:-PT30M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  const blob = new Blob([icsLines.join("\r\n")], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `pengingat-listrik-${outage.date || "samarinda"}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/**
 * Menyusun ringkasan teks laporan mingguan/bulanan siap bagikan untuk grup warga/RT.
 */
export function buildWeeklySummaryText(stats) {
  if (!stats) return "";
  const modeLabel = stats.granularity === "monthly" ? "Bulanan (6 Bulan)" : "Mingguan (8 Pekan)";
  const lines = [
    `[REKAP PANTAU LISTRIK SAMARINDA — ${modeLabel.toUpperCase()}]`,
    `Periode: ${stats.rangeLabel}`,
    "",
    `• Total kejadian tercatat: ${stats.totalEvents} kejadian`,
    `• Total akumulasi durasi: ${Number(stats.totalHoursSum || 0).toFixed(1).replace(".", ",")} jam`,
    `• Rata-rata durasi per kejadian: ${Number(stats.avgHoursPerEvent || 0).toFixed(1).replace(".", ",")} jam`,
    ...(stats.peakPeriod
      ? [
          `• Periode puncak: ${stats.peakPeriod.fullLabel} (${Number(stats.peakPeriod.totalHours || 0).toFixed(1).replace(".", ",")} jam, ${stats.peakPeriod.events} kejadian)`,
        ]
      : []),
    ...(stats.selectedUnit && stats.selectedUnit !== "all"
      ? [`• Filter unit: ${stats.selectedUnit}`]
      : []),
    "",
    "Pantau jadwal & verifikasi warga real-time di infopadamsmr.id · Pengaduan PLN: 0541-741531 / 123",
  ];
  return lines.join("\n").trim();
}

export function buildWeeklySummaryWhatsAppUrl(stats) {
  const text = buildWeeklySummaryText(stats);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * Membuat kartu PNG ringkasan statistik mingguan/bulanan untuk dibagikan ke grup RT/WhatsApp.
 */
export function downloadWeeklySummaryCard(stats) {
  if (!stats) return false;

  const width = 1080;
  const height = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  ctx.fillStyle = "#F0F7FA";
  ctx.fillRect(0, 0, width, height);

  const grad = ctx.createLinearGradient(0, 0, width, 240);
  grad.addColorStop(0, "#004D5E");
  grad.addColorStop(0.55, "#007A91");
  grad.addColorStop(1, "#00A4BF");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, 230);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 38px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("Ringkasan Tren Pemadaman Samarinda", 64, 96);

  ctx.fillStyle = "#CFFAFE";
  ctx.font = "500 24px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(
    `${stats.granularity === "monthly" ? "Agregasi Bulanan" : "Agregasi Mingguan"} · ${stats.rangeLabel}`,
    64,
    144
  );

  // Kartu metrik 2x2
  const metrics = [
    {
      label: "TOTAL DURASI PADAM",
      value: `${Number(stats.totalHoursSum || 0).toFixed(1).replace(".", ",")} jam`,
      sub: `${stats.totalEvents} kejadian tercatat`,
    },
    {
      label: "RATA-RATA / KEJADIAN",
      value: `${Number(stats.avgHoursPerEvent || 0).toFixed(1).replace(".", ",")} jam`,
      sub: "Berdasarkan jadwal & laporan WITA",
    },
    {
      label: stats.granularity === "monthly" ? "BULAN PUNCAK" : "PEKAN PUNCAK",
      value: stats.peakPeriod ? stats.peakPeriod.label : "-",
      sub: stats.peakPeriod
        ? `${Number(stats.peakPeriod.totalHours || 0).toFixed(1).replace(".", ",")} jam (${stats.peakPeriod.events} kejadian)`
        : "Belum ada catatan",
    },
    {
      label: "TREN PERIODE TERBARU",
      value: `${stats.deltaHours > 0 ? "+" : ""}${Number(stats.deltaHours || 0).toFixed(1).replace(".", ",")} jam`,
      sub:
        stats.deltaHours > 0
          ? "Meningkat vs periode lalu"
          : stats.deltaHours < 0
            ? "Menurun vs periode lalu"
            : "Stabil vs periode lalu",
    },
  ];

  const cardW = 460;
  const cardH = 180;
  metrics.forEach((m, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 64 + col * (cardW + 32);
    const y = 270 + row * (cardH + 24);
    drawRoundedRect(ctx, x, y, cardW, cardH, 22);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#BAE6FD";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#0369A1";
    ctx.font = "700 18px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(m.label, x + 28, y + 46);

    ctx.fillStyle = "#0F172A";
    ctx.font = "800 42px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(m.value, x + 28, y + 106);

    ctx.fillStyle = "#64748B";
    ctx.font = "500 20px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(m.sub, x + 28, y + 148);
  });

  // Mini bar chart tren periode
  const series = Array.isArray(stats.series) ? stats.series.slice(-8) : [];
  drawRoundedRect(ctx, 64, 686, 952, 260, 24);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#0F172A";
  ctx.font = "700 22px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("Perbandingan Durasi per Periode (Jam)", 96, 730);

  const maxH = Math.max(1, ...series.map((s) => Number(s.totalHours) || 0));
  const chartBaseY = 890;
  const chartMaxBarH = 115;
  const slotW = series.length > 0 ? 860 / series.length : 100;

  series.forEach((s, idx) => {
    const val = Number(s.totalHours) || 0;
    const barH = Math.max(val > 0 ? 10 : 3, Math.round((val / maxH) * chartMaxBarH));
    const bx = 110 + idx * slotW + slotW * 0.2;
    const bw = Math.max(24, slotW * 0.6);
    const by = chartBaseY - barH;

    drawRoundedRect(ctx, bx, by, bw, barH, 6);
    ctx.fillStyle = val > 0 ? "#007A91" : "#E2E8F0";
    ctx.fill();

    ctx.fillStyle = "#334155";
    ctx.font = "600 16px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(String(s.label || ""), bx, chartBaseY + 26);

    if (val > 0) {
      ctx.fillStyle = "#0F172A";
      ctx.font = "700 16px 'Plus Jakarta Sans', system-ui, sans-serif";
      ctx.fillText(`${val.toFixed(1).replace(".", ",")}j`, bx, by - 8);
    }
  });

  ctx.fillStyle = "#0F172A";
  ctx.font = "700 22px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("Pantau Listrik Samarinda · infopadamsmr.id", 64, 1006);
  ctx.fillStyle = "#475569";
  ctx.font = "500 18px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("Pengaduan PLN Samarinda: 0541-741531 / PLN 123 · Zona Waktu WITA", 64, 1038);

  const dataUrl = canvas.toDataURL("image/png");
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = `rekap-tren-listrik-${getWitaTodayIso()}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
