import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { motion } from "motion/react";
import {
  AlertCircle,
  CircleDot,
  Clock,
  Compass,
  Crosshair,
  LocateFixed,
  Maximize2,
  Minimize2,
  Navigation,
  Radio,
  RefreshCw,
  Trash2,
  X,
  Zap,
  ZapOff,
} from "lucide-react";
import { SAMARINDA_MAP_CENTER, STATUS_CONFIG } from "../data/outages.js";
import { getAreaMarkerCoordinate } from "../services/geocodingService.js";
import { getReadableFirestoreError } from "../services/outageService.js";
import { formatVerificationRelativeTime } from "../services/verificationService.js";
import {
  formatCompactDuration,
  formatIndonesianDate,
  formatLastUpdated,
  formatTimeRangeWita,
  getWitaRemainingDuration,
} from "../utils/dateFormatter.js";
import { PlnPadamIcon } from "./PlnIcons.jsx";

const SATELLITE_TILE_CONFIG = {
  id: "satellite",
  label: "Satelit Esri",
  url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  overlayUrls: [
    "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
    "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
  ],
  attribution:
    'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a>',
};

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getDurationVisualMeta(timing) {
  if (!timing) {
    return {
      arcColor: "#007A91",
      isDashedArc: false,
      tagBg: "#FFFFFF",
      tagColor: "#0F172A",
      tagBorder: "#CBD5E1",
      barFill: "#007A91",
      barPct: 100,
    };
  }

  if (timing.phase === "active") {
    const isNearRestore = timing.remainingMinutes <= 30;
    const accent = isNearRestore ? "#D97706" : "#DC2626";
    return {
      arcColor: accent,
      isDashedArc: false,
      tagBg: "#0F172A",
      tagColor: "#FFFFFF",
      tagBorder: accent,
      barFill: isNearRestore ? "#F59E0B" : "#EF4444",
      barPct: Math.max(5, Math.round(timing.remainingRatio * 100)),
    };
  }

  if (timing.phase === "upcoming") {
    return {
      arcColor: "#D97706",
      isDashedArc: false,
      tagBg: "#FFFFFF",
      tagColor: "#92400E",
      tagBorder: "#F59E0B",
      barFill: "#F59E0B",
      barPct: 100,
    };
  }

  if (timing.phase === "elapsed") {
    return {
      arcColor: "#991B1B",
      isDashedArc: true,
      tagBg: "#FFF1F2",
      tagColor: "#9F1239",
      tagBorder: "#FDA4AF",
      barFill: "#E11D48",
      barPct: 0,
    };
  }

  return {
    arcColor: timing.phase === "completed" ? "#10B981" : "#007A91",
    isDashedArc: false,
    tagBg: "#FFFFFF",
    tagColor: "#0F172A",
    tagBorder: "#CBD5E1",
    barFill: "#007A91",
    barPct: 100,
  };
}

function createPinIcon(
  status,
  isHighlighted,
  isInitialCenterMarker,
  timing,
  showDurationTag
) {
  const isCompleted = status === "completed";
  const ringSize = isHighlighted ? 44 : 36;
  const center = ringSize / 2;
  const radius = isHighlighted ? 19 : 15;
  const circumference = 2 * Math.PI * radius;
  const innerSize = isHighlighted ? 26 : 21;
  const innerOffset = (ringSize - innerSize) / 2;
  const dashAttr = isInitialCenterMarker ? 'stroke-dasharray="3 2"' : "";
  const shadow = isHighlighted
    ? "filter: drop-shadow(0 0 6px rgba(0, 122, 145, 0.78));"
    : "filter: drop-shadow(0 2px 4px rgba(15, 23, 42, 0.35));";

  const visual = getDurationVisualMeta(timing);
  const ratio = timing ? Math.min(1, Math.max(0, timing.remainingRatio)) : 1;
  const dashArrayAttr = visual.isDashedArc
    ? 'stroke-dasharray="3.2 2.8"'
    : `stroke-dasharray="${circumference.toFixed(2)}"`;
  const dashOffsetAttr = visual.isDashedArc
    ? 'stroke-dashoffset="0"'
    : `stroke-dashoffset="${(circumference * (1 - ratio)).toFixed(2)}"`;

  const innerSvg = isCompleted
    ? `
      <svg x="${innerOffset}" y="${innerOffset}" width="${innerSize}" height="${innerSize}" viewBox="0 0 32 32">
        <circle cx="16" cy="16" r="13.5" fill="#10B981" stroke="#FFFFFF" stroke-width="2.5" ${dashAttr} />
        <path d="M17.2 8L11.5 16.5H15.8L14.8 24L20.8 15.2H16.4L17.2 8Z" fill="#FEF08A" />
      </svg>
    `
    : `
      <svg x="${innerOffset}" y="${innerOffset}" width="${innerSize}" height="${innerSize}" viewBox="0 0 32 32">
        <rect x="2.5" y="2.5" width="27" height="27" rx="8.5" fill="#FACC15" stroke="#DC2626" stroke-width="2.4" ${dashAttr} />
        <path d="M7 9.5H12.2M7 22.5H10.8" stroke="#0284C7" stroke-width="1.8" stroke-linecap="round" />
        <path d="M17.8 6.5L11.5 16.2H16.2L14.8 25.5L21.5 15.2H16.7L17.8 6.5Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="0.9" stroke-linejoin="round" />
        <path d="M6.8 25.2L25.2 6.8" stroke="#991B1B" stroke-width="2.4" stroke-linecap="round" />
      </svg>
    `;

  const showBar =
    timing && (timing.phase === "active" || timing.phase === "upcoming");
  const tagHtml =
    showDurationTag && timing?.compactTag
      ? `
        <div style="position:absolute;top:${ringSize + 1}px;left:50%;transform:translateX(-50%);white-space:nowrap;pointer-events:auto;background:${visual.tagBg};color:${visual.tagColor};border:1.5px solid ${visual.tagBorder};border-radius:6px;padding:2.5px 6px ${showBar ? "4.5px" : "2.5px"};font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums;font-size:10px;font-weight:700;line-height:1.15;letter-spacing:-0.01em;box-shadow:0 2px 6px rgba(15,23,42,0.28);overflow:hidden;">
          <span>${escapeHtml(timing.compactTag)}</span>
          ${
            showBar
              ? `<div style="position:absolute;left:0;right:0;bottom:0;height:2px;background:rgba(148,163,184,0.28);"><div style="width:${visual.barPct}%;height:100%;background:${visual.barFill};"></div></div>`
              : ""
          }
        </div>
      `
      : "";

  return L.divIcon({
    className: "pls-custom-pin",
    html: `
      <div style="position:relative;width:${ringSize}px;height:${ringSize}px;">
        <svg width="${ringSize}" height="${ringSize}" viewBox="0 0 ${ringSize} ${ringSize}" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;${shadow}">
          <circle cx="${center}" cy="${center}" r="${radius}" stroke="rgba(255,255,255,0.92)" stroke-width="4.5" fill="none" />
          <circle cx="${center}" cy="${center}" r="${radius}" stroke="#E2E8F0" stroke-width="2.4" fill="none" />
          <circle cx="${center}" cy="${center}" r="${radius}" stroke="${visual.arcColor}" stroke-width="2.8" stroke-linecap="round" fill="none" ${dashArrayAttr} ${dashOffsetAttr} transform="rotate(-90 ${center} ${center})" />
          ${innerSvg}
        </svg>
        ${tagHtml}
      </div>
    `,
    iconSize: [ringSize, ringSize],
    iconAnchor: [center, center],
    popupAnchor: [0, -center],
  });
}

function createUserLocationIcon() {
  return L.divIcon({
    className: "pls-user-pin",
    html: `
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;filter:drop-shadow(0 2px 5px rgba(0, 122, 145, 0.55));">
        <circle cx="13" cy="13" r="10.5" fill="#0284C7" fill-opacity="0.22" />
        <circle cx="13" cy="13" r="6.5" fill="#007A91" stroke="#FFFFFF" stroke-width="2.5" />
      </svg>
    `,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -13],
  });
}

function summarizeClusterTiming(pins, nowDate) {
  let activeCount = 0;
  let upcomingCount = 0;
  let elapsedCount = 0;
  let minActiveRemaining = Infinity;
  let minUpcomingStart = Infinity;

  for (const pin of pins) {
    const timing = getWitaRemainingDuration(
      pin.date,
      pin.start_time,
      pin.end_time,
      pin.status,
      nowDate
    );
    if (timing.phase === "active") {
      activeCount += 1;
      if (timing.remainingMinutes < minActiveRemaining) {
        minActiveRemaining = timing.remainingMinutes;
      }
    } else if (timing.phase === "upcoming") {
      upcomingCount += 1;
      if (timing.minutesUntilStart < minUpcomingStart) {
        minUpcomingStart = timing.minutesUntilStart;
      }
    } else if (timing.phase === "elapsed") {
      elapsedCount += 1;
    }
  }

  if (activeCount > 0 && Number.isFinite(minActiveRemaining)) {
    const minText = formatCompactDuration(minActiveRemaining);
    return {
      borderColor: "#DC2626",
      tagBg: "#0F172A",
      tagColor: "#FFFFFF",
      tagBorder: "#EF4444",
      compactTag: `Sisa min ${minText}`,
      tooltipNote: `${activeCount} lokasi sedang padam (sisa tercepat ${minText})`,
    };
  }

  if (upcomingCount > 0) {
    const soonText =
      Number.isFinite(minUpcomingStart) && minUpcomingStart <= 12 * 60
        ? `Mulai ${formatCompactDuration(minUpcomingStart)}`
        : "";
    return {
      borderColor: "#FACC15",
      tagBg: "#FFFFFF",
      tagColor: "#92400E",
      tagBorder: "#F59E0B",
      compactTag: soonText,
      tooltipNote: `${upcomingCount} lokasi terjadwal akan berlangsung`,
    };
  }

  return {
    borderColor: elapsedCount > 0 ? "#E11D48" : "#FACC15",
    tagBg: "#FFF1F2",
    tagColor: "#9F1239",
    tagBorder: "#FDA4AF",
    compactTag: elapsedCount > 0 ? "Lewat jadwal" : "",
    tooltipNote: `${pins.length} lokasi melewati estimasi selesai`,
  };
}

function createClusterIcon(count, clusterTiming, showDurationTag) {
  const size = count >= 20 ? 44 : count >= 10 ? 40 : 36;
  const borderColor = clusterTiming?.borderColor || "#FACC15";
  const tagHtml =
    showDurationTag && clusterTiming?.compactTag
      ? `
        <div style="position:absolute;top:${size + 2}px;left:50%;transform:translateX(-50%);white-space:nowrap;pointer-events:auto;background:${clusterTiming.tagBg};color:${clusterTiming.tagColor};border:1.5px solid ${clusterTiming.tagBorder};border-radius:6px;padding:2px 6px;font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums;font-size:10px;font-weight:700;line-height:1.15;box-shadow:0 2px 6px rgba(15,23,42,0.26);">
          ${escapeHtml(clusterTiming.compactTag)}
        </div>
      `
      : "";

  return L.divIcon({
    className: "pls-cluster-pin",
    html: `
      <div style="position:relative;width:${size}px;height:${size}px;">
        <div style="width:${size}px;height:${size}px;border-radius:9999px;background:linear-gradient(135deg,#006B80,#008EA8);color:#FFFFFF;border:3px solid ${borderColor};box-shadow:0 4px 12px rgba(0,91,110,0.38);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;font-variant-numeric:tabular-nums;">
          ${count}
        </div>
        ${tagHtml}
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function buildPinPopupHtml(pin, timing) {
  const statusLabel =
    STATUS_CONFIG[pin.status]?.label || "Pemadaman terjadwal";
  const coordNote = pin.isInitialCenterMarker
    ? "Penanda awal: Titik pusat Kota Samarinda"
    : `Koordinat: ${pin.source}`;
  const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${pin.lat},${pin.lng}`
  )}`;

  const visual = getDurationVisualMeta(timing);
  const remainingPct = timing ? Math.round(timing.remainingRatio * 100) : 0;
  const durationBadgeText =
    timing.phase === "active"
      ? `Sisa ${remainingPct}%`
      : timing.phase === "upcoming"
        ? "Belum mulai"
        : timing.phase === "elapsed"
          ? "0% tersisa"
          : "";

  const durationSectionHtml = timing
    ? `
      <div style="margin-top:8px;padding:7px 8px;border-radius:8px;background:#F8FAFC;border:1px solid #E2E8F0;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;font-weight:700;color:#0F172A;">
          <span>${escapeHtml(timing.headline)}</span>
          ${
            durationBadgeText
              ? `<span style="font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums;color:${visual.arcColor};">${escapeHtml(durationBadgeText)}</span>`
              : ""
          }
        </div>
        <div style="margin-top:4px;height:5px;width:100%;border-radius:9999px;background:#E2E8F0;overflow:hidden;">
          <div style="height:100%;width:${timing.phase === "active" ? Math.max(4, remainingPct) : timing.phase === "upcoming" ? 100 : 0}%;background:${visual.barFill};border-radius:9999px;"></div>
        </div>
        <div style="margin-top:4px;font-size:11px;color:#334155;line-height:1.35;">
          ${escapeHtml(timing.detailText)}
        </div>
      </div>
    `
    : "";

  return `
    <div style="font-family:inherit;min-width:225px;max-width:275px;line-height:1.45;">
      <div style="font-size:11px;font-weight:700;color:${pin.status === "completed" ? "#059669" : "#DC2626"};margin-bottom:3px;">${escapeHtml(statusLabel)}</div>
      <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:6px;">${escapeHtml(pin.name)}</div>
      <div style="font-size:12px;color:#334155;"><strong>Tanggal:</strong> ${escapeHtml(pin.dateText)}</div>
      <div style="font-size:12px;color:#334155;"><strong>Waktu:</strong> ${escapeHtml(pin.timeText)}</div>
      <div style="font-size:12px;color:#334155;margin-top:2px;"><strong>Unit:</strong> ${escapeHtml(pin.unit)}</div>
      ${durationSectionHtml}
      <div style="margin-top:8px;">
        <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;color:#007A91;text-decoration:underline;">Lihat di Google Maps &rarr;</a>
      </div>
      <div style="font-size:11px;color:#64748b;margin-top:6px;border-top:1px solid #e2e8f0;padding-top:4px;">${escapeHtml(coordNote)}</div>
    </div>
  `;
}

function createVerificationPinIcon(
  verification,
  isFocused,
  showDurationTag,
  nowDate
) {
  const isOutage = verification.condition === "outage";
  const size = isFocused ? 36 : 30;
  const fillColor = isOutage ? "#DC2626" : "#059669";
  const ringHalo = isOutage ? "rgba(220,38,38,0.22)" : "rgba(5,150,105,0.22)";
  const shadow = isFocused
    ? "filter: drop-shadow(0 0 6px rgba(0, 122, 145, 0.85));"
    : "filter: drop-shadow(0 2px 5px rgba(15, 23, 42, 0.35));";

  const innerGlyph = isOutage
    ? `
      <path d="M17.2 7.5L11.8 15.8H15.8L14.5 23.2L20.5 14.8H16.4L17.2 7.5Z" fill="#FFFFFF" />
      <path d="M8.5 23.5L23.5 8.5" stroke="#FEE2E2" stroke-width="2.4" stroke-linecap="round" />
    `
    : `
      <path d="M17.2 7.5L11.8 15.8H15.8L14.5 23.2L20.5 14.8H16.4L17.2 7.5Z" fill="#FEF08A" />
    `;

  const relTime = formatVerificationRelativeTime(
    verification.updatedAtIso || verification.createdAtIso,
    nowDate
  );
  const tagText = `${isOutage ? "Warga: Padam" : "Warga: Menyala"} · ${relTime}`;
  const tagBg = isOutage ? "#FFF1F2" : "#ECFDF5";
  const tagColor = isOutage ? "#9F1239" : "#065F46";
  const tagBorder = isOutage ? "#F43F5E" : "#10B981";

  const tagHtml = showDurationTag
    ? `
      <div style="position:absolute;top:${size + 2}px;left:50%;transform:translateX(-50%);white-space:nowrap;pointer-events:auto;background:${tagBg};color:${tagColor};border:1.5px solid ${tagBorder};border-radius:6px;padding:2px 6px;font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums;font-size:10px;font-weight:700;line-height:1.15;box-shadow:0 2px 6px rgba(15,23,42,0.22);">
        ${escapeHtml(tagText)}
      </div>
    `
    : "";

  return L.divIcon({
    className: "pls-custom-pin",
    html: `
      <div style="position:relative;width:${size}px;height:${size}px;">
        <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;${shadow}">
          <circle cx="16" cy="16" r="15" fill="${ringHalo}" />
          <circle cx="16" cy="16" r="12.2" fill="${fillColor}" stroke="#FFFFFF" stroke-width="2.5" />
          ${innerGlyph}
        </svg>
        ${tagHtml}
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2)],
  });
}

function buildVerificationPopupHtml(verification, nowDate) {
  const isOutage = verification.condition === "outage";
  const statusColor = isOutage ? "#DC2626" : "#059669";
  const statusText = isOutage
    ? "Terkonfirmasi Benar-benar Padam"
    : "Listrik Masih Menyala / Pulih";
  const relTime = formatVerificationRelativeTime(
    verification.updatedAtIso || verification.createdAtIso,
    nowDate
  );
  const fullTime = formatLastUpdated(
    verification.updatedAtIso || verification.createdAtIso,
    "Asia/Makassar"
  );
  const numLat = Number(verification.lat);
  const numLng = Number(verification.lng);
  const gmapsUrl =
    Number.isFinite(numLat) && Number.isFinite(numLng)
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${numLat},${numLng}`
        )}`
      : "https://www.google.com/maps/search/?api=1&query=Samarinda";

  const isAdminVerified = verification.adminStatus === "verified";
  const modLine = isAdminVerified
    ? `<div style="display:inline-block;margin-bottom:4px;font-size:10.5px;font-weight:700;color:#006B80;">&#10003; Terverifikasi Admin</div>`
    : `<div style="font-size:10.5px;font-weight:600;color:#64748b;margin-bottom:3px;">Menunggu tinjauan admin</div>`;

  return `
    <div style="font-family:inherit;min-width:225px;max-width:275px;line-height:1.45;">
      <div style="font-size:10px;font-weight:700;letter-spacing:0.03em;text-transform:uppercase;color:#007A91;margin-bottom:2px;">Layer Verifikasi Warga</div>
      ${modLine}
      <div style="font-size:12px;font-weight:700;color:${statusColor};margin-bottom:4px;">${escapeHtml(statusText)}</div>
      <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:6px;">${escapeHtml(verification.areaName)}</div>
      ${
        verification.district
          ? `<div style="font-size:12px;color:#334155;"><strong>Kecamatan:</strong> ${escapeHtml(verification.district)}</div>`
          : ""
      }
      <div style="font-size:12px;color:#334155;"><strong>Dilaporkan:</strong> ${escapeHtml(relTime)} (${escapeHtml(fullTime)})</div>
      <div style="font-size:12px;color:#334155;"><strong>Pelapor:</strong> ${escapeHtml(verification.reporterLabel || "Warga Samarinda")}</div>
      ${
        verification.relatedScheduleTitle
          ? `<div style="font-size:11px;color:#475569;margin-top:4px;"><strong>Jadwal terkait:</strong> ${escapeHtml(verification.relatedScheduleTitle)}</div>`
          : ""
      }
      ${
        verification.note
          ? `<div style="margin-top:6px;padding:6px 8px;border-radius:8px;background:#F8FAFC;border:1px solid #E2E8F0;font-size:11.5px;color:#1e293b;">“${escapeHtml(verification.note)}”</div>`
          : ""
      }
      ${
        verification.adminNote
          ? `<div style="margin-top:6px;padding:6px 8px;border-radius:8px;background:#ECFEFF;border:1px solid #A5F3FC;font-size:11px;color:#164E63;"><strong>Catatan Admin:</strong> ${escapeHtml(verification.adminNote)}</div>`
          : ""
      }
      <div style="margin-top:8px;">
        <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;color:#007A91;text-decoration:underline;">Lihat di Google Maps &rarr;</a>
      </div>
      <div style="font-size:11px;color:#64748b;margin-top:6px;border-top:1px solid #e2e8f0;padding-top:4px;">Koordinat: ${escapeHtml(verification.coordinateSource || "Lokasi Samarinda")}</div>
    </div>
  `;
}

function clusterPinsForZoom(pins, zoom, clusterEnabled, excludedKey) {
  if (!clusterEnabled || zoom >= 13 || pins.length <= 1) {
    return pins.map((pin) => ({ type: "pin", pin }));
  }

  const cellSize = zoom <= 10 ? 0.045 : zoom === 11 ? 0.025 : 0.013;
  const cells = new Map();
  const output = [];

  for (const pin of pins) {
    if (excludedKey && pin.key === excludedKey) {
      output.push({ type: "pin", pin });
      continue;
    }
    const cx = Math.floor(pin.lat / cellSize);
    const cy = Math.floor(pin.lng / cellSize);
    const cellKey = `${cx}:${cy}`;
    if (!cells.has(cellKey)) {
      cells.set(cellKey, []);
    }
    cells.get(cellKey).push(pin);
  }

  for (const group of cells.values()) {
    if (group.length === 1) {
      output.push({ type: "pin", pin: group[0] });
    } else {
      const avgLat = group.reduce((s, p) => s + p.lat, 0) / group.length;
      const avgLng = group.reduce((s, p) => s + p.lng, 0) / group.length;
      output.push({
        type: "cluster",
        lat: avgLat,
        lng: avgLng,
        count: group.length,
        pins: group,
      });
    }
  }

  return output;
}

function getDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function formatDistanceKm(km) {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(1).replace(".", ",")} km`;
}

function isValidCoord(lat, lng) {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function ensureUsableMapSize(map) {
  if (!map || typeof map.getContainer !== "function") return false;
  const container = map.getContainer();
  if (
    !container ||
    !container.isConnected ||
    container.offsetWidth <= 0 ||
    container.offsetHeight <= 0
  ) {
    return false;
  }

  try {
    map.invalidateSize({ animate: false });
  } catch {
    return false;
  }

  const size = typeof map.getSize === "function" ? map.getSize() : null;
  if (
    !size ||
    !Number.isFinite(size.x) ||
    !Number.isFinite(size.y) ||
    size.x <= 0 ||
    size.y <= 0
  ) {
    return false;
  }

  try {
    const currentZoom = map.getZoom();
    if (!Number.isFinite(currentZoom)) {
      map.setZoom(SAMARINDA_MAP_CENTER.zoom, { animate: false });
    }
    const currentCenter = map.getCenter();
    if (
      !currentCenter ||
      !isValidCoord(currentCenter.lat, currentCenter.lng)
    ) {
      map.setView(
        [SAMARINDA_MAP_CENTER.lat, SAMARINDA_MAP_CENTER.lng],
        SAMARINDA_MAP_CENTER.zoom,
        { animate: false }
      );
    }
  } catch {
    return false;
  }

  return true;
}

export default function SamarindaMap({
  outages,
  verifications = [],
  focusedPinRequest,
  focusedVerificationId = null,
  nowDate: propNowDate,
  onOpenVerificationModal,
  currentUserUid = null,
  isAdmin = false,
  onToggleVerificationCondition,
  onDeleteVerification,
  isExpanded = false,
  onToggleExpand,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerGroupRef = useRef(null);
  const coverageLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const verificationsLayerRef = useRef(null);
  const userLocationLayerRef = useRef(null);
  const markerByKeyRef = useRef(new Map());
  const verificationMarkerByIdRef = useRef(new Map());
  const clusterEntriesRef = useRef([]);
  const highlightedKeyRef = useRef(null);
  const latestPinsRef = useRef([]);
  const pendingFlyToRef = useRef(null);

  const [fallbackNow, setFallbackNow] = useState(() => new Date());
  useEffect(() => {
    if (propNowDate) return undefined;
    const timerId = window.setInterval(() => {
      setFallbackNow(new Date());
    }, 30000);
    return () => window.clearInterval(timerId);
  }, [propNowDate]);
  const currentNow = propNowDate || fallbackNow;
  const currentNowRef = useRef(currentNow);
  currentNowRef.current = currentNow;

  const [mapError, setMapError] = useState(false);
  const [retryCounter, setRetryCounter] = useState(0);
  const [mapFilter, setMapFilter] = useState("all");
  const [showVerificationLayer, setShowVerificationLayer] = useState(true);
  const [showCoverageZones, setShowCoverageZones] = useState(true);
  const [clusterEnabled, setClusterEnabled] = useState(true);
  const [showDurationTag, setShowDurationTag] = useState(true);
  const showDurationTagRef = useRef(showDurationTag);
  showDurationTagRef.current = showDurationTag;
  const [mapZoom, setMapZoom] = useState(SAMARINDA_MAP_CENTER.zoom);
  const [userLocation, setUserLocation] = useState(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [mutatingVerificationId, setMutatingVerificationId] = useState(null);
  const [verifActionError, setVerifActionError] = useState("");

  const visibleVerifications = useMemo(
    () => (verifications || []).filter((v) => v && v.adminStatus !== "rejected"),
    [verifications]
  );

  const verificationStats = useMemo(() => {
    let outageCount = 0;
    let powerOnCount = 0;
    let verifiedCount = 0;
    const byArea = new Map();

    for (const v of visibleVerifications) {
      if (v.adminStatus === "verified") verifiedCount += 1;
      if (v.condition === "power_on") {
        powerOnCount += 1;
      } else {
        outageCount += 1;
      }

      const rawArea = String(v.areaName || "").trim();
      if (!rawArea) continue;
      const key = rawArea.toLowerCase();
      if (!byArea.has(key)) {
        byArea.set(key, {
          name: rawArea,
          outageCount: 0,
          powerOnCount: 0,
          total: 0,
        });
      }
      const entry = byArea.get(key);
      entry.total += 1;
      if (v.condition === "power_on") {
        entry.powerOnCount += 1;
      } else {
        entry.outageCount += 1;
      }
    }

    const groupedAreas = Array.from(byArea.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 4);

    return {
      total: visibleVerifications.length,
      outageCount,
      powerOnCount,
      verifiedCount,
      groupedAreas,
    };
  }, [visibleVerifications]);

  const resolvedOutagePins = useMemo(() => {
    return outages
      .filter((outage) => outage.status !== "completed")
      .map((outage) => {
        const existingByName = new Map(
          (Array.isArray(outage.areaPins) ? outage.areaPins : [])
            .filter((pin) => pin && pin.name)
            .map((pin) => [pin.name, pin])
        );
        const areas = Array.isArray(outage.areas) ? outage.areas : [];
        const pins =
          areas.length > 0
            ? areas
                .map((area) =>
                  getAreaMarkerCoordinate(area, existingByName.get(area) || null)
                )
                .filter(Boolean)
            : Array.from(existingByName.values());

        return { outage, pins };
      });
  }, [outages]);

  const pinCountsByStatus = useMemo(() => {
    const counts = { scheduled: 0, citizen_report: 0 };
    for (const { outage, pins } of resolvedOutagePins) {
      if (counts[outage.status] !== undefined) {
        counts[outage.status] += pins.length;
      }
    }
    return counts;
  }, [resolvedOutagePins]);

  const allPins = useMemo(() => {
    const coordSeen = new Map();
    const collected = [];

    for (const { outage, pins } of resolvedOutagePins) {
      if (mapFilter !== "all" && outage.status !== mapFilter) continue;

      for (const pin of pins) {
        const rawLat = Number(pin.lat);
        const rawLng = Number(pin.lng);
        if (!isValidCoord(rawLat, rawLng)) continue;

        const coordKey = `${rawLat.toFixed(4)},${rawLng.toFixed(4)}`;
        const count = coordSeen.get(coordKey) || 0;
        coordSeen.set(coordKey, count + 1);

        const angle = count * 0.9;
        const offsetRadius = count > 0 ? 0.00045 * Math.ceil(count / 4) : 0;
        const displayLat = rawLat + Math.sin(angle) * offsetRadius;
        const displayLng = rawLng + Math.cos(angle) * offsetRadius;

        collected.push({
          key: `${outage.id}::${pin.name}`,
          outageId: outage.id,
          name: pin.name,
          lat: displayLat,
          lng: displayLng,
          displayName: pin.displayName || pin.name,
          source: pin.source || "OpenStreetMap Nominatim",
          isInitialCenterMarker: Boolean(pin.isInitialCenterMarker),
          status: outage.status,
          unit: outage.unit,
          date: outage.date,
          start_time: outage.start_time,
          end_time: outage.end_time,
          dateText: formatIndonesianDate(outage.date, outage.timezone),
          timeText: formatTimeRangeWita(outage.start_time, outage.end_time),
        });
      }
    }

    return collected;
  }, [resolvedOutagePins, mapFilter]);

  latestPinsRef.current = allPins;

  const initialMarkerCount = useMemo(
    () => allPins.filter((pin) => pin.isInitialCenterMarker).length,
    [allPins]
  );

  const nearestPinInfo = useMemo(() => {
    if (!userLocation || allPins.length === 0) return null;
    const activeCandidates = allPins.filter((pin) => pin.status !== "completed");
    const pool = activeCandidates.length > 0 ? activeCandidates : allPins;

    let bestPin = null;
    let bestDistance = Infinity;

    for (const pin of pool) {
      const dist = getDistanceKm(
        userLocation.lat,
        userLocation.lng,
        pin.lat,
        pin.lng
      );
      if (dist < bestDistance) {
        bestDistance = dist;
        bestPin = pin;
      }
    }

    if (!bestPin) return null;
    return { pin: bestPin, distanceKm: bestDistance };
  }, [userLocation, allPins]);

  function safeSetView(
    map,
    lat,
    lng,
    zoom = SAMARINDA_MAP_CENTER.zoom,
    options = { animate: false }
  ) {
    const numLat = Number(lat);
    const numLng = Number(lng);
    const safeZoom = Number.isFinite(Number(zoom))
      ? Math.min(18, Math.max(9, Number(zoom)))
      : SAMARINDA_MAP_CENTER.zoom;
    if (!isValidCoord(numLat, numLng)) return false;
    if (!ensureUsableMapSize(map)) return false;

    try {
      if (typeof map.stop === "function") map.stop();
      map.setView([numLat, numLng], safeZoom, options);
      return true;
    } catch {
      return false;
    }
  }

  function safeFlyTo(
    map,
    lat,
    lng,
    zoom = 14,
    options = { duration: 0.6 },
    onReady = null
  ) {
    const numLat = Number(lat);
    const numLng = Number(lng);
    const safeZoom = Number.isFinite(Number(zoom))
      ? Math.min(18, Math.max(9, Number(zoom)))
      : 14;
    if (!isValidCoord(numLat, numLng)) return false;

    if (!ensureUsableMapSize(map)) {
      if (map) {
        pendingFlyToRef.current = {
          lat: numLat,
          lng: numLng,
          zoom: safeZoom,
          onReady,
        };
      }
      return false;
    }

    const size = map.getSize();
    try {
      if (typeof map.stop === "function") map.stop();
      if (!size || size.x < 40 || size.y < 40) {
        map.setView([numLat, numLng], safeZoom, { animate: false });
      } else {
        map.flyTo([numLat, numLng], safeZoom, options);
      }
      pendingFlyToRef.current = null;
      return true;
    } catch {
      pendingFlyToRef.current = null;
      return safeSetView(map, numLat, numLng, safeZoom, { animate: false });
    }
  }

  function safeFitBounds(
    map,
    coords,
    options = { padding: [28, 28], maxZoom: 13 }
  ) {
    const validCoords = (Array.isArray(coords) ? coords : [])
      .map((c) => [Number(c?.[0]), Number(c?.[1])])
      .filter(([lat, lng]) => isValidCoord(lat, lng));

    if (validCoords.length === 0) {
      return safeSetView(
        map,
        SAMARINDA_MAP_CENTER.lat,
        SAMARINDA_MAP_CENTER.lng,
        SAMARINDA_MAP_CENTER.zoom,
        { animate: false }
      );
    }

    if (!ensureUsableMapSize(map)) return false;

    const lats = validCoords.map((c) => c[0]);
    const lngs = validCoords.map((c) => c[1]);
    const latSpan = Math.max(...lats) - Math.min(...lats);
    const lngSpan = Math.max(...lngs) - Math.min(...lngs);

    if (validCoords.length === 1 || (latSpan < 0.0001 && lngSpan < 0.0001)) {
      return safeSetView(
        map,
        validCoords[0][0],
        validCoords[0][1],
        options?.maxZoom || 13,
        { animate: false }
      );
    }

    try {
      if (typeof map.stop === "function") map.stop();
      map.fitBounds(validCoords, { ...options, animate: false });
      return true;
    } catch {
      return safeSetView(
        map,
        validCoords[0][0],
        validCoords[0][1],
        options?.maxZoom || 13,
        { animate: false }
      );
    }
  }

  // Inisialisasi instance Leaflet sekali per retryCounter
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return undefined;

    setMapError(false);

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setMapError(true);
      return undefined;
    }

    let map;
    let resizeObserver;
    let initTimer;
    let pendingRafId;
    let pendingPopupTimer;

    try {
      map = L.map(container, {
        center: [SAMARINDA_MAP_CENTER.lat, SAMARINDA_MAP_CENTER.lng],
        zoom: SAMARINDA_MAP_CENTER.zoom,
        minZoom: 9,
        maxZoom: 18,
        scrollWheelZoom: false,
      });

      tileLayerGroupRef.current = L.layerGroup().addTo(map);
      coverageLayerRef.current = L.layerGroup().addTo(map);
      markersLayerRef.current = L.layerGroup().addTo(map);
      verificationsLayerRef.current = L.layerGroup().addTo(map);
      userLocationLayerRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
      setMapZoom(map.getZoom());

      map.on("zoomend", () => {
        if (mapInstanceRef.current) {
          const z = mapInstanceRef.current.getZoom();
          if (Number.isFinite(z)) {
            setMapZoom(z);
          }
        }
      });

      initTimer = window.setTimeout(() => {
        if (mapInstanceRef.current) {
          ensureUsableMapSize(mapInstanceRef.current);
        }
      }, 150);

      if (typeof ResizeObserver !== "undefined") {
        let wasHidden = container.offsetWidth === 0 || container.offsetHeight === 0;
        resizeObserver = new ResizeObserver(() => {
          const currentMap = mapInstanceRef.current;
          if (!currentMap) return;
          const isVisibleNow = container.offsetWidth > 0 && container.offsetHeight > 0;
          if (!isVisibleNow) {
            wasHidden = true;
            return;
          }

          ensureUsableMapSize(currentMap);
          if (wasHidden) {
            wasHidden = false;
            const pending = pendingFlyToRef.current;
            if (pending) {
              pendingFlyToRef.current = null;
              pendingRafId = window.requestAnimationFrame(() => {
                if (!mapInstanceRef.current) return;
                const ok = safeFlyTo(
                  mapInstanceRef.current,
                  pending.lat,
                  pending.lng,
                  pending.zoom,
                  { duration: 0.5 }
                );
                if (ok && typeof pending.onReady === "function") {
                  pendingPopupTimer = window.setTimeout(() => {
                    pending.onReady();
                  }, 320);
                }
              });
              return;
            }

            const pins = latestPinsRef.current;
            if (pins.length > 0) {
              safeFitBounds(
                currentMap,
                pins.map((p) => [p.lat, p.lng]),
                { padding: [28, 28], maxZoom: 13 }
              );
            } else {
              safeSetView(
                currentMap,
                SAMARINDA_MAP_CENTER.lat,
                SAMARINDA_MAP_CENTER.lng,
                SAMARINDA_MAP_CENTER.zoom,
                { animate: false }
              );
            }
          }
        });
        resizeObserver.observe(container);
      }
    } catch {
      setMapError(true);
    }

    return () => {
      if (initTimer) window.clearTimeout(initTimer);
      if (pendingRafId) window.cancelAnimationFrame(pendingRafId);
      if (pendingPopupTimer) window.clearTimeout(pendingPopupTimer);
      if (resizeObserver) resizeObserver.disconnect();
      pendingFlyToRef.current = null;
      if (map) {
        try {
          if (typeof map.stop === "function") map.stop();
        } catch {
          // Abaikan kesalahan penghentian animasi saat unmount
        }
        map.remove();
        mapInstanceRef.current = null;
        tileLayerGroupRef.current = null;
        coverageLayerRef.current = null;
        markersLayerRef.current = null;
        verificationsLayerRef.current = null;
        userLocationLayerRef.current = null;
        markerByKeyRef.current.clear();
        verificationMarkerByIdRef.current.clear();
        highlightedKeyRef.current = null;
      }
    };
  }, [retryCounter]);

  // Pasang layer peta satelit Esri
  useEffect(() => {
    const tileGroup = tileLayerGroupRef.current;
    if (!tileGroup || mapError) return;

    tileGroup.clearLayers();
    const styleConfig = SATELLITE_TILE_CONFIG;

    let failedTiles = 0;
    let loadedTiles = 0;

    const baseLayer = L.tileLayer(styleConfig.url, {
      attribution: styleConfig.attribution,
      maxZoom: 18,
    });

    baseLayer.on("tileload", () => {
      loadedTiles += 1;
    });

    baseLayer.on("tileerror", () => {
      failedTiles += 1;
      if (loadedTiles === 0 && failedTiles >= 4) {
        setMapError(true);
      }
    });

    baseLayer.addTo(tileGroup);

    if (Array.isArray(styleConfig.overlayUrls)) {
      for (const overlayUrl of styleConfig.overlayUrls) {
        L.tileLayer(overlayUrl, {
          maxZoom: 18,
          pane: "overlayPane",
        }).addTo(tileGroup);
      }
    }
  }, [retryCounter, mapError]);

  // Pastikan kanvas peta reflow mulus saat lebar/tinggi berubah (mode perluas / ringkas)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || mapError) return undefined;

    const rafId = window.requestAnimationFrame(() => {
      ensureUsableMapSize(map);
    });
    const timerId = window.setTimeout(() => {
      ensureUsableMapSize(map);
    }, 240);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [isExpanded, mapError]);

  // Sesuaikan batas pandangan peta hanya saat daftar pin atau filter berubah (bukan saat zoomend)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || mapError) return;

    if (allPins.length > 0) {
      safeFitBounds(
        map,
        allPins.map((pin) => [pin.lat, pin.lng]),
        { padding: [28, 28], maxZoom: 13 }
      );
    } else {
      safeSetView(
        map,
        SAMARINDA_MAP_CENTER.lat,
        SAMARINDA_MAP_CENTER.lng,
        SAMARINDA_MAP_CENTER.zoom,
        { animate: false }
      );
    }
  }, [allPins, mapError]);

  // Perbarui penanda marker atau klaster saat daftar pin, tingkat zoom, atau mode klaster berubah
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer || mapError) return;

    layer.clearLayers();
    markerByKeyRef.current.clear();
    clusterEntriesRef.current = [];
    highlightedKeyRef.current = null;

    const nowSnapshot = currentNowRef.current;
    const showTagSnapshot = showDurationTagRef.current;

    if (mapFilter === "verifications_only") {
      return;
    }

    const clusterItems = clusterPinsForZoom(
      allPins,
      mapZoom,
      clusterEnabled,
      focusedPinRequest?.key || null
    );

    for (const item of clusterItems) {
      if (item.type === "cluster") {
        const clusterTiming = summarizeClusterTiming(item.pins, nowSnapshot);
        const clusterIconSig = `${clusterTiming.borderColor}|${clusterTiming.compactTag}|${clusterTiming.tooltipNote}|${showTagSnapshot}`;
        const clusterMarker = L.marker([item.lat, item.lng], {
          icon: createClusterIcon(item.count, clusterTiming, showTagSnapshot),
          title: `${item.count} lokasi (${clusterTiming.tooltipNote}) — klik untuk perbesar`,
        });
        clusterMarker.on("click", () => {
          const clusterBounds = item.pins.map((p) => [p.lat, p.lng]);
          safeFitBounds(map, clusterBounds, { padding: [36, 36], maxZoom: 14 });
        });
        clusterMarker.addTo(layer);
        clusterEntriesRef.current.push({
          marker: clusterMarker,
          pins: item.pins,
          iconSig: clusterIconSig,
        });
        continue;
      }

      const { pin } = item;
      const isFocused = focusedPinRequest?.key === pin.key;
      const timing = getWitaRemainingDuration(
        pin.date,
        pin.start_time,
        pin.end_time,
        pin.status,
        nowSnapshot
      );
      const pinIconSig = `${pin.status}|${isFocused}|${pin.isInitialCenterMarker}|${timing.phase}|${timing.compactTag}|${Math.round(timing.remainingRatio * 20)}|${showTagSnapshot}`;
      const pinPopupSig = `${timing.phase}|${timing.compactTag}|${timing.detailText}`;

      const marker = L.marker([pin.lat, pin.lng], {
        icon: createPinIcon(
          pin.status,
          isFocused,
          pin.isInitialCenterMarker,
          timing,
          showTagSnapshot
        ),
        title: `${pin.name} (${timing.compactTag})`,
        zIndexOffset: isFocused ? 350 : timing.phase === "active" ? 200 : 0,
      });

      marker.bindPopup(buildPinPopupHtml(pin, timing));
      marker.addTo(layer);
      markerByKeyRef.current.set(pin.key, {
        marker,
        pin,
        iconSig: pinIconSig,
        popupSig: pinPopupSig,
      });
      if (isFocused) {
        highlightedKeyRef.current = pin.key;
      }
    }
  }, [
    allPins,
    mapZoom,
    clusterEnabled,
    mapError,
    mapFilter,
    focusedPinRequest?.key,
  ]);

  // Render koridor / radius perkiraan dampak di sekitar titik lokasi aktif
  useEffect(() => {
    const map = mapInstanceRef.current;
    const coverageLayer = coverageLayerRef.current;
    if (!map || !coverageLayer || mapError) return;

    coverageLayer.clearLayers();
    if (!showCoverageZones || mapFilter === "verifications_only") return;

    const nowSnapshot = currentNowRef.current;
    for (const pin of allPins) {
      if (pin.isInitialCenterMarker) continue;
      if (!isValidCoord(pin.lat, pin.lng)) continue;

      const timing = getWitaRemainingDuration(
        pin.date,
        pin.start_time,
        pin.end_time,
        pin.status,
        nowSnapshot
      );
      const isActive = timing.phase === "active" || timing.phase === "elapsed";
      const circleColor = isActive ? "#DC2626" : "#D97706";

      L.circle([pin.lat, pin.lng], {
        radius: 420,
        color: circleColor,
        weight: 1.2,
        dashArray: "4 4",
        opacity: isActive ? 0.55 : 0.4,
        fillColor: circleColor,
        fillOpacity: isActive ? 0.1 : 0.06,
        interactive: false,
      }).addTo(coverageLayer);
    }
  }, [allPins, showCoverageZones, mapFilter, mapError]);

  // Render layer peta 'verifikasi warga' (laporan mandiri padam / masih menyala)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const verifLayer = verificationsLayerRef.current;
    if (!map || !verifLayer || mapError) return;

    verifLayer.clearLayers();
    verificationMarkerByIdRef.current.clear();

    const shouldShowLayer =
      showVerificationLayer || mapFilter === "verifications_only";
    if (!shouldShowLayer || visibleVerifications.length === 0) return;

    const nowSnapshot = currentNowRef.current;
    const showTagSnapshot = showDurationTagRef.current;
    const coordSeen = new Map();

    for (const v of visibleVerifications) {
      const lat = Number(v.lat);
      const lng = Number(v.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      const coordKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
      const dupCount = coordSeen.get(coordKey) || 0;
      coordSeen.set(coordKey, dupCount + 1);
      const angle = dupCount * 1.1;
      const offset = dupCount > 0 ? 0.00038 * Math.ceil(dupCount / 4) : 0;
      const displayLat = lat + Math.sin(angle) * offset;
      const displayLng = lng + Math.cos(angle) * offset;

      const isFocused = focusedVerificationId === v.id;
      const relTime = formatVerificationRelativeTime(
        v.updatedAtIso || v.createdAtIso,
        nowSnapshot
      );
      const verifIconSig = `${v.condition}|${v.adminStatus || ""}|${isFocused}|${showTagSnapshot}|${relTime}`;
      const verifPopupSig = `${v.condition}|${v.adminStatus || ""}|${v.adminNote || ""}|${relTime}`;
      const marker = L.marker([displayLat, displayLng], {
        icon: createVerificationPinIcon(
          v,
          isFocused,
          showTagSnapshot,
          nowSnapshot
        ),
        title: `Verifikasi warga: ${v.areaName} (${
          v.condition === "outage" ? "Padam" : "Masih Menyala"
        })`,
        zIndexOffset: isFocused ? 400 : 260,
      });

      marker.bindPopup(buildVerificationPopupHtml(v, nowSnapshot));
      marker.addTo(verifLayer);
      verificationMarkerByIdRef.current.set(v.id, {
        marker,
        verification: v,
        lat: displayLat,
        lng: displayLng,
        iconSig: verifIconSig,
        popupSig: verifPopupSig,
      });
    }
  }, [
    visibleVerifications,
    showVerificationLayer,
    mapFilter,
    mapError,
    focusedVerificationId,
  ]);

  // Perbarui elemen visual sisa durasi, layer verifikasi warga, dan isi popup secara selektif hanya saat nilainya berubah
  useEffect(() => {
    if (mapError) return;

    for (const entry of markerByKeyRef.current.values()) {
      const { marker, pin } = entry;
      const isFocused = focusedPinRequest?.key === pin.key;
      const timing = getWitaRemainingDuration(
        pin.date,
        pin.start_time,
        pin.end_time,
        pin.status,
        currentNow
      );
      const nextIconSig = `${pin.status}|${isFocused}|${pin.isInitialCenterMarker}|${timing.phase}|${timing.compactTag}|${Math.round(timing.remainingRatio * 20)}|${showDurationTag}`;
      const nextPopupSig = `${timing.phase}|${timing.compactTag}|${timing.detailText}`;

      if (entry.iconSig !== nextIconSig) {
        marker.setIcon(
          createPinIcon(
            pin.status,
            isFocused,
            pin.isInitialCenterMarker,
            timing,
            showDurationTag
          )
        );
        marker.setZIndexOffset(
          isFocused ? 350 : timing.phase === "active" ? 200 : 0
        );
        entry.iconSig = nextIconSig;
      }

      if (entry.popupSig !== nextPopupSig) {
        marker.setPopupContent(buildPinPopupHtml(pin, timing));
        entry.popupSig = nextPopupSig;
      }
    }

    for (const clusterEntry of clusterEntriesRef.current) {
      const clusterTiming = summarizeClusterTiming(
        clusterEntry.pins,
        currentNow
      );
      const nextClusterSig = `${clusterTiming.borderColor}|${clusterTiming.compactTag}|${clusterTiming.tooltipNote}|${showDurationTag}`;
      if (clusterEntry.iconSig !== nextClusterSig) {
        clusterEntry.marker.setIcon(
          createClusterIcon(
            clusterEntry.pins.length,
            clusterTiming,
            showDurationTag
          )
        );
        clusterEntry.iconSig = nextClusterSig;
      }
    }

    for (const vEntry of verificationMarkerByIdRef.current.values()) {
      const isFocused = focusedVerificationId === vEntry.verification.id;
      const relTime = formatVerificationRelativeTime(
        vEntry.verification.updatedAtIso || vEntry.verification.createdAtIso,
        currentNow
      );
      const nextVerifIconSig = `${vEntry.verification.condition}|${vEntry.verification.adminStatus || ""}|${isFocused}|${showDurationTag}|${relTime}`;
      const nextVerifPopupSig = `${vEntry.verification.condition}|${vEntry.verification.adminStatus || ""}|${vEntry.verification.adminNote || ""}|${relTime}`;

      if (vEntry.iconSig !== nextVerifIconSig) {
        vEntry.marker.setIcon(
          createVerificationPinIcon(
            vEntry.verification,
            isFocused,
            showDurationTag,
            currentNow
          )
        );
        vEntry.iconSig = nextVerifIconSig;
      }
      if (vEntry.popupSig !== nextVerifPopupSig) {
        vEntry.marker.setPopupContent(
          buildVerificationPopupHtml(vEntry.verification, currentNow)
        );
        vEntry.popupSig = nextVerifPopupSig;
      }
    }
  }, [
    currentNow,
    showDurationTag,
    mapError,
    focusedPinRequest?.key,
    focusedVerificationId,
  ]);

  // Sorot pin jadwal yang dipilih dan perbesar peta
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || mapError || !focusedPinRequest?.key) return undefined;

    const targetPin = allPins.find((p) => p.key === focusedPinRequest.key);
    if (!targetPin || !isValidCoord(targetPin.lat, targetPin.lng)) {
      return undefined;
    }

    const targetKey = focusedPinRequest.key;
    const openTargetPopup = () => {
      const targetEntry = markerByKeyRef.current.get(targetKey);
      if (targetEntry && mapInstanceRef.current) {
        try {
          targetEntry.marker.openPopup();
        } catch {
          // Abaikan jika marker sudah dilepas dari layer
        }
      }
    };

    const flew = safeFlyTo(
      map,
      targetPin.lat,
      targetPin.lng,
      14,
      { duration: 0.6 },
      openTargetPopup
    );
    if (!flew) return undefined;

    const popupTimer = window.setTimeout(openTargetPopup, 380);
    return () => window.clearTimeout(popupTimer);
  }, [focusedPinRequest, allPins, mapError]);

  // Sorot pin layer verifikasi warga yang dipilih atau baru dikirim
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || mapError || !focusedVerificationId) return undefined;

    setShowVerificationLayer(true);
    const entry = verificationMarkerByIdRef.current.get(focusedVerificationId);
    const fallbackItem = visibleVerifications.find((v) => v.id === focusedVerificationId);
    const targetLat = entry ? entry.lat : Number(fallbackItem?.lat);
    const targetLng = entry ? entry.lng : Number(fallbackItem?.lng);
    if (!isValidCoord(targetLat, targetLng)) return undefined;

    const targetId = focusedVerificationId;
    const openVerificationPopup = () => {
      const latestEntry = verificationMarkerByIdRef.current.get(targetId);
      if (latestEntry && mapInstanceRef.current) {
        try {
          latestEntry.marker.openPopup();
        } catch {
          // Abaikan jika marker sudah dilepas dari layer
        }
      }
    };

    const flew = safeFlyTo(
      map,
      targetLat,
      targetLng,
      14,
      { duration: 0.6 },
      openVerificationPopup
    );
    if (!flew) return undefined;

    const popupTimer = window.setTimeout(openVerificationPopup, 380);
    return () => window.clearTimeout(popupTimer);
  }, [focusedVerificationId, visibleVerifications, showVerificationLayer, mapError]);

  // Gambar marker posisi pengguna saat Lokasi Saya aktif
  useEffect(() => {
    const map = mapInstanceRef.current;
    const userLayer = userLocationLayerRef.current;
    if (!map || !userLayer || mapError) return;

    userLayer.clearLayers();
    if (
      !userLocation ||
      !isValidCoord(Number(userLocation.lat), Number(userLocation.lng))
    ) {
      return;
    }

    if (
      Number.isFinite(userLocation.accuracy) &&
      userLocation.accuracy > 0 &&
      userLocation.accuracy <= 5000
    ) {
      L.circle([userLocation.lat, userLocation.lng], {
        radius: userLocation.accuracy,
        color: "#007A91",
        weight: 1,
        fillColor: "#00A4BF",
        fillOpacity: 0.12,
      }).addTo(userLayer);
    }

    const userMarker = L.marker([userLocation.lat, userLocation.lng], {
      icon: createUserLocationIcon(),
      title: "Lokasi Anda saat ini",
      zIndexOffset: 500,
    });
    userMarker.bindPopup(
      '<div style="font-family:inherit;font-size:12px;font-weight:700;color:#0f172a;">Lokasi Anda Saat Ini</div>'
    );
    userMarker.addTo(userLayer);
  }, [userLocation, mapError]);

  function handleLocateUser() {
    setGeoError("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoError("Browser atau perangkat ini tidak mendukung layanan lokasi GPS.");
      return;
    }

    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        };
        setUserLocation(coords);
        setGeoLoading(false);
        if (mapInstanceRef.current) {
          safeFlyTo(mapInstanceRef.current, coords.lat, coords.lng, 14, {
            duration: 0.7,
          });
        }
      },
      (err) => {
        setGeoLoading(false);
        if (err.code === 1) {
          setGeoError(
            "Izin lokasi ditolak. Aktifkan izin lokasi browser untuk melihat titik terdekat."
          );
        } else if (err.code === 3) {
          setGeoError("Waktu pencarian GPS habis. Silakan coba lagi.");
        } else {
          setGeoError("Tidak dapat mendeteksi lokasi Anda saat ini.");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  }

  function handleFocusNearestPin() {
    if (!nearestPinInfo?.pin || !mapInstanceRef.current) return;
    const entry = markerByKeyRef.current.get(nearestPinInfo.pin.key);
    if (entry) {
      const pos = entry.marker.getLatLng();
      const flew = safeFlyTo(
        mapInstanceRef.current,
        pos.lat,
        pos.lng,
        14,
        { duration: 0.65 },
        () => {
          try {
            entry.marker.openPopup();
          } catch {
            // Abaikan
          }
        }
      );
      if (flew) {
        window.setTimeout(() => {
          try {
            entry.marker.openPopup();
          } catch {
            // Abaikan
          }
        }, 350);
      }
    }
  }

  function handleResetBounds() {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (allPins.length > 0) {
      safeFitBounds(
        map,
        allPins.map((p) => [p.lat, p.lng]),
        { padding: [28, 28], maxZoom: 13 }
      );
    } else {
      safeSetView(
        map,
        SAMARINDA_MAP_CENTER.lat,
        SAMARINDA_MAP_CENTER.lng,
        SAMARINDA_MAP_CENTER.zoom,
        { animate: false }
      );
    }
  }

  function handleRetryMap() {
    setRetryCounter((count) => count + 1);
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Peta Esri sebaran lokasi terdampak di Samarinda"
      className="civic-card rounded-3xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4 transition-colors sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#006B80] to-[#008EA8] text-white shadow-xs">
            <Compass className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--pls-text)] sm:text-base">
              Peta Satelit Wilayah Samarinda
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--pls-text-muted)]">
              <span className="font-mono font-semibold text-[var(--pls-text)] tabular-nums">
                {allPins.length}
              </span>{" "}
              penanda aktif
              {initialMarkerCount > 0
                ? ` · ${allPins.length - initialMarkerCount} lokasi · ${initialMarkerCount} pusat kota`
                : ""}
            </p>
          </div>
        </div>

        {onOpenVerificationModal && (
          <button
            type="button"
            onClick={() => onOpenVerificationModal(null)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition-all hover:from-[#005B6E] hover:to-[#007A91]"
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Lapor Kondisi</span>
          </button>
        )}
      </div>

      {geoError && (
        <div
          role="alert"
          className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-red-200/80 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200"
        >
          <span>{geoError}</span>
          <button
            type="button"
            onClick={() => setGeoError("")}
            aria-label="Tutup pesan lokasi"
            className="flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center text-red-700 hover:text-red-950 dark:text-red-300 dark:hover:text-red-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {userLocation && nearestPinInfo && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-200/80 bg-cyan-50/90 px-3 py-2 text-xs text-cyan-950 dark:border-cyan-800/60 dark:bg-cyan-950/50 dark:text-cyan-100">
          <div className="flex min-w-0 items-center gap-2">
            <Navigation className="h-3.5 w-3.5 shrink-0 text-[var(--pls-brand)]" aria-hidden="true" />
            <span className="truncate">
              Terdekat:{" "}
              <strong className="font-semibold">{nearestPinInfo.pin.name}</strong>{" "}
              <span className="font-mono tabular-nums">
                (±{formatDistanceKm(nearestPinInfo.distanceKm)})
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFocusNearestPin}
              className="min-h-[34px] rounded-lg bg-[#007A91] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#005B6E]"
            >
              Sorot Terdekat
            </button>
            <button
              type="button"
              onClick={() => setUserLocation(null)}
              aria-label="Hapus penanda lokasi saya"
              className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-cyan-800 hover:bg-cyan-100 dark:text-cyan-300 dark:hover:bg-cyan-900/50"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Filter cepat pin & layer verifikasi warga */}
      <div className="mt-3 space-y-2">
        <div
          role="tablist"
          aria-label="Filter jenis penanda peta"
          className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] p-1"
        >
          {[
            { id: "all", label: "Semua Pin" },
            { id: "scheduled", label: "Jadwal PLN" },
            { id: "verifications_only", label: "Laporan Warga" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={mapFilter === item.id}
              onClick={() => {
                setMapFilter(item.id);
                if (item.id === "verifications_only") {
                  setShowVerificationLayer(true);
                }
              }}
              className={`min-h-[38px] rounded-lg px-2 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                mapFilter === item.id
                  ? "bg-[var(--pls-surface)] text-[var(--pls-brand-strong)] shadow-xs ring-1 ring-[var(--pls-border)] dark:text-[var(--pls-brand)]"
                  : "text-[var(--pls-text-muted)] hover:text-[var(--pls-text)]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {mapFilter !== "verifications_only" && (
            <button
              type="button"
              aria-pressed={showVerificationLayer}
              onClick={() => setShowVerificationLayer((prev) => !prev)}
              title="Tampilkan atau sembunyikan layer 'verifikasi warga' pada peta"
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                showVerificationLayer
                  ? "border-emerald-300 bg-emerald-50 font-semibold text-emerald-950 dark:border-emerald-700/60 dark:bg-emerald-950/55 dark:text-emerald-200"
                  : "border-[var(--pls-border)] bg-[var(--pls-surface)] text-[var(--pls-text-muted)] hover:bg-[var(--pls-surface-hover)]"
              }`}
            >
              <Radio className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Layer Warga ({verificationStats.total})</span>
            </button>
          )}

          {mapFilter !== "verifications_only" && (
            <button
              type="button"
              aria-pressed={clusterEnabled}
              onClick={() => setClusterEnabled((prev) => !prev)}
              title="Kelompokkan pin yang berdekatan saat peta dilihat dari jauh"
              className={`min-h-[38px] shrink-0 rounded-xl border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                clusterEnabled
                  ? "border-cyan-300 bg-cyan-50 font-semibold text-cyan-950 dark:border-cyan-700/60 dark:bg-cyan-950/55 dark:text-cyan-200"
                  : "border-[var(--pls-border)] bg-[var(--pls-surface)] text-[var(--pls-text-muted)] hover:bg-[var(--pls-surface-hover)]"
              }`}
            >
              {clusterEnabled ? "Klaster Aktif" : "Pisah Semua"}
            </button>
          )}

          {mapFilter !== "verifications_only" && (
            <button
              type="button"
              aria-pressed={showCoverageZones}
              onClick={() => setShowCoverageZones((prev) => !prev)}
              title="Tampilkan atau sembunyikan radius perkiraan dampak (~420m) di sekitar titik gangguan"
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                showCoverageZones
                  ? "border-amber-300 bg-amber-50 font-semibold text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/55 dark:text-amber-200"
                  : "border-[var(--pls-border)] bg-[var(--pls-surface)] text-[var(--pls-text-muted)] hover:bg-[var(--pls-surface-hover)]"
              }`}
            >
              <CircleDot className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Zona Dampak</span>
            </button>
          )}

          <button
            type="button"
            aria-pressed={showDurationTag}
            onClick={() => setShowDurationTag((prev) => !prev)}
            title="Tampilkan atau sembunyikan label estimasi sisa durasi & status warga pada penanda peta"
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
              showDurationTag
                ? "border-cyan-300 bg-cyan-50 font-semibold text-cyan-950 dark:border-cyan-700/60 dark:bg-cyan-950/55 dark:text-cyan-200"
                : "border-[var(--pls-border)] bg-[var(--pls-surface)] text-[var(--pls-text-muted)] hover:bg-[var(--pls-surface-hover)]"
            }`}
          >
            <Clock className="h-3.5 w-3.5 text-[var(--pls-brand)]" aria-hidden="true" />
            <span>{showDurationTag ? "Label Durasi" : "Ikon Saja"}</span>
          </button>
        </div>
      </div>

      {/* Kanvas Peta Satelit Esri dengan Bingkai Estetik & Kontrol Mengambang */}
      <div className="relative mt-3.5 overflow-hidden rounded-2xl border border-[var(--pls-border)] bg-slate-950 shadow-[0_14px_32px_-16px_rgba(15,23,42,0.4)]">
        {mapError ? (
          <div
            role="alert"
            className="flex min-h-[380px] flex-col items-center justify-center bg-[var(--pls-surface-muted)] p-6 text-center"
          >
            <AlertCircle
              className="h-8 w-8 text-[var(--pls-brand)]"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-[var(--pls-text)]">
              Peta Esri gagal dimuat
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[var(--pls-text-muted)]">
              Lapisan peta Esri tidak dapat diakses saat ini. Anda tetap dapat
              memeriksa seluruh jadwal dan daftar lokasi di tab Jadwal.
            </p>
            <button
              type="button"
              onClick={handleRetryMap}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-4 py-2 text-xs font-semibold text-[var(--pls-text)] transition-colors hover:bg-[var(--pls-surface-hover)]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Muat ulang peta</span>
            </button>
          </div>
        ) : (
          <>
            <div
              ref={mapContainerRef}
              className={`w-full transition-[height] duration-200 ${
                isExpanded
                  ? "h-[56vh] min-h-[380px] max-h-[540px] sm:h-[480px] lg:h-[600px] xl:h-[640px]"
                  : "h-[56vh] min-h-[380px] max-h-[520px] sm:h-[460px] lg:h-[530px]"
              }`}
              aria-label="Peta satelit Esri interaktif wilayah terdampak Samarinda"
            />

            {/* Vignette tepi halus agar citra satelit berpadu mulus ke bingkai kartu */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[390] rounded-2xl ring-1 ring-inset ring-white/15 shadow-[inset_0_0_26px_rgba(2,6,23,0.28)]"
            />

            {/* Penunjuk skala & jumlah titik mengambang di kanan atas */}
            <div className="pointer-events-none absolute top-2.5 right-2.5 z-[400] hidden items-center gap-2 rounded-xl border border-white/15 bg-slate-950/75 px-3 py-1.5 text-[11px] font-medium text-slate-100 shadow-lg backdrop-blur-md sm:inline-flex">
              <span className="font-mono tabular-nums text-cyan-300">
                {allPins.length} titik
              </span>
              <span className="text-white/35">·</span>
              <span className="font-mono tabular-nums text-slate-300">
                Zoom {mapZoom}x
              </span>
            </div>

            {/* Kontrol Lokasi Saya, Pusatkan & Perluas mengambang di kanan bawah */}
            <div className="absolute right-2.5 bottom-7 z-[400] flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={handleLocateUser}
                disabled={geoLoading}
                aria-pressed={Boolean(userLocation)}
                title="Tampilkan posisi GPS Anda di peta Samarinda"
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shadow-lg backdrop-blur-md transition-colors ${
                  userLocation
                    ? "border-cyan-300/60 bg-[#007A91]/95 text-white"
                    : "border-white/20 bg-slate-950/80 text-white hover:bg-slate-900/95"
                } disabled:opacity-60`}
              >
                <LocateFixed
                  className={`h-3.5 w-3.5 ${
                    userLocation ? "text-white" : "text-cyan-300"
                  }`}
                  aria-hidden="true"
                />
                <span>{geoLoading ? "Mencari..." : "Lokasi Saya"}</span>
              </button>

              <button
                type="button"
                onClick={handleResetBounds}
                title="Sesuaikan tampilan peta ke semua pin"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-slate-950/80 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-lg backdrop-blur-md transition-colors hover:bg-slate-900/95"
              >
                <Crosshair className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                <span>Pusatkan</span>
              </button>

              {onToggleExpand && (
                <button
                  type="button"
                  onClick={onToggleExpand}
                  aria-pressed={isExpanded}
                  title={
                    isExpanded
                      ? "Kembalikan ukuran peta ke tampilan sejajar"
                      : "Perluas tampilan peta satelit"
                  }
                  className="hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-slate-950/80 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-lg backdrop-blur-md transition-colors hover:bg-slate-900/95 lg:inline-flex"
                >
                  {isExpanded ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                      <span>Ringkas</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                      <span>Perluas</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Ringkasan & daftar terbaru Layer Verifikasi Warga */}
      <div className="mt-3.5 border-t border-[var(--pls-divider)] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs">
            <span className="font-bold text-[var(--pls-text)]">
              Layer Verifikasi Warga
            </span>
            <span className="ml-2 font-mono text-[11px] text-[var(--pls-text-muted)] tabular-nums">
              {verificationStats.outageCount} padam · {verificationStats.powerOnCount} menyala
            </span>
          </div>
          {onOpenVerificationModal && (
            <button
              type="button"
              onClick={() => onOpenVerificationModal(null)}
              className="min-h-[36px] text-xs font-semibold text-[var(--pls-brand)] underline decoration-cyan-300 underline-offset-2 hover:text-[var(--pls-brand-strong)]"
            >
              + Tambah Konfirmasi
            </button>
          )}
        </div>

        {verificationStats.groupedAreas.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--pls-text-muted)]">
            <span className="font-semibold text-[var(--pls-text)]">Konsensus area:</span>
            {verificationStats.groupedAreas.map((grp) => (
              <span key={grp.name} className="font-mono tabular-nums">
                <strong className="font-sans font-semibold text-[var(--pls-text)]">
                  {grp.name}
                </strong>{" "}
                ({grp.outageCount} padam · {grp.powerOnCount} menyala)
              </span>
            ))}
          </div>
        )}

        {verifActionError && (
          <div
            role="alert"
            className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200"
          >
            {verifActionError}
          </div>
        )}

        {visibleVerifications.length === 0 ? (
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--pls-text-subtle)]">
            Belum ada laporan verifikasi warga. Bantu warga lain dengan
            mengonfirmasi apakah listrik di area Anda benar-benar padam atau
            masih menyala.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--pls-divider)] border-t border-[var(--pls-divider)]">
            {visibleVerifications.slice(0, 4).map((v) => {
              const isOutage = v.condition === "outage";
              const isLockedByAdmin =
                v.adminStatus === "verified" || v.adminStatus === "rejected";
              const canToggle = Boolean(
                isAdmin || (currentUserUid && v.createdBy === currentUserUid && !isLockedByAdmin)
              );
              const canDelete = Boolean(
                isAdmin || (currentUserUid && v.createdBy === currentUserUid)
              );
              const busy = mutatingVerificationId === v.id;
              return (
                <li
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setShowVerificationLayer(true);
                      const entry = verificationMarkerByIdRef.current.get(v.id);
                      if (entry && mapInstanceRef.current) {
                        const openVPopup = () => {
                          try {
                            entry.marker.openPopup();
                          } catch {
                            // Abaikan
                          }
                        };
                        const flew = safeFlyTo(
                          mapInstanceRef.current,
                          entry.lat,
                          entry.lng,
                          14,
                          { duration: 0.6 },
                          openVPopup
                        );
                        if (flew) {
                          window.setTimeout(openVPopup, 360);
                        }
                      }
                    }}
                    className="flex min-h-[40px] min-w-0 flex-1 items-center gap-2 text-left hover:text-[var(--pls-brand)]"
                  >
                    {isOutage ? (
                      <ZapOff
                        className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <Zap
                        className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate font-semibold text-[var(--pls-text)]">
                      {v.areaName}
                    </span>
                    <span
                      className={`shrink-0 text-[11px] font-semibold ${
                        isOutage
                          ? "text-red-700 dark:text-red-300"
                          : "text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {isOutage ? "Padam" : "Menyala"}
                    </span>
                    {v.adminStatus === "verified" && (
                      <span className="shrink-0 text-[11px] font-semibold text-[var(--pls-brand)]">
                        · Terverifikasi
                      </span>
                    )}
                    <span className="shrink-0 font-mono text-[11px] text-[var(--pls-text-subtle)] tabular-nums">
                      · {formatVerificationRelativeTime(v.updatedAtIso || v.createdAtIso, currentNow)}
                    </span>
                  </button>

                  {(canToggle || canDelete) && (
                    <div className="flex shrink-0 items-center gap-1">
                      {canToggle && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            if (!onToggleVerificationCondition) return;
                            setMutatingVerificationId(v.id);
                            setVerifActionError("");
                            try {
                              await onToggleVerificationCondition(v);
                            } catch (error) {
                              setVerifActionError(
                                getReadableFirestoreError(
                                  error,
                                  "Gagal memperbarui status laporan warga."
                                )
                              );
                            } finally {
                              setMutatingVerificationId(null);
                            }
                          }}
                          className="min-h-[34px] rounded-lg border border-cyan-200 bg-cyan-50/70 px-2.5 py-1 text-[11px] font-semibold text-cyan-900 hover:bg-cyan-100 disabled:opacity-50 dark:border-cyan-800/60 dark:bg-cyan-950/50 dark:text-cyan-200 dark:hover:bg-cyan-900/60"
                        >
                          {isOutage ? "Pulih" : "Padam"}
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Hapus verifikasi ${v.areaName}`}
                          onClick={async () => {
                            if (!onDeleteVerification) return;
                            setMutatingVerificationId(v.id);
                            setVerifActionError("");
                            try {
                              await onDeleteVerification(v.id);
                            } catch (error) {
                              setVerifActionError(
                                getReadableFirestoreError(
                                  error,
                                  "Gagal menghapus laporan warga."
                                )
                              );
                            } finally {
                              setMutatingVerificationId(null);
                            }
                          }}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-red-200 bg-[var(--pls-surface)] text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-800/60 dark:text-red-400 dark:hover:bg-red-950/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Legenda ringkas */}
      <div className="mt-3 space-y-2 border-t border-[var(--pls-divider)] pt-3 text-xs text-[var(--pls-text-muted)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <PlnPadamIcon className="h-4 w-4 shrink-0" />
            <span>
              Aktif:{" "}
              <strong className="font-mono text-[var(--pls-text)] tabular-nums">
                {(pinCountsByStatus.scheduled ?? 0) +
                  (pinCountsByStatus.citizen_report ?? 0)}{" "}
                pin
              </strong>
            </span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--pls-text-subtle)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-[#DC2626]" aria-hidden="true" />
            <span>Cincin merah: sisa durasi berjalan</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-[#D97706]" aria-hidden="true" />
            <span>Cincin kuning: belum mulai / &le;30m</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#DC2626]" aria-hidden="true" />
            <span>Warga: padam</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#059669]" aria-hidden="true" />
            <span>Warga: masih menyala</span>
          </span>
        </div>
      </div>
    </motion.section>
  );
}
