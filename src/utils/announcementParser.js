/**
 * Parser teks pengumuman pemadaman PLN (format WhatsApp / siaran resmi).
 * Memudahkan pengelola menempelkan pengumuman langsung di aplikasi.
 */

import { getWitaTodayIso } from "./dateFormatter.js";

const MONTH_NAME_MAP = {
  januari: "01",
  jan: "01",
  februari: "02",
  feb: "02",
  maret: "03",
  mar: "03",
  april: "04",
  apr: "04",
  mei: "05",
  juni: "06",
  jun: "06",
  juli: "07",
  jul: "07",
  agustus: "08",
  agu: "08",
  ags: "08",
  september: "09",
  sep: "09",
  oktober: "10",
  okt: "10",
  november: "11",
  nov: "11",
  desember: "12",
  des: "12",
};

function normalizeTimeToken(token) {
  if (!token) return "";
  const match = token.trim().match(/^(\d{1,2})[.:](\d{2})$/);
  if (!match) return "";
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 24 || mm < 0 || mm > 59 || (hh === 24 && mm > 0)) {
    return "";
  }
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function parseIndonesianDateText(rawDate) {
  if (!rawDate) return "";
  const text = rawDate.trim();

  // Format YYYY-MM-DD
  const isoMatch = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // Format DD/MM/YYYY atau DD-MM-YYYY
  const numericMatch = text.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (numericMatch) {
    return `${numericMatch[3]}-${numericMatch[2].padStart(2, "0")}-${numericMatch[1].padStart(2, "0")}`;
  }

  // Format "Selasa, 17 November 2026" atau "17 November 2026"
  const wordMatch = text.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (wordMatch) {
    const day = wordMatch[1].padStart(2, "0");
    const month = MONTH_NAME_MAP[wordMatch[2].toLowerCase()];
    const year = wordMatch[3];
    if (month) {
      return `${year}-${month}-${day}`;
    }
  }

  return "";
}

function parseAreasBlock(rawBlock) {
  if (!rawBlock) return [];

  // Pisahkan berdasarkan baris baru atau koma, bersihkan penomoran/bullet
  const normalized = rawBlock
    .replace(/\r\n/g, "\n")
    .split(/\n|,/)
    .map((item) =>
      item
        .replace(/^\s*[-*•]\s*/, "")
        .replace(/^\s*\d+[.)]\s*/, "")
        .trim()
    )
    .filter((item) => item.length > 0);

  return [...new Set(normalized)];
}

export function parseAnnouncementText(rawText) {
  const text = (rawText || "").trim();
  if (!text) {
    return null;
  }

  // Ekstrak Hari/Tanggal
  const dateLineMatch = text.match(
    /(?:Hari\s*\/\s*Tanggal|Tanggal)\s*:\s*([^\n]+)/i
  );
  const parsedDate = parseIndonesianDateText(dateLineMatch?.[1] || text);

  // Ekstrak Estimasi Waktu / Jam (mis. "13.00 s.d. 17.00 WITA", "09.00-13.00 WITA")
  const timeLineMatch = text.match(
    /(?:Estimasi\s*Waktu|Waktu|Pukul|Jam)\s*:\s*([^\n]+)/i
  );
  const timeSource = timeLineMatch?.[1] || text;
  const timeRangeMatch = timeSource.match(
    /(\d{1,2}[.:]\d{2})\s*(?:s\.?\s*d\.?|-|–|—|sampai(?:\s+dengan)?)\s*(\d{1,2}[.:]\d{2})/i
  );
  const startTime = normalizeTimeToken(timeRangeMatch?.[1]);
  const endTime = normalizeTimeToken(timeRangeMatch?.[2]);

  // Ekstrak Wilayah (bisa satu baris dipisah koma atau multi-baris sampai baris kosong)
  let areas = [];
  const wilayahMatch = text.match(
    /(?:Wilayah(?:\s*terdampak)?|Lokasi|Daerah)\s*:\s*([\s\S]*?)(?:\n\s*\n|Kami\s+menyampaikan|Demikian|Manager\s+PLN|$)/i
  );
  if (wilayahMatch?.[1]) {
    areas = parseAreasBlock(wilayahMatch[1]);
  }

  // Ekstrak Unit PLN
  const ulpMatch = text.match(/(PLN\s+ULP\s+[A-Za-z0-9\s]+?)(?=,|\.|\n|$)/i);
  const up3Match = text.match(
    /((?:Manager\s+)?PLN\s+UP3\s+[A-Za-z0-9\s]+?)(?=,|\.|\n|$)/i
  );
  const unitParts = [ulpMatch?.[1]?.trim(), up3Match?.[1]?.trim()].filter(
    Boolean
  );
  const unit =
    unitParts.length > 0
      ? [...new Set(unitParts)].join(" · ")
      : "PLN ULP Samarinda Ilir";

  // Ekstrak alasan / keterangan pembukaan
  const reasonMatch = text.match(/(Sehubungan\s+dengan[\s\S]*?)(?:\n\s*\n|Hari\s*\/\s*Tanggal|Tanggal)/i);
  const reason = reasonMatch?.[1]
    ? reasonMatch[1].replace(/\s+/g, " ").trim().slice(0, 600)
    : "";

  // Ekstrak imbauan hemat energi jika ada
  const advisoryMatch = text.match(
    /(PLN\s+juga\s+mengajak[\s\S]*?)(?:\n\s*\n|Terima\s+kasih|$)/i
  );
  const advisory = advisoryMatch?.[1]
    ? advisoryMatch[1].replace(/\s+/g, " ").trim().slice(0, 500)
    : "";

  // Ekstrak catatan perubahan jadwal
  const noteMatch = text.match(
    /\(([^)]*perubahan\s+jadwal[^)]*)\)/i
  );
  const scheduleChangeNote = noteMatch?.[1]
    ? noteMatch[1].replace(/\s+/g, " ").trim().slice(0, 400)
    : "Penghentian sementara ini dapat mengalami perubahan jadwal, durasi, maupun pembatalan sesuai dengan perkembangan kondisi kelistrikan.";

  const hasDisturbance = /gangguan|pemeliharaan/i.test(text);
  const title = hasDisturbance
    ? "Penghentian sementara aliran listrik (gangguan dan pemeliharaan pembangkit)"
    : "Pemadaman listrik terjadwal";

  return {
    title,
    status: "scheduled",
    unit: unit.slice(0, 140),
    date: parsedDate || getWitaTodayIso(),
    start_time: startTime || "09:00",
    end_time: endTime || "13:00",
    areas,
    reason,
    advisory,
    schedule_change_note: scheduleChangeNote,
    source_label:
      "Pengumuman resmi yang diinputkan pengelola (PLN ULP Samarinda Ilir)",
    source_url: "https://whatsapp.com/channel/0029VbD0FDnFi8xfWspaXi46",
  };
}
